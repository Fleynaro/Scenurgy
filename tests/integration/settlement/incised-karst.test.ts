import { rockShell } from "./stone-packets";
import { traceIncision } from "./incision-path";
import { expect, it } from "vitest";
import {
  inspectKarst,
  materializeSiteKarst,
  parcelCells,
  type SiteItem,
  sitePedestrian,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  incisedKarstSitePack,
  erodedKarstSitePack,
  contourSitePack,
  cavernSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { outwash } from "../player/p20-karst-input";
import { surveyFork } from "../player/p20-karst-probe";
import { survey } from "./forest-work";
import { walkKarst } from "./karst-walk";
import { fingerprint } from "./wet-rim";

// Mechanical pins captured on 45a8616 before removing baked lighting.
const originalShell = {
  8: "0d7210267a994519bf76912d849ddb04324cc14a275d3a9466cf7f9d9b375768",
  16: "c38b5a945ea8d24dcec83b7f822baba399e389d46dec5bb838902a9290281aaa",
  32: "a7aa119d5b88349ab5bbdda1f7fa873d3115bbe76a6652c4bd2d00bab3edd6d4",
};
// The complete indexed stream, including corrected pigment.
const retained = {
  8: "1c9a3f8bf5f5a1a7448f2237d97dbfd49e3320c496f9e873d8dadc8c50a5b5e3",
  16: "1264cfbef5b4e65092d1b18f2e020cbc64e2ba8a98b022633ae44081818e13f1",
  32: "191b67ac23d39e7780d9f7a9b78c5a085831d0430502d55c5db8def21d42c4e0",
};
const style = { period: 0.15, richness: 0.48, hue: 92 };
it("retains the old gate and landing across all three section schedules", async () => {
  const kit = await installSiteProviders([incisedKarstSitePack]);
  const recipe = kit.stock.form("karst:Karst");
  if (!recipe) throw Error("Missing incised owner");
  const diversity = new Set<number>();
  for (const pitch of [1, 3, 3.6, 4, 5, 6.2, 10, 2.63]) {
    const item: SiteItem = {
      id: "deep",
      form: recipe.form,
      ...parcelCells(recipe, pitch),
      style,
      floors: 1,
      entrance: true,
      support: "land",
    };
    for (const seed of [50107, 2933, 44791, 88031]) {
      let previous = 0;
      let low: ReturnType<typeof inspectKarst>;
      for (const level of [8, 16, 32] as const) {
        const mesh = materializeSiteKarst(item, pitch, seed, level, "incised/v1");
        const read = inspectKarst(item, mesh, "incised/v1");
        if (!read) throw Error("No valid sections at " + [pitch, seed, level].join("/"));
        diversity.add(read.exits.length);
        const faces = mesh.batches.reduce((s, b) => s + b.indices.length / 3, 0);
        expect(faces).toBeGreaterThan(previous);
        expect(faces).toBeLessThanOrEqual(10752);
        previous = faces;
        if (!low) low = read;
        expect(read.exits.map((e) => e.path)).toEqual(low.exits.map((e) => e.path));
        for (const [i, e] of read.exits.entries()) {
          expect(e.end[1]).toBeCloseTo(Number(low.exits[i]?.end[1]), 5);
          expect(e.bend[1]).toBeCloseTo(read.junction[1], 5);
        }
        if (seed === 2933 && pitch === 3) {
          const prior = materializeSiteKarst(item, pitch, seed, level, "eroded/v1");
          expect(rockShell(prior).digest("hex")).toBe(originalShell[level]);
          expect(fingerprint(prior)).toBe(retained[level]);
          expect(fingerprint(materializeSiteKarst(item, pitch, seed, level, "incised/v1"))).toBe(
            fingerprint(mesh),
          );
          const old = inspectKarst(item, prior, "eroded/v1");
          if (!old) throw Error("Missing previous network");
          for (const datum of ["entry", "gate", "neck", "junction"] as const)
            expect(read[datum].map(Math.fround)).toEqual(old[datum].map(Math.fround));
        }
      }
    }
  }
  expect([...diversity].sort()).toEqual([2, 3, 4, 5]);
}, 30000);

it("refuses a hidden grade break or low ceiling away from the end probes", () => {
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
  const mesh = materializeSiteKarst(item, 3, 2933, 16, "incised/v1");
  const exit = inspectKarst(item, mesh, "incised/v1")?.exits[0];
  if (!exit) throw Error("No verified route");
  // Edit all copies of the same welded row midway between two whole
  // reaches. Neither its measured start, bend, cap nor terminal moves.
  const z = (exit.bend[2] + exit.end[2]) / 2,
    x = exit.bend[0];
  for (const what of ["bump", "roof"] as const) {
    const copy = structuredClone(mesh);
    let writes = 0;
    for (const batch of copy.batches) {
      const p = batch.positions;
      for (let i = 0; i < p.length; i += 3) {
        if (Math.abs(Number(p[i + 2]) - z) > 0.00001 || Math.abs(Number(p[i]) - x) > 1.7) continue;
        const y = Number(p[i + 1]);
        if (what === "bump" && y < -3.6) p[i + 1] = y + 0.065;
        else if (what === "roof" && y > -3.4 && y < -0.4) p[i + 1] = -3.22;
        else continue;
        writes++;
      }
    }
    expect(writes).toBeGreaterThan(0);
    expect(inspectKarst(item, copy, "incised/v1")).toBeUndefined();
  }
});

it.each([
  [239709, 4, 2],
  [830159, 3.6, 4],
] as const)(
  "measures actual cold floor relief, changing clearance and a return from every terminal, seed %d",
  async (seed, pitch, size) => {
    const input = outwash(pitch);
    const before = await survey(seed, input, contourSitePack, [
      cavernSitePack,
      erodedKarstSitePack,
    ]);
    const after = await survey(seed, input, contourSitePack, [
      cavernSitePack,
      incisedKarstSitePack,
    ]);
    expect(after.plan).toEqual(before.plan);
    await expect(restoreSite(before.cold, undefined, after.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(after.cold, undefined, before.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    const role = after.plan.placed[0];
    if (!role) throw Error("No lease");
    let prior: number[] | undefined;
    for (const detail of ["far", "near"] as const) {
      const old = before[detail],
        now = after[detail];
      const result = surveyFork(now.mesh, role);
      expect(result.floors).toHaveLength(size);
      const { all, head, rise, exterior } = traceIncision(
        now.mesh,
        role,
        result.floors.map((f) => f.x),
      );
      expect(exterior).toBe(traceIncision(old.mesh, role, []).exterior);
      const levels = all.flat();
      expect(head).toBeGreaterThan(sitePedestrian.height + 2 * sitePedestrian.skinMetres);
      expect(rise).toBeLessThan((sitePedestrian.stepMetres / 2) * sitePedestrian.maxGrade);
      expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.35);
      // Every path rises and falls; a single replacement slope for all of
      // them would still span a broad range in the pooled measurements.
      for (const line of all) {
        const change = line.slice(1).map((v, i) => v - Number(line[i]));
        expect(Math.min(...change)).toBeLessThan(-0.001);
        expect(Math.max(...change)).toBeGreaterThan(0.001);
      }
      const falls = result.floors.map((f) => f.fall);
      expect(Math.max(...falls) - Math.min(...falls)).toBeGreaterThan(0.03);
      if (prior) {
        const far = prior;
        expect(levels).toHaveLength(far.length);
        expect(Math.max(...levels.map((v, i) => Math.abs(v - Number(far[i]))))).toBeLessThan(
          0.00001,
        );
      }
      prior = levels;
      expect(now.draws).toBe(old.draws);
      expect(now.packets.length).toBe(old.packets.length);
      expect(now.bytes).toBeLessThan(old.bytes + (detail === "far" ? 10000 : 0));
    }
    expect(after.near.bytes + after.far.bytes).toBeLessThan(before.near.bytes + before.far.bytes);
    expect(after.charge).toBeLessThan(before.charge);
    expect(await walkKarst(after.plan, after.near.mesh, "incised/v1")).toBeGreaterThan(500);
  },
  30000,
);
