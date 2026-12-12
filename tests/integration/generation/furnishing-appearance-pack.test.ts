import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { installGenerationPacks } from "@scenurgy/generation/planning";
import { linkSurfaceProfiles } from "@scenurgy/asset-runtime";
import type { SurfaceProfile } from "@scenurgy/asset-runtime";
import {
  decodeChairParameters,
  floorPolicy as p,
  JoineryChairProvider,
  linkInteriorChair,
} from "@scenurgy/interior-pack";
import interior from "@scenurgy/interior-pack/manifest";
import {
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { isAssetViewWork } from "../../../apps/client/assets/committed/asset-view-protocol";
import { executeAssetView } from "../../../apps/client/assets/committed/asset-view-worker";
import { displayInstaller } from "../../../apps/client/assets/preview/display-lease";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { makePreviewFinish } from "../../../apps/client/rendering/preview-finishes";
import { materializeWorldAssetView } from "../../../apps/client/world/world-asset-view";
import { floorFixture } from "./floor-fixture";

const stop = new AbortController().signal;
const coral = parseSymbol("pigment:coral", ""),
  blue = parseSymbol("pigment:blue", ""),
  type = parseSymbol("artisan:InlaidSeat", ""),
  id = parseSymbol("artisan:seat", "");
const profiles: readonly SurfaceProfile[] = [
  {
    appearance: coral,
    version: 1,
    albedo: { space: "linear", rgb: [0.8, 0.1, 0.06] },
    roughness: 0.52,
    metallic: 0.3,
  },
  {
    appearance: blue,
    version: 1,
    albedo: { space: "linear", rgb: [0.03, 0.09, 0.65] },
    roughness: 0.31,
    metallic: 0,
  },
];

/** @param base - Exact ordinary chair constructor.
 * @param finishes - The independently versioned pigment data, including negative test editions.
 * @returns A distinct geometry provider treated with an independent pigment package. */
async function installation(base: PackPin, finishes = profiles) {
  const pigment: AssetProviderPack = {
    current: {
      manifest: {
        schemaVersion: 1,
        namespace: "pigment",
        version: "1.0.0",
        dependencies: [],
        surfaceProfiles: finishes,
        symbols: [...new Set(finishes.map((row) => row.appearance))].map((appearance) => ({
          id: appearance,
          kind: "profile",
          label: appearance,
        })),
      },
      link: () => [],
    },
  };
  const manifest = pigment.current.manifest;
  const pigmentPin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const maker: AssetProviderPack = {
    current: {
      manifest: {
        schemaVersion: 1,
        namespace: "artisan",
        version: "1.0.0",
        dependencies: [base, pigmentPin],
        symbols: [
          { id: type, kind: "type", label: "Inlaid seat", parents: [p.seating] },
          { id, kind: "provider", label: "Inlaid furniture", outputs: [type] },
        ],
      },
      link: (pin) => [
        linkAssetProvider({
          pin,
          id,
          params: decodeChairParameters,
          prepared: (recipe) => recipe,
          create: () => {
            const stock = new JoineryChairProvider(pin.digest);
            const geometry = linkInteriorChair(base).open();
            return {
              async prepare(input, control) {
                const result = await stock.prepare(input, control);
                if (result.kind !== "Witness") return result;
                const {
                  catalog,
                  dependencyFingerprint,
                  recipeVersion,
                  construction,
                  parameters,
                  trim,
                } = result.value;
                return {
                  kind: "Witness",
                  value: await sealAssetRecipe({
                    provider: id,
                    catalog,
                    packageDigest: pin.digest,
                    dependencyFingerprint,
                    recipeVersion,
                    construction: {
                      ...construction,
                      slots: construction.slots.map((slot) =>
                        slot.appearance !== "interior:oakOil"
                          ? slot
                          : { ...slot, appearance: slot.part === "seat" ? coral : blue },
                      ),
                    },
                    parameters,
                    trim,
                  }),
                };
              },
              build(job, control) {
                return geometry.build(job, control);
              },
            };
          },
        }),
      ],
    },
  };
  const registry = installGenerationPacks([
    interior,
    { id: "artisan", requires: ["interior", "pigment"], assets: () => Promise.resolve(maker) },
    { id: "pigment", assets: () => Promise.resolve(pigment) },
  ]);
  return { packs: await registry.assets(), maker, pigment };
}

it("binds two independently registered material factors on real committed geometry after cold restore", async () => {
  const { pin } = await installedFurnishing();
  const { packs, maker, pigment } = await installation(pin);
  const edition = await installPlayerFloor(packs);
  const exact = edition.metadata.packPin("artisan");
  if (!exact) throw Error("No measured maker installation");
  const { base, journal, genesis, operations } = await floorFixture(
    edition,
    await maker.current.link(exact),
  );
  const owner = parseDurableId("layout:gallery", "");
  const host = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
  expect(
    await host.handle(
      journal,
      {
        ...base,
        entities: [{ id: "gallery", type, reuse: "new" }],
      },
      stop,
    ),
  ).toMatchObject({ kind: "Committed" });
  const retained = journal.read().asset(owner);
  expect(retained?.recipe.provider).toBe(id);
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  expect(await restoreFurnishing(cold, operations, stop, edition)).toMatchObject([
    { owner, type, provider: id },
  ]);

  const telemetry = new Telemetry("test.floor-surface", false);
  let receive: ((reply: unknown) => void) | undefined;
  const pool = new ComputePool(() => ({
    listen(onReply) {
      receive = onReply;
    },
    send(command, transfer) {
      const job = structuredClone(command, { transfer: [...transfer] });
      if (job.kind !== "compute.run" || !isAssetViewWork(job.input)) return;
      void executeAssetView(job.input, telemetry, stop, packs)
        .then(({ output, transfer: buffers }) =>
          receive?.(
            structuredClone(
              {
                kind: "compute.completed",
                version: 1,
                id: job.id,
                output,
              },
              { transfer: buffers },
            ),
          ),
        )
        .catch(() => receive?.({ kind: "compute.failed", version: 1, id: job.id }));
    },
    dispose() {
      receive = undefined;
    },
  }));
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const shadows = new ShadowGenerator(
    64,
    new DirectionalLight("test-sun", new Vector3(1, -1, 0), scene),
  );
  const scope = { setting: p.setting };
  const supported = await linkSurfaceProfiles(edition.metadata, scope, packs);
  const changed: AssetProviderPack = {
    current: {
      ...pigment.current,
      manifest: {
        ...pigment.current.manifest,
        surfaceProfiles: profiles.map((profile) => ({ ...profile, roughness: 0.83 })),
      },
    },
  };
  const without = packs.filter((pack) => pack !== pigment);
  const coldFactors = await linkSurfaceProfiles(edition.metadata, scope, [
    ...without,
    { ...changed, retained: [pigment.current] },
  ]);
  const scenes = new Map([
    [
      0,
      displayInstaller(scene, shadows, new Map(), (appearance) =>
        makePreviewFinish(appearance, scene, supported),
      ),
    ],
    [
      1,
      displayInstaller(scene, shadows, new Map(), (appearance) =>
        makePreviewFinish(appearance, scene, coldFactors),
      ),
    ],
  ]);
  try {
    const demand = { owner, type, setting: p.setting, manifests: edition.manifests };
    const near = await materializeWorldAssetView(
      journal,
      { ...demand, level: 0 },
      pool,
      telemetry,
      stop,
    );
    const far = await materializeWorldAssetView(
      cold,
      { ...demand, level: 1 },
      pool,
      telemetry,
      stop,
    );
    expect(near.geometry.triangles).toBeGreaterThan(far.geometry.triangles);
    for (const [level, view] of [near, far].entries()) {
      expect(view.binding).toEqual(retained);
      expect(
        new Set(
          view.geometry.meshes.flatMap((mesh) =>
            mesh.surfaces.map((surface) => surface.appearance),
          ),
        ),
      ).toEqual(new Set([coral, blue]));
      const install = scenes.get(level);
      if (!install) throw Error("Missing level installation");
      const release = install(view.geometry, view.binding.pose, owner);
      try {
        expect(scene.meshes.length).toBeGreaterThan(0);
        const get = (appearance: string) =>
          scene.meshes
            .map((mesh) => mesh.material)
            .find(
              (item): item is PBRMaterial =>
                item instanceof PBRMaterial && item.name === appearance,
            );
        expect(get(coral)?.albedoColor.asArray()).toEqual([0.8, 0.1, 0.06]);
        expect(get(coral)?.metallic).toBe(0.3);
        expect(get(blue)?.albedoColor.asArray()).toEqual([0.03, 0.09, 0.65]);
        expect(get(blue)?.roughness).toBe(0.31);
      } finally {
        release();
      }
    }
    const before = cold.snapshot();
    for (const installed of [without, [...without, changed]]) {
      const unavailable = await linkSurfaceProfiles(edition.metadata, scope, installed);
      expect(unavailable(coral)).toBeUndefined();
      expect(() => makePreviewFinish(coral, scene, unavailable)).toThrow(
        "No linked surface profile",
      );
      // Built-in, archived appearances are rendered by the unchanged original palette.
      expect(makePreviewFinish("interior:oakOil", scene, unavailable).roughness).toBe(0.44);
    }
    await expect(linkSurfaceProfiles(edition.metadata, scope, [...packs, pigment])).rejects.toThrow(
      "Duplicate surface edition",
    );
    expect(cold.snapshot()).toEqual(before);
  } finally {
    shadows.dispose();
    scene.dispose();
    engine.dispose();
    pool.dispose();
    await telemetry.shutdown();
  }
});

it("refuses duplicate profiles and out-of-range factor declarations from matched manifests", async () => {
  const { pin } = await installedFurnishing();
  const first = profiles[0];
  if (!first) throw Error("Missing independent test profile");
  for (const [data, reason] of [
    [[first, first], "Duplicate or invalid versioned surface profile"],
    [[{ ...first, roughness: 1.01 }], "Expected a finite linear factor"],
  ] as const) {
    const { packs } = await installation(pin, data);
    const edition = await installPlayerFloor(packs);
    await expect(
      linkSurfaceProfiles(edition.metadata, { setting: p.setting }, packs),
    ).rejects.toThrow(reason);
  }
});
