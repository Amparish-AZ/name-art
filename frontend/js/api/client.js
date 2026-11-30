/**
 * Hybrid API client for NameArt Studio.
 * Uses the Python aiohttp backend when available and falls back cleanly
 * to localStorage persistence when deployed as a static site (e.g., GitHub Pages).
 */

const LOCAL_PRESETS_KEY = "nameart.studio.presets.v1";
const LOCAL_GALLERY_KEY = "nameart.studio.gallery.v1";

const DEFAULT_LOCAL_PRESETS = [
  {
    id: "preset-noir",
    name: "Noir Monochrome",
    word: "AMPARISH",
    mode: "mono",
    format: "720x1280",
    bg: "#000000",
    ink: "#ffffff",
    detail: 10,
    contrast: 20,
    sat: 14,
    zoom: 10,
    focus: 40,
    invert: false,
    m_reveal: true,
    m_wave: true,
    m_shimmer: true,
    m_scan: true,
    m_touch: true,
  },
  {
    id: "preset-paper",
    name: "Gallery Paper (Inverted)",
    word: "MONOLITH",
    mode: "mono",
    format: "800x800",
    bg: "#ffffff",
    ink: "#0a0a0a",
    detail: 9,
    contrast: 22,
    sat: 10,
    zoom: 10,
    focus: 40,
    invert: true,
    m_reveal: true,
    m_wave: true,
    m_shimmer: false,
    m_scan: false,
    m_touch: true,
  },
  {
    id: "preset-color",
    name: "Editorial Color",
    word: "PORTRAIT",
    mode: "color",
    format: "720x1280",
    bg: "#000000",
    ink: "#ffffff",
    detail: 10,
    contrast: 18,
    sat: 16,
    zoom: 10,
    focus: 40,
    invert: false,
    m_reveal: true,
    m_wave: true,
    m_shimmer: true,
    m_scan: true,
    m_touch: true,
  },
  {
    id: "preset-phosphor",
    name: "Phosphor Terminal",
    word: "SIGNAL",
    mode: "neon",
    format: "960x720",
    bg: "#000000",
    ink: "#ffffff",
    detail: 11,
    contrast: 21,
    sat: 14,
    zoom: 10,
    focus: 40,
    invert: false,
    m_reveal: true,
    m_wave: false,
    m_shimmer: true,
    m_scan: true,
    m_touch: true,
  },
];

let backendAvailable = false;

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function ensureLocalPresets() {
  const existing = readLocalJson(LOCAL_PRESETS_KEY, null);
  if (Array.isArray(existing) && existing.length > 0) {
    return existing;
  }
  writeLocalJson(LOCAL_PRESETS_KEY, DEFAULT_LOCAL_PRESETS);
  return [...DEFAULT_LOCAL_PRESETS];
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export async function checkHealth() {
  try {
    const res = await requestJson("./api/health");
    backendAvailable = res.status === "ok";
    return backendAvailable;
  } catch {
    backendAvailable = false;
    return false;
  }
}

export async function processImageOnServer(file, state) {
  const form = new FormData();
  form.append("image", file);
  form.append("format", state.format);
  form.append("detail", String(state.detail));
  form.append("zoom", String(state.zoom / 10));
  form.append("focus", String(state.focus / 100));
  form.append("contrast", String(state.contrast / 10));
  form.append("saturation", String(state.sat / 10));
  form.append("invert", String(Boolean(state.invert)));

  return requestJson("./api/process", {
    method: "POST",
    body: form,
  });
}

export async function fetchPresets() {
  if (!backendAvailable) {
    return ensureLocalPresets();
  }
  const data = await requestJson("./api/presets");
  return data.presets || [];
}

export async function createPreset(name, state) {
  const payload = {
    name,
    word: state.word,
    mode: state.mode,
    format: state.format,
    bg: state.bg,
    ink: state.ink,
    detail: Number(state.detail),
    contrast: Number(state.contrast),
    sat: Number(state.sat),
    zoom: Number(state.zoom),
    focus: Number(state.focus),
    invert: Boolean(state.invert),
    m_reveal: Boolean(state.mReveal),
    m_wave: Boolean(state.mWave),
    m_shimmer: Boolean(state.mShimmer),
    m_scan: Boolean(state.mScan),
    m_touch: Boolean(state.mTouch),
  };

  if (!backendAvailable) {
    const presets = ensureLocalPresets();
    const created = {
      ...payload,
      id: `local-${Date.now().toString(36)}`,
      created_at: new Date().toISOString(),
    };
    presets.push(created);
    writeLocalJson(LOCAL_PRESETS_KEY, presets);
    return created;
  }

  const data = await requestJson("./api/presets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return data.preset;
}

export async function deletePreset(presetId) {
  if (!backendAvailable) {
    const presets = ensureLocalPresets().filter((p) => p.id !== presetId);
    writeLocalJson(LOCAL_PRESETS_KEY, presets);
    return { deleted: presetId };
  }
  return requestJson(`./api/presets/${encodeURIComponent(presetId)}`, {
    method: "DELETE",
  });
}

export async function fetchGallery() {
  if (!backendAvailable) {
    return readLocalJson(LOCAL_GALLERY_KEY, []);
  }
  const data = await requestJson("./api/gallery");
  return data.items || [];
}

export async function saveGallerySnapshot({ title, word, mode, format, imageData }) {
  if (!backendAvailable) {
    const items = readLocalJson(LOCAL_GALLERY_KEY, []);
    const item = {
      id: `local-${Date.now().toString(36)}`,
      title,
      word,
      mode,
      format,
      image_url: imageData,
      created_at: new Date().toISOString(),
    };
    items.unshift(item);
    writeLocalJson(LOCAL_GALLERY_KEY, items.slice(0, 24));
    return item;
  }

  const data = await requestJson("./api/gallery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      word,
      mode,
      format,
      image_data: imageData,
    }),
  });
  return data.item;
}

export async function deleteGalleryItem(itemId) {
  if (!backendAvailable) {
    const items = readLocalJson(LOCAL_GALLERY_KEY, []).filter((item) => item.id !== itemId);
    writeLocalJson(LOCAL_GALLERY_KEY, items);
    return { deleted: itemId };
  }
  return requestJson(`./api/gallery/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}
