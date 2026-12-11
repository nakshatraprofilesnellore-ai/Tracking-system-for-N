/** 
 * TR System / Drive shared theme engine.
 * Client-side preview and local draft helpers only. Server-side authorization is mandatory
 * for approvals, scheduled publishing, version history and cross-device distribution.
 */
export const THEME_SCHEMA_VERSION = 1;

export const BUILTIN_THEMES = [
  { id: "professional", name: "Professional", mode: "light", colors: { background:"#f3f6fb", surface:"#ffffff", text:"#182235", muted:"#718096", accent:"#e87932", border:"#e5eaf1" }, radius:14, font:"system" },
  { id: "midnight", name: "Midnight", mode: "dark", colors: { background:"#101827", surface:"#1b293d", text:"#f4f7fb", muted:"#a8b5c7", accent:"#70a5ff", border:"#314158" }, radius:14, font:"system" },
  { id: "ocean-gradient", name: "Ocean Gradient", mode: "light", colors: { background:"#eaf3ff", surface:"#ffffff", text:"#18314d", muted:"#65809d", accent:"#2878c7", border:"#d5e5f6" }, gradient:"linear-gradient(135deg,#eaf3ff,#d9eaff)", radius:16, font:"system" },
  { id: "emerald", name: "Emerald", mode: "light", colors: { background:"#eff8f3", surface:"#ffffff", text:"#17382b", muted:"#688675", accent:"#15966a", border:"#d8eade" }, radius:14, font:"system" },
  { id: "glass", name: "Glass", mode: "light", colors: { background:"#e9eef8", surface:"#f9fbff", text:"#1c2940", muted:"#71809b", accent:"#7866d9", border:"#d7deee" }, radius:18, font:"system" },
  { id: "minimal", name: "Minimal", mode: "light", colors: { background:"#f7f7f5", surface:"#ffffff", text:"#242424", muted:"#777777", accent:"#555555", border:"#e7e7e3" }, radius:8, font:"system" },
  { id: "sunset", name: "Sunset", mode: "light", colors: { background:"#fff2ed", surface:"#ffffff", text:"#45251f", muted:"#9a7169", accent:"#e45b45", border:"#f3d9d1" }, radius:16, font:"system" },
  { id: "vibrant", name: "Vibrant", mode: "light", colors: { background:"#f4f0ff", surface:"#ffffff", text:"#2b2050", muted:"#8074a4", accent:"#8055df", border:"#e2dafa" }, radius:16, font:"system" }
];

const COLOR_KEYS = ["background", "surface", "text", "muted", "accent", "border"];
const SAFE_FONTS = new Set(["system", "Arial", "Segoe UI", "Roboto", "Inter", "Verdana"]);
const hex = v => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const clamp = (n, min, max) => Math.min(max, Math.max(min, Number(n) || min));

