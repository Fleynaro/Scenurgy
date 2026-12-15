import { expect, it } from "vitest";
import { Skyline } from "@scenurgy/generation-pack/urban";
import {
  ENTRY_BYTES,
  ENTRY_OWNER_LIMIT,
  entryAtlasRows,
} from "@scenurgy/generation-pack/preview/entry-courses";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";

const place = { x: 36, y: 4.8, z: 49 };
const house = decodeHouse({ width: 20, depth: 18, floors: 2, balcony: 0.65, interior: false });

it("tags only the untapered front and preserves every previous vertex and optical channel", () => {
  const control = new Skyline({ x: 0, z: 0 });
  const compact = new Skyline({ x: 0, z: 0 }, true);
  for (const s of [control, compact]) {
    s.building("contiguous-civic", { x: 15, y: 5, z: 19 }, 0.31, decodeCommercial({}));
    s.building("street-home", place, 0.64, house);
  }
  const before = control.finish();
  const after = compact.finish();
  if (!before || !after?.entryCourses || !after.courseWidth) throw Error("Missing owner table");
  expect(after.entryCourses.byteLength).toBe(ENTRY_BYTES);
  expect(entryAtlasRows(after.entryCourses)).toBe(1);
  expect(Array.from(after.entryCourses.slice(0, 4))).toEqual([1, 1, 1, 3]);
  expect(after.positions).toEqual(before.positions);
  expect(after.indices).toEqual(before.indices);
  expect(after.colors).toEqual(before.colors);
  expect(after.normals).toEqual(before.normals);
  expect(after.surfaces).toEqual(before.surfaces);
  expect(after.courseProfile).toEqual(before.courseProfile);
  expect(after.surfaceMap?.uv).toEqual(before.surfaceMap?.uv);

  const range = after.surfaces?.find((r) => r.part === "street-home");
  if (!range) throw Error("Lost native occurrence ownership");
  const face = Number(after.indices[range.firstIndex + 12]);
  expect(after.courseWidth.slice(face, face + 4)).toEqual(new Float32Array(4).fill(-1));
  expect(after.courseWidth.map((w) => (w < 0 ? 1 : w))).toEqual(before.courseWidth);
});

it("admits a bounded owner and keeps old, valid widths at its tail", () => {
  const s = new Skyline({ x: 0, z: 0 }, true);
  for (let i = 0; i <= ENTRY_OWNER_LIMIT; i++)
    s.building(String(i), { ...place, x: place.x + i * 28 }, 0, house);
  const m = s.finish();
  if (!m?.entryCourses || !m.courseWidth) throw Error("Missing expected geometry");
  expect(entryAtlasRows(m.entryCourses)).toBe(ENTRY_OWNER_LIMIT);
  expect(m.courseWidth.filter((w) => w < 0)).toHaveLength(ENTRY_OWNER_LIMIT * 4);
  const tail = m.surfaces?.at(-1);
  if (!tail) throw Error("No fallback building");
  const side = Number(m.indices[tail.firstIndex + 12]);
  expect(m.courseWidth.slice(side, side + 4)).toEqual(new Float32Array(4).fill(1));
});

it("rejects corrupt geometry metadata and admits a guard-only row", () => {
  const s = new Skyline({ x: 0, z: 0 }, true);
  s.building("measure", place, 0, house);
  const table = s.finish()?.entryCourses;
  if (!table) throw Error("Missing expected geometry");
  const noRecord = table.slice();
  noRecord[0] = 2;
  expect(entryAtlasRows(noRecord)).toBe(0);
  const blade = table.slice();
  blade.set(blade.slice(4, 8), 8); // forge a run through the real entrance
  expect(entryAtlasRows(blade)).toBe(0);
  const guarded = table.slice();
  guarded[1] = 2;
  guarded.fill(0, 8, 20);
  expect(entryAtlasRows(guarded)).toBe(1);
  expect(entryAtlasRows(table.subarray(1))).toBe(0);
  expect(entryAtlasRows(new Uint8Array((ENTRY_OWNER_LIMIT + 1) * ENTRY_BYTES))).toBe(0);
});
