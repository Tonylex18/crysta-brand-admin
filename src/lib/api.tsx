import axios from 'axios';

// API base URL - will be configured based on environment
const RAW_BASE_URL = import.meta.env.VITE_BACKEND_URL || import.meta.env.VITE_API_URL || 'http://localhost:5001/api/';
const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

// Create axios instance with default config
const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Session tokens. The access token (15 minutes) is kept in memory only, never in
// localStorage. The refresh token is an httpOnly, SameSite=Strict cookie the browser sends
// only to /api/admin/auth/*; JavaScript never sees it. On page load the app gets a new
// access token from that cookie.
let accessToken: string | null = null;

// Sensitive actions need the password confirmed in this session within the last 5 minutes.
// The server keeps that time on the session and decides on every request (so a reload inside
// the window doesn't ask again); it reports the end of the window as reauthUntil (sign-in,
// /auth/reauth and the profile, which is read on every page load). Kept here for reference only:
// nothing the app sends can extend it.
let reauthUntil: number | null = null;
const noteReauthUntil = (value: unknown) => {
    const time = typeof value === 'string' ? Date.parse(value) : NaN;
    reauthUntil = Number.isFinite(time) ? time : null;
};
/** When this session's password check ends (ms since epoch), or null if it isn't confirmed. */
export const passwordConfirmedUntil = () => (reauthUntil && reauthUntil > Date.now() ? reauthUntil : null);

// Keys older builds kept in localStorage; removed on load.
['authToken', 'adminRefreshToken', 'accessToken', 'user'].forEach((key) => localStorage.removeItem(key));

export const tokenStorage = {
    getAccessToken: () => accessToken,
    setAccessToken: (token?: string | null) => {
        accessToken = token || null;
    },
    clear: () => {
        accessToken = null;
        reauthUntil = null;
    },
};

// Separate client for the cookie routes: no interceptors (so a failed refresh can't
// trigger another refresh), and withCredentials so the httpOnly refresh cookie is sent.
const refreshClient = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
});

type RefreshResponse = {
    accessToken: string;
    user: Admin;
};

/** The API answers 409 with this code when another tab rotated the refresh cookie first. */
const REFRESH_RACE_CODE = 'REFRESH_RACE';
/** The API answers 403 with this code when an action needs the password confirmed again. */
export const REAUTH_REQUIRED_CODE = 'REAUTH_REQUIRED';

// Concurrent 401s share one refresh request instead of each starting their own.
let refreshInFlight: Promise<RefreshResponse> | null = null;

const postRefresh = async (): Promise<RefreshResponse> => {
    try {
        const { data } = await refreshClient.post<RefreshResponse>('admin/auth/refresh');
        return data;
    } catch (error) {
        // Another tab refreshed at the same moment; its response set the new cookie. Retry once.
        if (axios.isAxiosError(error) && error.response?.status === 409 && error.response.data?.code === REFRESH_RACE_CODE) {
            await new Promise((resolve) => setTimeout(resolve, 300));
            const { data } = await refreshClient.post<RefreshResponse>('admin/auth/refresh');
            return data;
        }
        throw error;
    }
};

const refreshSession = (): Promise<RefreshResponse> => {
    if (!refreshInFlight) {
        refreshInFlight = postRefresh()
            .then((data) => {
                tokenStorage.setAccessToken(data.accessToken);
                return data;
            })
            .finally(() => {
                refreshInFlight = null;
            });
    }
    return refreshInFlight;
};

const redirectToLogin = () => {
    tokenStorage.clear();
    if (window.location.pathname !== '/auth') {
        window.location.href = '/auth';
    }
};

// The UI registers a password prompt here (ReauthProvider). It calls confirmPassword
// itself (so a wrong password can be retried in the dialog) and resolves true once the
// password is confirmed, or false if the admin cancels.
type PasswordPrompt = () => Promise<boolean>;
let passwordPrompt: PasswordPrompt | null = null;
export const registerReauthPrompt = (prompt: PasswordPrompt | null) => {
    passwordPrompt = prompt;
};

// Confirms the password: the server marks this session confirmed for the next 5 minutes.
export const confirmPassword = async (password: string) => {
    const { data } = await refreshClient.post<{ reauthUntil: string }>(
        'admin/auth/reauth',
        { password },
        { headers: { Authorization: `Bearer ${tokenStorage.getAccessToken()}` } },
    );
    noteReauthUntil(data.reauthUntil);
};

