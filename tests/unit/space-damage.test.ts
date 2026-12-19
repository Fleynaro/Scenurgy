import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import {
  SurfaceTravel,
  contactBudget,
  surfaceContact,
  worldContact,
} from "../../apps/client/games/space/surface-contact";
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
      contacts: [
        { model: "star-wars/venator" },
        { model: "star-wars/venator" },
        { model: "star-wars/venator" },
      ],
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
    const approved = vi.fn(),
      rigid = vi.fn(),
      failed = vi.fn();
    const view = new DamageView(
      scene,
      sampling("eco", engine.getCaps(), 100, 100, 1),
      request,
      { ships: [contact, contact, contact, contact] },
      display,
      approved,
      rigid,
      failed,
    );
    const message: { data: Extract<CutResult, { status: "cut" }> } = {
      data: {
        status: "cut",
        lod: "near",
        site: { point: [1, 2, 3], normal: [0, 0, 1], part: "hull" },
        pieces: [],
        draws: [],
        drives: { engines: [], exhausts: [] },
      },
    };
    const bump = { ...cue, kind: "bump" } as const;
    view.accept({ ...cue, id: "flight-0" }, samples);
    expect(workers.at(-1)).toBeUndefined();
    view.accept(bump, samples);
    view.reset();
    workers.at(-1)?.onmessage?.(message);
    expect(display.replace).not.toHaveBeenCalled();
    view.accept(bump, samples);
    view.accept(bump, samples);
    expect(workers.at(-1)?.postMessage).toHaveBeenCalledTimes(1);
    workers.at(-1)?.onmessage?.(message);
    expect(display.replace).toHaveBeenCalledTimes(1);
    view.reset();
    publish(true);
    await Promise.resolve();
    expect(view.cuts).toBe(0);
    expect(view.status).toBe("idle");
    view.accept(bump, samples);
    view.frame([samples[0], { ...pose, disabled: true }], pose.position, 1 / 60);
    workers.at(-1)?.onmessage?.(message);
    expect(display.replace).toHaveBeenCalledTimes(1);
    view.reset();
    view.frame(samples, pose.position, 1 / 60);
    const exact = {
      index: 1,
      ray: { origin: [0, 0, 0], direction: [0, 1, 0], lod: "mid", reach: 11 },
      end: at,
    } as const;
    for (let i = 0; i < 9; i++) expect(view.enqueue(exact)).toBe(true);
    expect(view.free).toBe(0);
    expect(view.enqueue(exact)).toBe(false);
    const w = workers.at(-1);
    expect(w?.postMessage).toHaveBeenCalledTimes(1);
    w?.onmessage?.({ data: { status: "miss" } });
    expect(approved).not.toHaveBeenCalled();
    expect(w?.postMessage).toHaveBeenCalledTimes(2);
    w?.onmessage?.(message);
    expect(approved).not.toHaveBeenCalled();
    publish(true);
    await Promise.resolve();
    expect(approved).toHaveBeenCalledTimes(1);
    expect(approved).toHaveBeenCalledWith(1, message.data.site);
    expect(view.cuts).toBe(1);
    expect(w?.postMessage).toHaveBeenCalledTimes(3);
    view.reset();
    view.frame(
      [...samples, { ...pose, id: "flight-2" }, { ...pose, id: "flight-3" }],
      pose.position,
      0,
    );
    // Three occurrences of the same model. A failed edit and a rigid
    // occurrence must not interrupt the third one's pending upload.
    for (const index of [1, 1, 2, 2, 3]) view.enqueue({ ...exact, index });
    const worker = workers.at(-1);
    worker?.onmessage?.({ data: { status: "unavailable" } });
    expect(worker?.terminate).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledOnce();
    expect(worker?.postMessage).toHaveBeenCalledTimes(2);
    worker?.onmessage?.({ data: { status: "static" } });
    expect(rigid).toHaveBeenCalledTimes(2);
    expect(rigid).toHaveBeenCalledWith(2, exact.ray);
    expect(worker?.postMessage).toHaveBeenCalledTimes(3);
    expect(view.cuts).toBe(0);
    expect(approved).toHaveBeenCalledTimes(1);
    worker?.onmessage?.(message);
    publish(true);
    await Promise.resolve();
    expect(approved).toHaveBeenCalledWith(3, message.data.site);
    expect(view.cuts).toBe(1);
    expect(view.free).toBe(contactBudget);
    view.dispose();
    expect(workers.at(-1)?.terminate).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    scene.dispose();
    engine.dispose();
  }
});

it("clips the actual camera line through a slot to a second rotated occurrence, preserving floating origin and normals", () => {
  const view = (lower: number) => {
    const surfaces = new GallerySurfaceIndex();
    // Three corners in authoring space; empty space above a shifted
    // panel must not be assigned to another triangle in the same proxy.
    surfaces.add({
      part: "wing",
      material: "trim",
      color: [1, 1, 1],
      positions: new Float32Array([1, lower, 1, 1, lower + 4, 1, 1, lower, 5]),
      indices: new Uint16Array([0, 1, 2]),
    });
    return { surfaces, lod: "mid" as const };
  };
  const open = view(7),
    filled = view(2);
  const center = [1, 2, 3] as const;
  const ship = { center };
  const at = (z: number) => ({ ...pose, position: { x: 850001, y: 20, z: 730000 + z } });
  const poses = [at(0), at(20), at(35)];
  const cast = (views: (typeof open)[]) =>
    surfaceContact(poses, [ship, ship, ship], views, { x: 0, y: 1, z: -2 }, { x: 0, y: 0, z: 1 });
  expect(cast([filled, open, open])).toBeUndefined();
  const behind = cast([filled, open, filled]);
  expect(behind?.index).toBe(2);
  expect(behind?.ray.lod).toBe("mid");
  expect(behind?.end.z).toBeCloseTo(730035, 5);
  expect(behind?.end.y).toBeCloseTo(21, 5);
  expect(cast([filled, filled, filled])?.index).toBe(1);
  if (!behind) throw Error("Missing rear hull");
  const { origin, direction, reach } = behind.ray;
  const site = filled.surfaces.pick(origin, direction, reach);
  if (!site) throw Error("Missing actual triangle");
  const moved = worldContact(at(42), center, site.point, site.normal);
  expect(moved.position.z).toBeCloseTo(730042, 5);
  expect(moved.direction.z).toBeCloseTo(-1, 5);
  expect(moved.position.x).toBeCloseTo(850001, 5);
});

it("bounds travelling cues independently and never replays rejected arrivals", () => {
  const travel = new SurfaceTravel();
  const entry = {
    index: 1,
    ray: { origin: [0, 0, 0], direction: [0, 0, 1], lod: "near", reach: 45 },
    end: at,
  } as const;
  for (let t = 0; t < 100; ++t) expect(travel.launch(entry, 0.7)).toBe(t < contactBudget);
  const saturated = vi.fn(() => false);
  travel.tick(0.71, saturated);
  expect(travel.length).toBe(0);
  expect(saturated).toHaveBeenCalledTimes(contactBudget);
  travel.tick(1, saturated);
  expect(saturated).toHaveBeenCalledTimes(contactBudget);
  expect(travel.launch(entry, 1)).toBe(true);
  travel.clear();
  travel.tick(1, saturated);
  expect(saturated).toHaveBeenCalledTimes(contactBudget);
});
