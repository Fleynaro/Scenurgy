import {
  composePoses,
  rotateVector,
  type AssetConstruction,
  type GalleryModel,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { MechanismControl, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { rollingControl, rollingSweep } from "../fabrication/drive";
import { articulate, hinge, installedStock, within } from "../fabrication/showroom";

const rotors = new Map([
  ["aircraft:Fan", "Fan"],
  ["aircraft:Propeller", "Propeller"],
  ["aircraft:MainRotor", "Main rotor"],
  ["aircraft:TailRotor", "Tail rotor"],
]);

/** @param model - Civil gallery projection including fitted doors and ramp.
 * @param survey - The same signed construction used to emit the batches.
 * @returns Independently poseable visual bearings. No second airframe,
 * guessed mesh centres or material-name parsing. Part IDs in this provider
 * encode the actual parent path, including each rotor's complete blade set. */
export function rotatingStock(model: GalleryModel, survey: AssetConstruction): GalleryModel {
  const stock = installedStock(model);
  const parts = new Map(survey.parts.map((part) => [part.id, part]));
  const ground = new Set(
    survey.supports.filter((port) => port.mode === "requiresSupport").map((port) => port.part),
  );
  const wheels = new Map<string, { radius: number; outputs: MechanismOutput[] }>();
  const spindles = new Map<string, { label: string; outputs: MechanismOutput[] }>();

  for (const port of survey.attachments) {
    if (port.contract !== "aircraft:hinge") continue;
    const root = parts.get(port.part);
    if (!root?.parent) continue;
    const wheel = root.type === "aircraft:Tyre";
    const label = rotors.get(root.type);
    if (wheel ? !ground.has(root.id) : !label) continue;
    const owners = stock.filter(
      (part) => within(part, root.id) && !within(part, root.id + ".spat"),
    );
    // At Far the inlet only has a featureless circular cap: no blades,
    // no visible phase, no reason to split the finish into another draw.
    if (!owners.length || (!wheel && !owners.some((part) => part.startsWith(root.id + ".blade"))))
      continue;
    // Each port uses its part's local frame. A tilted main head and a
    // rear-facing pusher consequently need no separate axis conventions.
    let bearing: LocalPose = composePoses(root.pose, port.pose);
    let at = root.parent;
    for (let depth = 0; ; depth++) {
      if (depth >= parts.size) throw Error("Cyclic bearing hierarchy");
      const parent = parts.get(at);
      if (!parent) throw Error("Missing bearing parent " + at);
      bearing = composePoses(parent.pose, bearing);
      if (!parent.parent) break;
      at = parent.parent;
    }
    if (wheel) {
      // On the support plane Y=0 only the fully extended hubs appear.
      // Mirrored rims face opposite ways; ground roll stays common in +Z.
      const group = root.id.startsWith("main") ? "main" : "auxiliary";
      const bank = wheels.get(group) ?? { radius: bearing.position[1], outputs: [] };
      bank.outputs.push(...hinge(owners, bearing.position, [1, 0, 0], rollingSweep));
      wheels.set(group, bank);
    } else if (label) {
      // Both hubs on a coaxial mast (and both props on one shaft)
      // share one phase. Preserve the blade hand used by the blade builder.
      const reverse =
        root.id.endsWith(".prop1") || root.id.endsWith(".upper") || root.parent === "rearMast";
      const bank = spindles.get(root.parent) ?? { label, outputs: [] };
      bank.outputs.push(
        ...hinge(
          owners,
          bearing.position,
          rotateVector([0, 0, 1], bearing.rotation),
          reverse ? -rollingSweep : rollingSweep,
        ),
      );
      spindles.set(root.parent, bank);
    }
  }
  const controls: MechanismControl[] = [...(model.mechanisms?.controls ?? [])];
  for (const [group, { radius, outputs }] of wheels)
    controls.push(
      rollingControl(
        radius,
        outputs,
        [group],
        group === "main" ? "Roll main wheels" : "Roll auxiliary wheels",
      ),
    );
  for (const [owner, { label, outputs }] of spindles)
    controls.push({
      id: "turn",
      path: [owner],
      label: label + " · " + owner,
      initial: 0,
      endpointLabels: ["0°", "360°"],
      durationTicks: 75,
      outputs,
    });
  return articulate(model, stock, controls);
}
