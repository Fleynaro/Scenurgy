import { beforeAll, describe, expect, it } from "vitest";
import {
  applyPose,
  composePoses,
  rigBuffers,
  GallerySurfaceMapBudget,
  type GalleryModel,
  type MotionClip,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { slerp } from "@scenurgy/animations-pack/kinematics";
import type { MotionQuat as Q } from "@scenurgy/asset-sdk";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { buildNative } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/native/build";
import { semanticGraph } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/native/semantics";
import { standard } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/recipe";
import { controls } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/gallery";
// Keep FK and the intersection oracle independent of the construction implementation.
const plus = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(...a);
const v3 = (a: ArrayLike<number>, i: number): V => [a[i]!, a[i + 1]!, a[i + 2]!];
const zero: V = [0, 0, 0];
type Triangle = readonly [V, V, V];
type Box = { low: V; high: V };
const box = (ps: readonly V[]): Box => {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity],
    hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of ps)
    for (const d of [0, 1, 2] as const) {
      lo[d] = Math.min(lo[d], p[d]);
      hi[d] = Math.max(hi[d], p[d]);
    }
  return { low: lo, high: hi };
};
const overlap = (a: Box, b: Box) =>
  a.low.every((v, i) => v < b.high[i]! + 1e-8 && b.low[i]! < a.high[i]! + 1e-8);
/** Proper edge/face crossing; mere tangent and shared-edge contacts are not
 * penetration. This does not claim to detect complete solid containment. */
function pierces(a: V, b: V, t: Triangle) {
  const dir = minus(b, a),
    e = minus(t[1], t[0]),
    f = minus(t[2], t[0]),
    p = cross(dir, f),
    det = dot(e, p);
  if (Math.abs(det) < 1e-13) return false;
  const s = minus(a, t[0]),
    u = dot(s, p) / det;
  if (u <= 1e-6 || u >= 1 - 1e-6) return false;
  const q = cross(s, e),
    v = dot(dir, q) / det,
    along = dot(f, q) / det;
  return v > 1e-6 && u + v < 1 - 1e-6 && along > 1e-6 && along < 1 - 1e-6;
}
const crossFaces = (a: Triangle, b: Triangle) =>
  [0, 1, 2].some((i) => pierces(a[i]!, a[(i + 1) % 3]!, b) || pierces(b[i]!, b[(i + 1) % 3]!, a));
/** Evaluate each shared native clip at actual stored sample instants. Parent
 * FK is independent of the builder. Bind positions use translation-only bones. */
function palette(model: GalleryModel, clip: MotionClip, phase: number) {
  const rig = model.rig!,
    out: LocalPose[] = [],
    by = new Map(clip.tracks.map((t) => [t.joint, t]));
  for (const [i, j] of rig.joints.entries()) {
    const k = by.get(i),
      p = k ? (k.rotations.length / 4 - 1) * phase : 0,
      n = Math.floor(p),
      n2 = k ? Math.min(n + 1, k.rotations.length / 4 - 1) : n,
      t = p - n;
    const at = (s: number): Q => [
      k!.rotations[s * 4]!,
      k!.rotations[s * 4 + 1]!,
      k!.rotations[s * 4 + 2]!,
      k!.rotations[s * 4 + 3]!,
    ];
    const o = j.parent === -1 ? j.at : minus(j.at, rig.joints[j.parent]!.at);
    const pose: LocalPose = {
      position: plus(
        o,
        k?.translations
          ? plus(times(v3(k.translations, 3 * n), 1 - t), times(v3(k.translations, 3 * n2), t))
          : zero,
      ),
      rotation: k ? slerp(at(n), at(n2), t) : [0, 0, 0, 1],
    };
    out.push(j.parent < 0 ? pose : composePoses(out[j.parent]!, pose));
  }
  return out;
}
/** Cache each posed vertex once within its material draw. Traverse only real
 * indexed triangles in each semantic region, not idealized capsules. */
