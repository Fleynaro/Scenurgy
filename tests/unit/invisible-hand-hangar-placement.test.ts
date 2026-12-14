import { expect, it } from "vitest";
import { parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import {
  assertParkingClear,
  decodeParking,
  mapParking,
  parkedBounds,
  planParking,
  storyParking,
  upright,
  verifyHangarMount,
  type DeckMount,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-scene/placement";

const ids = (key: string) => parseLocalId(key, "/fixture");
const deckMount = parseSymbol("star-wars:hand.deckMount", "/fixture");
function pad(id: string, at: Vec3): DeckMount {
  return {
    id,
    at,
    kind: "pad",
    port: {
      id: ids(id),
      part: ids("pad"),
      required: true,
      contract: deckMount,
      version: 1,
      tolerance: 0.0001,
      pose: upright(at),
    },
  };
}
const mounts = [
  ...[-18, 18].flatMap((x) =>
    [-25, 0, 25].map((z) =>
      pad(`pad.${x < 0 ? "port" : "starboard"}.${String(z + 25)}`, [x, 0, z]),
    ),
  ),
];

it("keeps the two identifiable Eta-2 liveries, separates map dressing, and resolves a shuffled deck", () => {
  const film = planParking(mounts, storyParking);
  const map = planParking(mounts, mapParking);
  expect(film).toEqual(planParking([...mounts].reverse(), storyParking));
  expect(film.map(({ order }) => order.craft)).toEqual(["eta-2", "eta-2", "mtt"]);
  expect(film.slice(0, 2).map(({ order }) => order.livery)).toEqual(["anakin", "obi-wan"]);
  expect(map.at(-1)?.order.craft).toBe("vulture");
  expect(new Set(map.map(({ mount }) => mount.id)).size).toBe(4);
});
it("fails closed on a repeated, missing, unsupported or wrong-version berth", () => {
  const [one] = storyParking;
  if (!one) throw Error("Missing parking fixture");
  expect(() => planParking(mounts, [one, { ...one, id: "another" }])).toThrow(/occupied/);
  expect(() => planParking([], storyParking)).toThrow(/Missing/);
  expect(() => planParking(mounts, [{ ...one, scale: 0.7 }])).toThrow(/Invalid/);
  const incompatible = mounts.map((m) => ({ ...m, port: { ...m.port, version: 2 } }));
  expect(() => planParking(incompatible, storyParking)).toThrow(/attachment/);
});
it("measures the rotated footprint and rejects disconnected mounts and overlapping bodies", () => {
  const local = { min: [-2, 0, -4], max: [2, 4, 4] } as const;
  const outer = { min: [-20, -0.2, -25], max: [20, 15, 25] } as const;
  const host = pad("port", [8, 0, 0]).port;
  const solved = upright([8, 0, 0], Math.PI / 2);
  const child = { ...host, pose: upright([0, 0, 0]) };
  expect(() => {
    verifyHangarMount(host, child, solved, solved);
  }).not.toThrow();
  const moved = upright([8, 0, -0.01], Math.PI / 2);
  expect(() => {
    verifyHangarMount(host, child, moved, moved);
  }).toThrow(/fit mount/);
  const box = parkedBounds(local, solved);
  expect(box.min[0]).toBeCloseTo(4);
  expect(box.max[0]).toBeCloseTo(12);
  expect(() => {
    assertParkingClear("valid", box, outer, []);
  }).not.toThrow();
  expect(() => {
    assertParkingClear("bad", box, outer, [box]);
  }).toThrow(/overlaps/);
  expect(() => {
    assertParkingClear("far", parkedBounds(local, upright([21, 0, 0])), outer, []);
  }).toThrow(/exceeds/);
});

it("admits explicit edited JSON without accepting duplicate keys or invented roles", () => {
  expect(decodeParking(JSON.stringify(mapParking))).toEqual(mapParking);
  const field = { id: "unit", craft: "eta-2", heading: 10, berth: { id: "pad.port.25" } };
  expect(planParking(mounts, decodeParking(JSON.stringify([field])))[0]?.mount.id).toBe(
    "pad.port.25",
  );
  expect(() => decodeParking('[{"id":"one","id":"two"}]')).toThrow();
  expect(() => decodeParking(JSON.stringify([{ ...field, seat: 0 }]))).toThrow(/Unsupported/);
  expect(() => decodeParking(JSON.stringify([{ ...field, craft: "someShip" }]))).toThrow(/Invalid/);
  expect(() =>
    decodeParking(
      JSON.stringify([{ ...field, berth: { id: "pad.port.25", bank: "port", index: 0 } }]),
    ),
  ).toThrow(/Invalid berth/);
  expect(() => decodeParking(JSON.stringify(Array.from({ length: 25 }, () => field)))).toThrow();
});
