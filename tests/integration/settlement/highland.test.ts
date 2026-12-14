import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { habitatStation, highlandStation } from "@scenurgy/nature-pack/landscape";
import {
  buildSiteGeometry,
  materializeSitePlant,
  sitePartAtFace,
  solveSite,
  type SiteGeometry,
  type SiteRequest,
} from "@scenurgy/settlement-pack";
import {
  cavernSitePack,
  foldedSitePack,
  highlandSitePack,
  subalpineSitePack,
  plumeSitePack,
  cleftSitePack,
  installSiteProviders,
  karstSitePack,
  restoreSite,
  riparianSitePack,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { fitFrontierBlocks, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  frontierHeaderBytes,
  frontierPacketBytes,
  frontierReply,
} from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { fingerprint } from "./wet-rim";
import { walkDescent } from "./descent-walk";

const stop = new AbortController().signal;
const style = { period: 0.37, hue: 77, richness: 0.65 };
const request: SiteRequest = {
  seed: 175127,
  size: 18,
  cellSize: 3.75,
  style,
  relief: 24,
  vegetation: 0.8,
  items: [],
  links: [],
  rivers: 0,
  lakes: 0,
  samples: [],
};
const parts = (mesh: SiteGeometry) =>
  new Set(mesh.batches.flatMap((b) => b.parts.map((p) => p.part)));

it("gives free ridges more prominence without raising explicit heights, empty cover or a flat survey", async () => {
  let spread = 0,
    baseline = 0;
  for (let run = 0; run < 36; ++run) {
    const column = run % 2 ? 2 ** 32 - run : -1773884 + run;
    const pins = {
      seed: 77249 + 179 * run,
      pitch: 1.25 + (run % 8),
      extent: 92,
      vegetation: 0,
      relief: 30,
      shore: Infinity,
    };
    const heights: number[] = [],
      older: number[] = [];
    for (let x = column; x < column + 64; ++x) {
      const q = { ...pins, x, z: -16366 };
      const next = highlandStation(q);
      expect(next.vegetation).toBe(0);
      expect(next.y >= 0 && next.y <= pins.relief && next.rock >= 0 && next.rock <= 1).toBe(true);
      heights.push(next.y);
      older.push(habitatStation(q).y);
    }
    spread += Math.max(...heights) - Math.min(...heights);
    baseline += Math.max(...older) - Math.min(...older);
    expect(highlandStation({ ...pins, x: column, z: 1, relief: 0 }).y).toBe(0);
  }
  expect(spread).toBeGreaterThan(1.1 * baseline);
  const installation = await installSiteProviders([highlandSitePack]);
  const result = solveSite(
    {
      ...request,
      samples: [
        { at: [0, 1], layer: "height", value: 0.8125 },
        { at: [0, 1], layer: "forest", value: 0 },
        { at: [0, 1], layer: "rock", value: 1 },
      ],
    },
    { stock: installation.stock },
  );
  if (result.kind !== "Witness") throw Error(JSON.stringify(result));
  expect(result.plan.tiles[request.size]).toMatchObject({ y: 19.5, vegetation: 0, rock: 1 });
});

it.each(["woodland/v3", "woodland/v4", "woodland/v5"] as const)(
  "keeps %s measured Nature stems, sprays, canes and individual blades addressable at all three reductions",
  (edition) => {
    for (const form of ["spruce", "fir", "oak", "birch", "shrub", "tuft"] as const) {
      for (const seed of [0, 71, 0xdeadbeef, 0xffff_ffff]) {
        const p = { at: [-4272, 112] as const, form, seed, radius: 1.23, height: 3.45 };
        const prefix = ["plant", ...p.at, p.form, ""].join(":");
        let previous = Infinity,
          coverage: Set<string> | undefined;
        for (const tier of [0, 1, 2] as const) {
          const mesh = materializeSitePlant(p, tier, edition);
          const count = mesh.batches.reduce((n, b) => n + b.indices.length / 3, 0);
          expect(count).toBeLessThan(previous);
          previous = count;
          expect(mesh.bounds.max[1]).toBeCloseTo(p.height, 5);
          expect(mesh.bounds.min[1]).toBeLessThan(0);
          const names = parts(mesh);
          expect(
            Array.from(names).every((k) => k.startsWith(prefix) && (!coverage || coverage.has(k))),
          ).toBe(true);
          coverage = names;
          if (form === "tuft") expect(names.has(prefix + "blade-0:blade")).toBe(true);
          else if (form === "shrub") expect(names.has(prefix + "cane-0")).toBe(true);
          else expect(names.has(prefix + "limb-0-fan")).toBe(true);
          for (const b of mesh.batches) {
            for (const r of b.parts) expect(sitePartAtFace(b, r.firstFace)?.part).toBe(r.part);
            let error = 0,
              envelope = 0;
            for (let i = 0; i < b.positions.length; i += 3) {
              envelope = Math.max(
                envelope,
                Math.hypot(Number(b.positions[i]), Number(b.positions[i + 2])),
              );
              error = Math.max(
                error,
                Math.abs(
                  Math.hypot(
                    Number(b.normals[i]),
                    Number(b.normals[i + 1]),
                    Number(b.normals[i + 2]),
                  ) - 1,
                ),
              );
            }
            expect(error).toBeLessThan(1e-6);
            expect(envelope).toBeLessThanOrEqual(p.radius + 1e-6);
          }
        }
      }
    }
  },
);

it.each([highlandSitePack, subalpineSitePack, plumeSitePack])(
  "preserves $version signed block choices through reversed dispatch and fits even a saturated 8×8 stand with native contacts",
  async (habitat) => {
    const { stock } = await installSiteProviders([habitat]);
    const solve = solveSite(request, { stock });
    if (solve.kind !== "Witness") throw Error(JSON.stringify(solve));
    const home = buildSiteGeometry(solve.plan, "near", 0, request.size, undefined, stock);
    const names = [...parts(home)];
    expect(names.some((p) => p.endsWith(":boulder"))).toBe(true);
    expect(names.some((p) => p.endsWith(":limb-0-fan"))).toBe(true);
    expect(names.some((p) => p.endsWith(":blade-0:blade"))).toBe(true);
    const frontier = planSiteFrontier(request, solve.plan, stock);
    if (frontier.kind !== "Planned") throw Error(frontier.detail);
    const half = 1536 * 1024;
    const signed = [
      [33558982, 93321],
      [-33558982, 17],
      [-33558981, 17],
    ] as const;
    for (const dense of [false, true]) {
      const plan = dense
        ? {
            ...frontier,
            sample: () => ({
              water: false,
              road: false,
              bridge: false,
              vegetation: 1,
              rock: 0,
              y: 1,
              excluded: false,
            }),
          }
        : frontier;
      const read = (cell: (typeof signed)[number]) => {
        const [packet] = fitFrontierBlocks(plan, [cell], half - frontierHeaderBytes, stop) ?? [];
        if (!packet) throw Error("Exceeded signed block allowance");
        const mesh = frontierReply(packet, plan, cell, half).geometry;
        if (!mesh) throw Error("Missing woodland block");
        return mesh;
      };
      const digests = new Map<string, string>();
      for (const cell of signed) {
        const mesh = read(cell);
        const surfaces = await readSiteSurfaces(
          mesh,
          { size: 8, cellSize: request.cellSize, placed: [] },
          stop,
        );
        if (!surfaces) throw Error("Missing native support");
        const bytes = surfaces.contacts.reduce(
          (n, b) => n + b.indices.byteLength + b.positions.byteLength,
          0,
        );
        expect(frontierPacketBytes(mesh) + bytes).toBeLessThanOrEqual(half);
        digests.set(cell.join(":"), String(fingerprint(mesh)));
      }
      expect(new Set(digests.values()).size).toBe(signed.length);
      for (const cell of [...signed].reverse())
        expect(String(fingerprint(read(cell)))).toBe(digests.get(cell.join(":")));
    }
  },
  15000,
);

it.each([
  [highlandSitePack, foldedSitePack, "fold:LowerGallery", "fold:Sink", {}],
  [
    subalpineSitePack,
    cleftSitePack,
    "rift:NarrowDescent",
    "rift:Sink",
    { throatMm: 4850, talus: 38 },
  ],
] as const)(
  "publishes a real descending passage across a forested mountain, cold restores and walks both ways on native surfaces",
  async (habitat, gallery, demand, form, extra) => {
    const packs = [habitat, cavernSitePack, karstSitePack, gallery];
    const installation = await installSiteProviders(packs);
    const root = {
      world: parseDurableId("upland:survey", ""),
      timeline: parseDurableId("upland:edition", ""),
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
      seed: parseWorldSeed(88031),
      catalog: installation.metadata.lock,
    };
    const journal = new WorldJournal(root);
    const api = await siteGeneration(journal, undefined, { installation });
    const draft = siteDraft(root, {
      style,
      size: 24,
      cellSize: 4,
      relief: 21,
      vegetation: 0.64,
      rivers: 0,
      lakes: 0,
      links: [],
      items: [{ id: "deep", form: demand }],
      samples: [],
    });
    const result = await api.handle(canonicalJson(draft), stop);
    if (result.kind !== "Committed") throw Error(JSON.stringify(result).slice(0, 720));
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const restored = await installSiteProviders([...packs].reverse());
    const { plan } = await restoreSite(cold, undefined, restored);
    expect(plan.placed[0]?.form).toBe(form);
    const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, restored.stock);
    expect(parts(mesh).has("descent:3:endwall")).toBe(true);
    expect(
      await walkDescent(plan, mesh, { fallMm: 4500, gradePermille: 205, bank: "either", ...extra }),
    ).toBeGreaterThan(1000);
    const legacy = await installSiteProviders([riparianSitePack, ...packs.slice(1)]);
    await expect(restoreSite(cold, undefined, legacy)).rejects.toThrow("Unsupported site edition");
  },
  25000,
);

