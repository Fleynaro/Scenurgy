import { castPanelMould } from "../fence/precast";
import { addLaydown } from "./laydown";
import type { Assembly } from "../construction/assembly";
import type { V } from "../construction/frame";
import { range, stockChoice, toggle, type Values } from "../construction/inputs";
import { blank } from "../construction/roadside";
import type { Stock } from "../construction/surface";

/** Independent site dimensions, not a style preset or a seeded layout exception. */
export const serviceControls = {
  campus: toggle("Enclosed service campus", false),
  serviceSide: range("Service wing side (−1 left / +1 right)", 1, -1, 1, 2, "", "Site"),
  serviceSpan: range("Service wing beyond shed", 32, 25, 40, 0.5, "m", "Site"),
  gateStation: range("Service gate longitudinal station", -10.5, -13, -8, 0.1, "m", "Site"),
  fenceStock: stockChoice("Perimeter panels", "steel", "precast"),
  panelRelief: range("Cast fence relief depth", 0.045, 0, 0.055, 0.005, "m", "Site"),
  laydownFill: range("Outdoor track stock coverage", 0.82, 0, 1, 0.01, "", "Site"),
  servicePitch: range("Workshop roof pitch", 0.2, 0.08, 0.32, 0.01, "", "Site"),
};

type Site = Values<typeof serviceControls> & {
  /** Native shed width/depth, in metres; the rail apron stays at −depth/2. */
  readonly width: number;
  readonly depth: number;
  /** Height of pavement bedding below the installation datum (metres). */
  readonly foundation: number;
  /** Running track separation (metres). */
  readonly spacing: number;
};
type Survey = {
  /** Signed local X of the extension. Draw in positive U and reflect once. */
  readonly side: number;
  /** Front/rear stations and side hall edge, in metres. */
  readonly front: number;
  readonly back: number;
  readonly hall: number;
  /** Far U of the extended lot. */
  readonly edge: number;
  /** Effective longitudinal road mouth (metres). */
  readonly gate: number;
};

const pavementY = 0.018; // Match the native rails' existing concrete apron; no kerb at the join.
const vehicleHalf = 3.8; // 6.4 m approach lane plus 0.6 m clearance at either jamb.
const thresholdLength = 1.35; // Gentle 1.33% grade up from the existing asphalt datum.
const fenceInset = 0.15; // Half of the widest fence foot; never project beyond the survey.
const fencePier = 0.09; // Gate jamb half-depth; measured opening excludes structural supports.
const capLip = 0.016; // Fence caps overhang each side of the jamb by 16 mm.
const frontInset = fencePier + capLip + 0.002; // 2 mm between the outer cap and the lot datum.

/** @param p - Checked native site controls.
 * @returns A shared plan in asset-local metres. A short catalogue shed shifts
 * the road opening far enough from the front corner to fit both jambs. Standard
 * 34 m city sheds admit the entire input gate range without moving it. */
function survey(p: Site): Survey {
  const hall = p.width / 2;
  const front = -p.depth / 2;
  return {
    side: p.serviceSide,
    front,
    back: -front,
    hall,
    edge: hall + p.serviceSpan,
    gate: Math.max(p.gateStation, front + vehicleHalf + fencePier + frontInset),
  };
}

/** @param s - Mirrored survey. @param u - Service-side transverse offset.
 * @param y - Elevation. @param z - Longitudinal station. @returns Asset XYZ metres. */
const point = (s: Survey, u: number, y: number, z: number): V => [s.side * u, y, z];

/** @param w - Asset assembly. @param p - Vertical bedding control.
 * @param s - Survey. @param id - Stable paving occurrence. @param finish - Surface stock.
 * @param u0 - Near edge. @param u1 - Far edge. @param z0 - Front edge. @param z1 - Back edge.
 * Every adjacent rectangle has an exact flat edge at the same elevation, rather
 * than the rounded edges of a box. The site terrain remains visible between these strips. */
function slab(
  w: Assembly,
  p: Site,
  s: Survey,
  id: string,
  finish: Stock,
  u0: number,
  u1: number,
  z0: number,
  z1: number,
) {
  w.plate(
    "campus.paving",
    "floor",
    id,
    finish,
    point(s, (u0 + u1) / 2, (pavementY - p.foundation) / 2, (z0 + z1) / 2),
    [u1 - u0, pavementY + p.foundation, z1 - z0],
    blank.rectangle,
  );
}

