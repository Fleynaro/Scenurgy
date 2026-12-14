import type { Car, Paint, V } from "../mesh";
import type { Bay, Layout } from "./layout";
import { centre, detail, span } from "./layout";
import type { Sheet } from "./glazing";
import { glass, rect } from "./glazing";

/** @param t - Car inventory. @param s - Shared body stations.
 * @param id - Stable address in the current side. @param side - Signed X side.
 * @param bay - Entire doorway including frame. @param pt - Side sheet.
 * Opening widths reserve a 50 mm rubber surround and 14 mm between leaves.
 * The entry port is the contact threshold on the deck, independent of LOD. */
export function boarding(t: Car, s: Layout, id: string, side: number, bay: Bay, pt: Sheet) {
  const { p } = t,
    { a, b } = bay,
    { base, doorTop: top, doorFinish: paint } = s;
  const z = centre(bay),
    n: V = [side, 0, 0],
    y = (base + top) / 2;
  t.add(id, "Vestibule", pt(z, y), ["rubber"], (m) => {
    rect(m, "rubber", pt, n, a, a + 0.05, base, top);
    rect(m, "rubber", pt, n, b - 0.05, b, base, top);
    rect(m, "rubber", pt, n, a + 0.05, b - 0.05, top - 0.05, top);
    if (!t.interactive && !s.baggage && s.leaves === 2)
      rect(m, "rubber", pt, n, z - 0.007, z + 0.007, base, top - 0.05);
  });
  t.port(id, "entry", pt(z, base));
  if (s.baggage) {
    const door = id + ".shutter";
    t.add(door, "BaggageShutter", pt(z, y), [paint], (m) => {
      rect(m, paint, pt, n, a + 0.05, b - 0.05, base, top - 0.05);
    });
    // A rolled shutter presents a thin bright edge at each horizontal seam.
    for (let j = 1; j <= 10; j++) {
      const level = base + ((top - base - 0.05) * j) / 11;
      t.box(
        door + ".rib" + String(j),
        "BodyFlute",
        "chrome",
        pt(z, level, 0.007),
        [0.014, 0.015, span(bay) - 0.12],
        0,
      );
    }
    t.box(
      door + ".handle",
      "DoorHandle",
      "gunmetal",
      pt(z, base + 0.51, 0.021),
      [0.042, 0.046, 0.34],
      1,
    );
  } else
    for (let i = 0; i < s.leaves; i++) {
      const leaf = id + ".leaf" + String(i),
        l = i === 0 ? a + 0.05 : z + 0.007,
        r = i === s.leaves - 1 ? b - 0.05 : z - 0.007;
      // Even the narrowest pair has 353 mm to divide between frame and glass.
      const inset = Math.min(0.108, 0.17 * (r - l)),
        lo =
          base +
          (top - base) *
            (p.doorGlazing === "full" ? 0.12 : p.doorGlazing === "short" ? 0.51 : 0.33),
        hi = top - 0.18;
      const glazing = p.doorGlazing !== "solid";
      t.add(leaf, "DoorLeaf", pt((l + r) / 2, y), [paint], (m) => {
        if (!glazing) {
          rect(m, paint, pt, n, l, r, base, top - 0.05);
          return;
        }
        rect(m, paint, pt, n, l, r, base, lo);
        rect(m, paint, pt, n, l, r, hi, top - 0.05);
        rect(m, paint, pt, n, l, l + inset, lo, hi);
        rect(m, paint, pt, n, r - inset, r, lo, hi);
      });
      // The meeting seal belongs to the aft leaf; leaving the earlier
      // centre strip on the vestibule would leave a phantom obstruction.
      if (t.interactive && i === 0 && s.leaves === 2)
        t.add(leaf + ".seal", "DoorSeal", pt(z, y), ["rubber"], (m) =>
          rect(m, "rubber", pt, n, z - 0.007, z + 0.007, base, top - 0.05),
        );
      if (glazing)
        glass(t, leaf + ".pane", "DoorGlass", pt, n, l + inset, r - inset, lo, hi, "rubber");
      if (p.doorControls !== "none") {
        const handle = p.doorControls === "handle",
          at = pt(i === 0 ? r - inset / 2 : l + inset / 2, y, 0.018);
        if (handle) t.box(leaf + ".pull", "DoorHandle", "chrome", at, [0.036, 0.18, 0.027], 1);
        else
          t.add(
            leaf + ".button",
            "DoorButton",
            at,
            ["black", "light"],
            (m) => {
              m.rod("black", at, [at[0] - side * 0.018, at[1], at[2]], 0.027, detail(m, 9, 5, 3));
              m.rod("light", at, [at[0] + side * 0.004, at[1], at[2]], 0.017, detail(m, 9, 5, 3));
            },
            1,
          );
      }
    }
  if (p.doorPoles)
    for (const edge of [a, b]) {
      const pole = pt(edge, base + 0.83, -0.113);
      const paint: Paint = p.era === "classic" ? "brass" : "chrome";
      t.add(
        id + (edge === a ? ".aft" : ".front"),
        "GrabPole",
        pole,
        [paint],
        (m) => {
          // Return each cantilever to the jamb. Thin hollow tubes have no
          // exposed cap against the two brackets.
          const low = base + 0.27,
            high = top - 0.27;
          m.rod(
            paint,
            pt(edge, low, -0.113),
            pt(edge, high, -0.113),
            0.018,
            detail(m, 7, 4, 3),
            false,
          );
          for (const h of [low, high])
            m.rod(paint, pt(edge, h, -0.113), pt(edge, h), 0.018, detail(m, 7, 4, 3), false);
        },
        1,
      );
    }
  if (p.doorTreads)
    t.box(
      id + ".tread",
      "Threshold",
      "steel",
      pt(z, base + 0.012, -0.03),
      [0.096, 0.024, span(bay) - 0.04],
      1,
    );
  if (p.doorLights)
    t.box(
      id + ".lamp",
      "DoorIndicator",
      "amber",
      pt(z, top - 0.023, 0.009),
      [0.018, 0.028, 0.19],
      1,
    );
}
