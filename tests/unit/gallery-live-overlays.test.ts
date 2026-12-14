import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh, GalleryModel, GalleryEmissionControl } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../apps/client/gallery/interactions/player";
import { EmissionBank } from "../../apps/client/gallery/rendering/emission-bank";

const part = (id: string): GalleryMesh => ({
  part: id,
  material: "case",
  color: [0.1, 0.1, 0.1],
  positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
  indices: Uint16Array.of(0, 1, 2),
});
const panel: GalleryMesh = {
  ...part("console"),
  indices: Uint16Array.of(0, 1, 2, 0, 1, 2, 0, 1, 2),
  surfaces: ["red", "green", "edge"].map((id, i) => ({
    part: "lens.damage",
    sourcePart: "lens",
    slot: parseLocalId(id, "slot"),
    firstIndex: i * 3,
    indexCount: 3,
  })),
};
const dimmer: GalleryEmissionControl = {
  id: "power",
  label: "Power",
  kind: "emission",
  parts: ["lens"],
  initial: 0,
  durationTicks: 60,
  ratings: [
    { material: "case", emission: 3, rgb: 0xff0000, slots: ["red"] },
    { material: "case", emission: 1, rgb: 0x00ff00, slots: ["green"] },
  ],
};

it("reactivates exact cold lens slots without tinting shared stock or a second instance", () => {
  const model = bindMechanisms({ meshes: [panel], emissionControls: [dimmer] });
  expect(model.meshes).toHaveLength(3);
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine),
      bank = new EmissionBank();
    bank.install(model.emissionControls);
    const keys = model.meshes.map((m) => bank.key(bank.forMesh(m), m));
    expect(new Set(keys).size).toBe(3);
    expect(keys[2]).toBeUndefined();
    const surfaces = model.meshes.map((m) => {
      const mat = new PBRMaterial(m.part, scene);
      const c = bank.forMesh(m);
      if (c) bank.attach(c, m, mat);
      return mat;
    });
    const player = createInteractionPlayer(
      undefined,
      [],
      () => {},
      undefined,
      [],
      undefined,
      model,
      (control, value) => {
        bank.set(control, value);
      },
    );
    const independent = createInteractionPlayer(
      undefined,
      [],
      () => {},
      undefined,
      [],
      undefined,
      model,
    );
    expect(player.controlForPart("lens")).toBe(dimmer);
    player.target(dimmer, 1);
    player.advance(0.5);
    expect(surfaces[0]?.emissiveColor.r).toBeCloseTo(1.5);
    expect(surfaces[1]?.emissiveColor.g).toBeCloseTo(0.5);
    expect(independent.read(dimmer).current).toBe(0);
    player.advance(0.5);
    expect(surfaces[0]?.emissiveColor.r).toBeCloseTo(3);
    player.initial();
    player.advance(1);
    expect(player.atRest()).toBe(true);
    expect(surfaces[0]?.emissiveColor.r).toBe(0);
    expect(surfaces[2]?.emissiveColor.g).toBe(0);
    bank.clear();
    expect(bank.forMesh(panel)).toBeUndefined();
  } finally {
    engine.dispose();
  }
});

const base: MechanismControl = {
  id: "turn",
  label: "Turn",
  initial: 0,
  durationTicks: 60,
  outputs: [
    { kind: "hinge", part: "base", pivot: [0, 0, 0], axis: [0, 1, 0], radians: Math.PI / 2 },
  ],
};
const arm: MechanismControl = {
  id: "lift",
  label: "Lift",
  initial: 0,
  durationTicks: 60,
  outputs: [
    { kind: "hinge", part: "arm", pivot: [0, 0, 0], axis: [0, 0, 1], radians: Math.PI / 2 },
  ],
};
const slide: MechanismControl = {
  id: "press",
  label: "Press",
  pulse: true,
  initial: 0,
  durationTicks: 6,
  outputs: [{ kind: "translate", part: "key", delta: [1, 0, 0] }],
};
const assembly: GalleryModel = {
  meshes: ["base", "arm", "key"].map(part),
  mechanisms: { schemaVersion: 1, controls: [slide, arm, base] },
  motionParents: [
    { part: "arm", parent: "base" },
    { part: "key", parent: "arm" },
  ],
};

