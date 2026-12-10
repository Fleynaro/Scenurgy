/** Start the isolated reference renderer only from an explicit Studio action. */
function initializeStudio(): void {
  const opener = document.querySelector("#open-preview");
  const host = document.querySelector("#preview-host");
  const status = document.querySelector("#status");
  if (!(opener instanceof HTMLButtonElement) || !(host instanceof HTMLElement) ||
      !(status instanceof HTMLElement)) throw new Error("Missing Studio preview controls");

  opener.addEventListener("click", () => {
    // A one-shot fixture owns a single Babylon engine; do not construct a second
    // renderer or leave a hidden render loop running behind an overlay.
    opener.disabled = true;
    host.hidden = false;
    void import("../client/main").catch((error: unknown) => {
      status.textContent = "Foundation failed";
      console.error(error);
    });
  }, { once: true });
}

initializeStudio();
