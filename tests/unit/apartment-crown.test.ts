import { it, expect } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { crown, form } from "@scenurgy/buildings-pack/apartments/crown";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { outlines } from "@scenurgy/buildings-pack/apartments/massing";

it("sweeps each roof across rotated rectangular and faceted plans without collapsing its apex", () => {
  for (const roof of ["flat", "hip", "sawtooth", "pavilion", "mansard", "spire"])
    for (const footprint of ["bar", "round", "soft"]) {
      const p = decodeApartment({
        roof,
        footprint,
        twist: -69,
        driftX: 4,
        pagoda: 1,
        solar: 0.81,
        dormers: 1,
        antenna: 1,
      });
      const end = outlines(p).at(-1);
      if (!end) throw Error("No roof");
      const d = new Draft(0);
      crown(d, p, "roof", end);
      expect(form(p)).toBe(roof);
      expect(d.shapes.some((s) => s.type === "Aerial")).toBe(true);
      for (const s of d.shapes)
        if (s.points) expect(new Set(s.points.map((v) => String(v))).size).toBe(s.points.length);
    }
});

it("supports a square lantern on a deck at every LOD and mounts its finial above it", () => {
  const p = decodeApartment({ roof: "spire", footprint: "oval", towerCap: 1, twist: 59 });
  const end = outlines(p).at(-1);
  if (!end) throw Error("No roof");
  for (const level of [0, 1, 2]) {
    const d = new Draft(level);
    crown(d, p, "roof", end);
    const deck = d.shapes.find((s) => s.id === "roof.cap")?.points;
    const lantern = d.shapes.find((s) => s.type === "Lantern");
    const tip = d.shapes.find((s) => s.type === "RoofFinial");
    if (!deck || !lantern || !tip) throw Error("Incomplete crown");
    const [cx, cy, cz] = lantern.center;
    const [w, h, b] = lantern.size;
    expect(tip.center[1]).toBeGreaterThan(cy + h / 2);
    for (const [i, [x, y, z]] of deck.entries()) {
      const next = deck[(i + 1) % deck.length];
      if (!next) throw Error("Open deck");
      expect(y).toBeGreaterThanOrEqual(cy - h / 2);
      const dx = next[0] - x,
        dz = next[2] - z;
      const distance = Math.abs((cx - x) * dz - (cz - z) * dx) / Math.hypot(dx, dz);
      expect(distance).toBeGreaterThan(Math.hypot(w, b) / 2);
    }
  }
});
