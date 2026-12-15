import type { Surface, XZ } from "../contracts";
import type { Run, SurveyInput } from "./district";
import { trim, type Junction } from "./junction";
import { distance, heading, offset } from "./metric";
import { railwaySites } from "./river";
import type { Limb, Stop } from "./service";
import { station, turn } from "./strokes";

// The two outermost running heads are at 1.54 + 1.435/2 metres
// from the fitted centre line. Reserve the same track on both banks.
const extremity = 2.2575;
function grade(a: XZ, b: XZ, surface: Surface) {
  if (!surface.urbanLiftAt) return true;
  const axis = heading(a, b),
    d = distance(a, b);
  const n = Math.ceil(d / 2),
    pitch = d / n;
  for (const x of [-extremity, 0, extremity]) {
    let prev = surface.urbanLiftAt(offset(a, axis, x, 0));
    for (let i = 1; i <= n; ++i) {
      const next = surface.urbanLiftAt(offset(a, axis, x, i * pitch));
      if (Math.abs(next - prev) > pitch * 0.045) return false;
      prev = next;
    }
  }
  return true;
}

// The native intersection follows a quadratic between equal radial
// socket setbacks. At its midpoint R = d cos²(theta/2) / sin(theta/2).
// Test the tightest inside head, not just the two end tangents.
function bend(before: XZ, via: XZ, after: XZ, junction?: Junction) {
  const angle = turn(heading(before, via), heading(via, after));
  if (angle < 1e-6) return true;
  if (!junction || angle > Math.PI / 2) return false;
  const h = angle / 2;
  return (junction.radius * Math.cos(h) ** 2) / Math.sin(h) - extremity >= 15;
}

/** @param input - Fixed service window, not a viewer page.
 * @param surface - Its dry apron and river survey.
 * @param source - One urban catchment.
 * @param stops - Retained collector nodes inside this service window.
 * @param edges - All surrounding street barriers, not only tram links.
 * @returns A single through line when a genuine new crossing would
 * join two separate usable collector networks. No dead-end on a bank. */
export function crossTown(
  input: SurveyInput,
  surface: Surface,
  source: string,
  stops: ReadonlyMap<string, Stop>,
  edges: readonly Run[],
) {
  const components = new Map<Stop, Set<Stop>>();
  for (const stop of stops.values()) {
    if (components.has(stop)) continue;
    const group = new Set([stop]);
    for (const p of group) {
      components.set(p, group);
      for (const q of p.links.keys()) group.add(q);
    }
  }
  // Demanding the entire service graph on each side is stronger than
  // finding any two local roads near the water.
  const serves = (a: XZ, b: XZ) => {
    const left = stops.get(station(a)),
      right = stops.get(station(b));
    if (!left || !right) return false;
    const l = components.get(left),
      r = components.get(right);
    return !!l && !!r && l !== r && l.size >= 5 && r.size >= 5;
  };
  let selected: { path: Limb[]; bridge: Run } | undefined,
    best = 0;
  for (const bridge of railwaySites(input, surface, source, edges, serves)) {
    const a = stops.get(station(bridge.a)),
      b = stops.get(station(bridge.b));
    if (!a || !b || !grade(a, b, surface)) continue;
    const nodes = trim([...edges, bridge]);
    const setback = (p: XZ) => nodes.get(station(p))?.radius ?? 0;
    // Extend out from each bridgehead, so the very first tangent is
    // checked against the through line. Keep the search finite on a
    // continental drawing; reject a narrow angle rather than taking it.
    const bank = (root: Stop, across: Stop) => {
      const pending = [{ at: root, before: across, path: [] as Limb[], length: 0 }];
      let choice: Limb[] = [];
      let score = 0;
      for (let cursor = 0; cursor < Math.min(pending.length, 48); cursor++) {
        const active = pending[cursor];
        if (!active || active.path.length >= 6) continue;
        const { at, before, path, length } = active;
        for (const [to, edge] of at.links) {
          if (
            edge.tap ||
            edge.use ||
            edge.socket ||
            to === before ||
            to === root ||
            path.some((k) => k.a === to)
          )
            continue;
          const metres = distance(at, to);
          if (
            metres - setback(at) - setback(to) < 22 ||
            !bend(before, at, to, nodes.get(station(at))) ||
            !grade(at, to, surface)
          )
            continue;
          const next = path.concat({ a: at, b: to, edge });
          const reach = distance(root, to);
          if (reach < 0.72 * (length + metres)) continue;
          pending.push({ at: to, before: at, path: next, length: length + metres });
          if (next.length < 2 || reach < 156) continue;
          const rating = reach + Math.min(4, to.score) * 22;
          if (rating > score) {
            score = rating;
            choice = next;
          }
        }
      }
      return { choice, score };
    };
    const left = bank(a, b),
      right = bank(b, a);
    if (!left.choice.length || !right.choice.length) continue;
    const score =
      left.score + right.score + 0.7 * Math.min(left.score, right.score) - distance(a, b) * 0.4;
    if (score <= best) continue;
    selected = {
      bridge,
      path: [
        ...left.choice.reverse().map((l) => ({ a: l.b, b: l.a, edge: l.edge })),
        { a, b, edge: bridge },
        ...right.choice,
      ],
    };
    best = score;
  }
  return selected;
}
