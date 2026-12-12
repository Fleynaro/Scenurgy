import type { Draft } from "../../houses/draft";
import type { Point } from "../../apartments/massing";
import type { Well } from "../../apartments/interior/plan";
import { offset } from "../../apartments/slab";
import type { Commercial } from "../parameters";
import { fit, rim, skylight } from "./frame";
import { barrel, dome } from "./curved";
import { shell } from "./shell";
import { pediment, relief } from "./relief";
import { bearing, equipment, summit, terrace } from "./fittings";

/** Construction types for the current buildings pack. Surface roles live in
 * the shared stock compiler. A glass roof retains its own physical identity. */
export const roofTypes = [
  "Roof",
  "Cornice",
  "Parapet",
  "Coping",
  "CrownLight",
  "RoofPlane",
  "RoofRidge",
  "RoofSeam",
  "RoofSoffit",
  "RoofStorey",
  "RoofRib",
  "DomeGore",
  "DrumPilaster",
  "CupolaDrum",
  "BarrelVault",
  "VaultPanel",
  "VaultEnd",
  "Pediment",
  "PedimentRelief",
  "RoofVent",
  "FanlightBar",
  "Skylight",
  "SkylightPane",
  "SkylightFrame",
  "Lantern",
  "LanternBase",
  "LanternPane",
  "LanternPost",
  "LanternCap",
  "Aerial",
  "AerialTip",
  "Beacon",
  "AerialElement",
  "TerraceDeck",
  "TerraceRail",
  "Handrail",
  "MechanicalPlant",
  "IntakeGrille",
  "Ventilator",
  "RoofLouvre",
  "SolarCollector",
  "CollectorRack",
  "CollectorBus",
] as const;

/** A shape is either explicitly pinned or the strongest structural influence.
 * @param p - Complete design, including independent architectural weights.
 * @returns A single physical profile. A neutral flat parapet has a modest
 * 0.35 vote. Weak secondary influences still change the trim and proportion. */
export function form(p: Commercial): Exclude<Commercial["roof"], "auto"> {
  if (p.roof !== "auto") return p.roof;
  const votes = [
    ["flat", Math.max(0.35, p.modern, p.constructivism, p.brutalism, p.streamline, p.eco)],
    ["pediment", Math.max(p.neoclassical, p.roman)],
    ["dome", Math.max(p.renaissance, p.baroque, p.oriental)],
    ["pavilion", Math.max(p.japanese, p.tropical)],
    ["mansard", Math.max(p.medieval, p.artNouveau)],
    ["vault", Math.max(p.industrial, p.parametric)],
    ["pyramid", p.highTech],
    ["stepped", p.artDeco],
    ["spire", Math.max(p.gothic, p.scifi)],
  ] as const;
  return votes.reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/** @param d - Single-LOD tower draft.
 * @param p - Resolved parameter set for this tower only.
 * @param parent - Existing roof assembly containing the structural slab.
 * @param ring - Clockwise inner surface of the last storey.
 * @param well - Actual through-hole for a glazed atrium, if present.
 * Build the roof upward from the same slab datum as the survey. There are
 * no floor-count or venue gates here. Ornament cannot change an explicit pin. */
export function crown(
  d: Draft,
  p: Commercial,
  parent: string,
  ring: readonly Point[],
  well?: Well,
) {
  const shape = form(p);
  const f = fit({ ...p, roof: shape }, ring, well);
  if (well) skylight(d, parent, f.y, well);
  // Centre the parapet on the supporting wall. Its cap extends 45 mm to
  // either side. The wider cornice laps the slab edge and shades the lintel.
  const wall = offset(ring, p.wallThickness / 2);
  const projection = 0.12 + 0.68 * p.overhang + 0.26 * p.neoclassical + 0.24 * p.tropical;
  const h = 0.22 + 0.78 * p.parapet + 0.18 * p.brutalism;
  rim(d, parent, "Parapet", "wall", wall, f.y + h / 2, h, p.wallThickness, true);
  if (d.level < 2) rim(d, parent, "Coping", "trim", wall, f.y + h, 0.09, p.wallThickness + 0.09);
  const hem = offset(ring, p.wallThickness + projection / 2 - 0.04);
  rim(d, parent, "Cornice", "trim", hem, f.y, 0.16, projection + 0.08);
  if (!d.level && p.lighting > 0)
    rim(d, parent, "CrownLight", "light", hem, f.y - 0.065, 0.05, projection + 0.11);
  // Low gables are broad. A needle can grow above the drum but is kept
  // proportional to its own floor plate even on a very long shopping hall.
  const proportion =
    shape === "spire"
      ? 2.7 + 0.6 * p.gothic + 0.9 * p.scifi
      : shape === "pediment"
        ? 0.53
        : shape === "pyramid"
          ? 1.35
          : 1;
  const rise = proportion * Math.min(f.radius, 22) * (0.36 + 0.88 * p.pitch);
  terrace(d, p, parent, f, ring, wall, h, well);
  equipment(d, p, parent, f);
  // A zero seat keeps a pointed apex. Nonzero mounts truncate the whole
  // profile at the bearing, including the coarsest view of a round dome.
  const seat = bearing(p, f);
  let peak = f.y;
  if (shape === "dome") peak = dome(d, p, parent, f, rise, seat);
  else if (shape === "vault" || shape === "pediment")
    peak = barrel(d, p, parent, f, rise, seat, shape === "vault");
  else if (shape !== "flat") peak = shell(d, p, parent, f, shape, rise, seat);
  // These bonded details take the same slope stations as the main roof.
  if (shape === "pediment") pediment(d, p, parent, f, rise);
  if (shape === "pyramid") relief(d, p, parent, f, rise, seat / f.radius);
  if (shape === "mansard") relief(d, p, parent, f, 0.78 * rise);
  summit(d, p, parent, f, peak, seat);
}
