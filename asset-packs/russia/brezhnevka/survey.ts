import { lining, occupy } from "./interior";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { Elevation } from "../elevation";
import type { Brezhnevka } from "./parameters";
import { opening, condenser, type Bay } from "./facade";
import { loggia } from "./loggia";
import { crown } from "./crown";
import { entrance } from "./entrance";
import { landingOrder, landingOpening, type LandingOrder } from "./landing";
import { liftEntryFace, liftSection, liftSectionWidth } from "./site";

/** Interior stock begins 3 m under each long wall datum. This covers even a
 * full 2.1 m loggia plus the 225 mm reveal without reaching through its pane.
 * Front and back charts always leave at least 4 m of real core stock. */
const shellInner = -3;

/** @param e - Entrance or yard chart. @param p - Admitted component choices.
 * @param owner - Stable section name. @param x - Section axis in chart space.
 * @param width - Room for the two wings and central stair. @param front - Entry face.
 * @param landing - Construction appointed to the entrance-elevation stair landings.
 * @param top - Roof bearing. @param streetRelief - Compact local facade or normal geometry.
 * The opposite chart rotates 180°, preserving
 * outward depth and the visible quad ordering of the common pane projector. */
function elevation(
  e: Elevation,
  p: Brezhnevka,
  owner: string,
  x: number,
  width: number,
  front: boolean,
  top: number,
  landing: LandingOrder,
  streetRelief: boolean,
) {
  const { d } = e,
    side = owner + (front ? ".front" : ".rear"),
    h = p.storeyHeight;
  const inner = p.interior ? -lining(p,front) : shellInner;
  const retail = front && p.annexDepth > 0;
  // Limit work before the draft allocates meshes. Wrap a whole low storey
  // or skip it; sporadic omissions along one pristine precast frontage look
  // like a geometry glitch. Recessed loggias need no duplicate facade cut.
  const streetBands = streetRelief && front ? Math.min(2, Math.floor(12 / (p.sections * 2 * p.bays))) : 0;
  const ground = front ? liftEntryFace(p) : 0;
  d.group(side, "Elevation", e.at(x, p.plinth), owner);
  if (front) entrance(e, p, side, x, ground, inner);
  if (retail) {
    // A shop extension occupies only the entrance storey, never swallowing
    // upper apartments. Continuity of its plinth is independent of bay spacing.
    const z = p.annexDepth;
    e.box(
      side,
      side + ".podium",
      "Foundation",
      "stone",
      x,
      p.plinth / 2,
      z / 2,
      width,
      p.plinth,
      z,
      true,
    );
    e.box(
      side,
      side + ".eaves",
      "Canopy",
      "floor",
      x,
      p.plinth + h - 0.11,
      (z + p.awning) / 2,
      width,
      0.22,
      z + p.awning,
    );
    e.box(
      side,
      side + ".fascia",
      "CanopyTrim",
      "dark",
      x,
      p.plinth + h - 0.122,
      z + p.awning,
      width,
      0.24,
      0.091,
    );
  }
  const core = side + ".core",
    z = front ? p.coreStep : 0;
  d.group(core, "StairTowerBay", e.at(x, p.plinth, z), side);
  for (let j = front ? 1 : 0; j < p.floors; j++) {
    const id = core + ".floor" + String(j + 1);
    const bay: Bay = {
      owner: core,
      id,
      role: front ? "plaster" : "wall",
      u: x,
      y: p.plinth + j * h,
      w: p.coreWidth,
      face: z,
      inner,
      kind: front ? "stair" : "window",
    };
    if (front && landing !== "legacy") landingOpening(e, p, bay, landing);
    else opening(e, p, bay);
  }
  if (front && p.coreStep > 0 && !retail)
    e.box(
      core,
      core + ".base",
      "Foundation",
      "stone",
      x,
      p.plinth / 2,
      z / 2,
      p.coreWidth,
      p.plinth,
      z,
    );
  for (const sign of [-1, 1]) {
    const band = core + (sign === 1 ? ".right" : ".left");
    const start = p.plinth + (front ? h : 0);
    if (front && p.coreStripe > 0)
      e.box(
        core,
        band + ".band",
        "BeltCourse",
        "accent",
        x + (sign * (p.coreWidth - p.coreStripe)) / 2,
        (top + start) / 2,
        z + 0.027,
        p.coreStripe,
        top - start,
        0.06,
      );
    if (front && d.level !== 2 && (sign === 1 ? p.pipes > 1 : p.pipes > 0)) {
      const u = x + sign * (p.coreWidth / 2 - 0.083),
        offset = z + 0.12;
      e.box(
        core,
        band + ".pipe",
        "Drainpipe",
        "metal",
        u,
        (top + start) / 2,
        offset,
        0.113,
        top - start,
        0.106,
      );
      if (!d.level)
        for (let k = 1; k < p.floors; k++)
          e.box(
            core,
            band + ".clip" + String(k),
            "PipeClip",
            "rail",
            u,
            p.plinth + k * h + 0.37,
            z + 0.082,
            0.149,
            0.038,
            0.211,
          );
    }
    for (let k = 0; k < p.bays; k++) {
      const w = p.bayWidth,
        u = x + sign * (p.coreWidth / 2 + (k + 0.5) * w);
      const id = side + (sign === 1 ? ".right" : ".left") + String(k + 1);
      const phase = (p.phase + (front ? 0 : p.backShift)) % p.stride;
      const onGrid = (k + p.stride - phase) % p.stride < p.run;
      const stack = onGrid && d.random(id + ".stack") < (front ? p.frontRate : p.backRate);
      const relief = k >= p.bays - p.shoulderBays ? p.shoulder : 0;
      d.group(id, "ResidentialBay", e.at(u, p.plinth, relief), side);
      if (relief && !retail)
        e.box(
          id,
          id + ".base",
          "Foundation",
          "stone",
          u,
          p.plinth / 2,
          relief / 2,
          w,
          p.plinth,
          relief,
        );
      if (!retail && !d.level && d.random(id + ".vent") < p.basementVents) {
        e.box(
          id,
          id + ".vent",
          "FoundationVent",
          "rail",
          u,
          0.52 * p.plinth,
          relief + 0.026,
          0.62,
          p.plinth * 0.36,
          0.058,
        );
        for (let i = -2; i <= 2; i++)
          e.box(
            id,
            id + ".vent.bars",
            "Louvre",
            "metal",
            u + i * 0.103,
            0.52 * p.plinth,
            relief + 0.057,
            0.013,
            p.plinth * 0.37,
            0.017,
          );
      }
      for (let j = 0; j < p.floors; j++) {
        const shop = retail && !j,
          recess = stack && !shop && j + 1 >= p.firstFloor;
        const name = id + ".floor" + String(j + 1);
        // The inset changes the actual wall plane. Only the remainder of a
        // balcony projects out; increasing depth does not move the whole block.
        const y = p.plinth + j * h,
          face = shop ? p.annexDepth : relief - (recess ? p.inset * p.balconyDepth : 0);
        const b: Bay = {
          owner: id,
          id: name,
          role: "wall",
          u,
          y,
          w,
          face,
          // Retail glazing encloses the extension itself. Only the closed
          // shell keeps stock back to the common datum behind a display.
          inner: p.interior && shop ? face - 0.29 : inner,
          kind: shop ? "shop" : recess ? "balcony" : "window",
        };
        // At pedestrian range only the first two non-enclosed storeys need
        // physical reveals. Solids/colliders and the city roof silhouette
        // remain from exactly the same Far survey.
        opening(e, p, b, j < streetBands && !recess);
        if (recess) loggia(e, p, b, j === p.floors - 1);
        else if (!shop) {
          condenser(e, p, b);
          if (p.colourBands && (j + 1) % p.colourBands === 0)
            e.box(
              id,
              name + ".belt",
              "BeltCourse",
              "accent",
              u,
              y + p.bandHeight / 2 + 0.041,
              face + 0.014,
              w - 0.012,
              p.bandHeight,
              0.04,
            );
        }
      }
      if (stack && p.ribDepth && p.firstFloor <= p.floors) {
        // Tall fins bound individual stacks independently of the guard colour,
        // stair setback and apartment enclosure. Stop at the retail roof when
        // that storey is present, otherwise run all the way to the pedestal.
        const foot = p.plinth + (retail ? h : 0),
          head = top + p.attic + 0.19;
        const out = relief + p.ribDepth;
        const back = relief - p.inset * p.balconyDepth - 0.08;
        e.box(
          id,
          id + ".rib",
          "WallPier",
          "wall",
          u + (sign * (w - p.ribWidth)) / 2,
          (foot + head) / 2,
          (out + back) / 2,
          p.ribWidth,
          head - foot,
          out - back,
        );
      }
      // Projected bays have their own head and sill. Without these short
      // closures an oblique view down the roof would expose a triangular gap.
      if (relief)
        e.box(id, id + ".crown", "RoofDeck", "wall", u, top + 0.095, relief / 2, w, 0.19, relief);
    }
  }
  // Cap a projecting stair and retain its orientation at every level.
  if (z > 0)
    e.box(
      core,
      core + ".crown",
      "RoofDeck",
      "plaster",
      x,
      top + 0.095,
      z / 2,
      p.coreWidth,
      0.19,
      z,
    );
}

