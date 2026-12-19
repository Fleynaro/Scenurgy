import { expect, it } from "vitest";
import { availableCameraLocations, type GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildVenatorReplacementBridge } from "../../../asset-packs/star-wars/levels/venator/replacement-bridge";
import { referenceFrame } from "../../../asset-packs/star-wars/levels/venator/replacement-bridge/contract";
import { replacementBridgeCard } from "../../../asset-packs/star-wars/levels/venator/replacement-bridge/gallery";
import { blocked } from "./triangle-contact-fixture";

const prefix = "bridge.";
const families = ["shell", "decks", "consoles", "fittings"] as const;

/** @param meshes - Actual resident buffers, not names on an empty construction node.
 * @returns Set of component IDs that have at least one real triangle. */
function owners(meshes: readonly GalleryMesh[]) {
  return new Set(
    meshes.flatMap((m) => (m.surfaces ?? []).filter((s) => s.indexCount >= 3).map((s) => s.part)),
  );
}

/** Inspect every draw, cheaply accumulating a single error location rather than making millions
 * of expectation objects. Degenerate triangles, nonfinite normals and out-of-bounds indices
 * can invalidate an otherwise plausible JPEG.
 * @param meshes - One resident output from the actual standalone provider. */
function assertFiniteTriangles(meshes: readonly GalleryMesh[]) {
  for (const mesh of meshes) {
    const p = mesh.positions;
    expect(mesh.normals?.length).toBe(p.length);
    expect(mesh.normals?.every(Number.isFinite), mesh.material + " nonfinite normal").toBe(true);
    expect(p.every(Number.isFinite), mesh.material + " nonfinite vertex").toBe(true);
    let invalid = -1;
    const ids = mesh.indices;
    for (let i = 0; i < ids.length; i += 3) {
      const a = 3 * (ids[i] ?? -1),
        b = 3 * (ids[i + 1] ?? -1),
        c = 3 * (ids[i + 2] ?? -1);
      const ux = Number(p[b]) - Number(p[a]),
        uy = Number(p[b + 1]) - Number(p[a + 1]),
        uz = Number(p[b + 2]) - Number(p[a + 2]);
      const vx = Number(p[c]) - Number(p[a]),
        vy = Number(p[c + 1]) - Number(p[a + 1]),
        vz = Number(p[c + 2]) - Number(p[a + 2]);
      const x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx;
      if (!(x * x + y * y + z * z > 1e-19)) {
        invalid = i / 3;
        break;
      }
    }
    expect(invalid, mesh.material + " invalid triangle ordinal").toBe(-1);
  }
}

it("retains the source frame, walkable pits and unobstructed forward aisle on all three authored LODs", async () => {
  const count: number[] = [];
  for (const lod of [0, 1, 2]) {
    const room = await buildVenatorReplacementBridge({ lod });
    assertFiniteTriangles(room.meshes);
    const resident = owners(room.meshes);
    for (const family of families)
      expect(
        [...resident].some((s) => s.startsWith(prefix + family + ".")),
        String(lod) + " " + family,
      ).toBe(true);
    const bounds = room.construction.bounds;
    expect(bounds.min[0]).toBeLessThan(-7.7);
    expect(bounds.max[0]).toBeGreaterThan(7.7);
    expect(bounds.min[2]).toBeCloseTo(referenceFrame.forwardGlassZ, 0);
    expect(bounds.max[2]).toBeCloseTo(referenceFrame.aftEndZ, 0);
    expect(bounds.min[1]).toBeLessThanOrEqual(referenceFrame.pitTop + 0.02);
    // The exposed crown reaches 3.089 m. The native source also contains sliding leaves parked invisibly above the lid (3.663 m); that surplus is intentionally absent.
    expect(bounds.max[1]).toBeCloseTo(3.09, 1);
    expect(room.construction.attachments).toHaveLength(0);
    const soup = [{ positions: room.contact }];
    const floors: readonly Vec3[] = [
      [0.08, 0, 2.4],
      [-2.2, -1.68, 2.4],
      [2.2, -1.68, 2.4],
      [0.12, 0, 18.75],
    ];
    for (const at of floors)
      expect(blocked(soup, at, [0, 1, 0], 0.035), "missing surveyed floor: " + at).toBe(true);
    // Compare real optical geometry as well as solid soup: a decorative cabinet
    // inserted through the access aisle must fail, even when it has no collider.
    for (const x of [-0.3, 0.09, 0.31])
      for (const y of [0.35, 1.05, 1.7]) {
        const at: Vec3 = [x, y, 1.36];
        expect(blocked(soup, at, [0, 0, 1], 3.89), "blocked access: " + at).toBe(false);
        expect(blocked(room.meshes, at, [0, 0, 1], 3.89), "optical obstruction: " + at).toBe(false);
      }
    count.push(room.facts.Triangles);
    expect(room.facts.Triangles).toBeLessThan(referenceFrame.sourceTriangles);
    expect(room.meshes.length).toBeLessThanOrEqual(12);
  }
  expect(Number(count[0])).toBeGreaterThan(Number(count[1]));
  expect(Number(count[1])).toBeGreaterThan(Number(count[2]));
});

