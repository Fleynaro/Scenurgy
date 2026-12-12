import { describe, expect, it, vi } from "vitest";
import { parseLocalId } from "@scenurgy/contracts";
import {
  defineWearable,
  fittedShell,
  rigidSkin,
  wearableBounds,
  wearableColor,
  wearableConflict,
  WearableMesh,
  type EquipmentBody,
  type GalleryMesh,
  type WearableBuilder,
  type WearableFitContext,
} from "@scenurgy/asset-sdk";
import { composeOutfit } from "@scenurgy/asset-runtime";

/** @param span - Variable width of a membrane in metres.
 * @returns A non-humanoid test wearer. The two regions share a GPU draw,
 * not a contiguous vertex span. Both use the same material. */
function wearer(span = 1): EquipmentBody {
  const at = [2, 3, 0] as const;
  const skin = rigidSkin(6, 1);
  const source: GalleryMesh = {
    part: "carapace",
    material: "chitin",
    color: [1, 1, 1],
    positions: Float32Array.of(0, 0, 0, 10, 0, 0, span, 0, 0, 11, 0, 0, 0, 1, 0, 10, 1, 0),
    normals: Float32Array.from({ length: 18 }, (_, i) => (i % 3 === 2 ? 1 : 0)),
    indices: Uint16Array.of(4, 0, 2, 1, 3, 5),
    surfaces: [
      { slot: parseLocalId("first", ""), part: "fin.a", firstIndex: 0, indexCount: 3 },
      { slot: parseLocalId("second", ""), part: "fin.b", firstIndex: 3, indexCount: 3 },
    ],
    skin: {
      ...skin,
      morphs: [
        {
          channel: "twist",
          modulator: "turn",
          vertices: Uint32Array.of(1, 2, 4),
          deltas: Float32Array.of(9, 9, 9, 1, 2, 3, 4, 5, 6),
        },
        { channel: "turn", vertices: Uint32Array.of(5), deltas: Float32Array.of(1, 1, 1) },
      ],
    },
  };
  return {
    model: {
      rig: {
        stature: 2,
        joints: [
          { id: "root", at: [0, 0, 0], parent: -1 },
          { id: "hinge", at, parent: 0 },
        ],
        clips: [],
        channels: ["twist", "turn"],
        expressions: [],
        focus: { at, radius: 1 },
      },
      meshes: [source],
      facts: { LOD: 0 },
    },
    level: 0,
    slots: ["arc:foil", "arc:trim"],
    slotDefinitions: [
      {
        id: "arc:foil",
        aliases: ["arc:alias"],
        label: "Foil",
        capacity: 3,
        allowedLayers: ["base", "armor", "mid"],
        stacking: "ordered",
        tags: [],
      },
      {
        id: "arc:trim",
        label: "Trim",
        capacity: 1,
        allowedLayers: ["accessory"],
        stacking: "exclusive",
        tags: [],
      },
    ],
    anchors: { pivot: { joint: "hinge", at } },
    regions: { wing: ["fin.a"], ridge: ["fin.b"], flap: ["fin.a"] },
    target: {
      instanceId: "test",
      stature: 2,
      rig: {
        family: "foil",
        version: 1,
        capabilities: ["skinning", "socket-attachments"],
        bones: { hinge: "hinge" },
        sockets: { pivot: { position: at, rotation: [0, 0, 0, 1] } },
      },
      morphology: { species: "skate", tags: [], appendages: [], excludedRegions: [] },
      morphs: [],
      bodyRegions: ["wing", "ridge", "flap"].map((id) => ({ id, visible: true })),
    },
  };
}

/** @param patch - Change only the constraint or evidence under test.
 * @returns A linked cloth supplier using one declared surface. */
function cloth(patch: Partial<WearableBuilder> = {}) {
  return defineWearable(
    {
      id: "cloth/v1",
      name: "Pattern",
      category: "clothing",
      layer: "base",
      slots: ["arc:foil"],
      coverage: ["wing"],
      anchors: [],
      clearance: 0.002,
      thickness: 0.003,
      fields: [{ kind: "range", key: "swatch", label: "Colour", min: 0, max: 0xffffff, step: 1 }],
      defaults: { swatch: 0x123456 },
      build(ctx) {
        return fittedShell(ctx, "wing").map((draw) => ({
          ...draw,
          material: "thread",
          roughness: 0.63,
          color: wearableColor(Number(ctx.values.swatch)),
        }));
      },
      ...patch,
    },
    ["foil"],
  );
}

