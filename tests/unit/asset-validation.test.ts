import { expect, it, vi } from "vitest";
import { canonicalJson, canonicalHash, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import {
  sealAssetRecipe,
  assetRecipeLimits,
  validateBuiltAsset,
  validatePreparedAsset,
  validateProjectedAssetBindings,
} from "@scenurgy/asset-sdk";
import type {
  AssetProjectionBindings,
  BuiltAsset,
  GeometryBatch,
  PreparedAsset,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";

/** @param value - Fixture key. @returns Valid part, port, piece or slot ID. */
const key = (value: string) => parseLocalId(value, "");
/** @param name - Qualified fixture metadata. @returns Typed symbol. */
const symbol = (name: string) => parseSymbol("fixture:" + name, "");

/** @returns Detached prepared and emitted descriptors for each test. */
function fixture(): {
  readonly prepared: PreparedAsset;
  readonly built: BuiltAsset;
  readonly batch: GeometryBatch;
} {
  const root = key("root"),
    foot = key("foot"),
    floor = key("floor"),
    finish = key("finish"),
    cap = key("cap");
  const a = key("bodyPiece"),
    b = key("footPiece");
  const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  const prepared: PreparedAsset = {
    provider: symbol("provider"),
    packageDigest: "a".repeat(64),
    catalog: "d".repeat(64),
    dependencyFingerprint: "e".repeat(64),
    recipeVersion: 1,
    digest: "b".repeat(64),
    construction: {
      schemaVersion: 1,
      bounds: { min: [0, 0, 0], max: [1, 0, 1] },
      accuracy: "exact",
      parts: [
        { id: foot, type: symbol("Foot"), parent: root, pose },
        { id: root, type: symbol("Assembly"), pose },
      ],
      slots: [
        {
          id: finish,
          part: foot,
          substance: symbol("wood"),
          appearance: symbol("coating"),
          optical: { kind: "opaque" },
        },
        {
          id: cap,
          part: foot,
          substance: symbol("wood"),
          appearance: symbol("exposed"),
          optical: { kind: "opaque" },
        },
      ],
      attachments: [],
      supports: [
        {
          id: floor,
          part: foot,
          contract: symbol("floorSupport"),
          version: 1,
          pose,
          tolerance: 0.001,
          required: true,
          mode: "requiresSupport",
          loadNewtons: 25,
        },
      ],
      body: { kind: "dynamic", centre: [0, 0, 0], mass: 3 },
      colliders: [
        {
          id: key("proxy"),
          part: foot,
          response: "solid",
          pose,
          shape: { kind: "box", size: [1, 0.1, 1] },
        },
      ],
      fracture: {
        kind: "local",
        recipe: "c".repeat(64),
        pieces: [
          { id: a, parts: [root], mass: 2, supports: [] },
          { id: b, parts: [foot], mass: 1, supports: [floor] },
        ],
        bonds: [{ id: key("bracket"), pieces: [a, b], resistance: 1, cap }],
      },
      lods: [
        {
          level: 0,
          deviation: 0,
          maxTriangles: 1,
          maxBytes: 200,
          exactParts: [foot],
          ports: [floor],
        },
      ],
    },
  };
  const batch: GeometryBatch = {
    id: key("surface"),
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 2, 1]),
    mapping: { kind: "uv0", uv: new Float32Array([0, 0, 1, 0, 0, 1]) },
    surfaces: [{ firstIndex: 0, indexCount: 3, slot: finish }],
  };
  return {
    prepared,
    built: { schemaVersion: 1, recipe: prepared.digest, level: 0, geometry: [batch] },
    batch,
  };
}

