import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { consoleModule, measuredEastConsoles, type Console } from "./east-console";
import { plinthModule, measuredEastPlinth, type Plinth } from "./east-plinth";
import { surveyPartKey } from "./semantic";
import { measuredObservationBays, observationBayModule, type ObservationBay } from "./observation-bay";
import { hangarShoulderJoins, hangarShoulderModule, measuredHangarShoulder, type HangarShoulder } from "./hangar-shoulder";
import { hangarStripModule, measuredHangarStrips, type HangarStrip } from "./hangar-strip";
import { aftHangarFixtureJoins, aftHangarFixtureModule, measuredAftHangarFixtures, type AftHangarFixture } from "./hangar-aft-fixture";
import { dockRevealJoins, dockRevealModule, measuredEastDockReveal, type DockReveal } from "./dock-reveal";
import { boundServiceGrate, measuredServiceGrate, preserveGrateContact, serviceGratePreview, serviceGrateRim, type ServiceGrate } from "./service-grate";
import { measuredServiceCorners, serviceCornerModule, type ServiceCorner } from "./service-corner";
import { highSoffitModule, measuredHighSoffit, type HighSoffit } from "./high-soffit";
import { measuredRecess, ownsRecessWall, recessModule, type Recess } from "./recess";
import { measuredUpperPerimeter, upperPerimeterJoins, upperPerimeterModule, type UpperPerimeter } from "./upper-perimeter";
import { measuredWestSillBand, westSillModule, type WestSillBand } from "./west-sill";
import { budgetLevelPracticals, factoryLightModule, factoryPractical, measuredFactoryLights, type FactoryLight } from "./factory-lights";
import { measuredSplayedWall, splayedWallModule, type SplayedWall } from "./splayed-wall";
import { wallSconceModule, measuredWallSconces, type WallSconce } from "./wall-sconce";
import { catwalkGuardModule, measuredCatwalkGuards, type CatwalkGuard } from "./catwalk-guards";
import { ladderModule, measuredCatwalkLadders, type Ladder } from "./ladders";
import { deckSupport, measuredSupports, ownsUprightWall, type DeckSupport } from "./supports";
import { surveyedCeilings } from "./ceilings";
import { splitOpening } from "./doors";
import {
  deckModule,
  cowlModule,
  gateMargin,
  gateModule,
  Structure,
  wallModule,
  rampModule,
  thresholdBevelModule,
  type RampSpec,
  type Detail,
  type Paint,
  type PanelJoins,
  type Plane,
  type Profile,
} from "./modules";
import { decks, doors, walls } from "./survey";
import { junctionModule, measuredJunction, type Junction } from "./junction";
import { cargoModule, measuredCargo, type CargoCase } from "./cargo";
import {
  cofferLights,
  cofferModule,
  conduitModule,
  measuredSystems,
  soffitModule,
  type Systems,
} from "./systems";

/** Source units are not declared physically. Normalize the measured 200-unit
 * hatch stock to a 2.5 m opening; this is inside the native Levels 2.3–7 m
 * clear-height domain, with headroom over its 1.65 m inspection eye. */
export const nominalGateHeight = 2.5;
export const metresPerUnit = nominalGateHeight / 200;
/** Centre the surveyed AABB in XZ and put the principal deck at Y=0.
 * Keep original right-handed basis; no reflections, stretches or relative rotations. */
export const surveyOrigin = [3552, 8, -2008] as const;

