import type {
  AssetConstruction,
  GalleryEmissionControl,
  GalleryGeometryQuality,
  GalleryMesh,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import type { BarcRecipe } from "./index";
import { barc } from "./identity";
import { basis, prepare, size } from "./form";
import { coating } from "./finish";
type Point = ReturnType<typeof basis>["world"];

/** @param root - Occurrence identifier. @param world - Local design to world.
 * @returns Vacant contact sites at rest. A future rider may follow the two
 * moving grip owners; no passenger, figure or bone is bundled with the art. */
function station(root: string, world: Point) {
  const anchor = (member: string, position: Vec3) => ({ part: root + "." + member, position });
  return {
    posture: "forward-leaning" as const,
    seat: anchor("seat.cushion", world(0, 0.68, 0.8415)),
    leftHand: anchor("bars.gripLeft", world(-0.2375, 0.307, 1.36)),
    rightHand: anchor("bars.gripRight", world(0.2375, 0.307, 1.36)),
    leftFoot: anchor("feet.pegLeft", world(-0.218, 0.24, 0.266)),
    rightFoot: anchor("feet.pegRight", world(0.218, 0.24, 0.266)),
  };
}

/** @param root - Actor prefix. @param p - Travel and indicator limits.
 * @param world - Placement transform. @param c - Final physical hierarchy.
 * @param meshes - Visible optical surfaces only. @returns Two retained rigid
 * joints and a marker dimmer. Lift the handlebar once via the moving spine. */
function controls(
  root: string,
  p: BarcRecipe,
  world: Point,
  c: AssetConstruction,
  meshes: readonly GalleryMesh[],
) {
  const bars = root + ".bars";
  const joints = galleryArticulation([
    {
      id: "rise",
      label: "Hover height",
      durationTicks: 56,
      initial: 0,
      endpointLabels: ["Parked", "Raised"],
      fixed: [bars],
      motions: [{ kind: "translate", root, delta: [0, p.scale * p.travel, 0] }],
    },
    {
      id: "steer",
      label: "Handlebar yaw",
      durationTicks: 31,
      initial: 0.5,
      endpointLabels: ["Left", "Right"],
      motions: [
        {
          kind: "hinge",
          root: bars,
          axis: [0, 1, 0],
          pivot: world(0, -0.019, 1.07),
          radians: (p.steerLimit * Math.PI) / 90,
        },
      ],
    },
  ]);
  joints.capture(c);
  const { mechanisms } = joints.publish({ meshes });
  const steering = mechanisms?.controls.find((x) => x.id === "steer");
  if (!steering || mechanisms?.controls.length !== 2) throw Error("Missing BARC articulation");
  const motionParents = steering.outputs.map((o) => ({
    part: o.part,
    parent: root + ".hull.spine",
  }));
  const material = barc.key("finish.light");
  const emissionControls: GalleryEmissionControl[] = [
    {
      id: "marker",
      label: "Saddle marker",
      kind: "emission",
      initial: p.glow / 3,
      durationTicks: 21,
      coldReflectance: 0.23,
      parts: meshes.flatMap((m) =>
        m.material === material ? (m.surfaces?.map((s) => s.part) ?? []) : [],
      ),
      ratings: [{ material, emission: 3, rgb: p.lightTint }],
    },
  ];
  return { mechanisms, motionParents, emissionControls };
}

/** @param root - Local prefix. @param at - Deck plane, metres.
 * @param yaw - Orientation about vertical, radians. @param p - Checked recipe.
 * @param tier - Finish budget. @param quality - Device geometry tier.
 * @returns A fresh placement with static envelope and live inspection controls. */
export async function assemble(
  root: string,
  at: Vec3,
  yaw: number,
  p: BarcRecipe,
  tier: GalleryTextureQuality,
  quality: GalleryGeometryQuality,
) {
  const { world, local } = basis(p, at, yaw);
  const spec = { ...p, standHeight: 0, padWidth: 1, padLength: 1 };
  const bank = await fabricate(
    root,
    at,
    yaw,
    spec,
    barc,
    {
      nominal: size,
      size: [size[0] * p.breadth, size[1] * p.height + p.lift, size[2] * p.spine],
      stretch: [p.breadth, p.height, p.spine],
    },
    await prepare(p, quality, local),
  );
  const meshes = bank.meshes.map(coating(bank.construction, p, tier, at, yaw));
  return {
    ...bank,
    meshes,
    ...controls(root, p, world, bank.construction, meshes),
    station: station(root, world),
    stage: { profile: "deck" as const },
    facts: {
      ...bank.facts,
      "Empty riding stations": 1,
      "Clearance (m)": p.lift * p.scale,
      "Additional rise (m)": p.travel * p.scale,
      "Steering limit (°)": p.steerLimit,
    },
  };
}
