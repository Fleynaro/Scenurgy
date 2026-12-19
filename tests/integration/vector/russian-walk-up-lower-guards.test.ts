import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { openVectorGeneration, type Instance, type ProjectedMesh } from "@scenurgy/generation-pack";
import { skyFor } from "@scenurgy/generation-pack/sky";
import {
  buildWalkUpLowGuards,
  buildWalkUpGuardOverlay,
  buildWalkUpWorld,
  decodeBlock,
  surveyKhrushchyovka,
} from "@scenurgy/russia-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import {
  buffers,
  packetBytes,
  readPacket,
  streetFrontFits,
  type Packet,
} from "../../../apps/client/generation/packet";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
// eslint-disable-next-line no-restricted-imports -- Prove both endpoints through real source geometry, not an overlapping collision proxy.
import { addLowOpenGuards } from "../../../asset-packs/russia/khrushchyovka/low-guards";
// eslint-disable-next-line no-restricted-imports -- Reproduce the actual supplier cohort instead of inventing a second hash.
import { dice } from "../../../asset-packs/generation/core/geometry";
// eslint-disable-next-line no-restricted-imports -- Measure the existing signed page compactor, not the sum of buffer view lengths.
import { shareCourses } from "../../../asset-packs/generation/urban/courses-share";

const isNew = (id: string) => id.includes(".worldGuard");
const pins = {
  sections: 1,
  bays: 1,
  floors: 2,
  interval: 1,
  startFloor: 2,
  frontRate: 1,
  enclosure: 0,
  solidGuard: 0,
};
it("joins all bars and both returns to the real slab, posts and old rail without changing any stock", () => {
  for (const [seed, railCount, projection] of [
    [11, 6, 0.7],
    [841, 11, 0.96],
    [42, 17, 1.48],
  ] as const) {
    const p = decodeBlock({ ...pins, railCount, projection }),
      { d } = surveyKhrushchyovka(p, seed, 2);
    const stock = [...d.shapes];
    addLowOpenGuards(d, p);
    const additions = d.shapes.filter((s) => isNew(s.id));
    const parents = new Set(additions.map((s) => s.options.parent));
    expect(parents.size).toBe(2);
    expect(d.shapes.filter((s) => !isNew(s.id))).toEqual(stock);
    expect(additions.length * 12).toBeLessThanOrEqual(672);
    for (const id of parents) {
      if (!id) throw Error("Guard without its native balcony owner");
      // Read both bearing members and welded post positions, not just
      // deduced minimum/maximum coordinates of the entire building.
      const slab = stock.find((s) => s.id === id + ".slab"),
        rail = stock.find((s) => s.id === id + ".rail"),
        left = stock.find((s) => s.id === id + ".leftPost"),
        right = stock.find((s) => s.id === id + ".rightPost");
      if (!slab || !rail || !left || !right) throw Error("Guard on non-open stock");
      const members = additions.filter((s) => s.options.parent === id);
      const fronts = members.filter((s) => s.id.includes(".front"));
      const returns = members.filter((s) => s.id.endsWith(".return"));
      expect(fronts).toHaveLength(railCount - 1);
      expect(returns).toHaveLength(2);
      const posts = members.filter((s) => s.id.endsWith(".rearPost"));
      expect(posts).toHaveLength(2);
      expect(posts.every((s) => s.center[2] - s.size[2] / 2 > p.depth / 2 + 0.06)).toBe(true);
      expect(members.every((s) => !s.options.solid && s.finish === "rail")).toBe(true);
      for (const member of members) {
        expect(member.center[0] - member.size[0] / 2).toBeGreaterThan(
          slab.center[0] - slab.size[0] / 2,
        );
        expect(member.center[0] + member.size[0] / 2).toBeLessThan(
          slab.center[0] + slab.size[0] / 2,
        );
        expect(member.center[2] + member.size[2] / 2).toBeLessThanOrEqual(
          slab.center[2] + slab.size[2] / 2 + 1e-8,
        );
        if (member.type !== "Baluster") continue;
        expect(member.center[1] - member.size[1] / 2).toBeCloseTo(
          slab.center[1] + slab.size[1] / 2 - 0.008,
          6,
        );
        expect(member.center[1] + member.size[1] / 2).toBeCloseTo(rail.center[1], 6);
      }
      for (const [idx, model] of returns.entries()) {
        const post = idx === 0 ? left : right;
        expect(model.center[0]).toEqual(post.center[0]);
        expect(model.center[2] + model.size[2] / 2).toBeCloseTo(post.center[2] + 0.001, 6);
        expect(model.center[2] - model.size[2] / 2).toBeCloseTo(p.depth / 2 + 0.075, 6);
      }
    }
  }
});

