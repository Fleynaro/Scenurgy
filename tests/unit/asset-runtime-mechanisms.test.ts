import { describe, expect, it } from "vitest";
import {
  createMechanismState,
  MECHANISM_TICKS_PER_SECOND,
  type MechanismPose,
} from "@scenurgy/asset-runtime/mechanisms";
import {
  validateMechanismManifest,
  isMechanismTarget,
  MAX_MECHANISM_STOPS,
  type MechanismManifest,
  type MechanismVector,
} from "@scenurgy/asset-sdk/mechanisms";

function doors() {
  return {
    schemaVersion: 1,
    controls: [
      {
        path: ["west"],
        id: "door",
        label: "West door",
        initial: 0,
        durationTicks: MECHANISM_TICKS_PER_SECOND,
        outputs: [{ part: "west/panel", kind: "translate", delta: [0, 0, 4] }],
      },
      {
        path: ["east"],
        id: "door",
        label: "East door",
        initial: 0.25,
        durationTicks: MECHANISM_TICKS_PER_SECOND,
        outputs: [
          {
            part: "east/panel",
            kind: "hinge",
            pivot: [2, 0, 0],
            axis: [0, 2, 0],
            radians: Math.PI,
          },
        ],
      },
    ],
  } as const satisfies MechanismManifest;
}

const west = { path: ["west"], id: "door" };
const east = { path: ["east"], id: "door" };

function affine(pose: MechanismPose | undefined, [x, y, z]: MechanismVector): MechanismVector {
  const m = pose?.linear;
  if (!m) throw new Error("Expected affine pose");
  const [a, b, c] = pose.translation;
  return [
    m[0] * x + m[1] * y + m[2] * z + a,
    m[3] * x + m[4] * y + m[5] * z + b,
    m[6] * x + m[7] * y + m[8] * z + c,
  ];
}

describe("mechanism instance lifecycle", () => {
  it("keeps each reusable child and each placed asset independent", () => {
    const manifest = doors();
    const first = createMechanismState(manifest);
    const second = createMechanismState(manifest);
    first.setTarget(west, 1, 20);
    expect(first.read(west, 50)).toEqual({
      current: 0.5,
      target: 1,
      moving: true,
    });
    expect(first.read(east, 50)).toEqual({
      current: 0.25,
      target: 0.25,
      moving: false,
    });
    expect(second.read(west, 50)).toEqual({
      current: 0,
      target: 0,
      moving: false,
    });
    expect(first.poses(50)[0]?.translation).toEqual([0, 0, 2]);
    expect(first.poses(80)[0]?.translation).toEqual([0, 0, 4]);
    expect(first.poses(81)[0]).toBe(first.poses(80)[0]);
    expect(first.poses(90)).toBe(first.poses(90));
  });

  it("retargets from its actual sampled fraction and stops without a jump", () => {
    const state = createMechanismState(doors());
    state.setTarget(west, 1, 20);
    state.setTarget(west, 0, 50);
    expect(state.read(west, 50)).toEqual({
      current: 0.5,
      target: 0,
      moving: true,
    });
    expect(state.read(west, 65).current).toBe(0.25);
    state.stop(west, 65);
    expect(state.read(west, 300)).toEqual({
      current: 0.25,
      target: 0.25,
      moving: false,
    });
    state.setTarget(west, 1, 300);
    expect(state.read(west, 344).moving).toBe(true);
    expect(state.read(west, 345)).toEqual({
      current: 1,
      target: 1,
      moving: false,
    });
  });

  it("restores a JSON snapshot mid-travel without replaying earlier effects", () => {
    const state = createMechanismState(doors());
    state.setTarget(east, 0.875, 5);
    state.setTarget(west, 0.5, 6);
    const snapshot = JSON.parse(JSON.stringify(state.snapshot())) as ReturnType<
      typeof state.snapshot
    >;
    const restored = createMechanismState(doors(), snapshot);
    expect(restored.snapshot()).toEqual(snapshot);
    for (const tick of [6, 11, 21, 45, 800]) {
      expect(restored.poses(tick)).toEqual(state.poses(tick));
      expect(restored.read(east, tick)).toEqual(state.read(east, tick));
    }
    expect(state.snapshot()).toEqual(snapshot);
    expect(() => {
      restored.setTarget(west, 0, 4);
    }).toThrow("stale");
    const firstChange = snapshot.changes[0];
    if (!firstChange) throw new Error("Expected first changed mechanism");
    expect(() =>
      createMechanismState(doors(), { ...snapshot, changes: [firstChange, firstChange] }),
    ).toThrow("Duplicate");
    expect(() => createMechanismState(doors(), null)).toThrow("Invalid mechanism snapshot");
    expect(() =>
      createMechanismState(doors(), { ...snapshot, changes: [{ ...firstChange, path: [null] }] }),
    ).toThrow("Invalid mechanism snapshot change");
  });

  it("fences rejected and idempotent commands without restarting travel", () => {
    const state = createMechanismState(doors());
    state.setTarget(west, 1, 0);
    state.setTarget(west, 1, 30);
    expect(state.read(west, 60).moving).toBe(false);
    expect(() => {
      state.stop(west, 29);
    }).toThrow("stale");
    expect(() => {
      state.setTarget(west, NaN, 31);
    }).toThrow("Invalid mechanism target");
    expect(() => {
      state.setTarget(west, -1, 31);
    }).toThrow("Invalid mechanism target");
    expect(() => {
      state.setTarget(west, 2, 31);
    }).toThrow("Invalid mechanism target");
    expect(() => {
      state.setTarget(west, 1, 31.5);
    }).toThrow("Invalid or stale");
    expect(() => state.read({ id: "door" }, 31)).toThrow("Unknown");
    state.stop(west, 30);
    expect(state.read(west, 31).current).toBe(0.5);
  });
});