it("resolves local pose chains after all changes, resumes a pulse and returns even across skipped frames", () => {
  const engine = new NullEngine();
  try {
    const model = bindMechanisms(assembly),
      scene = new Scene(engine);
    const draws = model.meshes.map((source) => ({ source, mesh: new Mesh(source.part, scene) }));
    const key = draws.find((d) => d.source.part === "key")?.mesh;
    if (!key) throw Error("missing key");
    const player = createInteractionPlayer(
      model.mechanisms,
      draws,
      () => {},
      undefined,
      [],
      undefined,
      model,
    );
    player.target(base, 1);
    player.advance(1);
    player.target(slide, 1);
    player.advance(0.05);
    expect(key.position.z).toBeCloseTo(-0.5);
    const next = createInteractionPlayer(
      model.mechanisms,
      draws,
      () => {},
      player.checkpoint(),
      [],
      undefined,
      model,
    );
    player.dispose();
    next.advance(0.05);
    expect(key.position.z).toBeCloseTo(-1);
    next.advance(0.1);
    expect(next.read(slide).current).toBe(0);
    next.target(arm, 1);
    next.advance(1);
    next.target(slide, 1);
    next.advance(0.1);
    expect(key.position.y).toBeCloseTo(1);
    next.advance(1);
    expect(key.position.length()).toBeCloseTo(0);
    const local = Vector3.TransformNormal(new Vector3(1, 0, 0), key.computeWorldMatrix(true));
    expect(local.y).toBeCloseTo(1);
    next.target(slide, 1);
    next.advance(1);
    expect(next.read(slide).current).toBe(0);
    expect(next.read(base).current).toBe(1);
    next.initial();
    next.advance(1);
    expect(next.atRest()).toBe(true);
  } finally {
    engine.dispose();
  }
});

it("rejects nonexistent or ambiguous material targets, cycles, and absent rigid owners", () => {
  for (const change of [
    { parts: ["missing"] },
    { ratings: [{ material: "other", emission: 2 }] },
    {
      ratings: [
        { material: "case", emission: 2 },
        { material: "case", emission: 1 },
      ],
    },
    { ratings: [{ material: "case", emission: Number.NaN }] },
  ])
    expect(() =>
      bindMechanisms({ meshes: [panel], emissionControls: [{ ...dimmer, ...change }] }),
    ).toThrow();
  for (const parent of ["key", "missing"])
    expect(() =>
      bindMechanisms({
        ...assembly,
        motionParents: [...(assembly.motionParents ?? []), { part: "base", parent }],
      }),
    ).toThrow();
});

it("mounts siblings on non-visual joints without inventing draws or welding other frames", () => {
  const leaves = ["one", "two", "three"];
  const stock: GalleryModel = {
    meshes: [
      {
        ...panel,
        surfaces: leaves.map((id, i) => ({
          part: id,
          slot: parseLocalId(id, "slot"),
          firstIndex: i * 3,
          indexCount: 3,
        })),
      },
    ],
    mechanisms: {
      schemaVersion: 1,
      controls: [
        base,
        arm,
        {
          ...slide,
          outputs: leaves.map((part) => ({ kind: "translate", part, delta: [1, 0, 0] })),
        },
      ],
    },
    motionParents: [
      { part: "arm", parent: "base", frame: true },
      ...leaves.map((part) => ({
        part,
        parent: part === "three" ? "base" : "arm",
        frame: true as const,
      })),
    ],
  };
  const model = bindMechanisms(stock);
  expect(model.meshes.map((m) => m.surfaces?.map((s) => s.part))).toEqual([
    ["one", "two"],
    ["three"],
  ]);
  // Omitting a joint declaration, colliding with a visible owner and
  // disconnecting the last physical child must all fail admission.
  expect(() => bindMechanisms({ ...stock, meshes: [...stock.meshes, part("base")] })).toThrow();
  expect(() =>
    bindMechanisms({ ...stock, motionParents: stock.motionParents?.slice(0, 1) ?? [] }),
  ).toThrow();
  expect(() =>
    bindMechanisms({
      ...stock,
      motionParents: stock.motionParents?.map(({ part, parent }) => ({ part, parent })) ?? [],
    }),
  ).toThrow();
  expect(() =>
    bindMechanisms({
      ...stock,
      motionParents: [...(stock.motionParents ?? []), { part: "base", parent: "arm", frame: true }],
    }),
  ).toThrow();
});
