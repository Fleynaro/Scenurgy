import { expect } from "vitest";
import { observeRiverSpans, type Cell } from "@scenurgy/settlement-pack";
import type { TradeSurvey } from "./spring-trade-world";
import { dirs, front, route } from "../settlement/site-footpath";

const key = (p: Cell) => p.join(":");

/** @param survey - Independently reopened stock and station field.
 * @returns A walk along the street, not through a bank or a transparent water face.
 * The destination is alongside the actual new reach. Only the authorised
 * street strip is explored, at most five cells wide. */
function besideSpring({ at, field, run }: TradeSurvey) {
  const outlet = at(26, 0);
  const road = field.ports.find((p) => p.kind === "road" && key(p.at) === key(outlet));
  if (!road || road.swing > 2) throw Error("No signed street at the painted outlet");
  const [dx, dz] = road.out;
  expect(road.out).toEqual(at(0, -1));
  const depth = ([x, z]: Cell) => (x - outlet[0]) * dx + (z - outlet[1]) * dz;
  const target = Math.max(8, ...run.cells.map(depth));
  const queue: Cell[][] = [[outlet]];
  const seen = new Set([key(outlet)]);
  for (const path of queue) {
    const p = path.at(-1);
    if (!p) throw Error("Empty dry route");
    if (depth(p) === target) return path;
    for (const [u, v] of dirs) {
      const q: Cell = [p[0] + u, p[1] + v];
      const across = (q[0] - outlet[0]) * dz - (q[1] - outlet[1]) * dx;
      if (seen.has(key(q)) || Math.abs(across) > road.swing || depth(q) < 1 || depth(q) > target)
        continue;
      seen.add(key(q));
      const t = field.sample(...q);
      if (t.port === road.id && t.road && !t.water && !t.excluded && !t.bridge)
        queue.push([...path, q]);
    }
  }
  throw Error("No exterior street beside the spring");
}

/** @param survey - Restored occupations and deck record.
 * @returns One path between the actual entrance terminals, over the
 * measured deck, along the lamp's painted approach, then into signed land.
 * It must survive the real native controller independently. */
export function springRoute(survey: TradeSurvey) {
  const { at, request, plan, run, field, root } = survey;
  const span = observeRiverSpans(request, plan)?.get("heron");
  if (!span) throw Error("Missing named crossing");
  expect(span).toMatchObject({ river: "ash", routes: 1 });
  const allowed = new Set<string>();
  for (let x = 17; x <= 19; x++) for (let z = 9; z <= 14; z++) allowed.add(key(at(x, z)));
  expect(allowed.has(key(span.channel))).toBe(true);
  const inlet = field.ports.find((p) => p.id === run.port);
  expect(inlet).toMatchObject({
    kind: "river",
    feature: "ash",
    at: plan.rivers[0]?.[0],
    out: at(0, -1),
  });
  expect(run.catalog).toBe(root.catalog);
  const lodge = plan.placed.find((p) => p.id === "lodge");
  const market = plan.placed.find((p) => p.id === "market");
  if (!lodge || !market) throw Error("Missing assigned street suppliers");
  expect(lodge).toMatchObject({ form: "built:Dwelling", floors: 1 });
  expect(market.form).toBe("built:Shop");
  const a = front(lodge),
    b = front(market);
  const through = route(plan, a, b);
  const extension = besideSpring(survey);
  const painted = Array.from({ length: 8 }, (_, k) => at(26, 7 - k));
  const way = [
    a,
    ...through,
    ...route(plan, b, at(26, 7)),
    ...painted.slice(1),
    ...extension.slice(1),
  ];
  expect(way.filter((p) => field.sample(...p).water)).toEqual([span.channel]);
  for (const [i, p] of way.entries()) {
    const t = field.sample(...p);
    expect(t).toMatchObject({ road: true, excluded: false, bridge: key(p) === key(span.channel) });
    const prev = way[i - 1];
    if (prev) expect(Math.abs(p[0] - prev[0]) + Math.abs(p[1] - prev[1])).toBe(1);
  }
  return { a, b, way, extension, deck: span.channel };
}