it("permits an omitted non-exact draw but does not let metadata certify an exact LOD", () => {
  const { prepared } = fixture();
  const construction = prepared.construction;
  const [foot, frame] = construction.parts;
  const [floor] = construction.supports;
  const [finish] = construction.slots;
  const [reference] = construction.lods;
  if (!foot || !frame || !floor || !finish || !reference)
    throw Error("Incomplete construction fixture");
  const marker = {
    ...floor,
    id: key("marker"),
    required: false,
  };
  const geometry: AssetProjectionBindings = {
    bounds: construction.bounds,
    triangles: 1,
    parts: [
      { ...frame, ports: [] },
      { ...foot, ports: [marker.id, floor.id] },
    ],
    meshes: [{ surfaces: [{ slot: finish.id, part: foot.id, appearance: finish.appearance }] }],
  };
  const recipe = validatePreparedAsset({
    ...prepared,
    construction: {
      ...construction,
      attachments: [marker],
      lods: [
        { ...reference, ports: [floor.id, marker.id] },
        { ...reference, level: 1, deviation: 0.1, exactParts: [], maxTriangles: 0 },
      ],
    },
  });
  const sparse = { ...geometry, triangles: 0, meshes: [] };
  expect(() => {
    validateProjectedAssetBindings(recipe, 0, geometry);
  }).not.toThrow();
  expect(() => {
    validateProjectedAssetBindings(recipe, 1, sparse);
  }).not.toThrow();
  expect(() => {
    validateProjectedAssetBindings(recipe, 0, sparse);
  }).toThrow(/exact surface coverage/);
  expect(() => {
    validateProjectedAssetBindings(recipe, 1, geometry);
  }).toThrow(/triangle allowance/);
});

it("draws a shared finish once and retains each indexed owner across alternating triangles", async () => {
  const { prepared, built, batch } = fixture();
  const { parts, slots, lods } = prepared.construction;
  const [foot, joint] = parts,
    [finish, cap] = slots,
    level = lods[0];
  if (!foot || !joint || !finish || !cap || !level) throw Error("Incomplete construction fixture");

  // Four triangles meet at the centre of a square. The two opposite pairs
  // belong to different components, so a pick cannot use the first run alone.
  const mesh: GeometryBatch = {
    ...batch,
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 0.5, 0, 0.5]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    indices: new Uint16Array([0, 2, 4, 2, 3, 4, 3, 1, 4, 1, 0, 4]),
    mapping: { kind: "triplanar", metresPerUnit: 1 },
    surfaces: [finish.id, cap.id, finish.id, cap.id].map((slot, face) => ({
      slot,
      firstIndex: 3 * face,
      indexCount: 3,
    })),
  };
  const body = { ...joint, id: key("body") };
  const sibling = { ...joint, id: key("sibling") };
  const swatch = { rgb: 0x414141, roughness: 0.5 };

  /**
   * @param grouping - How the second slot relates to the first in the hierarchy.
   * @param appearance - Exact finish pin. Two different pins deliberately use equal RGBs.
   * @param source - Alternating four-face mesh or the original single triangle.
   * @returns The public gallery adapter's projection of validated fixture geometry.
   */
  const preview = (
    grouping: "siblings" | "same" | "roots",
    appearance = finish.appearance,
    source = mesh,
  ) => {
    const recipe: PreparedAsset = {
      ...prepared,
      construction: {
        ...prepared.construction,
        parts: [
          foot,
          grouping === "roots" ? sibling : { ...sibling, parent: joint.id },
          { ...joint, parent: body.id },
          body,
        ],
        slots: [finish, { ...cap, part: grouping === "same" ? foot.id : sibling.id, appearance }],
        fracture: { kind: "none", reason: symbol("rigid") },
        lods: [{ ...level, maxBytes: 256, maxTriangles: 4 }],
      },
    };
    return buildGalleryProvider(
      { namespace: "fixture", version: "1.0.0" },
      (pin) => ({
        id: recipe.provider,
        pin,
        open: () => ({
          prepare: () => Promise.resolve({ kind: "Witness", value: recipe }),
          build: () =>
            Promise.resolve({ kind: "Witness", value: { ...built, geometry: [source] } }),
        }),
      }),
      {},
      0,
      1729,
      { [finish.appearance]: swatch, [cap.appearance]: swatch },
    );
  };

  const merged = await preview("siblings");
  expect(merged.meshes).toHaveLength(1);
  const draw = merged.meshes[0];
  expect(draw?.part).toBe(joint.id);
  expect(draw?.indices).toBe(mesh.indices);
  expect(draw?.positions).toBe(mesh.positions);
  expect(draw?.surfaces).toEqual(
    mesh.surfaces.map((range, i) => ({
      ...range,
      part: i % 2 === 0 ? foot.id : sibling.id,
      partType: i % 2 === 0 ? foot.type : sibling.type,
      substance: i % 2 === 0 ? finish.substance : cap.substance,
    })),
  );
  expect((await preview("same")).meshes[0]?.part).toBe(foot.id);
  expect((await preview("roots")).meshes[0]?.part).toBe(mesh.id);

  const single = await preview("siblings", finish.appearance, batch);
  expect(single.meshes).toHaveLength(1);
  expect(single.meshes[0]?.part).toBe(foot.id);
  expect(single.meshes[0]?.indices.buffer).toBe(batch.indices.buffer);
  expect(single.meshes[0]?.indices).toEqual(batch.indices);
  expect(single.meshes[0]?.surfaces).toBeUndefined();

  const mixed = await preview("siblings", cap.appearance);
  expect(mixed.meshes).toHaveLength(4);
  for (const [i, item] of mixed.meshes.entries()) {
    expect(item.material).toBe(i % 2 === 0 ? finish.appearance : cap.appearance);
    expect(item.part).toBe(i % 2 === 0 ? foot.id : sibling.id);
    expect(item.indices.buffer).toBe(mesh.indices.buffer);
    expect(item.indices).toEqual(mesh.indices.subarray(i * 3, i * 3 + 3));
    expect(item.surfaces).toBeUndefined();
  }
});

