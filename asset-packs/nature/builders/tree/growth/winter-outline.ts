import type { Vec3 } from "@scenurgy/contracts";
import { add, cross, girth, leaderTop, mix, stemAxis, tau, unit, up, type Bough } from "./arbor";
import type { Growth } from "./controls";
import { linear, TreeMesh } from "./mesh";
import { remainsInWinter, type TreeSeasonSample } from "./season";

/** Three separate tapering boughs sharing the actual woody stem. An open
 * bark sleeve is buried in the parent; three tip faces have stable normals.
 * Use actual owned scaffold addresses rather than a random winter model. */
export class WinterOutline extends TreeMesh {
  private bough(a: Vec3, b: Vec3, radius: number, pigment: Vec3) {
    const v = add(b, a, -1);
    if (Math.hypot(...v) < 0.015) return;
    const along = unit(v);
    const side = unit(cross(Math.abs(along[1]) > 0.965 ? [1, 0, 0] : up, along));
    const top = unit(cross(along, side));
    const tip = this.vertex(b, along, pigment, 0.82, 0, 0.5, 1);
    const first = (() => {
      let start = 0;
      for (let j = 0; j < 3; j++) {
        const angle = (j * tau) / 3;
        const normal = add(add([0, 0, 0], side, Math.cos(angle)), top, Math.sin(angle));
        const n = this.vertex(add(a, normal, radius), normal, pigment, 0.94, 0, j / 3, 0);
        if (j === 0) start = n;
      }
      return start;
    })();
    for (let j = 0; j < 3; j++) this.face(first + j, first + ((j + 1) % 3), tip);
  }

  /** Only two surviving sprays may occupy the sparse seasonal survey
   * silhouette. Winter wood is 20 vertices / 15 triangles before these
   * optional folds; it stays under the existing 33-vertex survey ceiling. */
  build(p: Growth, branches: readonly Bough[], state: TreeSeasonSample, phase: number) {
    const axis = stemAxis(p);
    const bark = linear(p.bark);
    const top = leaderTop(p);
    this.tube(axis, [0, top], (t) => girth(p, t), 3, bark);
    const used = new Set<number>();
    const root = axis(0);
    const tip = axis(top);
    let leaves = 0;
    for (const [i, tier] of [0.18, 0.48, 0.78].entries()) {
      let best: Bough | undefined,
        value = -Infinity;
      for (const b of branches) {
        if (used.has(b.index)) continue;
        const fit =
          -Math.abs(b.tier - tier) +
          Math.cos(b.angle - phase - (i * tau) / 3) * 0.23 +
          (Math.min(b.length / p.radius, 1.3) - Number(b.broken)) * 0.13;
        if (fit > value) {
          best = b;
          value = fit;
        }
      }
      if (!best) continue;
      used.add(best.index);
      const end = best.axis(1);
      // The distant bole is a chord, not the native tessellated curve.
      // Put the bough in the rendered bole even when the specimen winds.
      const foot = mix(root, tip, best.start / top);
      this.bough(foot, end, best.radius, bark);
      if (!best.leafy || leaves >= 2 || !remainsInWinter(p, best.index, state)) continue;
      const width = best.length * p.cluster * (0.14 + (1 - state.winter) * 0.26);
      if (width < 0.055) continue;
      this.fold(
        mix(foot, end, 0.44),
        end,
        width,
        width * 0.56,
        mix(linear(p.foliage), linear(p.fall), 0.72 * state.winter),
      );
      leaves++;
    }
  }
}
