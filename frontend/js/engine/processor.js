/**
 * Client-side image sampler (exact parity with backend Pillow/NumPy processor)
 * plus a procedural chiaroscuro sample portrait generator.
 */

const offscreen = document.createElement("canvas");
const offCtx = offscreen.getContext("2d", { willReadFrequently: true });

export function computeGridDimensions(format, detail) {
  const [width, height] = format.split("x").map(Number);
  const cw = Number(detail);
  const ch = cw * 1.5;
  const cols = Math.max(1, Math.floor(width / cw));
  const rows = Math.max(1, Math.floor(height / ch));
  return { width, height, cw, ch, cols, rows };
}

export function sampleImageLocally(img, state) {
  const { width, height, cols, rows } = computeGridDimensions(state.format, state.detail);
  offscreen.width = cols;
  offscreen.height = rows;

  const zoom = Number(state.zoom) / 10;
  const focusY = Number(state.focus) / 100;
  const targetAspect = width / height;

  let sw = img.width;
  let sh = img.width / targetAspect;
  if (sh > img.height) {
    sh = img.height;
    sw = sh * targetAspect;
  }
  sw /= zoom;
  sh /= zoom;

  const sx = (img.width - sw) / 2;
  const sy = (img.height - sh) * focusY;

  offCtx.fillStyle = "#000000";
  offCtx.fillRect(0, 0, cols, rows);
  offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);

  const data = offCtx.getImageData(0, 0, cols, rows).data;
  const contrast = Number(state.contrast) / 10;
  const saturation = Number(state.sat) / 10;
  const invert = Boolean(state.invert);

  const total = cols * rows;
  const lum = new Float32Array(total);
  const rgb = new Uint8ClampedArray(total * 3);

  for (let i = 0; i < total; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    const adjusted = Math.min(1, Math.max(0, (gray / 255 - 0.5) * contrast + 0.5));
    lum[i] = invert ? 1 - adjusted : adjusted;
    rgb[i * 3] = gray + (r - gray) * saturation;
    rgb[i * 3 + 1] = gray + (g - gray) * saturation;
    rgb[i * 3 + 2] = gray + (b - gray) * saturation;
  }

  return { width, height, cols, rows, lum, rgb };
}

/**
 * Generates a high-contrast chiaroscuro sculptural portrait PNG blob
 * so users can preview the engine immediately without uploading a file.
 */
export function createSamplePortraitBlob() {
  const w = 720;
  const h = 960;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d");

  // Deep obsidian backdrop with subtle radial rim light
  const bg = c.createRadialGradient(w * 0.44, h * 0.34, 40, w * 0.5, h * 0.46, w * 0.72);
  bg.addColorStop(0, "#242424");
  bg.addColorStop(0.55, "#0a0a0a");
  bg.addColorStop(1, "#000000");
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // Shoulders silhouette
  const torso = c.createLinearGradient(w * 0.25, h * 0.65, w * 0.75, h);
  torso.addColorStop(0, "#d4d4d4");
  torso.addColorStop(0.55, "#454545");
  torso.addColorStop(1, "#080808");
  c.fillStyle = torso;
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.96, w * 0.36, h * 0.28, 0, Math.PI, Math.PI * 2);
  c.fill();

  // Neck
  const neck = c.createLinearGradient(w * 0.38, h * 0.54, w * 0.62, h * 0.72);
  neck.addColorStop(0, "#c8c8c8");
  neck.addColorStop(1, "#2a2a2a");
  c.fillStyle = neck;
  c.fillRect(w * 0.41, h * 0.52, w * 0.18, h * 0.24);

  // Sculpted head with dramatic side key light
  const head = c.createRadialGradient(w * 0.41, h * 0.36, 20, w * 0.5, h * 0.4, w * 0.28);
  head.addColorStop(0, "#ffffff");
  head.addColorStop(0.42, "#bdbdbd");
  head.addColorStop(0.78, "#3a3a3a");
  head.addColorStop(1, "#0b0b0b");
  c.fillStyle = head;
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.39, w * 0.22, h * 0.26, 0, 0, Math.PI * 2);
  c.fill();

  // Facial shadow planes (brow, eye sockets, nose bridge, lips)
  c.fillStyle = "rgba(0, 0, 0, 0.55)";
  c.beginPath();
  c.ellipse(w * 0.42, h * 0.36, 26, 12, -0.08, 0, Math.PI * 2);
  c.ellipse(w * 0.57, h * 0.36, 26, 12, 0.08, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "rgba(255, 255, 255, 0.65)";
  c.beginPath();
  c.ellipse(w * 0.49, h * 0.41, 10, 42, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "rgba(0, 0, 0, 0.72)";
  c.beginPath();
  c.ellipse(w * 0.5, h * 0.51, 34, 9, 0, 0, Math.PI * 2);
  c.fill();

  // Geometric halo arc for editorial contrast
  c.strokeStyle = "rgba(255, 255, 255, 0.38)";
  c.lineWidth = 4;
  c.beginPath();
  c.arc(w * 0.5, h * 0.4, w * 0.31, -Math.PI * 0.85, -Math.PI * 0.15);
  c.stroke();

  return new Promise((resolve) => {
    cv.toBlob((blob) => resolve(blob), "image/png");
  });
}