/** @param w - Compound perimeter. @param p - Fence panel stock and foundation.
 * @param s - Mirrored survey. Rail and road approaches are open cuts in the
 * actual spine, not painted decals behind a collision wall. */
function perimeter(w: Assembly, p: Site, s: Survey) {
  const precast = p.fenceStock === "precast";
  const height = precast ? 1.86 : 2.06; // Typical enclosed service yard height rather than a tall wall.
  const gateU = s.edge - fenceInset,
    farZ = s.back - fenceInset,
    roadZ = s.gate;
  const frontZ = s.front + frontInset,
    nearU = -s.hall + fenceInset;
  // Allow the same 1.45 m side envelope at the actual hall portal, with
  // a further 15 cm free of the open entrance posts' inner faces.
  const railClear = p.spacing / 2 + 1.6;
  const enclosed = 2 * (s.edge + s.hall + s.back - s.front) - 2 * (railClear + vehicleHalf);
  // Preserve the city-sized module unchanged through 190 m of fence.
  // For large bespoke lots, grow the ornamental rib pitch with the square
  // of the perimeter ratio: ~300 m gets two substantial folded ribs per
  // standard bay instead of five. Width, interfaces, panels and posts
  // stay exact, and the most detailed hall still fits the 50k Mesh lease.
  const foldPitch = 0.54 * Math.max(1, (enclosed / 190) ** 2);
  const castJoints = enclosed > 270 ? [0.5] : [0.34, 0.68];
  const posts: Array<readonly [number, number]> = [];

  /** @param id - Fence run. @param u - Column position. @param z - Column station.
   * @param gate - Larger gate pillar, always owning the actual foundation. */
  function post(id: string, u: number, z: number, gate = false) {
    // The gate can begin at a corner. An existing pier can support the
    // intersecting panel without a second almost coincident metal/stone post.
    if (posts.some(([x, station]) => Math.hypot(u - x, z - station) < 0.12)) return;
    posts.push([u, z]);
    const postHeight = height + (gate ? 0.27 : 0.12);
    const size = gate ? fencePier * 2 : 0.13;
    w.box(
      "campus.fence",
      "post",
      id,
      precast && !gate ? "concrete" : "trim",
      point(s, u, (postHeight - p.foundation) / 2, z),
      [size, postHeight + p.foundation, size],
    );
    w.box(
      "campus.fence",
      "cap",
      id,
      "metal",
      point(s, u, postHeight + 0.026, z),
      [size + 2 * capLip, 0.062, size + 2 * capLip],
      { last: 1 },
    );
  }

  /** @param id - Named installed fence run. @param u0 - Start U. @param z0 - Start Z.
   * @param u1 - End U. @param z1 - End Z. Divide into equal span panels so
   * corner posts meet the last section rather than leaving a sliver of stock.
   * Gate pillars are placed first and own any coincident endpoint. */
  function run(id: string, u0: number, z0: number, u1: number, z1: number) {
    const du = u1 - u0,
      dz = z1 - z0,
      length = Math.hypot(du, dz);
    if (length < 0.001) return;
    const bays = Math.ceil(length / (precast ? 2.65 : 3.1));
    const span = length / bays,
      alongZ = du === 0;
    const dims = (len: number, h: number, t: number): V => (alongZ ? [t, h, len] : [len, h, t]);
    const sample = (t: number, y: number) => point(s, u0 + du * t, y, z0 + dz * t);
    for (let i = 0; i <= bays; i++) post(id + "." + i, u0 + (du * i) / bays, z0 + (dz * i) / bays);
    // Tiny returns near a gate are only a pair of meeting posts.
    if (span < 0.23) return;
    const panelLength = span - 0.07; // Panels overlap the square intermediate posts by 30 mm.
    for (let i = 0; i < bays; i++) {
      const group = "campus.fence." + id + "." + i,
        t = (i + 0.5) / bays;
      const bottom = precast ? 0.09 : 0.17;
      const streetFace = (id.startsWith("road.") || id.startsWith("rail.")) && p.panelRelief > 0 && panelLength > 1.24;
      w.box(
        group,
        "shield",
        "panel",
        precast ? (streetFace ? "joint" : "concrete") : "metal",
        sample(t, (height + bottom) / 2),
        dims(panelLength, height - bottom, precast ? 0.095 : 0.048),
      );
      w.box(
        group,
        "rail",
        "cap",
        "trim",
        sample(t, height - 0.035),
        dims(panelLength, 0.067, 0.115),
      );
      if (precast) {
        // Front and side returns face the rail/street approaches. Rear service walls
        // keep the plain shuttered finish; narrow jambs cannot fit a full mould.
        if (streetFace) {
          // Recesses expose weather-darkened concrete, never a texture of the pattern.
          // Cast only the outward face: the formwork back of a real panel is flat.
          const cols = enclosed < 250 && panelLength >= 2.12 ? 3 : 2;
          const rows = enclosed < 250 ? 2 : 1;
          const pitch = (panelLength - 0.18) / cols, fieldHeight = (height - bottom - 0.28) / rows;
          const normal = (x: number, y: number, n: number): V => {
            const pos = sample(t + x / length, y);
            return [pos[0] - dz / length * n, pos[1], pos[2] + s.side * du / length * n];
          };
          for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) {
            const along = (col - (cols - 1) / 2) * pitch;
            const y = bottom + 0.14 + (row + 0.5) * fieldHeight;
            castPanelMould(w, { panelThickness: 0.095, panelRelief: p.panelRelief, seed: i },
              group, -s.side, along, y, pitch, fieldHeight, col + "." + row, normal, 0);
          }
          continue;
        }
        // Plain cast sections have exposed horizontal construction joints.
        for (const fraction of castJoints)
          w.box(
            group,
            "liner",
            String(fraction),
            "joint",
            sample(t, bottom + (height - bottom) * fraction),
            dims(panelLength, 0.045, 0.109),
            { last: 1 },
          );
      } else {
        const ribs = Math.floor(panelLength / foldPitch); // Folded galvanised reinforcement, not separate panels.
        for (let j = 1; j <= ribs; j++) {
          const offset = (panelLength * (j / (ribs + 1) - 0.5)) / length;
          w.box(
            group,
            "rib",
            String(j),
            "trim",
            sample(t + offset, (height + bottom) / 2),
            dims(0.048, height - bottom - 0.06, 0.078),
            { last: 0 },
          );
        }
      }
    }
  }

  const roadLo = roadZ - vehicleHalf - fencePier,
    roadHi = roadZ + vehicleHalf + fencePier;
  post("road.first", gateU, roadLo, true);
  post("road.last", gateU, roadHi, true);
  for (const sign of [-1, 1])
    post("rail." + (sign < 0 ? "first" : "last"), sign * (railClear + fencePier), frontZ, true);
  run("road.approach", gateU, frontZ, gateU, roadLo);
  run("road.return", gateU, roadHi, gateU, farZ);
  run("rear", nearU, farZ, gateU, farZ);
  run("hall.flank", nearU, frontZ, nearU, farZ);
  run("rail.hall", nearU, frontZ, -railClear - fencePier, frontZ);
  run("rail.wing", railClear + fencePier, frontZ, gateU, frontZ);
  // A floor guide behind the taller jamb, entirely on the return side.
  // This depicts a static fully parked sliding leaf, not a claimed actuator.
  const track = Math.min(vehicleHalf * 2 + 0.35, farZ - roadHi - 0.25);
  w.box(
    "campus.road_gate",
    "shield",
    "stowed",
    "trim",
    point(s, gateU - 0.21, 0.96, roadHi + track / 2 + 0.03),
    [0.1, 1.72, track],
  );
  w.box(
    "campus.road_gate",
    "rail",
    "guide",
    "metal",
    point(s, gateU - 0.21, 0.105, roadHi + track / 2 + 0.03),
    [0.15, 0.1, track + 0.05],
    { last: 1 },
  );
  for (const [id, z] of [
    ["first", roadLo],
    ["last", roadHi],
  ] as const) {
    // Tall jamb marker faces the access road while staying inside the opening plane.
    w.box(
      "campus.road_gate",
      "band",
      id,
      "priority",
      point(s, gateU + 0.11, 1.61, z),
      [0.027, 0.39, 0.13],
      { last: 1 },
    );
  }
}

