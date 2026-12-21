import type { HomeSectionType, SettingKey } from "../../lib/api";

// Form definitions for structured content. Limits mirror the server's zod schemas
// (crysta-fashion-be/src/modules/content/content.schemas.ts); the server enforces them.

export type Field =
  | { kind: "text"; name: string; label: string; max: number; required?: boolean; multiline?: boolean; hint?: string; placeholder?: string }
  | { kind: "link"; name: string; label: string; hint?: string }
  | { kind: "bool"; name: string; label: string }
  | { kind: "image"; name: string; label: string; hint?: string }
  | { kind: "select"; name: string; label: string; options: Array<{ value: string; label: string }> }
  | { kind: "list"; name: string; label: string; itemLabel: string; max: number; min?: number; fields: Field[]; blank: Record<string, unknown> };

const LINK_HINT = "A site path like /products, an https:// link, mailto: or tel:";
const DEFAULT_IMAGE_HINT = "Leave empty to keep the storefront's built-in image.";

const titledText: Field[] = [
  { kind: "text", name: "title", label: "Title", max: 80, required: true },
  { kind: "text", name: "text", label: "Text", max: 400, multiline: true },
];

export const SETTING_FORMS: Record<SettingKey, { title: string; description: string; fields: Field[] }> = {
  store: {
    title: "Store",
    description: "Name, tagline, logo and browser-tab icon.",
    fields: [
      { kind: "text", name: "name", label: "Store name", max: 80, required: true },
      { kind: "text", name: "tagline", label: "Tagline", max: 200, multiline: true },
      { kind: "image", name: "logoUrl", label: "Logo", hint: "Shown in the header. Empty shows the store name." },
      { kind: "image", name: "faviconUrl", label: "Favicon", hint: "Square image, at least 64×64." },
    ],
  },
  contact: {
    title: "Contact details",
    description: "Shown in the footer and on the contact page.",
    fields: [
      { kind: "text", name: "email", label: "Support email", max: 254 },
      { kind: "text", name: "phone", label: "Phone", max: 20, placeholder: "0803 123 4567", hint: "Nigerian mobile number." },
      { kind: "text", name: "whatsapp", label: "WhatsApp number", max: 20, placeholder: "0803 123 4567", hint: "Nigerian mobile number." },
      { kind: "text", name: "address", label: "Address", max: 300, multiline: true },
      { kind: "text", name: "hours", label: "Support hours", max: 120 },
    ],
  },
  announcement: {
    title: "Announcement bar",
    description: "A thin bar above the header on every page.",
    fields: [
      { kind: "bool", name: "enabled", label: "Show the announcement bar" },
      { kind: "text", name: "text", label: "Message", max: 160 },
      { kind: "text", name: "linkLabel", label: "Link text", max: 40 },
      { kind: "link", name: "linkUrl", label: "Link address", hint: LINK_HINT },
    ],
  },
  notices: {
    title: "Delivery and returns notices",
    description: "Short notices shown at checkout and on product pages.",
    fields: [
      { kind: "text", name: "delivery", label: "Delivery notice", max: 500, multiline: true },
      { kind: "text", name: "returns", label: "Returns notice", max: 500, multiline: true },
    ],
  },
  footer: {
    title: "Footer",
    description: "Footer text, link columns, newsletter box and copyright line.",
    fields: [
      { kind: "text", name: "blurb", label: "About text", max: 300, multiline: true },
      {
        kind: "list",
        name: "columns",
        label: "Link columns",
        itemLabel: "Column",
        max: 4,
        blank: { title: "", links: [] },
        fields: [
          { kind: "text", name: "title", label: "Column title", max: 40, required: true },
          {
            kind: "list",
            name: "links",
            label: "Links",
            itemLabel: "Link",
            max: 8,
            blank: { label: "", url: "" },
            fields: [
              { kind: "text", name: "label", label: "Text", max: 40, required: true },
              { kind: "link", name: "url", label: "Address", hint: LINK_HINT },
            ],
          },
        ],
      },
      { kind: "text", name: "newsletterHeading", label: "Newsletter heading", max: 60 },
      { kind: "text", name: "newsletterText", label: "Newsletter text", max: 200, multiline: true },
      { kind: "text", name: "copyright", label: "Copyright line", max: 200, hint: "{year} is replaced with the current year." },
    ],
  },
  social: {
    title: "Social links",
    description: "Icons in the footer. Only https:// profile links.",
    fields: [
      {
        kind: "list",
        name: "links",
        label: "Profiles",
        itemLabel: "Profile",
        max: 8,
        blank: { platform: "instagram", url: "" },
        fields: [
          {
            kind: "select",
            name: "platform",
            label: "Platform",
            options: [
              { value: "instagram", label: "Instagram" },
              { value: "facebook", label: "Facebook" },
              { value: "x", label: "X (Twitter)" },
              { value: "tiktok", label: "TikTok" },
              { value: "youtube", label: "YouTube" },
              { value: "whatsapp", label: "WhatsApp" },
            ],
          },
          { kind: "link", name: "url", label: "Profile link", hint: "https:// only" },
        ],
      },
    ],
  },
  faqPage: {
    title: "FAQ page heading",
    description: "The coloured panel beside the questions.",
    fields: [
      { kind: "text", name: "eyebrow", label: "Small label", max: 40 },
      { kind: "text", name: "heading", label: "Heading", max: 160, required: true, multiline: true },
      { kind: "text", name: "intro", label: "Intro", max: 400, multiline: true },
    ],
  },
  aboutPage: {
    title: "About page",
    description: "Heading, intro, the “What matters here” list and the three cards. The layout stays the same.",
    fields: [
      { kind: "text", name: "eyebrow", label: "Small label", max: 40 },
      { kind: "text", name: "heading", label: "Heading", max: 160, required: true, multiline: true },
      { kind: "text", name: "intro", label: "Intro", max: 1000, multiline: true },
      { kind: "text", name: "highlightsTitle", label: "List title", max: 60 },
      { kind: "list", name: "highlights", label: "List items", itemLabel: "Item", max: 6, blank: { title: "", text: "" }, fields: titledText },
      { kind: "list", name: "cards", label: "Cards", itemLabel: "Card", max: 6, blank: { title: "", text: "" }, fields: titledText },
    ],
  },
};