it.each([subalpineSitePack, plumeSitePack])(
  "keeps $version far cover exact and resumes an indexed spray at the minimum paid page without losing, doubling or retinting a corner",
  paidSpray,
);

async function paidSpray(habitat: typeof subalpineSitePack) {
  const { stock } = await installSiteProviders([habitat]);
  const old = await installSiteProviders([highlandSitePack]);
  const project = solveSite({ ...request, size: 8, vegetation: 1 }, { stock });
  if (project.kind !== "Witness") throw Error(JSON.stringify(project));
  const plan = project.plan;
  const far = buildSiteGeometry(plan, "far", 0, 8, undefined, stock);
  expect(fingerprint(far)).toBe(
    fingerprint(buildSiteGeometry(plan, "far", 0, 8, undefined, old.stock)),
  );
  for (let row = 0; row < 8; ++row) {
    const near = buildSiteGeometry(plan, "near", row, row + 1, undefined, stock);
    const spray = near.batches
      .find((b) => b.material === "leaf")
      ?.parts.find((p) => p.part.endsWith(":limb-0-fan"));
    if (!spray) continue;
    expect(spray.faceCount).toBe(20);
    const read = (pages: readonly SiteGeometry[]) => {
      const records = new Map<string, number[]>();
      for (const m of pages)
        for (const b of m.batches)
          for (const part of b.parts) {
            const key = b.material + "/" + part.part;
            let samples = records.get(key);
            if (!samples) records.set(key, (samples = []));
            for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); ++i) {
              const v = Number(b.indices[i]);
              samples.push(
                ...b.positions.subarray(v * 3, v * 3 + 3),
                ...b.normals.subarray(v * 3, v * 3 + 3),
                ...b.colors.subarray(v * 4, v * 4 + 4),
              );
            }
          }
      return records;
    };
    const paid: SiteGeometry[] = [];
    let firstSurface = 0;
    for (let i = 0; i < 100; ++i) {
      const slice = buildSiteGeometry(
        plan,
        "near",
        row,
        row + 1,
        { firstSurface, maxBytes: 4096 },
        stock,
      );
      paid.push(slice);
      if (slice.nextSurface === undefined) break;
      expect(slice.nextSurface).toBeGreaterThan(firstSurface);
      firstSurface = slice.nextSurface;
    }
    expect(paid.length).toBeGreaterThan(1);
    expect(read(paid)).toEqual(read([near]));
    return;
  }
  throw Error("No indexed spray in measured stand");
}
