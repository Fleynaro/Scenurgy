import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { buildHallShell } from "@scenurgy/settlement-pack/hall-shell";
import { buildHallStair } from "@scenurgy/settlement-pack/hall-stair";
import { expect, it } from "vitest";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { StairFlight } from "../../../apps/client/physics/traversal";
import { capOwner, obstructedOpening } from "../hall/hall-native-world";
import { withNativeContacts } from "./native-contact-chamber";
import type { IndexedContact } from "./native-contact-chamber";

const frame = parseDurableId("review:stairs", "");
const anchor = { frame, westMm: 2125, centerZmm: 9250, floorMm: 2125 };
const lower = parseDurableId("motion:lower", ""),
  stair = parseDurableId("motion:stair", "");
const actor = {
  height: 1.8,
  radius: 0.35,
  stepMetres: 0.1,
  maxGrade: 0.5,
  skinMetres: 0.02,
  groundSearchMetres: 0.3,
  endpointError: 1e-5,
};
const first: Vec3 = [5.125, 2.125, 5.75];
const turn = ([x, y, z]: Vec3): Vec3 => [z, y, -x];
type Failure = "cap" | "low" | "wrong-owner" | "clear";
function setup(rotate: boolean, mode: Failure) {
  const point = rotate ? turn : (p: Vec3) => p;
  const flight: StairFlight = {
    frame,
    lower,
    stair,
    first: point(first),
    count: 16,
    rise: 0.1875,
    going: 0.3125,
    width: 1.5,
    axis: rotate ? "z" : "x",
    direction: rotate ? -1 : 1,
  };
  const contact = (s: IndexedContact, dy = 0) => {
    const p = s.positions.slice();
    for (let i = 0; i < p.length; i += 3)
      p.set(point([Number(p[i]), Number(p[i + 1]) + dy, Number(p[i + 2])]), i);
    return { positions: p, indices: s.indices };
  };
  const chamber = {
    frame,
    profile: { ...actor, maxDistance: 32 },
    covered: { min: [-32, -10, -32], max: [32, 32, 32] } as const,
    bodies: [
      { owner: lower, contact: contact(buildHallShell(anchor).collision) },
      {
        owner: mode === "wrong-owner" ? capOwner : stair,
        contact: contact(buildHallStair(anchor).collision, mode === "low" ? -0.03 : 0),
      },
      ...(mode === "cap" ? [{ owner: capOwner, contact: contact(obstructedOpening(anchor)) }] : []),
    ],
  };
  return { flight, chamber, spawn: point([4.525, 3.125, 5.675]) };
}

it.each([false, true])(
  "climbs and descends every real nosing without resetting, rotated = %s",
  async (rotate) => {
    const { chamber, flight, spawn } = setup(rotate, "clear");
    await withNativeContacts(chamber, (_, { scene, domain }) => {
      let tick = domain.tick;
      const current = () => ({ ...domain, tick });
      const controller = createGroundedTraversal(scene, current, actor, undefined, [flight]);
      try {
        const start = controller.reset(current(), spawn);
        expect(start).toMatchObject({ kind: "Placed", pose: { support: lower } });
        const height = () => controller.snapshot()?.centre[1] ?? NaN;
        const forward = rotate ? ([0, -1] as const) : ([1, 0] as const);
        for (const sign of [1, -1]) {
          let rises = 0,
            last = height(),
            held = 0;
          for (let i = 0; i < 145 && rises < 16; i++) {
            tick++;
            const result = controller.step(current(), [sign * forward[0], sign * forward[1]]);
            if (result.kind === "Idle") {
              held++;
              continue;
            }
            if (result.kind !== "Moved")
              throw Error(JSON.stringify({ result, at: controller.snapshot() }));
            if (Math.abs(height() - last) > 0.001) {
              expect(height() - last).toBeCloseTo(sign * 0.1875, 4);
              expect(result.pose.support).toBe(sign === -1 && rises === 15 ? lower : stair);
              expect(held).toBeGreaterThanOrEqual(4);
              rises++;
            }
            last = height();
            held = 0;
          }
          expect(rises).toBe(16);
          expect(height()).toBeCloseTo(first[1] + 0.92 + (sign === 1 ? 3 : 0), 4);
          // Travel onto the upper flat before turning; descent can't rely on retained foot history.
          if (sign === 1)
            for (let i = 0; i < 7; i++) {
              tick++;
              expect(controller.step(current(), forward).kind).toBe("Moved");
            }
        }
        const pose = controller.snapshot();
        expect(controller.step({ ...current(), epoch: 99 }, forward)).toEqual({
          kind: "Incomplete",
          reason: "stale",
        });
        expect(controller.snapshot()).toBe(pose);
      } finally {
        controller.dispose();
        controller.dispose();
      }
      expect(() => controller.reset(current(), spawn)).toThrow(/Released/u);
    });
  },
);

