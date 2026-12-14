import type { AssetPreviewChoice } from "../client/assets/preview/asset-preview-protocol";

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
    if (choice.value === "reference") {
      opener.disabled = false;
      return;
    }
    // The Studio bundle does not import the catalog until a real model is selected.
    const object = choice.value;
    if (object !== "spindle-chair" && object !== "leaf-table") return;
    opener.disabled = true;
    void import("../client/assets/preview/furniture-selection")
      .then(({ furnitureSelection }) => {
        if (choice.value !== object) return;
        const { card } = furnitureSelection({ object, preset: 0 });
        style.replaceChildren(
          ...card.presets.map((preset, i) => new Option(preset.name, String(i))),
        );
        opener.disabled = false;
      })
      .catch((error: unknown) => {
        console.error(error);
        choice.value = "reference";
        configuration.hidden = true;
        opener.disabled = false;
      });
  });

  opener.addEventListener("click", () => {
    // A one-shot fixture owns a single Babylon engine; do not construct a second
    // renderer or leave a hidden render loop running behind an overlay.
    opener.disabled = true;
    choice.disabled = true;
    host.hidden = false;
    if (choice.value === "spindle-chair" || choice.value === "leaf-table") {
      const object = choice.value;
      const name = object === "spindle-chair" ? "Spindle dining chair" : "Extension dining table";
      const level = document.querySelector("#chair-level");
      const canvas = document.querySelector("#viewport"),
        release = document.querySelector("#dispose"),
        measure = document.querySelector("#measure");
      const diagnosis = document.querySelector("#diagnostics"),
        view = document.querySelector("#preview-view");
      if (
        !(level instanceof HTMLSelectElement) ||
        !(canvas instanceof HTMLCanvasElement) ||
        !(release instanceof HTMLButtonElement) ||
        !(measure instanceof HTMLButtonElement) ||
        !(diagnosis instanceof HTMLElement) ||
        !(view instanceof HTMLSelectElement)
      )
        throw new Error("Missing asset preview controls");
      status.setAttribute("aria-label", `${name} preview status`);
      configuration.hidden = true;
      camera.hidden = false;
      const onClose = () => {
        opener.disabled = false;
        choice.disabled = false;
        configuration.hidden = false;
        camera.hidden = true;
      };
      const selected: AssetPreviewChoice = {
        object,
        preset: style.value === "2" ? 2 : style.value === "1" ? 1 : 0,
        level: level.value === "2" ? 2 : level.value === "1" ? 1 : 0,
      };
      void import("./asset-preview")
        .then((module) =>
          module.startAssetPreview(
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
    void import("../client/main")
      .then(({ boot }) => boot())
      .catch((error: unknown) => {
        status.textContent = "Foundation failed";
        console.error(error);
      });
  });
}

initializeStudio();
