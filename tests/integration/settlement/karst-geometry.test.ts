import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  materializeSiteCavern,
  materializeSiteKarst,
  inspectKarst,
  parcelCells,
  siteSurfaceBehavior,
  stockExtents,
} from "@scenurgy/settlement-pack";
import type { SiteGeometry, SiteItem } from "@scenurgy/settlement-pack";
import {
  karstSitePack,
  cavernSitePack,
  installSiteProviders,
} from "@scenurgy/settlement-pack/specialists";

const kit = () => installSiteProviders([karstSitePack, cavernSitePack]);
const style = { period: 0.21, richness: 0.57, hue: 92 };
const levels = [8, 16, 32] as const;

/** @param mesh - Attributed draw output, not a planner descriptor.
 * @returns Compact fingerprint of the actual transfer arrays in polygon order. */
function digest(mesh: SiteGeometry) {
  const h = createHash("sha256");
  for (const b of mesh.batches)
    h.update(JSON.stringify(b.parts))
      .update(b.positions)
      .update(b.normals)
      .update(b.colors)
      .update(b.indices);
  return h.digest("hex");
}

it("retains all sixty previous hollow owner, slot and geometry streams", async () => {
  // Captured on 79abf424 before extracting the weld. Hash the raw arrays
  // and complete per-batch slot runs, including order, not implementation details.
  const prior = await installSiteProviders([cavernSitePack]);
  expect(prior.stock.form("karst:Karst")).toBeUndefined();
  expect(prior.metadata.packPin("hollow")).toEqual((await kit()).metadata.packPin("hollow"));
  const h = createHash("sha256");
  for (const [step, width, depth] of [
    [1, 9, 15],
    [3, 3, 5],
    [4, 3, 5],
    [8, 3, 5],
    [10, 3, 5],
  ] as const)
    for (const seed of [701, 817, 50079, 53197])
      for (const detail of [8, 16, 32] as const) {
        const g = materializeSiteCavern(
          {
            id: "preserved",
            form: "hollow:Cavern",
            width,
            depth,
            floors: 1,
            style: { period: 0.21, richness: 0.57, hue: 92 },
            support: "land",
            entrance: true,
          },
          step,
          seed,
          detail,
        );
        for (const b of g.batches)
          h.update(JSON.stringify(b.parts))
            .update(b.positions)
            .update(b.normals)
            .update(b.colors)
            .update(b.indices);
      }
  expect(h.digest("hex")).toBe("60564ef626813f8ac332b4e0cea3a6fd9ea06921e27ca8b1b30e4f5033254944");
});

it("fits independent real branch trees into the same dry service contract at three inspection levels", async () => {
  const installation = await kit(),
    r = installation.stock.form("karst:Karst");
  if (!r) throw Error("Missing implementation");
  const diversity = new Set<number>(),
    forms = new Set<string>();
  for (const step of [1, 1.1, 3, 4, 5, 10]) {
    const item: SiteItem = {
      id: "deep",
      form: r.form,
      ...parcelCells(r, step),
      style,
      floors: 1,
      entrance: true,
      support: "land",
    };
    for (const seed of [50107, 2933, 44791]) {
      let fingerprint: string | undefined,
        oldCount = 0;
      for (const detail of levels) {
        const mesh = materializeSiteKarst(item, step, seed, detail);
        const reading = inspectKarst(item, mesh);
        if (!reading) throw Error("Missing passages " + [step, seed, detail].join("/"));
        const names = reading.exits.map((v) => v.path).join(",");
        if (fingerprint) expect(names).toBe(fingerprint);
        fingerprint = names;
        forms.add(names);
        diversity.add(reading.exits.length);
        expect(mesh.batches.map((b) => b.material).sort()).toEqual(["earth", "stone"]);
        expect(mesh.owners.map((o) => o.id)).toEqual([item.id]);
        let faces = 0,
          bytes = 0,
          ranges = 0;
        for (const b of mesh.batches) {
          faces += b.indices.length / 3;
          bytes +=
            b.positions.byteLength +
            b.normals.byteLength +
            b.colors.byteLength +
            b.indices.byteLength;
          ranges += b.parts.length;
          expect(
            b.parts.every(
              (p) =>
                p.owner === item.id &&
                siteSurfaceBehavior(b.material, p.part).solid &&
                siteSurfaceBehavior(b.material, p.part).opaque,
            ),
          ).toBe(true);
          expect(b.positions.length).toBe(b.indices.length * 3);
          expect(b.normals.every(Number.isFinite)).toBe(true);
        }
        expect(ranges).toBe(5 + (2 * reading.exits.length - 1) * 4 + reading.exits.length);
        expect(faces).toBeGreaterThan(oldCount);
        oldCount = faces;
        expect(faces).toBeLessThanOrEqual(({ 8: 900, 16: 3100, 32: 10752 } as const)[detail]);
        expect(bytes).toBe(126 * faces);
        expect(digest(materializeSiteKarst(item, step, seed, detail))).toBe(digest(mesh));
      }
    }
    expect(
      stockExtents({ ...item, width: 3 }, step, 50107, undefined, installation.stock),
    ).toBeUndefined();
  }
  expect(Array.from(diversity).sort()).toEqual([2, 3, 4, 5]);
  expect(forms.size).toBeGreaterThanOrEqual(4);
}, 30000);

