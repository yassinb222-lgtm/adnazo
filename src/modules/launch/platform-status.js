/**
 * Official platform credential status (Phase 9.3)
 * Read-only env inspection. Does NOT call Meta or Google APIs.
 */
const PLACEHOLDER = /^(changeme|xxx+|your[-_].+|todo|placeholder|none|null|undefined|replace.?me|<.*>)$/i;

function firstEnv(keys) {
    for (const key of keys) {
        const value = process.env[key];
        if (value != null && String(value).trim() !== "") return { key, value: String(value).trim() };
    }
    return { key: keys[0], value: "" };
}

function classify(value, kind) {
    const raw = String(value || "").trim();
    if (!raw) return "missing";
    if (PLACEHOLDER.test(raw)) return "invalid";
    if (kind === "secret" && raw.length < 8) return "invalid";
    if (kind === "id" && raw.length < 3) return "invalid";
    if (kind === "google_client" && !/googleusercontent\.com|\.apps\.googleusercontent/i.test(raw) && !/^AIza/i.test(raw)) {
        if (raw.length < 12) return "invalid";
    }
    return "configured";
}

function mask(value) {
    const raw = String(value || "");
    if (!raw) return null;
    if (raw.length <= 6) return "••••";
    return `${raw.slice(0, 3)}••••${raw.slice(-2)}`;
}

const META_FIELDS = [
    { id: "app_id", label: "Meta App ID", keys: ["META_APP_ID", "FACEBOOK_APP_ID"], kind: "id" },
    { id: "app_secret", label: "Meta App Secret", keys: ["META_APP_SECRET", "FACEBOOK_APP_SECRET"], kind: "secret" },
    { id: "access_token", label: "Meta Access Token", keys: ["META_ACCESS_TOKEN", "META_ADS_ARCHIVE_TOKEN", "FACEBOOK_ACCESS_TOKEN"], kind: "secret" },
    { id: "pixel_id", label: "Meta Pixel ID", keys: ["META_PIXEL_ID", "FACEBOOK_PIXEL_ID"], kind: "id" }
];

const GOOGLE_FIELDS = [
    { id: "client_id", label: "Google Client ID", keys: ["GOOGLE_CLIENT_ID"], kind: "google_client" },
    { id: "client_secret", label: "Google Client Secret", keys: ["GOOGLE_CLIENT_SECRET"], kind: "secret" },
    { id: "api_key", label: "Google Ads Transparency Key", keys: ["GOOGLE_ADS_TRANSPARENCY_KEY", "GOOGLE_ADS_TRANSPARENCY_API_KEY", "GOOGLE_API_KEY"], kind: "secret" }
];

function inspectFields(fields) {
    return fields.map((field) => {
        const found = firstEnv(field.keys);
        const status = classify(found.value, field.kind);
        return {
            id: field.id,
            label: field.label,
            env_keys: field.keys,
            env_key_used: found.value ? found.key : field.keys[0],
            status,
            configured: status === "configured",
            masked_value: status === "missing" ? null : mask(found.value)
        };
    });
}

function providerSummary(fields) {
    const statuses = fields.map((f) => f.status);
    if (statuses.every((s) => s === "configured")) return "configured";
    if (statuses.some((s) => s === "invalid")) return "invalid";
    if (statuses.some((s) => s === "configured")) return "invalid";
    return "missing";
}

function getPlatformStatus() {
    const meta_fields = inspectFields(META_FIELDS);
    const google_fields = inspectFields(GOOGLE_FIELDS);
    const meta = providerSummary(meta_fields);
    const google = providerSummary(google_fields);
    return {
        connected: false,
        outbound_calls: false,
        generated_at: new Date().toISOString(),
        providers: {
            meta: {
                id: "meta",
                label: "Meta",
                status: meta,
                fields: meta_fields,
                note: "Preparation only. No live Graph API connection."
            },
            google: {
                id: "google",
                label: "Google",
                status: google,
                fields: google_fields,
                note: "Preparation only. No live Google Ads API connection."
            }
        },
        diagnostics: {
            node_env: process.env.NODE_ENV || "development",
            site_url: process.env.SITE_URL || process.env.APP_URL || null,
            meta_ready: meta === "configured",
            google_ready: google === "configured",
            next_step: "Store production credentials in environment variables. Do not connect live APIs until review."
        }
    };
}

module.exports = {
    classify,
    mask,
    getPlatformStatus,
    META_FIELDS,
    GOOGLE_FIELDS
};
