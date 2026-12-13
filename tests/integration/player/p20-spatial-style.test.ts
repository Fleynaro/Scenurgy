import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SitePlacement,
  type SiteSketch,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { front, route } from "../settlement/site-footpath";

const seed = parseWorldSeed(98215490);
const suffix = "772550c5-c992-4d6a-8565-e1630ff1210c";
const signal = new AbortController().signal;
const size = 29;
const cellSize = 6.2;
const blockPin: Cell = [6, 12];
const galleryPin: Cell = [22, 12];
const blockPort: Cell = [8, 12];
const galleryPort: Cell = [20, 12];
const block = "courtyard-housing";
const gallery = "painted-passage";

/** Fixed metric layout with two actual access mouths. Neither the stock build
 * nor the outer style polygon owns the terrain or can reroute their seam. */
const sketch: SiteSketch = {
  size,
  cellSize,
  relief: 3.7,
  vegetation: 0.19,
  rivers: 0,
  lakes: 0,
  style: { period: 0.43, richness: 0.52, hue: 88 },
  items: [
    { id: block, form: "built:Apartments", pin: blockPin, facing: "east", floors: 4 },
    { id: gallery, form: "rooms:Gallery", pin: galleryPin, facing: "west", floors: 1 },
  ],
  zones: [
    {
      id: "survey-style",
      vertices: [
        [0, 0],
        [size, 0],
        [size, size],
        [0, size],
      ],
    },
    {
      id: "glazed-court",
      vertices: [
        [19, 9],
        [26, 9],
        [26, 17],
        [19, 17],
      ],
    },
  ],
  samples: [
    { at: [4, 4], layer: "height", value: 0.8 },
    { at: [24, 22], layer: "forest", value: 0.5 },
  ],
  courses: [{ id: "through-walk", layer: "road", vertices: [blockPort, galleryPort] }],
  links: [{ from: block, to: gallery, kind: "connect", distance: 1 }],
};

const fields = new Map([["sketch", canonicalJson(sketch)]]);
const targetHue = 175;

/** @param style - Changes only the enclosing field, never the authored layout.
 * @returns Measured results rebuilt from a fresh World journal and its exact installation. */
async function realize(style: SiteStyle) {
  const kit = await bundledSite(),
    context = allocatePlayerDraft(seed, suffix),
    { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, context);
  const base = await capability.author(seed, suffix, fields);
  const draft = JSON.parse(base.command) as GenerationDraft;
  const outer = author.shape("zone.survey-style"),
    inner = author.shape("zone.glazed-court");
  const reviewed = await capability.review(
    context,
    canonicalJson({
      ...draft,
      // Deliberately interleave the two scopes; declaration order confers no priority.
      constraints: [
        author.require("bounded.paint", "palette:hueIn", inner, targetHue),
        ...draft.constraints,
        author.require("survey.era", "palette:periodIn", outer, style.period),
        author.require("survey.finish", "palette:richnessIn", outer, style.richness),
        author.require("survey.paint", "palette:hueIn", outer, style.hue),
      ],
    }),
  );
  const journal = new WorldJournal(genesis),
    writer = await installedWorldGeneration();
  const outcome = await writer.handle(journal, reviewed.command, signal);
  expect(outcome, canonicalJson(outcome)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1, hash: reviewed.hash },
  });
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const verified = await siteForLock(cold.head().catalog);
  const { plan, request } = await restoreSite(cold, undefined, verified);
  expect(await writer.handle(cold, reviewed.command, signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  const find = (id: string) => {
    const placed = plan.placed.find((p) => p.id === id);
    if (!placed) throw Error("Missing scoped owner " + id);
    return placed;
  };
  const a = find(block),
    b = find(gallery);
  expect(a).toMatchObject({ form: "built:Apartments", at: blockPin, facing: 1, floors: 4, style });
  expect(b).toMatchObject({
    form: "rooms:Gallery",
    at: galleryPin,
    facing: 3,
    floors: 1,
    style: { ...style, hue: targetHue },
  });
  expect(front(a)).toEqual(blockPort);
  expect(front(b)).toEqual(galleryPort);
  const road = route(plan, blockPort, galleryPort);
  expect(road).toEqual(Array.from({ length: 12 }, (_, i) => [9 + i, 12]));
  expect(plan.tiles[4 + 4 * size]?.y).toBeCloseTo(sketch.relief * 0.8, 9);
  const providerPins = (
    [
      ["built", block],
      ["rooms", gallery],
    ] as const
  ).map(([namespace, owner]) => {
    const recipe = cold.read().asset(parseDurableId("site:" + owner, ""))?.recipe;
    if (!recipe) throw Error("Missing exact native binding");
    expect(recipe.packageDigest).toBe(verified.metadata.packPin(namespace)?.digest);
    return recipe.packageDigest;
  });
  expect(new Set(providerPins).size).toBe(2);
  const lods = (["near", "far"] as const).map((detail) => {
    const mesh = buildSiteGeometry(plan, detail, 0, size, undefined, verified.stock);
    return {
      block: measurement(mesh, block),
      gallery: measurement(mesh, gallery),
      seams: [seam(mesh, a, "frontage.walk", 1), seam(mesh, b, "link.entry.approach", -1)],
    };
  });
  return { terrain: plan.tiles, samples: request.samples, road, lods };
}

type Batch = SiteGeometry["batches"][number];
type Part = Batch["parts"][number];

/** @param mesh - Actual near or far indexed output. @param owner - Verified owner identity.
 * @returns Structural topology/extent measured from the data, and distinct observed
 * surface classes and sRGB-derived vertex colours. Not hashes of author parameters. */
function measurement(mesh: SiteGeometry, owner: string) {
  const outline = new Map<string, number>();
  const finish = new Set<string>();
  const classes = new Map<string, Set<string>>();
  const hashes = new Map<string, ReturnType<typeof createHash>>();
  // Hash indexed xyz in each stable part independently of material draw order.
  // Colour can otherwise change a render-buffer fingerprint without moving a surface.
  const point = Buffer.alloc(12);
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== owner) continue;
      outline.set(p.part, (outline.get(p.part) ?? 0) + p.faceCount);
      const stock = classes.get(p.part) ?? new Set<string>();
      stock.add(b.material);
      classes.set(p.part, stock);
      const shapeHash = hashes.get(p.part) ?? createHash("sha256");
      hashes.set(p.part, shapeHash);
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const v = Number(b.indices[i]),
          c = 4 * v,
          xyz = 3 * v;
        finish.add(b.material + ":" + [b.colors[c], b.colors[c + 1], b.colors[c + 2]].join(","));
        for (const axis of [0, 1, 2]) point.writeFloatLE(Number(b.positions[xyz + axis]), axis * 4);
        shapeHash.update(point);
      }
    }
  const bounds = mesh.owners.find(({ id }) => id === owner)?.bounds;
  if (!bounds || !outline.size || !finish.size) throw Error("Missing actual native mesh");
  return {
    shape: {
      parts: [...outline].sort(),
      bounds,
      vertices: [...hashes].map(([part, data]) => [part, data.digest("hex")]).sort(),
    },
    finish: [...finish].sort(),
    substrates: new Map([...classes].map(([part, values]) => [part, [...values].sort().join(",")])),
  };
}

