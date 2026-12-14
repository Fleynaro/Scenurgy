import { createHash } from "node:crypto";
import { canonicalJson } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  solveSite,
  type Cell,
  type SiteGeometry,
  type SiteRequest,
  type SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  planSiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { frontierReply } from "../../../apps/client/compute/site/packet";

/** @param mesh - Actual worker frame. @returns A fingerprint covering every
 * topology, optic, colour and attribution byte, in material submission order. */
export function fingerprint(mesh: SiteGeometry) {
  const hash = createHash("sha256");
  for (const b of mesh.batches)
    hash
      .update(b.material)
      .update(b.positions)
      .update(b.normals)
      .update(b.colors)
      .update(b.indices)
      .update(canonicalJson(b.parts));
  return hash.digest("hex");
}

/** @param k - Independent trial number (the first 72 predate the clipping fix).
 * @param stock - One exact release.
 * @returns Actual retained geometry and the signed blocks containing each seam.
 * The low-index station owns the split quad, not necessarily the first exterior
 * block. They differ where the positive rim is an exact multiple of eight. */
export function wetRim(k: number, stock: SiteStockRegistry) {
  const request: SiteRequest = {
    size: 17 + ((k * 11) % 32),
    seed: 3730597 + k * 347,
    relief: k % 4 === 0 ? 40 : 0.7 + ((k * 17) % 39),
    cellSize: [1, 1.131, 1.75, 3.125, 6.37, 9.9813][k % 6] ?? 1,
    vegetation: k % 5 === 0 ? 0.68 : 0,
    style: { period: 0.5, richness: 0.55, hue: 23 },
    rivers: 1 + (k % 3),
    lakes: k % 4,
    items: [],
    links: [],
    samples: [],
  };
  const w = solveSite(request, { stock });
  if (w.kind !== "Witness") throw Error(JSON.stringify({ k, w }));
  const plan = w.plan;
  const geometry = buildSiteGeometry(plan, "near", 0, plan.size, undefined, stock);
  const field = planSiteFrontier(request, plan, stock);
  if (field.kind !== "Planned") throw Error(field.detail);
  const rims = field.ports.map((port) => {
    const block = (i: 0 | 1) => Math.floor((port.at[i] + Math.min(0, port.out[i])) / frontierSide);
    const cell: Cell = [block(0), block(1)];
    const raw = buildFrontierBlock(field, cell);
    const mesh = frontierReply(raw, field, cell).geometry;
    if (!mesh) throw Error("Missing rim owner");
    return { port, mesh, origin: frontierOrigin(plan, cell) };
  });
  return { plan, geometry, rims };
}