describe("mechanism shape contract", () => {
  it("returns model-space hinge deltas about non-origin pivots relative to built initial geometry", () => {
    const state = createMechanismState(doors());
    expect(state.poses(0)[1]).toEqual({
      part: "east/panel",
      rotation: [0, 0, 0, 1],
      translation: [0, 0, 0],
    });
    state.setTarget(east, 0.75, 0); // 90° relative rotation even though both authored fractions are nonzero.
    const pose = state.poses(30)[1];
    expect(pose?.linear).toBeUndefined();
    expect(pose?.translation[0]).toBeCloseTo(2);
    expect(pose?.translation[2]).toBeCloseTo(2);
    expect(pose?.rotation[1]).toBeCloseTo(Math.SQRT1_2);
    expect(pose?.rotation[3]).toBeCloseTo(Math.SQRT1_2);
  });

  it("undoes the full initial pose before sampling scaled and translated machinery", () => {
    const manifest = {
      schemaVersion: 1,
      controls: [
        {
          id: "machine",
          label: "Retract",
          initial: 0.5,
          durationTicks: 60,
          outputs: [
            { part: "leaf", kind: "translate", delta: [4, 0, 0] },
            {
              part: "leaf",
              kind: "axialScale",
              anchor: [5, 0, 0],
              axis: [10, 0, 0],
              initialScale: 1,
              finalScale: 0.5,
            },
          ],
        },
      ],
    } as const satisfies MechanismManifest;
    const state = createMechanismState(manifest);
    // Bind point [3,2,1] => translated to [5,2,1], at scale pivot, in generated model.
    state.setTarget({ id: "machine" }, 1, 0);
    const pose = state.poses(30)[0];
    const live = affine(pose, [5, 2, 1]);
    expect(live[0]).toBeCloseTo(6);
    expect(live.slice(1)).toEqual([2, 1]);
    state.setTarget({ id: "machine" }, 0.5, 30);
    expect(state.poses(60)[0]?.linear).toBeUndefined();
    expect(state.poses(60)[0]?.translation).toEqual([0, 0, 0]);
  });

  it("retains validated immutable operation data, independent of provider metadata mutation", () => {
    const input = structuredClone(doors());
    const state = createMechanismState(input);
    (input.controls[0].outputs[0].delta as unknown as number[])[2] = 100;
    state.setTarget(west, 1, 0);
    expect(state.poses(60)[0]?.translation).toEqual([0, 0, 4]);
  });

  it("rejects missing owners, aliases, bad axes, sparse path tokens and unsupported versions", () => {
    const manifest = doors();
    expect(() => {
      validateMechanismManifest(manifest, new Set(["west/panel"]));
    }).toThrow("east/panel");
    expect(() => {
      validateMechanismManifest(manifest, new Set(["west/panel", "east/panel"]));
    }).not.toThrow();
    expect(() => {
      validateMechanismManifest({
        ...manifest,
        controls: [manifest.controls[0], manifest.controls[0]],
      });
    }).toThrow("Duplicate");
    expect(() => {
      validateMechanismManifest({
        ...manifest,
        controls: [manifest.controls[0], { ...manifest.controls[0], id: "another" }],
      });
    }).toThrow("Multiple");
    const second = manifest.controls[1];
    expect(() => {
      validateMechanismManifest({
        ...manifest,
        controls: [{ ...second, outputs: [{ ...second.outputs[0], axis: [0, 0, 0] }] }],
      });
    }).toThrow("Invalid mechanism output");
    expect(() => {
      validateMechanismManifest({
        ...manifest,
        controls: [{ ...second, path: Array(1) }],
      });
    }).toThrow("Invalid mechanism control");
    expect(() => {
      validateMechanismManifest({ ...manifest, schemaVersion: 2 });
    }).toThrow("Invalid mechanism manifest");
  });
});

