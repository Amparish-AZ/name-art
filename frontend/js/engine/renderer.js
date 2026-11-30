/**
 * 60fps Canvas typographic portrait renderer.
 */

import { computeGridDimensions } from "./processor.js";

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export class PortraitRenderer {
  constructor(canvas, getState) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.getState = getState;

    this.width = 720;
    this.height = 1280;
    this.cols = 0;
    this.rows = 0;
    this.cw = 10;
    this.ch = 15;
    this.chars = ["N", "A", "M", "E"];
    this.lum = null;
    this.rgb = null;
    this.rnd = new Float32Array(0);
    this.hasImage = false;
    this.t0 = performance.now();
    this.pointer = { x: -999, y: -999 };
    this.rafId = null;

    this._bindPointer();
  }

  _bindPointer() {
    const updatePos = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const point = event.touches ? event.touches[0] : event;
      if (!point) return;
      this.pointer.x = ((point.clientX - rect.left) * this.width) / rect.width;
      this.pointer.y = ((point.clientY - rect.top) * this.height) / rect.height;
    };
    this.canvas.addEventListener("pointermove", updatePos);
    this.canvas.addEventListener("pointerdown", updatePos);
    this.canvas.addEventListener("pointerleave", () => {
      this.pointer.x = -999;
      this.pointer.y = -999;
    });
  }

  updateTypography() {
    const state = this.getState();
    const dims = computeGridDimensions(state.format, state.detail);
    this.width = dims.width;
    this.height = dims.height;
    this.cw = dims.cw;
    this.ch = dims.ch;
    this.canvas.width = dims.width;
    this.canvas.height = dims.height;

    const cleanWord = (state.word || "").replace(/\s+/g, "·").trim();
    this.chars = [...(cleanWord || "NAME")];

    if (this.cols !== dims.cols || this.rows !== dims.rows) {
      this.cols = dims.cols;
      this.rows = dims.rows;
      this.rnd = new Float32Array(this.cols * this.rows).map(Math.random);
    }
    return dims;
  }

  applyGridData(grid) {
    this.width = grid.width;
    this.height = grid.height;
    this.canvas.width = grid.width;
    this.canvas.height = grid.height;

    if (this.cols !== grid.cols || this.rows !== grid.rows) {
      this.cols = grid.cols;
      this.rows = grid.rows;
      this.rnd = new Float32Array(this.cols * this.rows).map(Math.random);
    }

    this.lum = grid.lum instanceof Float32Array ? grid.lum : new Float32Array(grid.lum);
    this.rgb =
      grid.rgb instanceof Uint8ClampedArray ? grid.rgb : new Uint8ClampedArray(grid.rgb);
    this.hasImage = true;
  }

  replayIntro() {
    this.t0 = performance.now();
  }

  start() {
    if (this.rafId !== null) return;
    const loop = (now) => {
      this.renderFrame(now);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  renderFrame(now) {
    const state = this.getState();
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;

    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, W, H);

    if (!this.hasImage || !this.lum || !this.rgb) return;

    const time = (now - this.t0) / 1000;
    const reveal = state.mReveal ? Math.min(1.2, time / 2.2) : 2;
    const ink = hexToRgb(state.ink);
    const radius = 110;
    const cellW = W / this.cols;
    const cellH = H / this.rows;
    const charCount = this.chars.length;

    ctx.font = `700 ${this.ch * 0.95}px "Courier New", ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const i = y * this.cols + x;
        let b = this.lum[i];
        if (b < 0.05) continue;
        if (this.rnd[i] * 0.55 + (y / this.rows) * 0.5 > reveal) continue;

        if (state.mWave) {
          b += Math.sin(time * 1.7 + x * 0.17 + y * 0.1) * 0.06;
        }
        if (state.mShimmer) {
          b += (Math.random() - 0.5) * 0.12;
        }

        let px = x * cellW + cellW / 2;
        let py = y * cellH + cellH / 2;

        if (state.mTouch) {
          const dx = px - this.pointer.x;
          const dy = py - this.pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < radius) {
            const f = 1 - dist / radius;
            b += f * 0.35 * Math.sin(time * 10 - dist * 0.2);
            const invDist = dist || 1;
            px += (dx / invDist) * f * 10;
            py += (dy / invDist) * f * 10;
          }
        }

        b = Math.min(1, Math.max(0, b));
        let r;
        let g;
        let bl;

        if (state.mode === "color") {
          const k = 0.55 + b * 0.75;
          r = this.rgb[i * 3] * k;
          g = this.rgb[i * 3 + 1] * k;
          bl = this.rgb[i * 3 + 2] * k;
        } else if (state.mode === "mono") {
          const k = 0.35 + b * 0.65;
          r = ink[0] * k;
          g = ink[1] * k;
          bl = ink[2] * k;
        } else if (state.mode === "neon") {
          r = 0;
          g = 70 + b * 185;
          bl = b * 70;
        } else {
          r = 80 + b * 175;
          g = 40 + b * 130;
          bl = b * 20;
        }

        ctx.fillStyle = `rgb(${Math.min(255, r) | 0},${Math.min(255, g) | 0},${Math.min(255, bl) | 0})`;
        ctx.fillText(this.chars[i % charCount], px, py);
      }
    }

    if (state.mScan) {
      const sy = ((time * 140) % (H + 120)) - 60;
      const grad = ctx.createLinearGradient(0, sy - 60, 0, sy + 60);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.13)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, sy - 60, W, 120);
    }
  }
}