/** @param mesh - Actual indexed geometry, in centred draw coordinates. @param owner - Cold pose.
 * @param part - Independently identified connection apron. @param side - Exact outward X sign.
 * @returns The two verified elevation/lateral endpoints shared with actual street faces.
 * Accept only physical edge coincidence, never a road tile or semantic label alone. */
function seam(mesh: SiteGeometry, owner: SitePlacement, part: string, side: -1 | 1) {
  const at = (owner.at[0] + 0.5 - size / 2 + (side * owner.depth) / 2) * cellSize;
  const edge = (select: (p: Part) => boolean) => {
    const found = new Set<string>();
    for (const b of mesh.batches)
      for (const p of b.parts) {
        if (!select(p)) continue;
        for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
          const v = 3 * Number(b.indices[i]);
          if (Math.abs(Number(b.positions[v]) - at) > 1e-4) continue;
          found.add(
            [Number(b.positions[v + 1]), Number(b.positions[v + 2])]
              .map((n) => Math.round(n * 10000))
              .join(":"),
          );
        }
      }
    return [...found].sort();
  };
  const apron = edge((p) => p.owner === owner.id && p.part === part);
  const asphalt = edge((p) => p.owner === null && p.part === "path");
  expect(apron).toHaveLength(2);
  expect(asphalt).toEqual(expect.arrayContaining(apron));
  return apron;
}

/** @param before - Actual material classes per part. @param after - Independent reconstruction.
 * @returns Whether a part present in both eras changed substrate class, not merely paint. */
function changedSubstrate(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>) {
  return [...before].some(([part, earlier]) => after.has(part) && after.get(part) !== earlier);
}

it("changes era, finish quality and paint independently without breaking either provider's seam", async () => {
  const original = { period: 0.12, richness: 0.18, hue: 31 };
  const past = await realize(original);
  const later = await realize({ ...original, period: 0.92 });
  const richer = await realize({ ...original, richness: 0.86 });
  const repainted = await realize({ ...original, hue: 299 });
  for (const variant of [later, richer, repainted]) {
    expect(variant.terrain).toEqual(past.terrain);
    expect(variant.samples).toEqual(past.samples);
    expect(variant.road).toEqual(past.road);
    expect(variant.lods.map((lod) => lod.seams)).toEqual(past.lods.map((lod) => lod.seams));
  }
  for (const [i, a] of past.lods.entries()) {
    const b = later.lods[i],
      r = richer.lods[i],
      p = repainted.lods[i];
    if (!b || !r || !p) throw Error("Missing native LOD");
    for (const provider of ["block", "gallery"] as const) {
      expect(a[provider].shape).not.toEqual(b[provider].shape);
      expect(changedSubstrate(a[provider].substrates, b[provider].substrates)).toBe(true);
      expect(a[provider].shape).not.toEqual(r[provider].shape);
    }
    expect(r.gallery.shape.bounds.max[1] - a.gallery.shape.bounds.max[1]).toBeGreaterThan(0.5);
    expect(a.gallery.finish).not.toEqual(r.gallery.finish);
    // An isolated change in hue shifts the outer provider's paint, not its
    // envelope. The local gallery's whole result is unaffected by that axis.
    expect(p.block.shape).toEqual(a.block.shape);
    expect(p.block.finish).not.toEqual(a.block.finish);
    expect(p.block.substrates).toEqual(a.block.substrates);
    expect(p.gallery).toEqual(a.gallery);
  }
}, 25_000);
