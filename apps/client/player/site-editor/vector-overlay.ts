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
   * stroke. Never show the old and new geometry as two independent obligations.
   * @param section - Optional projected road cells in directed order, excluding approaches. */
  const draw = (
    sketch: SiteSketch,
    key: string,
    selected: string,
    preview?: { kind: "zone" | "course"; key?: string; vertices: readonly Cell[] },
    section?: readonly number[],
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
    if (!preview && section && section.length >= 2) {
      const points = section.map((i): Cell => [i % sketch.size, Math.floor(i / sketch.size)]);
      const start = points[0],
        end = points.at(-1),
        prior = points.at(-2);
      shape(points, false, "trip-bed");
      shape(points, false, "trip-road");
      if (start && end && prior) {
        const dot = document.createElementNS(NS, "circle");
        dot.setAttribute("cx", String(start[0] + 0.5));
        dot.setAttribute("cy", String(start[1] + 0.5));
        dot.setAttribute("r", ".24");
        fragment.append(dot);
        // DDA neighbours are exactly one station apart. Rotate their
        // direction a quarter turn to offset a final arrowhead by 0.32
        // cells on either side, keeping it inside the station footprint.
        const dx = end[0] - prior[0],
          dz = end[1] - prior[1];
        const wing = (sign: number): Cell => [
          end[0] - 0.45 * dx + sign * 0.32 * dz,
          end[1] - 0.45 * dz - sign * 0.32 * dx,
        ];
        shape([wing(1), [end[0] + 0.23 * dx, end[1] + 0.23 * dz], wing(-1)], false, "trip-arrow");
      }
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
