import {
  projectStreet,
  raisedCrossing,
  Skyline,
  type RouteSpec,
} from "@scenurgy/generation-pack/urban";
import { projectRoadway } from "@scenurgy/routes-pack/roadway";
import { describe, expect, it } from "vitest";

const city = { region: "russia", era: "modern", density: 0.71 } as const;
const address = { seed: 19757, routeTransform: { x: -193.4, z: -47.125, yaw: 0.397 } };
type Run = ReturnType<typeof projectStreet>;
const arm = (width: number): RouteSpec => ({
  nodes: [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 104 },
  ],
  links: [{ from: 0, to: 1, width }],
});
const layer = (r: Run, name: string) => r.meshes.find((m) => m.material === "routes:" + name);
const parts = (r: Run, text: string) =>
  r.meshes.flatMap(
    (m) => m.surfaces?.filter((s) => s.part.includes(text)).map((s) => s.part) ?? [],
  );
const bytes = (r: Run) =>
  r.meshes.reduce(
    (n, m) => n + m.positions.byteLength + m.indices.byteLength + (m.normals?.byteLength ?? 0),
    0,
  );
const luminance = (r: Run, material = "road") => {
  const m = layer(r, material);
  if (!m) throw Error("No real road layer: " + material);
  return m.color[0] * 0.21 + m.color[1] * 0.72 + m.color[2] * 0.07;
};

