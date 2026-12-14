import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { sampling } from "../../apps/client/gallery/rendering/quality";
import type { CutResult } from "../../apps/client/games/space/damage-stock";
import { expect, it, vi } from "vitest";
import { DamageView, localScar } from "../../apps/client/games/space/damage-view";
import type { SpacePose, SpaceEvent } from "../../apps/client/games/space/physics";
const pose: SpacePose = {
  id: "flight-1",
  position: { x: 12, y: 5, z: -1100 },
  rotation: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 },
  velocity: { x: 0, y: 0, z: 0 },
  disabled: false,
  speed: 0,
  integrity: 0.8,
};
const at = { x: 12, y: 5, z: -1102 };
const cue: SpaceEvent = {
  position: at,
  end: at,
  direction: { x: 0, y: 0, z: -1 },
  kind: "hit",
  id: pose.id,
};
it("keeps the brush local to the occurrence when it rotates; corrects the pair normal", () => {
  const hit = localScar(cue, pose, [1, 2, 3]);
  expect(hit.point[0]).toBeCloseTo(3);
  expect(hit.point[2]).toBeCloseTo(3);
  expect(hit.outward[0]).toBeCloseTo(1);
  expect(localScar({ ...cue, kind: "bump" }, pose, [1, 2, 3]).outward[0]).toBeCloseTo(-1);
});

it("cancels stale revisions before and during publication and never revives a retired occurrence", async () => {
  const workers: Stub[] = [];
  class Stub {
    constructor() {
      workers.push(this);
    }
    terminate = vi.fn();
    postMessage = vi.fn();
    onmessage?: (e: { data: CutResult }) => void;
  }
  const engine = new NullEngine();
  const scene = new Scene(engine);
  vi.stubGlobal("Worker", Stub);
  try {
    const contact = { center: [1, 2, 3] as const };
    const request = {
      pilot: { model: "star-wars/x-wing" },
      contacts: [{ model: "star-wars/venator" }],
      quality: "standard",
      materials: "eco",
      seed: 9,
    } as const;
    const samples = [{ ...pose, id: "flight-0" }, pose] as const;
    let publish: (v: boolean) => void = () => {};
    const display = {
      replace: vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            publish = resolve;
          }),
      ),
    };
    const view = new DamageView(
      scene,
      sampling("eco", engine.getCaps(), 100, 100, 1),
      request,
      { ships: [contact, contact] },
      display,
    );
    const message = { data: { status: "cut", pieces: [], draws: [] } } as const;
    view.accept({ ...cue, id: "flight-0" }, samples);
    expect(workers.at(-1)).toBeUndefined();
    view.accept(cue, samples);
    view.reset();
    workers.at(-1)?.onmessage?.(message);
    expect(display.replace).not.toHaveBeenCalled();
    view.accept(cue, samples);
    view.accept(cue, samples);
    expect(workers.at(-1)?.postMessage).toHaveBeenCalledTimes(1);
    workers.at(-1)?.onmessage?.(message);
    expect(display.replace).toHaveBeenCalledTimes(1);
    view.reset();
    publish(true);
    await Promise.resolve();
    expect(view.cuts).toBe(0);
    expect(view.status).toBe("idle");
    view.accept(cue, samples);
    view.frame([samples[0], { ...pose, disabled: true }], pose.position, 1 / 60);
    workers.at(-1)?.onmessage?.(message);
    expect(display.replace).toHaveBeenCalledTimes(1);
    view.dispose();
    expect(workers.at(-1)?.terminate).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    scene.dispose();
    engine.dispose();
  }
});
