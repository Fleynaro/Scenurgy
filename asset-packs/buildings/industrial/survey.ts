import { ContractFault } from "@scenurgy/contracts";
import type { BuildingSurvey } from "../construction";
import { Draft } from "../houses/draft";
import { deck } from "../apartments/interior/plan";
import { edges } from "../apartments/massing";
import { access } from "./access";
import { interior } from "./interior";
import { facade } from "./facade";
import { staffDoorX } from "./facade/controls";
import { halls, type Bearing } from "./plan";
import type { Industrial } from "./parameters";
import { roof } from "./roof";
import { services } from "./services";

/** @param d - Ephemeral gallery schedule. @param ceiling - Upper cut plane
 * in metres. Clip continuous posts in their own frame. Other details are
 * assigned by centre height. No cut ever alters physical recipe data. */
function section(d: Draft, ceiling: number) {
  const shapes = d.shapes.splice(0);
  for (const s of shapes) {
    if (!s.points && !s.options.rotateX && !s.options.rotateZ) {
      const [x, y, z] = s.center,
        [w, h, l] = s.size,
        bottom = y - h / 2;
      const height = Math.min(h, ceiling - bottom);
      if (height > 0.0001)
        d.box(s.id, s.type, s.finish, [x, bottom + height / 2, z], [w, height, l], s.options);
    } else if (s.center[1] < ceiling) d.shapes.push(s);
  }
  for (const [id, g] of d.groups) if (g.position[1] >= ceiling) d.groups.delete(id);
}

/** @param p - Validated scalar controls. @param seed - Unsigned feature-local key.
 * @param level - One requested representation. @param cut - Gallery inspection
 * storey, one-based or zero to show the complete building.
 * @param signal - Optional worker cancellation fence.
 * @returns A CPU-only bill of stock with precise public entrances, separate
 * contact proxies, and a nominal support area from the actual hall outlines.
 * All specialists consume the same placements. No specialist infers a hall
 * count, alignment, or doorway by inspecting another specialist's mesh. */
export function survey(
  p: Industrial,
  seed: number,
  level: number,
  cut = 0,
  signal?: AbortSignal,
  interactive = false,
): BuildingSurvey {
  const all = halls(p),
    d = new Draft(level, seed, interactive),
    bearings: Bearing[] = [];
  let area = 0;
  const entries: BuildingSurvey["entries"][number][] = [];
  const ceiling = cut * p.storeyHeight - deck - 0.001;
  for (const h of all) {
    signal?.throwIfAborted();
    d.group(h.id, "IndustrialHall", [h.x, 0, h.z], "building");
    entries.push({
      id: h.id + ".entry",
      position: [h.x, 0, h.z + h.p.depth / 2 + h.p.wallThickness],
      yaw: 0,
    });
    // Twice the signed area of a clockwise ring is negative. Sum before
    // taking magnitude so the result is independent of campus translation.
    area +=
      (h.p.floors * Math.abs(edges(h.ring).reduce((a, [[x, z], [u, v]]) => a + x * v - z * u, 0))) /
      2;
    interior(d, h, bearings);
    facade(d, h);
    if (h.p.staffEntry && h.p.staffEntry !== "none") {
      // The facade just proved the optional bay exists. Report the actual
      // grade route, not another nominal centre of the loading doorway.
      entries.push({
        id: h.id + ".staff-entry",
        position: [h.x + staffDoorX(h.p.width, h.p.staffEntry), 0,
          h.z + h.p.depth / 2 + h.p.wallThickness],
        yaw: 0,
      });
    }
    if (!cut) roof(d, h);
    // Guard the workbench before any typed arrays are allocated. The
    // installed provider also enforces the SDK's tighter descriptor limit.
    if (d.shapes.length > 64000)
      throw new ContractFault(
        "BudgetExceeded",
        "/industrial",
        "Reduce the simultaneous span, hall count or storeys",
      );
  }
  signal?.throwIfAborted();
  access(d, all);
  if (cut) section(d, ceiling);
  else services(d, all, p, bearings);
  signal?.throwIfAborted();
  return { d, bearings, area, entries };
}