describe("regional asphalt, measured on native route buffers", () => {
  it.each([0, 1, 2] as const)(
    "grades quiet, through and arterial streets without moving support at LOD %i",
    (lod) => {
      const road = (width: number) => projectStreet(arm(width), city, lod, undefined, address);
      const service = road(6),
        access = road(8.8),
        collector = road(10.6),
        avenue = road(17);
      for (const quiet of [service, access]) {
        expect(layer(quiet, "paint")).toBeUndefined();
        expect(layer(quiet, "divider")).toBeUndefined();
      }
      expect(parts(collector, ".median.")).toHaveLength(1);
      expect(parts(collector, ".edge")).toEqual([]);
      expect(parts(avenue, ".median.")).toHaveLength(2);
      expect(parts(avenue, ".edge")).toHaveLength(2);
      expect(parts(avenue, ".dash.").length).toBeGreaterThan(1);
      const center = layer(collector, "divider");
      if (!center) throw Error("The collector has no centre stripe");
      const x = Array.from(center.positions).filter((_, i) => i % 3 === 0);
      expect(Math.max(...x) - Math.min(...x)).toBeCloseTo(0.09, 6);
      expect(luminance(service)).toBeGreaterThan(luminance(access));
      expect(luminance(access)).toBeGreaterThan(luminance(collector));
      expect(luminance(collector)).toBeGreaterThan(luminance(avenue));
      for (const width of [6, 8.8, 10.6, 17]) {
        const original = projectStreet(arm(width), { region: "american" }, lod, undefined, address);
        const current = road(width);
        expect(current.contact).toEqual(original.contact);
        expect(current.ports).toEqual(original.ports);
        expect(bytes(current)).toBeLessThanOrEqual(bytes(original));
        expect(layer(current, "road")?.stock).toBe("rolled-asphalt");
        expect(layer(original, "road")?.stock).toBe("asphalt");
        expect(luminance(current, "walk") - luminance(current)).toBeGreaterThan(0.13);
      }
    },
  );

  it("keeps surveyed zebras, directed slip arrows and real outlet joins", () => {
    const cross: RouteSpec = {
      nodes: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 14 },
        { x: 14, y: 0, z: 0 },
        { x: 0, y: 0, z: -14 },
        { x: -14, y: 0, z: 0 },
      ],
      links: [10.6, 8.8, 10.6, 8.8].map((width, i) => ({
        from: 0,
        to: i + 1,
        width,
        crossing: true,
      })),
    };
    const old = projectStreet(cross, {}, 1),
      now = projectStreet(cross, city, 1);
    expect(parts(now, ".crossing.")).toEqual(parts(old, ".crossing."));
    expect(parts(now, ".crossing.").length).toBeGreaterThan(12);
    expect(parts(now, ".edge")).toEqual([]);
    expect(now.joins).toBe(old.joins);
    // The obstacle at each zebra is deliberately removed. Only the
    // walk tapers: lane support and all receiving sockets still coincide.
    expect(parts(now, ".zebra-ramp")).toHaveLength(8);
    expect(now.ports).toEqual(old.ports);
    expect(layer(now, "road")?.positions).toEqual(layer(old, "road")?.positions);
    expect(layer(now, "verge")?.positions).toEqual(layer(old, "verge")?.positions);
    expect(projectStreet(cross, { ...city, urbanDetail: 0 }, 1).contact).toEqual(old.contact);
    const ramp = raisedCrossing({ across: 83, along: 112, rise: 6.45, turn: 14 });
    const through = projectStreet(ramp, city, 2);
    expect(parts(through, ".forward.").length).toBeGreaterThan(0);
    expect(parts(through, ".forward.")).toEqual(parts(projectStreet(ramp, {}, 2), ".forward."));
  });

  it("follows the matched straight through pair at a T, independent of storage direction", () => {
    const tee: RouteSpec = {
      nodes: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 24 },
        { x: 24, y: 0, z: 0 },
        { x: 0, y: 0, z: -24 },
      ],
      links: [
        { from: 0, to: 2, width: 17 },
        { from: 1, to: 0, width: 8.8 },
        { from: 0, to: 3, width: 8.8 },
      ],
    };
    const native = (route: RouteSpec) => projectStreet(route, city, 1, undefined, address);
    const joined = native(tee);
    expect(parts(joined, "hub.n0.apron")).toHaveLength(1);
    expect(parts(joined, ".edge")).toHaveLength(2);
    expect(joined.contact).toEqual(projectStreet(tee, {}, 1).contact);
    expect(layer(joined, "road")?.color).toEqual(layer(native(arm(8.8)), "road")?.color);
    const reordered: RouteSpec = {
      ...tee,
      links: tee.links.map((span) => ({ ...span, from: span.to, to: span.from })).reverse(),
    };
    expect(layer(native(reordered), "road")?.color).toEqual(layer(joined, "road")?.color);
    // A fork with no matching through pair may not borrow the lee arm's
    // wearing course. Widen one arm to an explicitly through section.
    const asym: RouteSpec = {
      ...tee,
      links: tee.links.map((span, n) => (n === 1 ? { ...span, width: 10.6 } : span)),
    };
    const fallback = native(asym);
    expect(layer(fallback, "road")?.color).toEqual(layer(native(arm(17)), "road")?.color);
  });

  it("keeps repairs below the old line reserve and the same real wheel depressions", () => {
    const wet = { roadWear: 1, wetness: 1 };
    const updated = projectStreet(arm(10), { ...city, ...wet }, 0, undefined, address);
    const previous = projectStreet(arm(10), wet, 0, undefined, address);
    expect(parts(updated, ".rut.").length).toBeGreaterThan(0);
    expect(updated.contact).toEqual(previous.contact);
    expect(layer(updated, "repair")?.positions).toEqual(layer(previous, "repair")?.positions);
    expect(layer(updated, "repair")?.stock).toBe("rolled-asphalt");
    expect(luminance(updated, "repair")).toBeLessThan(luminance(updated) * 0.9);
    const mid = projectStreet(arm(10), { ...city, roadWear: 0.55 }, 1, undefined, address);
    expect(luminance(mid, "repair")).toBeLessThan(luminance(mid) * 0.9);
    expect(layer(mid, "puddle")).toBeUndefined();
    for (const invalid of [{ paintReserve: 0.7 }, { repairTone: -1 }])
      expect(() =>
        projectRoadway({ length: 24 }, {}, 1, undefined, undefined, {
          ...wet,
          ...invalid,
          seed: 1,
          world: address.routeTransform,
        }),
      ).toThrow(/exposure/u);
  });

  it("matches dry and damp skyline pigment across seeds; leaves other regions and eras alone", () => {
    const route = arm(8.8);
    const tones = new Set<number>();
    for (const seed of [0, 1, 6, 101, 176, 138]) {
      for (const wetness of [0, 0.65]) {
        const context = { ...city, wetness };
        const native = projectStreet(route, context, 1, undefined, { ...address, seed });
        const sky = new Skyline({ x: 0, z: 0 });
        sky.road(
          {
            id: "access",
            source: "estate",
            classId: "road",
            at: { x: 0, y: 0, z: 0 },
            yaw: 0,
            route,
          },
          context,
          undefined,
          seed,
        );
        const colors = sky.finish()?.colors;
        const asphalt = layer(native, "road");
        if (!asphalt || !colors) throw Error("Missing native or remote road");
        for (const i of [0, 1, 2] as const)
          expect(colors[i]).toBeCloseTo(asphalt.color[i] ** 2.2, 6);
        if (!wetness) tones.add(luminance(native));
      }
    }
    expect(tones.size).toBe(2);
    expect(projectStreet(route, { region: "american" }, 2)).toEqual(projectStreet(route, {}, 2));
    expect(projectStreet(route, { ...city, era: "medieval" }, 1)).toEqual(
      projectStreet(route, { era: "medieval" }, 1),
    );
  });
});