// Add the auth token to requests
api.interceptors.request.use(async (config) => {
    // Right after a page load the session is being restored from the cookie; wait for it.
    if (!tokenStorage.getAccessToken() && refreshInFlight) {
        await refreshInFlight.catch(() => undefined);
    }
    const token = tokenStorage.getAccessToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// On 401: refresh the session once and retry the request. Only if the refresh
// itself fails is the admin sent back to /auth.
// On 403 REAUTH_REQUIRED (no password check in this session in the last 5 minutes): ask for
// the password, then retry once.
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;
        // Includes the two-step sign-in routes: a wrong code is a 401 that must not be retried
        // (a retry would count as a second wrong code toward the lockout).
        const isAuthEndpoint = /admin\/(admin-login|auth\/|2fa)/.test(originalRequest?.url || '');

        // A file download (responseType "blob") gets its error body as a Blob too: read it back as
        // JSON so the password prompt below and the error messages work for downloads as well.
        const body = error.response?.data;
        if (body instanceof Blob && body.type.includes('application/json')) {
            try {
                error.response.data = JSON.parse(await body.text());
            } catch {
                // Not JSON after all: leave it as it is.
            }
        }

        if (
            error.response?.status === 403 &&
            error.response.data?.code === REAUTH_REQUIRED_CODE &&
            originalRequest &&
            !originalRequest._reauthRetry &&
            passwordPrompt
        ) {
            originalRequest._reauthRetry = true;
            reauthUntil = null;
            const confirmed = await passwordPrompt();
            if (!confirmed) {
                return Promise.reject(error);
            }
            return api(originalRequest);
        }

        if (error.response?.status !== 401 || !originalRequest || originalRequest._retry || isAuthEndpoint) {
            return Promise.reject(error);
        }

        originalRequest._retry = true;

        try {
            const { accessToken } = await refreshSession();
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
            return api(originalRequest);
        } catch (refreshError) {
            redirectToLogin();
            return Promise.reject(refreshError);
        }
    }
);

// Type definitions
export type Admin = {
    id: string;
    email: string;
    name?: string;
    created_at: string;
};

export type AdminNotification = {
    id: string;
    type: string;
    title: string;
    message: string;
    link?: string;
    is_read: boolean;
    created_at: string;
};

export type AdminNotificationPreferences = {
    new_orders: boolean;
    low_stock_alerts: boolean;
    customer_messages: boolean;
    weekly_reports: boolean;
};

export type ContactMessage = {
    id: string;
    name: string;
    email: string;
    subject: string;
    message: string;
    status: string;
    created_at: string;
    updated_at: string;
};


export type Category = {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    image_url: string | null;
    parent_id?: { id?: string; _id?: string; name?: string; slug?: string } | string | null;
    created_at: string;
};

export type Product = {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    price: number;
    category_id: string | null;
    rating?: number;
    rating_count?: number;
    image_url: string | null;
    images: string[];
    sizes: string[];
    colors: string[];
    stock: number;
    featured: boolean;
    created_at: string;
};

export type FlashSale = {
    id: string;
    title: string;
    subtitle?: string;
    discountPercentage: number;
    startsAt: string;
    endsAt: string;
    isEnabled: boolean;
    ctaLabel?: string;
    createdAt?: string;
    updatedAt?: string;
};

export type Order = {
    id: string;
    user_id: string;
    status: string;
    total: number;
    shipping_address: {
        name: string;
        address: string;
        city: string;
        state: string;
        zip: string;
        country: string;
    };
    created_at: string;
};

export type ShippingSettings = {
    id: string;
    buffer_percentage: number | null;
    default_fee: number | null;
    minimum_fee: number | null;
};

export type ShippingRate = {
    id: string;
    state: string;
    base_fee: number;
    is_active: boolean;
    last_updated?: string;
};

export type LocationState = {
    id: string;
    name: string;
    capital?: string;
};

export type LocationCity = {
    id: string;
    name: string;
    state_id: string;
};

export type TwoFactorChallenge = { mode: 'required' | 'setup'; challengeToken: string };

/** After both steps: the session. Signing in counts as confirming the password for the next 5 minutes. */
const startSession = (data: { user: Admin; accessToken: string; reauthUntil?: string | null }) => {
    noteReauthUntil(data.reauthUntil);
    return { admin: data.user, token: data.accessToken };
};

