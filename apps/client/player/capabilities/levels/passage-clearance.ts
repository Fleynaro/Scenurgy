import type { Scene } from "@babylonjs/core/scene";
import type { Vec3 } from "@scenurgy/contracts";
import type { Run } from "@scenurgy/levels-pack";
import { createUprightSweep } from "../../../physics/capsule-sweep";
import type { SolidRayDomain } from "../../../physics/physical-ray";
import { groundedCapsuleProfile } from "../../grounded-view";

/** An independent witness over a bounded portal segment. A clear capsule says
 * nothing about floor support, adjacent rooms, another actor or a future tick. */
export function mountPassageClearance(
  canvas: HTMLCanvasElement,
  scene: Scene,
  runs: readonly Run[],
  read: () => SolidRayDomain | undefined,
  mechanismTick: () => number,
) {
  if (!runs.length) return;
  const initial = read();
  if (!initial?.covered) return;
  // Preserve the native backend and receipt without granting coverage after
  // retirement. A missing current read cannot borrow the original certificate.
  const query = createUprightSweep(scene, () => read() ?? { ...initial, covered: undefined }, {
    radius: groundedCapsuleProfile.radius,
    height: groundedCapsuleProfile.height,
    endpointError: groundedCapsuleProfile.endpointError,
    maxDistance: 2,
  });
  const byId = new Map(runs.map((run) => [run.id, run]));
  const panel = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = "Passage clearance";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Passage to check");
  for (const run of runs) select.add(new Option(run.id, run.id));
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Check capsule clearance";
  const output = document.createElement("output");
  output.setAttribute("aria-label", "Passage clearance result");
  output.setAttribute("aria-live", "polite");
  const clear = () => {
    output.value = "";
    delete output.dataset.nativeTick;
    delete output.dataset.mechanismTick;
    delete output.dataset.result;
  };
  const check = () => {
    clear();
    const run = byId.get(select.value),
      domain = read();
    if (!run || !domain?.covered) {
      output.value = "Unknown: no current native coverage";
      return;
    }
    const { at, yaw } = run.a;
    const span = 0.75;
    const y = at[1] + groundedCapsuleProfile.height / 2 + groundedCapsuleProfile.skinMetres;
    const centre = (d: number): Vec3 => [at[0] + Math.cos(yaw) * d, y, at[2] + Math.sin(yaw) * d];
    const result = query.check({ ...domain, from: centre(-span), to: centre(span) });
    output.dataset.result = result.kind;
    if (result.kind === "Incomplete") {
      output.value = "Unknown: " + result.reason;
      return;
    }
    // Label as a measured instant, never route authority the player or NPC can reuse.
    output.dataset.nativeTick = String(result.stamp.tick);
    output.dataset.mechanismTick = String(mechanismTick());
    output.value = result.kind + " at tick " + output.dataset.mechanismTick;
  };
  select.addEventListener("change", clear);
  button.addEventListener("click", check);
  panel.append(legend, select, button, output);
  canvas.before(panel);
  return () => {
    panel.remove();
    query.dispose();
  };
}
