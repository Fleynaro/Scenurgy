import { canonicalJson, ContractFault } from "@scenurgy/contracts";
import { levelExamples } from "@scenurgy/levels-pack/examples";
import type { LevelIntent } from "@scenurgy/levels-pack/world/input";
import type { PlayerParameter } from "@scenurgy/player-sdk";
import "./form.css";

const id = "levels-layout";

/** @param layout - One admitted layout, with or without an explicit seed.
 * @returns Editable JSON. Never turn an admitted request into an over-budget
 * one by expanding indentation or silently discard the last few settings. */
export function editableLayout(layout: LevelIntent): string {
  const visible = JSON.stringify(layout, null, 2);
  return new TextEncoder().encode(visible).byteLength <= 32_768 ? visible : canonicalJson(layout);
}

// These inputs are ordinary layout data, never routes or design aliases.
// Keep form discovery independent of the geometry providers and WebGL.
const choices = levelExamples.map(({ title, description, intent }) => ({
  name: title,
  description,
  text: editableLayout(intent),
}));
const first = choices[0];
if (!first) throw Error("Missing initial level layout");

/** @param region - Host-owned compound field, retired with this form.
 * @param initial - Complete editable data from the installation or a reviewed draft.
 * @returns A synchronous read of the current bytes, not the last valid template.
 * The submit gateway is the authority, including for drafts in mid-edit. */
function control(region: HTMLElement, initial: string) {
  const menu = document.createElement("select");
  const title = document.createElement("label");
  title.textContent = "Level example";
  title.htmlFor = menu.id = "levels-example";
  for (const item of choices) menu.add(new Option(item.name, item.name));
  const custom = new Option("Custom layout", "");
  custom.disabled = true;
  menu.add(custom);
  const note = document.createElement("p");
  note.id = "levels-description";
  menu.setAttribute("aria-describedby", note.id);
  const label = document.createElement("label");
  const area = document.createElement("textarea");
  label.textContent = "Level layout · JSON";
  label.htmlFor = area.id = "levels-layout-json";
  area.spellcheck = false;
  area.required = true;
  area.rows = 12;
  area.value = initial;
  const help = document.createElement("p");
  help.id = "levels-format";
  help.textContent =
    'Up to 32 rooms and 48 links · 32 KiB. Try {"count":7,"decks":2}. Use rooms with unique IDs and links with from/to, run (m), bearing and turn (°) to pin a route. Delete seed for World variation.';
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
  label: "Interior graph",
  initial: first.text,
  control,
  async prompt() {
    const { decodeLevel, domains } = await import("@scenurgy/levels-pack/world/input");
    // Reuse the same domains as the solver and sliders. Group equal ranges
    // to expose the less common controls without repeating all the defaults.
    const groups = new Map<string, string[]>();
    for (const [key, [min, max, step]] of Object.entries(domains)) {
      const range =
        max === 0xffffff
          ? "packed RGB integer"
          : String(min) + ".." + String(max) + (step === 1 ? " integer" : "");
      const names = groups.get(range) ?? [];
      names.push(key);
      groups.set(range, names);
    }
    const channels = Array.from(groups, ([range, names]) => names.join(",") + ": " + range).join(
      "; ",
    );
    return {
      guide:
        "Connected unfurnished interiors, m, Y up. All fields optional except IDs and endpoints. {count:1..32|[min,max],decks:1..8,storey:3..16,branching,roundness,curvature:0..1,width:2..9,height:2.3..7,profile:square|chamfer|arch|round|vault,finish,rooms:[{id,at:[x,y,z],shape:box|round,width,depth:4..52,height:2.8..20,finish}],links:[{id,from,to,bearing,turn:-150..150,run:1..120,rise:-24..24,stairs:boolean,width,height,profile,endProfile,endWidth,endHeight,door:split|iris|shutter|swing,open:boolean,finish}]}. Unique letter-led IDs. Heading in degrees from +X towards +Z. Set open only with a door. Local finish overrides global: " +
        channels +
        ".",
      encode(input) {
        const text = canonicalJson(input);
        // An empty object is valid aggregate demand. Keep it sparse so
        // an unmarked prompt cannot inherit a demonstration's hand pins.
        try {
          return editableLayout(decodeLevel(text));
        } catch {
          throw new ContractFault("InvalidRequirement", "/values/" + id, "Invalid level layout");
        }
      },
      summary(text) {
        const layout = decodeLevel(text);
        return {
          "Room demand":
            layout.count === undefined
              ? String(layout.rooms?.length ?? "automatic")
              : JSON.stringify(layout.count),
          "Explicit links": String(layout.links?.length ?? 0),
          Decks: String(layout.decks ?? "automatic"),
        };
      },
    };
  },
};
