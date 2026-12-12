import { expect, it } from "vitest";
import { coverForms, coverGeometry, prepareCover } from "@scenurgy/nature-pack/landscape";
import type { CoverForm, CoverLevel } from "@scenurgy/nature-pack/landscape";
import { landscapeFixture } from "./landscape-fixture";
import { isCoverWork, isCanopyWork } from "../../../apps/client/terrain/generation/stock-wire";
import {
  decodeCover,
  coverBudget,
  runCoverWork,
  runCanopyWork,
} from "../../../apps/client/terrain/generation/stock-work";

type Flight = Awaited<ReturnType<typeof landscapeFixture>>;

/** @param a - Admitted World. @param form - Desired ground family.
 * @param finest - Smallest detail index in this real request.
 * @returns The host-local recipe and exact wire task, without any geometry. */
async function coverJob(a: Flight, form: CoverForm, finest: CoverLevel) {
  const recipe = await prepareCover(form, a.source.catalog);
  const input = {
    ...a.source,
    kind: "terrain.ground-stock",
    recipe: a.land.coverRecipe,
    form,
    finest,
    stock: recipe.digest,
  } as const;
  return { input, recipe };
}

it("charges only the requested real ground levels and binds the actual opaque surfaces independently", async () => {
  const a = await landscapeFixture();
  try {
    const digests = new Set<string>();
    for (const form of coverForms) {
      let previous = Infinity;
      for (const finest of [0, 1, 2] as const) {
        const { input, recipe } = await coverJob(a, form, finest);
        expect(isCoverWork(input)).toBe(true);
        expect(isCanopyWork(input)).toBe(false);
        digests.add(input.stock);
        const { output, transfer } = await runCoverWork(input, a.telemetry, a.signal);
        expect(transfer.length).toBe(4 * (3 - finest));
        expect(new Set(transfer).size).toBe(transfer.length);
        const bytes = transfer.reduce((n, b) => n + b.byteLength, 0);
        expect(bytes).toBeLessThanOrEqual(coverBudget(finest));
        expect(bytes).toBeLessThan(previous);
        previous = bytes;
        const response = structuredClone(output, { transfer });
        expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
        expect(() => decodeCover(output, input, recipe)).toThrow();
        const stock = decodeCover(response, input, recipe);
        expect(stock.bytes).toBe(bytes);
        expect(stock.form).toBe(form);
        expect(stock.batches).toHaveLength(3 - finest);
        for (const { g, level, triangles } of stock.batches) {
          expect(g).toEqual(coverGeometry(form, level));
          expect(triangles).toBe(g.indices.length / 3);
          expect(
            g.surfaces.every(
              (s) =>
                stock.parts.get(s.slot)?.part === s.slot &&
                stock.parts.get(s.slot)?.optical.kind === "opaque",
            ),
          ).toBe(true);
        }
      }
    }
    expect(digests.size).toBe(4);
    expect(a.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  } finally {
    await a.close();
  }
}, 20000);

it("blocks missing or inflated batches, detached parent or version, aliases, false slots, a tree packet and late cancellation", async () => {
  const a = await landscapeFixture(17673);
  try {
    const { input, recipe } = await coverJob(a, "sedge", 0);
    const other = await coverJob(a, "heath", 0);
    const tree = await a.job("palm", 0);
    expect(isCoverWork(tree.input)).toBe(false);
    for (const request of [
      { ...input, form: "palm" },
      { ...input, finest: -1 },
      { ...input, finest: 0.1 },
      { ...input, pin: input.pin.slice(1) },
      { ...input, stock: undefined },
      { ...input, trace: {} },
    ])
      expect(isCoverWork(request)).toBe(false);
    for (const bad of [
      { ...input, stock: other.input.stock },
      { ...input, recipe: a.land.recipe },
      { ...input, recipe: a.land.canopyRecipe },
      { ...input, pin: input.stock },
    ]) {
      await expect(runCoverWork(bad, a.telemetry, a.signal)).rejects.toThrow();
    }
    const c = new AbortController();
    const pending = runCoverWork(input, a.telemetry, c.signal);
    c.abort();
    await expect(pending).rejects.toThrow();
    const treeBatch = await runCanopyWork(tree.input, a.telemetry, a.signal);
    const { output } = await runCoverWork(input, a.telemetry, a.signal);
    const read = (v: unknown) => decodeCover(v, input, recipe);
    expect(() => decodeCover(output, input, other.recipe)).toThrow();
    for (const bad of [
      treeBatch.output,
      { ...output, form: "heath" },
      { ...output, stock: other.input.stock },
      { ...output, recipe: a.land.canopyRecipe },
      { ...output, finest: 1 },
      { ...output, batches: output.batches.slice(1) },
      { ...output, batches: [...output.batches, ...output.batches] },
      { ...output, batches: treeBatch.output.batches },
    ])
      expect(() => read(bad)).toThrow();
    const [p, n, col, t] = output.batches[0] ?? [];
    if (!p || !n || !col || !t) throw Error("Expected a full batch");
    const joined = t.slice(),
      flipped = t.slice(),
      tint = col.slice(),
      oversize = p.slice();
    joined[0] = p.length / 3 - 1;
    flipped[0] = Number(t[1]);
    flipped[1] = Number(t[0]);
    tint[3] = 0.8;
    oversize[0] = 1.25;
    const padded = new Float32Array(p.length + 5).subarray(5);
    padded.set(p);
    for (const bad of [
      [p, p, col, t],
      [p, n, col, joined],
      [p, n, col, flipped],
      [p, n, tint, t],
      [oversize, n, col, t],
      [padded, n, col, t],
      [p, n, col, t, t],
    ]) {
      expect(() => read({ ...output, batches: [bad, ...output.batches.slice(1)] })).toThrow();
    }
  } finally {
    await a.close();
  }
}, 20000);
