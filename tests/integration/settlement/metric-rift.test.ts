import { surveyPigment } from "./survey-pigment";
import { assert, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { parseDurableId, parseWorldSeed, canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  type SiteSketch,
  type Cell,
  type SiteSample,
  materializeDescent,
  inspectDescent,
  parcelCells,
  type DescentDemand,
  type SiteGeometry,
  type SiteItem,
} from "@scenurgy/settlement-pack";
import {
  siteOrientationPack,
  bendSitePack,
  cavernSitePack,
  karstSitePack,
  descentSitePack,
  restoreSite,
  siteGeneration,
  siteDraft,
  districtSitePack,
  installSiteProviders,
} from "@scenurgy/settlement-pack/specialists";
import { throatWidth, apertureSheets } from "./descent-aperture";
import { crossRift } from "./rift-walk";
import { survey } from "./forest-work";

const profile: DescentDemand = {
  fallMm: 4500,
  gradePermille: 205,
  bank: "either",
  throatMm: 4850,
  talus: 38,
};
const stories = [
  { pitch: 9.95, seed: 763696, throatMm: 4850, turned: false },
  { pitch: 7.82, seed: 764740, throatMm: 4600, turned: true },
] as const;
type Story = (typeof stories)[number];
const forms = (q: DescentDemand) => [
  siteOrientationPack,
  cavernSitePack,
  karstSitePack,
  descentSitePack(q),
];
/** @param story - Independent seed, pitch, bearing and maximum span.
 * @returns Shared surface request, with one imposed dry approach, one
 * real dwelling and two possible river ports on the signed perimeter.
 * No elevations are supplied for the mouth, ramp or stream. */
function slope({ pitch, turned }: Story): SiteSketch {
  const n = 21,
    at = (u: number, v: number): Cell => (turned ? [v, u] : [u, v]),
    samples: SiteSample[] = [];
  for (let x = 0; x < n; x++)
    for (const z of [0, n - 1]) {
      samples.push({ at: at(x, z), layer: "water", value: 0 });
      if (x > 0 && x < n - 1 && x !== 15) samples.push({ at: at(z, x), layer: "water", value: 0 });
    }
  samples.push({ at: at(9, 4), layer: "height", value: 0.87 });
  return {
    size: n,
    cellSize: pitch,
    relief: 31.2,
    rivers: 1,
    lakes: 0,
    vegetation: 0.32,
    style: { period: 0.4, hue: 87, richness: 0.64 },
    items: [
      { id: "deep", form: "rift:NarrowDescent", pin: at(4, 6), facing: turned ? "north" : "west" },
      { id: "home", form: "house", pin: at(15, 5) },
    ],
    links: [],
    samples,
  };
}

/** @param mesh - Worker observation at one level. @returns Fingerprint of the
 * dereferenced display streams outside the excavation (including water).
 * Neither topology order nor a reassigned part may hide a changed corner. */
function envelope(mesh: SiteGeometry) {
  const hash = createHash("sha256");
  for (const b of mesh.batches)
    for (const p of b.parts)
      if (p.owner !== "deep") {
        hash.update(canonicalJson([b.material, p.owner, p.part, p.faceCount]));
        for (const buffer of [b.positions, b.normals, b.colors]) {
          const width = buffer === b.colors ? 4 : 3;
          const values = new Float32Array(p.faceCount * 3 * width);
          for (let i = 0; i < p.faceCount * 3; i++) {
            const k = Number(b.indices[3 * p.firstFace + i]) * width;
            values.set(buffer.subarray(k, k + width), width * i);
          }
          hash.update(values);
        }
      }
  return hash.digest("hex");
}

/** @param w - A cold readback. @returns All non-cave native bodies in order. */
function trace(w: Awaited<ReturnType<typeof survey>>) {
  const hash = createHash("sha256");
  for (const b of w.surfaces.contacts)
    if (b.owner !== "deep")
      hash
        .update(b.owner ?? "")
        .update(b.positions)
        .update(b.indices);
  return hash.digest("hex");
}

/** @param story - Same real director input as the new installation.
 * @param closed - Historical service. A physical refusal is not a licence
 * to select a wider service or publish even the unrelated house. */
async function refused(story: Story, closed: DescentDemand) {
  const kit = await installSiteProviders([districtSitePack, bendSitePack, ...forms(closed)]);
  const root = {
    world: parseDurableId("survey:stand", ""),
    timeline: parseDurableId("survey:principal", ""),
    seed: parseWorldSeed(story.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: kit.metadata.lock,
  };
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const result = await host.handle(
    canonicalJson(siteDraft(root, slope(story))),
    new AbortController().signal,
  );
  expect(result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
}

for (const story of stories)
  it(
    "admits a ground-entered " +
      (story.turned ? "north" : "west") +
      " throat from the adjoining signed land",
    async () => {
      const input = slope(story),
        closed = { ...profile, throatMm: story.throatMm };
      const q = { ...closed, throatFit: "metric/v1" as const };
      await refused(story, closed);
      const w = await survey(story.seed, input, bendSitePack, forms(q));
      const item = w.plan.placed.find((i) => i.id === "deep");
      assert(item && item.form === "rift:Sink");
      expect(item.turn).toBe(story.turned ? 2 : 3);
      expect(w.plan.placed.some((p) => p.id === "home" && p.form === "house")).toBe(true);
      const heights = w.plan.tiles.map((t) => t.y);
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(20);
      const old = materializeDescent(closed, item, story.pitch, w.plan.seed, 16);
      expect(inspectDescent(item, old, closed)).toMatchObject({
        kind: "Refused",
        reason: "Aperture",
      });
      expect(throatWidth(old)).toBeGreaterThan(story.throatMm / 1000);
      for (const detail of [8, 16, 32] as const) {
        const cut = materializeDescent(q, item, story.pitch, w.plan.seed, detail);
        const read = inspectDescent(item, cut, q);
        expect(apertureSheets(cut)).toBeGreaterThan(0.01);
        assert(read.kind === "Measured");
        expect(read.side).toBe(story.turned ? -1 : 1);
        expect(throatWidth(cut)).toBeLessThan(story.throatMm / 1000);
      }
      // A separately granted wider legacy service is a lawful control, not a retry.
      const prior = await survey(
        story.seed,
        input,
        bendSitePack,
        forms({ ...closed, throatMm: 6500 }),
      );
      expect(w.plan).toEqual(prior.plan);
      expect(trace(w)).toBe(trace(prior));
      for (const tier of ["near", "far"] as const) {
        expect(envelope(w[tier].mesh)).toBe(envelope(prior[tier].mesh));
        expect(w[tier].triangles).toBe(prior[tier].triangles);
        expect(w[tier].bytes).toBe(prior[tier].bytes);
      }
      expect(w.charge).toBe(prior.charge);
      await expect(restoreSite(w.cold, undefined, prior.kit)).rejects.toThrow();
      const ticks = await crossRift(w, prior, item, q);
      expect(ticks).toBe(story.turned ? 1534 : 1732);
    },
    60000,
  );

it("retains the 1.2 lock, Worker draws and native faces exactly; one new pin cannot open it", async () => {
  const older = await survey(71425, slope(stories[0]), bendSitePack, forms(profile));
  expect(older.kit.metadata.lock).toBe(
    "9d83483c38b6ff167303aa4039386c33c2ba24313399e3258d18430d9a12663f",
  );
  expect(surveyPigment(older.near.mesh)).toBe(
    "b1ad54c04820552c05d7d3cd6956fd20ae308382ca9213890d24d1b7fdec106d:23e9dc752dcfc1cc28f54ad55b701303750d44a9f10984d41096a1b2a35a4615",
  );
  expect(surveyPigment(older.far.mesh)).toBe(
    "aa7df75e1cc763e0f308a0befaf729983b80b4579c2b96f3245b474885b3f760:8ed6f2391536111cf35102aaddeed40c3d1c12bbf686f2f8677f981ca126ccc7",
  );
  expect(older.contact).toBe("ad962b3fd7ef6ad14b55eccc625395f115e4161bba063873f74349dadbdc84ec");
  const metric = await installSiteProviders([
    districtSitePack,
    bendSitePack,
    ...forms({ ...profile, throatFit: "metric/v1" }),
  ]);
  expect(metric.metadata.lock).not.toBe(older.kit.metadata.lock);
  await expect(restoreSite(older.cold, undefined, metric)).rejects.toThrow();
}, 30000);

it("limits a sharp high-resolution crest by both adjacent faces instead of hiding a folded arch", () => {
  const q = { ...profile, throatFit: "metric/v1" as const };
  const row = descentSitePack(q).recipes[0];
  assert(row);
  for (const pitch of [9.95, 9.15]) {
    const item: SiteItem = {
      id: "deep",
      form: row.form,
      ...parcelCells(row, pitch),
      floors: 1,
      style: { period: 0.32, hue: 94, richness: 0.6 },
      support: "land",
      entrance: true,
    };
    // This number is an isolated provider seed, not a World seed.
    const original = materializeDescent(profile, item, pitch, 72909, 32);
    const current = materializeDescent(q, item, pitch, 72909, 32);

    expect(() => apertureSheets(original)).toThrow("Folded arch");
    expect(inspectDescent(item, original, q)).toEqual({ kind: "Refused", reason: "Rim" });
    expect(apertureSheets(current)).toBeGreaterThan(0.01);
    expect(inspectDescent(item, current, q).kind).toBe("Measured");
  }
  const { fallMm, gradePermille, bank } = profile;
  expect(() =>
    descentSitePack({ fallMm, gradePermille, bank, throatMm: 4850, throatFit: "metric/v1" }),
  ).toThrow(RangeError);
  expect(() =>
    descentSitePack({ ...q, throatFit: "metric/v2" } as unknown as DescentDemand),
  ).toThrow(RangeError);
}, 15000);
