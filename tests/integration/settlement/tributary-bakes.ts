import { expect } from "vitest";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  readSiteSurfaces,
  type SiteContactSource,
} from "../../../apps/client/rendering/site/physical-surfaces";
import { separateBanks } from "../../../apps/client/rendering/site/tributary-contacts";
import type { FrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";

/** @param source - Independently measured Cook input.
 * @param book - Oriented exact coordinate triples across every solid
 * (including repeated faces). @param sign - Add original or deduct bake.
 * @param partition - Only the separately isolated banks must have no common edge. */
function inventory(
  source: SiteContactSource,
  book: Map<string, number>,
  sign: number,
  partition: boolean,
) {
  const xyz = (j: number) => Array.from(source.positions.subarray(3 * j, 3 * j + 3)).join(",");
  const edges = new Set<string>();
  for (let i = 0; i < source.indices.length; i += 3) {
    const v = (k: number) => xyz(Number(source.indices[i + k]));
    const a = v(0),
      b = v(1),
      c = v(2);
    if (partition) {
      for (const e of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const k = e.sort().join("/");
        if (edges.has(k)) throw Error("Shared native bank edge within a cook");
        edges.add(k);
      }
    }
    const key = [source.owner ?? "terrain", a, b, c].join("|");
    const amount = (book.get(key) ?? 0) + sign;
    if (amount === 0) book.delete(key);
    else book.set(key, amount);
  }
}

/** @param field - Reopened signed issue. @param cell - Actual page.
 * @param mesh - Worker or independently generated receipt.
 * @param live - Issued shapes. @param signal - Same frame.
 * @returns Number of true native bank cooks. No private labels nor
 * diagnostic group assignments are used as a face oracle. */
export async function auditBankBakes(
  field: SiteFrontier,
  cell: Cell,
  mesh: SiteGeometry,
  live: FrontierSolids,
  signal: AbortSignal,
) {
  const measured = await readSiteSurfaces(
    mesh,
    { size: 8, cellSize: field.plan.cellSize, placed: [] },
    signal,
  );
  if (!measured) throw Error("Missing bank inventory");
  const src = measured.contacts,
    first = src[0];
  if (!first) throw Error("Missing source");
  const bytes = (p: SiteContactSource) => p.positions.byteLength + p.indices.byteLength;
  const pre = src.reduce((s, p) => s + bytes(p), 0);
  const bakes = separateBanks(field, cell, mesh, src, live.bytes);
  if (!bakes) {
    expect(live.bytes).toBe(pre);
    expect(live.solids.length).toBe(src.length);
    return 0;
  }
  const ledger = new Map<string, number>();
  for (const s of src) inventory(s, ledger, 1, false);
  for (const p of bakes.contacts) inventory(p, ledger, -1, p !== bakes.stock);
  expect(ledger.size).toBe(0);
  expect(live.solids.map((s) => s.owner)).toEqual(
    bakes.contacts.map(() => ["frontier", ...cell].join(":")),
  );
  const count = bakes.contacts.length;
  expect(bakes.reserve).toBe(pre + 4096 * count);
  expect(live.bytes).toBe(bakes.reserve + bakes.contacts.reduce((s, p) => s + bytes(p), 0));
  expect(() => separateBanks(field, cell, mesh, src, live.bytes - 1)).toThrow("reservation");
  expect(() => separateBanks({ ...field }, cell, mesh, src)).toThrow("Unregistered");
  expect(() => separateBanks(field, cell, mesh, [first, first])).toThrow("Unbounded");
  const changed = first.positions.slice();
  changed[1] = Number(changed[1]) + 0.25;
  expect(() => separateBanks(field, cell, mesh, [{ ...first, positions: changed }])).toThrow(
    "Mismatched",
  );
  // Re-nominate a real marked triangle before the full legitimate
  // surface. Rereading this packet also duplicates its coordinates under
  // new indices, so a comparison of source vertex IDs cannot catch it.
  const firstBank = bakes.contacts.find((p) => p !== bakes.stock);
  if (!firstBank) throw Error("No measured bank face");
  const v = new Float32Array(9);
  for (let i = 0; i < 3; i++) {
    const offset = 3 * Number(firstBank.indices[i]);
    v.set(firstBank.positions.subarray(offset, offset + 3), 3 * i);
  }
  const extra: SiteGeometry = {
    ...mesh,
    batches: [
      {
        material: "earth",
        positions: v,
        normals: new Float32Array(9),
        colors: new Float32Array(12),
        indices: new Uint16Array([0, 1, 2]),
        parts: [{ owner: null, part: "ground", firstFace: 0, faceCount: 1 }],
      },
      ...mesh.batches,
    ],
  };
  const duplicate = await readSiteSurfaces(
    extra,
    { size: 8, cellSize: field.plan.cellSize, placed: [] },
    signal,
  );
  if (!duplicate) throw Error("Unmeasured adversarial face");
  expect(() => separateBanks(field, cell, extra, duplicate.contacts)).toThrow(
    "Overlapping bank edge",
  );
  const bankCount = count - Number(!!bakes.stock);
  expect(bankCount).toBeGreaterThan(0);
  expect(bankCount).toBeLessThanOrEqual(4);
  return bankCount;
}
