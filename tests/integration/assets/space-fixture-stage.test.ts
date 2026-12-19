import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { admitSpaceRequest } from "../../../apps/client/games/space-launch";
import { debit } from "../../../apps/client/games/space/battle";
import { deployment } from "../../../apps/client/games/space/battle-fleet";
import { defaultRules } from "../../../apps/client/games/space/battle-roster";
import { buildFleet } from "../../../apps/client/games/space/fleet";
import { SpaceFlight } from "../../../apps/client/games/space/physics";
import { worldContact } from "../../../apps/client/games/space/surface-contact";

const idle = {
  throttle: 0, pitch: 0, yaw: 0, roll: 0, fire: false, brake: false, boost: false,
};

it("launches an actual carrier and settles an existing surface receipt once, including reset", async () => {
  const request = admitSpaceRequest({
    pilot: { model: "star-wars/vulture-droid" },
    contacts: [],
    seed: 103,
    quality: "eco",
    materials: "standard",
    battle: { ...defaultRules, fighters: 2, capitals: 2, support: false, side: "separatists" },
  });
  const { ships, battle } = await buildFleet(request);
  if (!battle) throw Error("No live board");
  const bodies = deployment(ships, request.seed, battle);
  const i = ships.findIndex((s) => s.profile.id === "venator");
  const part = battle.parts[i], hull = ships[i];
  if (!part || !hull || !hull.fixtures?.length || part.ally) throw Error("Missing carrier");
  const surfaces = new GallerySurfaceIndex();
  for (const mesh of hull.meshes) surfaces.add(mesh);
  const site = surfaces.pick([300, -24, -528], [-1, 0, 0], 620);
  if (!site) throw Error("Original display sample unavailable");
  expect(site.part).toBe("starboardMainDrive");
  const flight = new SpaceFlight(bodies, undefined, "surfaces", battle);
  const read = () => {
    const pose = flight.sample()[i];
    if (!pose) throw Error("Missing occurrence");
    return pose;
  };
  const step = () => flight.step(1 / 120, idle);
  for (let j = 0; j < 60; j++) step();
  const pose = read();
  const { position, direction } = worldContact(pose, hull.center, site.point, site.normal);
  const commit = () => flight.confirm(i, position, direction, site.part);
  for (let j = 0; read().shield && j < 50; j++) commit();
  expect(read().shield).toBe(0);
  expect(read().integrity).toBe(1);
  expect(read().offline).toEqual([]);
  commit();
  commit();
  expect(read().offline).toEqual([]);
  commit();
  expect(read().offline).toEqual([site.part]);
  expect(read().integrity).toBeCloseTo(1 - 3 * debit(part, 0, 0.22).hull, 10);
  expect(flight.sample().every((p, j) => j === i || !p.offline?.length)).toBe(true);

  // The cinematic transition is a deterministic fixture replay, not a claim
  // that a player reached every outlet during a live game.
  for (const fixture of hull.fixtures) {
    if (fixture.kind !== "drive" || fixture.id === site.part) continue;
    const frame = worldContact(pose, hull.center, fixture.point, site.normal);
    for (let j = 0; j < 3; j++) flight.confirm(i, frame.position, frame.direction, fixture.id);
  }
  expect(read().offline).toHaveLength(8);
  const start = read();
  expect(start.speed).toBeGreaterThan(0.01);
  const angle = (p: typeof start) => Quaternion.FromArray([p.rotation.x, p.rotation.y, p.rotation.z, p.rotation.w]);
  let last = start;
  for (let j = 1; j <= 1440; j++) {
    step();
    const now = read();
    const change = Math.abs(Quaternion.Dot(angle(last), angle(now)));
    if (change < 0.99999 || now.speed > last.speed + 1e-6) throw Error("Abrupt cinematic handoff");
    if (j === 480) expect(now.speed).toBeGreaterThan(0.2 * start.speed);
    last = now;
  }
  expect(last.disabled).toBe(false);
  expect(last.speed).toBeLessThan(0.0001);
  expect(Vector3.Distance(
    new Vector3(start.position.x, start.position.y, start.position.z),
    new Vector3(last.position.x, last.position.y, last.position.z),
  )).toBeGreaterThan(0.1);
  flight.reset();
  expect(read().shield).toBe(1);
  expect(read().integrity).toBe(1);
  expect(read().offline).toEqual([]);
}, 20000);