// Auth API
export const authAPI = {
    // Creates another admin account. Requires the caller to be signed in as an admin;
    // it does not sign the new admin in. The first admin is created with the backend's
    // `npm run create-admin` script.
    createAdmin: async (name: string, email: string, password: string) => {
        const response = await api.post('admin/admin-signup', { name, email, password });
        return response.data;
    },

    /**
     * Step 1: the password. It never starts a session on its own: the admin gets a short-lived
     * challenge for the second step, either a code (`required`) or setting it up (`setup`).
     */
    signIn: async (email: string, password: string): Promise<TwoFactorChallenge> => {
        const response = await api.post('admin/admin-login', { email, password }, { withCredentials: true });
        return { mode: response.data.twoFactor, challengeToken: response.data.challengeToken };
    },

    /** Set-up: a new secret for the authenticator app. */
    startTwoFactorSetup: async (challengeToken: string): Promise<{ secret: string; otpauthUri: string }> => {
        const response = await api.post('admin/auth/2fa/setup', { challengeToken });
        return response.data;
    },

    /** Set-up: confirms with a code, turns two-step sign-in on and signs in. Recovery codes are returned only here. */
    enableTwoFactor: async (challengeToken: string, code: string) => {
        const response = await api.post('admin/auth/2fa/enable', { challengeToken, code }, { withCredentials: true });
        return { ...startSession(response.data), recoveryCodes: response.data.recoveryCodes as string[] };
    },

    /** Step 2: a code from the authenticator, or one recovery code. */
    verifyTwoFactor: async (challengeToken: string, answer: { code: string } | { recoveryCode: string }) => {
        const response = await api.post('admin/auth/2fa/verify', { challengeToken, ...answer }, { withCredentials: true });
        return { ...startSession(response.data), recoveryCodesLeft: response.data.recoveryCodesLeft as number | undefined };
    },

    getTwoFactorStatus: async (): Promise<{ enabled: boolean; enabledAt: string | null; recoveryCodesLeft: number }> => {
        const response = await api.get('admin/2fa');
        return response.data.data;
    },

    /** A new set of recovery codes (the old ones stop working). Needs the password re-check and a current code. */
    regenerateRecoveryCodes: async (code: string): Promise<string[]> => {
        const response = await api.post('admin/2fa/recovery-codes', { code });
        return response.data.recoveryCodes;
    },

    /** The signed-in admin. Also notes until when this session's password check lasts (after a reload too). */
    getProfile: async () => {
        const response = await api.get('admin/profile');
        const { reauthUntil: until, ...admin } = response.data;
        noteReauthUntil(until);
        return admin;
    },

    // Ends this admin session on the server (revokes its refresh-token family) and clears the cookie.
    signOut: async () => {
        const response = await refreshClient.post('admin/auth/signout');
        return response.data;
    },

    refreshToken: refreshSession,
};

export const adminNotificationAPI = {
    getNotifications: async (): Promise<{ notifications: AdminNotification[]; unread_count: number }> => {
        const response = await api.get('admin/notifications');
        return response.data;
    },
    readNotification: async (id: string) => {
        const response = await api.post(`admin/notifications/${id}/read`);
        return response.data;
    },
    readAll: async () => {
        const response = await api.post('admin/notifications/read-all');
        return response.data;
    },
    getPreferences: async (): Promise<{ preferences: AdminNotificationPreferences }> => {
        const response = await api.get('admin/notification-preferences');
        return response.data;
    },
    savePreferences: async (preferences: AdminNotificationPreferences) => {
        const response = await api.put('admin/notification-preferences', preferences);
        return response.data;
    },
};

export const contactMessagesAPI = {
    list: async (): Promise<{ messages: ContactMessage[] }> => {
        const response = await api.get('contact');
        return response.data;
    },
    updateStatus: async (id: string, status: string) => {
        const response = await api.patch(`contact/${id}/status`, { status });
        return response.data;
    },
};

// Email verification API (user routes)
export const verificationAPI = {
    verifyEmail: async (email: string, otp: string | number) => {
        const response = await api.post('admin/verify-admin-mail', { email, otp });
        return response.data;
    },
    resendOtp: async (email: string, turnstileToken?: string) => {
        const response = await api.post('admin/request-new-otp', { email, turnstileToken });
        return response.data;
    },
};

