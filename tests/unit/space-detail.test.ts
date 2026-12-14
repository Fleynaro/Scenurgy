import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it, vi } from "vitest";
import { sampling } from "../../apps/client/gallery/rendering/quality";
import { flightDetails } from "../../apps/client/games/space/flight-detail";
import { contactLod } from "../../apps/client/games/space/flight-lod";
import { mountFleet, mountHull } from "../../apps/client/games/space/mount";
import type { Appearance, DetailRequest, Hull } from "../../apps/client/games/space/fleet";
import type { SpacePose } from "../../apps/client/games/space/physics";

const ship: Hull = {
  profile: {
    id: "craft",
    name: "Craft",
    cockpit: false,
    thrust: 100,
    turnRate: 1,
    mass: 1,
    speedLimit: 100,
    emission: { shape: "halo", duration: 0.5, period: 0.2, rgb: 0xffffcc },
  },
  center: [3, 1, 5],
  half: [3, 4, 1],
  hits: [],
  lod: "near",
  ...draw("original"),
};
function draw(part: string): Appearance {
  return {
    engines: [],
    meshes: [
      {
        part,
        material: "panel",
        color: [0.4, 0.4, 0.45],
        positions: new Float32Array([3, 1, 5, 4, 1, 5, 3, 2, 5]),
        indices: new Uint16Array([0, 1, 2]),
      },
    ],
  };
}
const origin = { x: 75000, y: 3, z: -516000 };
const player: SpacePose = {
  id: "a",
  position: origin,
  velocity: { x: 0, y: 0, z: 0 },
  speed: 0,
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  integrity: 1,
  disabled: false,
};
const selection = { model: "star-wars/craft", preset: "Custom", values: { length: 3 } };

function fixture(build: (request: DetailRequest, signal: AbortSignal) => Promise<Appearance>) {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const quality = sampling("eco", engine.getCaps(), 640, 480, 1);
  const fleet = { ships: [ship, ship] };
  const upload = mountFleet(scene, quality, fleet);
  let result = upload.next();
  while (!result.done) result = upload.next();
  const mounts = result.value,
    signal = new AbortController();
  const detail = flightDetails(
    scene,
    quality,
    {
      pilot: selection,
      contacts: [selection],
      quality: "ultra",
      materials: "eco",
      seed: 123,
    },
    fleet,
    mounts,
    signal.signal,
    build,
  );
  const visible = () => scene.meshes.filter((m) => m.isEnabled()).map((m) => m.name);
  function frame(z: number, disabled = false, eye = 0) {
    const pose = { ...player, id: "b", position: { ...origin, z: origin.z + z }, disabled };
    mounts[0]?.frame(player, origin, 0, 0);
    mounts[1]?.frame(pose, origin, 0, 0.1);
    detail.frame([player, pose], origin, { position: { x: 0, y: 0, z: eye }, fov: Math.PI / 2 });
  }
  function close() {
    detail.dispose();
    for (const mount of mounts) mount.dispose();
    engine.dispose();
  }
  return { mounts, detail, frame, visible, scene, signal, quality, close };
}

describe("flight contact presentation", () => {
  it("uses projected size, optical zoom and hysteresis in either direction", () => {
    for (const extent of [2, 800]) {
      const fov = Math.PI / 2;
      expect(contactLod(extent, 2.2 * extent, fov, "near")).toBe("near");
      expect(contactLod(extent, 2.2 * extent, fov, "mid")).toBe("mid");
      expect(contactLod(extent, 2.2 * extent, fov / 2, "mid")).toBe("near");
      expect(contactLod(extent, 7 * extent, fov, "mid")).toBe("mid");
      expect(contactLod(extent, 7 * extent, fov, "far")).toBe("far");
      expect(contactLod(extent, 11 * extent, fov, "near")).toBe("far");
      expect(contactLod(extent, extent, fov, "far")).toBe("near");
    }
  });

  it("swaps only a complete contact at the live eye, retaining player, authority and bounded materials", async () => {
    const calls: DetailRequest[] = [];
    const f = fixture((req) => {
      calls.push(req);
      return Promise.resolve(draw(req.lod));
    });
    try {
      const original = f.mounts[0],
        before = structuredClone(ship);
      f.frame(5);
      const count = f.scene.materials.length;
      for (const [eye, band] of [
        [-12, "mid"],
        [-70, "far"],
        [0, "near"],
      ] as const) {
        f.frame(5, false, eye);
        expect(f.visible()).toHaveLength(2);
        await vi.waitFor(() => {
          expect(f.detail.labels()).toBe("near," + band);
        });
        expect(f.visible()).toEqual(["original", band]);
        expect(f.mounts[0]).toBe(original);
        expect(f.scene.materials).toHaveLength(count);
        expect(f.scene.meshes).toHaveLength(2);
        expect(ship).toEqual(before);
      }
      expect(calls).toEqual(
        ["mid", "far", "near"].map((lod) => ({ lod, selection, quality: "ultra" })),
      );
    } finally {
      f.close();
    }
  });
  it("rejects stale worker and scar results after a turn, destruction, reset or exit", async () => {
    let finish: ((value: Appearance) => void) | undefined;
    const jobs: AbortSignal[] = [];
    const f = fixture(
      (_, signal) =>
        new Promise((resolve) => {
          finish = resolve;
          jobs.push(signal);
        }),
    );
    try {
      f.frame(70);
      expect(f.visible()).toEqual(["original", "original"]);
      f.frame(5);
      expect(jobs[0]?.aborted).toBe(true);
      finish?.(draw("obsolete"));
      await new Promise((resolve) => setTimeout(resolve, 1));
      expect(f.detail.labels()).toBe("near,near");
      f.frame(70);
      const scar = f.detail.replace(1, draw("cut").meshes);
      expect(jobs[1]?.aborted).toBe(true);
      finish?.(draw("stale"));
      expect(await scar).toBe(true);
      expect(await f.detail.replace(1, draw("deeper").meshes)).toBe(true);
      f.frame(70);
      expect(f.visible()).toEqual(["original", "deeper"]);
      expect(f.scene.meshes).toHaveLength(3);
      expect(jobs).toHaveLength(2);
      const cancelled = f.detail.replace(1, draw("late").meshes);
      f.frame(70, true);
      expect(await cancelled).toBe(false);
      expect(await f.detail.replace(1, draw("disabled").meshes)).toBe(false);
      f.detail.reset();
      f.frame(5);
      expect(f.visible()).toEqual(["original", "original"]);
      expect(f.scene.meshes).toHaveLength(2);
      f.frame(70);
      f.signal.abort();
      expect(jobs[2]?.aborted).toBe(true);
      finish?.(draw("orphan"));
      expect(await f.detail.replace(1, draw("disposed").meshes)).toBe(false);
      expect(f.visible()).toEqual(["original", "original"]);
    } finally {
      f.close();
    }
  });
  it("releases hidden partial uploads even when the generator never returns a binding", () => {
    const f = fixture(() => Promise.resolve(draw("unused")));
    try {
      f.frame(5);
      const count = f.scene.materials.length;
      const upload = mountHull(f.scene, f.quality, ship, 1);
      expect(upload.next().done).toBe(false);
      expect(f.scene.meshes).toHaveLength(3);
      expect(f.visible()).toHaveLength(2);
      expect(() => upload.throw(Error("cancel"))).toThrow("cancel");
      expect(f.scene.meshes).toHaveLength(2);
      expect(f.scene.materials).toHaveLength(count);
    } finally {
      f.close();
    }
  });
});
