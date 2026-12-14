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

// Session token storage. The access token lives 15 minutes; the refresh token (7 days)
// is also set by the API as an httpOnly cookie, and kept here as a fallback for
// browsers that block cross-site cookies.
const ACCESS_TOKEN_KEY = 'authToken';
const REFRESH_TOKEN_KEY = 'adminRefreshToken';

export const tokenStorage = {
    getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
    getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
    setTokens: (accessToken?: string, refreshToken?: string) => {
        if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
        if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    },
    clear: () => {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
    },
};

// Separate client for the refresh call: no interceptors (so a failed refresh can't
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
    refreshToken?: string;
    user: Admin;
};

// Concurrent 401s share one refresh request instead of each starting their own.
let refreshInFlight: Promise<RefreshResponse> | null = null;

const refreshSession = (): Promise<RefreshResponse> => {
    if (!refreshInFlight) {
        const refreshToken = tokenStorage.getRefreshToken();
        refreshInFlight = refreshClient
            .post<RefreshResponse>('admin/refresh-token', refreshToken ? { refreshToken } : {})
            .then(({ data }) => {
                tokenStorage.setTokens(data.accessToken, data.refreshToken);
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

// Add auth token to requests if available
api.interceptors.request.use((config) => {
    const token = tokenStorage.getAccessToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// On 401: refresh the session once and retry the request. Only if the refresh
// itself fails is the admin sent back to /auth.
api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;
        const isAuthEndpoint = /admin\/(admin-login|refresh-token)/.test(originalRequest?.url || '');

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

// Auth API
export const authAPI = {
    // Creates another admin account. Requires the caller to be signed in as an admin;
    // it does not sign the new admin in. The first admin is created with the backend's
    // `npm run create-admin` script.
    createAdmin: async (name: string, email: string, password: string) => {
        const response = await api.post('admin/admin-signup', { name, email, password });
        return response.data;
    },

    signIn: async (email: string, password: string) => {
        const response = await api.post('admin/admin-login', { email, password }, { withCredentials: true });
        const data = response.data;
        return {
            admin: data.user,
            token: data.accessToken,
            refreshToken: data.refreshToken,
        };
    },

    getProfile: async () => {
        const response = await api.get('admin/profile');
        return response.data;
    },

    signOut: async () => {
        const response = await api.post('admin/admin-signout', {}, { withCredentials: true });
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
    resendOtp: async (email: string) => {
        const response = await api.post('admin/request-new-otp', { email });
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


export function resolveImageUrl(path?: string | null): string {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    const base = API_BASE_URL.replace(/\/+$/, '');
    const origin = base.replace(/\/api$/, '');
    return `${origin}/${String(path).replace(/^\/+/, '')}`;
}