/** Floor or wall module stock placement in finished metres. */
export type Panel = Readonly<{ id: string; p: Profile; paint: Paint; depth: number }>;
export type Floor = Panel & Readonly<{ y: number }>;
export type Wall = Panel & Readonly<{ plane: Plane; joins?: PanelJoins }>;
export type Gate = Readonly<{
  id: string;
  at: Vec3;
  axis: 0 | 2;
  width: number;
  height: number;
  /** Depth of the stock door and its native attachment mouths. */
  depth: number;
  /** Optional depth of the structural surround, independent of the doors. */
  surroundDepth?: number;
}>;
export type Ramp = RampSpec & Readonly<{ id: string }>;
export type Layout = Readonly<{
  floors: readonly Floor[];
  walls: readonly Wall[];
  gates: readonly Gate[];
  ramps: readonly Ramp[];
  cowls: readonly Ramp[];
  systems?: Systems;
  cargo?: readonly CargoCase[];
  consoles?: readonly Console[];
  plinths?: readonly Plinth[];
  junction?: Junction;
  rigged?: ReadonlySet<string>;
  roof?: readonly import("./systems").Soffit[];
  posts?: readonly DeckSupport[];
  ladders?: readonly Ladder[];
  guards?: readonly CatwalkGuard[];
  factoryLights?: readonly FactoryLight[];
  westSills?: readonly WestSillBand[];
  upperPerimeters?: readonly UpperPerimeter[];
  recesses?: readonly Recess[];
  highSoffits?: readonly HighSoffit[];
  serviceCorners?: readonly ServiceCorner[];
  serviceGrates?: readonly ServiceGrate[];
  dockReveals?: readonly DockReveal[];
  hangarShoulders?: readonly HangarShoulder[];
  hangarStrips?: readonly HangarStrip[];
  hangarAftFixtures?: readonly AftHangarFixture[];
  wallSconces?: readonly WallSconce[];
  splayedWalls?: readonly SplayedWall[];
  observationBays?: readonly ObservationBay[];
  thresholdBevels?: readonly Ramp[];
}>;

const paintFor: readonly [Paint, Paint, Paint, Paint] = ["apron", "plate", "grate", "sill"];
const stockDepth = 0.12;
const unit = (x: number, origin = 0) => (x - origin) * metresPerUnit;

/**
 * Canonicalize coincident edges only in the survey import adapter.
 * Trapezoids have rounded intersection stations, so projecting the two
 * independent edge equations at that station can invert a closed tip.
 * Treat inversions up to 0.002 mm as the same vertex; larger inversions
 * are bad measurements. The public module builder remains strict.
 */
export function recoverSurveyProfile(p: Profile): Profile {
  const [u0, u1, a, b, c, d] = p;
  const maxTipInversion = 0.000002;
  const snap = (lo: number, hi: number): readonly [number, number] => {
    if (lo <= hi) return [lo, hi];
    if (lo - hi > maxTipInversion) throw new RangeError("Survey edges cross");
    const middle = lo + (hi - lo) / 2;
    return [middle, middle];
  };
  return [u0, u1, ...snap(a, b), ...snap(c, d)];
}
/** Survey conversion is one affine transform. v is Z on a floor, Y on a wall. */
function profile(p: Profile, uOrigin: number, vOrigin: number): Profile {
  const [u0, u1, a, b, c, d] = p;
  return recoverSurveyProfile([
    unit(u0, uOrigin),
    unit(u1, uOrigin),
    unit(a, vOrigin),
    unit(b, vOrigin),
    unit(c, vOrigin),
    unit(d, vOrigin),
  ]);
}

/** Measured aperture planes stay in the original XZ bearings. The two
 * opposite mouths are distinct native ports, with each jamb owning one.
 * A 0.4 m deep stock pair still opens to the same clear hatch dimensions. */
export function sockets(g: Gate, sign: -1 | 1): Socket {
  const pos = [...g.at] as [number, number, number];
  pos[g.axis] += (sign * g.depth) / 2;
  return {
    via: g.id,
    at: pos,
    yaw: g.axis === 0 ? (sign > 0 ? 0 : Math.PI) : (sign * Math.PI) / 2,
    width: g.width,
    height: g.height,
    profile: "square",
  };
}

const rect = (u0: number, u1: number, v0: number, v1: number): Profile => [u0, u1, v0, v1, v0, v1];
const positive = (p: Profile) => (p[1] - p[0]) * (p[3] - p[2] + p[5] - p[4]) > 1e-9;

/** Clip a survey wall against a real clear opening. Fragment each u-span at
 * the vertical jambs and at the intersections of its linear sides with
 * horizontal opening bounds. This preserves angled edges, T-junctions and
 * contact above the lintel instead of deleting an entire misplaced wall. */