it("leaves all actual Gallery LODs, enclosed and upper or over-cap rows on unchanged stock", async () => {
  const p = decodeBlock(pins);
  for (const tier of [0, 1]) {
    const { d } = surveyKhrushchyovka(p, 12, tier);
    const before = [...d.shapes];
    addLowOpenGuards(d, p);
    expect(d.shapes).toEqual(before);
  }
  for (const o of [
    { enclosure: 1 },
    { solidGuard: 1 },
    { sections: 2 },
    { floors: 5, startFloor: 4 },
  ]) {
    const trial = decodeBlock({ ...pins, ...o });
    const [before, after] = await Promise.all([
      buildWalkUpWorld(trial, 12, true, true),
      buildWalkUpLowGuards(trial, 12),
    ]);
    expect(after.meshes).toEqual(before.meshes);
  }
});

/** Indexed surviving corners by semantic range; absolute buffer aliases are
 * checked separately through the actual wire budget. */
function meshSignature(meshes: readonly ProjectedMesh[], includeNew = false) {
  const h = createHash("sha256");
  for (const m of meshes)
    for (const s of m.surfaces ?? []) {
      if (!includeNew && isNew(s.part)) continue;
      const { firstIndex, indexCount, ...shape } = s;
      h.update(JSON.stringify(shape));
      for (let k = firstIndex; k < firstIndex + indexCount; k++) {
        const n = Number(m.indices[k]);
        h.update(
          JSON.stringify([
            m.positions.slice(n * 3, n * 3 + 3),
            m.normals?.slice(n * 3, n * 3 + 3),
            m.colors?.slice(n * 4, n * 4 + 4),
            m.surfaceMap?.uv.slice(n * 2, n * 2 + 2),
          ]),
        );
      }
    }
  return h.digest("hex");
}
const countTris = (i: Instance) => i.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
function range(i: Instance) {
  const a = [Infinity, Infinity, Infinity],
    b = [-Infinity, -Infinity, -Infinity];
  for (const m of i.meshes)
    for (let k = 0; k < m.positions.length; k++) {
      const t = k % 3,
        v = m.positions[k] ?? 0;
      a[t] = Math.min(a[t] ?? Infinity, v);
      b[t] = Math.max(b[t] ?? -Infinity, v);
    }
  return [a, b];
}
function cost(p: Packet) {
  const clone = structuredClone(readPacket(p, p.stamp));
  prepareChannels(clone);
  return {
    wire: packetBytes(clone),
    backing: buffers(clone).reduce((n, b) => n + b.byteLength, 0),
  };
}

