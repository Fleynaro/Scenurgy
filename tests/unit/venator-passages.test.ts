import { createHash } from "node:crypto";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import {
  buildVenatorJunction,
  buildVenatorPassage,
  venatorPassageCards,
  venatorPassageSymbols,
} from "@scenurgy/star-wars-pack/levels/venator/passages";
import {
  buildVenatorBriefingRoom,
  buildVenatorCompanionway,
  buildVenatorEscapeGallery,
  buildVenatorRelayHall,
  venatorRoomCards,
} from "@scenurgy/star-wars-pack/levels/venator/rooms";

const hash = (a: Uint8Array | Float32Array) => createHash("sha256").update(a).digest("hex");
const modules = [
  buildVenatorPassage,
  buildVenatorJunction,
  buildVenatorBriefingRoom,
  buildVenatorRelayHall,
  buildVenatorEscapeGallery,
  buildVenatorCompanionway,
];
/** Check the actual values entering the Gallery renderer. A collapsed quad,
 * stale short normal array or a NaN UV can otherwise hide inside a valid AABB. */
function integrity(d: GalleryMesh) {
  if (
    !d.normals ||
    d.normals.length !== d.positions.length ||
    !d.normals.every(Number.isFinite) ||
    !d.positions.every(Number.isFinite)
  )
    throw Error("Bad deck geometry");
  if (
    d.surfaceMap &&
    (!d.surfaceMap.repeatV ||
      !d.surfaceMap.uv.every((k) => Number.isFinite(k) && Math.abs(k) <= 4096))
  )
    throw Error("Unmapped metal");
  let next = 0;
  for (const range of d.surfaces ?? []) {
    if (
      !range.slot ||
      !range.part ||
      range.firstIndex !== next ||
      range.indexCount <= 0 ||
      range.indexCount % 3
    )
      throw Error("Missing surface ownership");
    next += range.indexCount;
  }
  if (next !== d.indices.length) throw Error("Unbound index suffix");
  for (let i = 0; i < d.indices.length; i += 3) {
    const v = (t: number, k: number) => d.positions[3 * (d.indices[i + t] ?? NaN) + k] ?? NaN;
    const x = v(1, 0) - v(0, 0),
      y = v(1, 1) - v(0, 1),
      z = v(1, 2) - v(0, 2);
    const u = v(2, 0) - v(0, 0),
      j = v(2, 1) - v(0, 1),
      w = v(2, 2) - v(0, 2);
    if (!(Math.hypot(y * w - z * j, z * u - x * w, x * j - y * u) > 1e-9))
      throw Error(
        "Collapsed facet: " +
          (d.surfaces?.find((r) => r.firstIndex + r.indexCount > i)?.slot ?? "unbound"),
      );
  }
}

