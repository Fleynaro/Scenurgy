import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import { spaceLayouts } from "@scenurgy/cosmos-pack/system/examples";
import { spaceSystemExamples } from "@scenurgy/cosmos-pack/system/titles";
import type { SpaceLayout } from "@scenurgy/cosmos-pack/system";
import type { PlayerParameter } from "@scenurgy/player-sdk";
import "./form.css";

const id = "cosmos-layout";

/** @param layout - One admitted layout, with or without an explicit seed.
 * @returns Editable JSON. Never turn an admitted request into an over-budget
 * one by expanding indentation or silently discard the last few settings. */
export function editableLayout(layout: SpaceLayout): string {
  const visible = JSON.stringify(layout, null, 2);
  return new TextEncoder().encode(visible).byteLength <= 32_768 ? visible : canonicalJson(layout);
}

// These inputs are ordinary layout data, never routes or design aliases.
// Keep form discovery independent of the geometry providers and WebGL.
const choices = spaceLayouts.map((layout, index) => {
  const title = spaceSystemExamples[index];
  if (!title) throw Error("Missing space example metadata");
  return { ...title, text: editableLayout(layout) };
});
const first = choices[0];
if (!first) throw Error("Missing initial space layout");

/** @param region - Host-owned compound field, retired with this form.
 * @param initial - Complete editable data from the installation or a reviewed draft.
 * @returns A synchronous read of the current bytes, not the last valid template.
 * The submit gateway is the authority, including for drafts in mid-edit. */
function control(region: HTMLElement, initial: string) {
  const menu = document.createElement("select");
  const title = document.createElement("label");
  title.textContent = "Cosmos example";
  title.htmlFor = menu.id = "cosmos-example";
  for (const item of choices) menu.add(new Option(item.name, item.name));
  const custom = new Option("Custom layout", "");
  custom.disabled = true;
  menu.add(custom);
  const note = document.createElement("p");
  note.id = "cosmos-description";
  menu.setAttribute("aria-describedby", note.id);
  const label = document.createElement("label");
  const area = document.createElement("textarea");
  label.textContent = "Space layout · JSON";
  label.htmlFor = area.id = "cosmos-layout-json";
  area.spellcheck = false;
  area.required = true;
  area.rows = 12;
  area.value = initial;
  const help = document.createElement("p");
  help.id = "cosmos-format";
  help.textContent =
    "1–64 bodies · 32 KiB. Give each an id, builder, radiusM and either atM: [x,y,z] or an orbit. Optional parent offsets are in metres. Omit layout seed to use the World seed.";
  area.setAttribute("aria-describedby", help.id);
  function describe() {
    const item = choices.find((candidate) => candidate.text === area.value);
    menu.value = item?.name ?? "";
    note.textContent =
      item?.description ?? "Custom arrangement. Choosing an example replaces this layout.";
  }
  describe();
  area.addEventListener("input", describe);
  menu.addEventListener("change", () => {
    const item = choices.find((candidate) => candidate.name === menu.value);
    if (!item) return;
    area.value = item.text;
    // Invalidate pending translations and reviews just like a hand edit.
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  region.append(title, menu, note, label, area, help);
  return () => area.value;
}

/** One grammar for direct edits, a loaded example and a translated description. */
export const layoutField: PlayerParameter = {
  id,
  label: "Celestial arrangement",
  initial: first.text,
  control,
  async prompt() {
    const { decodeSpaceLayout } = await import("@scenurgy/cosmos-pack/world/input");
    return {
      guide:
        "Terrain-free snapshot: {metresPerUnit:number,bodies:[{id,builder:star|planet|small-body|galaxy|nebula,radiusM,atM:[x,y,z] OR orbit:{semiMajorAxisM,meanAnomalyDeg,eccentricity?,inclinationDeg?},parent?:id,preset?:zero-based,values?:object}],originM?:[x,y,z],minimumGapM?:number,atlas?:{distancePower,sizePower,referenceRadiusM,referenceSize}}. Y up; metres, degrees. Use 1-64 distinct letter-led IDs; omit child seed for variation.",
      encode(input) {
        const text = canonicalJson(input);
        // The prompt host requests the initial form with an empty object
        // before a catalog review. A partially specified object is not empty.
        if (text === "{}") return layoutField.initial;
        try {
          return editableLayout(decodeSpaceLayout(text));
        } catch {
          throw new ContractFault("InvalidRequirement", "/values/" + id, "Invalid space layout");
        }
      },
      summary(text) {
        const layout = decodeSpaceLayout(text);
        return {
          "Celestial bodies": String(layout.bodies.length),
          Scale: layout.atlas ? "Atlas (rescaled)" : "Physical (linear)",
        };
      },
    };
  },
};