it("shows only physically resident camera locations; a peel removes only the overhead and keeps the intact collision build", async () => {
  const intact = await replacementBridgeCard.build({});
  const cut = await replacementBridgeCard.build({ cutaway: true });
  const overhead = "bridge.decks.overhead";
  const initial = owners(intact.meshes),
    section = owners(cut.meshes);
  expect([...initial].some((k) => k.startsWith(overhead))).toBe(true);
  expect([...section].some((k) => k.startsWith(overhead))).toBe(false);
  expect(section).toEqual(new Set([...initial].filter((k) => !k.startsWith(overhead))));
  expect(availableCameraLocations(intact).map((c) => c.id)).toEqual([
    "forward-glazing",
    "aft-holotable",
    "operator-pit",
  ]);
  expect(availableCameraLocations(cut).map((c) => c.id)).toContain("overhead-section");
  expect(cut.facts?.["Contact faces"]).toBe(intact.facts?.["Contact faces"]);
  expect(Number(cut.facts?.["Visible triangles"])).toBeLessThan(
    Number(intact.facts?.["Visible triangles"]),
  );
});

it("keeps procedural finish variation independent of fabricating the structure and rejects invented dimensions", async () => {
  const a = await buildVenatorReplacementBridge({ lod: 1, seed: 3 }),
    b = await buildVenatorReplacementBridge({ lod: 1, seed: 73 });
  expect(a.construction.bounds).toEqual(b.construction.bounds);
  const pa = a.meshes.find((m) => m.surfaceMap)?.surfaceMap?.rgba,
    pb = b.meshes.find((m) => m.surfaceMap)?.surfaceMap?.rgba;
  expect(pa?.length).toBeGreaterThan(0);
  expect(pa?.some((v, i) => v !== pb?.[i])).toBe(true);
  await expect(buildVenatorReplacementBridge({ lod: 0.5 })).rejects.toThrow();
  await expect(buildVenatorReplacementBridge({ scale: 12 })).rejects.toThrow();
});

it("keeps all 48 populated forward key caps in front of the shell from the normal operator side", async () => {
  const room = await buildVenatorReplacementBridge();
  const caps = new Map<string, Vec3>();
  const shell = room.meshes.flatMap((m) => {
    const ids: number[] = [];
    for (const s of m.surfaces ?? []) {
      if (s.part.startsWith("bridge.shell."))
        ids.push(...m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount));
      if (
        !s.part.startsWith("bridge.consoles.bow.control.") ||
        !s.part.includes(".keys.cap.") ||
        caps.has(s.part)
      )
        continue;
      const i = s.firstIndex,
        a = Number(m.indices[i]) * 3,
        b = Number(m.indices[i + 1]) * 3,
        c = Number(m.indices[i + 2]) * 3;
      const point = (k: number) =>
        (Number(m.positions[a + k]) + Number(m.positions[b + k]) + Number(m.positions[c + k])) / 3;
      caps.set(s.part, [point(0), point(1), point(2)]);
    }
    return ids.length ? [{ positions: m.positions, indices: Uint32Array.from(ids) }] : [];
  });
  expect(caps.size).toBe(48);
  for (const [owner, [x, y, z]] of caps) {
    const r = Math.hypot(x, z),
      dx = (0.8 * x) / r,
      dy = -0.88,
      dz = (0.8 * z) / r,
      len = Math.hypot(dx, dy, dz);
    expect(
      blocked(
        shell,
        [x - dx / 2, y - dy / 2, z - dz / 2],
        [dx / len, dy / len, dz / len],
        len / 2 - 0.0001,
      ),
      owner,
    ).toBe(false);
  }
});
it("binds the clean lacquer only to the actual upward main floor and separates it from satin equipment", async () => {
  const on = await buildVenatorReplacementBridge({ lod: 0 }),
    off = await buildVenatorReplacementBridge({ lod: 0, deckReflection: 0 });
  type Reflective = GalleryMesh & {
    readonly planarReflection?: { readonly y: number; readonly strength: number };
  };
  const hinted = (m: Reflective) => m.planarReflection;
  const receivers = on.meshes.filter(hinted);
  expect(receivers).toHaveLength(1);
  const rec = receivers[0];
  if (!rec) throw Error("Missing polished floor");
  expect(hinted(rec)).toEqual({ y: 0, strength: 0.52 });
  expect(rec.positions.every((v, k) => k % 3 !== 1 || Math.abs(v) < 0.0007)).toBe(true);
  expect(rec.normals?.every((v, k) => k % 3 !== 1 || v > 0.999)).toBe(true);
  expect(rec.surfaces?.every((s) => s.part.startsWith("bridge.decks."))).toBe(true);
  expect(rec.emission ?? 0).toBe(0);
  const wall = on.meshes.find((m) => m.material.endsWith(".shell"));
  expect(Number(rec.roughness)).toBeLessThan(0.25);
  expect(Number(wall?.roughness) - Number(rec.roughness)).toBeGreaterThan(0.3);
  expect(Number(rec.weathering)).toBeLessThan(0.02);
  expect(off.meshes.filter(hinted)).toHaveLength(0);
  expect((await buildVenatorReplacementBridge({ lod: 2 })).meshes.filter(hinted)).toHaveLength(0);
  expect(off.facts.Triangles).toBe(on.facts.Triangles);
  expect(off.construction.colliders).toEqual(on.construction.colliders);
});