/** @param e - End frame. @param p - Window disposition. @param owner - Section ID.
 * @param x - Stair section depth datum in the end chart.
 * A true blank end, asymmetric slit, or paired opening line is independent
 * of the front bay pitch. The end panel cladding never covers a shop window. */
function endWall(e: Elevation, p: Brezhnevka, owner: string, x: number) {
  const id = owner + (e.nx > 0 ? ".east" : ".west"),
    n = Math.max(p.jointColumns, p.endLights, 1);
  const w = p.depth / n,
    k = Math.round((n - p.endLights) * (0.5 + 0.5 * p.endShift));
  e.d.group(id, "EndWall", e.at(x, p.plinth), owner);
  // The reveal depth fits entirely outside the side edge of the occupied core.
  e.box(id, id + ".base", "Foundation", "stone", x, p.plinth / 2, 0.158, p.depth, p.plinth, 0.316);
  for (let j = 0; j < p.floors; j++)
    for (let i = 0; i < n; i++) {
      const u = x + w * (i + 0.5 - n / 2),
        y = p.plinth + j * p.storeyHeight;
      const lit = i >= k && i < k + p.endLights;
      opening(e, p, {
        owner: id,
        id: id + ".c" + String(i) + ".floor" + String(j + 1),
        role: "beam",
        u,
        y,
        w,
        face: 0.316,
        inner: 0,
        kind: lit ? "end" : "blank",
      });
    }
  const h = p.floors * p.storeyHeight;
  if (p.endBelt)
    for (const s of [-1, 1]) {
      // Fit a return to the remaining masonry, never through an end opening.
      const edge = s < 0 ? k === 0 : k + p.endLights === n;
      const cap = edge && p.endLights ? Math.max(0.15, (w - p.opening) / 2 - 0.045) : p.endBelt;
      const width = Math.min(p.endBelt, cap);
      e.box(
        id,
        id + ".trim" + String(s),
        "CornerPost",
        "wall",
        x + (s * (p.depth - width)) / 2,
        p.plinth + h / 2,
        0.332,
        width,
        h,
        0.051,
      );
    }
  e.box(id, id + ".header", "Coping", "beam", x, p.plinth + h + 0.095, 0.158, p.depth, 0.19, 0.316);
}

