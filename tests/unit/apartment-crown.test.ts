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
