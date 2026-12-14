import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import type { FractureDelta, FractureHit } from "@scenurgy/asset-runtime";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { expect, it } from "vitest";
import { bodyBalance } from "../../apps/client/gallery/range/balance";
import { fragments } from "../../apps/client/gallery/range/draws";
import { movingBody, tuple } from "../../apps/client/gallery/range/recoil";

const sheet: GalleryMesh = {
  part: "skin",
  material: "matte",
  color: [0.5, 0.5, 0.5],
  positions: new Float32Array([-5, -5, 0, 5, -5, 0, 5, 5, 0, -5, 5, 0]),
  indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
};
const recipe = (thickness: number) => ({
  scale: 10,
  components: [{ part: "skin", thickness, roughness: 0.5, toughness: 0.5 }],
});
const hit: FractureHit = {
  mesh: 0,
  part: "skin",
  normal: [0, 0, 1],
  distance: 3,
  point: [0, 0, 0],
};
const edit: FractureDelta = {
  changed: [{ index: 0, mesh: sheet }],
  radius: 0.5,
  removed: 1,
  debris: [],
};

function required<T>(value: T | null | undefined) {
  if (value == null) throw Error("Missing witness");
  return value;
}
function close(a: Vector3, b: Vector3) {
  expect(Vector3.Distance(a, b)).toBeLessThan(0.0001);
}

/** @param check - Assertions against an admitted moving projection. The sky
 * never participates in the moving subject, even while all draws are live. */