function voidFrom(p: Profile, u0: number, u1: number, v0: number, v1: number): Profile[] {
  const [a, b, l0, h0, l1, h1] = p;
  if (a >= u1 || b <= u0 || Math.min(l0, l1) >= v1 || Math.max(h0, h1) <= v0) return [p];
  const cuts = [a, b, ...[u0, u1].filter((x) => x > a && x < b)];
  for (const [s, t] of [
    [l0, l1],
    [h0, h1],
  ] as const)
    if (Math.abs(t - s) > 1e-8) {
      for (const v of [v0, v1]) {
        const x = a + (b - a) * ((v - s) / (t - s));
        if (x > a + 1e-8 && x < b - 1e-8) cuts.push(x);
      }
    }
  cuts.sort((x, y) => x - y);
  return cuts.slice(1).flatMap((d, i) => {
    const c = cuts[i] ?? a;
    const t0 = (c - a) / (b - a),
      t1 = (d - a) / (b - a);
    const lo0 = l0 + (l1 - l0) * t0,
      lo1 = l0 + (l1 - l0) * t1,
      hi0 = h0 + (h1 - h0) * t0,
      hi1 = h0 + (h1 - h0) * t1;
    if (d - c < 1e-8) return [];
    if (c >= u1 || d <= u0) return [[c, d, lo0, hi0, lo1, hi1] as Profile];
    const lim = (value: number, lower: number, upper: number) =>
      Math.min(upper, Math.max(lower, value));
    return (
      [
        [c, d, lo0, lim(v0, lo0, hi0), lo1, lim(v0, lo1, hi1)],
        [c, d, lim(v1, lo0, hi0), hi0, lim(v1, lo1, hi1), hi1],
      ] satisfies Profile[]
    ).filter(positive);
  });
}

/** The original 0161 facades surround the opening at +/−12 source units.
 * Do not extrude a second visible jamb/soffit from these panel edges; keep
 * all the bearings above and beyond the opening itself. */
function revealJoins(gates: readonly Gate[], plane: Plane, p: Profile): PanelJoins | undefined {
  for (const g of gates) {
    if (!g.surroundDepth || plane.axis !== g.axis) continue;
    const close = (x: number, y: number) => Math.abs(x - y) < 1e-7;
    if (!close(Math.abs(plane.at - g.at[g.axis]), g.surroundDepth / 2)) continue;
    const u = g.at[g.axis === 0 ? 2 : 0], a = u - g.width / 2, b = u + g.width / 2;
    const bottom = g.at[1], head = bottom + g.height, cut = [bottom, head] as const;
    if (close(p[1], a) && p[4] < head) return { highU: cut };
    if (close(p[0], b) && p[2] < head) return { lowU: cut };
    if (p[0] >= a - 1e-7 && p[1] <= b + 1e-7 && close(p[2], head) && close(p[4], head))
      return { coveredBottom: true };
  }
  return undefined;
}

/** Build the measured structural pass, not a complete reconstruction. Two
 * broad original floor gaps underneath gates are floor sills here, spanning
 * exactly the original stock depth and not touching the adjacent deck faces. */
