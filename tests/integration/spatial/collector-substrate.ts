import { parseDurableId } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import {
  isClosedIndexedShell,
  type Face,
  type HorizontalPatch,
} from "@scenurgy/generation/routes/mesh";
import { densePageBytes } from "@scenurgy/settlement-pack/frontier";
import { literalScale as L } from "@scenurgy/settlement-pack/transport/literal-exact";
import type { reviewPreparedBand } from "@scenurgy/settlement-pack/transport/prepared-band";
import {
  buildCurveRetainingBed,
  curveBearingWindow,
  type CurveBedLod,
  type CurveBedProfile,
  type CurveBedStock,
} from "@scenurgy/settlement-pack/transport/swept-bed";
import {
  Survey,
  box,
  full,
} from "../../../apps/client/composition/transport/collector-span/native";
import { dryWindow, type ColdPage } from "./collector-foundations";

type Question = NonNullable<Awaited<ReturnType<typeof reviewPreparedBand>>>;
type Pages = readonly [ColdPage, ColdPage, ColdPage];
const thickness = 0.125;
// No earthwork on the far side of an owner cut. Just outside each
// commissioned band, retain a measured full-width dry abutment seat.
const apron = 0.75;
const single = (stream: readonly unknown[]) => stream.length === 1;

function measure(q: Question, pages: Pages, signal: AbortSignal) {
  if (
    !q.current() ||
    !pages.every((p, i) => p.p[0] === q.pages[i]?.[0] && p.p[1] === q.pages[i]?.[1])
  )
    return;
  const surface = dryWindow(q.section, pages, q.reach + apron, signal);
  if (!surface || (q.drop + thickness) * 1000 > q.maxCutMm) return;
  return surface;
}

function custody(q: Question, page: ColdPage, index: number) {
  // The hash is the gateway's full original command, not an allocation
  // stamp. No pending rights survive a changed seed, scope or timeline.
  return {
    id: parseDurableId("study:" + q.source + "." + String(index), ""),
    frame: parseDurableId("soil:" + page.p.join("."), ""),
  };
}

/** Detached only. Do not instantiate even the first support until both
 * arms, ground contacts and the two protected dry seats pass as one unit.
 * @param q - Fresh admitted scope, not survey provenance by itself.
 * @param pages - Immutable original indexed deliveries and physical stock.
 * @param level - Independent draw tier; collision stays exact.
 * @param signal - Study lifetime. @returns Three closed candidate pieces. */
export function proposeBeds(q: Question, pages: Pages, level: CurveBedLod, signal: AbortSignal) {
  const surface = measure(q, pages, signal);
  if (!surface) return;
  const h = q.section.bed - q.drop;
  const list: CurveBedProfile[] = [];
  // Derive owner-local windows from the original soil projection and
  // remove only the protected apron, never clipping into an adjacent page.
  for (const [i, g] of surface.ground.entries()) {
    const owner = pages[i];
    if (!owner) return;
    for (const [j, c] of g.cuts.entries()) {
      const along = q.section.axis === 0;
      const left = i === 1 && j === 1 ? apron : 0,
        right = i === 1 && j === 0 ? apron : 0;
      const x0 = c.x0 / L + (along ? left : 0),
        x1 = c.x1 / L - (along ? right : 0);
      const z0 = c.z0 / L + (along ? 0 : left),
        z1 = c.z1 / L - (along ? 0 : right);
      const profile: CurveBedProfile = {
        ...custody(q, owner, list.length),
        bedM: h - thickness,
        soffit: [
          [
            [x0, h, z0],
            [x1, h, z0],
          ],
          [
            [x0, h, z1],
            [x1, h, z1],
          ],
        ],
      };
      if (!curveBearingWindow(profile)) return;
      list.push(profile);
    }
  }
  if (list.length !== 3 || !q.current()) return;
  return list.map((p) => buildCurveRetainingBed(p, level));
}