/** @param mesh - Valid local shell. @param x - Offset across the approach.
 * @returns The same shell plus a closed, fully attributed rock. All its
 * vertices fall outside the walker width, and it lies between projection
 * stations. A nearest-column or naked edge-pair check alone misses it. */
function obstruction(mesh: SiteGeometry, x: number): SiteGeometry {
  const stone = mesh.batches.find((b) => b.material === "stone");
  if (!stone) throw Error("Missing rock");
  // At pitch 3, the graded 18 m approach descends from 0 to -4.089.
  // The obstructing wedge meets the torso halfway between the first two probes.
  const obstacle = {
    ...stone,
    positions: Float32Array.of(
      x - 0.8,
      0.14,
      15.6,
      x + 0.8,
      0.14,
      15.6,
      x - 0.8,
      0.92,
      15.6,
      x + 0.8,
      0.92,
      15.8,
    ),
    indices: Uint16Array.of(0, 1, 2, 2, 1, 3, 0, 2, 3, 0, 3, 1),
    normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1),
    colors: new Float32Array(16).fill(1),
    parts: [{ owner: "deep", part: "arch", firstFace: 0, faceCount: 4 }],
  };
  return { ...mesh, batches: [...mesh.batches, obstacle] };
}

it("rejects a closed obstruction missed by the station probes, exchanged end labels and glazing as rock", () => {
  const item: SiteItem = {
    id: "deep",
    form: "karst:Karst",
    width: 9,
    depth: 13,
    style,
    floors: 1,
    entrance: true,
    support: "land",
  };
  const mesh = materializeSiteKarst(item, 3, 50107, 16);
  const reading = inspectKarst(item, mesh);
  if (!reading) throw Error("Absent network");
  expect(inspectKarst(item, obstruction(mesh, 0))).toBeUndefined();
  expect(inspectKarst(item, obstruction(mesh, 3))).toEqual(reading);
  expect(
    inspectKarst(item, {
      ...mesh,
      batches: mesh.batches.map((b) => (b.material === "stone" ? { ...b, material: "glass" } : b)),
    }),
  ).toBeUndefined();
  const caps = reading.exits.map((e) => "passage:" + e.path + ":endwall");
  const misnamed = {
    ...mesh,
    batches: mesh.batches.map((b) => ({
      ...b,
      parts: b.parts.map((p) => {
        const i = caps.indexOf(p.part);
        if (i === -1) return p;
        const name = caps[(i + 1) % caps.length];
        if (!name) throw Error("Unknown cap");
        return { ...p, part: name };
      }),
    })),
  };
  expect(inspectKarst(item, misnamed)).toBeUndefined();
  const missing = structuredClone(mesh);
  const batch = missing.batches[0];
  if (!batch) throw Error("No surfaces");
  batch.indices[0] = Number(batch.indices[1]);
  expect(inspectKarst(item, missing)).toBeUndefined();
  expect(inspectKarst({ ...item, entrance: false }, mesh)).toBeUndefined();
  expect(inspectKarst({ ...item, support: "water" }, mesh)).toBeUndefined();
  expect(inspectKarst({ ...item, form: "hollow:Cavern" }, mesh)).toBeUndefined();
  expect(() => materializeSiteKarst({ ...item, width: 7 }, 3, 50107, 16)).toThrow();
});
