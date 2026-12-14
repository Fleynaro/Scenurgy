import type { GalleryGeometryQuality, GeometryBatch } from "@scenurgy/asset-sdk";
import type { Growth } from "./controls";
import {
  add,
  forkAxis,
  girth,
  leaderTop,
  noise,
  radial,
  scaffold,
  stemAxis,
  tau,
  up,
} from "./arbor";
import type { Bough, Curve } from "./arbor";
import { linear, onWood, TreeMesh } from "./mesh";
import { flowering, sprays, twigFan } from "./sprays";

/** Reference, close, woodland, middle and horizon respectively. */
export const treeLevels = [0, 1, 2, 3, 4] as const;
export type GrowthLevel = (typeof treeLevels)[number];
/** @param n - Intervals. @returns Equal arc parameters including endpoints. */
const stations = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** @param p - Recipe. @param detail - Detail. @returns Increasing stations.
 * Spend stem segments on the buttress and the cavity, not the leader. */
function stemKnots(p: Growth, detail: GrowthLevel) {
  const base = p.crownBase,
    top = leaderTop(p);
  const below = [
    -0.012,
    0,
    ...stations([6, 4, 2, 1, 1][detail] ?? 1)
      .slice(1)
      .map((t) => t * base),
  ];
  if (detail < 2 && p.hollow > 0)
    for (let j = -3; j <= 3; j++) below.push(base * (p.hollowHeight + j * 0.065));
  const a = [
    ...below,
    ...stations([7, 5, 3, 2, 1][detail] ?? 1)
      .slice(1)
      .map((t) => base + (top - base) * t),
  ];
  // Merge coincident stations before Float32 quantisation, not after
  // emitting zero-area quads.
  return a.sort((x, y) => x - y).filter((t, i) => !i || t - Number(a[i - 1]) > 1e-5);
}

/** @param p - Growth. @param mesh - Writer. @param i - Stable occurrence.
 * @param level - Detail. Buttresses start inside the stem and run below
 * soil rather than ending in mid-air. */
function root(p: Growth, mesh: TreeMesh, i: number, level: GrowthLevel) {
  const rnd = (k: number) => noise(p.seed, 790 + i, k);
  const angle = (tau * (i + 0.32 * rnd(1))) / p.rootCount;
  const length = p.trunkRadius * p.rootReach * (0.72 + 0.48 * rnd(2));
  const start = Math.min(
    p.height * p.crownBase * 0.78,
    p.trunkRadius * (0.9 + 1.26 * p.rootExposure),
  );
  const path: Curve = (t) => {
    const position = add([0, 0, 0], radial(angle + 0.23 * Math.sin(5 * t) * p.crooked), length * t);
    return add(
      position,
      up,
      start * (1 - t) ** 3 +
        p.trunkRadius * (0.26 * p.rootExposure * Math.sin(Math.PI * t) - 0.42 * t * t),
    );
  };
  mesh.tube(
    path,
    stations(level === 0 ? 5 : 3),
    (t) => p.trunkRadius * (0.13 + 0.39 * p.rootExposure) * (1 - 0.86 * t),
    level === 0 ? 6 : 4,
    linear(p.bark),
  );
}

/** @param b - Logical bough. @param p - Shape. @param level - Actual LOD.
 * @returns Uniformly reduced ranks, not a cut through the whole top. */
function included(b: Bough, p: Growth, level: GrowthLevel) {
  const slots = p.tiers * p.whorl,
    keep = level === 4 ? 16 : level === 3 ? 34 : slots;
  return (
    !b.index ||
    slots <= keep ||
    Math.floor((b.index * keep) / slots) !== Math.floor(((b.index - 1) * keep) / slots)
  );
}

/** Stable occurrence, semantic name, parent and local material key. */
export type Register = (
  key: string,
  role: string,
  parent: string | undefined,
  appearance: string,
) => void;

/** @param p - Validated parameters. @param level - Admitted tier.
 * @param boughs - Addressed graph. @param register - Optional descriptor
 * collector. @param mesh - Optional geometry writer, omitted in preparation.
 * @param foliage - Optional geometric reduction for a reader without an alpha atlas.
 * No vertex allocation for an unrequested level. Omitted parts have no fake
 * visible hit or aggregate placeholder in the returned exact coverage. */