describe("named mechanism destinations", () => {
  function stops() {
    return [
      { id: "concourse", label: "Concourse", value: 0 },
      { id: "mezzanine", label: "Mezzanine", value: 0.3 },
      { id: "roof", label: "Roof", value: 1 },
    ] as const;
  }

  function lift() {
    return {
      schemaVersion: 1,
      controls: [
        {
          id: "level",
          label: "Elevator",
          initial: 0.3,
          durationTicks: 100,
          stops: stops(),
          outputs: [{ part: "cabin", kind: "translate", delta: [0, 25, 0] }],
        },
      ],
    } as const satisfies MechanismManifest;
  }

  it("admits exact authored fractions only and leaves continuous controls unchanged", () => {
    const control = lift().controls[0];
    expect(isMechanismTarget(control, 0.3)).toBe(true);
    expect(isMechanismTarget(control, 0.1 + 0.2)).toBe(false);
    expect(isMechanismTarget(control, "mezzanine")).toBe(false);
    expect(isMechanismTarget({}, 0.4)).toBe(true);
    const state = createMechanismState(lift());
    expect(() => {
      state.setTarget(control, 0.4, 50);
    }).toThrow("Invalid mechanism target");
    // A rejected off-stop target must not fence subsequent commands.
    state.setTarget(control, 1, 0);
    expect(state.read(control, 69).moving).toBe(true);
    expect(state.read(control, 70).current).toBe(1);
    expect(state.poses(70)[0]?.translation[1]).toBeCloseTo(17.5);
  });

  it("restores an intermediate hold and reverses course without snapping to a stop", () => {
    const manifest = lift();
    const address = { id: "level" };
    const state = createMechanismState(manifest);
    state.setTarget(address, 1, 0);
    state.stop(address, 20);
    const snapshot = state.snapshot();
    const detached: unknown = JSON.parse(JSON.stringify(snapshot));
    const restored = createMechanismState(manifest, detached);
    expect(restored.read(address, 200).current).toBeCloseTo(0.5);
    expect(restored.poses(200)).toEqual(state.poses(200));
    expect(() => {
      restored.setTarget(address, 0.5, 201);
    }).toThrow("Invalid mechanism target");
    restored.setTarget(address, 0, 220);
    expect(restored.read(address, 220).current).toBeCloseTo(0.5);
    expect(restored.read(address, 270).current).toBe(0);
    expect(() =>
      createMechanismState(manifest, {
        ...snapshot,
        changes: [{ id: "level", tick: 20, from: 0.6, target: 0.5 }],
      }),
    ).toThrow("Invalid mechanism snapshot target");
  });

  it("rejects unsorted, duplicate, unbounded or invalid stop metadata", () => {
    const manifest = lift();
    const values = stops();
    const invalid = [
      [],
      [values[2], values[0]],
      [values[0], values[2]], // Sorted and valid values, but no authored start pose.
      [values[0], { ...values[1], id: values[0].id }],
      [values[0], { ...values[1], value: 0 }],
      [{ ...values[0], value: NaN }],
      [{ ...values[0], id: "unscoped path" }],
      [{ ...values[0], label: " " }],
      [{ ...values[0], value: 1.1 }],
      Array.from({ length: MAX_MECHANISM_STOPS + 1 }, (_, i) => ({
        id: String(i),
        label: "Landing",
        value: i / MAX_MECHANISM_STOPS,
      })),
      Array(1),
      null,
    ];
    for (const stops of invalid) {
      expect(() => {
        validateMechanismManifest({ ...manifest, controls: [{ ...manifest.controls[0], stops }] });
      }).toThrow("Invalid mechanism control");
    }
  });
});

it("executes phased output in both directions against nonzero baked initial pose", () => {
  const control = {
    id: "plug",
    label: "Plug door",
    initial: 0.1,
    durationTicks: 100,
    outputs: [
      { part: "panel", kind: "translate", delta: [2, 0, 0], phase: [0, 0.2] },
      { part: "panel", kind: "translate", delta: [0, 0, 8], phase: [0.2, 1] },
    ],
  } as const satisfies MechanismManifest["controls"][number];
  const manifest = { schemaVersion: 1, controls: [control] } as const;
  validateMechanismManifest(manifest);
  const runtime = createMechanismState(manifest);
  runtime.setTarget(control, 1, 0);
  expect(runtime.poses(10)[0]?.translation).toEqual([1, 0, 0]);
  expect(runtime.poses(50)[0]?.translation[2]).toBeCloseTo(4, 12);
  expect(runtime.poses(90)[0]?.translation).toEqual([1, 0, 8]);
  runtime.setTarget(control, 0, 90);
  expect(runtime.poses(180)[0]?.translation[0]).toBeCloseTo(0, 12);
  expect(runtime.poses(190)[0]?.translation).toEqual([-1, 0, 0]);
  for (const phase of [[0], [0.8, 0.2], [0.5, 0.5], [-0.1, 1], [0, 1.1], [0, NaN]]) {
    expect(() => {
      validateMechanismManifest({
        schemaVersion: 1,
        controls: [{ ...control, outputs: [{ ...control.outputs[0], phase }] }],
      });
    }).toThrow();
  }
});

