import { expect, it } from "vitest";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import {
  checkedGalleryValues,
  canonicalAssetRecipe,
  decodeAssetRecipeRecord,
  validatePreparedAsset,
  validateBuiltAsset,
  type ProviderData,
  type PreparedAsset,
  type GalleryBuilder,
} from "@scenurgy/asset-sdk";
import { starWarsManifest } from "@scenurgy/star-wars-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  nabooN1Provider,
  n1InspectionManifest,
  linkN1Refit,
  n1RefitDesign,
  decodeN1Refit,
  decodeN1RefitRecipe,
  decodeNabooN1Recipe,
  n1Berth,
  n1Anchors,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-n1-starfighter";
import { axisHit, draws, geometryDigest, budget, witness, triangleCount } from "./starship-probes";

async function fixture() {
  const manifest = await n1InspectionManifest();
  const digest = await canonicalHash(manifest);
  const link = linkN1Refit({ namespace: manifest.namespace, version: manifest.version, digest });
  const frame = parseDurableId("fixture:theed", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    branch: parseLocalId("root", ""),
    job: parseLocalId("cockpit", ""),
    revision: 0,
    writerEpoch: 1,
  };
  const control = { signal: new AbortController().signal };
  const prepare = async (params: ProviderData = {}) =>
    validatePreparedAsset(
      decodeAssetRecipeRecord(
        JSON.parse(
          canonicalAssetRecipe(
            witness(
              await link.open().prepare(
                {
                  frame,
                  token,
                  params,
                  budget,
                  reads: [],
                  seed: parseWorldSeed(37),
                  scope: { min: [-15, -15, -15], max: [15, 15, 15] },
                  feature: nabooN1Provider,
                  catalog: digest,
                  dependencyFingerprint: await canonicalHash([]),
                },
                control,
              ),
            ),
          ),
        ),
      ),
    );
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await link.open().build({ prepared, level, token, budget }, control));
  return { prepare, build, token, link, control };
}
it("keeps the original Theed port and rejects cross-edition replay before fabrication", async () => {
  expect(starWarsManifest.symbols.some((s) => s.id === n1RefitDesign)).toBe(false);
  const { prepare, build, link, control, token } = await fixture(),
    recipe = await prepare();
  expect(recipe.construction.attachments[0]).toEqual(n1Berth);
  expect(decodeN1RefitRecipe(recipe).parameters.design).toBe(n1RefitDesign);
  expect(() => decodeNabooN1Recipe(recipe)).toThrow();
  for (const patch of [
    { dome: true },
    { domeSize: 95 },
    { droidSeries: "R2" },
    { opening: NaN },
    { readout: 110 },
    { instruments: 101 },
    { rise: -1 },
    { seatColor: 1.21 },
    { interior: 1 },
  ])
    expect(() => decodeN1Refit(patch)).toThrow();
  const painted = await prepare({
    hullColor: 0x513c23,
    driveColor: 0xe4c32a,
    displayColor: 0xffffff,
    seatColor: 0x202124,
  });
  let previous = 23000;
  for (const level of [0, 1, 2]) {
    const output = await build(recipe, level),
      report = validateBuiltAsset(recipe, output);
    expect(geometryDigest(await build(painted, level))).toBe(geometryDigest(output));
    expect(triangleCount(output)).toBeLessThan(previous);
    previous = triangleCount(output);
    expect(report.bytes).toBeLessThan(1400000);
    expect(new Set(draws(recipe, output).map((d) => d.part))).toEqual(
      new Set(recipe.construction.lods[level]?.exactParts),
    );
  }
  for (const deficient of [{ work: 9 }, { bytes: 13 }, { triangles: 1 }])
    expect(
      await link
        .open()
        .build({ prepared: recipe, level: 0, token, budget: { ...budget, ...deficient } }, control),
    ).toEqual({ kind: "Unknown", reason: "BudgetExceeded" });
});
it("opens a physical boarding route, keeps the forward view transparent and exposes three separate dials", async () => {
  const { prepare, build } = await fixture();
  for (const seatSlide of [-5, 7.9])
    for (const opening of [0, 84]) {
      const inputs = {
        seatSlide,
        opening,
        canopyWidth: 79,
        canopyLength: 78,
        canopyHeight: 76,
        recline: 13,
        opacity: 27,
        bodyWidth: 83,
      };
      const recipe = await prepare(inputs),
        { seat, eye } = n1Anchors(decodeN1Refit(inputs));
      if (!seat || !eye) throw Error("Pilot not fitted");
      expect(recipe.construction.slots.find((s) => s.part === "canopy")?.optical).toEqual({
        kind: "transmissive",
        transmittance: 0.73,
      });
      const optical = draws(recipe, await build(recipe, 0));
      for (const x of [-0.139, 0, 0.139]) {
        expect(axisHit(optical, x, seat[2], 1, 1)?.part).toBe(opening ? "pilot" : "canopy");
        expect(axisHit(optical, x, seat[2], 1, 1, eye[1])?.height).toBeCloseTo(seat[1], 5);
      }
      // R2 and controls must never cover the forward line from a seated eye.
      if (!opening) expect(axisHit(optical, 0, eye[1], 2, -1, eye[2])?.part).toBe("canopy");
      for (const [tag, x, y] of [
        ["port", -0.186, 1.358],
        ["starboard", 0.186, 1.358],
        ["upper", 0, 1.5],
      ] as const) {
        expect(axisHit(optical, x + 0.014, y + 0.019, 2, -1, 0.429)?.part).toBe(
          "panel." + tag + ".glass",
        );
      }
      expect(optical.map((d) => d.part)).toEqual(
        expect.arrayContaining(["left.stick", "right.stick", "left.arm", "right.arm"]),
      );
    }
  const bare = await prepare({ interior: false, opening: 84 });
  expect(bare.construction.attachments.map((a) => a.id)).toEqual(["berth", "astromech"]);
  expect(axisHit(draws(bare, await build(bare, 0)), 0.045, -0.003, 1, 1)?.part).toBe("tub");
});
it("reaches the true service plate through the open fuselage from either shoulder at all LODs", async () => {
  const { prepare, build } = await fixture();
  for (const length of [8, 11.57, 14])
    for (const collar of [false, true]) {
      const k = length / 11,
        inputs = {
          length,
          collar,
          rise: 6,
          wingThickness: 132,
          canopyWidth: 115,
          bodyWidth: 83,
          waist: 74,
          sweep: 48,
        };
      const recipe = await prepare(inputs),
        { astromech: floor } = n1Anchors(decodeN1Refit(inputs));
      const port = recipe.construction.attachments.find((a) => a.id === "astromech");
      expect(port).toMatchObject({
        contract: "star-wars:hand.deckMount",
        version: 1,
        part: "socket",
      });
      for (const level of [0, 1, 2]) {
        const output = await build(recipe, level);
        validateBuiltAsset(recipe, output);
        const optical = draws(recipe, output);
        for (const x of collar ? [-0.22, 0, 0.22] : [-0.417, 0, 0.417]) {
          const hit = axisHit(optical, x * k, floor[2] + 0.01 * k, 1, 1);
          expect(hit?.part).toBe("socket");
          expect(hit?.height).toBeCloseTo(floor[1], 5);
        }
        expect(axisHit(optical, 0.282 * k, floor[2], 1, 1)?.part).toBe(
          collar ? "socket.collar" : "socket",
        );
      }
    }
});
it("fits eight swappable full-size residents, with no false dome on the empty Models card", async () => {
  const matches = cards.filter((c) => c.id === "naboo-n1-starfighter");
  expect(matches).toHaveLength(1);
  const card: GalleryBuilder | undefined = matches[0];
  if (!card) throw Error("N-1 card missing");
  const project = (controls: Record<string, boolean | string | number>) =>
    card.build(checkedGalleryValues(card, { ...card.presets[0]?.values, ...controls }));
  const empty = await project({ astromech: false });
  expect(empty.meshes.some((m) => m.part.startsWith("resident."))).toBe(false);
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part.startsWith("dome")))).toBe(false);
  for (const droidSeries of ["R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9"])
    for (const lod of ["near", "mid", "far"]) {
      const length = lod === "near" ? 14 : lod === "mid" ? 8 : 11,
        k = length / 11,
        rise = lod === "near" ? 6 : 18;
      const { lip, astromech: floor } = n1Anchors(decodeN1Refit({ length, rise }));
      const model = await project({
        droidSeries,
        length,
        lod,
        rise,
        opening: 83,
        domeTurn: lod === "near" ? 137 : -160,
        astromech: true,
        customEnamel: false,
      });
      expect(model.facts?.Resident).toBe(droidSeries === "R2" ? "R2-D2" : droidSeries);
      let low = Infinity,
        high = -Infinity,
        radius = 0,
        width = 0,
        depth = 0;
      for (const { positions: v, part } of model.meshes) {
        if (!part.startsWith("resident.")) continue;
        for (let i = 0; i < v.length; i += 3) {
          const x = (v[i] ?? NaN) / k,
            y = v[i + 1] ?? NaN,
            z = ((v[i + 2] ?? NaN) - floor[2]) / k;
          low = Math.min(low, y);
          high = Math.max(high, y);
          width = Math.max(width, Math.abs(x));
          depth = Math.max(depth, Math.abs(z));
          if (y > lip[1] + 0.094 * k) radius = Math.max(radius, Math.hypot(x, z));
        }
      }
      expect(low).toBeCloseTo(floor[1], 5);
      expect(high).toBeGreaterThan(lip[1] + 0.135 * k);
      expect(width).toBeLessThan(0.435);
      expect(depth).toBeLessThan(0.31);
      expect(radius).toBeGreaterThan(0.14);
      expect(radius).toBeLessThan(0.271 * Math.cos(Math.PI / 16));
    }
}, 18000);
it("keeps the reclined head restraint and pilot under the lowest narrowest closed hood", async () => {
  const { prepare, build } = await fixture();
  const params = {
    seatSlide: -5,
    canopyWidth: 79,
    canopyHeight: 76,
    canopyLength: 78,
    recline: 13,
  };
  const saved = await prepare(params);
  for (const level of [0, 1, 2]) {
    const optical = draws(saved, await build(saved, level));
    const hood = optical.filter((d) => d.part === "canopy");
    let clearance = Infinity;
    for (const { mesh, range, part } of optical) {
      if (!["pilot.head", "pilot.back"].includes(part)) continue;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
        const a = (mesh.indices[i] ?? NaN) * 3;
        const x = mesh.positions[a] ?? NaN,
          y = mesh.positions[a + 1] ?? NaN,
          z = mesh.positions[a + 2] ?? NaN;
        const roof = axisHit(hood, x, z, 1, 1);
        if (!roof) throw Error("Restraint escapes the closed hood");
        clearance = Math.min(clearance, roof.height - y);
      }
    }
    expect(clearance).toBeGreaterThan(0.005);
  }
});
it("validates irregular non-preset stations, hood angles, fins and service openings", async () => {
  const { prepare, build } = await fixture();
  for (let i = 1; i <= 21; i++) {
    const blend = (salt: number) => ((i * salt) % 23) / 23;
    const params = {
      opening: 84 * blend(5),
      bodyWidth: 83 + 34 * blend(13),
      canopyWidth: 79 + 36 * blend(11),
      canopyHeight: 76 + 46 * blend(2),
      canopyLength: 78 + 37 * blend(7),
      waist: 74 + 44 * blend(17),
      rise: 6 + 12 * blend(3),
      length: 8 + 6 * blend(19),
      seatSlide: -5 + 13 * blend(2),
      collar: i % 2 === 0,
      interior: i % 3 !== 0,
    };
    const saved = await prepare(params),
      level = i % 3;
    const output = await build(saved, level);
    validateBuiltAsset(saved, output);
    const { astromech } = n1Anchors(decodeN1Refit(params));
    const hit = axisHit(draws(saved, output), 0.018, astromech[2] + 0.023, 1, 1);
    expect(hit?.height).toBeCloseTo(astromech[1], 5);
  }
});