// A closed shell or a nominal box alone is insufficient. Require full
// oriented coverage of each plane, no tilted/sliding face, and charge
// every indexed face, even one lying outside the requested rectangle.
function encloses(faces: readonly Face[], r: HorizontalPatch, upper: number, lower: number) {
  const bottom = lower * L,
    top = upper * L;
  if (!isClosedIndexedShell(faces) || !full(faces, r, upper, 1) || !full(faces, r, lower, -1))
    return false;
  for (const f of faces) {
    if (
      f.min[0] < r.x0 ||
      f.max[0] > r.x1 ||
      f.min[1] < bottom ||
      f.max[1] > top ||
      f.min[2] < r.z0 ||
      f.max[2] > r.z1
    )
      return false;
    if (
      !(
        (f.min[0] === f.max[0] && (f.min[0] === r.x0 || f.min[0] === r.x1)) ||
        (f.min[1] === f.max[1] && (f.min[1] === bottom || f.min[1] === top)) ||
        (f.min[2] === f.max[2] && (f.min[2] === r.z0 || f.min[2] === r.z1))
      )
    )
      return false;
  }
  // literalFaces deliberately reports only the vertical sign. Recompute
  // both horizontal signs from the actual indexed winding (not normals).
  const sides = faces.map((f) => {
    const [a, b, c] = f.points;
    const sign = (u: 0 | 1 | 2, v: 0 | 1 | 2) => {
      const n =
        BigInt(b[u] - a[u]) * BigInt(c[v] - a[v]) - BigInt(c[u] - a[u]) * BigInt(b[v] - a[v]);
      return n > 0n ? 1 : n < 0n ? -1 : 0;
    };
    return { ...f, normal: [sign(1, 2), f.normal[1], sign(0, 1)] as const };
  });
  for (const sign of [-1, 1] as const) {
    if (
      covers(sides, {
        normal: 0,
        sign,
        plane: sign < 0 ? r.x0 : r.x1,
        u: 2,
        v: 1,
        u0: r.z0,
        u1: r.z1,
        v0: bottom,
        v1: top,
      }) !== "Covered" ||
      covers(sides, {
        normal: 2,
        sign,
        plane: sign < 0 ? r.z0 : r.z1,
        u: 0,
        v: 1,
        u0: r.x0,
        u1: r.x1,
        v0: bottom,
        v1: top,
      }) !== "Covered"
    )
      return false;
  }
  return true;
}

/** Independent acceptance probe, not the delivery authority. Does not
 * call the stock constructor or read its input profiles.
 * @param q - Recipient's own original command survey.
 * @param pages - Original three pages, not preclipped candidate fragments.
 * @param level - Requested LOD. @param supplied - Detached packed meshes.
 * @param signal - Recipient lifetime. @param cap - Existing regional ceiling or less.
 * @returns Actual support and raw array charges, never a saved-land receipt. */
export function assessBeds(
  q: Question,
  pages: Pages,
  level: CurveBedLod,
  supplied: readonly CurveBedStock[],
  signal: AbortSignal,
  cap = densePageBytes,
) {
  if (!Number.isSafeInteger(cap) || cap < 0 || cap > densePageBytes || supplied.length !== 3)
    return;
  const surface = measure(q, pages, signal);
  if (!surface) return;
  const { pitch, outer } = surface;
  const cuts = [
    [pages[0], box(q.section, outer, outer + pitch / 2)],
    [pages[1], box(q.section, -outer + pitch / 2, -outer + q.reach)],
    [pages[1], box(q.section, outer - q.reach, outer)],
  ] as const;
  const upper = q.section.bed - q.drop,
    lower = upper - thickness;
  const survey = new Survey();
  survey.remaining = surface.remaining;
  const amounts = new Map(pages.map((p) => [p, p.charge]));
  let area = 0,
    bytes = 0;
  for (const [i, [page, rect]] of cuts.entries()) {
    const v = supplied[i];
    const expected = custody(q, page, i);
    if (
      !v ||
      v.id !== expected.id ||
      v.frame !== expected.frame ||
      v.level !== level ||
      !single(v.geometry) ||
      !single(v.collision)
    )
      return;
    for (const m of [v.geometry[0], v.collision[0]]) {
      const obs = survey.read(m, rect);
      if (!obs || obs.faces.length !== obs.examined || !encloses(obs.faces, rect, upper, lower))
        return;
    }
    const draw = v.geometry[0],
      solid = v.collision[0];
    const raw =
      draw.positions.byteLength +
      draw.indices.byteLength +
      draw.normals.byteLength +
      solid.positions.byteLength +
      solid.indices.byteLength;
    bytes += raw;
    amounts.set(page, (amounts.get(page) ?? Infinity) + raw);
    area += ((rect.x1 - rect.x0) / L) * ((rect.z1 - rect.z0) / L);
  }
  const charges = [...amounts.values()];
  if (!q.current() || area !== pitch * q.reach * 2 || charges.some((n) => n > cap)) return;
  return {
    area,
    bytes,
    charges,
    faces: 8192 - survey.remaining,
    upper,
    lower,
    volume: area * thickness,
  };
}