describe("shared rigid calculation, independent semantic owners", () => {
  const member = (part: string, step = 0.5, span = 2) =>
    [
      { part, kind: "translate", delta: [span, 0, 0], phase: [0, step] },
      { part, kind: "hinge", axis: [0, 0, 2], pivot: [1, 0, 0], radians: -1.2, phase: [step, 1] },
    ] as const;
  function frame() {
    const a = member("r.3"),
      b = member("r.1");
    return {
      schemaVersion: 1,
      controls: [
        {
          id: "joint",
          path: ["first"],
          label: "First",
          initial: 0.25,
          durationTicks: 80,
          outputs: [
            a[0],
            b[0],
            a[1],
            b[1],
            ...member("r.4", 0.32),
            ...member("r.2", 0.32),
            ...member("r.6", 0.32, 2.01),
          ],
        },
        {
          id: "joint",
          path: ["other"],
          label: "Other",
          initial: 0.25,
          durationTicks: 80,
          outputs: [...member("w.1"), ...member("w.2")],
        },
      ],
    } as const satisfies MechanismManifest;
  }

  it("preserves first-seen order, stable bind identities, independently addressed controls and replay", () => {
    const manifest = frame();
    const first = manifest.controls[0];
    const second = manifest.controls[1];
    const state = createMechanismState(structuredClone(manifest));
    const bind = state.poses(0);
    state.setTarget(first, 1, 0);
    let poses = state.poses(35);
    expect(poses.map((p) => p.part)).toEqual(["r.3", "r.1", "r.4", "r.2", "r.6", "w.1", "w.2"]);
    expect(poses[1]).not.toBe(poses[0]);
    expect(poses[1]?.rotation).toBe(poses[0]?.rotation);
    expect(poses[1]?.translation).toBe(poses[0]?.translation);
    expect(Object.isFrozen(poses[1])).toBe(true);
    expect(Object.isFrozen(poses[1]?.translation)).toBe(true);
    expect(poses[2]?.rotation).not.toEqual(poses[0]?.rotation);
    expect(poses[3]?.rotation).toBe(poses[2]?.rotation);
    expect(poses[4]?.translation).not.toEqual(poses[2]?.translation);
    expect(poses[5]).toBe(bind[5]);
    expect(poses[6]).toBe(bind[6]);
    state.stop(first, 35);
    state.setTarget(second, 0, 35);
    const restored = createMechanismState(
      manifest,
      JSON.parse(JSON.stringify(state.snapshot())) as unknown,
    );
    expect(restored.poses(45)).toEqual(state.poses(45));
    expect(state.poses(45)[1]).toBe(poses[1]);
    state.setTarget(first, 0.25, 45);
    restored.setTarget(first, 0.25, 45);
    poses = state.poses(120);
    expect(poses[1]).toBe(bind[1]);
    expect(poses[6]).not.toBe(bind[6]);
    expect(restored.poses(120)).toEqual(poses);
    expect(restored.snapshot()).toEqual(state.snapshot());
  });

  it("is byte-equivalent to independently compiled single-owner controls across reversals", () => {
    const manifest = frame();
    const combined = createMechanismState(manifest);
    const individuals = manifest.controls.flatMap((control) =>
      Array.from(new Set(control.outputs.map((o) => o.part)), (part) => ({
        control,
        actor: createMechanismState({
          schemaVersion: 1,
          controls: [{ ...control, outputs: control.outputs.filter((o) => o.part === part) }],
        }),
      })),
    );
    let tick = 0;
    for (const target of [1, 0.45, 0, 0.7, 0.25]) {
      for (const control of manifest.controls) combined.setTarget(control, target, tick);
      for (const { actor, control } of individuals) actor.setTarget(control, target, tick);
      for (let step = 0; step <= 47; step++) {
        const at = tick + step;
        expect(JSON.stringify(combined.poses(at))).toBe(
          JSON.stringify(individuals.flatMap((item) => item.actor.poses(at))),
        );
      }
      tick += 47;
    }
  });
});
