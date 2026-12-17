import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ExternalLink, FileText } from "lucide-react";
import { toast } from "react-toastify";
import { contentAPI } from "../../lib/api";
import { SettingsTab } from "./SettingsTab";
import { HomepageTab } from "./HomepageTab";
import { FaqTab } from "./FaqTab";
import { PagesTab } from "./PagesTab";
import { ActivityTab } from "./ActivityTab";
import { SITE_SETTING_KEYS } from "./specs";

const TABS = [
  { id: "settings", label: "Site settings" },
  { id: "homepage", label: "Homepage" },
  { id: "faq", label: "FAQ" },
  { id: "about", label: "About" },
  { id: "pages", label: "Policies & pages" },
  { id: "activity", label: "Activity" },
] as const;
type TabId = (typeof TABS)[number]["id"];

// Where the storefront runs. The preview opens <storefront>/preview with the token in the URL
// fragment, which browsers never send to a server, so it can't end up in access logs.
const STOREFRONT_URL = (import.meta.env.VITE_STOREFRONT_URL || "").replace(/\/+$/, "");

export default function ContentManager() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: TabId = TABS.some((item) => item.id === requested) ? (requested as TabId) : "settings";
  const [opening, setOpening] = useState(false);

  const openPreview = async () => {
    // Open the tab first (inside the click), so pop-up blockers allow it.
    const preview = window.open("about:blank", "_blank");
    setOpening(true);
    try {
      const { token } = await contentAPI.previewToken();
      if (preview) {
        preview.opener = null;
        preview.location.href = `${STOREFRONT_URL}/preview#token=${encodeURIComponent(token)}`;
      }
    } catch {
      preview?.close();
      toast.error("Could not start the preview.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <FileText className="h-7 w-7 text-gray-700" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Content</h1>
            <p className="text-sm text-gray-500">Saving keeps changes as a draft. Customers see them only after you publish.</p>
          </div>
        </div>
        {STOREFRONT_URL && (
          <button
            type="button"
            disabled={opening}
            onClick={openPreview}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
            title="Opens the storefront showing all saved drafts, for 10 minutes"
          >
            <ExternalLink className="h-4 w-4" /> Preview drafts on the storefront
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Content sections" className="mb-6 flex flex-wrap gap-1 border-b border-gray-200">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setParams({ tab: item.id })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === item.id ? "border-green-600 text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "settings" && <SettingsTab keys={SITE_SETTING_KEYS} />}
        {tab === "homepage" && <HomepageTab />}
        {tab === "faq" && <FaqTab />}
        {tab === "about" && <SettingsTab keys={["aboutPage"]} />}
        {tab === "pages" && <PagesTab />}
        {tab === "activity" && <ActivityTab />}
      </div>
    </div>
  );
}
