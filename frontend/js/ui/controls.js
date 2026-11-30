/**
 * Wires multi-view navigation, tabbed studio controls, presets page,
 * gallery page, and PNG/video export flows.
 */

import {
  createPreset,
  deleteGalleryItem,
  deletePreset,
  fetchGallery,
  fetchPresets,
  processImageOnServer,
  saveGallerySnapshot,
} from "../api/client.js";
import { downloadCanvasPng, recordCanvasVideo } from "../engine/exporter.js";
import {
  computeGridDimensions,
  createSamplePortraitBlob,
  sampleImageLocally,
} from "../engine/processor.js";
import { applyPresetToState, getState, setState } from "../state/store.js";
import { initLightboxModal, showToast } from "./modal.js";

const $ = (id) => document.getElementById(id);
const VALID_VIEWS = new Set(["studio", "presets", "gallery", "export"]);

export function initControls(renderer) {
  let activeImage = null;
  let activeFile = null;
  let serverProcessTimer = null;
  let activeRecorder = null;
  let activeVideoUrl = null;
  let processSeq = 0;

  const lightbox = initLightboxModal();

  /* ---------- Navigation & View Switching ---------- */
  function switchView(viewName, { updateHash = true } = {}) {
    const view = VALID_VIEWS.has(viewName) ? viewName : "studio";

    document.querySelectorAll(".page-view").forEach((el) => {
      el.classList.toggle("is-active", el.id === `view-${view}`);
    });

    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.view === view);
    });

    // Keep live canvas visible on both Studio and Export views
    const stageCard = $("stageCard");
    if (view === "export") {
      $("exportStageMount").appendChild(stageCard);
    } else if (view === "studio") {
      $("studioStageMount").appendChild(stageCard);
    }

    if (view === "gallery") {
      refreshGallery();
    } else if (view === "presets") {
      refreshPresets();
    }

    if (updateHash) {
      history.replaceState(null, "", `#${view}`);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  $("goExport").addEventListener("click", () => switchView("export"));
  $("backToStudio").addEventListener("click", () => switchView("studio"));

  window.addEventListener("hashchange", () => {
    const hash = location.hash.replace("#", "");
    if (VALID_VIEWS.has(hash)) {
      switchView(hash, { updateHash: false });
    }
  });

  /* ---------- Studio Inspector Sub-Tabs ---------- */
  function switchInspectorTab(tabName) {
    document.querySelectorAll(".inspector-tab").forEach((tab) => {
      const active = tab.dataset.tab === tabName;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".inspector-pane").forEach((pane) => {
      pane.classList.toggle("is-active", pane.id === `tab-${tabName}`);
    });
  }

  document.querySelectorAll(".inspector-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchInspectorTab(tab.dataset.tab));
  });

  /* ---------- State & Readouts ---------- */
  function updateReadouts(state) {
    $("zv").textContent = `${(state.zoom / 10).toFixed(1)}×`;
    $("fv").textContent = `${state.focus}%`;
    $("dv").textContent = `${state.detail}px`;
    $("cvVal").textContent = `${(state.contrast / 10).toFixed(1)}×`;
    $("svVal").textContent = `${(state.sat / 10).toFixed(1)}×`;
    $("bgHex").textContent = state.bg.toUpperCase();
    $("inkHex").textContent = state.ink.toUpperCase();

    const dims = computeGridDimensions(state.format, state.detail);
    $("metaResolution").textContent = `${dims.width} × ${dims.height}`;
    $("metaGrid").textContent = `${dims.cols} × ${dims.rows}`;
    $("metaEngine").textContent = state.engineMode;
  }

  function syncInputsFromState(state) {
    $("word").value = state.word;
    $("mode").value = state.mode;
    $("fmt").value = state.format;
    $("bg").value = state.bg;
    $("ink").value = state.ink;
    $("detail").value = String(state.detail);
    $("contrast").value = String(state.contrast);
    $("sat").value = String(state.sat);
    $("zoom").value = String(state.zoom);
    $("focus").value = String(state.focus);
    $("invert").checked = state.invert;
    $("mReveal").checked = state.mReveal;
    $("mWave").checked = state.mWave;
    $("mShimmer").checked = state.mShimmer;
    $("mScan").checked = state.mScan;
    $("mTouch").checked = state.mTouch;
    updateReadouts(state);
  }

  function rebuildGrid({ syncServer = true } = {}) {
    const state = getState();
    renderer.updateTypography();
    updateReadouts(state);

    if (!activeImage) return;

    const localGrid = sampleImageLocally(activeImage, state);
    renderer.applyGridData(localGrid);
    setState({ engineMode: state.apiOnline ? "HYBRID" : "LOCAL" });
    updateReadouts(getState());

    if (syncServer && activeFile && state.apiOnline) {
      clearTimeout(serverProcessTimer);
      const seq = ++processSeq;
      serverProcessTimer = setTimeout(async () => {
        try {
          const serverGrid = await processImageOnServer(activeFile, getState());
          if (seq !== processSeq) return;
          renderer.applyGridData(serverGrid);
          setState({ engineMode: "SERVER" });
          updateReadouts(getState());
        } catch {
          setState({ engineMode: "LOCAL" });
          updateReadouts(getState());
        }
      }, 180);
    }
  }

  function setPortraitLoadedState(loaded) {
    $("empty").style.display = loaded ? "none" : "flex";
    $("rec").disabled = !loaded;
    $("png").disabled = !loaded;
    $("quickPng").disabled = !loaded;
    $("replay").disabled = !loaded;
    $("saveGallery").disabled = !loaded;
    $("saveGalleryHeader").disabled = !loaded;
  }

  function loadFile(file) {
    if (!file) return;
    activeFile = file;
    const objectUrl = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(objectUrl);
      activeImage = im;
      setPortraitLoadedState(true);
      renderer.replayIntro();
      rebuildGrid({ syncServer: true });
    };
    im.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      showToast("Unable to decode selected image.");
    };
    im.src = objectUrl;
  }

  async function loadSamplePortrait() {
    const blob = await createSamplePortraitBlob();
    const file = new File([blob], "sample-portrait.png", { type: "image/png" });
    loadFile(file);
    showToast("Sample portrait loaded");
  }

  // Image uploads & drag-drop
  ["file", "emptyFile", "headerFile", "cam"].forEach((id) => {
    $(id).addEventListener("change", (event) => {
      loadFile(event.target.files[0]);
      event.target.value = "";
    });
  });

  $("loadSample").addEventListener("click", loadSamplePortrait);
  $("loadSampleEmpty").addEventListener("click", loadSamplePortrait);

  const stage = $("stage");
  stage.addEventListener("dragover", (event) => {
    event.preventDefault();
    stage.classList.add("is-dragover");
  });
  stage.addEventListener("dragleave", () => stage.classList.remove("is-dragover"));
  stage.addEventListener("drop", (event) => {
    event.preventDefault();
    stage.classList.remove("is-dragover");
    loadFile(event.dataTransfer.files[0]);
  });

  // Grid-affecting inputs
  const gridInputs = [
    ["zoom", (el) => ({ zoom: Number(el.value) })],
    ["focus", (el) => ({ focus: Number(el.value) })],
    ["fmt", (el) => ({ format: el.value })],
    ["detail", (el) => ({ detail: Number(el.value) })],
    ["contrast", (el) => ({ contrast: Number(el.value) })],
    ["sat", (el) => ({ sat: Number(el.value) })],
    ["invert", (el) => ({ invert: el.checked })],
  ];

  gridInputs.forEach(([id, mapFn]) => {
    $(id).addEventListener("input", (event) => {
      setState({ ...mapFn(event.target), activePresetId: null });
      rebuildGrid({ syncServer: true });
    });
  });

  // Render-only inputs
  const renderInputs = [
    ["word", (el) => ({ word: el.value })],
    ["mode", (el) => ({ mode: el.value })],
    ["bg", (el) => ({ bg: el.value })],
    ["ink", (el) => ({ ink: el.value })],
    ["mReveal", (el) => ({ mReveal: el.checked })],
    ["mWave", (el) => ({ mWave: el.checked })],
    ["mShimmer", (el) => ({ mShimmer: el.checked })],
    ["mScan", (el) => ({ mScan: el.checked })],
    ["mTouch", (el) => ({ mTouch: el.checked })],
  ];

  renderInputs.forEach(([id, mapFn]) => {
    $(id).addEventListener("input", (event) => {
      setState({ ...mapFn(event.target), activePresetId: null });
      renderer.updateTypography();
      updateReadouts(getState());
    });
  });

  $("swapColors").addEventListener("click", () => {
    const state = getState();
    setState({ bg: state.ink, ink: state.bg, activePresetId: null });
    syncInputsFromState(getState());
  });

  $("replay").addEventListener("click", () => renderer.replayIntro());

  /* ---------- Export & Gallery Actions ---------- */
  function exportPng() {
    downloadCanvasPng($("cv"), "nameart.png");
    showToast("PNG exported");
  }

  $("png").addEventListener("click", exportPng);
  $("quickPng").addEventListener("click", exportPng);

  async function saveCurrentToGallery() {
    const state = getState();
    if (!activeImage) return;
    try {
      const imageData = $("cv").toDataURL("image/png");
      const title = (state.word || "Portrait").trim() || "Portrait";
      await saveGallerySnapshot({
        title,
        word: state.word,
        mode: state.mode,
        format: state.format,
        imageData,
      });
      await refreshGallery();
      showToast("Saved to Studio Gallery");
    } catch (err) {
      showToast(err.message);
    }
  }

  $("saveGallery").addEventListener("click", saveCurrentToGallery);
  $("saveGalleryHeader").addEventListener("click", saveCurrentToGallery);

  $("rec").addEventListener("click", () => {
    const state = getState();
    if (state.recording) {
      if (activeRecorder) activeRecorder.stopEarly();
      return;
    }

    const secs = Number($("dur").value);
    setState({ recording: true });
    $("rec").textContent = "■ Stop Recording";
    $("rec").classList.add("is-recording");
    $("bar").style.display = "block";
    $("barIn").style.width = "0%";
    $("recordedResultCard").hidden = true;
    renderer.replayIntro();

    activeRecorder = recordCanvasVideo($("cv"), secs, {
      onProgress(fraction) {
        $("barIn").style.width = `${(fraction * 100).toFixed(1)}%`;
      },
      onComplete({ blob, type, ext }) {
        activeRecorder = null;
        setState({ recording: false });
        $("rec").textContent = "● Record Video";
        $("rec").classList.remove("is-recording");
        $("bar").style.display = "none";

        if (activeVideoUrl) {
          URL.revokeObjectURL(activeVideoUrl);
        }
        activeVideoUrl = URL.createObjectURL(blob);
        $("vid").src = activeVideoUrl;
        $("dl").href = activeVideoUrl;
        $("dl").download = `nameart.${ext}`;

        const file = new File([blob], `nameart.${ext}`, { type });
        const canShare = Boolean(navigator.canShare && navigator.canShare({ files: [file] }));
        $("share").style.display = canShare ? "" : "none";
        $("share").onclick = () => navigator.share({ files: [file] }).catch(() => {});

        $("recordedResultCard").hidden = false;
        showToast("Video ready to download");
      },
      onError(err) {
        activeRecorder = null;
        setState({ recording: false });
        $("rec").textContent = "● Record Video";
        $("rec").classList.remove("is-recording");
        $("bar").style.display = "none";
        showToast(err.message);
      },
    });
  });

  /* ---------- Presets Page Rendering ---------- */
  async function refreshPresets() {
    const listEl = $("presetList");
    listEl.innerHTML = "";
    try {
      const presets = await fetchPresets();
      const activeId = getState().activePresetId;

      for (const preset of presets) {
        const card = document.createElement("article");
        card.className = `preset-card${preset.id === activeId ? " is-active" : ""}`;

        const top = document.createElement("div");
        top.className = "preset-card-top";

        const title = document.createElement("h2");
        title.className = "preset-name";
        title.textContent = preset.name;

        const swatches = document.createElement("div");
        swatches.className = "preset-swatches";
        const bgSwatch = document.createElement("span");
        bgSwatch.className = "preset-swatch";
        bgSwatch.style.background = preset.bg;
        const inkSwatch = document.createElement("span");
        inkSwatch.className = "preset-swatch";
        inkSwatch.style.background = preset.ink;
        swatches.append(bgSwatch, inkSwatch);

        top.append(title, swatches);

        const specs = document.createElement("div");
        specs.className = "preset-specs";
        specs.textContent = `${preset.mode.toUpperCase()} · ${preset.format} · ${preset.detail}PX · TEXT "${preset.word}"`;

        const tags = document.createElement("div");
        tags.className = "preset-tags";
        const motionFlags = [
          ["Reveal", preset.m_reveal],
          ["Wave", preset.m_wave],
          ["Shimmer", preset.m_shimmer],
          ["Scanline", preset.m_scan],
          ["Ripple", preset.m_touch],
        ];
        for (const [label, enabled] of motionFlags) {
          if (enabled) {
            const tag = document.createElement("span");
            tag.className = "preset-tag";
            tag.textContent = label;
            tags.appendChild(tag);
          }
        }

        const actions = document.createElement("div");
        actions.className = "row";

        const applyBtn = document.createElement("button");
        applyBtn.type = "button";
        applyBtn.className = "btn btn-primary btn-flex";
        applyBtn.textContent = preset.id === activeId ? "Active in Studio" : "Apply to Studio";
        applyBtn.addEventListener("click", () => {
          applyPresetToState(preset);
          syncInputsFromState(getState());
          rebuildGrid({ syncServer: true });
          refreshPresets();
          switchView("studio");
          showToast(`Applied "${preset.name}"`);
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
          try {
            await deletePreset(preset.id);
            await refreshPresets();
            showToast("Preset deleted");
          } catch (err) {
            showToast(err.message);
          }
        });

        actions.append(applyBtn, delBtn);
        card.append(top, specs, tags, actions);
        listEl.appendChild(card);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  $("savePreset").addEventListener("click", async () => {
    const nameInput = $("presetName");
    const name = nameInput.value.trim();
    if (!name) {
      showToast("Enter a preset name first.");
      nameInput.focus();
      return;
    }
    try {
      const saved = await createPreset(name, getState());
      nameInput.value = "";
      setState({ activePresetId: saved.id });
      await refreshPresets();
      showToast(`Saved "${saved.name}"`);
    } catch (err) {
      showToast(err.message);
    }
  });

  /* ---------- Gallery Page Rendering ---------- */
  async function refreshGallery() {
    const grid = $("galleryGrid");
    try {
      const items = await fetchGallery();
      $("galleryCount").textContent = String(items.length);
      grid.innerHTML = "";

      if (!items.length) {
        const empty = document.createElement("div");
        empty.className = "empty-archive";
        const msg = document.createElement("p");
        msg.textContent = "Your Studio Gallery is empty. Create a portrait and save a snapshot.";
        const goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.className = "btn btn-primary";
        goBtn.textContent = "Go to Studio";
        goBtn.addEventListener("click", () => switchView("studio"));
        empty.append(msg, goBtn);
        grid.appendChild(empty);
        return;
      }

      for (const item of items) {
        const card = document.createElement("article");
        card.className = "gallery-card";

        const thumbBtn = document.createElement("button");
        thumbBtn.type = "button";
        thumbBtn.className = "gallery-thumb-btn";
        thumbBtn.title = `Preview ${item.title}`;
        thumbBtn.addEventListener("click", () => lightbox.open(item));

        const img = document.createElement("img");
        img.src = item.image_url;
        img.alt = item.title;
        img.loading = "lazy";
        thumbBtn.appendChild(img);

        const meta = document.createElement("div");
        meta.className = "gallery-meta";

        const title = document.createElement("div");
        title.className = "gallery-title";
        title.textContent = item.title;

        const sub = document.createElement("div");
        sub.className = "gallery-sub";
        sub.textContent = `${item.mode.toUpperCase()} · ${item.format}`;

        const actions = document.createElement("div");
        actions.className = "gallery-actions";

        const dl = document.createElement("a");
        dl.className = "btn btn-sm btn-flex";
        dl.href = item.image_url;
        dl.download = `${item.id}.png`;
        dl.textContent = "Download";

        const del = document.createElement("button");
        del.type = "button";
        del.className = "btn btn-sm";
        del.textContent = "Delete";
        del.addEventListener("click", async () => {
          try {
            await deleteGalleryItem(item.id);
            await refreshGallery();
            showToast("Removed from Gallery");
          } catch (err) {
            showToast(err.message);
          }
        });

        actions.append(dl, del);
        meta.append(title, sub, actions);
        card.append(thumbBtn, meta);
        grid.appendChild(card);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  syncInputsFromState(getState());
  const initialHash = location.hash.replace("#", "");
  if (VALID_VIEWS.has(initialHash)) {
    switchView(initialHash, { updateHash: false });
  }

  return {
    refreshPresets,
    refreshGallery,
    onApiStatusChange() {
      updateReadouts(getState());
      refreshPresets();
      refreshGallery();
    },
  };
}