export function surveyedLayout(): Layout {
  const [ox, oy, oz] = surveyOrigin;
  const gates: Gate[] = doors.map(([n, x, z, axis, width, depth]) => ({
    id: "structure.gate.d" + String(n).padStart(4, "0"),
    at: [unit(x, ox), 0, unit(z, oz)],
    axis: axis === 0 ? 0 : 2,
    width: unit(width),
    height: nominalGateHeight,
    depth: unit(depth),
    ...(n === 161 ? { surroundDepth: unit(24) } : {}),
  }));
  const floors: Floor[] = decks.map(([y, paint, ...p]) => ({
    id: "structure.deck.p" + surveyPartKey([y, paint, ...p]),
    y: unit(y, oy),
    paint: paintFor[paint] ?? "plate",
    p: profile(p, ox, oz),
    depth: y === 264 ? unit(8) : stockDepth,
  }));
  for (const g of gates.filter((g) => g.width > 4)) {
    const [x, y, z] = g.at,
      u = g.axis === 2 ? g.width / 2 : g.depth / 2,
      v = g.axis === 2 ? g.depth / 2 : g.width / 2;
    // The aft gate 0175 transition was left with a 4-unit seam between
    // the source's leaf box (-4132) and the existing deck seat (-4136).
    // Extend only the solid sill to that seat, without shifting either
    // leaf, aperture, placement socket, or the surveyed room footprint.
    const aftSeat = g.id === "structure.gate.d0175" ? unit(4) : 0;
    floors.push({
      id: g.id + ".threshold",
      y,
      p: rect(x - u, x + u, z - v - aftSeat, z + v),
      paint: "sill",
      depth: stockDepth,
    });
  }
  // Both southern doors cross the same authored Y8→Y12→Y8
  // floor strip at X3760…3792. Keep the existing source lip and
  // floor, and fit a short visible bevel on each lower approach.
  // This is a traversable stock joint, not a change to the frame or step policy.
  const thresholdBevels: Ramp[]=gates
    .filter((g)=>g.axis===0&&(g.id==="structure.gate.d0165"||g.id==="structure.gate.d0167"))
    .flatMap((g)=>[
      {id:g.id+".threshold.west",at:[unit(3740,ox),unit(8,oy),g.at[2]],
        heading:Math.PI/2,width:g.width,run:unit(20),rise:unit(4),depth:stockDepth},
      {id:g.id+".threshold.east",at:[unit(3792,ox),unit(12,oy),g.at[2]],
        heading:Math.PI/2,width:g.width,run:unit(20),rise:unit(-4),depth:stockDepth},
    ]);
  const posts = measuredSupports(metresPerUnit, surveyOrigin);
  const highBay = measuredUpperPerimeter(metresPerUnit, surveyOrigin);
  const recess = measuredRecess(metresPerUnit, surveyOrigin);
  const eastDock = measuredEastDockReveal(metresPerUnit,surveyOrigin);
  const westHangarShoulder = measuredHangarShoulder(metresPerUnit,surveyOrigin);
  const stock: Wall[] = walls.flatMap(([axis, sign, h, paint, ...row]) => {
    const plane: Plane = {
      axis: axis === 0 ? 0 : 2,
      at: unit(h, axis === 0 ? ox : oz),
      sign: sign > 0 ? 1 : -1,
    };
    const front = profile(row, plane.axis === 0 ? oz : ox, oy);
    // The axial survey includes the long faces of the five paired supports.
    // When the typed upright owns an exact, same-facing face and contains
    // the entire wall backing, do not mount a second coplanar moulding.
    if (posts.some((p) => ownsUprightWall(p, plane, front, stockDepth))) return [];
    // Matched axial faces are emitted once by the continuous chamfer lining.
    if (ownsRecessWall(recess, plane, front, stockDepth)) return [];
    let pieces = [front];
    for (const g of gates) {
      const y = g.at[1],
        centre = g.at[g.axis === 0 ? 2 : 0];
      const halfWidth = g.width / 2,
        halfDepth = g.depth / 2;
      if (g.axis === plane.axis) {
        const separation = Math.abs(g.at[g.axis] - plane.at);
        if (separation > halfDepth + stockDepth) continue;
        // At the new frame plane, its jambs and lintel own the finished
        // surface. Behind that plane keep the adjacent structural reveal,
        // but still remove any intrusion into the clear aperture.
        const seam = separation <= halfDepth + 0.0001;
        const allowance = seam ? gateMargin.jamb : 0,
          top = seam ? gateMargin.lintel : 0;
        pieces = pieces.flatMap((p) =>
          voidFrom(
            p,
            centre - halfWidth - allowance,
            centre + halfWidth + allowance,
            y,
            y + g.height + top,
          ),
        );
      } else {
        const lateral = Math.abs(plane.at - centre);
        // A perpendicular return on a new jamb side would draw exactly
        // over that jamb. Restrict removal to the physical frame depth,
        // preserving the same side wall on either approach.
        if (lateral >= halfWidth - 0.0001 && lateral <= halfWidth + gateMargin.jamb + 0.0001) {
          pieces = pieces.flatMap((p) =>
            voidFrom(p, g.at[g.axis] - halfDepth, g.at[g.axis] + halfDepth, y, y + g.height),
          );
        }
      }
    }
    return pieces
      .map(recoverSurveyProfile)
      .filter(positive)
      .map((p): Wall => {
        const frame = revealJoins(gates, plane, p);
        const highBaySeat = upperPerimeterJoins(highBay, plane, p, stockDepth);
        const dockSeat = dockRevealJoins(eastDock,plane,p,stockDepth);
        const shoulderSeat = hangarShoulderJoins(westHangarShoulder,plane,p,stockDepth);
        const joins = frame || highBaySeat || dockSeat || shoulderSeat
          ? { ...frame, ...highBaySeat, ...dockSeat, ...shoulderSeat } : undefined;
        return {
          id: "structure.wall.s" + surveyPartKey([axis, sign, h, paint, ...row]) + ".r" + surveyPartKey(p),
          p, plane, depth: stockDepth, paint: paint === 0 ? "bulkhead" : "frame",
          ...(joins ? { joins } : {}),
        };
      });
  });
  // Two continuous inclines per bay. The material split at Z=-3944
  // changes pitch, not topology. Upper and lower coordinates were measured
  // on both pairs of planar stock triangles in the source.
  const ramps: Ramp[] = [1520, 2096, 2672, 3248, 3824].flatMap((x, i) =>
    (
      [
        [-3736, 8, 208, 120],
        [-3944, 128, 104, 128],
      ] as const
    ).map(([startZ, startY, span, rise], j) => ({
      id: "structure.ramp.b" + i + ".s" + j,
      at: [unit(x + 96, ox), unit(startY, oy), unit(startZ, oz)],
      heading: Math.PI,
      width: unit(192),
      run: unit(span),
      rise: unit(rise),
      depth: stockDepth,
    })),
  );
  const crownX = (2824 + 3272) / 2,
    crownWidth = 3272 - 2824;
  // Four face probes above source gate 0175 describe a sloped nose with
  // a 16-source-unit flat return. It does NOT continue the ramps beside
  // the gate and never advertises a pedestrian attachment.
  const cowls: Ramp[] = [
    {
      id: "structure.cowl.centreNose",
      at: [unit(crownX, ox), unit(232, oy), unit(-4048, oz)],
      heading: Math.PI,
      width: unit(crownWidth),
      run: unit(24),
      rise: unit(24),
      depth: stockDepth,
    },
    {
      id: "structure.cowl.centreReturn",
      at: [unit(crownX, ox), unit(256, oy), unit(-4072, oz)],
      heading: Math.PI,
      width: unit(crownWidth),
      run: unit(16),
      rise: 0,
      depth: stockDepth,
    },
  ];
  // These four planar prisms approximated the two cheeks with split
  // heights at the window. Their combined stock left four small wedges
  // open. Bind the new full cheeks only to these exact signed stock IDs.
  const centralCheekRows = [
    [0,1,3072,0,-576,-448,832,960,832,832],
    [0,1,3072,0,-576,-448,960,1088,856,992],
    [0,-1,3456,0,-576,-448,832,1024,856,992],
    [0,-1,3456,0,-576,-448,1024,1088,1024,1024],
  ];
  const replaces = centralCheekRows.map((row) => {
    const prefix = "structure.wall.s" + surveyPartKey(row) + ".r";
    const original = stock.filter((p) => p.id.startsWith(prefix));
    if (original.length !== 1) throw Error("Ambiguous observation cheek ownership " + prefix);
    return original[0]!.id;
  });
  const observationBays = measuredObservationBays(metresPerUnit, surveyOrigin).map((b, i) =>
    i === 0 ? { ...b, replaces } : b);
  const parts = [...floors, ...stock, ...gates, ...ramps, ...cowls].map((x) => x.id);
  if (new Set(parts).size !== parts.length) throw new Error("Ambiguous source placement address");
  return {
    floors,
    walls: stock,
    gates,
    ramps,
    cowls,
    systems: measuredSystems(metresPerUnit, surveyOrigin),
    cargo: measuredCargo(metresPerUnit, surveyOrigin),
    consoles: measuredEastConsoles(metresPerUnit, surveyOrigin),
    plinths: [measuredEastPlinth(metresPerUnit, surveyOrigin)],
    junction: measuredJunction(metresPerUnit, surveyOrigin),
    roof: surveyedCeilings(metresPerUnit, surveyOrigin),
    posts,
    ladders: measuredCatwalkLadders(metresPerUnit, surveyOrigin),
    guards: measuredCatwalkGuards(metresPerUnit, surveyOrigin),
    factoryLights: measuredFactoryLights(metresPerUnit, surveyOrigin),
    westSills: [measuredWestSillBand(metresPerUnit, surveyOrigin)],
    upperPerimeters: [highBay],
    recesses: [recess],
    highSoffits: [measuredHighSoffit(metresPerUnit,surveyOrigin)],
    serviceCorners: measuredServiceCorners(metresPerUnit,surveyOrigin),
    serviceGrates: [measuredServiceGrate(metresPerUnit,surveyOrigin)],
    dockReveals: [eastDock],
    hangarShoulders: [westHangarShoulder],
    hangarStrips: measuredHangarStrips(metresPerUnit, surveyOrigin),
    hangarAftFixtures: measuredAftHangarFixtures(metresPerUnit, surveyOrigin),
    wallSconces: measuredWallSconces(metresPerUnit, surveyOrigin),
    splayedWalls: [measuredSplayedWall(metresPerUnit, surveyOrigin)],
    observationBays,
    thresholdBevels,
    rigged: new Set(["structure.gate.d0270", "structure.gate.d0276"]),
  };
}