/** Settings shown on the "Site settings" tab (About has its own tab). */
export const SITE_SETTING_KEYS: SettingKey[] = ["store", "contact", "announcement", "notices", "footer", "social", "faqPage"];

const sectionHeading: Field[] = [
  { kind: "text", name: "eyebrow", label: "Small label", max: 60 },
  { kind: "text", name: "heading", label: "Heading", max: 120 },
  { kind: "text", name: "intro", label: "Intro", max: 300, multiline: true },
];

export const SECTION_FORMS: Record<HomeSectionType, { title: string; fields: Field[]; note?: string }> = {
  HERO: {
    title: "Hero slider",
    fields: [
      {
        kind: "list",
        name: "slides",
        label: "Slides",
        itemLabel: "Slide",
        min: 1,
        max: 6,
        blank: { eyebrow: "", title: "", accent: "", description: "", ctaLabel: "", ctaLink: "", imageUrl: "" },
        fields: [
          { kind: "text", name: "eyebrow", label: "Small label", max: 60 },
          { kind: "text", name: "title", label: "Title", max: 120, required: true },
          { kind: "text", name: "accent", label: "Accent line", max: 160 },
          { kind: "text", name: "description", label: "Description", max: 300, multiline: true },
          { kind: "text", name: "ctaLabel", label: "Button text", max: 40 },
          { kind: "link", name: "ctaLink", label: "Button link", hint: LINK_HINT },
          { kind: "image", name: "imageUrl", label: "Background image", hint: DEFAULT_IMAGE_HINT },
        ],
      },
    ],
  },
  FEATURES: {
    title: "Feature badges",
    fields: [
      {
        kind: "list",
        name: "items",
        label: "Badges",
        itemLabel: "Badge",
        max: 8,
        blank: { label: "", imageUrl: "" },
        fields: [
          { kind: "text", name: "label", label: "Label", max: 40, required: true },
          { kind: "image", name: "imageUrl", label: "Icon", hint: DEFAULT_IMAGE_HINT },
        ],
      },
    ],
  },
  TOP_RATED: { title: "Top rated products", fields: sectionHeading, note: "Products are picked automatically by rating." },
  PRODUCTS: { title: "Featured products", fields: sectionHeading, note: "Products come from the catalogue." },
  FLASH_SALE: {
    title: "Flash sale banner",
    fields: [],
    note: "Shown only while a flash sale is running, with an \"On sale now\" row of sale products. Edit it under Flash Sales.",
  },
  NEW_ARRIVALS: { title: "New arrivals", fields: sectionHeading, note: "Shows the newest products." },
  BASED_ON_SEARCH: {
    title: "Based on your search",
    fields: sectionHeading,
    note: "Products matching each shopper's recent searches and browsed categories. Only shoppers who allowed personalisation and have searched or browsed see it; it stays hidden for everyone else.",
  },
  RECOMMENDED: {
    title: "Recommended for you",
    fields: [
      ...sectionHeading,
      {
        kind: "text",
        name: "fallbackHeading",
        label: "Heading without personalisation",
        max: 120,
        required: true,
        hint: "Shown instead of the heading to shoppers who declined personalisation or have no history yet. They see featured and top-rated products.",
      },
    ],
    note: "Rules only, no AI: top-rated products from the shopper's categories (views, wishlist, past orders), never items in their cart or already bought.",
  },
  BANNER: {
    title: "Promo banner",
    fields: [
      { kind: "text", name: "eyebrow", label: "Small label", max: 60 },
      { kind: "text", name: "heading", label: "Heading", max: 120, required: true },
      { kind: "text", name: "highlight", label: "Highlighted words", max: 60, hint: "Shown in colour after the heading." },
      { kind: "text", name: "ctaLabel", label: "Button text", max: 40 },
      { kind: "link", name: "ctaLink", label: "Button link", hint: LINK_HINT },
      { kind: "image", name: "imageUrl", label: "Background image", hint: DEFAULT_IMAGE_HINT },
    ],
  },
  COLLECTIONS: {
    title: "Collections",
    fields: [
      { kind: "text", name: "heading", label: "Heading", max: 120 },
      { kind: "text", name: "intro", label: "Intro", max: 300, multiline: true },
      {
        kind: "list",
        name: "items",
        label: "Collections",
        itemLabel: "Collection",
        max: 8,
        blank: { name: "", description: "", imageUrl: "", link: "/products" },
        fields: [
          { kind: "text", name: "name", label: "Name", max: 60, required: true },
          { kind: "text", name: "description", label: "Description", max: 200, multiline: true },
          { kind: "image", name: "imageUrl", label: "Image", hint: DEFAULT_IMAGE_HINT },
          { kind: "link", name: "link", label: "Link", hint: LINK_HINT },
        ],
      },
    ],
  },
  BRAND_STORY: {
    title: "Brand story",
    fields: [
      { kind: "text", name: "heading", label: "Heading", max: 120, required: true },
      { kind: "text", name: "intro", label: "Intro", max: 500, multiline: true },
      { kind: "image", name: "imageUrl", label: "Image", hint: DEFAULT_IMAGE_HINT },
      {
        kind: "list",
        name: "points",
        label: "Points",
        itemLabel: "Point",
        max: 6,
        blank: { title: "", description: "" },
        fields: [
          { kind: "text", name: "title", label: "Title", max: 60, required: true },
          { kind: "text", name: "description", label: "Description", max: 200, multiline: true },
        ],
      },
      { kind: "text", name: "ctaLabel", label: "Button text", max: 40 },
      { kind: "link", name: "ctaLink", label: "Button link", hint: LINK_HINT },
    ],
  },
};

/**
 * The form for a section type. A type this admin doesn't know yet (the server is newer) gets a
 * plain entry with no fields, so the page still loads and it can be moved or hidden.
 */
export const sectionForm = (type: string): { title: string; fields: Field[]; note?: string } =>
  SECTION_FORMS[type as HomeSectionType] ?? {
    title: type,
    fields: [],
    note: "This section type is newer than this admin. Update the admin to edit it; you can still move or hide it.",
  };

/** An empty value for a form, used when a setting has never been saved. */
export const blankFor = (fields: Field[]): Record<string, unknown> =>
  Object.fromEntries(
    fields.map((field) => [field.name, field.kind === "bool" ? false : field.kind === "list" ? [] : field.kind === "select" ? field.options[0].value : ""]),
  );
