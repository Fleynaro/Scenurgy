import type { Bus, V } from "../mesh";
import { legend } from "../ends/lettering";

/** A whole available window before subdivision. Only the terminal rigid
 * section needs to compare the two banks for the requested exit. */
export interface Bay {
  /** Fully qualified within this section, stable across all LODs. */ readonly id: string;
  /** Positive towards the right curb, negative towards the left. */ readonly side: number;
  /** Rear and forward edges in metres, already trimmed at the door jambs. */
  readonly rear: number;
  /** Forward edge, strictly greater than rear. */ readonly front: number;
  /** Bottom of the external frame, metres above road. */ readonly sill: number;
  /** Top of the external frame, metres above road. */ readonly lintel: number;
  /** Zero on the entrance level. */ readonly deck: number;
  /** Do not mark the driver's side vision panel. */ readonly driver: boolean;
}

/** @param b - Bus section. @param deck - Local deck number.
 * @returns True for exactly one end section and each requested, present
 * deck. Selecting the upper level never creates a second deck by itself. */
export function requested(b: Bus, deck: number): boolean {
  const mode = b.p.emergencyExit;
  return b.d.last && (mode === "both" || mode === (deck ? "upper" : "lower"));
}

/** @param b - Section. @param windows - All candidate modules on both banks.
 * @param deck - Requested deck. @returns Chosen intact frame if available.
 * Prefer a wide fixed module away from door parking pockets and ends.
 * Score prospective pocket travel independently of door pose so changing
 * the opening fraction cannot move the release to a different window.
 * This is a selection of a marked pane, not accessible-route evidence. */
export function selectWindow(b: Bus, windows: readonly Bay[], deck: number): Bay | undefined {
  let selected: Bay | undefined,
    score = -Infinity;
  const { p, d } = b;
  for (const bay of windows) {
    if (bay.deck !== deck || bay.driver) continue;
    const centre = (bay.front + bay.rear) / 2,
      width = bay.front - bay.rear;
    let clearance = Math.min(centre - d.back, d.front - centre);
    if (!deck)
      for (const door of d.doors) {
        if (door.side !== bay.side) continue;
        // A single slider can park across a full doorway's width. Split
        // sliders each need half. Other leaves turn about their own jambs.
        const park = p.doorMechanism === "sliding" ? 1 : p.doorMechanism === "split" ? 0.5 : 0;
        clearance = Math.min(clearance, Math.abs(centre - door.z) - door.width * (0.5 + park));
      }
    // Once a metre of pane and 1.5 m of separation have been achieved,
    // choose nearer the rear third of the section. Width and clearance
    // have priority over that small 0–0.1 m preference. Stable order breaks
    // ties even with perfectly symmetric banks.
    const u = (centre - d.back) / (d.front - d.back);
    const value = Math.min(width, 1) + Math.min(clearance, 1.5) - 0.1 * Math.abs(u - 1 / 3);
    if (value > score) {
      score = value;
      selected = bay;
    }
  }
  return selected;
}

/** @param b - Section owner. @param bay - A complete undivided pane.
 * @returns Nothing. Add a readable double-sided EXIT light and a passenger
 * pull handle. Both are children of the actual glass occurrence. The
 * release remains inside the 120 mm wall-to-furniture setback. */
export function release(b: Bus, bay: Bay): void {
  const { id, side: s, rear, front, lintel, sill } = bay;
  const z = (rear + front) / 2,
    width = front - rear,
    height = lintel - sill;
  // The glazing rebate is 18 mm. Keep the illuminated legend inside
  // the middle 40 percent of the pane to miss the curved top corners.
  const x = s * (b.d.width / 2 - 0.018),
    w = Math.min(0.35, width * 0.4),
    h = Math.min(0.1, w * 0.31, height * 0.13);
  const y = lintel - Math.min(0.17, height * 0.24),
    key = id + ".glass";
  const plate = key + ".exit";
  b.box(plate, "ExitMarker", "red", [x, y, z], [0.008, h, w]);
  for (const normal of [-s, s]) {
    // Each side uses its own reader-right axis. Separate the two 5 × 7
    // legends by the opaque housing so the reverse can never show through.
    const at: V = [x + normal * 0.006, y, z];
    legend(
      b,
      plate + (normal === s ? ".outside" : ".inside"),
      "SignLegend",
      "trim",
      at,
      [normal, 0, 0],
      "EXIT",
      w * 0.86,
      h * 0.73,
      1,
    );
  }
  // The U-shaped release is anchored near the sill on a 10 mm mounting
  // shoe. Its 54 mm return keeps the grip clear of the glass and frame.
  const level = sill + Math.min(0.18, height * 0.24),
    span = Math.min(0.24, width * 0.38),
    grip = x - s * 0.054;
  b.add(key + ".pull", "EmergencyRelease", [grip, level, z], ["black", "rail"], (m) => {
    m.box("black", [x - s * 0.006, level, z], [0.012, 0.056, span + 0.028]);
    const n = m.level === 0 ? 9 : m.level === 1 ? 6 : 4;
    m.rod("rail", [grip, level, z - span / 2], [grip, level, z + span / 2], 0.012, n);
    for (const end of [-1, 1]) {
      const station = z + (end * span) / 2;
      m.rod("rail", [x, level, station], [grip, level, station], 0.011, n, false);
    }
  });
}
