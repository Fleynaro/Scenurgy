import { canonicalJson } from "@scenurgy/contracts";
import type { SiteSketch, SitePlan } from "@scenurgy/settlement-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { expect, it } from "vitest";
import { materializeSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { walkKarst } from "../settlement/karst-walk";
import { attempt, publish } from "./montane-author";
import { outwash } from "./p20-karst-input";
import { surveyFork } from "./p20-karst-probe";

const signal = new AbortController().signal;

/** @param plan - Actual recovered site. @param input - Unresolved author sketch.
 * @returns Occupied dry lease after checking every cell in the original authored
 * outline and verifying the river, forest, rock patch and two field pins survived. */
function lease(plan: SitePlan, input: SiteSketch) {
  const role = plan.placed.find((p) => p.id === "caverns");
  const loop = input.zones?.find((z) => z.id === "spur")?.vertices,
    stream = plan.rivers[0];
  if (!role || !loop || !stream?.length) throw Error("Incomplete watershed");
  expect(role.form).toBe("karst:Karst");
  expect(role.pin).toBeUndefined();
  expect(role.facing).toBeUndefined();
  expect(plan.patches?.find((p) => p.id === "grove")?.cells).toHaveLength(42);
  expect(plan.patches?.find((p) => p.id === "scarp")?.cells).toHaveLength(24);
  expect(plan.tiles[25 + 5 * plan.size]?.y).toBeCloseTo(0.93 * input.relief, 6);
  expect(plan.tiles[5 + 9 * plan.size]?.vegetation).toBeCloseTo(0.9, 6);
  const w = role.turn % 2 ? role.depth : role.width,
    d = role.turn % 2 ? role.width : role.depth;
  for (let i = 0; i < w * d; i++) {
    const x = role.at[0] + (i % w) - (w - 1) / 2,
      z = role.at[1] + Math.floor(i / w) - (d - 1) / 2;
    const tile = plan.tiles[x + z * plan.size];
    if (
      !tile ||
      tile.water ||
      tile.road ||
      tile.bridge ||
      tile.excluded ||
      tile.vegetation ||
      tile.rock
    )
      throw Error("Occupied cave grade");
    if (stream.some(([u, v]) => Math.hypot(x - u, z - v) < 2)) throw Error("River setback");
    for (const [j, [a, b]] of loop.entries()) {
      const end = loop[(j + 1) % loop.length];
      if (!end || (end[0] - a) * (z + 0.5 - b) < (end[1] - b) * (x + 0.5 - a))
        throw Error("Escaped hillside");
    }
  }
  return role;
}

it.each([
  [239709, 4, 2],
  [830159, 3.6, 4],
] as const)(
  "walks every dry branch in a cold Standard catchment, seed %d",
  async (seed, pitch, terminals) => {
    const input = outwash(pitch);
    const { kit, plan, request } = await publish(seed, input);
    const item = lease(plan, input);
    const t = new Telemetry("test.catchment", false),
      span = t.start("karst.transfer");
    const worker = transport(t);
    let ok = false;
    try {
      const build = (detail: "near" | "far") =>
        materializeSite(
          worker.pool,
          request,
          plan,
          t,
          t.inject(span),
          signal,
          detail,
          kit.metadata.lock,
        );
      const far = await build("far"),
        near = await build("near");
      expect(worker.detached()).toBe(true);
      expect(worker.packets.some((n) => n > 0)).toBe(true);
      expect(Math.max(...worker.packets)).toBeLessThanOrEqual(5 * 1024 * 1024);
      expect(await readSiteSurfaces(far, plan, signal)).toBeUndefined();
      const fine = surveyFork(near, item),
        coarse = surveyFork(far, item);
      expect(fine.faces).toBeGreaterThan(coarse.faces);
      expect(fine.floors).toHaveLength(terminals);
      expect(fine.floors.map((f) => f.prefix)).toEqual(coarse.floors.map((f) => f.prefix));
      for (const [i, room] of fine.floors.entries())
        expect(coarse.floors[i]?.fall).toBeCloseTo(room.fall, 4);
      const ticks = await walkKarst(plan, near);
      expect(ticks).toBeGreaterThan(500);
      ok = true;
    } finally {
      worker.pool.dispose();
      t.finish(span, ok ? "ok" : "error");
    }
  },
  30000,
);

it("rejects a too-narrow lease or flooding at the only permitted centre without moving it or downgrading the goal", async () => {
  const brief = outwash(),
    role = brief.items[0];
  if (!role) throw Error("No service");
  const fixed: SiteSketch = { ...brief, items: [{ ...role, pin: [21, 11], facing: "north" }] };
  expect((await attempt(239709, fixed)).result.kind).toBe("Committed");
  const invalid: SiteSketch[] = [
    { ...brief, items: [{ ...role, region: [18, 7, 23, 13] }] },
    { ...fixed, samples: [...brief.samples, { at: [21, 11], layer: "water", value: 1 }] },
  ];
  for (const input of invalid) {
    const { result, journal, before } = await attempt(239709, input);
    expect(result.kind, canonicalJson(result)).toBe("Unresolved");
    expect(journal.head()).toEqual(before);
  }
}, 20000);