/** Structural stock with a route-specific face and an addressable loading mouth. */
type Shed = {
  /** Part grouping, not a render mesh identifier. */
  readonly id: "workshop" | "warehouse";
  /** Bounding U and Z stations in metres. Doors face decreasing Z. */
  readonly u0: number;
  readonly u1: number;
  readonly z0: number;
  readonly z1: number;
  /** Wall height and rise per metre of horizontal run. */
  readonly height: number;
  readonly pitch: number;
};

/** @param w - Compound assembly. @param s - Mirrored survey.
 * @param m - Shop footprint and independent roof stock. @returns The actual
 * shutter centre. Build the front around a roll-up shutter instead of laying
 * trim and glass over an uninterrupted facade box. */
function outbuilding(w: Assembly, s: Survey, m: Shed) {
  const shop = m.id === "workshop";
  const group = "campus." + m.id,
    width = m.u1 - m.u0,
    depth = m.z1 - m.z0;
  const u = (m.u1 + m.u0) / 2,
    z = (m.z1 + m.z0) / 2,
    wall = shop ? "stone" : "metal";
  const wallY = pavementY + m.height / 2;
  const shutter = Math.min(width - 1.6, shop ? 4.25 : 3.65);
  const hh = shop ? 3.68 : 3.15;
  const wallThickness = shop ? 0.26 : 0.18;
  w.box(group, "block", "rear", wall, point(s, u, wallY, m.z1 - wallThickness / 2), [
    width,
    m.height,
    wallThickness,
  ]);
  for (const sign of [-1, 1]) {
    const side = u + (sign * (width - wallThickness)) / 2;
    w.box(group, "block", sign === -1 ? "inner" : "outer", wall, point(s, side, wallY, z), [
      wallThickness,
      m.height,
      depth - wallThickness,
    ]);
    const sp = (width - shutter) / 2;
    w.box(
      group,
      "block",
      sign === -1 ? "front.near" : "front.far",
      wall,
      point(s, u + sign * (shutter / 2 + sp / 2), wallY, m.z0 + wallThickness / 2),
      [sp, m.height, wallThickness],
    );
    w.box(
      group,
      "post",
      "reveal." + sign,
      shop ? "paint" : "trim",
      point(s, u + sign * (shutter / 2 + 0.075), pavementY + hh * 0.5, m.z0 - 0.028),
      [0.15, hh, 0.125],
    );
    // The front jamb bumpers stand clear of the actual delivery lane and carry
    // their own bases rather than hovering above a bevelled concrete floor.
    w.rod(
      group,
      "post",
      "bumper." + sign,
      "priority",
      point(s, u + sign * (shutter / 2 + 0.35), pavementY, m.z0 - 0.64),
      point(s, u + sign * (shutter / 2 + 0.35), 0.9, m.z0 - 0.64),
      0.09,
      { last: 1 },
    );
  }
  w.box(
    group,
    "band",
    "header",
    wall,
    point(s, u, pavementY + (m.height + hh) / 2, m.z0 + wallThickness / 2),
    [shutter, m.height - hh, wallThickness],
  );
  w.box(
    group,
    "shield",
    "shutter",
    shop ? "metal" : "paint",
    point(s, u, pavementY + hh * 0.5, m.z0 + 0.13),
    [shutter, hh, 0.075],
  );
  for (let i = 1; i < 10; i++)
    w.box(
      group,
      "rib",
      "shutter." + i,
      "trim",
      point(s, u, pavementY + (hh * i) / 10, m.z0 + 0.084),
      [shutter - 0.025, 0.025, 0.025],
      { last: 0 },
    );
  w.box(group, "hood", "loading", "trim", point(s, u, pavementY + hh + 0.19, m.z0 - 0.47), [
    shutter + 0.62,
    0.116,
    1.1,
  ]);
  w.box(
    group,
    "diffuser",
    "loading",
    "light",
    point(s, u, pavementY + hh + 0.111, m.z0 - 0.32),
    [0.52, 0.063, 0.2],
    { last: 1 },
  );

  const sill = shop ? 2.76 : 2.4;
  const count = Math.max(2, Math.floor(depth / 3.25)); // Shop glazing follows physical wall spans.
  for (let i = 0; i < count; i++) {
    const at = m.z0 + (depth * (i + 0.5)) / count;
    const segment = Math.min(shop ? 1.74 : 0.82, (depth * 0.6) / count);
    // Back-painted high glazing. The opaque substrate deliberately remains;
    // this variant does not claim a furnished indoor factory.
    if (shop) {
      for (const sign of [-1, 1]) {
        const tag = i + "." + sign;
        w.box(
          group,
          "pane",
          tag,
          "ink",
          point(s, u + sign * (width / 2 + 0.025), sill + 0.62, at),
          [0.058, 1.22, segment],
        );
        w.box(
          group,
          "coping",
          tag,
          "paint",
          point(s, u + sign * (width / 2 + 0.052), sill - 0.02, at),
          [0.136, 0.097, segment + 0.12],
          { last: 1 },
        );
        w.box(
          group,
          "mullion",
          tag,
          "trim",
          point(s, u + sign * (width / 2 + 0.058), sill + 0.62, at),
          [0.052, 1.22, 0.059],
          { last: 0 },
        );
      }
    } else {
      w.box(
        group,
        "pane",
        String(i),
        "ink",
        point(s, m.u1 + 0.025, sill + 0.72, at),
        [0.06, 0.83, segment],
        { last: 1 },
      );
      w.box(
        group,
        "rib",
        "panel." + i,
        "trim",
        point(s, m.u1 + 0.021, wallY, m.z0 + (depth * (i + 1)) / (count + 1)),
        [0.069, m.height - 0.13, 0.074],
        { last: 1 },
      );
    }
  }
  const ridgeY = pavementY + m.height;
  if (shop) {
    // Use mirrored shear, not a signed negative width, so normals stay outward.
    // Pitch rises towards the centre; the two half-roofs meet at exactly the same Y.
    const half = width / 2 + 0.2;
    const rise = half * m.pitch;
    // Remove the rise of the 20 cm overhang from the roof underside.
    // This leaves the gable flush against the roof along the wall line.
    const eave = ridgeY - 0.2 * m.pitch;
    for (const sign of [-1, 1]) {
      w.box(
        group,
        "roof",
        "pitch." + sign,
        "metal",
        point(s, u + (sign * half) / 2, eave + 0.1 + rise / 2, z),
        [half, 0.2, depth + 0.42],
        { grade: -s.side * sign * m.pitch },
      );
      w.plate(
        group,
        "shield",
        "gable." + sign,
        "stone",
        point(s, u, ridgeY + (width * m.pitch) / 4, sign > 0 ? m.z1 - 0.11 : m.z0 + 0.11),
        [width, (width * m.pitch) / 2, 0.22],
        [
          [-1, -1],
          [0, 1],
          [1, -1],
        ],
      );
    }
  } else {
    w.box(group, "roof", "deck", "trim", point(s, u, ridgeY + 0.14, z), [
      width + 0.34,
      0.28,
      depth + 0.34,
    ]);
    w.box(group, "band", "parapet", "metal", point(s, u, ridgeY + 0.27, m.z0 - 0.1), [
      width + 0.19,
      0.37,
      0.18,
    ]);
    w.box(
      group,
      "hood",
      "vent",
      "metal",
      point(s, u + width * 0.22, ridgeY + 0.49, z + depth * 0.18),
      [0.63, 0.49, 0.84],
      { last: 1 },
    );
  }
  w.foot("campus." + m.id, point(s, u, 0, z));
  w.datum("campus.loading." + m.id, point(s, u, pavementY, m.z0 - 0.72));
}

