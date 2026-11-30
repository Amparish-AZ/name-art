/**
 * Lightbox preview dialog and toast notifications.
 */

let toastTimer = null;

export function showToast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove("is-visible");
  }, 2400);
}

export function initLightboxModal() {
  const dialog = document.getElementById("lightboxDialog");
  const titleEl = document.getElementById("lightboxTitle");
  const imgEl = document.getElementById("lightboxImg");
  const dlEl = document.getElementById("lightboxDownload");
  const closeBtn = document.getElementById("closeLightbox");

  closeBtn.addEventListener("click", () => dialog.close());

  return {
    open(item) {
      titleEl.textContent = item.title;
      imgEl.src = item.image_url;
      dlEl.href = item.image_url;
      dlEl.download = `${item.id}.png`;
      dialog.showModal();
    },
  };
}
