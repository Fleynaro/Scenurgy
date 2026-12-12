import { isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { VegetationTile } from "../vegetation/contract";
import { coverForms } from "../builders/ground/parts";
import type { CoverForm } from "../builders/ground/parts";
import { inMouth } from "./caves/survey";
import type { CaveSite } from "./caves/survey";
import type { LandscapeSampler } from "./sampler";
import {
  coverChoice,
  coverSurveyVersion,
  stationCount,
  stationPitch,
  stations,
} from "./ground-stations";

const W = surfaceCellMetres,
  R = 0.735; // ring safety margin above 0.731 m; below the 0.75 m slot inset
const words = 4 + 3 * stationCount;
const magic = 0x74475631; // domain + wire revision, never an authority token
type Triangles = {
  /** Cell-local XZ, frame Y in metres. */ readonly positions: Float32Array;
  /** Post-admission indices; may be cut at the gallery mouth. */ readonly indices:
    | Uint16Array
    | Uint32Array;
};
/** Source meshes have already passed the terrain and forest protocols. */
export interface CoverBank extends Triangles {
  readonly cell: SurfaceCell;
  /** Same clipped water that the viewer receives. */ readonly water?: Triangles;
  /** Cut aperture, including the dry entrance apron. */ readonly cave?: {
    readonly site: CaveSite;
  };
  /** Final retained trees, not speculative growth before the cut. */ readonly forest: VegetationTile;
}
/** One visual site. A station is not a rigid body or a World spawn. */
export interface CoverSite {
  /** Unique full distribution + owner + micro-quad key. */ readonly key: string;
  /** Source micro-quad; gaps are normal. */ readonly ordinal: number;
  /** Tile-local XZ metres; keep the integer frame origin separate. */ readonly x: number;
  readonly z: number;
  /** Signed frame height of the bank hit in millimetres. */ readonly heightMm: number;
  /** Owner-local triangle index after the cut. */ readonly face: number;
  /** Stable family, shared over all levels. */ readonly form: CoverForm;
  /** Tinting moisture signal, 0–255. */ readonly pigment: number;
  /** Uniform fixed-point size, denominator 224. */ readonly scale: number;
  /** Rotation about +Y in 1/65536 turns. */ readonly turn: number;
}
type Observe = (
  name: "nature.ground.survey" | "nature.ground.verify",
) => Pick<OperationObservation, "finish">;

/** @param list - Proposed inset centres. @param water - Actual clipped
 * triangles. A crossing water face lies in exactly one original four-metre
 * quad; use its centroid to find the only disc it can touch. Intersect
 * three inward half-planes expanded by the stock radius. At sharp corners
 * this conservatively suppresses a few plants rather than planting on a
 * wet sliver. No sampling at the centre is used to prove dryness. */
function removeWet(list: ReturnType<typeof stations>, water: Triangles) {
  const { positions: p, indices: t } = water;
  const edge = (a: number, b: number, x: number, z: number) => {
    const u = Number(p[a]),
      v = Number(p[a + 2]),
      dx = Number(p[b]) - u,
      dz = Number(p[b + 2]) - v;
    return (x - u) * dz - (z - v) * dx >= -R * Math.hypot(dx, dz);
  };
  for (let i = 0; i < t.length; i += 3) {
    const a = 3 * Number(t[i]),
      b = 3 * Number(t[i + 1]),
      c = 3 * Number(t[i + 2]);
    const k = quad(p, a, b, c);
    const q = list[k];
    if (q && edge(a, b, q.x, q.z) && edge(b, c, q.x, q.z) && edge(c, a, q.x, q.z))
      list[k] = undefined;
  }
}

/** @param p - Checked XYZ. @param a - First corner offset.
 * @param b - Second. @param c - Third. @returns Coarse source address.
 * The interior tessellates into pairs, the perimeter into metre fans.
 * Check locality before using the single-quad acceleration even if the
 * indices and vertex ranges were individually accepted. */
function quad(p: Float32Array, a: number, b: number, c: number) {
  const bin = (u: number, v: number, w: number) => {
    const i = Math.floor((u + v + w) / (3 * stationPitch));
    if (
      !(
        i >= 0 &&
        i < 16 &&
        Math.min(u, v, w) >= i * stationPitch &&
        Math.max(u, v, w) <= (i + 1) * stationPitch
      )
    )
      throw Error("Cross-quad cover face");
    return i;
  };
  return (
    bin(Number(p[a]), Number(p[b]), Number(p[c])) +
    16 * bin(Number(p[a + 2]), Number(p[b + 2]), Number(p[c + 2]))
  );
}

/** @param field - Independently pinned sampler. @param bank - Actual bank,
 * water, cave and final forest. @param expected - Optional transferred
 * ledger to validate against this bank. @param observe - One bounded span.
 * @returns Fixed 1,552-byte ledger and, only during local verification,
 * detached display entries. Cost is one face scan, at most 128 local soil
 * samples and 128 × 48 cheap tree exclusions, independent of travel. */
function survey(
  field: LandscapeSampler,
  bank: CoverBank,
  expected: Int32Array | undefined,
  observe?: Observe,
) {
  const span = observe?.(expected ? "nature.ground.verify" : "nature.ground.survey");
  const { cell, positions: p, indices: t, forest } = bank;
  let ok = false,
    accepted = 0;
  try {
    if (
      !isSurfaceCell(cell) ||
      forest.owner.x !== cell.x ||
      forest.owner.z !== cell.z ||
      forest.candidates.length > 48 ||
      p.length > 3 * 1024 ||
      t.length > 3 * 1024 ||
      t.length % 3 !== 0
    )
      throw Error("Invalid cover source");
    const ox = cell.x * W,
      oz = cell.z * W;
    if (field.distanceToPreserved(ox + W / 2, oz + W / 2) === 0)
      throw Error("Protected ground owner");
    const seed = Number.parseInt(field.digest.slice(8, 16), 16);
    const list = stations(seed, cell),
      sites: CoverSite[] = [],
      ledger = new Int32Array(words);
    ledger.set([magic, cell.x, cell.z, seed]);
    if (bank.water) removeWet(list, bank.water);
    for (let i = 0; i < t.length; i += 3) {
      const a = 3 * Number(t[i]),
        b = 3 * Number(t[i + 1]),
        c = 3 * Number(t[i + 2]);
      const k = quad(p, a, b, c);
      const s = list[k];
      if (!s) continue;
      // Barycentric XZ interpolation on the real upper surface, not an
      // analytic altitude or a nearest vertex. In a +Y winding the XZ
      // determinant with swapped factors is positive. Exact binary jitter
      // makes points on shared edges choose the first face deterministically.
      const ax = Number(p[a]),
        az = Number(p[a + 2]);
      const bx = Number(p[b]) - ax,
        bz = Number(p[b + 2]) - az,
        cx = Number(p[c]) - ax,
        cz = Number(p[c + 2]) - az;
      const det = bz * cx - bx * cz;
      if (!(det > 0)) throw Error("Invalid cover winding");
      const { x, z, ordinal, priority, offset } = s;
      const u = ((z - az) * cx - (x - ax) * cz) / det,
        v = ((x - ax) * bz - (z - az) * bx) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      list[k] = undefined;
      if (bank.cave && inMouth(bank.cave.site, x, z, R)) continue;
      const wx = ox + x,
        wz = oz + z;
      if (
        forest.candidates.some(
          (tree) => (tree.xM - wx) ** 2 + (tree.zM - wz) ** 2 <= (R + tree.radiusMm / 1000) ** 2,
        )
      )
        continue;
      const h = Number(p[a + 1]),
        dh = Number(p[b + 1]) - h,
        dv = Number(p[c + 1]) - h;
      const grade = Math.hypot(dv * bz - dh * cz, dh * cx - dv * bx) / det;
      if (grade > 1.1) continue;
      const choice = coverChoice(
        seed,
        priority,
        wx,
        wz,
        field.sample(Math.round(wx), Math.round(wz)),
        grade,
      );
      if (!choice) continue;
      const heightMm = Math.round(1000 * (h + u * dh + v * dv));
      if (!Number.isSafeInteger(heightMm) || Math.abs(heightMm) > 4000000)
        throw Error("Invalid cover root");
      const { form, pigment, scale } = choice;
      // Three 10-bit vertex addresses pin the actual support even if a
      // previous cut removed earlier faces and renumbered the face list.
      ledger[offset] = ordinal | (coverForms.indexOf(form) << 8) | (pigment << 16) | (scale << 24);
      ledger[offset + 1] = heightMm;
      ledger[offset + 2] = (a / 3) | ((b / 3) << 10) | ((c / 3) << 20);
      accepted++;
      if (expected)
        sites.push({
          ...choice,
          key: [field.digest, coverSurveyVersion, cell.x, cell.z, ordinal].join("/"),
          ordinal,
          x,
          z,
          heightMm,
          face: i / 3,
        });
    }
    if (expected && !ledger.every((v, i) => expected[i] === v))
      throw Error("Detached cover ledger");
    ok = true;
    return { ledger, sites };
  } finally {
    span?.finish(ok ? "ok" : "error", ok ? "Covered" : "Invalid", {
      "scenurgy.cover.count": accepted,
    });
  }
}

/** @param field - Pinned signed environment. @param bank - Final worker
 * surface including the mouth exclusion. @param observe - Span factory.
 * @returns One tight transferable ledger. Zero rows are known absences. */
export function coverLedger(field: LandscapeSampler, bank: CoverBank, observe?: Observe) {
  return survey(field, bank, undefined, observe).ledger;
}
/** @param value - Untrusted wire channel. @returns Whether the transfer
 * fits exactly one permitted typed-array allocation, even for barren cells. */
export function isCoverLedger(value: unknown): value is Int32Array {
  return (
    value instanceof Int32Array &&
    value.buffer instanceof ArrayBuffer &&
    value.length === words &&
    value.buffer.byteLength === value.byteLength
  );
}
/** @param value - Transferred worker ledger. @param field - Bound sampler.
 * @param bank - Decoded surfaces and final tree owners. @param observe -
 * Span factory. @returns Only measured, surviving signed sites. */
export function readCover(
  value: unknown,
  field: LandscapeSampler,
  bank: CoverBank,
  observe?: Observe,
): readonly CoverSite[] {
  if (!isCoverLedger(value)) throw Error("Invalid signed cover allocation");
  return survey(field, bank, value, observe).sites;
}
