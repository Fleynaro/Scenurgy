import { type ContourField, contourLift } from "./contour";
import { natureOutcrop } from "./nature";
import { bankBed } from "./bank-mineral";
import { habitatFinish, type CrownSector } from "@scenurgy/nature-pack/landscape";
import type { Cell, SitePlan, SiteTile } from "../../site/model";
import type { SiteGroundProvider } from "../../site/relief";
import { plant, type SitePlant } from "./plant";
import { metres } from "./terrain-surface";
import { mix, noise, type Stock } from "./stream";
import { turned } from "./solids";

/** @param t - Centre station with resolved clearings. @param wet - Climate weight.
 * @param heat - Temperature including alpine cooling. @param choice - One private draw.
 * @returns A compatible growth habit. A hard forest measurement beats climate,
 * but dry heath and cold shoulders favour stunted trees and coppice. */
function habit(t: SiteTile, wet: number, heat: number, choice: number): SitePlant["form"] {
  // A sparse forest and an exposed heath acquire a discontinuous shrub edge.
  const shrub = Math.max(
    0.04,
    (0.45 - t.vegetation) * 0.64,
    (0.23 - heat) * 1.2,
    (0.29 - wet) * 0.97,
  );
  if (choice < shrub) return "shrub";
  // Map the residual draw into a continuous deciduous/conifer mixture,
  // without a hard latitude row where every species changes at once.
  const pine = Math.min(0.92, Math.max(0.08, 1 - 0.92 * heat - 0.19 * wet));
  const u = (choice - shrub) / (1 - shrub);
  if (u < pine) return u < pine * 0.53 ? "spruce" : "fir";
  return (u - pine) / (1 - pine) < 0.65 ? "oak" : "birch";
}

/** @param s - Ground frame; local centres are small even for distant signed stations.
 * @param p - Survey or local block including the one-station contact halo.
 * @param x - Local column. @param z - Local row. @param t - Verified cover and access.
 * @param key - Signed station address used for randomness and visible component names.
 * @param elevation - Height on the exact piecewise-affine land triangles, not bilinear noise.
 * @param finish - Immutable plant edition shared by retained and signed draws.
 * @param contours - Absolute dry support law in this same local frame.
 * @param crownFit - Response strength applied to the actual upslope rise around the collar.
 * @param crownFan - Optional shape of the local directional ground stencil.
 * @param rockBurial - Optional fraction below grade per dry Nature shell.
 * @param bladeSeat - Optional off-axis grass anchoring on known soil.
 * @param bankSeat - Optional dry chord measurement under a clipped bank.
 * Never redraw protected pads: placement has already removed their woody/stone demand.
 * Only a measured dry station may own a plant. Every root stays inside that station,
 * so no block can paint a tree into an unloaded neighbour's road or house. */
