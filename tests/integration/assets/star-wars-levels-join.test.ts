import { expect, it } from "vitest";
import { buildModule, planLevel } from "@scenurgy/levels-pack";
import { matchHallMouth, planPowerHall } from "@scenurgy/star-wars-pack/levels/theed-power-core";

/**
 * Probe the built collider, not the LevelIntent or the SDK labels. Project
 * each triangle onto the XZ floor plane and interpolate Y over its footprint.
 */
function floorAt(contact: Float32Array, x: number, z: number): number {
  if (contact.length % 9 !== 0) throw RangeError("Partial contact triangle");
  let best = -Infinity;
  for (let i = 0; i < contact.length; i += 9) {
    const [
      ax = NaN,
      ay = NaN,
      az = NaN,
      bx = NaN,
      by = NaN,
      bz = NaN,
      cx = NaN,
      cy = NaN,
      cz = NaN,
    ] = contact.subarray(i, i + 9);
    const uX = bx - ax,
      uZ = bz - az,
      vX = cx - ax,
      vZ = cz - az;
    const determinant = uX * vZ - uZ * vX;
    if (Math.abs(determinant) < 1e-10) continue;
    const a = ((x - ax) * vZ - (z - az) * vX) / determinant,
      b = ((z - az) * uX - (x - ax) * uZ) / determinant;
    if (a < -1e-7 || b < -1e-7 || a + b > 1 + 1e-7) continue;
    const y = ay + a * (by - ay) + b * (cy - ay);
    if (y < 1.25) best = Math.max(best, y);
  }
  return best;
}

it("accepts an independently authored corridor arriving at the hall rather than departing from it", async () => {
  // No use of the hall's demo runs here. Reverse the direction, narrow the
  // other endpoint, use an arched profile there and retain a square hall mouth.
  const hall = planPowerHall({ radius: 22.75, portalWidth: 3.7, portalHeight: 3.4 });
  const mouth = hall.spans.find((span) => span.socket.at[2] < 0);
  if (!mouth) throw Error("Expected negative-Z hall entrance");
  const plan = planLevel({
    seed: 30919,
    rooms: [
      { id: "landing", shape: "round", width: 11, height: 4.1 },
      {
        id: "receiver",
        shape: "box",
        at: hall.cell.at,
        width: hall.cell.width,
        depth: hall.cell.depth,
        height: hall.cell.height,
      },
    ],
    links: [
      {
        id: "inbound-adapter",
        from: "landing",
        to: "receiver",
        bearing: 90,
        run: 12.4,
        width: 2.85,
        height: 3,
        profile: "arch",
        endWidth: mouth.socket.width,
        endHeight: mouth.socket.height,
        endProfile: mouth.socket.profile,
        door: "none",
      },
    ],
  });
  const run = plan.links[0];
  if (!run) throw Error("Expected separately solved arrival");
  expect(matchHallMouth(mouth.socket, run)).toBe(1);
  expect(() => matchHallMouth({ ...mouth.socket, width: mouth.socket.width + 0.1 }, run)).toThrow();

  const far = await buildModule(run, plan.seed, 2);
  const opposite = far.construction.attachments[1];
  if (!opposite) throw Error("Levels compiler did not emit the arriving attachment");
  expect(opposite.contract).toBe(mouth.port.contract);
  for (const axis of [0, 1, 2] as const)
    expect(opposite.pose.position[axis]).toBeCloseTo(mouth.port.pose.position[axis], 9);
  const rotation = opposite.pose.rotation;
  expect(
    rotation[1] * mouth.port.pose.rotation[1] + rotation[3] * mouth.port.pose.rotation[3],
  ).toBeCloseTo(0, 8);
  const [x, y, z] = mouth.socket.at;
  for (const offset of [-0.9, -0.43, 0, 0.57, 0.93])
    expect(floorAt(far.contact, x + offset, z - 0.014)).toBeCloseTo(y, 5);
  expect(floorAt(far.contact, x, z + 0.04)).toBe(-Infinity);
});