it("checks actual buffer counts, semantic coverage and the pinned prepared envelope", () => {
  const { prepared, built, batch } = fixture();
  const finish = vi.fn();
  validatePreparedAsset(prepared, { observe: () => ({ finish }) });
  expect(validateBuiltAsset(prepared, built, { observe: () => ({ finish }) })).toEqual({
    vertices: 3,
    triangles: 1,
    bytes: 102,
    bounds: { min: [0, 0, 0], max: [1, 0, 1] },
  });
  expect(finish).toHaveBeenCalledWith("ok", "Validated", {
    "scenurgy.asset.triangles": 1,
    "scenurgy.asset.bytes": 102,
    "scenurgy.asset.vertices": 3,
  });
  expect(() => validateBuiltAsset(prepared, { ...built, recipe: "0".repeat(64) })).toThrow(
    "does not match prepared recipe",
  );
  expect(() => validateBuiltAsset(prepared, { ...built, level: 1 })).toThrow(
    "Unknown prepared level",
  );
  // Slot coverage is measured from actual index ranges. A valid material
  // name in the manifest cannot cover a triangle whose range is absent.
  expect(() =>
    validateBuiltAsset(prepared, { ...built, geometry: [{ ...batch, surfaces: [] }] }),
  ).toThrow("Unmapped geometry indices");
  expect(() =>
    validateBuiltAsset(prepared, {
      ...built,
      geometry: [{ ...batch, surfaces: [{ firstIndex: 0, indexCount: 3, slot: key("unknown") }] }],
    }),
  ).toThrow("Invalid surface slot");
  const escaped = { ...batch, positions: new Float32Array([0, 0, 0, 1.01, 0, 0, 0, 0, 1]) };
  expect(() => validateBuiltAsset(prepared, { ...built, geometry: [escaped] })).toThrow(
    "does not match prepared bounds",
  );
  expect(() =>
    validateBuiltAsset(prepared, {
      ...built,
      geometry: [{ ...batch, indices: new Uint16Array([0, 0, 1]) }],
    }),
  ).toThrow("Degenerate emitted triangle");
  expect(() =>
    validateBuiltAsset(prepared, {
      ...built,
      geometry: [{ ...batch, indices: new Uint16Array([0, 1, 2]) }],
    }),
  ).toThrow("winding disagrees");
});

