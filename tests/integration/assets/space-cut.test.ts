import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { DamageStock } from "../../../apps/client/games/space/damage-stock";
import { localScar } from "../../../apps/client/games/space/damage-view";
import {
  SpaceFlight,
  flightFormation,
  type SpaceEvent,
} from "../../../apps/client/games/space/physics";
import { transfer } from "../../../apps/client/games/worker-assembly";

it("maps a real broadside game cue into independent persistent Models stock", async () => {
  const pilot = await buildFlight("x-wing", { damage: false, geometry: "standard", lod: "near" });
  const contact = await buildFlight("venator", { damage: false, geometry: "eco", lod: "far" });
  const events: SpaceEvent[] = [];
  const sim = new SpaceFlight(
    flightFormation(
      [
        { ...pilot, id: "flight-0" },
        { ...contact, id: "flight-1" },
      ],
      9,
    ),
    (e) => events.push(e),
  );
  sim.step(1 / 120, {
    roll: 0,
    pitch: 0,
    yaw: 0,
    throttle: 0,
    boost: false,
    brake: false,
    fire: true,
  });
  const e = events.find((e) => e.kind === "hit");
  const pose = sim.sample()[1];
  if (!e || !pose) throw Error("Missing remote contact");
  const stock = new DamageStock();
  const cue = {
    ...localScar(e, pose, contact.center),
    index: 1,
    selection: { model: "star-wars/venator" },
    geometry: "standard",
    bump: false,
  } as const;
  const first = await stock.edit(cue);
  if (first.status !== "cut") throw Error(first.status);
  expect(first.pieces.length).toBeGreaterThan(0);
  expect(first.pieces.length).toBeLessThanOrEqual(12);
  expect(first.draws.length).toBeGreaterThan(contact.model.meshes.length);
  const packet = structuredClone(first);
  structuredClone(packet, { transfer: transfer(packet) });
  const second = await stock.edit(cue);
  if (second.status !== "cut") throw Error(second.status);
  expect(second.draws.length).toBeGreaterThan(0);
  expect(second.draws.length).toBeLessThan(first.draws.length);
  expect(
    second.draws.some(
      ({ mesh, index }) => mesh.indices.length !== first.draws[index]?.mesh.indices.length,
    ),
  ).toBe(true);
  expect(contact.model.fracture).toBeUndefined();
}, 30000);