function fixture(check: (body: ReturnType<typeof movingBody>, scene: Scene, hull: Mesh) => void) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const hull = new Mesh("hull", scene);
  const sky = new Mesh("sky", scene);
  const body = movingBody({ scene, stock: () => [hull] }, 10);
  try {
    check(body, scene, hull);
    expect(sky.parent).toBeNull();
    body.dispose();
    expect(hull.parent).toBeNull();
    expect(hull.isDisposed()).toBe(false);
    expect(scene.transformNodes).toHaveLength(0);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

it("weighs surface area, not triangle count, and gives no impulse to refused or empty revisions", () => {
  const balance = bodyBalance(recipe(0.1), [sheet, { ...sheet, background: true }]);
  const centre = required(balance(edit, hit, 1));
  expect(centre.velocity[2]).toBeLessThan(0);
  expect(Math.hypot(...centre.spin)).toBeCloseTo(0);
  expect(centre.centre[0]).toBeCloseTo(0);
  const heavy = required(bodyBalance(recipe(1), [sheet])(edit, hit, 1));
  expect(Math.abs(heavy.velocity[2])).toBeLessThan(Math.abs(centre.velocity[2]));
  const split = {
    ...sheet,
    positions: new Float32Array([...sheet.positions, 3, -1, 0]),
    indices: new Uint16Array([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]),
  };
  // A giant off-centre cosmetic cut face must not bias the stock centre.
  const wall = { ...sheet, positions: sheet.positions.map((n) => n * 100 + 100) };
  const retiled = required(
    balance(
      {
        ...edit,
        changed: [
          { index: 0, mesh: split },
          { index: 2, mesh: wall },
        ],
      },
      { ...hit, point: [4, 0, 0] },
      1,
    ),
  );
  expect(retiled.velocity[2]).toBeCloseTo(centre.velocity[2], 9);
  expect(retiled.centre[0]).toBeCloseTo(0);
  expect(retiled.spin[1]).toBeGreaterThan(0);
  expect(balance({ ...edit, changed: [] }, hit, 1)).toBeUndefined();
  expect(
    balance(
      { ...edit, changed: [{ index: 0, mesh: { ...sheet, indices: new Uint16Array(0) } }] },
      hit,
      1,
    ),
  ).toBeUndefined();
});

it("allows both halves to move apart and keeps old releases independent across a second hit", () => {
  fixture((body, scene, hull) => {
    const balance = bodyBalance(recipe(0.1), [sheet, sheet]);
    const released = {
      meshes: [sheet],
      sources: [1],
      position: [2, 0, 0] as Vec3,
      velocity: [0.1, 0, 0] as Vec3,
      spin: [0, 0, 0] as Vec3,
    };
    const split = {
      ...edit,
      changed: [{ index: 1, mesh: { ...sheet, indices: new Uint16Array(0) } }],
      detached: [released],
    };
    const lease = fragments(
      { scene, original: () => undefined, upload: () => {}, wake: () => {} },
      10,
      body,
    );
    lease.apply(split);
    const group = required(scene.getTransformNodeByName("Flight · detached section"));
    const initial = required(balance(split, hit, 1));
    body.react(initial);
    body.tick(1);
    lease.tick(1, false);
    expect(group.position.x).toBeCloseTo(2.1);
    expect(hull.computeWorldMatrix(true).getTranslation().x).toBeCloseTo(-0.1);
    const centre: Vec3 = [2, 1, -1];
    const before = body.worldPoint(centre);
    body.react({ centre, velocity: [0, 0.2, 0], spin: [0, 0.05, 0] });
    close(body.worldPoint(centre), before);
    body.tick(3);
    lease.tick(3, false);
    expect(group.position.x).toBeCloseTo(2.4);
    expect(group.position.y).toBeCloseTo(0);
    const chunk = { ...released, position: [4, 1, -1] as Vec3, velocity: [0, 0, 0] as Vec3 };
    const at = body.worldPoint(chunk.position);
    const radius = at.subtract(body.worldPoint(centre));
    const inherited = new Vector3(-0.1, 0.2, initial.velocity[2]).add(
      Vector3.Cross(new Vector3(0, 0.05, 0), radius),
    );
    lease.apply({
      ...edit,
      detached: [chunk],
      debris: [{ ...chunk, mesh: sheet, lifetime: 2 }],
    });
    const chip = required(scene.getMeshByName("Flight · fragment"));
    const second = required(
      scene.transformNodes.find((node) => node !== group && node !== body.node),
    );
    const replacement = required(scene.getMeshByName("Flight · skin"));
    expect(replacement.parent).toBe(body.node);
    for (const child of [chip, second]) {
      expect(child.parent).toBeNull();
      close(child.position, at);
      expect(child.rotationQuaternion?.equals(required(body.node.rotationQuaternion))).toBe(true);
    }
    body.react({ centre, velocity: [0, -0.4, 0], spin: [0, -0.1, 0] });
    body.tick(1);
    lease.tick(1, false);
    for (const child of [chip, second]) close(child.position, at.add(inherited));
    expect(Vector3.Distance(body.worldPoint(chunk.position), chip.position)).toBeGreaterThan(0.3);
    lease.dispose();
  });
});

it("re-aims at real local geometry after a translated and rotating cut, including Fit", () => {
  fixture((body, scene) => {
    const state = createGalleryDamageSession({ meshes: [sheet], fracture: recipe(0.1) });
    const balance = bodyBalance(recipe(0.1), [sheet]);
    const first = required(state.pick([3, 0, 3], [0, 0, -1]));
    body.react(required(balance(state.impact(first, 1, 1.8), first, 1)));
    body.tick(16);
    const old = body.worldPoint([3, 0, 0]);
    const localDirection: Vec3 = [0, 0, -1];
    const aim = (x: number) =>
      body.ray(tuple(body.worldPoint([x, 0, 3])), tuple(body.worldVector(localDirection)));
    const through = aim(3);
    expect(state.pick(through.origin, through.direction)).toBeUndefined();
    const current = aim(-2);
    const second = required(state.pick(current.origin, current.direction));
    expect(second.point[0]).toBeCloseTo(-2, 4);
    expect(state.impact(second, 0.7).removed).toBeGreaterThan(0);
    const camera = new ArcRotateCamera("fit", 0.9, 1.1, 15, new Vector3(3, 0, 0), scene);
    camera.getViewMatrix(true);
    const eye = body.worldPoint(tuple(camera.position));
    body.refit(camera);
    close(camera.target, old);
    close(camera.position, eye);
    const motion = body.travel;
    body.tick(0);
    expect(body.travel).toEqual(motion);
    close(body.worldPoint([3, 0, 0]), old);
  });
});

it("bounds accumulated speeds and preserves pose and repicks across 128 frame subdivisions", () => {
  fixture((body, scene) => {
    const second = movingBody({ scene, stock: () => [] }, 10);
    const kick = { centre: [57, 12, -31], velocity: [1, -2, 4], spin: [3, -2, 1] } as const;
    for (let i = 0; i < 80; i++) {
      body.react(kick);
      second.react(kick);
    }
    body.tick(8);
    const p: Vec3 = [63, 8, -34];
    for (let i = 0; i < 128; i++) {
      second.tick(1 / 16);
      const d: Vec3 = [Math.cos(i), Math.sin(i), -1];
      const local = second.ray(tuple(second.worldPoint(p)), tuple(second.worldVector(d)));
      close(new Vector3(...local.origin), new Vector3(...p));
      close(new Vector3(...local.direction), new Vector3(...d));
    }
    close(body.worldPoint(p), second.worldPoint(p));
    expect(body.travel).toBeCloseTo(8 * 10 * 0.028);
    expect(required(body.node.rotationQuaternion).w).toBeCloseTo(Math.cos((8 * 0.095) / 2));
    second.dispose();
  });
});
