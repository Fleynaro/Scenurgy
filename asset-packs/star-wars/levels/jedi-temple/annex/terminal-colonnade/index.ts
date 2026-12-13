import type { HallDetail } from "../../halls/controls";
import { profile } from "../kit";
import { runFields, colonnade, instrumentPier, pedestalScreen } from "../colonnade";

/** Terminal gallery: each display is measured within the clear span
 * between the independent curved column supports. */
export const terminalProfile = profile(
  {
    ...runFields,
    screens: [0, 2, 1, 2, "Kiosks per free bay", "Displays"],
    interval: [1, 6, 1, 2, "Kiosk spacing (bays)", "Displays"],
    screenHeight: [0.9, 1.58, 0.01, 1.21, "Kiosk height (m)", "Displays"],
  },
  {},
  true,
);
export function buildTerminalColonnade(
  lod: HallDetail,
  edits: Partial<typeof terminalProfile.defaults> = {},
) {
  const c = terminalProfile.resolve({ ...edits, lod });
  return colonnade(c, lod, false, (b, v, i, pitch, canPlace) => {
    instrumentPier(b.mount("pillar", "column", [0, 0, 0]), v.height, v.radius);
    if (!v.screens || i % v.interval !== 0 || !canPlace) return;
    // Symmetric, narrow consoles fit even a short 2.05 m bay. Keep them
    // on the inward side of the wall; a side passage never gets a kiosk.
    const dx = Math.min(0.69, (pitch - 2 * v.radius - 0.32) / v.screens);
    for (let k = 0; k < v.screens; k++)
      pedestalScreen(
        b.mount("kiosk" + String(k), "console", [pitch / 2 + (k + 0.5 - v.screens / 2) * dx, 0, 0]),
        dx - 0.04,
        v.screenHeight,
      );
  });
}