/** A compact T-shaped transfer with an east-facing exit, three independent
 * door sizes, diagonal deck termination and mezzanine. None of this topology
 * comes from the survey. Door mouths mate to independent Levels passes. */
export function alternateLayout(): Layout {
  const floor = (id: string, p: Profile, y: number, paint: Paint): Floor => ({
    id: "structure.deck." + id,
    p,
    y,
    paint,
    depth: stockDepth,
  });
  const wall = (id: string, p: Profile, axis: 0 | 2, at: number, sign: 1 | -1): Wall => ({
    id: "structure.wall." + id,
    p,
    plane: { axis, at, sign },
    depth: stockDepth,
    paint: "bulkhead",
  });
  return {
    floors: [
      floor("stem", rect(-1.8, 1.8, -8, 0), 0, "plate"),
      floor("cross", rect(-7, 6, 0, 4), 0, "apron"),
      floor("bevel", [6, 8, 0, 4, 0.45, 3.5], 0, "apron"),
      floor("bridge", rect(-2, 2, 0.45, 3.55), 3.2, "grate"),
    ],
    walls: [
      wall("west", rect(-8, 0, 0, 3.2), 0, -1.8, 1),
      wall("east", rect(-8, 0, 0, 3.2), 0, 1.8, -1),
      wall("north", rect(-7, 6, 0, 5.8), 2, 4, -1),
      wall("southwest", rect(-7, -1.8, 0, 5.8), 2, 0, 1),
      wall("southeast", rect(1.8, 6, 0, 5.8), 2, 0, 1),
    ],
    ramps: [],
    cowls: [],
    gates: [
      {
        id: "structure.gate.threshold",
        at: [0, 0, -8],
        axis: 2,
        width: 3.6,
        height: 2.5,
        depth: 0.28,
      },
      { id: "structure.gate.left", at: [-7, 0, 2], axis: 0, width: 4, height: 2.7, depth: 0.31 },
      {
        id: "structure.gate.right",
        at: [8, 0, 1.975],
        axis: 0,
        width: 3.05,
        height: 2.4,
        depth: 0.19,
      },
    ],
  };
}

