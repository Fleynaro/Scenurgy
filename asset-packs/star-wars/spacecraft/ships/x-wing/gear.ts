import { add, mid, mul, sub } from "../../shared/sheet-metal";
import { supports, type Frame } from "./frames";
import type { Put } from "./surfaces";

/** @param f - Parked rig. @param put - Occurrence sink. All three shoe
 * soles lie in the datum plane. The lower sleeve follows the interpolated
 * strut axis even when the telescoping parked adjustment takes effect. */
export function undercarriage(f: Frame, put: Put) {
  for (const { head, foot, name, owner } of supports(f)) {
    const start = add(foot, [0, 0.107, 0]);
    const half = mid(head, start);
    put(name, "leg", owner, half, "iron", (s) => {
      s.tube(start, head, 0.044, 0.057, s.n(12, 8, 6));
      s.tube(half, head, 0.077, 0.087, s.n(12, 8, 6));
    });
    put(
      name + ".actuator",
      "actuator",
      name,
      half,
      "plate",
      (s) => {
        s.tube(add(foot, [0, 0.07, 0.172]), half, 0.024, 0.022, s.n(9, 7, 5));
        s.tube(half, add(half, mul(sub(head, start), 0.096)), 0.088, 0.088, 10);
      },
      1,
    );
    put(name + ".shoe", "pad", name, foot, "plate", (s) => {
      s.box(add(foot, [0, 0.054, 0]), [0.31, 0.108, 0.524]);
      s.box(add(foot, [0, 0.126, 0]), [0.154, 0.069, 0.225]);
    });
  }
}
