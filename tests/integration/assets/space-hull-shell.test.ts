import { expect, it } from "vitest";
import { Hull, sweep } from "../../../apps/client/games/space/contacts";
import { buildFleet } from "../../../apps/client/games/space/fleet";
import { deployment } from "../../../apps/client/games/space/battle-fleet";
import { transfer } from "../../../apps/client/games/worker-assembly";

const v = (x = 0, y = 0, z = 0) => ({ x, y, z });

it("passes the real wedge and open bay without ignoring the skin, shutters or roof", async () => {
  const source = await buildFleet({
    pilot: { model: "star-wars/vulture-droid" },
    contacts: [
      { model: "star-wars/star-destroyer" },
      { model: "star-wars/star-destroyer", preset: "Sealed hangar" },
    ],
    quality: "eco",
    materials: "standard",
    seed: 17,
  });
  const fleet = structuredClone(source, { transfer: transfer(source) });
  const [fighter, open, closed] = deployment(fleet.ships, 17);
  const ship = fleet.ships[1];
  if (!fighter || !open?.contactShell || !closed?.contactShell || !ship)
    throw Error("Missing native collision drawings");
  expect(fighter.contactShell).toBeUndefined();
  expect(open.contactShell).not.toBe(closed.contactShell);
  expect(open.contactShell.triangles.length / 9).toBeGreaterThan(1000);
  expect(open.contactShell.triangles.byteLength + open.contactShell.nodes.byteLength).toBeLessThan(512 * 1024);
  // Offset by the original pivot to check drawing coordinates directly.
  const pose = { position: v(...ship.center), rotation: { x: 0, y: 0, z: 0, w: 1 } };
  const star = new Hull({ ...open, ...pose });
  const shut = new Hull({ ...closed, ...pose });
  const legacy = new Hull({
    id: open.id,
    half: open.half,
    ...pose,
    ...(open.hits && { hits: open.hits }),
  });
  const flank = new Hull({ ...fighter, position: v(185, 0, 600), velocity: v(0, 0, 100) });
  expect(sweep(flank, legacy, 1)).toBeDefined();
  expect(sweep(flank, star, 1)).toBeUndefined();
  flank.velocity.set(-400, 0, 0);
  const face = sweep(flank, star, 0.7);
  expect(face?.at.x).toBeGreaterThan(45);
  expect(face?.at.x).toBeLessThan(75);
  const bay = new Hull({ ...fighter, position: v(0, -120, 94), velocity: v(0, 200, 0) });
  expect(sweep(bay, legacy, 0.5)).toBeDefined();
  expect(sweep(bay, star, 0.5)).toBeUndefined();
  expect(sweep(bay, star, 1)?.at.y).toBeCloseTo(20, 2);
  const door = sweep(bay, shut, 0.5);
  expect(door?.at.y).toBeLessThan(-50);
  expect(door?.at.y).toBeGreaterThan(-70);
}, 30_000);
