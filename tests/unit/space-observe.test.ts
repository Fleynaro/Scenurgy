import { expect, it } from "vitest";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { admitSpaceRequest } from "../../apps/client/games/space-launch";
import { defaultRules, eras, roster } from "../../apps/client/games/space/battle-roster";
import { battleFormation, type Battle, type Part } from "../../apps/client/games/space/battle";
import { BattleClock } from "../../apps/client/games/space/battle-clock";
import { Director, type Shot } from "../../apps/client/games/space/broadcast/director";
import { CameraRig } from "../../apps/client/games/space/broadcast/framing";
import { standing, Milestones } from "../../apps/client/games/space/broadcast/score";
import {
  SpaceFlight,
  flightFormation,
  type SpaceEvent,
} from "../../apps/client/games/space/physics";

const neutral = { throttle: 0, yaw: 0, pitch: 0, roll: 0, brake: false, boost: false, fire: false };
function fixture() {
  // Slot zero deliberately is a capital: no steering, player loss condition,
  // inertial hold, shield exemption or extra craft is allowed in that slot.
  function member(ally: boolean, capital: boolean): Part {
    return { ally, capital, duty: capital ? "carrier" : "multirole", mark: { x: 0, y: 1, z: 0 } };
  }
  const parts = [
    member(true, true),
    member(true, true),
    member(true, false),
    member(false, true),
    member(false, true),
    member(false, false),
  ];
  const seed = 859;
  const plan: Battle = { seed, observe: true, scale: 1, difficulty: "standard", parts };
  const ships = parts.map((part, i) => ({
    id: "flight-" + String(i),
    half: part.capital ? ([42, 25, 100] as const) : ([4, 2, 5] as const),
    center: [2, 0.5, -3] as const,
  }));
  const bodies = battleFormation(plan, ships, (ship) => {
    const body = flightFormation([ship], seed)[0];
    if (!body) throw Error("Missing actor");
    return body;
  });
  const events: SpaceEvent[] = [];
  const flight = new SpaceFlight(bodies, (e) => events.push(e), "surfaces", plan);
  return { plan, bodies, ships, events, flight };
}

it("admits only a closed NPC roster, irrespective of the last pilot's faction", () => {
  for (const era of ["empire", "republic"] as const) {
    const battle = { ...defaultRules, observe: true, era, side: eras[era][1] };
    const source = { battle, contacts: [], seed: 859, quality: "standard", materials: "hd" };
    const game = admitSpaceRequest(source);
    expect(game.battle?.side).toBe(eras[era][0]);
    const list = roster(battle, source.seed);
    expect([game.pilot, ...game.contacts].map((s) => s.model)).toEqual(
      list.map((c) => "star-wars/" + c.id),
    );
    expect(list.filter((m) => m.role === "fighter")).toHaveLength(defaultRules.fighters * 2);
    expect(list.filter((m) => m.role === "capital")).toHaveLength(defaultRules.capitals * 2);
    for (const value of [
      { pilot: { model: "star-wars/x-wing" } },
      { contacts: [{}] },
      { battle: { ...battle, observe: 1 } },
    ])
      expect(() => admitSpaceRequest({ ...source, ...value })).toThrow();
  }
});

it("flies both fleets with no drive or command authority, deterministically through cuts and reset", () => {
  const a = fixture(),
    b = fixture();
  const edit = new Director(a.plan);
  const before = a.flight.sample();
  expect(before.every((p) => p.drive === undefined)).toBe(true);
  for (let i = 0; i < 1500; i++) {
    a.flight.step(1 / 120, neutral);
    b.flight.step(1 / 120, {
      ...neutral,
      boost: true,
      autoRoll: true,
      fire: true,
      throttle: 1,
      pitch: 0.4,
    });
    if (i % 40 === 0) {
      b.flight.confirm(3, Vector3.Zero(), Vector3.Up());
      edit.next();
      edit.frame(b.flight.elapsed, b.flight.sample(), [], (i) => i === 2);
    }
  }
  expect(a.flight.sample()).toEqual(b.flight.sample());
  expect(a.events).toEqual(b.events);
  expect(a.events.some((e) => e.kind === "launch" && e.exchange?.from === 0)).toBe(true);
  expect(a.events.some((e) => e.kind === "launch" && !e.exchange)).toBe(false);
  expect(a.flight.sample()[0]?.position).not.toEqual(before[0]?.position);
  b.flight.reset();
  expect(b.flight.elapsed).toBe(0);
  expect(b.flight.sample()).toEqual(before);
});

it("losing fleet member zero is not defeat; field and hull denominators include lost capitals", () => {
  const { flight, plan, bodies } = fixture();
  const clock = new BattleClock(plan, bodies);
  const actors = plan.parts.map(() => ({
    position: Vector3.Zero(),
    rotation: Quaternion.Identity(),
    integrity: 1,
    shield: 1,
  }));
  const zero = actors[0],
    second = actors[1];
  if (!zero || !second) throw Error("Invalid fixture.");
  zero.integrity = 0;
  const pass = () => undefined;
  clock.step(0, actors, pass, pass);
  expect(clock.verdict).toBeUndefined();
  const poses = flight
    .sample()
    .map((p, i) => (i === 0 ? { ...p, disabled: true, integrity: 0 } : p));
  expect(standing(plan, poses, true)).toEqual({
    total: 2,
    capitals: 1,
    support: 0,
    wing: 1,
    field: 50,
    hull: 50,
  });
  expect(standing(plan, poses, false).total).toBe(3);
  second.integrity = 0;
  clock.step(1, actors, pass, pass);
  expect(clock.verdict).toBe("defeat");
});

