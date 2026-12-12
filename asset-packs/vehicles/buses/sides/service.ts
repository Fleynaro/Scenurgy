import type { Bus, V } from "../mesh";

/** @param b - Section. @param id - Cooling grille.
 * @param side - Outward X sign. @param y - Centre height.
 * @param z - Station. @param width - Full length along the side.
 * @param height - Total height. @returns Nothing. The pitch is bounded
 * independently of stock length so tall or narrow vents stay readable. */
function vent(
  b: Bus,
  id: string,
  side: number,
  y: number,
  z: number,
  width: number,
  height: number,
): void {
  const x = (side * b.d.width) / 2;
  const vertical = b.p.engineVent === "vertical";
  const count = Math.min(15, Math.max(4, Math.round((vertical ? width : height) / 0.055)));
  const pitch = (vertical ? width : height) / count;
  b.box(id, "SideVent", "black", [x + side * 0.006, y, z], [0.014, height, width]);
  for (let i = 0; i < count; i++) {
    // Each blade leans out at its lower edge. Turning the blade through
    // 90 degrees about the outward normal makes a vertical louvre.
    const v = (i + 0.5 - count / 2) * pitch,
      span = (vertical ? height : width) * 0.47;
    const at = (u: number, t: number): V => [
      x + side * (0.022 - 0.012 * t),
      y + (vertical ? u : v + t * pitch),
      z + (vertical ? v + t * pitch : u),
    ];
    b.add(
      id + ".blade" + String(i),
      "VentLouvre",
      at(0, 0),
      ["steel"],
      (m) => {
        m.face(
          "steel",
          [side, 0, 0],
          at(-span, -0.26),
          at(span, -0.26),
          at(span, 0.26),
          at(-span, 0.26),
        );
        if (!m.level)
          m.face(
            "steel",
            vertical ? [0, 0, -1] : [0, -1, 0],
            at(-span, -0.26),
            at(span, -0.26),
            [x + side * 0.013, ...atTail(span)],
            [x + side * 0.013, ...atTail(-span)],
          );
        /** @param u - Position along blade. @returns Y and Z on the lower crease. */
        function atTail(u: number): [number, number] {
          const [, y, z] = at(u, -0.26);
          return [y, z];
        }
      },
      1,
    );
  }
}

/** @param b - Vehicle section. @param id - Unique service bay address.
 * @param s - Side sign. @param a - First usable station. @param z - Last
 * usable station. @param sill - Bottom of the glazing. @param cool -
 * Rear-most interval with room for a grille.
 * @returns Nothing. Detail is built in the complement of tyre and door cuts. */
export function fittings(
  b: Bus,
  id: string,
  s: number,
  a: number,
  z: number,
  sill: number,
  cool: boolean,
): void {
  const { p, d } = b,
    h = sill - d.clearance,
    w = z - a,
    x = (s * d.width) / 2;
  if (w < 0.16) return; // A 90 mm reflector needs two 35 mm shoulders.
  const start = d.clearance;
  const count = Math.min(p.markerCount, Math.max(1, Math.floor(w / 0.72)));
  for (let i = 0; i < count; i++) {
    const at = a + ((i + 0.5) * w) / count,
      key = id + "lamp" + String(i);
    b.box(
      key,
      "SideMarker",
      "black",
      [x + s * 0.012, start + h * 0.095, at],
      [0.03, 0.055, 0.112],
      1,
    );
    b.box(
      key + ".lens",
      "SideMarker",
      "amber",
      [x + s * 0.03, start + h * 0.095, at],
      [0.012, 0.033, 0.093],
      1,
    );
  }
  if (w < 0.38) return;
  const end = a + (cool ? (0.32 + 0.005 * p.ventSize) * Math.min(w, 1.5) : 0);
  if (cool)
    vent(
      b,
      id + "vent",
      s,
      start + h * 0.42,
      (a + end) / 2,
      end - a,
      h * (0.21 + 0.0025 * p.ventSize),
    );
  if (z - end < 0.29) return;
  const centre = (z + end) / 2,
    span = z - end;
  // Raised rub strips bridge a service seam but never hang over a tyre.
  for (let i = 0; i < p.rubRails; i++) {
    const y = start + h * (0.22 + (0.59 * (i + 0.5)) / p.rubRails);
    const paint = p.railFinish === "paint" ? "body" : p.railFinish;
    b.box(
      id + "rail" + String(i),
      "RubRail",
      paint,
      [x + s * 0.019, y, centre],
      [0.031, 0.054, span - 0.035],
    );
  }
  if (p.servicePanels === "fluted") {
    // A pressed flute is integral to the skin. Folded ridges carry opposing
    // slopes so their highlights read from both low and overhead views.
    for (let i = 0; i < 6; i++) {
      const y = start + h * (0.19 + 0.042 * i);
      b.add(
        id + "rib" + String(i),
        "BodyFlute",
        [x, y, centre],
        ["chrome"],
        (m) => {
          for (const sign of [-1, 1]) {
            const y1 = y + sign * 0.012;
            m.face(
              "chrome",
              [s, 0, 0],
              [x + s * 0.009, y, end],
              [x + s * 0.009, y, z],
              [x + s * 0.003, y1, z],
              [x + s * 0.003, y1, end],
            );
          }
        },
        1,
      );
    }
  } else if (p.servicePanels === "luggage") {
    const bays = Math.max(1, Math.round(span / p.bayPitch)),
      pitch = span / bays;
    for (let i = 0; i < bays; i++) {
      const mid = end + (i + 0.5) * pitch,
        w = pitch - 0.042,
        high = h * 0.54;
      const key = id + "hatch" + String(i),
        y = start + h * 0.45;
      b.add(
        key,
        "LuggageDoor",
        [x, y, mid],
        ["rubber"],
        (m) => {
          // A hairline around the original painted skin preserves the uninterrupted
          // motif and avoids overlaying a duplicate coplanar hatch panel.
          for (const sign of [-1, 1]) {
            m.box("rubber", [x + s * 0.006, y + (sign * high) / 2, mid], [0.007, 0.009, w]);
            m.box("rubber", [x + s * 0.006, y, mid + (sign * w) / 2], [0.007, high, 0.009]);
          }
        },
        1,
      );
      b.box(
        key + ".latch",
        "LuggageLatch",
        "chrome",
        [x + s * 0.013, y + 0.36 * high, mid],
        [0.021, 0.033, 0.125],
        1,
      );
    }
  }
}