const base = cloth();
const metal = cloth({
  id: "tile",
  layer: "armor",
  slots: ["arc:alias"],
  thickness: 0.008,
  hiddenRegions: ["wing"],
});
const pin = cloth({
  id: "hardware",
  layer: "accessory",
  slots: ["arc:trim"],
  anchors: ["pivot"],
  coverage: [],
  category: "accessory",
  build(ctx) {
    const author = new WearableMesh(ctx.body.level);
    const stock = {
      material: "gold",
      metallic: 0.84,
      roughness: 0.31,
      color: wearableColor(0xbbac55),
    };
    const pivot = ctx.anchor("pivot");
    author.panel("clasp", stock, ctx.joint(pivot.joint), pivot.at, [0.12, 0.09, 0.02]);
    author.panel("button", stock, ctx.joint(pivot.joint), [2, 3, 0.02], [0.07, 0.07, 0.03], 1);
    return author.build();
  },
});
const request = [{ provider: base.id }, { provider: metal.id }, { provider: pin.id }];

describe("one provider-neutral wearable pipeline", () => {
  it("fits the exact owner, compacts the skin and remaps sparse corrective rows", () => {
    const body = wearer();
    const snapshot = structuredClone(body);
    const built = composeOutfit(body, [base], [{ provider: base.id, values: { swatch: 0 } }]);
    expect(built.rig).toBe(body.model.rig);
    expect(built.meshes[0]).toBe(body.model.meshes[0]);
    const shell = built.meshes[1];
    expect(shell?.part).toBe("cloth/v1/fin.a");
    expect(shell?.color).toEqual([0, 0, 0]);
    expect(shell?.roughness).toBe(0.63);
    expect(shell?.positions.length).toBe(9);
    expect(shell?.indices).toEqual(Uint16Array.of(2, 0, 1));
    expect(shell?.skin?.morphs).toEqual([
      {
        channel: "twist",
        modulator: "turn",
        vertices: Uint32Array.of(1, 2),
        deltas: Float32Array.of(1, 2, 3, 4, 5, 6),
      },
    ]);
    expect(shell?.skin?.indices).toEqual(rigidSkin(3, 1).indices);
    expect(body).toEqual(snapshot);
  });

  it("masks only opaque body and inner fitted cuts, never another range in the same draw", () => {
    const body = wearer();
    const a = composeOutfit(body, [base, metal, pin], request);
    const b = composeOutfit(body, [pin, metal, base], [...request].reverse());
    expect(a).toEqual(b);
    expect(a.meshes.map((m) => m.part)).toEqual(["carapace", "tile/fin.a", "hardware/batch.clasp"]);
    expect(a.meshes[0]?.indices).toEqual(Uint16Array.of(1, 3, 5));
    expect(a.meshes[0]?.surfaces).toEqual([
      { firstIndex: 0, indexCount: 3, part: "fin.b", slot: "second" },
    ]);
    expect(a.meshes[1]?.positions[2]).toBeCloseTo(0.015, 7);
    expect(a.meshes[2]?.surfaces?.map((s) => s.part)).toEqual([
      "hardware/clasp",
      "hardware/button",
    ]);
    expect(a.meshes[2]?.skin?.indices[0]).toBe(1);
    expect(a.facts?.Equipped).toBe(3);
    expect(body.model.meshes[0]?.indices.length).toBe(6);
    expect(composeOutfit(body, [base], []).meshes).toEqual(body.model.meshes);
  });

  it("re-fits at 112 changed scales and region aliases without looking up a species", () => {
    const flap = cloth({
      id: "remapped",
      layer: "mid",
      coverage: ["flap"],
      build(ctx) {
        return fittedShell(ctx, "flap");
      },
    });
    for (let i = 1; i <= 112; i++) {
      const body = wearer(i / 39);
      const model = composeOutfit(
        body,
        [flap, base],
        [{ provider: flap.id }, { provider: base.id }],
      );
      const bounds = wearableBounds(model.meshes.slice(-1));
      expect(bounds.width).toBeCloseTo(i / 39, 6);
      expect(bounds.back).toBeCloseTo(0.01, 7);
    }
  });

  it("relieves a concave fold at the same shared seam on two layers, or explicitly refuses", () => {
    const body = wearer(0.006);
    const source = body.model.meshes[0];
    if (!source?.normals) throw Error("Missing reference mesh");
    // The converging six-millimetre fold spans the first face. The second
    // owner shares its closing edge in the opposite direction.
    source.indices.set([4, 0, 2, 4, 2, 3]);
    source.normals.set([0.8, 0, 0.6], 0);
    source.normals.set([-0.8, 0, 0.6], 6);
    const flexible = cloth({
      coverage: ["wing", "ridge"],
      maxCompression: 0.8,
      build(ctx) {
        return [...fittedShell(ctx, "wing"), ...fittedShell(ctx, "ridge")];
      },
    });
    const upper = { ...flexible, id: "extra", layer: "mid" as const };
    const items = [{ provider: flexible.id }, { provider: upper.id }];
    expect(() => composeOutfit(body, [base], [{ provider: base.id }])).toThrow(/Folded/);
    expect(() => composeOutfit(body, [base, upper], items)).toThrow(/compression/);
    const draws = composeOutfit(body, [flexible, upper], items).meshes.slice(1);
    expect(draws).toHaveLength(4);
    for (const first of [0, 2]) {
      const a = draws[first],
        b = draws[first + 1];
      if (!a || !b) throw Error("Missing shared edge");
      expect(a.indices).toEqual(Uint16Array.of(2, 0, 1));
      expect(b.indices).toEqual(Uint16Array.of(2, 0, 1));
      expect(a.positions.slice(3, 6)).toEqual(b.positions.slice(0, 3));
      expect(a.positions.slice(6, 9)).toEqual(b.positions.slice(6, 9));
      expect(a.positions[3]).toBeGreaterThan(a.positions[0] ?? NaN);
      expect(a.positions[8]).toBeCloseTo(first === 0 ? 0.00125 : 0.0025, 7);
    }
  });

  it("changes tessellation without changing rigid semantic owners, scale or frame", () => {
    const sizes = [0, 1, 2].map((level) => {
      const body = wearer();
      const out = composeOutfit(
        { ...body, level, model: { ...body.model, facts: { LOD: level } } },
        [pin],
        [{ provider: pin.id }],
      );
      const draws = out.meshes.slice(1);
      const bounds = wearableBounds(draws);
      expect(bounds.x).toBeCloseTo(2, 6);
      expect(bounds.y).toBeCloseTo(3, 6);
      expect(bounds.width).toBeCloseTo(0.12, 6);
      expect(draws[0]?.surfaces?.map((s) => s.part)).toEqual(["hardware/clasp", "hardware/button"]);
      return draws[0]?.indices.length ?? 0;
    });
    expect(sizes[0]).toBeGreaterThan(sizes[1] ?? 0);
    expect(sizes[1]).toBeGreaterThan(sizes[2] ?? 0);
  });

  it("preflights actual sockets, anchors, palette, coverage and morphology before allocation", () => {
    const body = wearer();
    const build = vi.fn((context: WearableFitContext) => base.build(context));
    const run = (b: EquipmentBody) =>
      composeOutfit(
        b,
        [{ ...base, build }, pin],
        [request[0] ?? { provider: "" }, { provider: pin.id }],
      );
    expect(() => run({ ...body, anchors: {} })).toThrow(/anchor/);
    expect(() => run({ ...body, anchors: { pivot: { joint: "missing", at: [2, 3, 0] } } })).toThrow(
      /joint/,
    );
    expect(() => run({ ...body, anchors: { pivot: { joint: "hinge", at: [0, 0, 0] } } })).toThrow(
      /Mismatched/,
    );
    expect(() => run({ ...body, level: 1 })).toThrow(/LOD/);
    expect(() => run({ ...body, regions: { wing: ["carapace"] } })).toThrow(/region/);
    expect(() => run({ ...body, slots: ["arc:foil"] })).toThrow(/registered/);
    expect(() =>
      composeOutfit(
        body,
        [{ ...base, build, incompatibleRegions: ["ridge"] }],
        [{ provider: base.id }],
      ),
    ).toThrow(/Incompatible/);
    expect(build).not.toHaveBeenCalled();
  });

  it("refuses conflicting claims across aliases and closed layers in either order", () => {
    const sealed = cloth({ exclusiveSlots: ["arc:foil"] });
    const alternative = cloth({ id: "other", slots: ["arc:alias"] });
    expect(wearableConflict(base, { ...metal, slots: base.slots })).toBeUndefined();
    expect(wearableConflict(sealed, { ...metal, slots: base.slots })).toBe("arc:foil");
    for (const choices of [
      [sealed, metal],
      [metal, sealed],
      [base, alternative],
    ]) {
      expect(() =>
        composeOutfit(
          wearer(),
          choices,
          choices.map((c) => ({ provider: c.id })),
        ),
      ).toThrow(/Conflicting/);
    }
    const body = wearer();
    expect(() =>
      composeOutfit(
        {
          ...body,
          slots: [...body.slots, "arc:alias"],
          slotDefinitions: [
            ...(body.slotDefinitions ?? []),
            {
              id: "arc:alias",
              label: "collision",
              capacity: 1,
              allowedLayers: ["base"],
              stacking: "ordered",
              tags: [],
            },
          ],
        },
        [base],
        [{ provider: base.id }],
      ),
    ).toThrow(/Duplicate/);
  });

  it("rejects bad ink, geometry, skin weights and ownership instead of returning a partial model", () => {
    const body = wearer();
    const original = body.model.meshes[0];
    if (!original) throw Error("Missing test data");
    const bad: Partial<GalleryMesh>[] = [
      { metallic: 1.1 },
      { normals: new Float32Array(18) },
      { indices: Uint16Array.of(4, 2, 0, 1, 3, 5) },
      { color: [0, 1, NaN] },
      { indices: Uint16Array.of(0, 1, 6) },
      { skin: rigidSkin(6, 2) },
      { surfaces: [] },
      { positions: new Float32Array(18).fill(Infinity) },
      { fitRegion: "ridge" },
      { skin: { ...rigidSkin(6, 1), weights: new Float32Array(24) } },
    ];
    for (const patch of bad) {
      const item = cloth({ build: () => [{ ...original, ...patch }] });
      expect(() => composeOutfit(body, [item], [{ provider: item.id }])).toThrow();
    }
  });

  it("checks sparse controls, duplicate installs/instances, cancellation and work budget", () => {
    const body = wearer();
    for (const swatch of [-1, 1.5, 0x1000000, Infinity, "0"])
      expect(() =>
        composeOutfit(body, [base], [{ provider: base.id, values: { swatch } }]),
      ).toThrow();
    expect(() =>
      composeOutfit(body, [base], [{ provider: base.id, values: { extra: 0 } }]),
    ).toThrow();
    expect(() => composeOutfit(body, [], request)).toThrow(/Unknown/);
    expect(() => composeOutfit(body, [base, base], [])).toThrow(/Duplicate/);
    expect(() =>
      composeOutfit(body, [base], [{ provider: base.id }, { provider: base.id }]),
    ).toThrow(/duplicate/);
    expect(() =>
      composeOutfit(
        body,
        [base],
        Array.from({ length: 129 }, (_, i) => ({ provider: base.id, id: "item" + String(i) })),
      ),
    ).toThrow(/budget/);
    const controller = new AbortController();
    const interrupted = cloth({
      build(ctx) {
        controller.abort();
        return fittedShell(ctx, "wing");
      },
    });
    expect(() =>
      composeOutfit(body, [interrupted], [{ provider: interrupted.id }], controller.signal),
    ).toThrow();
  });
});

