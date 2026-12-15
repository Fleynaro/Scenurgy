import { expect, it } from "vitest";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { survey } from "@scenurgy/buildings-pack/apartments/survey";

const base = {
  width: 17.1,
  depth: 13,
  floors: 4,
  doorWidth: 1.35,
  groundUse: "hospitality",
  guestFloors: 2,
  interior: false,
};
it.each(["soft", "bar"])(
  "keeps street, overnight and private floors separate on a %s",
  (footprint) => {
    const p = decodeApartment({ ...base, footprint, roundness: 0.31, facets: 2 });
    for (const lod of [0, 1, 2]) {
      const { d } = survey(p, 401, lod, 0, undefined, undefined, true);
      const names = d.galleryControls.map((c) => c.label);
      expect(names).toEqual(expect.arrayContaining(["Guest entrance", "Street tenant entrance"]));
      const leases = d.galleryControls.filter((c) => c.label.includes("entrance"));
      expect(new Set(leases.map((c) => JSON.stringify(c.path))).size).toBe(2);
      const all = Array.from(d.groups.values());
      const doors = all.filter((w) => w.type === "ExteriorDoor");
      expect(doors).toHaveLength(2);
      expect(Math.max(...doors.map((w) => w.position[0]))).toBe(0);
      expect(Math.min(...doors.map((w) => w.position[0]))).toBeLessThan(-2 * p.doorWidth);
      expect(new Set(d.shapes.filter((s) => s.type === "Sign").map((s) => s.id)).size).toBe(2);
      const windows = all.filter((w) => w.type === "Window");
      const floor = (n: number) =>
        windows.filter((w) => Math.floor(w.position[1] / p.storeyHeight) === n);
      expect(floor(0).some((w) => w.windowUse === "dining")).toBe(true);
      for (const n of [1, 2]) {
        expect(floor(n).length).toBeGreaterThan(3);
        expect(floor(n).every((w) => w.windowUse === "hotel")).toBe(true);
      }
      expect(floor(3).length).toBeGreaterThan(3);
      expect(floor(3).every((w) => !w.windowUse || w.windowUse === "residential")).toBe(true);
    }
  },
);

it("never cuts a second street door through an apartment, narrow nose or ordinary lease", () => {
  for (const change of [
    { interior: true },
    { footprint: "oval", facets: 7 },
    { guestFloors: 0 },
    { groundUse: "private" },
  ]) {
    const { d } = survey(decodeApartment({ ...base, ...change }), 3, 0);
    expect(Array.from(d.groups.values()).filter((w) => w.type === "ExteriorDoor")).toHaveLength(1);
  }
  for (const guestFloors of [-1, 2.5, 100])
    expect(() => decodeApartment({ guestFloors })).toThrow();
});