it("rejects illegal preparation before accepting any render resources", () => {
  const { prepared } = fixture();
  const { construction } = prepared;
  const first = construction.parts[0],
    second = construction.parts[1];
  if (first === undefined || second === undefined) throw new Error("Expected hierarchy fixture");
  const check = (changes: Partial<PreparedAsset["construction"]>) => {
    validatePreparedAsset({ ...prepared, construction: { ...construction, ...changes } });
  };
  // The child is deliberately stored before its parent in the valid fixture.
  // A forward reference is valid, but changing the parent to a child is a cycle.
  expect(() => {
    check({ parts: [first, { ...second, parent: first.id }] });
  }).toThrow("Cyclic part hierarchy");
  expect(() => {
    check({ parts: [{ ...first, parent: key("missing") }, second] });
  }).toThrow("Unknown parent part");
  expect(() => {
    check({ parts: [{ ...first, pose: { ...first.pose, rotation: [0, 0, 0, 2] } }, second] });
  }).toThrow("normalized quaternion");
  expect(() => {
    check({
      lods: [{ level: 0, deviation: 0, maxTriangles: 1, maxBytes: 120, exactParts: [], ports: [] }],
    });
  }).toThrow("Required interface missing");
  expect(() => {
    check({ body: { kind: "dynamic", centre: [0, 0, 0], mass: 4 } });
  }).toThrow("Piece masses do not conserve body mass");
  expect(() => {
    check({ colliders: [] });
  }).toThrow("Dynamic bodies require an explicit solid shape");
  const slot = construction.slots[0];
  if (slot === undefined) throw new Error("Expected material fixture");
  expect(() => {
    check({ slots: [{ ...slot, optical: { kind: "transmissive", transmittance: 1.001 } }] });
  }).toThrow("Optical transmission");
  const fracture = construction.fracture;
  if (fracture.kind !== "local") throw new Error("Expected local fracture fixture");
  expect(() => {
    check({
      fracture: {
        ...fracture,
        bonds: fracture.bonds.map((bond) => ({ ...bond, cap: key("omitted") })),
      },
    });
  }).toThrow("Missing fracture cap slot");
  expect(() => {
    validatePreparedAsset(prepared, { maxRecords: 1 });
  }).toThrow("Construction records exceed budget");
});

it("does not use unreferenced vertices to satisfy an exact realized envelope", () => {
  const { prepared, built, batch } = fixture();
  const mesh = {
    ...batch,
    positions: new Float32Array([0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 1, 0, 1]),
    normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
    mapping: { kind: "triplanar", metresPerUnit: 1 } as const,
  };
  // The final vertex reaches the claimed corner but no triangle contains
  // it. The visible surface still misses both upper bounds by half a metre.
  expect(() => validateBuiltAsset(prepared, { ...built, geometry: [mesh] })).toThrow(
    "does not match prepared bounds",
  );
});

it("charges backing-store bytes and enforces real vertex and triangle limits before sampling", () => {
  const { prepared, built, batch } = fixture();
  const backing = new ArrayBuffer(256);
  const positions = new Float32Array(backing, 0, 9),
    normals = new Float32Array(backing, 36, 9);
  positions.set(batch.positions);
  normals.set(batch.normals);
  const views = { ...batch, positions, normals };
  const base = built.geometry[0];
  if (base === undefined) throw new Error("Expected one indexed batch");
  const finish = vi.fn();
  // Both views fit in 72 bytes, but together they keep 256 bytes alive. Count
  // backing bytes once and reject the otherwise plausible construction.
  expect(() =>
    validateBuiltAsset(prepared, { ...built, geometry: [views] }, { observe: () => ({ finish }) }),
  ).toThrow("byte budget");
  expect(finish).toHaveBeenCalledWith("error", "BudgetExceeded");
  expect(() => validateBuiltAsset(prepared, built, { maxTriangles: 0 })).toThrow(
    "triangle or range budget",
  );
  expect(() =>
    validateBuiltAsset(prepared, {
      ...built,
      geometry: [{ ...base, indices: new Uint16Array([0, 2, 3]) }],
    }),
  ).toThrow("missing vertex");
  const nan = new Float32Array(batch.positions);
  nan[0] = NaN;
  expect(() =>
    validateBuiltAsset(prepared, { ...built, geometry: [{ ...batch, positions: nan }] }),
  ).toThrow("Nonfinite mesh vertex");
  const lost = { ...batch, normals: new Float32Array(batch.normals.length) };
  expect(() => validateBuiltAsset(prepared, { ...built, geometry: [lost] })).toThrow(
    "Mesh normal must",
  );
});

