/**
 * Centralized reactive application state for NameArt Studio.
 */

const initialState = {
  word: "AMPARISH",
  mode: "mono",
  format: "720x1280",
  bg: "#000000",
  ink: "#ffffff",
  detail: 10,
  contrast: 18,
  sat: 14,
  zoom: 10,
  focus: 40,
  invert: false,
  mReveal: true,
  mWave: true,
  mShimmer: true,
  mScan: true,
  mTouch: true,
  activePresetId: null,
  apiOnline: false,
  engineMode: "READY",
  recording: false,
};

let state = { ...initialState };
const listeners = new Set();

export function getState() {
  return state;
}

export function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener(state, patch);
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function applyPresetToState(preset) {
  setState({
    word: preset.word,
    mode: preset.mode,
    format: preset.format,
    bg: preset.bg,
    ink: preset.ink,
    detail: preset.detail,
    contrast: preset.contrast,
    sat: preset.sat,
    zoom: preset.zoom,
    focus: preset.focus,
    invert: Boolean(preset.invert),
    mReveal: Boolean(preset.m_reveal),
    mWave: Boolean(preset.m_wave),
    mShimmer: Boolean(preset.m_shimmer),
    mScan: Boolean(preset.m_scan),
    mTouch: Boolean(preset.m_touch),
    activePresetId: preset.id,
  });
}