export function validateTheme(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Theme must be a JSON object.");
  const source = input.theme && typeof input.theme === "object" ? input.theme : input;
  const colors = {};
  const rawColors = source.colors && typeof source.colors === "object" ? source.colors : {};
  for (const key of COLOR_KEYS) {
    const value = rawColors[key] ?? source[key];
    if (hex(value)) colors[key] = value.toLowerCase();
  }
  const base = BUILTIN_THEMES[0];
  for (const key of COLOR_KEYS) colors[key] ??= base.colors[key];
  const mode = source.mode === "dark" ? "dark" : "light";
  const font = SAFE_FONTS.has(source.font) ? source.font : "system";
  const radius = clamp(source.radius ?? base.radius, 0, 28);
  const gradient = typeof source.gradient === "string" &&
    /^linear-gradient\((?:\d{1,3}deg|to (?:right|left|top|bottom)),\s*#[0-9a-f]{6},\s*#[0-9a-f]{6}\)$/i.test(source.gradient)
    ? source.gradient : null;
  return { schemaVersion: THEME_SCHEMA_VERSION, id: String(source.id || "custom").slice(0,64), name: String(source.name || "Imported theme").slice(0,80), mode, colors, radius, font, ...(gradient ? {gradient} : {}) };
}

export function parseThemeImport(filename, text) {
  const ext = String(filename).split(".").pop().toLowerCase();
  if (ext === "json") return { theme: validateTheme(JSON.parse(text)), warnings: [] };
  if (!["css", "html", "htm"].includes(ext)) throw new Error("Text import supports JSON, CSS and HTML. Images need a separate image-colour analysis step.");
  // Extract only literal hex colour tokens. Never evaluate CSS, HTML, scripts or event handlers.
  const found = [...String(text).matchAll(/(?:--([\w-]+)|\b(background-color|color|border-color)\b)\s*:\s*(#[0-9a-f]{6})/gi)];
  const colors = {};
  for (const m of found) {
    const token = (m[1] || m[2] || "").toLowerCase();
    const value = m[3].toLowerCase();
    if (/accent|primary/.test(token)) colors.accent = value;
    else if (/background/.test(token)) colors.background = value;
    else if (/surface|card/.test(token)) colors.surface = value;
    else if (/muted|secondary/.test(token)) colors.muted = value;
    else if (/border/.test(token)) colors.border = value;
    else if (token === "color") colors.text = value;
  }
  const theme = validateTheme({ name: "Imported theme", colors });
  return { theme, warnings: ["Imported markup and styles were inspected as text only; no uploaded code was executed.", "Layout, images, icons and unsupported font declarations require manual adjustment."] };
}

export function applyTheme(theme, root = document.documentElement) {
  const safe = validateTheme(theme);
  const c = safe.colors;
  root.dataset.theme = safe.id;
  root.dataset.mode = safe.mode;
  root.style.setProperty("--app-bg", c.background);
  root.style.setProperty("--app-surface", c.surface);
  root.style.setProperty("--app-text", c.text);
  root.style.setProperty("--app-muted", c.muted);
  root.style.setProperty("--app-accent", c.accent);
  root.style.setProperty("--app-border", c.border);
  root.style.setProperty("--app-radius", safe.radius + "px");
  root.style.setProperty("--app-font", safe.font === "system" ? "system-ui, sans-serif" : safe.font + ", sans-serif");
  root.style.setProperty("--app-gradient", safe.gradient || c.background);
  return safe;
}

export function saveLocalDraft(theme, storage = globalThis.localStorage) {
  const safe = validateTheme(theme);
  const drafts = JSON.parse(storage.getItem("tr-theme-drafts") || "[]");
  const next = [{ ...safe, updatedAt: new Date().toISOString() }, ...drafts.filter(x => x.id !== safe.id)].slice(0,30);
  storage.setItem("tr-theme-drafts", JSON.stringify(next));
  return next[0];
}

export function createRelease(theme, target, publishAt = null) {
  const safe = validateTheme(theme);
  if (!["owner", "driver", "both"].includes(target)) throw new Error("Invalid theme target.");
  const targets = target === "owner" ? ["owner_android", "owner_windows"] :
    target === "driver" ? ["driver_android", "driver_windows"] :
    ["owner_android", "owner_windows", "driver_android", "driver_windows"];
  return {
    releaseId: crypto.randomUUID(), theme: safe, target, targets,
    status: target === "driver" || target === "both" ? "awaiting_owner_approval" : "owner_preview",
    requiresOwnerApproval: target === "driver" || target === "both",
    approvedByOwnerUid: null, approvedAt: null,
    publishAt: publishAt ? new Date(publishAt).toISOString() : null,
    createdAt: new Date().toISOString(), version: null
  };
}

/** UI state helper only. Backend must independently verify Owner identity and approval. */
export function approveDriverRelease(release, ownerUid) {
  if (!release?.requiresOwnerApproval || !ownerUid) throw new Error("Owner approval is required.");
  if (release.status !== "awaiting_owner_approval") throw new Error("Release is not awaiting approval.");
  return { ...release, status: release.publishAt ? "approved_scheduled" : "approved_ready", approvedByOwnerUid: ownerUid, approvedAt: new Date().toISOString() };
}
