import { describe, expect, it } from "vitest";
import { type GalleryModel, checkedGalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { measure } from "../../../apps/client/gallery/catalog";

describe("Naboo inspection metal", () => {
  it.each([
    ["naboo-n1-starfighter", "star-wars:n1-coat-silver"],
    ["naboo-royal-starship", "star-wars:nubian-finish-silver"],
  ] as const)(
    "keeps %s reflective without repainting its pixels or changing a draw",
    async (key, slot) => {
      const card = cards.find((candidate) => candidate.id === key);
      const seed = card?.presets[0];

      /** @param polish - Independent surface control, percentage.
       * @param wear - Oxidation amount, percentage. @returns The real silver
       * batch together with its card's allocation and draw count. */
      async function surface(polish: number, wear: number) {
        if (!card || !seed) throw Error("Missing Naboo aircraft");
        const values = checkedGalleryValues(card, { ...seed.values, polish, wear, lod: "mid" });
        const result = await card.build(values);
        const metal = result.meshes.find((mesh) => mesh.material === slot);
        if (!metal) throw Error("Missing conductor");
        expect(metal.emission ?? 0).toBe(0);
        expect(metal.surfaceMap).toBeUndefined();
        expect(metal.metallic).toBeGreaterThan(0.7);
        return { metal, summary: measure(result), batches: result.meshes.length };
      }

      const clean = await surface(100, 0);
      const brushed = await surface(0, 0);
      const oxidized = await surface(100, 100);
      expect(clean.metal.metallic).toBe(brushed.metal.metallic);
      expect(clean.metal.roughness).toBeLessThan(brushed.metal.roughness ?? 0);
      expect(oxidized.metal.roughness).toBeGreaterThan(clean.metal.roughness ?? 1);
      expect(oxidized.metal.metallic).toBeLessThan(clean.metal.metallic ?? 0);
      for (const variant of [brushed, oxidized]) {
        expect(variant.metal.color).toEqual(clean.metal.color);
        expect(variant.summary).toEqual(clean.summary);
        expect(variant.batches).toBe(clean.batches);
        expect(variant.metal.indices).toEqual(clean.metal.indices);
        expect(variant.metal.positions).toEqual(clean.metal.positions);
        expect(variant.metal.surfaces).toEqual(clean.metal.surfaces);
      }
    },
  );
});

describe("Mounted and furnished inspections", () => {
  /** @param key - Card from production discovery. @param overrides - Validated fields.
   * @returns One real projection without retessellating or installing a parent room. */
  async function inspect(
    key: string,
    overrides: Record<string, number | string> = {},
  ): Promise<GalleryModel> {
    const card = cards.find((item) => item.id === key);
    const preset = card?.presets[0];
    if (!card || !preset) throw Error("Missing fixture: " + key);
    return card.build(checkedGalleryValues(card, { ...preset.values, ...overrides }));
  }
  it("keeps shell treatment, maker's markings and engine lights separate through LOD", async () => {
    for (const lod of ["near", "mid", "far"]) {
      const result = await inspect("venator", { lod, livery: "cobalt", panelDensity: 44 });
      const shell = result.meshes.find((m) => m.material === "star-wars:vnt-shell");
      expect(shell?.stock).toBe("enamel");
      expect(shell?.weatheringScale).toBe(1);
      expect(shell?.weathering).toBeCloseTo(0.12 + 0.0086 * 44);
      expect(result.meshes.some((m) => m.stock === "metal")).toBe(true);
      expect(result.meshes.some((m) => m.emission)).toBe(true);
      for (const draw of result.meshes) {
        if (draw.emission) expect(draw.stock).toBeUndefined();
        if (draw.material === "star-wars:vnt-cobalt") expect(draw.stock).toBe("enamel");
      }
      measure(result);
    }
  });
  it("distinguishes a tiled inlay from its surround, isolators and powered fittings", async () => {
    const lobby = await inspect("invisible-hand-turbolift-lobby");
    const stock = (slot: string) =>
      lobby.meshes.find((m) => m.material === "star-wars:turbolift.finish." + slot)?.stock;
    expect([stock("frame"), stock("inlay"), stock("stripe"), stock("seam")]).toEqual([
      "metal",
      "ceramic",
      "enamel",
      "rubber",
    ]);
    const hatch = await inspect("invisible-hand-escape-pod-hatch");
    expect(hatch.meshes.some((m) => m.stock === "rubber")).toBe(true);
    expect(hatch.meshes.some((m) => m.stock === "metal")).toBe(true);
    expect(hatch.mechanisms).toBeDefined();
    for (const m of hatch.meshes.filter((m) => m.emission)) expect(m.stock).toBeUndefined();
  });
  it("keeps installed upholstery and frame finishes off the bridge maps and glazing", async () => {
    // Check the actual composed projection. Its frame, padding, mapped walls
    // and glass share a room but not a treatment or a chart.
    const model = await inspect("invisible-hand-command-bridge");
    const draws = model.meshes;
    const mapped = draws.filter((m) => m.surfaceMap);
    const optical = draws.filter((m) => (m.opacity ?? 1) < 1);
    expect(mapped.length).toBeGreaterThan(0);
    expect(optical.length).toBeGreaterThan(0);
    for (const m of [...mapped, ...optical]) expect(m.stock).toBeUndefined();
    expect(draws.find((m) => m.material === "star-wars:bridgeFit.finish.pad")?.stock).toBe(
      "polymer",
    );
    expect(draws.find((m) => m.material === "star-wars:bridgeFit.finish.frame")?.stock).toBe(
      "metal",
    );
    expect(draws.find((m) => m.material === "star-wars:bridgeFit.finish.skin")?.stock).toBe(
      "enamel",
    );
    measure(model);
  });
  it("follows the overhead attachment, not the room, level or pose", async () => {
    const prefix = "invisible-hand-";
    for (const id of ["ceiling-arm", "duct-fan", "cable-harness", "bridge-pendant"]) {
      const { stage } = await inspect(prefix + id, { lod: "far" });
      expect(stage?.floor).toBe("none");
      expect(stage?.elevation).toBeLessThan(0);
      expect(stage?.lights).toHaveLength(1);
      expect(stage?.lights?.[0]?.at[1]).toBeLessThan(0);
    }
    const { stage } = await inspect(prefix + "ground-arm");
    expect(stage?.elevation).toBeUndefined();
    expect(stage?.lights).toBeUndefined();
  });
  it("keeps the same illumination at a scaled grille", async () => {
    const normal = (await inspect("invisible-hand-duct-fan", { scale: 1 })).stage;
    const half = (await inspect("invisible-hand-duct-fan", { scale: 0.5 })).stage;
    expect(half?.elevation).toBeCloseTo(normal?.elevation ?? 0);
    expect(half?.lights?.[0]?.range).toBeCloseTo((normal?.lights?.[0]?.range ?? 0) * 0.5);
    expect(half?.lights?.[0]?.intensity).toBeCloseTo((normal?.lights?.[0]?.intensity ?? 0) * 0.25);
  });
  it("uses mineral grain for marble and reserves the velvet chart for near upholstery", async () => {
    const seat = await inspect("theed-throne");
    expect(seat.stage?.floor).toBe("matte");
    expect(seat.meshes.some((m) => m.detail?.kind === "weave")).toBe(true);
    for (const lod of ["near", "mid", "far"]) {
      const marble = (await inspect("theed-urn", { lod })).meshes.find(
        (m) => m.material === "star-wars:palace.finish.stone",
      );
      expect(marble?.stock).toBe("stone");
      expect(marble?.detail).toBeUndefined();
      expect(marble?.stockStrength).toBeGreaterThan(0);
    }
    const lamp = await inspect("theed-sconce");
    expect(lamp.meshes.some((m) => Boolean(m.emission) && !m.detail)).toBe(true);
    for (const lod of ["mid", "far"])
      expect((await inspect("theed-throne", { lod })).meshes.some((m) => m.detail)).toBe(false);
  });
});