export function woodland(
  s: Stock,
  p: SitePlan,
  x: number,
  z: number,
  t: SiteTile,
  key: Cell,
  elevation: (p: SitePlan, x: number, z: number) => number,
  finish: NonNullable<SiteGroundProvider["finish"]>,
  contours?: ContourField,
  crownFit?: number,
  crownFan?: SiteGroundProvider["crownFan"],
  rockBurial?: number,
  bladeSeat?: SiteGroundProvider["bladeSeat"],
  bankSeat?: SiteGroundProvider["bankSeat"],
): void {
  if (t.water || t.road || t.bridge || t.excluded || (!t.vegetation && !t.rock)) return;
  const pitch = p.cellSize;
  const f = habitatFinish(p.seed, key[0], key[1], pitch, t.y);
  const draw = (lane: number) => noise(f.key, lane, 1);
  let anchored = false,
    protectedBed = false;
  // A shore or road cut refines the base triangle and can change its internal
  // height. In those quads seat exactly on the preserved dry station instead.
  // This includes the defining half-cell rim between a survey and its frontier.
  for (let j = z - 1; j <= z + 1; j++) {
    for (let i = x - 1; i <= x + 1; i++) {
      const near =
        i < 0 || j < 0 || i >= p.size || j >= p.size ? undefined : p.tiles[i + j * p.size];
      if (!near || near.water || near.road || near.bridge) anchored = true;
      // Pads and cave aprons have cleared cover even on apparently dry land.
      if (rockBurial && near && (near.excluded || (!near.vegetation && !near.rock)))
        protectedBed = true;
    }
  }
  // Largest crown uses 0.408 pitch. A jitter of at most 0.069 per axis
  // leaves clearance to each side even after yaw. No hidden grid with a
  // different origin or separate terrain-height approximation is involved.
  const centre = (v: number, lane: number, jitter: number) =>
    anchored ? v : v + (2 * draw(lane) - 1) * jitter;
  const grade = (a: number, b: number) =>
    elevation(p, a, b) + (contours ? contourLift(contours, a, b) : 0);
  const root = (lane: number, jitter: number) => {
    const a = centre(x, lane, jitter);
    const b = centre(z, lane + 1, jitter);
    return s.child(
      [metres(a, p), anchored ? t.y : grade(a, b), metres(b, p)],
      draw(lane + 2) * Math.PI * 2,
    );
  };
  const tier = s.fine ? 1 : 2;
  if (t.vegetation > 0 && draw(4) < 0.85 * t.vegetation) {
    const form = habit(t, f.moisture, f.temperature, draw(7));
    const shrub = form === "shrub";
    // Height adapts to the authored spatial scale; radius and jitter remain
    // within the station for all pitches. Open-grown oaks have a lower leader.
    const height = shrub
      ? Math.min(1.7, pitch * 0.73) * (0.78 + 0.22 * draw(9))
      : Math.min(pitch * 2.35, 10.6) * (form === "oak" ? 0.67 : 0.79) * (0.8 + 0.46 * draw(9));
    const radius = Math.min(pitch * (0.29 + 0.118 * draw(10)), height * (shrub ? 0.78 : 0.5));
    const stem = root(11, 0.069);
    let rise = 0,
      sector: CrownSector | undefined;
    // Only an uninterrupted dry stencil may redirect low woody growth.
    // Neither anchored/clipped banks nor bare collars grant a bearing.
    const brush = crownFan === "sectors/v2" && !protectedBed && !anchored;
    if (crownFit && (!shrub || brush)) {
      // Bound the uphill pressure with a square around the unadapted disc.
      // On an uncut slope, affine facets can peak at the summit, a corner,
      // or where an incident axis or either fan diagonal meets the square.
      // Sampling the jittered axes alone misses sharp ridge summits.
      const a = centre(x, 11, 0.069),
        b = centre(z, 12, 0.069),
        reach = radius / pitch;
      let high = t.y;
      for (let i = -1; i <= 1; i += 2) {
        high = Math.max(high, grade(a + i * reach, z), grade(x, b + i * reach));
        for (let j = -1; j <= 1; j += 2) {
          const d = reach + Math.min(i * (a - x), j * (b - z));
          high = Math.max(high, grade(a + i * reach, b + j * reach), grade(x + i * d, z + j * d));
        }
      }
      // Radius plus jitter is below half a station. Even on a shore the
      // reservation and the one-owner cover decision stay inside the cell.
      rise = Math.max(0, high - stem.origin[1]) * crownFit;
      if (crownFan && !anchored && rise > 0) {
        // Inside a half-station square every incident dry profile is
        // piecewise affine. A centre and eight offsets represent all planes,
        // including an unsplit diagonal (two sectors then agree exactly).
        const edges: number[] = [];
        for (let j = -1; j <= 1; ++j)
          for (let i = -1; i <= 1; ++i)
            edges.push(((grade(x + i / 2, z + j / 2) - t.y) * 2) / pitch);
        sector = {
          edges,
          x: (a - x) * pitch,
          z: (b - z) * pitch,
          above: t.y - stem.origin[1],
          gain: crownFit,
        };
      }
    }
    plant(stem, { at: key, form, height, radius, seed: f.key }, tier, finish, rise, sector);
    return;
  }
  if (t.rock > 0 && draw(14) < t.rock * 0.72) {
    // Eroded ridgeline outcrops have a buried foot, a tilted shoulder and
    // a lighter exposed face. A narrow summit avoids a cap singularity.
    const w = pitch * (0.16 + 0.13 * draw(15)),
      h = w * (0.57 + draw(16));
    if (finish === "woodland/v3" || finish === "woodland/v4" || finish === "woodland/v5") {
      // The installed dry fan is suppressed on signed half-quad crossings.
      // Keep the entire original cluster there. Anchored shore stations can
      // qualify only with a separate measurement of the clipped dry facets.
      const mid = (p.size - 1) / 2;
      const bed =
        rockBurial && crownFan && !anchored && !protectedBed
          ? {
              burial: rockBurial,
              grade: (u: number, v: number) => grade(u / pitch + mid, v / pitch + mid),
            }
          : bankSeat && rockBurial && crownFan && anchored
            ? bankBed(p, x, z, key, finish, w, rockBurial)
            : undefined;
      natureOutcrop(root(17, 0.08), "outcrop:" + key.join(":") + ":", f.key, w, h, bed);
      return;
    }
    turned(
      root(17, 0.08),
      "outcrop:" + key.join(":"),
      "stone",
      mix(0x655e53, 0x9f9b8c, f.patch),
      [0, 0, 0],
      [
        { y: -h * 0.21, x: w * 0.75, z: w * 0.64 },
        { y: h * 0.29, x: w, z: w * 0.74 },
        ...(s.fine ? [{ y: h * 0.64, x: w * 0.77, z: w * 0.62, dx: w * 0.085 }] : []),
        { y: h * 0.85, x: w * 0.32, z: w * 0.35, dx: w * 0.18 },
      ],
      s.fine ? 7 : 5,
      f.key,
      0.34,
    );
    return;
  }
  // No broad opaque cards. A rooted tuft only exists on a non-empty patch;
  // pickable blades do not occlude sight queries or become collision posts.
  if (!t.vegetation || draw(26) > Math.min(1, 0.12 + t.vegetation * 1.35)) return;
  const height = Math.min(0.54, pitch * 0.28) * (0.63 + draw(27) * 0.37);
  const radius = Math.min(0.25 * pitch, height * 0.89);
  // A blade's base is offset even after planting the clump. Take its
  // bearing on the original fan. The dry fluting can only start beyond
  // .372 pitch on one axis; never extrapolate that fan into a recess.
  const mid = (p.size - 1) / 2;
  const soil =
    bladeSeat && crownFan && !anchored && !protectedBed
      ? (u: number, v: number) => {
          const a = u / pitch + mid,
            b = v / pitch + mid;
          return Math.max(Math.abs(a - x), Math.abs(b - z)) <= 0.37 ? grade(a, b) : undefined;
        }
      : undefined;
  plant(
    root(28, 0.2),
    { at: key, form: "tuft", height, radius, seed: f.key },
    tier,
    finish,
    0,
    undefined,
    soil,
  );
}
