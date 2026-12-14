import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { verifyRoadBed } from "@scenurgy/settlement-pack/transport/road-bed";
import type { RoadBedDemand } from "@scenurgy/settlement-pack/transport/road-bed";

function strip(yaw: number, x0: number, z0: number, rise: number) {
  const id = (name: string) => parseDurableId("bed:" + name, "");
  const ground = -1625;
  const length = 12000;
  const widthMm = 2500;
  const thicknessMm = 625;
  const at = (u: number, y: number, v: number): Vec3 => {
    const [x, z] = yaw === 0 ? [u, v] : yaw === 1 ? [-v, u] : yaw === 2 ? [-u, -v] : [v, -u];
    return [x + x0, y, z + z0];
  };
  const demand: RoadBedDemand = {
    road: id("street"),
    bed: id("registered-slope"),
    frame: id("survey"),
    fromMm: at(0, ground + thicknessMm, 0),
    toMm: at(length, ground + thicknessMm + rise, 0),
    widthMm,
    thicknessMm,
  };
  const road = { ...buildPlanarRoadDeck(demand), id: demand.road };
  function soil(displace = 0, inset = 0, split = false) {
    const a = widthMm / 2;
    const positions = [
      at(0, ground, -a),
      at(0, ground + displace, a - inset),
      at(length, ground + rise, a - inset),
      at(length, ground + rise, -a),
    ];
    return {
      positions: Float32Array.from(positions.flat(), (v) => v / 1000),
      indices: Uint16Array.from(split ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]),
    };
  }
  const bed = {
    id: demand.bed,
    frame: demand.frame,
    kind: "soil" as const,
    geometry: soil(),
    collision: soil(0, 0, true),
  };
  return { road, bed, demand, soil };
}

it.each([
  [0, -32500, 21625, 0],
  [1, 14375, -20750, 750],
  [2, 7625, 45500, -1250],
  [3, -14125, -51750, 500],
])(
  "proves tilted or level bedding for both separately indexed streams, yaw %s",
  (yaw, x, z, rise) => {
    const { road, bed, demand } = strip(yaw, x, z, rise);
    expect(verifyRoadBed(demand, road, bed)).toEqual({
      kind: "Verified",
      road: demand.road,
      bed: demand.bed,
    });
  },
);

it("refuses shoulder gaps, true slope mismatches, and an underside that exists only in rendering", () => {
  const { road, bed, demand, soil } = strip(1, -19000, 44125, -750);
  expect(verifyRoadBed(demand, road, { ...bed, collision: soil(0, 125, true) })).toEqual({
    kind: "Rejected",
    reason: "Gap",
    role: "bed",
    layer: "collision",
  });
  expect(verifyRoadBed(demand, road, { ...bed, geometry: soil(125) })).toEqual({
    kind: "Rejected",
    reason: "Penetration",
    role: "bed",
    layer: "geometry",
  });
  const noUnder = { ...road.collision, indices: road.collision.indices.slice(0, 6) };
  expect(verifyRoadBed(demand, { ...road, collision: noUnder }, bed)).toEqual({
    kind: "Rejected",
    reason: "Gap",
    role: "road",
    layer: "collision",
  });
});

it("does not substitute land from a different frame or decode a cancelled proof", () => {
  const { road, bed, demand } = strip(0, 1000, 1750, 0);
  expect(verifyRoadBed(demand, road, { ...bed, frame: road.id })).toEqual({
    kind: "Rejected",
    reason: "Scope",
  });
  expect(
    verifyRoadBed({ ...demand, toMm: [64125, demand.toMm[1], demand.toMm[2]] }, road, bed),
  ).toEqual({ kind: "Rejected", reason: "Profile" });
  expect(() => verifyRoadBed(demand, road, bed, AbortSignal.abort())).toThrow();
});