it("restores measurable lower guard silhouettes on genuinely emitted signed neighborhoods without installing the experiment", async () => {
  const queue = [
    { label: "Russian city · River town", page: { x: 1, z: 0 }, roads: "River-town" },
    { label: "Russian city · Seeded long avenue", page: { x: 1, z: 0 }, roads: "~auto:0:0:region" },
  ] as const;
  const accepted: number[] = [];
  const overBudget: number[] = [];
  for (const { label, page, roads } of queue) {
    const map = russiaWorldExamples.find((x) => x.name === label)?.map;
    if (!map) throw Error("Missing actual City " + label);
    const lod = 0,
      stamp: Packet["stamp"] = { page, lod, epoch: 1, revision: 1 },
      sky = await skyFor(map.seed, 14.5, lod);
    const gen = openVectorGeneration(map, { khrushchyovkaStreetGuards: false }),
      canonical = await gen.page({
        page,
        lod,
        admitStreetFront: (a, b) =>
          streetFrontFits(
            { stamp, result: a, elapsedMs: 0, sky },
            { stamp, result: b, elapsedMs: 0, sky },
          ),
      });
    expect(canonical.issues).toEqual([]);
    const originals = canonical.instances.filter(
      (i) =>
        i.providerId === "russia.khrushchyovka" &&
        i.id.startsWith(JSON.stringify(["streets", roads, "parcel"]).slice(0, -1)) &&
        i.params,
    );
    let positives = 0;
    for (const i of originals) {
      if (!i.params) continue;
      const cohort = Math.floor(dice(map.seed, i.id + ":supplier") * 9);
      const exact = Math.floor(
        dice(map.seed, String(i.source) + ":apartment:" + String(cohort)) * 0x7fffffff,
      );
      const seed = 1 + Math.floor(dice(exact, "building-variation") * 99999);
      const edited = await buildWalkUpLowGuards(i.params, seed);
      if (!edited.meshes.some((m) => m.surfaces?.some((s) => isNew(s.part)))) continue;
      const stock = await buildWalkUpWorld(i.params, seed, true, true);
      // Do not guess parity with a different context, fixed seed or historic
      // programme. A useful real witness owns the exact opened stock face.
      if (meshSignature(stock.meshes) !== meshSignature(i.meshes)) continue;
      expect(meshSignature(edited.meshes)).toBe(meshSignature(stock.meshes));
      const replacement = { ...i, meshes: edited.meshes };
      expect(range(replacement)).toEqual(range(i));
      expect([...obstacles(replacement, new WeakMap())].filter(Boolean)).toEqual(
        [...obstacles(i, new WeakMap())].filter(Boolean),
      );
      const added = countTris(replacement) - countTris(i);
      expect(added).toBeGreaterThan(0);
      expect(added).toBeLessThanOrEqual(672);
      const A = { stamp, result: canonical, elapsedMs: 0, sky };
      const revised = shareCourses(
        canonical.instances.map((home) => (home === i ? replacement : home)),
      );
      const B = { ...A, result: { ...canonical, instances: revised } };
      const a = cost(A),
        b = cost(B);
      const fits = streetFrontFits(A, B);
      if (fits) accepted.push(map.seed);
      else {
        expect(b.wire - a.wire).toBeGreaterThan(48 * 1024);
        overBudget.push(map.seed);
        // Same address and metal, now carried by the exact installed stock
        // arrays plus one draw. Do not lose the old course/soil backing just
        // to fit two fully supported guards on this particular occurrence.
        const overlay = await buildWalkUpGuardOverlay(i.params, seed);
        expect(overlay).toHaveLength(1);
        const append = { ...i, meshes: [...i.meshes, ...overlay] };
        const packet = {
          ...A,
          result: {
            ...canonical,
            instances: canonical.instances.map((home) => (home === i ? append : home)),
          },
        };
        expect(streetFrontFits(A, packet)).toBe(true);
        const saved = cost(packet);
        expect(saved.wire - a.wire).toBeGreaterThan(0);
        expect(saved.wire - a.wire).toBeLessThanOrEqual(48 * 1024);
        expect(saved.wire).toBeLessThan(b.wire);
        console.log(
          "LOW_GUARD_RECOVERED",
          JSON.stringify({
            seed: map.seed,
            page,
            id: i.id,
            added,
            fullReplacement: b.wire - a.wire,
            append: saved.wire - a.wire,
            backing: saved.backing - a.backing,
          }),
        );
      }
      positives++;
      console.log(
        "LOW_GUARD_CITY",
        JSON.stringify({
          seed: map.seed,
          page,
          id: i.id,
          added,
          a,
          b,
          delta: b.wire - a.wire,
          fits,
        }),
      );
    }
    expect(positives, label).toBeGreaterThan(0);
  }
  expect(new Set(accepted).size).toBeGreaterThanOrEqual(2);
  expect(overBudget).toContain(138);
}, 70_000);