it("provides three distinct Royal Guard optical wells, mechanical pivots and a stock fallback", async () => {
  const { prepare, build } = await fixture();
  const base = await prepare(),
    modified = await prepare({ detailedCockpit: true }),
    stripped = await prepare({ detailedCockpit: true, interior: false });
  expect(modified.construction.attachments).toEqual(base.construction.attachments);
  expect(modified.construction.colliders).toEqual(base.construction.colliders);
  for (const level of [0, 1, 2]) {
    const pieces = draws(modified, await build(modified, level));
    for (const channel of ["radar", "systems", "energy"]) {
      expect(
        pieces
          .filter((p) => p.part === "live.screen." + channel)
          .reduce((sum, p) => sum + p.range.indexCount, 0),
      ).toEqual(level < 2 ? 6 : 0);
    }
    for (const id of [
      "live.lamp.threat",
      "live.lamp.damage",
      "live.lamp.boost",
      "live.stick",
      "live.throttle",
    ])
      expect(pieces.some((p) => p.part === id)).toBe(level < 2);
    expect(pieces.some((p) => p.part === "live.screen.target")).toBe(false);
  }
  for (const ship of [base, stripped])
    expect(draws(ship, await build(ship, 0)).some((p) => p.part.startsWith("live."))).toBe(false);
}, 30000);