/** @param p - One decoded parameter vector. @param seed - Variation key.
 * @param level - Geometry tier only; material detail belongs to the renderer.
 * @param interactive - Enable child-owned moving mechanisms for Models.
 * @param signal - Worker cancellation polled before each section.
 * @param streetRelief - Opt-in normal stock with compact local facade cuts.
 * @returns Grade-supported shell or occupied stair sections with measured portals. */
export function surveyBrezhnevka(
  p: Brezhnevka,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  streetRelief = false,
): BuildingSurvey {
  if (!Number.isInteger(level) || level < 0 || level > 2)
    throw RangeError("Unknown Brezhnevka LOD");
  const d = new Draft(level, seed, interactive);
  const landing = landingOrder(d, p);
  const width = liftSectionWidth(p),
    height = p.floors * p.storeyHeight,
    top = p.plinth + height;
  const bearings: BuildingSurvey["bearings"][number][] = [];
  const entries: BuildingSurvey["entries"][number][] = [];
  for (let i = 0; i < p.sections; i++) {
    signal?.throwIfAborted();
    const id = "section" + String(i + 1),
      { x, z } = liftSection(p, i, width);
    d.group(id, "ResidentialSection", [x, 0, z], "building");
    d.box(
      id + ".foundation",
      "Foundation",
      "stone",
      [x, p.plinth / 2, z],
      [width, p.plinth, p.depth],
      { parent: id, solid: true },
    );
    if (!p.interior) d.box(
      id + ".core",
      "ExteriorWall",
      "wall",
      [x, p.plinth + height / 2, z],
      [width, height, p.depth + 2 * shellInner],
      { parent: id },
    );
    // The closed shell alone needs an occupied proxy.
    if (!p.interior) bearings.push({ id, center: [x, p.plinth + height / 2, z], size: [width, height, p.depth] });
    for (const s of [1, -1])
      elevation(
        new Elevation(d, s === 1 ? 0 : Math.PI, p.depth / 2 + s * z),
        p,
        id,
        s * x,
        width,
        s === 1,
        top,
        landing,
        streetRelief,
      );
    if (i === 0) endWall(new Elevation(d, -Math.PI / 2, width / 2 - x), p, id, z);
    if (i === p.sections - 1) endWall(new Elevation(d, Math.PI / 2, width / 2 + x), p, id, -z);
    crown(d, p, id, x, z, width, top);
    if(p.interior) entries.push(occupy(d,p,i));
  }
  return { d, bearings, entries, area: p.sections * width * p.depth * p.floors };
}
