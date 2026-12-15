import { createResolver, macroFeatures, owner, pageBounds,
  type Context, type Page, type ResolveRequest, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, streets, panelTiles } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
/* eslint-disable no-restricted-imports -- Probe native estate and regional forecourt opportunity without new production exports. */
import { dice } from "../../../asset-packs/generation/core";
import { estateGardenStock } from "../../../asset-packs/generation/urban/estate-garden";
import { panelCourt } from "../../../asset-packs/generation/urban/panel";
import { localProgramme } from "../../../asset-packs/generation/urban/regional";
import { groundUse, openUse } from "../../../asset-packs/generation/urban/garden";
/* eslint-enable no-restricted-imports */

const context = { era: "modern", region: "russia", density: 0.71,
  cost: 0.42, urbanDetail: 0.85, warmth: 0.46 } as const satisfies Context;
const resolve = createResolver([], { domain: "exterior" });
const pages = [{ x: -1, z: -1 }, { x: 0, z: -1 }, { x: -1, z: 0 }, { x: 0, z: 0 }];
const rise = 0.23;

function drawing(world: VectorMap, page: Page) {
  const bounds = pageBounds(page);
  const map = { ...world, features: macroFeatures(world, bounds, []) };
  const surface = surfaceFor(map);
  return { map, bounds, surface, reservations: caveReservations(map, surface) };
}

function layouts(world: VectorMap, page: Page) {
  const { surface, ...geometry } = drawing(world, page);
  const input = {
    ...geometry, page, lod: 1 as const, resolve, contextAt: () => context,
    surveyAt: (p: XZ) => drawing(world, owner(p)),
  };
  const plan = streets(input, surface);
  return frontages(plan, publicWay(plan, input, surface).layout, surface);
}

it("finds physically admitted shade-pair sites under more than one ordinary estate seed without obligating a panel courtyard", () => {
  const found = [], widePanel = [], checked = [];
  // The first 2×2 pages cover the known witness, not each new city's
  // centre. Search a bounded signed neighbourhood only for other seeds.
  const signed = Array.from({ length: 16 }, (_, i) =>
    ({ x: -2 + i % 4, z: -2 + Math.floor(i / 4) }));
  const source = "~auto:0:0:region";
  const independent = Array.from({ length: 250 }, (_, i) => 115 + i)
    .filter((seed) => {
      const form = dice(seed, source + ":russian-town-grain");
      return seed !== 176 && form >= 1 / 3 && form < 2 / 3 && dice(seed, source + ":land") < 0.32 &&
        ["~auto:-1:0:region", "~auto:0:-1:region", "~auto:1:0:region", "~auto:0:1:region"]
          .some((id) => dice(seed, id + ":land") < 0.49);
    });
  const corroborated = new Set<number>();
  for (const seed of [176, ...independent]) {
    if (corroborated.size >= 2) break;
    const world: VectorMap = { mode: "exterior", version: 1, seed, context, features: [] };
    const pair = new Set<string>(), gardens = new Set<string>(), panels = new Set<string>();
    for (const page of seed === 176 ? pages : signed) for (const lot of layouts(world, page)) {
      if (lot.estateGarden) gardens.add(lot.id);
      if (lot.estateGarden && !pair.has(lot.id)) {
        const slots = estateGardenStock(lot, seed, rise);
        const path = slots.find((s) => s.id.endsWith(":footpath"));
        const trees = slots.filter((s) => s.options[0]?.classId === "tree");
        expect(trees.length).toBeLessThanOrEqual(2);
        if (path && trees.length === 2) {
          const pos = trees.map((s) => relative(path.at, lot.yaw, s.at).x);
          if (Number(pos[0]) * Number(pos[1]) < -9) {
            pair.add(lot.id);
            const roots = trees.map((s) => s.at);
            found.push({ seed, page: owner(lot.at), at: lot.at, width: lot.width, depth: lot.depth, roots });
          }
        }
      }
      // Scout an existing native panel programme, not new plant placement.
      // The real renderer must still prove actual stock won this site.
      if ((seed !== 176 && !pair.size) || lot.estateGarden || lot.green ||
          lot.bank || lot.bench || panels.has(lot.id) || openUse(lot, seed)) continue;
      const offer = localProgramme(lot, seed);
      if (offer?.providerId !== "russia.khrushchyovka" && offer?.providerId !== "russia.brezhnevka") continue;
      const cohort = Math.floor(dice(seed, lot.id + ":supplier") * 9);
      const request: ResolveRequest = {
        id: lot.id, ...offer, lod: 1, context: lot.context, maxWidth: lot.width,
        maxDepth: lot.depth, frontage: groundUse(lot, offer.classId, seed),
        seed: Math.floor(dice(seed, [lot.source, offer.classId, String(cohort)].join(":")) * 0x7fffffff),
      };
      const court = panelCourt(lot, request, seed, rise);
      if (!court) continue;
      const { axes, garden, apron } = court.paving;
      const tiles = panelTiles(lot.pavingWidth, lot.depth + apron, apron, garden, axes);
      const lawns = tiles?.filter((t) => t.use === "grass" && t.width >= 6.4 && t.depth >= 6.4);
      if (!lawns?.length) continue;
      panels.add(lot.id);
      widePanel.push({ seed, owner: owner(lot.at), at: lot.at, provider: offer.providerId,
        lawn: lawns.map(({ width, depth }) => [width, depth]) });
    }
    checked.push({ seed, gardens: gardens.size, split: pair.size });
    if (seed !== 176 && pair.size) corroborated.add(seed);
  }
  console.log("EstateCanopyPlanner", JSON.stringify({ pairs: found.slice(0, 18),
    independent: [...corroborated], checked,
    tentativePanelOnly: widePanel.slice(0, 8), panelCandidateCount: widePanel.length }));
  expect(new Set(found.filter((s) => s.seed === 176).map((s) => s.at.x)).size).toBeGreaterThanOrEqual(2);
  expect(corroborated.size).toBeGreaterThanOrEqual(1);
}, 28_000);