it.each(["cap", "wrong-owner", "low"] as const)(
  "rejects a %s before offering flight readiness",
  async (mode) => {
    const { chamber, flight, spawn } = setup(true, mode);
    await withNativeContacts(chamber, (_, { scene, domain }) => {
      const controller = createGroundedTraversal(scene, () => domain, actor, undefined, [flight]);
      try {
        const result = controller.reset(domain, spawn);
        expect(result).toMatchObject(
          mode === "cap"
            ? { kind: "Blocked", owner: capOwner, reason: "obstacle" }
            : { kind: "Blocked", reason: "transition", owner: mode === "low" ? stair : capOwner },
        );
        expect(controller.snapshot()).toBeUndefined();
      } finally {
        controller.dispose();
      }
    });
  },
);

it("does not auto-climb an unregistered obstruction or accept oversized links", async () => {
  const { chamber, flight, spawn } = setup(false, "clear");
  await withNativeContacts(chamber, (_, { scene, domain }) => {
    const controller = createGroundedTraversal(scene, () => domain, actor);
    try {
      expect(controller.reset(domain, spawn).kind).toBe("Placed");
      for (let i = 0; i < 8; i++) controller.step(domain, [1, 0]);
      expect(controller.step(domain, [1, 0])).toMatchObject({ kind: "Blocked", owner: stair });
      expect(controller.snapshot()?.support).toBe(lower);
    } finally {
      controller.dispose();
    }
    for (const invalid of [
      [flight, flight],
      [{ ...flight, rise: 0.4 }],
      [{ ...flight, count: 128 }],
    ]) {
      expect(() => createGroundedTraversal(scene, () => domain, actor, undefined, invalid)).toThrow(
        /flight/u,
      );
    }
  });
});

it("cannot bank a cancelled stride or trust the step owner from the placement rehearsal", async () => {
  const { chamber, flight } = setup(false, "clear");
  await withNativeContacts(chamber, (_, { scene, domain }) => {
    let tick = domain.tick,
      moved = false;
    const current = () => ({
      ...domain,
      tick,
      owners: {
        get: (body: Parameters<typeof domain.owners.get>[0]) => {
          const id = domain.owners.get(body);
          return id === stair && moved ? capOwner : id;
        },
      },
    });
    const step = () => {
      tick++;
      return controller.step(current(), [1, 0]);
    };
    const controller = createGroundedTraversal(scene, current, actor, undefined, [flight]);
    try {
      expect(controller.reset(current(), [first[0] - 0.3095, first[1] + 1, first[2]]).kind).toBe(
        "Placed",
      );
      const origin = controller.snapshot();
      for (let i = 0; i < 4; i++) expect(step().kind).toBe("Idle");
      tick++; // no directional input on this tick
      expect(step().kind).toBe("Idle");
      expect(controller.snapshot()).toBe(origin);
      for (let i = 0; i < 3; i++) expect(step().kind).toBe("Idle");
      moved = true;
      expect(step()).toMatchObject({ kind: "Blocked", reason: "transition", owner: capOwner });
      expect(controller.snapshot()).toBe(origin);
      moved = false;
      expect(step().kind).toBe("Idle");
      expect(controller.snapshot()).toBe(origin);
    } finally {
      controller.dispose();
    }
  });
});
