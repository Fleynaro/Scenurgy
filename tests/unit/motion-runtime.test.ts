import { expect, it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import {
  checkpointMotion,
  restoreMotion,
  MotionBatch,
  cueOnContact,
} from "@scenurgy/asset-runtime";
import type { AssetRig, MotionRequest } from "@scenurgy/asset-sdk";
const rig: AssetRig = {
  joints: [{ id: "hips", parent: -1, at: [0, 1, 0] }],
  clips: [],
  channels: [],
  expressions: [],
  focus: { at: [0, 1, 0], radius: 0.1 },
};
const score: MotionRequest = {
  version: 1,
  duration: 3,
  seed: 1,
  tracks: [
    {
      id: "walk",
      kind: "root",
      move: [
        0,
        0,
        {
          keys: [
            [0, 0],
            [1, 2],
          ],
        },
      ],
    },
  ],
  events: [{ time: 0.4, id: "mark" }],
  props: [
    {
      id: "wheel",
      shape: "ring",
      size: [0.3, 0.3, 0.1],
      color: "#deabcd",
      target: { space: "world", at: [1, 2, 3] },
    },
  ],
};

it("replays observed frames only under the exact palette and motion edition", async () => {
  const saved = await checkpointMotion(humanMotion, rig, "mesh-input:one", score, 1.5, [
    { id: "wheel", at: [4, 5, 6], turn: [0, 0.6, 0] },
  ]);
  const loaded = await restoreMotion([humanMotion], rig, saved.rigRecipe, structuredClone(saved));
  expect(loaded.frame.props[0]?.at).toEqual([4, 5, 6]);
  expect(loaded.frame.events).toEqual(["mark"]);
  expect(loaded.program.sample(1.5).props[0]?.at).toEqual([1, 2, 3]);
  for (const patch of [
    { binding: "x" },
    { provider: "missing" },
    { version: "2" },
    { rigRecipe: "other" },
    { cursor: 10 },
  ])
    await expect(
      restoreMotion([humanMotion], rig, saved.rigRecipe, { ...saved, ...patch }),
    ).rejects.toThrow();
  await expect(
    restoreMotion([humanMotion], { ...rig, stature: 3 }, saved.rigRecipe, saved),
  ).rejects.toThrow();
});
it("adapts independent residents without freezing critical actors or corrupting reverse seeks", () => {
  const batch = new MotionBatch(),
    program = humanMotion.compile(rig, score);
  const actors = Array.from({ length: 32 }, (_, i) => ({
    program,
    id: String(i),
    time: 1,
    lod: 2 as const,
    critical: i % 4 === 0,
  }));
  expect(batch.sample(actors).evaluated).toBe(32);
  const later = actors.map((a) => ({ ...a, time: 1.08 }));
  expect(batch.sample(later, 1).evaluated).toBe(8);
  expect(batch.sample(later, 0).evaluated).toBe(32);
  expect(() => batch.sample(actors, 0, AbortSignal.abort())).toThrow();
  expect(batch.sample(actors).evaluated).toBe(32);
  expect(() => batch.sample([...actors, ...actors])).toThrow();
  const contact = humanMotion.compile(rig, {
    ...score,
    tracks: [{ kind: "grip", side: "right", curl: 0.3, id: "load" }],
  });
  const item = { id: "contact", program: contact, time: 0, lod: 2 as const };
  batch.sample([item]);
  expect(batch.sample([{ ...item, time: 0.001 }], 1).evaluated).toBe(1);
  batch.dispose();
  expect(batch.sample(actors).evaluated).toBe(32);
});

it("resamples seeks inside a skipped interval and preserves partner attachments", () => {
  const batch = new MotionBatch();
  const actor = { id: "a", program: humanMotion.compile(rig, score), lod: 2 as const, time: 0 };
  batch.sample([actor]);
  expect(batch.sample([{ ...actor, time: 0.05 }]).evaluated).toBe(0);
  expect(batch.sample([{ ...actor, time: 0.03 }]).frames.get("a")?.time).toBe(0.03);
  const pair = {
    ...actor,
    program: humanMotion.compile(rig, {
      ...score,
      props: [
        {
          id: "b",
          shape: "actor",
          size: [1, 1, 1],
          color: "#432155",
          target: { space: "world", at: [1, 0, 0] },
          actor: score,
        },
      ],
    }),
  };
  batch.sample([pair]);
  expect(batch.sample([{ ...pair, time: 0.01 }], 1).evaluated).toBe(1);
});

it("pins an observed contact onset once and replays a synchronized response without the driver", () => {
  const driver: AssetRig = {
    ...rig,
    joints: [
      ...rig.joints,
      { id: "leftUpperArm", at: [0.2, 1.5, 0], parent: 0 },
      { id: "leftForearm", at: [0.2, 1.2, 0], parent: 1 },
      { id: "leftHand", at: [0.2, 0.9, 0], parent: 2 },
    ],
  };
  const p = humanMotion.compile(driver, {
    ...score,
    tracks: [
      {
        id: "hand",
        kind: "reach",
        joint: "leftHand",
        target: { space: "prop", id: "wheel", at: [0, 0, 0] },
        contact: true,
      },
    ],
  });
  const early = p.sample(0.4);
  const live = [{ id: "wheel", at: [0.2, 1.3, 0.3], turn: [0, 0, 0] }] as const;
  const hit = p.sample(0.5, 0, live),
    hold = p.sample(0.6, 0, live);
  const response: MotionRequest = {
    ...score,
    tracks: [{ id: "answer", sync: "touch", kind: "root", move: [0, 0, 1] }],
  };
  const bind = (now: typeof hit, before?: typeof hit) =>
    cueOnContact(humanMotion, response, "touch", "hand", now, before);
  expect(bind(early)).toBeUndefined();
  const marked = bind(hit, early);
  if (!marked) throw Error("No contact established");
  expect(bind(hold, hit)).toBeUndefined();
  expect(bind(hit, hold)).toBeUndefined();
  const play = humanMotion.compile(rig, marked);
  expect(play.sample(0.5).positions[0]?.[2]).toBe(1);
  expect(play.sample(0.49).positions[0]?.[2]).toBe(0);
  expect(response.events).toEqual(score.events);
});