it("cuts only with simulation time, switches on a lost subject and uses live exchanges", () => {
  const { flight, plan } = fixture();
  const director = new Director(plan),
    poses = flight.sample();
  const cues = [
    {
      age: 0.1,
      event: { kind: "launch" as const, exchange: { from: 2, to: 5, duration: 0.7, loss: 0 } },
    },
  ];
  const cabin = (i: number) => i === 2;
  const cut = (t: number) => director.frame(t, poses, cues, cabin);
  const first = cut(0);
  expect(first.angle).toBe("Fleet");
  expect(cut(0)).toBe(first);
  expect(cut(5.5).angle).toBe("Capital");
  const wing = cut(12);
  expect(wing.angle).toBe("Wing");
  expect(wing.subject).toBe(2);
  director.next();
  expect(cut(12)).toMatchObject({ angle: "Cockpit", subject: 2 });
  expect(cut(17)).toMatchObject({ angle: "Exchange", subject: 2, other: 5 });
  const lost = poses.map((p, i) => (i === 2 ? { ...p, disabled: true, integrity: 0 } : p));
  const safety = director.frame(17, lost, cues, cabin);
  expect(safety.angle).toBe("Fleet");
  director.reset();
  expect(cut(0)).toEqual(first);
  director.next();
  const subject = cut(1).subject;
  const gone = poses.map((p, i) => (i === subject ? { ...p, disabled: true, integrity: 0 } : p));
  expect(director.frame(1, gone, [], () => false).subject).not.toBe(subject);
  const end = director.frame(2, gone, [], () => false, true);
  expect(director.frame(99, gone, [], () => false, true)).toBe(end);
});

it("frames actual rotated hull bounds at tall and wide aspect and restores the cabin glass", () => {
  const { flight, ships } = fixture();
  for (const [renderWidth, renderHeight] of [
    [384, 854],
    [1366, 768],
  ] as const) {
    const engine = new NullEngine({
      renderWidth,
      renderHeight,
      textureSize: 256,
      deterministicLockstep: false,
      lockstepMaxSteps: 1,
    });
    const scene = new Scene(engine);
    try {
      scene.useRightHandedSystem = true;
      const camera = new TargetCamera("broadcast", Vector3.Zero(), scene);
      let inside = false;
      const cabin = {
        eye: [2, 1.5, -3] as const,
        inside: (v: boolean) => {
          inside = v;
        },
      };
      const mounts = ships.map((_, i) =>
        i === 2 ? { lod: "near" as const, cabin } : { lod: "far" as const },
      );
      const rig = new CameraRig(camera, ships, mounts);
      const poses = flight.sample();
      const origin = { x: -124, y: 5, z: 90 };
      const shot: Shot = { angle: "Fleet", subject: -1, other: -1, sign: -1, at: 0, duration: 4 };
      rig.frame(shot, 1.5, poses, origin);
      const vp = camera.getViewMatrix(true).multiply(camera.getProjectionMatrix(true));
      for (const [i, pose] of poses.entries()) {
        const hull = ships[i];
        if (!hull) throw Error("Missing hull.");
        const [x, y, z] = hull.half;
        const q = pose.rotation;
        for (let j = 0; j < 8; j++) {
          const point = new Vector3(j & 1 ? x : -x, j & 2 ? y : -y, j & 4 ? z : -z)
            .applyRotationQuaternion(new Quaternion(q.x, q.y, q.z, q.w))
            .addInPlaceFromFloats(
              pose.position.x - origin.x,
              pose.position.y - origin.y,
              pose.position.z - origin.z,
            );
          const clip = Vector3.TransformCoordinates(point, vp);
          expect(Math.abs(clip.x)).toBeLessThan(0.9);
          expect(Math.abs(clip.y)).toBeLessThan(0.8);
          expect(clip.z).toBeGreaterThan(-1);
          expect(clip.z).toBeLessThan(1);
        }
      }
      rig.frame({ ...shot, angle: "Cockpit", subject: 2 }, 2, poses, origin);
      expect(inside).toBe(true);
      const pilot = poses[2];
      if (!pilot) throw Error("Missing seat.");
      const q = pilot.rotation;
      const eye = Vector3.Up()
        .applyRotationQuaternion(new Quaternion(q.x, q.y, q.z, q.w))
        .addInPlaceFromFloats(
          pilot.position.x - origin.x,
          pilot.position.y - origin.y,
          pilot.position.z - origin.z,
        );
      expect(Vector3.Distance(camera.position, eye)).toBeLessThan(0.0001);
      rig.frame(shot, 3, poses, origin);
      expect(inside).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  }
});

it("only reports new scoreboard transitions and clears its memory on reset", () => {
  const marks = new Milestones();
  const poses = fixture().flight.sample();
  expect(marks.observe(poses)).toBeUndefined();
  const gone = poses.map((p, i) => (i === 0 ? { ...p, shield: 0 } : p));
  expect(marks.observe(gone)).toMatchObject({ kind: "single", message: "Shield down" });
  expect(marks.observe(gone)).toBeUndefined();
  const loss = gone.map((p, i) =>
    i === 0 ? { ...p, integrity: 0, disabled: true } : i === 1 ? { ...p, integrity: 0.24 } : p,
  );
  expect(marks.observe(loss)).toMatchObject({ kind: "single", message: "Ship lost" });
  expect(marks.observe(loss)).toBeUndefined();
  marks.reset();
  expect(marks.observe(gone)).toMatchObject({ kind: "single", message: "Shield down" });
});
