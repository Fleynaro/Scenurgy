import type { SiteItem } from "../../../site/model";
import { buildCavern } from "../cavern";
import { SiteMesh, Stock, stockSeed, noise } from "../stream";
import { routeDescent, type DescentDemand } from "./route";
import { bore } from "./field";
import { joinDescent } from "./join";
import { rockApron } from "./apron";

/** @param q - Trusted descent profile. @param s - Stock writer.
 * @param item - Actual accepted dry owner. @param width - Width metres.
 * @param depth - Length metres. @param seed - Stable stock stream.
 * @param detail - One independent representation. */
export function buildDescent(
  q: DescentDemand,
  s: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  seed: number,
  detail: 8 | 16 | 32 = s.fine ? 16 : 8,
) {
  const plan = routeDescent(q, seed);
  if (
    item.form !== (q.talus === undefined ? "fold:Sink" : "rift:Sink") ||
    item.floors !== 1 ||
    width < plan.span ||
    depth < plan.reach ||
    item.width < 5 ||
    item.depth < 7 ||
    ![item.width, item.depth].every((v) => Number.isInteger(v) && v < 48 && v % 2 === 1) ||
    ![8, 16, 32].includes(detail) ||
    !(width / item.width >= 1 && width / item.width <= 10)
  )
    throw Error("Insufficient dry decline");
  const step = width / item.width;
  const apron =
    q.throatMm === undefined
      ? undefined
      : rockApron(
          s,
          (width - step) / 2,
          (depth - step) / 2,
          q.throatMm / 1000,
          seed,
          q.talus,
          q.throatFit,
        );
  buildCavern(apron?.stock ?? s, item, width, depth, seed, detail, {
    neck: 1.5,
    vertical: -plan.high / 4.94,
    join(edge) {
      joinDescent(
        plan,
        s,
        edge,
        bore(plan, seed, detail, q.floorFit === "phase/v1"),
        noise(seed, 47, 511) * 6.28,
        apron?.stock,
      );
    },
  });
  apron?.finish();
}

/** @param q - Authorised interior mechanics. @param item - Solved local
 * owner. @param step - Survey pitch in metres. @param seed - Survey seed.
 * @param detail - Requested axial detail. @returns Isolated local geometry. */
export function materializeDescent(
  q: DescentDemand,
  item: SiteItem,
  step: number,
  seed: number,
  detail: 8 | 16 | 32,
) {
  const mesh = new SiteMesh(detail === 8 ? "far" : "near");
  buildDescent(
    q,
    new Stock(mesh, item.id, [0, 0, 0]),
    item,
    item.width * step,
    item.depth * step,
    stockSeed(item.id, seed),
    detail,
  );
  return mesh.finish({ size: 1, cellSize: step, firstRow: 0, endRow: 1 });
}
