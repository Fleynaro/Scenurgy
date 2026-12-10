/** Start the isolated reference renderer only from an explicit Studio action. */
function initializeStudio(): void {
  const opener = document.querySelector("#open-preview");
  const host = document.querySelector("#preview-host");
  const status = document.querySelector("#status");
  const choice = document.querySelector("#preview-object");
  const configuration = document.querySelector("#chair-config");
  const camera = document.querySelector("#chair-camera");
  if (
    !(opener instanceof HTMLButtonElement) ||
    !(host instanceof HTMLElement) ||
    !(status instanceof HTMLElement) ||
    !(choice instanceof HTMLSelectElement) ||
    !(configuration instanceof HTMLElement) ||
    !(camera instanceof HTMLElement)
  )
    throw new Error("Missing Studio preview controls");

  choice.addEventListener("change", () => {
    configuration.hidden = choice.value !== "chair";
  });

  opener.addEventListener("click", () => {
    // A one-shot fixture owns a single Babylon engine; do not construct a second
    // renderer or leave a hidden render loop running behind an overlay.
    opener.disabled = true;
    choice.disabled = true;
    host.hidden = false;
    if (choice.value === "chair") {
      const style = document.querySelector("#chair-style"),
        wood = document.querySelector("#chair-wood"),
        level = document.querySelector("#chair-level");
      const canvas = document.querySelector("#viewport"),
        release = document.querySelector("#dispose"),
        measure = document.querySelector("#measure");
      const diagnosis = document.querySelector("#diagnostics"),
        view = document.querySelector("#preview-view");
      if (
        !(style instanceof HTMLSelectElement) ||
        !(wood instanceof HTMLSelectElement) ||
        !(level instanceof HTMLSelectElement) ||
        !(canvas instanceof HTMLCanvasElement) ||
        !(release instanceof HTMLButtonElement) ||
        !(measure instanceof HTMLButtonElement) ||
        !(diagnosis instanceof HTMLElement) ||
        !(view instanceof HTMLSelectElement)
      )
        throw new Error("Missing chair preview controls");
      status.setAttribute("aria-label", "Chair preview status");
      configuration.hidden = true;
      camera.hidden = false;
      const onClose = () => {
        opener.disabled = false;
        choice.disabled = false;
        configuration.hidden = false;
        camera.hidden = true;
      };
      const selected = {
        style: style.value === "upholstered" ? "upholstered" : "ladder",
        wood: wood.value === "walnut" ? "walnut" : "oak",
        level: level.value === "1" ? 1 : 0,
      } as const;
      void import("./chair-preview")
        .then((module) =>
          module.startChairPreview(
            { status, canvas, release, measure, diagnosis, view },
            selected,
            onClose,
          ),
        )
        .catch((error: unknown) => {
          onClose();
          status.textContent = "Chair preview failed";
          console.error(error);
        });
      return;
    }
    camera.hidden = true;
    status.setAttribute("aria-label", "Foundation status");
    document
      .querySelector("#viewport")
      ?.setAttribute("aria-label", "Physics and PBR reference scene");
    void import("../client/main").catch((error: unknown) => {
      status.textContent = "Foundation failed";
      console.error(error);
    });
  });
}

initializeStudio();