/** @param w - Same semantic and LOD publisher used by the original hall.
 * @param p - Checked controls in the hall rail frame. The main motor lane
 * joins the side road, branches into each shed, and stops before the tracks.
 * Do not paving-fill the entire compound: margins and the gap remain ground. */
export function addServiceCampus(w: Assembly, p: Site) {
  if (!p.campus) return;
  const s = survey(p),
    laneEnd = s.hall + 1.42;
  const siteInside = s.edge - 1.73; // Walk-through/service space between the warehouse and fence.
  const shedStart = s.hall + 2.62; // Keep a fire/service access margin beside the native hall.
  const gap = 2.25; // Space between the two independent stock buildings, never painted as a drive.
  const workshopWidth = (siteInside - shedStart - gap) * 0.55;
  const workshopEnd = shedStart + workshopWidth,
    warehouseStart = workshopEnd + gap;
  const face = s.gate + vehicleHalf + 4.65; // Loading pad from the lane to the front of the buildings.
  const tail = Math.min(s.back - 1.9, face + 13.5 + p.serviceSpan * 0.18);
  slab(
    w,
    p,
    s,
    "lane",
    "joint",
    laneEnd,
    s.edge - thresholdLength,
    s.gate - vehicleHalf,
    s.gate + vehicleHalf,
  );
  // Shear the final slab 18 mm to the actual road datum, keeping the driving
  // width unbroken at the coupon. Bevel only the far outside corners; after
  // rounding there is still > 6.4 m of pavement on the connection plane.
  w.box(
    "campus.paving",
    "floor",
    "threshold",
    "joint",
    point(s, s.edge - thresholdLength / 2, -p.foundation / 2, s.gate),
    [thresholdLength, p.foundation + pavementY, vehicleHalf * 2],
    { grade: (-s.side * pavementY) / thresholdLength },
  );
  const boxes = [
    {
      id: "workshop",
      u0: shedStart,
      u1: workshopEnd,
      z0: face,
      z1: tail,
      height: 5.2,
      pitch: p.servicePitch,
    },
    {
      id: "warehouse",
      u0: warehouseStart,
      u1: siteInside,
      z0: face + 0.52,
      z1: tail,
      height: 4.32,
      pitch: 0,
    },
  ] as const;
  for (const m of boxes) {
    // Foundations under buildings, plus a separate loading branch wide enough
    // for the bay and jambs. Unpaved gaps are not tagged as car space.
    slab(w, p, s, m.id, "joint", m.u0 - 0.18, m.u1 + 0.18, m.z0, m.z1 + 0.14);
    slab(w, p, s, "loading." + m.id, "joint", m.u0 + 0.27, m.u1 - 0.27, s.gate + vehicleHalf, m.z0);
    outbuilding(w, s, m);
  }
  // An isolated parts rack between the two loading pads. Use skids under
  // a rack at both supports instead of loose props scattered into vehicles.
  const rackU = (workshopEnd + warehouseStart) / 2,
    rackZ = face - 0.75;
  w.box(
    "campus.stock",
    "base",
    "rack",
    "joint",
    point(s, rackU, (pavementY - p.foundation) / 2, rackZ),
    [1.32, pavementY + p.foundation, 1.78],
  );
  for (const sign of [-1, 1]) {
    const z = rackZ + sign * 0.57;
    w.box(
      "campus.stock",
      "stave",
      "skid." + sign,
      "wood",
      point(s, rackU, pavementY + 0.07, z),
      [0.87, 0.14, 0.21],
      { last: 1 },
    );
    w.box(
      "campus.stock",
      "post",
      "side." + sign,
      "trim",
      point(s, rackU, pavementY + 0.59, z),
      [0.115, 1.18, 0.11],
      { last: 1 },
    );
  }
  w.box(
    "campus.stock",
    "rail",
    "shelf",
    "metal",
    point(s, rackU, pavementY + 0.4, rackZ),
    [0.85, 0.12, 1.2],
    { last: 1 },
  );
  for (let j = 0; j < 3; j++) {
    w.rod(
      "campus.stock",
      "sleeve",
      "cable_drum." + j,
      "trim",
      point(s, rackU - 0.33, pavementY + 0.66, rackZ + (j - 1) * 0.4),
      point(s, rackU + 0.33, pavementY + 0.66, rackZ + (j - 1) * 0.39),
      0.2,
      { last: 0 },
    );
  }
  addLaydown(w, (u, y, z) => point(s, u, y, z), shedStart, s.edge - 5.6,
    s.front + frontInset + fenceInset, s.gate - vehicleHalf, p.laydownFill, p.foundation);
  perimeter(w, p, s);
  const gateDatum = point(s, s.edge, 0, s.gate);
  w.foot("campus.gate", point(s, s.edge - fenceInset, 0, s.gate));
  // Datum at the real outer threshold. Local datum +Z points into the yard.
  w.datum("campus.road", gateDatum, (s.side * Math.PI) / 2);
}