describe("open wearable lofts", () => {
  for (const level of [0, 1, 2])
    it(
      "preserves closed caps and emits just the same sides when open at LOD " + String(level),
      () => {
        const make = (closure?: "closed" | "open") => {
          const mesh = new WearableMesh(level);
          mesh.loft(
            "rim",
            { material: "canvas", color: [1, 0, 0] },
            1,
            [0, 0, 0],
            [
              [0, 0.06, 0.07],
              [0.2, 0.08, 0.09, 0.011, -0.01],
            ],
            1,
            undefined,
            closure,
          );
          const draw = mesh.build()[0];
          if (!draw?.normals) throw Error("Missing loft");
          return { draw, n: mesh.steps };
        };
        const { draw: legacy, n } = make();
        const { draw: open } = make("open");
        expect(make("closed").draw).toEqual(legacy);
        expect(legacy.indices.length).toBe(12 * n);
        expect(open.indices).toEqual(legacy.indices.slice(0, 6 * n));
        expect(open.positions).toEqual(legacy.positions.slice(0, 6 * n));
        expect(open.normals).toEqual(legacy.normals?.slice(0, 6 * n));
        expect(open.surfaces?.[0]?.indexCount).toBe(6 * n);
        expect(open.skin?.indices).toEqual(legacy.skin?.indices.slice(0, 8 * n));
        expect(open.skin?.weights).toEqual(legacy.skin?.weights.slice(0, 8 * n));
      },
    );
});