it("charges articulated streams and rejects invalid bind references, weights and animation data", () => {
  const { prepared, batch, built } = fixture();
  const recipe = {
    ...prepared,
    construction: {
      ...prepared.construction,
      lods: prepared.construction.lods.map((l) => ({ ...l, maxBytes: 2048 })),
    },
  };
  const morph = {
    channel: "bend",
    vertices: new Uint32Array([2]),
    deltas: new Float32Array([0, 1, 0]),
  };
  const skin = {
    indices: new Float32Array(12),
    weights: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    morphs: [morph],
  };
  const track = { joint: 0, rotations: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]) };
  const rig = {
    joints: [{ id: "base", parent: -1, at: [0, 0, 0] as const }],
    clips: [{ id: "bounce", label: "Bounce", duration: 1, tracks: [track] }],
    channelSet: "Coupled",
    channels: ["bend"],
    expressions: [{ label: "Bend", values: { bend: 1 } }],
    focus: { at: [0, 1, 0] as const, radius: 1, joint: 0 },
  };
  const output = { ...built, geometry: [{ ...batch, skin }], rig };
  const original = validateBuiltAsset(prepared, built).bytes;
  expect(validateBuiltAsset(recipe, output).bytes).toBe(original + 96 + 16 + 32);
  expect(() => validateBuiltAsset(recipe, output, { maxBytes: original + 143 })).toThrow();
  expect(() => validateBuiltAsset(recipe, { ...built, geometry: output.geometry })).toThrow();
  expect(() => validateBuiltAsset(recipe, { ...output, rig: { ...rig, channels: [] } })).toThrow();
  expect(() =>
    validateBuiltAsset(recipe, { ...output, rig: { ...rig, channelSet: "" } }),
  ).toThrow();
  for (const joint of [-1, 0.5, 1]) {
    const focus = { ...rig.focus, joint };
    expect(() => validateBuiltAsset(recipe, { ...output, rig: { ...rig, focus } })).toThrow();
  }
  for (const [stream, index, bad] of [
    [track.rotations, 3, 0],
    [skin.weights, 0, 0.4],
    [skin.indices, 2, 1],
    [morph.vertices, 0, 3],
    [morph.deltas, 2, NaN],
  ] as const) {
    const previous = stream[index] ?? 0;
    stream[index] = bad;
    expect(() => validateBuiltAsset(recipe, output)).toThrow();
    stream[index] = previous;
  }
});

it("rejects a motion advertised without any sampled tracks", () => {
  const { prepared, built } = fixture();
  const rig = {
    joints: [{ id: "pivot", parent: -1, at: [0, 0, 0] as const }],
    focus: { at: [0, 0, 0] as const, radius: 1 },
    expressions: [],
    channels: [],
    clips: [{ id: "empty", label: "Empty", duration: 1, tracks: [] }],
  };
  expect(() => validateBuiltAsset(prepared, { ...built, rig })).toThrow(/no tracks/u);
});

it("admits large prepared inventories without changing authoring limits or historical hashes", async () => {
  const { prepared } = fixture();
  const { digest, ...recipe } = prepared;
  expect(digest).toBeTruthy();
  const small = await sealAssetRecipe(recipe);
  expect(small.digest).toBe(await canonicalHash(["scenurgy.recipe.v1", recipe]));
  // Reproduce a large but finite stock ledger with distinct 160-character source notes.
  const ledger = Array.from({ length: 6700 }, (_, i) => String(i) + "x".repeat(160));
  expect(() => canonicalJson(ledger)).toThrow(/budget/i);
  const large = await sealAssetRecipe({ ...recipe, ledger });
  expect(large.ledger).toEqual(ledger);
  await expect(
    sealAssetRecipe({ ...recipe, notes: "x".repeat(assetRecipeLimits.maxBytes) }),
  ).rejects.toThrow(/budget/i);
});
