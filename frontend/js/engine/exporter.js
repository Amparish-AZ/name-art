/**
 * PNG snapshot export and MediaRecorder video export utilities.
 */

function pickSupportedMime() {
  const candidates = [
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  return candidates.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

export function downloadCanvasPng(canvas, filename = "nameart.png") {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = filename;
  link.click();
}

export function recordCanvasVideo(canvas, durationSeconds, { onProgress, onComplete, onError }) {
  if (!window.MediaRecorder) {
    onError(new Error("Video recording is not supported in this browser."));
    return null;
  }

  const mime = pickSupportedMime();
  const chunks = [];
  const recorder = new MediaRecorder(canvas.captureStream(30), {
    mimeType: mime || undefined,
    videoBitsPerSecond: 6_000_000,
  });

  let cancelled = false;

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  recorder.onstop = () => {
    if (cancelled) return;
    const type = recorder.mimeType || "video/webm";
    const blob = new Blob(chunks, { type });
    const ext = type.includes("mp4") ? "mp4" : "webm";
    onComplete({ blob, type, ext });
  };

  recorder.start();
  const start = performance.now();

  const tick = () => {
    if (recorder.state !== "recording") return;
    const progress = (performance.now() - start) / (durationSeconds * 1000);
    onProgress(Math.min(1, progress));
    if (progress < 1) {
      requestAnimationFrame(tick);
    } else {
      recorder.stop();
    }
  };

  requestAnimationFrame(tick);

  return {
    stopEarly() {
      if (recorder.state === "recording") {
        recorder.stop();
      }
    },
    cancel() {
      cancelled = true;
      if (recorder.state === "recording") {
        recorder.stop();
      }
    },
  };
}
