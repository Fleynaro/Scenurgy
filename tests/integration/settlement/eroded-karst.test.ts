import { rockShell } from "./stone-packets";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  materializeSiteKarst,
  inspectKarst,
  parcelCells,
  type SiteItem,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  erodedKarstSitePack,
  installSiteProviders,
  contourSitePack,
  cavernSitePack,
  karstSitePack,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { outwash } from "../player/p20-karst-input";
import { surveyFork } from "../player/p20-karst-probe";
import { walkKarst } from "./karst-walk";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";

// Mechanical pins captured on 45a8616 before removing baked lighting.
const originalShell = {
  8: "0fd18425af29c2c53a129904120a5b75ad4ca3f467174dbe8d8d5c18094e9f72",
  16: "25a5c98ff3b0fdd6def08297b4eb68d1774e583657a0e73c11fa77dc3ac20ca9",
  32: "768f3b518f49cf69ebb83181c81d7d385c378540ea953d805332d4529e54bccf",
};
// The complete indexed stream, including corrected pigment.
const prior = {
  8: "be54be1edc687907ff9f37975ffd76a07c64ff4d4985dd1c8f4ebe8b4b9bacf6",
  16: "e69f469405d9201259134bdcddd63aa35e695fdb708c089d7e8dbf9d2f2f48f3",
  32: "635a097fef710c6403d1727fcdbabb4bdd35e1ec20696cf592f48341e46f778d",
};
const style = { period: 0.15, richness: 0.48, hue: 92 };

/** @param mesh - Actual received packets. @param except - Replaced owner.
 * @returns Every other ordered triangle including wet banks, cover, plants
 * and rock. Moving the cave indices in a shared batch must not move them. */
function collateral(mesh: SiteGeometry, except: string) {
  const hash = createHash("sha256");
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner === except) continue;
      hash
        .update(b.material)
        .update(p.owner ?? "")
        .update(p.part);
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const v = Number(b.indices[i]);
        hash
          .update(b.positions.subarray(v * 3, v * 3 + 3))
          .update(b.normals.subarray(v * 3, v * 3 + 3))
          .update(b.colors.subarray(v * 4, v * 4 + 4));
      }
    }
  return hash.digest("hex");
}

it("preserves the 1.0 streams and inspects 84 real eroded networks across tiers and pitches", async () => {
  const kit = await installSiteProviders([erodedKarstSitePack]);
  const recipe = kit.stock.form("karst:Karst");
  if (!recipe) throw Error("No cave");
  const counts = new Set<number>();
  let peak = 0;
  for (const pitch of [1, 3, 3.6, 4, 5, 6.2, 10]) {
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
      let past = 0;
      let routes: string[] | undefined;
      for (const tier of [8, 16, 32] as const) {
        const mesh = materializeSiteKarst(item, pitch, seed, tier, "eroded/v1");
        const reading = inspectKarst(item, mesh, "eroded/v1");
        if (!reading) throw Error("Missing measured network " + [pitch, seed, tier].join("/"));
        const names = reading.exits.map((e) => e.path);
        if (routes) expect(names).toEqual(routes);
        routes = names;
        counts.add(names.length);
        const n = mesh.batches.reduce((s, b) => s + b.indices.length / 3, 0);
        expect(n).toBeGreaterThan(past);
        past = n;
        peak = Math.max(peak, n);
        for (const b of mesh.batches) {
          expect(b.positions.length).toBeLessThan(b.indices.length * 3);
          let error = 0;
          for (let i = 0; i < b.normals.length; i += 3)
            error = Math.max(
              error,
              Math.abs(
                Math.hypot(
                  Number(b.normals[i]),
                  Number(b.normals[i + 1]),
                  Number(b.normals[i + 2]),
                ) - 1,
              ),
            );
          expect(error).toBeLessThan(1e-6);
        }
        if (pitch === 3 && seed === 2933) {
          const legacy = materializeSiteKarst(item, pitch, seed, tier);
          expect(rockShell(legacy).digest("hex")).toBe(originalShell[tier]);
          expect(fingerprint(legacy)).toBe(prior[tier]);
          expect(fingerprint(mesh)).not.toBe(prior[tier]);
          const old = inspectKarst(item, legacy);
          if (!old) throw Error("Lost retained passage");
          for (const witness of ["entry", "gate", "neck", "junction"] as const)
            expect(reading[witness]).toEqual(old[witness]);
          for (const [i, exit] of reading.exits.entries()) {
            expect(exit.path).toEqual(old.exits[i]?.path);
            expect(exit.end[1]).toBeCloseTo(Number(old.exits[i]?.end[1]), 5);
          }
        }
      }
    }
  }
  expect(Array.from(counts).sort()).toEqual([2, 3, 4, 5]);
  expect(peak).toBeLessThanOrEqual(10752);
}, 30000);

it("rejects inverted side attribution even when the real geometry and terminal probes still agree", () => {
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
  const mesh = materializeSiteKarst(item, 3, 50107, 16, "eroded/v1");
  const swapped = {
    ...mesh,
    batches: mesh.batches.map((b) => ({
      ...b,
      parts: b.parts.map((p) => ({
        ...p,
        part: p.part.replace(/:(east|west)$/, (side) => (side === ":east" ? ":west" : ":east")),
      })),
    })),
  };
  expect(inspectKarst(item, swapped)).toBeDefined();
  expect(inspectKarst(item, swapped, "eroded/v1")).toBeUndefined();
  expect(inspectKarst({ ...item, support: "water" }, mesh, "eroded/v1")).toBeUndefined();
});

it.each([
  [239709, 4, 2],
  [830159, 3.6, 4],
] as const)(
  "walks a recovered eroded catchment without moving a river or altering the signed grade, seed %d",
  async (seed, pitch, terminals) => {
    const input = outwash(pitch);
    const before = await survey(seed, input, contourSitePack, [cavernSitePack, karstSitePack]);
    const after = await survey(seed, input, contourSitePack, [cavernSitePack, erodedKarstSitePack]);
    expect(after.plan).toEqual(before.plan);
    await expect(restoreSite(before.cold, undefined, after.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(after.cold, undefined, before.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    const role = after.plan.placed[0];
    if (!role) throw Error("No user lease");
    for (const level of ["far", "near"] as const) {
      const previous = before[level],
        current = after[level];
      const old = surveyFork(previous.mesh, role),
        now = surveyFork(current.mesh, role);
      expect(now.floors).toHaveLength(terminals);
      expect(collateral(current.mesh, role.id)).toBe(collateral(previous.mesh, role.id));
      for (const [i, room] of now.floors.entries()) {
        expect(room.prefix).toBe(old.floors[i]?.prefix);
        expect(room.fall).toBeCloseTo(Number(old.floors[i]?.fall), 5);
      }
      expect(
        now.floors.some((room, i) => Math.abs(room.high - Number(old.floors[i]?.high)) > 0.03),
      ).toBe(true);
      expect(now.faces).toBeLessThan(1.26 * old.faces);
      expect(current.draws).toBe(previous.draws);
      expect(current.packets.length).toBeLessThanOrEqual(previous.packets.length);
      expect(current.bytes).toBeLessThan(previous.bytes);
      expect(current.wire).toBeLessThanOrEqual(previous.wire);
    }
    expect(after.contact).not.toBe(before.contact);
    expect(after.charge).toBeLessThanOrEqual(before.charge);
    const ticks = await walkKarst(after.plan, after.near.mesh, "eroded/v1");
    expect(ticks).toBeGreaterThan(500);
  },
  30000,
);
