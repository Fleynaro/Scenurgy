import type { DeckPlan } from "../layout";
import { type DeckStock, tau, track } from "../stock";

/** The 64-sided mating rim matches the host cut at every LOD, even as
 * smaller ornamental concentric rings disappear. */
export const daisFootprint = (p: DeckPlan) => track(0, p.z, p.z, p.radius, 32);
/** Two low walkable tiers, an illuminated turntable and a true chair
 * support. Radial colour panels use the same triangles as the walking top. */
export function appendSeatDais(k: DeckStock) {
  const { c, z, radius: r, topRadius: w, mounts } = k.p,
    { daisStep: h, daisHub: hub } = c;
  const circle = (radius: number) => track(0, z, z, radius, 32),
    outer = daisFootprint(k.p);
  k.datum("dais", "dais", [0, h, z]);
  k.wall("dais", "dais", "frame", outer, 0, h);
  k.ring("dais.apron", "border", "inset", outer, circle(r - 0.13), h);
  k.ring(
    "dais.apron",
    "border",
    (i) => (i === 47 || i === 48 ? "ochre" : i % 7 === 0 ? "brushed" : "plate"),
    circle(r - 0.13),
    circle(w),
    h,
  );
  k.wall("dais.upper", "riser", "frame", circle(w), h, h * 2);
  k.ring("dais.upper", "riser", "inset", circle(w), circle(w - 0.15), 2 * h);
  k.ring(
    "dais.gallery",
    "plate",
    (i) => (i === 47 || i === 48 ? "ochre" : i % 8 === 1 ? "brushed" : "plate"),
    circle(w - 0.15),
    circle(hub),
    2 * h,
  );
  const y = 2 * h + 0.115;
  k.wall("seat.plinth", "turntable", "inset", circle(hub), h * 2, y);
  k.ring("seat.plinth", "turntable", "brushed", circle(hub), circle(hub * 0.64), y);
  k.ring("seat.light", "seatRing", "white", circle(hub * 0.64), circle(hub * 0.59), y);
  k.flat("seat.hub", "turntable", "frame", circle(hub * 0.59), y, "both");
  k.support("seat", mounts.chair.at);
  k.support("lampL", mounts.leftLight.at);
  k.support("lampR", mounts.rightLight.at);
  if (k.lod < 2)
    for (let i = 0; i < c.daisLamps; i++) {
      const t = (tau * i) / c.daisLamps,
        x = (w - 0.075) * Math.cos(t),
        a = z + (w - 0.075) * Math.sin(t);
      const lamp = "dais.lamp." + String(i);
      // Small standing proud by 2 mm: no depth tie with the painted lip, no
      // collider protrusion that could make a walking foot catch its heel.
      k.flat(lamp, "light", "white", track(x, a, a, 0.032, k.lod ? 2 : 5), 2 * h + 0.002);
      if (!k.lod)
        k.ring(
          lamp,
          "light",
          "seam",
          track(x, a, a, 0.049, 5),
          track(x, a, a, 0.032, 5),
          2 * h + 0.002,
          "view",
        );
    }
  if (k.lod === 0) {
    // Radial fastener joints deliberately stop before the hub lamp.
    for (let i = 0; i < 16; i++) {
      const t = (tau * i) / 16,
        co = Math.cos(t),
        si = Math.sin(t);
      k.flat(
        "hub.splice." + String(i),
        "splice",
        "seam",
        [
          [hub * 0.78, -0.014],
          [hub * 0.98, -0.014],
          [hub * 0.98, 0.014],
          [hub * 0.78, 0.014],
        ].map(([r = 0, b = 0]) => [co * r - si * b, z + si * r + co * b] as const),
        y + 0.002,
      );
    }
  }
}
