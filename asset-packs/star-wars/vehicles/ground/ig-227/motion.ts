import type { AssetConstruction, GalleryEmissionControl, GalleryMesh } from "@scenurgy/asset-sdk";
import { galleryArticulation, type GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { pivot, sides } from "./carrier";
import { radius, vocabulary, type Ig227Controls } from "./parameters";
import { tau } from "../../../shared/deck-vehicle/skin";

/** @param p - Validated controls. @param c - Parked construction.
 * @param meshes - Optical ranges containing surviving members.
 * @returns Separate 360° roll and limited yaw for the two wheel modules.
 * Yaw is centred on 50%; the as-built geometry is already straight. */
export function motion(p: Ig227Controls, c: AssetConstruction, meshes: readonly GalleryMesh[]) {
  const joints: GalleryJoint[] = [];
  const scale = p.scale;
  for (const { name, sign } of sides) {
    const root = "ig227." + name + ".bogie",
      wheel = root + ".ring";
    const [x, y, z] = pivot(sign, p.track);
    joints.push(
      {
        id: name + "-steer",
        label: name + " · steer",
        initial: 0.5,
        durationTicks: 41,
        endpointLabels: ["−" + String(p.steer) + "°", "+" + String(p.steer) + "°"],
        fixed: [wheel],
        motions: [
          {
            root,
            kind: "hinge",
            pivot: [x * scale, y * scale, z * scale],
            axis: [0, 1, 0],
            radians: (p.steer * tau) / 180,
          },
        ],
      },
      {
        id: name + "-roll",
        label: name + " · roll",
        initial: 0,
        durationTicks: Math.round(60 * p.rollTime),
        endpointLabels: ["0°", "360°"],
        motions: [
          {
            root: wheel,
            kind: "hinge",
            pivot: [sign * p.track * scale * 0.5, radius * scale, 0],
            axis: [1, 0, 0],
            radians: tau,
          },
        ],
      },
    );
  }
  // Bind every moving rotor face to the *same* visible kingpin. The frame
  // graph composes yaw × local-roll; binding the rest of the bogie a second
  // time would rotate the guide along with the band and double its yaw.
  const rig = galleryArticulation(joints);
  rig.capture(c);
  const { mechanisms } = rig.publish({ meshes });
  if (mechanisms?.controls.length !== 4) throw Error("Missing IG-227 motion domain");
  const motionParents = sides.flatMap(({ name }) => {
    const roll = mechanisms.controls.find((control) => control.id === name + "-roll");
    if (!roll) throw Error("Unbound IG-227 ring");
    return roll.outputs.map((o) => ({ part: o.part, parent: "ig227." + name + ".bogie" }));
  });
  const emissionControls: GalleryEmissionControl[] = [
    {
      id: "optic",
      kind: "emission",
      label: "Eye brightness",
      initial: p.glow / 3,
      durationTicks: 21,
      parts: meshes.flatMap((m) =>
        m.material === vocabulary.key("finish.light") ? (m.surfaces?.map((s) => s.part) ?? []) : [],
      ),
      ratings: [{ material: vocabulary.key("finish.light"), emission: 3, rgb: p.lightTint }],
      coldReflectance: 0.25,
    },
  ];
  return { mechanisms, motionParents, emissionControls };
}
