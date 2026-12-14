import type { AssetConstruction, GalleryModel, GalleryMotionParent } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { galleryArticulation } from "../../shared/articulation";
import { add, cross, mul, radians, sub } from "../../shared/sheet-metal";
import { dimensions, side, signs } from "./drawing";
import { finialVector } from "./hull";
import { cells } from "./bank";
import { paint } from "./identity";
import type { Cr90Controls } from "./parameters";

/** Linear emission coefficients. The rim is a second actual surface,
 * not a texture-space halo on nearby paint. */
export const coreRating = 2.5,
  haloRating = coreRating * 0.38;

/** @param v - Non-zero generated director. @returns A unit axis in model space.
 * Resolve axes AFTER beam scaling, especially on the inclined shoulders. */
const unit = (v: Vec3) => mul(v, 1 / Math.hypot(...v));

/** @param p - Generation settings, not a live mutable recipe.
 * @param construction - Same checked survey that produced the rendered surfaces.
 * @param model - Generated optical batches, before retained control partition.
 * @returns An exterior with local visual controls only, no World commands.
 * Parent transforms act on the already posed child; a stroke therefore
 * stays inside the moving trim even when multiple controls change at once. */
export function withCorvetteControls(
  p: Cr90Controls,
  construction: AssetConstruction,
  model: GalleryModel,
): GalleryModel {
  const joints: GalleryJoint[] = [],
    motionParents: GalleryMotionParent[] = [],
    { metric } = dimensions(p);
  // The yard stamps every pivot relative to its physical parent, with
  // identity orientation at rest. Read those stamps rather than maintaining
  // a second table of coordinates for alternate scales or dome heights.
  const anchors = new Map<string, Vec3>();
  const origin = (name: string) => {
    const result = anchors.get(name);
    if (!result) throw Error("Missing CR90 anchor: " + name);
    return result;
  };
  for (const { id, parent, pose } of construction.parts)
    anchors.set(id, parent ? add(origin(parent), pose.position) : pose.position);
  const visible = new Set(
    model.meshes.flatMap((mesh) => mesh.surfaces?.map((face) => face.part) ?? [mesh.part]),
  );
  if (p.receiver)
    joints.push({
      id: "receiver",
      label: "Communications array",
      initial: 0,
      durationTicks: 100,
      endpointLabels: ["0°", "360°"],
      motions: [
        {
          root: "turntable",
          kind: "hinge",
          pivot: origin("turntable"),
          axis: [0, 1, 0],
          // The display bearing is circular. Endpoints share a pose, but
          // 0→100 is a sampled full turn, not the shortest route home.
          radians: radians(360),
        },
      ],
    });

  /** @param group - Stable occurrence path. @param label - Inspector prefix.
   * @param bases - Turntable parts sharing a bearing. @param sleeves - Trim
   * owners, one per finial. @param normal - Local deck axis. @param delta -
   * Generated finial vector. @param large - Paired or single ornament.
   * Limits/ticks are artistic preview constraints, not performance data. */
  const pose = (
    group: string,
    label: string,
    bases: readonly [string, ...string[]],
    sleeves: readonly [string, ...string[]],
    normal: Vec3,
    delta: Vec3,
    large: boolean,
  ) => {
    // Far omits the four fine shoulder trim assemblies altogether. Do not
    // install inert controls or unresolved motion parents for those parts.
    if (!visible.has(sleeves[0])) return;
    const path = [group],
      pivot = origin(bases[0]),
      axis = unit(normal),
      rods = sleeves.map((s) => s + ".tip"),
      // The centred pivot of the twin sleeve pair is the midpoint between
      // the two stamped anchors. A single sleeve rotates at its own stamp.
      centre = large
        ? mul(add(origin(sleeves[0]), origin(sleeves[1] ?? sleeves[0])), 0.5)
        : origin(sleeves[0]),
      lift = unit(cross(delta, axis));
    for (const sleeve of sleeves)
      motionParents.push(
        { part: sleeve, parent: bases[0] },
        { part: sleeve + ".tip", parent: sleeve },
      );
    joints.push(
      {
        id: "yaw",
        path,
        label: label + " · turn",
        initial: 0.5,
        endpointLabels: ["Left", "Right"],
        durationTicks: 80,
        motions: bases.map((root) => ({
          root,
          kind: "hinge",
          pivot,
          axis,
          radians: radians(large ? 220 : 92),
        })),
      },
      {
        id: "pitch",
        path,
        label: label + " · lift",
        initial: 0,
        durationTicks: 42,
        endpointLabels: ["Lower", "Raise"],
        fixed: rods,
        motions: sleeves.map((root) => ({
          root,
          kind: "hinge",
          pivot: centre,
          axis: lift,
          radians: radians(large ? 40 : 22),
        })),
      },
      {
        id: "stroke",
        path,
        pulse: true,
        label: label + " · recoil",
        initial: 0,
        durationTicks: 10,
        motions: rods.map((root) => ({ root, kind: "translate", delta: mul(delta, -0.14) })),
      },
    );
  };

  for (const sign of signs) {
    const prefix = sign > 0 ? "dorsal.drum" : "ventral.drum";
    pose(
      prefix,
      sign > 0 ? "Dorsal turret" : "Ventral turret",
      [prefix + ".cup", prefix + ".plate"],
      [prefix + ".trimport", prefix + ".trimstarboard"],
      [0, sign, 0],
      metric(finialVector(sign, true)),
      true,
    );
    for (const i of [0, 1]) {
      const name = side(sign) + ".shoulder.deck.dome" + String(i),
        label = (sign < 0 ? "Port" : "Starboard") + (i ? " forward" : " aft");
      pose(
        name,
        label + " turret",
        [name + ".cap"],
        [name + ".pin"],
        sub(origin(name + ".pin"), origin(name + ".cap")),
        metric(finialVector(sign, false)),
        false,
      );
    }
  }
  const motion = galleryArticulation(joints);
  motion.capture(construction);
  return {
    ...motion.publish(model),
    motionParents,
    // The static inspection preset and ordinary source draws stay dark
    // at zero. Retained controls have an independent pair of hot ratings.
    emissionControls: [
      {
        kind: "emission",
        id: "power",
        path: ["engines"],
        label: "Engine power",
        durationTicks: 32,
        initial: p.driveLight / 100,
        coldReflectance: 0.035,
        ratings: [
          { material: paint("glow"), emission: coreRating, rgb: p.core },
          { material: paint("corona"), emission: haloRating, rgb: p.core },
        ],
        parts: cells().flatMap(({ id }) => [id + ".aperture", id + ".annulus"]),
      },
    ],
  };
}
