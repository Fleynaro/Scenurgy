import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { drawingKey, drawings } from "./vector-review";

const NS = "http://www.w3.org/2000/svg";
/** @returns A pointer-transparent map in survey units. Course vertices use cell centres;
 * region corners have no half-cell offset. Shading is illustrative, not placement evidence. */
export function createOverlay() {
  const svg = document.createElementNS(NS, "svg");
  svg.classList.add("site-vectors");
  svg.setAttribute("aria-hidden", "true");
  /** @param sketch - Committed form edits, not World state. @param key - Active shape.
   * @param selected - Named role shown in object controls. @param preview - Detached edit
   * stroke. Never show the old and new geometry as two independent obligations. */
  const draw = (
    sketch: SiteSketch,
    key: string,
    selected: string,
    preview?: { kind: "zone" | "course"; key?: string; vertices: readonly Cell[] },
  ) => {
    svg.setAttribute("viewBox", "0 0 " + String(sketch.size) + " " + String(sketch.size));
    const fragment = document.createDocumentFragment();
    const shape = (points: readonly Cell[], zone: boolean, state: string) => {
      const offset = zone ? 0 : 0.5;
      const path = document.createElementNS(
        NS,
        zone && points.length >= 3 ? "polygon" : "polyline",
      );
      path.setAttribute(
        "points",
        points.map(([x, z]) => [x + offset, z + offset].join(",")).join(" "),
      );
      path.setAttribute("class", state);
      fragment.append(path);
    };
    const memberships = sketch.items.find((i) => i.id === selected)?.zones;
    for (const d of drawings(sketch)) {
      const id = drawingKey(d);
      if (preview?.key === id) continue;
      const course = "layer" in d;
      shape(
        d.vertices,
        !course,
        (course ? "line-" + d.layer : "parcel") +
          (id === key ? " highlighted" : "") +
          (!course && memberships?.includes(d.id) ? " assigned" : ""),
      );
    }
    if (preview) {
      const zone = preview.kind === "zone",
        offset = zone ? 0 : 0.5;
      shape(preview.vertices, zone, "preview");
      for (const [x, z] of preview.vertices) {
        const dot = document.createElementNS(NS, "circle");
        dot.setAttribute("cx", String(x + offset));
        dot.setAttribute("cy", String(z + offset));
        dot.setAttribute("r", String(sketch.size / 110));
        fragment.append(dot);
      }
    }
    svg.replaceChildren(fragment);
  };
  return { svg, draw };
}
