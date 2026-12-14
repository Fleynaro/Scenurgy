import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type { AssetConstruction, LocalPose } from "@scenurgy/asset-sdk";
import {
  boundedSiteBuildings,
  siteBuildings,
  siteDwellingParameters,
} from "@scenurgy/buildings-pack/site";
import { construction, survey } from "@scenurgy/buildings-pack/houses/construction";
import { mesh } from "@scenurgy/buildings-pack/houses/mesh";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { siteStockRegistry, stockExtents } from "@scenurgy/settlement-pack";
import type {
  Cell,
  SiteGeometry,
  SiteItem,
  SiteSketch,
  SiteStyle,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import {
  foothillSitePack,
  installSiteProviders,
  regionalSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteSeed,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";

const technique = { period: 0.92, richness: 0.77, hue: 268 } as const;
const ordinary = { period: 0.71, richness: 0.64, hue: 268 } as const;
const siteDetail = [
  { detail: "near", level: 1 },
  { detail: "far", level: 2 },
] as const;

/** The exact compact three-by-three-cell parcel from the signed district. */
const request: SiteItem = {
  id: "frontage:ordinary-bank:43:29:0",
  form: "built:Dwelling",
  floors: 2,
  width: 3,
  depth: 3,
  support: "land",
  entrance: true,
  style: technique,
};

/** @param kit - The enrolled producer/inspector pair. @param seed - Exact Site survey key.
 * @param detail - The actual resident Site LOD. @param pitch - Granted metres per cell.
 * @param style - Independent resolved context, never a preset name.
 * @param padWidth - Independently measured width in integral survey cells.
 * @returns Attributed indexed stock and the independent production verifier's result. */
function measured(
  kit: typeof siteBuildings,
  seed: number,
  detail: SiteGeometry["detail"],
  pitch: number,
  style: SiteStyle = technique,
  padWidth = request.width,
) {
  const row = kit.recipes.find(({ form }) => form === request.form);
  const inspect = row?.verify;
  if (!row || !inspect) throw Error("Missing versioned building inspector");
  const item = { ...request, style, width: padWidth };
  let result: { geometry: SiteGeometry; valid: boolean; variant: number } | undefined;
  let failure: { cause: unknown } | undefined;
  let variant = 0;
  const registry = siteStockRegistry([
    {
      ...row,
      build(...args) {
        variant = args[4];
        try {
          row.build(...args);
        } catch (error) {
          failure = { cause: error };
          throw error;
        }
      },
      verify(expected, geometry) {
        // Capture the ordinary producer and verifier's real inputs and result.
        // Allow the observer, not the writer, to inspect a declined native mesh.
        if (geometry.detail === detail)
          result = { geometry, variant, valid: inspect(expected, geometry) };
        return true;
      },
    },
  ]);
  stockExtents(item, pitch, seed, undefined, registry, undefined, detail === "far");
  if (failure) throw failure.cause;
  if (!result) throw Error("Missing indexed geometry");
  return result;
}

/** @param m - Exact resident native stream. @param owner - Signed persistent owner.
 * @param hasPart - Select native members using construction identity.
 * @returns Bounds measured from indexed corners, not provider metadata. */
function corners(m: SiteGeometry, owner: string, hasPart: (part: string) => boolean) {
  let x = 0,
    z = -Infinity,
    rear = Infinity,
    firstY = Infinity,
    lastY = -Infinity;
  const parts = new Set<string>();
  for (const { parts: ranges, positions, indices } of m.batches) {
    for (const p of ranges) {
      if (p.owner !== owner || !hasPart(p.part)) continue;
      parts.add(p.part);
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const j = 3 * Number(indices[i]);
        const [a, y, b] = [positions[j], positions[j + 1], positions[j + 2]];
        if (a === undefined || y === undefined || b === undefined)
          throw Error("Broken indexed corner");
        x = Math.max(x, Math.abs(a));
        z = Math.max(z, b);
        rear = Math.min(rear, b);
        firstY = Math.min(firstY, y);
        lastY = Math.max(lastY, y);
      }
    }
  }
  return { x, z, rear, firstY, lastY, parts: [...parts].sort() };
}

/** @param m - Complete published description and typed streams.
 * @returns An exact byte comparison including order, signed zero and material
 * declarations, with no deep allocation from comparing individual vertices. */
function bytes(m: SiteGeometry) {
  const { batches, ...header } = m;
  const hash = createHash("sha256").update(canonicalJson(header));
  for (const { positions, normals, indices, colors, ...topology } of batches) {
    hash.update(canonicalJson(topology));
    for (const a of [positions, normals, indices, colors])
      hash.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  }
  return hash.digest("hex");
}

const isShade = (part: string) => part.startsWith("roof.shade.");
const isDoor = (part: string) => part.startsWith("front.f0.door.");
const isApron = (part: string) => part === "frontage.walk";

/** @param assembly - Native provider's physical tree. @param id - Stable part.
 * @returns The composed part frame, independent of the geometry measurement. */
function parentPose(assembly: AssetConstruction, id: string): LocalPose {
  const part = assembly.parts.find((p) => p.id === id);
  if (!part) throw Error("Missing collider parent");
  return part.parent ? composePoses(parentPose(assembly, part.parent), part.pose) : part.pose;
}

it.each([88031, 936247, 615373, 120791])(
  "retains the same native shade/door components inside real and solid support at seed %i",
  async (seed) => {
    const inherited = await siteSeed(parseWorldSeed(seed), "1.0.0");
    const { variant } = measured(boundedSiteBuildings, inherited, "near", 4);
    const envelope = { halfWidth: 6, front: 6 };
    const p = siteDwellingParameters(technique, request.floors, variant);

    // The native SDK proof also includes surfaces omitted from the Site
    // transfer. It independently tests actual box corners, their optical
    // slot assignments and the location of the optional open entrance.
    const solid = construction(p, variant, true, undefined, envelope);
    const open = { ...p, interior: true };
    expect(construction(open, variant, true, undefined, envelope).attachments).toEqual(
      construction(open, variant).attachments,
    );
    expect(construction(open, variant, true, undefined, envelope).attachments).toMatchObject([
      {
        id: "entrance",
        pose: { position: [0, 0, 4.5] },
        clearance: { max: [p.doorWidth / 2, 2.25, 0.24] },
      },
    ]);
    expect(solid.supports).toEqual(construction(p, variant).supports);
    const shadeSolids = solid.colliders.filter(({ part }) => isShade(part));
    expect(shadeSolids.map(({ part }) => part)).toEqual(["roof.shade.arm-1", "roof.shade.arm1"]);
    const armTips: Vec3[] = [];
    for (const arm of shadeSolids) {
      if (arm.response !== "solid" || arm.shape.kind !== "box")
        throw Error("Expected the native solid raking section");
      const { position, rotation } = composePoses(parentPose(solid, arm.part), arm.pose);
      const [length, width, depth] = arm.shape.size;
      const outer = rotateVector([length / 2, 0, 0], rotation);
      armTips.push([outer[0] + position[0], outer[1] + position[1], outer[2] + position[2]]);
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          for (const k of [-1, 1]) {
            const q: Vec3 = [(i * length) / 2, (j * width) / 2, (k * depth) / 2];
            const v = rotateVector(q, rotation);
            expect(Math.abs(v[0] + position[0])).toBeLessThan(6);
            expect(v[2] + position[2]).toBeLessThan(6);
            expect(v[1] + position[1]).toBeGreaterThan(2.25);
          }
    }

    for (const { detail, level } of siteDetail) {
      const denied = measured(siteBuildings, inherited, detail, 4);
      expect(denied.valid).toBe(false);
      expect(denied.geometry.bounds.max[2]).toBeGreaterThan(6);

      const fitted = measured(boundedSiteBuildings, inherited, detail, 4);
      expect(fitted.valid).toBe(true);
      const shade = corners(fitted.geometry, request.id, isShade);
      const tooLong = corners(denied.geometry, request.id, isShade);
      const deck = corners(fitted.geometry, request.id, (part) => part === "roof.shade.panel");
      // The actual endpoint of each rotated support enters the native optical
      // deck at both LODs. A shortened plate beside detached arms is not a fit.
      for (const tip of armTips) {
        expect(Math.abs(tip[0])).toBeLessThan(deck.x);
        expect(tip[1]).toBeGreaterThan(deck.firstY);
        expect(tip[1]).toBeLessThan(deck.lastY);
        expect(tip[2]).toBeGreaterThan(deck.rear);
        expect(tip[2]).toBeLessThan(deck.z);
      }
      expect(shade.z).toBeGreaterThan(5.8);
      expect(shade.z).toBeLessThan(6);
      expect(shade.x).toBeLessThanOrEqual(6);
      expect(shade.parts).toEqual(tooLong.parts);
      expect(shade.parts).toEqual(
        expect.arrayContaining([
          "roof.shade.panel",
          "roof.shade.lip.trim",
          "roof.shade.arm1.dark",
          "roof.shade.arm-1.dark",
        ]),
      );
      expect(shade.parts.includes("roof.shade.strip.light")).toBe(detail === "near");
      expect(shade.parts.includes("roof.shade.arm1.joint.dark")).toBe(detail === "near");
      const emitted = mesh(survey(p, variant, level, true, envelope));
      const emittedSlots = emitted.flatMap(({ surfaces }) =>
        surfaces.flatMap(({ slot }) => (isShade(slot) ? [slot] : [])),
      );
      expect(emittedSlots.sort()).toEqual(shade.parts);
      expect(
        emittedSlots.every((slot) =>
          solid.slots.some((s) => s.id === slot && s.optical.kind === "opaque"),
        ),
      ).toBe(true);

      const door = corners(fitted.geometry, request.id, isDoor);
      expect(door).toEqual(corners(denied.geometry, request.id, isDoor));
      expect(door.firstY).toBe(0);
      expect(door.parts).toContain("front.f0.door.leaf.dark");
      const approach = corners(fitted.geometry, request.id, isApron);
      expect(approach).toEqual(corners(denied.geometry, request.id, isApron));
      expect(approach.z).toBe(6);
    }
  },
);

it("keeps exact prior bytes when the native fitted plan does not need shortening", async () => {
  const key = await siteSeed(parseWorldSeed(88113), "1.0.0");
  for (const { detail } of siteDetail)
    for (const [pitch, style] of [
      [4, ordinary],
      [5, technique],
    ] as const) {
      const old = measured(siteBuildings, key, detail, pitch, style);
      const newer = measured(boundedSiteBuildings, key, detail, pitch, style);
      expect(old.valid).toBe(true);
      expect(newer.valid).toBe(true);
      expect(bytes(newer.geometry)).toBe(bytes(old.geometry));
    }
});

it("refuses a too-shallow complete span without changing the exact house design", async () => {
  const key = await siteSeed(parseWorldSeed(88031), "1.0.0");
  const { variant } = measured(boundedSiteBuildings, key, "near", 4);
  const body = siteDwellingParameters(technique, request.floors, variant);
  expect(body.depth).toBe(9);
  expect(body.overhang + body.depth / 2).toBeGreaterThan(4.75);
  // The walls physically fit onto a 10 m pad, but the eave plus the native
  // joint cannot fit in the same grant at either distance. No fallback may
  // remove the actual joint or change the specified architectural influences.
  for (const { detail } of siteDetail)
    expect(() => measured(boundedSiteBuildings, key, detail, 10 / 3, technique, 5)).toThrow(
      "Site canopy has no room for a complete attached span",
    );
  // There is also a distinct case where a visually nondegenerate plate
  // could fit, but its recessed arm tip would no longer reach that plate.
  const detached = 2 * (body.depth / 2 + body.overhang + 0.25 + 0.07);
  for (const { detail } of siteDetail)
    expect(() => measured(boundedSiteBuildings, key, detail, detached / 3, technique, 5)).toThrow(
      "Site canopy has no room for a complete attached span",
    );
  // A separate square pad is too narrow for the independent fixed bearings.
  for (const { detail } of siteDetail)
    expect(() => measured(boundedSiteBuildings, key, detail, 10 / 3)).toThrow(
      "Site canopy has no room for its fixed wall bearings",
    );
});

it("publishes the exact independent building edition with a dry road attachment and restores it cold", async () => {
  const packs = [foothillSitePack, regionalSitePack, boundedSiteBuildings];
  const hostKit = await installSiteProviders(packs);
  const workerKit = await installSiteProviders([...packs].reverse());
  const prior = await installSiteProviders([foothillSitePack, regionalSitePack, siteBuildings]);
  expect(hostKit.metadata.lock).toBe(workerKit.metadata.lock);
  expect(hostKit.metadata.lock).not.toBe(prior.metadata.lock);
  const genesis = {
    world: parseDurableId("test:canopy-bearing", ""),
    timeline: parseDurableId("test:origin", ""),
    catalog: hostKit.metadata.lock,
    seed: parseWorldSeed(88031),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const sketch: SiteSketch = {
    size: 37,
    cellSize: 4,
    relief: 2.1,
    vegetation: 0.19,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
    style: technique,
    courses: [
      {
        id: "street",
        layer: "road",
        vertices: [
          [2, 29],
          [36, 29],
        ],
      },
    ],
    frontages: [
      {
        id: "ordinary-bank",
        type: "built:Dwelling",
        min: [39, 24],
        end: [63, 36],
        count: [1, 1],
        floors: [2, 2],
      },
    ],
  };
  const telemetry = new Telemetry("test.canopy-bearing", false);
  const span = telemetry.start("test.canopy-bearing");
  const trace = telemetry.inject(span);
  const worker = transport(telemetry, workerKit);
  try {
    const host = await siteGeneration(
      journal,
      (r, signal, previous) =>
        planSite(worker.pool, r, telemetry, trace, signal, previous, genesis.catalog),
      { installation: hostKit },
    );
    const result = await host.handle(
      canonicalJson(siteDraft(genesis, sketch)),
      new AbortController().signal,
    );
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    expect(worker.sent.length).toBeGreaterThan(0);
    expect(worker.detached()).toBe(true);
    const snapshot = journal.captureRootCheckpoint();
    expect(snapshot.batches).toHaveLength(1);
    expect(snapshot.receipts).toHaveLength(1);
    const cold = WorldJournal.recover(genesis, structuredClone(snapshot));
    const independent = await installSiteProviders([...packs].reverse());
    const { plan, request: source } = await restoreSite(cold, undefined, independent);
    expect(cold.captureRootCheckpoint()).toEqual(snapshot);
    expect(plan.districts).toHaveLength(1);
    const p = plan.districts?.[0];
    if (!p) throw Error("Missing signed building");
    expect(p.item).toMatchObject({
      form: "built:Dwelling",
      floors: 2,
      style: technique,
      width: 3,
      depth: 3,
    });
    const field = planSiteFrontier(source, plan, independent.stock, independent);
    if (field.kind !== "Planned") throw Error(field.detail);
    expect(field.sample(...p.front)).toMatchObject({ road: true, water: false, port: p.port });
    const page: Cell = [
      Math.floor(p.item.at[0] / frontierSide),
      Math.floor(p.item.at[1] / frontierSide),
    ];
    for (const { detail } of siteDetail) {
      const { geometry } = buildFrontierBlock(field, page, detail);
      if (!geometry) throw Error("Missing signed block");
      expect(verifyFrontierStock(field, page, geometry)).toBe(true);
      expect(corners(geometry, p.item.id, isShade).parts).toContain("roof.shade.panel");
      expect(corners(geometry, p.item.id, isApron).parts).toContain("frontage.walk");
    }
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 15000);