it("replays every crew preset as a real Gallery model, including turns, windows and all three LODs", async () => {
  for (const card of [...venatorPassageCards, ...venatorRoomCards]) {
    for (const example of card.presets)
      for (const lod of [0, 1, 2] as const) {
        const output = await card.build({ ...example.values, lod });
        expect(output.meshes.length).toBeGreaterThan(1);
        for (const d of output.meshes) integrity(d);
        if (lod === 2) expect(output.meshes.every((m) => !m.surfaceMap)).toBe(true);
      }
  }
}, 25000);
it("maintains physical datums, registered semantics and contacts across LOD and emitter changes", async () => {
  const symbols = new Set<string>(venatorPassageSymbols.map((s) => s.id));
  for (const build of modules) {
    const near = await build(0);
    const parts = new Set(near.construction.parts.map((p) => p.id));
    expect(near.construction.parts.every((p) => symbols.has(p.type))).toBe(true);
    expect(
      near.construction.slots.every(
        (s) => parts.has(s.part) && symbols.has(s.substance) && symbols.has(s.appearance),
      ),
    ).toBe(true);
    for (const lod of [1, 2] as const) {
      const far = await build(lod);
      expect(hash(far.contact)).toBe(hash(near.contact));
      expect(far.construction.attachments).toEqual(near.construction.attachments);
      expect(far.facts.Triangles).toBeLessThan(near.facts.Triangles);
    }
    const off = await build(0, { gain: 0, lamp: 0xff4300, signal: 0x111111, cutaway: true });
    const samples = (a: typeof off) =>
      a.complete.flatMap((m) =>
        m.surfaceMap ? [hash(m.surfaceMap.rgba), hash(m.surfaceMap.uv)] : [],
      );
    expect(samples(off)).toEqual(samples(near));
    expect(off.complete.every((m) => !m.emission)).toBe(true);
    expect(near.complete.some((m) => m.emission)).toBe(true);
    expect(hash(off.contact)).toBe(hash(near.contact));
    expect(off.meshes.length).toBeLessThan(off.complete.length);
  }
});
it("fits tight and expansive non-presets without amputating a corner or inventing a hatch", async () => {
  const examples = await Promise.all([
    buildVenatorPassage(0, {
      width: 5,
      length: 3,
      height: 3.6,
      iris: 1.28,
      doorWidth: 3,
      doorHeight: 3,
      portGlass: true,
      sill: 1.45,
    }),
    buildVenatorPassage(0, { width: 9, length: 128, pitch: 3, frequency: 1 }),
    buildVenatorBriefingRoom(0, { width: 12, length: 14, monitors: 5, seats: 6, table: 3 }),
    buildVenatorEscapeGallery(0, { width: 12, length: 14, berths: 4, collar: 1.35, fasteners: 12 }),
    buildVenatorRelayHall(0, { width: 21, length: 26, height: 9, ribs: 22, tiers: 9, pitch: 3 }),
    buildVenatorCompanionway(0, {
      height: 5,
      rise: 2.2,
      treads: 18,
      length: 14,
      width: 12,
      spread: 4.8,
    }),
    buildVenatorJunction(0, {
      port: false,
      aft: false,
      doorWidth: 3,
      doorHeight: 3,
      height: 3.6,
      width: 5,
      length: 5,
    }),
  ]);
  for (const e of examples) {
    for (const m of e.complete) {
      integrity(m);
      const { min, max } = e.construction.bounds;
      if (
        !m.positions.every(
          (v, i) => v >= (min[i % 3] ?? NaN) - 0.0001 && v <= (max[i % 3] ?? NaN) + 0.0001,
        )
      )
        throw Error("Outside compartment");
    }
  }
  const turn = examples[6];
  expect([...turn.outlets.keys()]).toEqual(["fore", "starboard"]);
  expect(examples[0].construction.slots.some((s) => s.optical.kind === "transmissive")).toBe(true);
  await expect(buildVenatorJunction(1, { aft: false, port: false, fore: false })).rejects.toThrow(
    /two or more/u,
  );
  await expect(buildVenatorPassage(0, { length: 3.128 })).rejects.toThrow();
  await expect(buildVenatorPassage(0, { width: NaN })).rejects.toThrow();
});

it("keeps enamel sampling metric on a long run without a pigment row becoming a shadow stripe", async () => {
  const { meshes } = await buildVenatorPassage(0, { length: 96, pitch: 6 });
  const maps = meshes.flatMap((m) => (m.surfaceMap ? [m.surfaceMap] : []));
  expect(maps.length).toBeGreaterThan(1);
  expect(new Set(maps.map((m) => m.rgba)).size).toBe(1);
  const stock = maps[0];
  if (!stock) throw Error("Missing rolled stock");
  expect(stock.width).toBe(128);
  expect(stock.height).toBe(128);
  // A row-shared brush value formerly produced full-length stripes. Check
  // variation of the *raw pigment*, without JPEG or lighting contamination.
  const means = Array.from({ length: stock.height }, (_, y) => {
    let sum = 0;
    for (let x = 0; x < stock.width; x++) sum += stock.rgba[(x + y * stock.width) * 4] ?? NaN;
    return sum / stock.width;
  });
  expect(Math.max(...means) - Math.min(...means)).toBeLessThan(5);
  // Each face follows the admitted metre chart. Refer to the dominant plane
  // independently so normalizing per object or wrapping endpoints would fail.
  let inspected = 0,
    maxSpan = 0;
  for (const { positions, normals, surfaceMap } of meshes) {
    if (!surfaceMap || !normals) continue;
    const { uv } = surfaceMap;
    expect(surfaceMap.repeatV).toBe(true);
    expect(surfaceMap.grain).toBeGreaterThan(0);
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
      if (Math.abs(normals[i + 1] ?? 0) < 0.99) continue;
      const physicalZ = positions[i + 2] ?? NaN,
        v = uv[j + 1] ?? NaN;
      if (Math.abs(physicalZ - 0.4 * v) > 0.0001) throw Error("Lost metric phase");
      maxSpan = Math.max(maxSpan, Math.abs(v));
      inspected++;
    }
  }
  expect(inspected).toBeGreaterThan(100);
  expect(maxSpan).toBeGreaterThan(100);
});
