import type { FurniturePreviewChoice } from "../client/asset-preview-protocol";

/** Start the isolated reference renderer only from an explicit Studio action. */
function initializeStudio(): void {
  const opener = document.querySelector("#open-preview");
  const host = document.querySelector("#preview-host");
  const status = document.querySelector("#status");
  const choice = document.querySelector("#preview-object");
  const configuration = document.querySelector("#chair-config");
  const style = document.querySelector("#chair-style");
  const camera = document.querySelector("#chair-camera");
  if (
    !(opener instanceof HTMLButtonElement) ||
    !(host instanceof HTMLElement) ||
    !(status instanceof HTMLElement) ||
    !(choice instanceof HTMLSelectElement) ||
    !(style instanceof HTMLSelectElement) ||
    !(configuration instanceof HTMLElement) ||
    !(camera instanceof HTMLElement)
  )
    throw new Error("Missing Studio preview controls");

  choice.addEventListener("change", () => {
    configuration.hidden = choice.value === "reference";
    // Only show schema choices for the selected operation. The worker
    // still validates the chosen family with its exact provider codec.
    const families =
      choice.value === "table"
        ? [new Option("Four-legged apron", "apron"), new Option("Trestle", "trestle")]
        : [new Option("Ladder back", "ladder"), new Option("Upholstered", "upholstered")];
    style.replaceChildren(...families);
  });

  opener.addEventListener("click", () => {
    // A one-shot fixture owns a single Babylon engine; do not construct a second
    // renderer or leave a hidden render loop running behind an overlay.
    opener.disabled = true;
    choice.disabled = true;
    host.hidden = false;
    if (choice.value === "chair" || choice.value === "table") {
      const object = choice.value;
      const name = object === "chair" ? "Chair" : "Table";
      const wood = document.querySelector("#chair-wood"),
        level = document.querySelector("#chair-level");
      const canvas = document.querySelector("#viewport"),
        release = document.querySelector("#dispose"),
        measure = document.querySelector("#measure");
      const diagnosis = document.querySelector("#diagnostics"),
        view = document.querySelector("#preview-view");
      if (
        !(wood instanceof HTMLSelectElement) ||
        !(level instanceof HTMLSelectElement) ||
        !(canvas instanceof HTMLCanvasElement) ||
        !(release instanceof HTMLButtonElement) ||
        !(measure instanceof HTMLButtonElement) ||
        !(diagnosis instanceof HTMLElement) ||
        !(view instanceof HTMLSelectElement)
      )
        throw new Error("Missing furniture preview controls");
      status.setAttribute("aria-label", `${name} preview status`);
      configuration.hidden = true;
      camera.hidden = false;
      const onClose = () => {
        opener.disabled = false;
        choice.disabled = false;
        configuration.hidden = false;
        camera.hidden = true;
      };
      const treatment = {
        wood: wood.value === "walnut" ? "walnut" : "oak",
        level: level.value === "1" ? 1 : 0,
      } as const;
      const selected: FurniturePreviewChoice =
        object === "chair"
          ? {
              ...treatment,
              object,
              style: style.value === "upholstered" ? "upholstered" : "ladder",
            }
          : { ...treatment, object, style: style.value === "trestle" ? "trestle" : "apron" };
      void import("./furniture-preview")
        .then((module) =>
          module.startFurniturePreview(
            { status, canvas, release, measure, diagnosis, view },
            selected,
            onClose,
          ),
        )
        .catch((error: unknown) => {
          onClose();
          status.textContent = `${name} preview failed`;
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