export function walkTree(
  p: Growth,
  level: GrowthLevel,
  boughs: readonly Bough[],
  register?: Register,
  mesh?: TreeMesh,
  foliage = sprays,
) {
  const bark = linear(p.bark),
    knots = stemKnots(p, level);
  const centre = stemAxis(p),
    stem = onWood(centre, knots);
  const cavity = level < 2 && p.hollow > 0;
  register?.("stem", "Trunk", undefined, "bark");
  if (cavity) register?.("hollow", "Cavity", "stem", "heartwood");
  if (mesh) {
    mesh.part("stem", () => {
      mesh.tube(
        centre,
        knots,
        (t) => girth(p, t),
        ([20, 12, 8, 5, 3] as const)[level],
        bark,
        cavity ? p : { ...p, hollow: 0 },
      );
    });
    mesh.bindCavity();
  }
  if (level < 2 && p.rootExposure > 0)
    for (let i = 0; i < p.rootCount; i++) {
      const key = "root-" + String(i);
      register?.(key, "ButtressRoot", "stem", "bark");
      mesh?.part(key, () => {
        root(p, mesh, i, level);
      });
    }
  for (const b of boughs) {
    if (!included(b, p, level)) continue;
    const id = "limb-" + String(b.index);
    register?.(id, "Branch", "stem", b.broken ? "snag" : "bark");
    const ring = stations(([6, 4, 3, 2, 1] as const)[level]);
    const at = stem(b.start),
      delta = add(at, b.axis(0), -1);
    const branch: Curve = (t) => add(b.axis(t), delta, 1 - t);
    const line = onWood(branch, ring);
    mesh?.part(id, () => {
      mesh.tube(
        branch,
        ring,
        (t) => b.radius * (1 - (b.broken ? 0.43 : 0.93) * t),
        ([6, 4, 3, 2, 2] as const)[level],
        bark,
        undefined,
        b.broken,
      );
    });
    // Every spray is addressable independently of its number of cards.
    const leaves = (bud: number, parent: string, axis: Curve) => {
      if (!b.leafy || (bud > 0 && noise(p.seed, b.index, 145 + bud) > p.leafDensity)) return;
      const key = parent + "-fan",
        flower = flowering(p, b, bud);
      const role = flower ? "BlossomSpray" : p.pinnate > 0.5 ? "Frond" : "LeafCluster";
      const finish = flower
        ? "blossom"
        : p.pinnate > 0.5
          ? "pinnae"
          : p.needle > 0.5
            ? "needles"
            : "leaves";
      register?.(key, role, parent, finish);
      mesh?.part(key, () => {
        foliage(mesh, p, b, bud, axis, level);
      });
    };
    leaves(0, id, line);
    if (level > 2) continue;
    for (let j = 0; j < b.forks; j++) {
      if (level === 2 && j % 2) continue;
      const key = id + "-" + String(j),
        t = 0.29 + (0.64 * (j + 0.3)) / b.forks;
      const path = forkAxis(p, b, j, line(t));
      const cuts = stations(level === 0 ? 3 : level === 1 ? 2 : 1);
      const width = Math.max(0.001, b.radius * (0.17 + 0.26 * (1 - t)));
      register?.(key, "Branch", id, "bark");
      mesh?.part(key, () => {
        mesh.tube(path, cuts, (u) => width * (1 - 0.9 * u), level === 0 ? 3 : 2, bark);
      });
      const fork = onWood(path, cuts);
      if (p.twigs && level < 2) {
        const twig = key + "-twig";
        register?.(twig, "TwigFan", key, "bark");
        mesh?.part(twig, () => {
          twigFan(mesh, p, b, j, fork, level);
        });
      }
      leaves(j + 1, key, fork);
    }
  }
}

/** @param p - Validated recipe. @param level - Admitted tier.
 * @param quality - Effective gallery-only wood sampling; sealed builds omit it.
 * @returns One instancable atlas batch, fresh writable buffers per demand. */
export function treeGeometry(
  p: Growth,
  level: GrowthLevel,
  quality?: GalleryGeometryQuality,
): GeometryBatch {
  if (!treeLevels.includes(level)) throw Error("Unknown tree level");
  const mesh = new TreeMesh(false, quality);
  walkTree(p, level, scaffold(p), undefined, mesh);
  return mesh.finish();
}
