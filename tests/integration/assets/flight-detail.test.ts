import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet, drawContact, type Appearance } from "../../../apps/client/games/space/fleet";

function triangles(ship: Appearance) {
  return ship.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
}

it("launches the default capital contact with real Near geometry but stable flight bodies", async () => {
  const selection = { model: "star-wars/venator" };
  const fleet = await buildFleet({
    pilot: { model: "star-wars/x-wing" },
    contacts: [selection, { model: "star-wars/invisible-hand" }],
    quality: "standard",
    materials: "hd",
    seed: 15,
  });
  const [, ship] = fleet.ships;
  if (!ship) throw Error("Missing contact");
  const proxy = await buildFlight("venator", { lod: "far", geometry: "eco" });
  const mid = await drawContact({ selection, lod: "mid", quality: "standard" });
  const far = await drawContact({ selection, lod: "far", quality: "standard" });
  expect(fleet.ships.map((s) => s.lod)).toEqual(["near", "near", "mid"]);
  expect(triangles(ship)).toBeGreaterThan(triangles(mid));
  expect(triangles(mid)).toBeGreaterThan(triangles(far));
  expect(ship.hits).toEqual(proxy.hits);
  expect(ship.half).toEqual(proxy.half);
  expect(ship.center).toEqual(proxy.center);
  expect(ship.pilot).toBeUndefined();
}, 30000);

it("keeps a tiny distant contact cheap, including a duplicate asset of the occupied player", async () => {
  const pilot = { model: "star-wars/tie-fighter" };
  const { ships } = await buildFleet({
    pilot,
    contacts: [{ model: "star-wars/acclamator" }, pilot],
    quality: "eco",
    materials: "eco",
    seed: 27,
  });
  expect(ships.map((s) => s.lod)).toEqual(["near", "near", "far"]);
  expect(ships[2]?.pilot).toBeUndefined();
  expect(ships[2]?.profile.id).toBe(ships[0]?.profile.id);
}, 30000);