function posed(model: GalleryModel, clip: MotionClip, phase: number, tracked: Set<string>) {
  const rig = model.rig!,
    bones = palette(model, clip, phase);
  const parts = new Map<string, { b: Box; tris: Triangle[]; boxes: Box[] }>();
  for (const m of model.meshes) {
    const skin = m.skin!,
      points = new Map<number, V>();
    const get = (i: number) => {
      let p = points.get(i);
      if (p) return p;
      const bind = v3(m.positions, 3 * i);
      p = zero;
      for (let k = 4 * i; k < 4 * i + 4; k++) {
        const w = skin.weights[k]!;
        if (!w) continue;
        const j = skin.indices[k]!;
        p = plus(p, times(applyPose(minus(bind, rig.joints[j]!.at), bones[j]!), w));
      }
      points.set(i, p);
      return p;
    };
    for (const r of m.surfaces ?? []) {
      if (!tracked.has(r.part)) continue;
      const tris: Triangle[] = [],
        corners: V[] = [];
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        const t: Triangle = [get(m.indices[i]!), get(m.indices[i + 1]!), get(m.indices[i + 2]!)];
        tris.push(t);
        corners.push(...t);
      }
      parts.set(r.part, { b: box(corners), tris, boxes: tris.map(box) });
    }
  }
  return parts;
}
const pairs: [string, string][] = [
  ["helmet-bucket", "left-pectoral"],
  ["helmet-bucket", "right-pectoral"],
  ["left-thigh-shell", "right-thigh-shell"],
  ["left-greave", "right-greave"],
];
for (const side of ["left", "right"]) {
  const opposite = side === "left" ? "right" : "left";
  for (const plate of ["left-pectoral", "right-pectoral", "utility-belt", "pelvic-cup"]) {
    pairs.push([side + "-dorsal-hand-plate", plate], [side + "-forearm-gauntlet", plate]);
  }
  for (const [a, b] of [
    ["bicep-plate", "forearm-gauntlet"],
    ["thigh-shell", "greave"],
    ["dorsal-hand-plate", "thigh-shell"],
  ] as const)
    pairs.push([side + "-" + a, side + "-" + b]);
  pairs.push(
    [side + "-angular-kneecap", opposite + "-thigh-shell"],
    [side + "-angular-kneecap", "pelvic-cup"],
    [side + "-greave", opposite + "-thigh-shell"],
    [side + "-forearm-gauntlet", opposite + "-thigh-shell"],
    [side + "-forearm-gauntlet", side + "-thigh-shell"],
    [side + "-dorsal-hand-plate", opposite + "-thigh-shell"],
  );
  for (const name of ["dorsal-hand-plate", "forearm-gauntlet", "bicep-plate"])
    pairs.push([side + "-" + name, "helmet-bucket"], [side + "-" + name, "t-visor"]);
}
const tracked = new Set(pairs.flat());
let model: GalleryModel;
beforeAll(() => {
  model = buildNative({ ...standard });
});
describe("native clone coverage", () => {
  it("admits normalized weights with the SDK and partitions every index under a typed material owner", () => {
    expect(rigBuffers(model.rig, model.meshes, 16 * 1024 * 1024).size).toBeGreaterThan(0);
    for (const m of model.meshes) {
      let cursor = 0;
      for (const r of m.surfaces!) {
        expect(r.firstIndex).toBe(cursor);
        expect(r.indexCount).toBeGreaterThan(0);
        expect(r.partType).toBeTruthy();
        expect(r.substance).toBe(m.substance);
        expect(r.sourcePart).toBeTruthy();
        cursor += r.indexCount;
      }
      expect(cursor).toBe(m.indices.length);
    }
    expect(
      model.cameraLocations?.every((c) =>
        c.owners.every((o) => model.meshes.some((m) => m.surfaces?.some((r) => r.part === o))),
      ),
    ).toBe(true);
  });
  it("changes triangle cost monotonically, retains joints and regenerates identical near indices", () => {
    const near = buildNative({ ...standard }),
      mid = buildNative({ ...standard, lod: "mid" }),
      far = buildNative({ ...standard, lod: "far" });
    expect(near.rig!.joints).toEqual(far.rig!.joints);
    expect(Number(near.facts?.Triangles)).toBeGreaterThan(Number(mid.facts?.Triangles));
    expect(Number(mid.facts?.Triangles)).toBeGreaterThan(Number(far.facts?.Triangles));
    expect(near.meshes.map((m) => m.indices)).toEqual(model.meshes.map((m) => m.indices));
    expect(Number(near.facts?.Triangles)).toBe(9034);
    expect(Number(near.facts?.["Native triangle ranges"])).toBe(
      model.meshes.reduce((sum, m) => sum + m.surfaces!.length, 0),
    );
    expect(Number(near.facts?.["Native triangle ranges"])).toBeGreaterThan(91);
    expect(Number(near.facts?.["Native subassemblies"])).toBe(68);
    expect(near.rig!.joints.length).toBe(61);
    console.log(
      "cost / detail:",
      [near, mid, far].map((x) => x.facts),
    );
  }, 30000);
  it("rejects fractional seeds and unknown quality; zero wear or black dye is valid", () => {
    expect(() => controls({ seed: 8.5 })).toThrow();
    expect(() => controls({ lod: "unknown" })).toThrow();
    expect(() => controls({ height: 0 })).toThrow();
    expect(controls({ wear: 0, unitColor: 0 })).toMatchObject({ wear: 0, unitColor: 0 });
  });
  it("catches an actual crossed triangle but ignores separated geometry", () => {
    const a: Triangle = [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
      ],
      b: Triangle = [
        [0.2, 0.3, -1],
        [0.2, 0.3, 1],
        [0.7, 0.3, 1],
      ];
    expect(crossFaces(a, b)).toBe(true);
    expect(
      crossFaces(a, [
        [0, 0, 2],
        [1, 0, 2],
        [0, 1, 2],
      ]),
    ).toBe(false);
  });
  for (const name of ["idle", "walk", "run", "squat", "turn"])
    it(
      name + " keeps forbidden armor pairs clear throughout native clip samples",
      () => {
        const clip = model.rig!.clips.find((c) => c.id === name)!;
        expect(clip.tracks.length).toBeGreaterThan(5);
        const failures: string[] = [],
          bad = new Set<string>();
        for (let i = 0; i < 64; i++) {
          const parts = posed(model, clip, i / 64, tracked);
          for (const [a, b] of pairs) {
            if (bad.has(a + "/" + b)) continue;
            const p = parts.get(a),
              q = parts.get(b);
            if (!p || !q) throw Error("Missing QA owner " + (!p ? a : b));
            if (!overlap(p.b, q.b)) continue;
            const crossing = p.tris.some((t, k) =>
              q.tris.some((u, j) => overlap(p.boxes[k]!, q.boxes[j]!) && crossFaces(t, u)),
            );
            if (crossing) {
              bad.add(a + "/" + b);
              failures.push(i + "/64 " + a + " × " + b);
            }
          }
        }
        console.log(name, pairs.length + " forbidden pairs, 64 samples");
        expect(failures).toEqual([]);
      },
      60000,
    );
  it("logs exact boot-ground envelopes and rejects deep penetrations", () => {
    for (const id of ["idle", "walk", "run", "squat", "turn"]) {
      const clip = model.rig!.clips.find((c) => c.id === id)!,
        heights: number[] = [];
      for (let f = 0; f < 64; f++) {
        const p = posed(
          model,
          clip,
          f / 64,
          new Set(["left-armoured-boot", "right-armoured-boot"]),
        );
        heights.push(
          Math.min(p.get("left-armoured-boot")!.b.low[1], p.get("right-armoured-boot")!.b.low[1]),
        );
      }
      const mm = [Math.min(...heights), Math.max(...heights)].map((v) => Math.round(1000 * v));
      console.log("sole / floor mm", id, mm);
      expect(mm[0]!, id).toBeGreaterThanOrEqual(-2);
      if (id !== "run") expect(mm[1]!, id).toBeLessThanOrEqual(3);
    }
  });
  it("indexes all original assembly owners and named subranges in a rooted, acyclic hierarchy", () => {
    const graph = semanticGraph(1),
      map = new Map(graph.map((p) => [p.id, p]));
    expect(map.size).toBe(graph.length);
    for (const node of graph) {
      const seen = new Set<string>();
      let cur: typeof node | undefined = node;
      while (cur) {
        if (seen.has(cur.id)) throw Error("Cyclic occurrence " + cur.id);
        seen.add(cur.id);
        cur = cur.parent ? map.get(cur.parent) : undefined;
      }
      expect(seen.has("trooper"), node.id).toBe(true);
    }
    for (const m of model.meshes)
      for (const r of m.surfaces!) {
        expect(map.get(r.part)?.parent, r.part).toBe(r.sourcePart);
      }
  });
  it("admits all material tiers and keeps the original neutral shell across the height controls", () => {
    for (const [tier, h] of [
      ["eco", 1.55],
      ["standard", 1.82],
      ["hd", 2.14],
      ["ultra", 1.82],
    ] as const) {
      const built = buildNative({ ...standard, height: h }, tier),
        budget = new GallerySurfaceMapBudget(tier === "ultra");
      let bytes = 0,
        lo = Infinity,
        hi = -Infinity;
      for (const m of built.meshes) {
        bytes += budget.bytes(m.surfaceMap, m.positions.length / 3);
        for (let i = 1; i < m.positions.length; i += 3) {
          lo = Math.min(lo, m.positions[i]!);
          hi = Math.max(hi, m.positions[i]!);
        }
      }
      expect(bytes, tier).toBeLessThan(64 * 1024 * 1024);
      expect(hi - lo, tier).toBeCloseTo(h, 4);
      expect(built.facts?.Triangles).toBe(9034);
      console.log("material-tier byte charge", tier, bytes);
    }
  }, 60000);
  it("gives both stages of every visible finger separate native weights and semantic surfaces", () => {
    for (const side of ["left", "right"]) {
      const glove = model.meshes.find((m) => m.part === side + "-glove")!,
        weights = glove.skin!;
      const transferred = new Set<string>();
      for (let i = 0; i < weights.weights.length; i++)
        if (weights.weights[i]! > 0.025)
          transferred.add(model.rig!.joints[weights.indices[i]!]!.id);
      for (const digit of ["Thumb", "Index", "Middle", "Ring", "Little"])
        for (const stage of [1, 2]) {
          expect(transferred.has(side + digit + stage), side + digit + stage).toBe(true);
          expect(
            glove.surfaces!.some(
              (x) => x.part === side + "-glove-" + digit.toLowerCase() + "-" + stage,
            ),
          ).toBe(true);
        }
    }
  });
  it("cannot classify the visible forehead or central respirator surface as the occiput or cheeks", () => {
    for (const id of ["helmet-crown", "faceplate"]) {
      const mesh = model.meshes.find((m) => m.part === id)!;
      for (const s of mesh.surfaces!)
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3) {
          const c = times(
            plus(
              plus(v3(mesh.positions, mesh.indices[i]!), v3(mesh.positions, mesh.indices[i + 1]!)),
              v3(mesh.positions, mesh.indices[i + 2]!),
            ),
            1 / 3,
          );
          if (id === "helmet-crown" && c[1] > 1.695 && c[2] > 0.065 && Math.abs(c[0]) < 0.075)
            expect(s.part).not.toBe("helmet-rear-skirt");
          if (
            id === "faceplate" &&
            c[1] > 1.57 &&
            c[1] < 1.62 &&
            c[2] > 0.09 &&
            Math.abs(c[0]) < 0.011
          )
            expect(s.part).toBe("respirator-chin");
        }
    }
  });
  it("physically distinguishes lens, enamel, textile, rubber and machined alloy; normal slopes are bounded", () => {
    const budget = new GallerySurfaceMapBudget();
    const avg = (id: string) => {
      const a = model.meshes.find((m) => m.part === id)!.surfaceMap!.physical!.roughMetal;
      let rough = 0,
        metal = 0;
      for (let i = 0; i < a.length; i += 4) {
        rough += a[i + 1]!;
        metal += a[i + 2]!;
      }
      return [rough / (a.length * 0.25 * 255), metal / (a.length * 0.25 * 255)];
    };
    const lens = avg("t-visor"),
      shell = avg("faceplate"),
      rubber = avg("neck-gasket"),
      cloth = avg("left-glove"),
      alloy = avg("chin-vent-1");
    expect(lens[0]!).toBeLessThan(shell[0]!);
    expect(shell[0]!).toBeLessThan(rubber[0]!);
    expect(rubber[0]!).toBeLessThan(cloth[0]!);
    expect(alloy[1]!).toBeGreaterThan(0.7);
    expect(lens[1]!).toBe(0);
    let bytes = 0,
      maxSlope = 0;
    for (const m of model.meshes) {
      const s = m.surfaceMap!;
      bytes += budget.bytes(s, m.positions.length / 3);
      for (let i = 0; i < s.physical!.normal.length; i += 4) {
        const n = s.physical!.normal,
          x = n[i]! / 127.5 - 1,
          y = n[i + 1]! / 127.5 - 1,
          z = n[i + 2]! / 127.5 - 1;
        if (Math.abs(Math.hypot(x, y, z) - 1) > 0.014 || z < 0.77)
          throw Error("Unphysical slope " + m.part);
        maxSlope = Math.max(maxSlope, Math.hypot(x, y));
      }
    }
    expect(bytes).toBeLessThan(64 * 1024 * 1024);
    expect(maxSlope).toBeGreaterThan(0.02);
    console.log("linear physical channels [mean roughness,metal] / max slope / charged bytes", {
      lens,
      shell,
      rubber,
      cloth,
      alloy,
      maxSlope,
      bytes,
    });
    const chart = model.meshes[0]!.surfaceMap!,
      physical = chart.physical!;
    expect(() =>
      budget.bytes(
        { ...chart, physical: { ...physical, roughMetal: physical.normal } },
        model.meshes[0]!.positions.length / 3,
      ),
    ).toThrow(/physical/);
  });
  it("keeps every non-textile region rigid under the single common skin", () => {
    for (const m of model.meshes)
      if (!m.substance?.endsWith(".textile") && !m.substance?.endsWith(".elastomer")) {
        const skin = m.skin!;
        for (const r of m.surfaces!) {
          const ids = new Set<number>();
          for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
            const v = 4 * m.indices[i]!;
            if (skin.weights[v] !== 1 || skin.weights[v + 1] !== 0)
              throw Error("Nonrigid " + r.part);
            ids.add(skin.indices[v]!);
          }
          expect(ids.size, r.part).toBe(1);
        }
      }
    const clip = model.rig!.clips.find((c) => c.id === "run")!,
      rest = posed(model, clip, 0, new Set(["t-visor"])),
      pose = posed(model, clip, 0.5, new Set(["t-visor"]));
    const a = rest.get("t-visor")!.tris[0]!,
      b = pose.get("t-visor")!.tris[0]!;
    expect(Math.abs(len(minus(a[0], a[1])) - len(minus(b[0], b[1])))).toBeLessThan(0.000001);
  });
});
