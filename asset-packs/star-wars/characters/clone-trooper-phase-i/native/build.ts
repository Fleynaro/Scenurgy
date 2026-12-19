import type {
  GeometryBatch,
  GalleryMesh,
  GalleryModel,
  GalleryTextureQuality,
  GalleryGeometryQuality,
  MotionVec as V,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { reduceStormDraw } from "../../stormtrooper/lod";
import type { Controls } from "../recipe";
import { parts } from "./geometry";
import { fittedRig } from "./retarget";
import { finishFamily, makePhysical, metric } from "./physical";
import { detailByTopology } from "./weather";
import { chart, limbAxis, makePigment, crestChart } from "./paint";
const val = (s: string) => parseLocalId(s, "/draa/part");
const sym = (s: string) => parseSymbol("star-wars:" + s, "/draa/part");
const scaleV = (p: V, n: number): V => [p[0] * n, p[1] * n, p[2] * n];
const finStart = 1.744;
function geometry(
  scale: number,
  crest: number,
  rig: ReturnType<typeof fittedRig>,
  p: (typeof parts)[number],
): GeometryBatch {
  const pos = new Float32Array(p.p.length),
    normal = new Float32Array(p.n),
    bones = new Float32Array(p.w.length * 4),
    weights = new Float32Array(p.w.length * 4);
  const direct = rig.joints.findIndex((j) => j.id === p.rigid);
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = p.p[i]! * scale;
    pos[i + 1] =
      (p.chart === "fin" ? finStart + (p.p[i + 1]! - finStart) * crest : p.p[i + 1]!) * scale;
    pos[i + 2] = p.p[i + 2]! * scale;
    if (p.chart === "fin" && crest !== 1) {
      const x = normal[i]!,
        y = normal[i + 1]! / crest,
        z = normal[i + 2]!,
        l = Math.hypot(x, y, z);
      normal.set([x / l, y / l, z / l], i);
    }
  }
  for (const [i, row] of p.w.entries()) {
    if (direct >= 0) {
      bones[i * 4] = direct;
      weights[i * 4] = 1;
      continue;
    }
    const sum = new Map<number, number>();
    for (const [b, w] of row) {
      let key = rig.lut[b];
      if (key === undefined) throw Error("Unmapped skin");
      if (p.chart === "glove") {
        const match = /^(left|right)(Index|Ring)(1|2)$/.exec(rig.joints[key]!.id);
        if (match) {
          const z = pos[i * 3 + 2]!;
          let best = Infinity;
          for (const digit of ["Index", "Middle", "Ring", "Little"]) {
            const k = rig.names.get(match[1]! + digit + match[3]!);
            if (k === undefined) throw Error("Incomplete hand");
            const d = Math.abs(rig.joints[k]!.at[2] - z);
            if (d < best) {
              key = k;
              best = d;
            }
          }
        }
      }
      sum.set(key, (sum.get(key) ?? 0) + w);
    }
    const chosen = [...sum]
      .filter((t) => t[1] > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const total = chosen.reduce((v, t) => v + t[1], 0);
    if (!total) throw Error("Unweighted native cloth " + p.id);
    for (const [j, [b, w]] of chosen.entries()) {
      bones[i * 4 + j] = b;
      weights[i * 4 + j] = w / total;
    }
  }
  return {
    id: val(p.id),
    indices: new Uint16Array(p.i),
    positions: pos,
    normals: normal,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
    surfaces: p.ranges.map(([id, , firstIndex, indexCount]) => ({
      slot: val(id),
      firstIndex,
      indexCount,
    })),
    skin: { indices: bones, weights, morphs: [] },
  };
}
/** Angular chart seams are the only additional vertex splits. The source triangle
 * list, silhouette, authored normal splits and stable semantic range order survive.
 * Keep UVs outside one at the wrap; sampler wraps in U even during skinning. */
function mapped(g: GeometryBatch, uvs: (p: V) => readonly [number, number], scale: number) {
  const ps: number[] = [],
    ns: number[] = [],
    bi: number[] = [],
    ws: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    seen = new Map<number, number>();
  const read = (a: ArrayLike<number>, i: number): V => [a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!];
  const computed = Array.from({ length: g.positions.length / 3 }, (_, i) =>
    uvs(scaleV(read(g.positions, i), 1 / scale)),
  );
  const signatures = new Map<string, number>(),
    canonical = computed.map((_, i) => {
      const key = [
        ...read(g.positions, i),
        ...read(g.normals, i),
        ...g.skin!.indices.subarray(4 * i, 4 * i + 4),
        ...g.skin!.weights.subarray(4 * i, 4 * i + 4),
      ].join(",");
      if (!signatures.has(key)) signatures.set(key, signatures.size);
      return signatures.get(key)!;
    });
  for (let j = 0; j < g.indices.length; j += 3) {
    const ids = [g.indices[j]!, g.indices[j + 1]!, g.indices[j + 2]!],
      u = ids.map((i) => computed[i]![0]),
      wrap = Math.max(...u) - Math.min(...u) > 0.5;
    for (const id of ids) {
      const [a, b] = computed[id]!,
        shift = wrap && a < 0.5 ? 1 : 0,
        key = canonical[id]! * 2 + shift,
        hit = seen.get(key);
      if (hit !== undefined) {
        idx.push(hit);
        continue;
      }
      const fresh = ps.length / 3;
      seen.set(key, fresh);
      idx.push(fresh);
      ps.push(...read(g.positions, id));
      ns.push(...read(g.normals, id));
      uv.push(a + shift, b);
      for (let k = 0; k < 4; k++) {
        bi.push(g.skin!.indices[id * 4 + k]!);
        ws.push(g.skin!.weights[id * 4 + k]!);
      }
    }
  }
  return {
    positions: new Float32Array(ps),
    normals: new Float32Array(ns),
    indices: new Uint16Array(idx),
    uv: new Float32Array(uv),
    skin: { indices: new Float32Array(bi), weights: new Float32Array(ws), morphs: [] },
  };
}
const known: Readonly<Record<string, readonly [string, number, number]>> = {
  shell: ["composite", 0.55, 0.03],
  green: ["composite", 0.58, 0.025],
  iron: ["alloy", 0.49, 0.2],
  fabric: ["textile", 0.9, 0],
  lens: ["lens", 0.22, 0.19],
};
const headData = parts.filter((p) => ["fin", "helmet", "visor"].includes(p.chart)),
  helmetChart = chart(headData),
  headMetric = metric(headData);
type Tile = { rgba: Uint8Array; physical: ReturnType<typeof makePhysical> };
// Cache only immutable generated material fields for the current palette, not a
// mesh or a historical preset. Transferred worker buffers must be rebuilt.
let installedSignature = "",
  installedTiles = new Map<string, Tile>();
/** Assemble the intact model; colour and pose never substitute geometry.
 * @param p - Validated editable recipe describing scale, finish and distance.
 * @param tier - Material tier, independent of geometry tessellation.
 * @param geometryQuality - User-selected inspection geometry quality.
 * @returns Gallery geometry and shared rig, with no external asset fetch. */
export function buildNative(
  p: Controls,
  tier: GalleryTextureQuality = "standard",
  geometryQuality: GalleryGeometryQuality = "standard",
): GalleryModel {
  const signature = [tier, p.wear, p.seed, p.armorColor, p.unitColor].join("/");
  if (signature !== installedSignature) {
    installedSignature = signature;
    installedTiles = new Map();
  }
  const size = p.height / 1.82,
    rig = fittedRig(size),
    meshes: GalleryMesh[] = [],
    pigments = new Map<string, Uint8Array>();
  let count = 0,
    bytes = 0,
    nslots = 0,
    physicsBytes = 0;
  const headIndex = rig.joints.findIndex((j) => j.id === "head");
  for (const part of parts) {
    const phys = known[part.finish];
    if (!phys) throw Error("Unknown material " + part.finish);
    const isHead = headData.includes(part),
      axis = limbAxis(part, rig.joints),
      local = part.chart === "fin" ? crestChart(part) : isHead ? helmetChart : chart([part], axis),
      span =
        part.chart === "fin"
          ? ([0.075, 0.247] as const)
          : isHead
            ? headMetric
            : metric([part], axis);
    const stock = geometry(size, p.crest, rig, part);
    const requested = geometryQuality === "eco" && p.lod === "near" ? "mid" : p.lod;
    const d = reduceStormDraw(stock, requested).draw,
      m = mapped(d, local, size);
    const [media, physRough, physMetal] = phys,
      family = finishFamily(part);
    const roughness =
        family === "optic"
          ? 0.19
          : family === "rubber"
            ? 0.73
            : family === "alloy"
              ? 0.42
              : physRough,
      metallic = family === "alloy" ? 0.78 : family === "optic" ? 0 : physMetal;
    const substance = sym(
      "substance." + (family === "rubber" ? "elastomer" : family === "alloy" ? "alloy" : media),
    );
    const resol = ({ eco: 64, standard: 160, hd: 256, ultra: 256 } as const)[tier];
    const dim = resol === 160 ? 128 : resol;
    const n =
      part.chart === "helmet" && part.finish === "shell"
        ? Math.min(1024, dim * 4)
        : part.finish === "iron" || part.chart === "liner"
          ? Math.max(32, dim / 2)
          : ["chest", "fin"].includes(part.chart)
            ? Math.min(512, dim * 2)
            : dim;
    const mk = part.id + "." + part.finish + "." + n;
    let tile = installedTiles.get(mk);
    if (
      !tile?.rgba.byteLength ||
      !tile.physical.normal.byteLength ||
      !tile.physical.roughMetal.byteLength
    ) {
      const rgba = makePigment(part, n, p),
        edge = detailByTopology(part, n, rgba, local, p.wear);
      const hero = part.chart === "helmet" && part.finish === "shell";
      const dense =
        tier === "ultra" &&
        ["chest", "shin", "left-thigh", "right-thigh", "glove"].includes(part.chart);
      const pd = Math.min(
        n,
        hero ? (tier === "eco" ? 128 : 256) : tier === "eco" ? 32 : dense ? 256 : 128,
      );
      tile = { rgba, physical: makePhysical(part, pd, rgba, n, edge, span, p) };
      installedTiles.set(mk, tile);
    }
    const { rgba, physical } = tile;
    pigments.set(mk, rgba);
    physicsBytes += physical.normal.byteLength + physical.roughMetal.byteLength;
    const surfaceMap = { width: n, height: n, rgba, uv: m.uv, repeatV: true as const, physical };
    const types = new Map(part.ranges.map(([key, type]) => [key, type]));
    const surfaces = d.surfaces.map((slot) => ({
      ...slot,
      part: slot.slot,
      sourcePart: slot.slot !== part.id ? part.id : part.parent,
      partType: sym("clone." + types.get(slot.slot)),
      substance,
    }));
    const color: V = [1, 1, 1];
    meshes.push({
      part: part.id,
      material: "draa-native." + mk,
      substance,
      surfaces,
      color,
      roughness,
      metallic,
      detail: {
        kind: family === "textile" ? "weave" : "grain",
        strength:
          family === "textile"
            ? 0.32
            : family === "rubber"
              ? 0.09
              : family === "alloy"
                ? 0.055
                : family === "optic"
                  ? 0.006
                  : 0.045,
      },
      ...(family === "optic"
        ? { clearFinish: 0.36 }
        : family === "enamel"
          ? { clearFinish: 0.13 }
          : {}),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      skin: m.skin,
      surfaceMap,
    });
    count += m.indices.length / 3;
    nslots += surfaces.length;
    bytes +=
      m.positions.byteLength +
      m.normals.byteLength +
      m.indices.byteLength +
      m.uv.byteLength +
      m.skin.weights.byteLength +
      m.skin.indices.byteLength;
  }
  const views = [
    ["front", "Front", [0, 1.02, 3.8], [0, 0.91, 0], 0.62, "left-pectoral"],
    ["profile", "Right profile", [-3.8, 1.02, 0], [0, 0.91, 0], 0.62, "right-shoulder-bell"],
    ["left", "Left profile", [3.8, 1.02, 0], [0, 0.91, 0], 0.62, "left-shoulder-bell"],
    ["back", "Back", [0, 1.02, -3.8], [0, 0.91, 0], 0.62, "back-instrument-case"],
    ["helmet", "Helmet detail", [0.27, 1.69, 0.75], [0, 1.657, 0.002], 0.57, "t-visor"],
    ["action", "Three-quarter", [1.71, 1.14, 3.35], [0, 0.91, 0], 0.62, "right-thigh-shell"],
  ] as const;
  return {
    rig: {
      joints: rig.joints,
      clips: rig.clips,
      channels: [],
      expressions: [],
      stature: p.height,
      attention: { joint: "head", yaw: 0.67, pitch: 0.3 },
      focus: { joint: headIndex, at: scaleV([0, 1.66, 0], size), radius: 0.155 * size },
    },
    meshes,
    stage: {
      profile: "deck",
      floor: "matte",
      camera: [0.2 * size, 1.02 * size, 3.8 * size, 0, 0.91 * size, 0, 0.62],
    },
    cameraLocations: views.map(([id, label, eye, target, fov, owner]) => ({
      id,
      label,
      description: "Inspect native " + label.toLowerCase() + ".",
      eye: scaleV(eye, size),
      target: scaleV(target, size),
      fov,
      owners: [owner],
    })),
    facts: {
      Triangles: count,
      "Native triangle ranges": nslots,
      "Native subassemblies": parts.length,
      "Rig joints": rig.joints.length,
      "Geometry / UV / skin bytes": bytes,
      "Generated pigment bytes": [...pigments.values()].reduce((s, q) => s + q.byteLength, 0),
      "Generated physical map bytes": physicsBytes,
      "Geometry quality": geometryQuality,
      Source: "Phase I Draa native mesh; generated pigments",
    },
  };
}
