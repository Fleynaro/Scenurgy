import { expect, it } from "vitest";
import type { AssetBinding } from "@scenurgy/world";
import { joinerySeat } from "@scenurgy/interior-pack/chair-rest";
import { parseDurableId } from "@scenurgy/contracts";
import { resolveRestPort } from "@scenurgy/generation/rest";
import type { RestReference } from "@scenurgy/generation/rest";
import { chairFixture } from "../assets/chair-fixture";

const id = (s: string) => parseDurableId("rest:" + s, "");
const signal = new AbortController().signal;
async function fixture(style: "ladder" | "upholstered", compact = false) {
  const f = await chairFixture();
  const prepared = await f.prepare({
    ...f.input,
    params: { style, ...(compact && { width: 0.42, depth: 0.4 }) },
  });
  const levels = await Promise.all([f.build(prepared, 0), f.build(prepared, 1)]);
  const binding: AssetBinding = {
    schemaVersion: 1,
    owner: id("one"),
    recipe: prepared,
    frame: f.input.frame,
    pose: { position: [0.5, 0, 0.2], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
  };
  const ref: RestReference = {
    prepared,
    levels,
    floor: { frame: binding.frame, height: 0, min: [-2, -2], max: [2, 2] },
    scope: f.input.scope,
  };
  const address = {
    owner: binding.owner,
    occurrencePath: style === "ladder" ? ["seat"] : ["seat", "seatPad"],
    controlId: "sit",
  };
  return {
    binding,
    address,
    ref,
    resolve: (obs = ref) => resolveRestPort(binding, address, joinerySeat, obs, signal),
  };
}

it.each(["ladder", "upholstered"] as const)(
  "checks the exact %s owner and contact through both real chair tiers",
  async (style) => {
    for (const compact of [true, false]) {
      const f = await fixture(style, compact);
      const result = f.resolve();
      expect(result).toMatchObject({
        address: f.address,
        recipe: f.ref.prepared.digest,
        frame: f.binding.frame,
        posture: "seated",
        part: style === "ladder" ? "seat" : "seatPad",
      });
      expect(result?.asset.position[1]).toBeCloseTo(0.46, 10);
      expect(result?.placed.position[0]).toBeCloseTo(0.514, 10);
      expect(result?.placed.position[2]).toBeCloseTo(0.2, 10);
      expect(result?.local.position[1]).toBeCloseTo(style === "ladder" ? 0.023 : 0.021, 10);
      expect(Object.isFrozen(result?.address.occurrencePath)).toBe(true);
    }
  },
);

it("does not exchange a second instance, a root for its cushion, or a generic datum for the declared port", async () => {
  const { address, binding, ref, resolve } = await fixture("upholstered");
  for (const key of [
    { owner: id("two") },
    { occurrencePath: [] },
    { occurrencePath: ["seat"] },
    { occurrencePath: ["seatPad"] },
    { controlId: "seatPad" },
    { controlId: "Sit" },
  ]) {
    expect(
      resolveRestPort(binding, { ...address, ...key }, joinerySeat, ref, signal),
    ).toBeUndefined();
  }
  expect(
    resolveRestPort(binding, address, { ...joinerySeat, version: 2 }, ref, signal),
  ).toBeUndefined();
  expect(
    resolveRestPort(binding, address, { ...joinerySeat, patch: [0.9, 0.2] }, ref, signal),
  ).toBeUndefined();
  expect(resolve({ ...ref, prepared: (await fixture("ladder")).ref.prepared })).toBeUndefined();
  expect(resolve({ ...ref, levels: ref.levels.slice(0, 1) })).toBeUndefined();
  expect(resolve({ ...ref, floor: { ...ref.floor, frame: id("upstairs") } })).toBeUndefined();
  expect(resolve({ ...ref, floor: { ...ref.floor, height: 0.1 } })).toBeUndefined();
  expect(resolve({ ...ref, levels: [...ref.levels].reverse() })).toBeUndefined();
});

it.each([0, 1])(
  "rejects a missing upward face on tier %i even when the named port and solid box remain",
  async (level) => {
    const { ref, resolve } = await fixture("ladder");
    const obs = structuredClone(ref);
    const stock = obs.levels[level]?.geometry.find((b) =>
      b.surfaces.some((s) => s.slot === "seat.finish"),
    );
    if (!stock) throw Error("Missing emitted seat stock");
    let removed = 0,
      previous: number | undefined;
    const { positions, indices } = stock;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2];
      if (a === undefined || b === undefined || c === undefined) throw Error("Invalid index");
      if ([a, b, c].every((k) => positions[k * 3 + 1] === Math.fround(0.46))) {
        if (previous === undefined) {
          previous = i;
          continue;
        }
        indices.copyWithin(i, previous, previous + 3);
        removed++;
        break;
      }
    }
    expect(removed).toBe(1);
    expect(resolve(obs)).toBeUndefined();
    expect(resolve()).toBeDefined();
  },
);

it("refuses a stale task and absent physical backing, even though the visual surface is present", async () => {
  const f = await fixture("upholstered");
  const { prepared } = f.ref;
  const recipe = {
    ...prepared,
    construction: {
      ...prepared.construction,
      colliders: prepared.construction.colliders.filter((c) => c.part !== "seatPad"),
    },
  };
  const resolve = () =>
    resolveRestPort(
      { ...f.binding, recipe },
      f.address,
      joinerySeat,
      { ...f.ref, prepared: recipe },
      signal,
    );
  expect(resolve()).toBeUndefined();
  expect(() =>
    resolveRestPort(f.binding, f.address, joinerySeat, f.ref, AbortSignal.abort()),
  ).toThrow();
});
