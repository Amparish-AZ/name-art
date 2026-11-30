/**
 * Application bootstrap for NameArt Studio.
 */

import { checkHealth } from "./api/client.js";
import { PortraitRenderer } from "./engine/renderer.js";
import { getState, setState } from "./state/store.js";
import { initControls } from "./ui/controls.js";

async function bootstrap() {
  const canvas = document.getElementById("cv");
  const renderer = new PortraitRenderer(canvas, getState);
  renderer.updateTypography();
  renderer.start();

  const controls = initControls(renderer);

  const online = await checkHealth();
  setState({
    apiOnline: online,
    engineMode: online ? "SERVER" : "LOCAL",
  });

  const statusPill = document.getElementById("apiStatus");
  const statusText = document.getElementById("apiStatusText");
  if (online) {
    statusPill.classList.add("is-online");
    statusText.textContent = "API ONLINE";
  } else {
    statusPill.classList.remove("is-online");
    statusText.textContent = "LOCAL ENGINE";
  }

  controls.onApiStatusChange(online);
}

bootstrap();