/** Build either surveyed or newly authored placements through one geometry
 * path. Ports and contacts are emitted from the same admitted dimensions,
 * independently of material quality and selected representation. */
export function buildStructure(layout: Layout, lod: Detail, lightEye?: Vec3) {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw new RangeError("Unknown map representation");
  const w = new Structure();
  const grids=(layout.serviceGrates??[]).map(g=>({g,seats:boundServiceGrate(g,layout.floors)}));
  const grateIds=new Set(grids.flatMap(r=>r.seats.map(s=>s.id)));
  if(grateIds.size!==grids.reduce((total,r)=>total+r.seats.length,0))throw new RangeError("Duplicate service grate ownership");
  for (const floor of layout.floors)
    if(grateIds.has(floor.id))preserveGrateContact(w,floor);
    else deckModule(w, floor.id, floor.p, floor.y, floor.paint, floor.depth);
  for(const {g} of grids)serviceGrateRim(w,g);
  const aft=layout.hangarAftFixtures??[];
  const observations=layout.observationBays??[];
  const replacements=observations.flatMap((bay)=>bay.replaces??[]);
  const claimed=new Set(replacements);
  if (claimed.size !== replacements.length || replacements.some((id)=>!layout.walls.some((wall)=>wall.id===id)))
    throw RangeError("Invalid observation cheek ownership");
  for (const wall of layout.walls){
    if (claimed.has(wall.id)) continue;
    // Bind only installed fixtures. Removing an assembly restores its
    // prior closed rib stock without changing the surveyed wall table.
    const seat=aft.reduce<PanelJoins|undefined>((got,f)=>
      got??aftHangarFixtureJoins(f,wall.plane,wall.p,wall.depth),undefined);
    wallModule(w, wall.id, wall.p, wall.plane, wall.paint, wall.depth, lod,
      seat?{...wall.joins,...seat}:wall.joins);
  }
  for (const cowl of layout.cowls) cowlModule(w, cowl.id, cowl);
  for (const ramp of layout.ramps) rampModule(w, ramp.id, ramp, lod);
  for (const bevel of layout.thresholdBevels ?? []) thresholdBevelModule(w,bevel.id,bevel);
  for (const g of layout.gates)
    gateModule(
      w,
      g.id,
      { axis: g.axis, at: g.at[g.axis], sign: 1 },
      g.at[g.axis === 0 ? 2 : 0],
      g.at[1],
      g.width,
      g.height,
      g.depth,
      lod,
      g.surroundDepth,
    );
  if (layout.systems) {
    soffitModule(w, layout.systems.soffit);
    conduitModule(w, layout.systems.conduit, lod);
    cofferModule(w, layout.systems.coffer, lod);
  }
  for (const c of layout.cargo ?? []) cargoModule(w, c, lod);
  for (const c of layout.consoles ?? []) consoleModule(w, c, lod);
  for (const p of layout.plinths ?? []) plinthModule(w, p);
  if (layout.junction) junctionModule(w, layout.junction, lod);
  for (const c of layout.roof ?? []) soffitModule(w, c);
  for (const p of layout.posts ?? []) deckSupport(w, p);
  for (const q of layout.ladders ?? []) ladderModule(w, q, lod);
  for (const q of layout.guards ?? []) catwalkGuardModule(w, q, lod);
  for (const p of layout.factoryLights ?? []) factoryLightModule(w, p, lod);
  for (const p of layout.westSills ?? []) westSillModule(w, p);
  for (const p of layout.upperPerimeters ?? []) upperPerimeterModule(w, p);
  for (const p of layout.recesses ?? []) recessModule(w, p);
  for (const p of layout.highSoffits ?? []) highSoffitModule(w, p);
  for (const p of layout.serviceCorners ?? []) serviceCornerModule(w, p);
  for (const p of layout.dockReveals ?? []) dockRevealModule(w, p);
  for (const p of layout.hangarShoulders ?? []) hangarShoulderModule(w, p);
  for (const p of layout.hangarStrips ?? []) hangarStripModule(w, p);
  for (const p of aft) aftHangarFixtureModule(w, p);
  for (const p of layout.wallSconces??[]) wallSconceModule(w,p,lod);
  for (const bay of observations) observationBayModule(w,bay);
  for (const p of layout.splayedWalls ?? []) splayedWallModule(w, p);
  const serviceLights = layout.systems ? cofferLights(layout.systems.coffer) : [];
  const lights = lightEye
    ? budgetLevelPracticals(lightEye, [...serviceLights, ...(layout.factoryLights ?? []).map(factoryPractical)])
    : serviceLights;
  const controlled = layout.gates
    .filter((g) => layout.rigged?.has(g.id))
    .map((g) => splitOpening(g, lod));
  const mechanisms: MechanismManifest = {
    schemaVersion: 1,
    controls: controlled.map((m) => m.control),
  };
  const meshes = [...w.draws(), ...grids.map(({g,seats})=>serviceGratePreview(g,seats)), ...controlled.flatMap((g) => g.meshes)],
    tri = meshes.reduce((s, m) => s + m.indices.length / 3, 0);
  if (tri > 45_000) throw new RangeError("MB2 structural draw budget");
  return {
    meshes,
    contact: new Float32Array(w.contact),
    lights,
    mechanisms,
    ports: layout.gates.flatMap((g) =>
      ([-1, 1] as const).map((sign) =>
        passageAttachment(
          g.id + ".left",
          g.id + (sign < 0 ? ".in" : ".out"),
          sockets(g, sign),
          "room",
        ),
      ),
    ),
    tri,
  };
}