// Locations API
export const locationsAPI = {
    getStates: async (): Promise<{ states: LocationState[] }> => {
        const response = await api.get('locations/states');
        return response.data;
    },
    getCitiesByStateId: async (stateId: string): Promise<{ cities: LocationCity[] }> => {
        const response = await api.get(`locations/states/${stateId}/cities`);
        return response.data;
    },
    getCitiesByStateName: async (state: string): Promise<{ cities: LocationCity[] }> => {
        const response = await api.get('locations/cities', { params: { state } });
        return response.data;
    },
};

// Customer records
export const customerAPI = {
    getAllCustomer: async () => {
        const response = await api.get("user/get-all-users")
        return response.data;
    }
}

// Products API
export const productsAPI = {
    addProduct: async (productData: FormData) => {
        const response = await api.post('products/add-product', productData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    updateProduct: async (id: string, productData: FormData) => {
        const response = await api.put(`products/update-product/${id}`, productData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    deleteProduct: async (id: string) => {
        const response = await api.delete(`products/delete-product/${id}`);
        return response.data;
    },

    activateProduct: async (id: string) => {
        const response = await api.patch(`products/activate-product/${id}`);
        return response.data;
    },

    deactivateProduct: async (id: string) => {
        const response = await api.patch(`products/deactivate-product/${id}`);
        return response.data;
    },

    getAll: async () => {
        const response = await api.get('products/get-products');
        return response.data;
    },

    getById: async (id: string) => {
        const response = await api.get(`products/get-single-product/${id}`);
        return response.data;
    },

    getByCategory: async (categoryId: string) => {
        const response = await api.get(`products/category/${categoryId}`);
        return response.data;
    },
};

export const flashSalesAPI = {
    getAll: async () => {
        const response = await api.get('flash-sales');
        return response.data;
    },
    getActive: async () => {
        const response = await api.get('flash-sales/active');
        return response.data;
    },
    create: async (payload: {
        title: string;
        subtitle?: string;
        discountPercentage: number;
        startsAt: string;
        endsAt: string;
        ctaLabel?: string;
        isEnabled: boolean;
    }) => {
        const response = await api.post('flash-sales', payload);
        return response.data;
    },
    update: async (id: string, payload: {
        title: string;
        subtitle?: string;
        discountPercentage: number;
        startsAt: string;
        endsAt: string;
        ctaLabel?: string;
        isEnabled: boolean;
    }) => {
        const response = await api.put(`flash-sales/${id}`, payload);
        return response.data;
    },
    delete: async (id: string) => {
        const response = await api.delete(`flash-sales/${id}`);
        return response.data;
    },
};


// Categories API
export const categoriesAPI = {
    addCategory: async (categoryData: FormData) => {
        const response = await api.post('categories/create-category', categoryData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    getAll: async (params?: Record<string, any>) => {
      const response = await api.get('categories/get-all-categories', { params });
      return response.data;
    },

    deleteCategory: async (id: string) => {
        const response = await api.delete(`categories/delete-category/${id}`);
        return response.data;
    },

    updateCategory: async (id: string, categoryData: FormData) => {
        const response = await api.put(`categories/update-category/${id}`, categoryData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    activateCategory: async (id: string) => {
        const response = await api.put(`categories/activate-category/${id}`);
        return response.data;
    },

    deactivateCategory: async (id: string) => {
        const response = await api.put(`categories/deactivate-category/${id}`);
        return response.data;
    }
  };

// Subcategories API
export const subcategoriesAPI = {
    addSubcategory: async (subcategoryData: FormData) => {
        const response = await api.post('subcategories/create-subcategory', subcategoryData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },
    getAll: async (params?: Record<string, any>) => {
        const response = await api.get('subcategories/get-all-subcategories', { params });
        return response.data;
    },
    deleteSubcategory: async (id: string) => {
        const response = await api.delete(`subcategories/delete-subcategory/${id}`);
        return response.data;
    },
};

//   orders API
export const ordersAPI = {
    getAllOrders: async () => {
        const response = await api.get('orders/get-all-orders');
        return response.data;
    },

    getOrderById: async (id: string) => {
        const response = await api.get(`orders/get-order-byId/${id}`);
        return response.data;
    },

    updateOrderStatus: async (id: string, status: string) => {
        const response = await api.put(`orders/update-order-status/${id}`, { status });
        return response.data;
    },
    
    updatePaymentStatus: async (id: string, paymentStatus: string) => {
        const response = await api.put(`orders/update-payment-status/${id}`, { paymentStatus });
        return response.data;
    },
    cancelOrder: async (id: string) => {
        const response = await api.post(`orders/${id}/cancel`);
        return response.data;
    },
}

// Dashboard (admin insights). Amounts are kobo; dates are Lagos days (YYYY-MM-DD).
export type OverviewOrder = {
    id: string;
    createdAt: string;
    status: string;
    paymentStatus: string | null;
    paid: boolean;
    customerName: string | null;
    customerEmail: string;
    itemCount: number;
    totalKobo: number;
};
export type Kpi = { value: number; previous: number; changePct: number | null };
export type OverviewRange = { from: string; to: string; days: number };
export type RankedProduct = { productId: string | null; name: string; units: number; revenueKobo: number };
export type DashboardOverview = {
    range: OverviewRange;
    previousRange: OverviewRange;
    timezone: string;
    includesTestPayments: boolean;
    kpis: { revenueKobo: Kpi; orders: Kpi; averageOrderValueKobo: Kpi; newCustomers: Kpi };
    daily: Array<{ day: string; orders: number; revenueKobo: number }>;
    ordersByStatus: Array<{ status: string; count: number }>;
    revenueByCategory: Array<{ categoryId: string | null; name: string; units: number; revenueKobo: number }>;
    topProducts: { byUnits: RankedProduct[]; byRevenue: RankedProduct[] };
    lowStock: { threshold: number; count: number; products: Array<{ id: string; name: string; sku: string | null; stock: number }> };
    needsAttention: Record<'toFulfil' | 'awaitingPayment' | 'refundProblems', { count: number; orders: OverviewOrder[] }>;
    recentOrders: OverviewOrder[];
};
export type ActivityInsights = {
    days: number;
    from: string;
    to: string;
    totals: { views: number; searches: number; categories: number };
    daily: Array<{ day: string; views: number; searches: number; categories: number }>;
    topProducts: Array<{ id: string; name: string | null; count: number }>;
    topCategories: Array<{ id: string; name: string | null; count: number }>;
    topSearches: Array<{ term: string; count: number }>;
    minSearchCount: number;
};

export const insightsAPI = {
    /** Sales, orders and stock for these Lagos days (both included), against the period before. */
    getOverview: async (from: string, to: string): Promise<DashboardOverview> => {
        const response = await api.get('admin/insights/overview', { params: { from, to } });
        return response.data.data;
    },
    /** The dashboard figures and every order of these Lagos days (no customer details), as an Excel or PDF file. */
    exportOverview: async (from: string, to: string, format: 'xlsx' | 'pdf'): Promise<Blob> => {
        const response = await api.get('admin/insights/export', { params: { from, to, format }, responseType: 'blob' });
        return response.data;
    },
    /** Store-wide shopper activity totals (no per-shopper data) for the last 7, 30 or 90 days. */
    getActivity: async (days: 7 | 30 | 90): Promise<ActivityInsights> => {
        const response = await api.get('admin/insights/activity', { params: { days } });
        return response.data.data;
    },
};

// Shipping Pricing API
export const shippingAPI = {
    getSettings: async () => {
        const response = await api.get('shipping/settings');
        return response.data;
    },
    updateSettings: async (payload: { buffer_percentage: number; default_fee: number; minimum_fee: number; }) => {
        const response = await api.put('shipping/settings', payload);
        return response.data;
    },
    getRates: async () => {
        const response = await api.get('shipping/rates');
        return response.data;
    },
    upsertRate: async (payload: { state: string; base_fee: number; is_active?: boolean; }) => {
        const response = await api.post('shipping/rates', payload);
        return response.data;
    },
    deleteRate: async (id: string) => {
        const response = await api.delete(`shipping/rates/${id}`);
        return response.data;
    },
    preview: async (payload: { base_fee: number; }) => {
        const response = await api.post('shipping/preview', payload);
        return response.data;
    },
};

// Pickup stations (parks where a logistics company receives parcels). Deactivated, never deleted.
// Adding or editing one needs a recent password check; the interceptor above asks for it.
export type PickupStation = {
    id: string;
    name: string;
    address: string;
    state: string;
    city: string;
    latitude: number;
    longitude: number;
    googlePlaceId: string | null;
    logisticsName: string;
    logisticsPhone: string;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
};

export type PickupStationInput = {
    name: string;
    address: string;
    state: string;
    city: string;
    latitude: number;
    longitude: number;
    googlePlaceId?: string | null;
    logisticsName: string;
    logisticsPhone: string;
};

export const pickupStationsAPI = {
    list: async (): Promise<PickupStation[]> => {
        const response = await api.get('admin/pickup-stations');
        return response.data.data;
    },
    create: async (input: PickupStationInput): Promise<PickupStation> => {
        const response = await api.post('admin/pickup-stations', input);
        return response.data.data;
    },
    update: async (id: string, changes: Partial<PickupStationInput> & { isActive?: boolean }): Promise<PickupStation> => {
        const response = await api.patch(`admin/pickup-stations/${id}`, changes);
        return response.data.data;
    },
};

// The pickup details on an order (snapshot of the station when the order was placed, plus the
// dispatch details), as the orders API returns them.
export type OrderPickup = {
    station_id: string | null;
    station_name: string;
    station_address: string;
    state: string;
    city: string;
    latitude: number;
    longitude: number;
    logistics_name: string;
    logistics_phone: string;
    contact_name: string;
    contact_phone: string;
    driver_name: string | null;
    driver_phone: string | null;
    waybill_number: string | null;
    dispatched_at: string | null;
    ready_at: string | null;
    collected_at: string | null;
};

export type PickupLabel = {
    order_id: string;
    order_number: string;
    order_status: string;
    ordered_at: string;
    customer_name: string;
    customer_phone: string;
    station_name: string;
    station_address: string;
    city: string;
    state: string;
    logistics_name: string;
    logistics_phone: string;
    waybill_number: string | null;
};

export type DispatchInput = { driver_name: string; driver_phone: string; waybill_number?: string };

// Pickup steps on an order. Each returns the updated order. The label shows the customer's name
// and phone, so it needs a recent password check (the interceptor asks for it).
export const pickupOrdersAPI = {
    label: async (orderId: string): Promise<PickupLabel> => {
        const response = await api.get(`admin/pickup-orders/${orderId}/label`);
        return response.data.data;
    },
    dispatch: async (orderId: string, input: DispatchInput) => {
        const response = await api.post(`admin/pickup-orders/${orderId}/dispatch`, input);
        return response.data.data;
    },
    ready: async (orderId: string) => {
        const response = await api.post(`admin/pickup-orders/${orderId}/ready`);
        return response.data.data;
    },
    collected: async (orderId: string) => {
        const response = await api.post(`admin/pickup-orders/${orderId}/collected`);
        return response.data.data;
    },
};


export function resolveImageUrl(path?: string | null): string {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    const base = API_BASE_URL.replace(/\/+$/, '');
    const origin = base.replace(/\/api$/, '');
    return `${origin}/${String(path).replace(/^\/+/, '')}`;
}

// ---- Content manager -------------------------------------------------------------------------
// Rich text is cleaned by the server on save; the admin only ever renders what the server
// returns (see components/ServerHtml.tsx), never the editor's own output.

export type ContentStatus = 'DRAFT' | 'PUBLISHED';
export type SettingKey = 'store' | 'contact' | 'announcement' | 'notices' | 'footer' | 'social' | 'faqPage' | 'aboutPage';
export type HomeSectionType =
    | 'HERO' | 'FEATURES' | 'TOP_RATED' | 'PRODUCTS' | 'FLASH_SALE' | 'NEW_ARRIVALS' | 'BANNER' | 'COLLECTIONS' | 'BRAND_STORY'
    | 'BASED_ON_SEARCH' | 'RECOMMENDED';

export type ContentSetting = {
    key: SettingKey;
    draft: Record<string, unknown> | null;
    published: Record<string, unknown> | null;
    publishedAt: string | null;
    updatedAt: string | null;
    hasUnpublishedChanges: boolean;
};

export type ContentPageSummary = {
    id: string;
    slug: string;
    title: string;
    status: ContentStatus;
    publishedAt: string | null;
    updatedAt: string;
    hasUnpublishedChanges: boolean;
};
export type ContentPageDetail = ContentPageSummary & { body: string; publishedBody: string | null };

export type FaqItem = {
    id: string;
    question: string;
    /** Server-sanitised HTML. */
    answer: string;
    publishedQuestion: string | null;
    publishedAnswer: string | null;
    order: number;
    status: ContentStatus;
    publishedAt: string | null;
    updatedAt: string;
    hasUnpublishedChanges: boolean;
};

export type HomeSection = {
    id: string;
    type: HomeSectionType;
    order: number;
    visible: boolean;
    config: Record<string, unknown>;
    publishedConfig: Record<string, unknown> | null;
    status: ContentStatus;
    publishedAt: string | null;
    updatedAt: string;
    hasUnpublishedChanges: boolean;
};

export type ContentAuditEntry = {
    id: string;
    actorEmail: string;
    action: string;
    entityType: string;
    entityId: string;
    details: Record<string, unknown> | null;
    createdAt: string;
};

/** Field messages from a 400 response ({ "columns.0.title": "Required" }), if any. */
export const contentFieldErrors = (error: unknown): Record<string, string> => {
    if (axios.isAxiosError(error) && error.response?.status === 400 && error.response.data?.fields) {
        return error.response.data.fields as Record<string, string>;
    }
    return {};
};

export const contentAPI = {
    listSettings: async (): Promise<ContentSetting[]> => (await api.get('admin/content/settings')).data.data,
    saveSetting: async (key: SettingKey, value: unknown): Promise<{ key: SettingKey; draft: Record<string, unknown>; updatedAt: string }> =>
        (await api.put(`admin/content/settings/${key}`, { value })).data.data,
    publishSetting: async (key: SettingKey) => (await api.post(`admin/content/settings/${key}/publish`)).data.data,

    listPages: async (): Promise<ContentPageSummary[]> => (await api.get('admin/content/pages')).data.data,
    getPage: async (id: string): Promise<ContentPageDetail> => (await api.get(`admin/content/pages/${id}`)).data.data,
    createPage: async (input: { slug: string; title: string; body: string }): Promise<ContentPageSummary> =>
        (await api.post('admin/content/pages', input)).data.data,
    updatePage: async (id: string, input: { title: string; body: string }): Promise<ContentPageSummary> =>
        (await api.put(`admin/content/pages/${id}`, input)).data.data,
    publishPage: async (id: string) => (await api.post(`admin/content/pages/${id}/publish`)).data.data,
    unpublishPage: async (id: string) => (await api.post(`admin/content/pages/${id}/unpublish`)).data.data,
    deletePage: async (id: string) => (await api.delete(`admin/content/pages/${id}`)).data,

    listFaqs: async (): Promise<FaqItem[]> => (await api.get('admin/content/faqs')).data.data,
    createFaq: async (input: { question: string; answer: string }): Promise<FaqItem> => (await api.post('admin/content/faqs', input)).data.data,
    updateFaq: async (id: string, input: { question: string; answer: string }): Promise<FaqItem> =>
        (await api.put(`admin/content/faqs/${id}`, input)).data.data,
    publishFaq: async (id: string): Promise<FaqItem> => (await api.post(`admin/content/faqs/${id}/publish`)).data.data,
    unpublishFaq: async (id: string): Promise<FaqItem> => (await api.post(`admin/content/faqs/${id}/unpublish`)).data.data,
    deleteFaq: async (id: string) => (await api.delete(`admin/content/faqs/${id}`)).data,
    reorderFaqs: async (ids: string[]) => (await api.put('admin/content/faqs/order', { ids })).data,

    listSections: async (): Promise<HomeSection[]> => (await api.get('admin/content/home-sections')).data.data,
    saveSection: async (id: string, config: unknown): Promise<HomeSection> =>
        (await api.put(`admin/content/home-sections/${id}`, { config })).data.data,
    publishSection: async (id: string): Promise<HomeSection> => (await api.post(`admin/content/home-sections/${id}/publish`)).data.data,
    setSectionVisibility: async (id: string, visible: boolean): Promise<HomeSection> =>
        (await api.patch(`admin/content/home-sections/${id}/visibility`, { visible })).data.data,
    reorderSections: async (ids: string[]) => (await api.put('admin/content/home-sections/order', { ids })).data,

    uploadImage: async (file: File): Promise<string> => {
        const form = new FormData();
        form.append('image', file);
        const response = await api.post('admin/content/images', form, { headers: { 'Content-Type': 'multipart/form-data' } });
        return response.data.data.url;
    },
    previewToken: async (): Promise<{ token: string; expiresIn: number }> => (await api.post('admin/content/preview-token')).data.data,
    audit: async (page = 1): Promise<{ items: ContentAuditEntry[]; total: number; page: number; pageSize: number }> =>
        (await api.get('admin/content/audit', { params: { page } })).data.data,
};
