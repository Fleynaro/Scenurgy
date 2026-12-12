import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk";
import type { AssetProviderPack, GeometryBatch } from "@scenurgy/asset-sdk";
import { parseDurableId, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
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
import type { PickBinding } from "../../../apps/client/assets/preview/display-lease";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { streamDetail } from "../../../apps/client/rendering/detail-stream";
import { makePreviewFinish } from "../../../apps/client/rendering/preview-finishes";
import {
  materializeWorldAssetView,
  worldAssetDetail,
} from "../../../apps/client/world/world-asset-view";
import { floorFixture } from "./floor-fixture";

const stop = new AbortController().signal;
const type = parseSymbol("finishwork:InsertSeat", "");
const operation = parseSymbol("finishwork:insertChair", "");
const insert = parseLocalId("seat.insert", "");
const walnut = parseSymbol("interior:walnutOil", "");

/** @param mesh - Actual emitted stock piece with an indexed local top face.
 * @returns A real upward triangle range assigned to the insert without changing vertex buffers. */
function inlay(mesh: GeometryBatch): GeometryBatch {
  const [base] = mesh.surfaces;
  if (!base) throw Error("Missing prepared seat surface");
  let first = 0;
  while (first < mesh.indices.length) {
    const indices = [mesh.indices[first], mesh.indices[first + 1], mesh.indices[first + 2]];
    if (
      indices.every((vertex) => vertex !== undefined && (mesh.normals[3 * vertex + 1] ?? 0) > 0.99)
    )
      break;
    first += 3;
  }
  if (first === mesh.indices.length) throw Error("Missing upward seat triangle");
  const end = first + 3;
  return {
    ...mesh,
    surfaces: [
      ...(first ? [{ ...base, indexCount: first }] : []),
      { firstIndex: first, indexCount: 3, slot: insert },
      ...(end < mesh.indices.length
        ? [{ ...base, firstIndex: end, indexCount: mesh.indices.length - end }]
        : []),
    ],
  };
}

/** @param base - Exact ordinary joinery implementation pinned by the extension.
 * @param dropsInsert - Whether the independent coarse design keeps the part but loses the insert.
 * @returns One separately installed provider and two fully rebuilt visual levels. */
function makePack(base: PackPin, dropsInsert: boolean): AssetProviderPack {
  return {
    current: {
      manifest: {
        schemaVersion: 1,
        namespace: "finishwork",
        version: dropsInsert ? "1.0.0" : "1.1.0",
        dependencies: [base],
        symbols: [
          { id: type, kind: "type", label: "Seat with an insert", parents: [p.seating] },
          { id: operation, kind: "provider", label: "Independent insert work", outputs: [type] },
        ],
      },
      link: (pin) => [
        linkAssetProvider({
          pin,
          id: operation,
          params: decodeChairParameters,
          prepared: (recipe) => recipe,
          create: () => {
            const stock = new JoineryChairProvider(pin.digest);
            const builder = linkInteriorChair(base).open();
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
                const original = construction.slots.find(
                  (slot) => slot.part === "seat" && slot.appearance === "interior:oakOil",
                );
                if (!original) throw Error("Missing reference seat slot");
                return {
                  kind: "Witness",
                  value: await sealAssetRecipe({
                    provider: operation,
                    catalog,
                    packageDigest: pin.digest,
                    dependencyFingerprint,
                    recipeVersion,
                    parameters,
                    trim,
                    construction: {
                      ...construction,
                      slots: [
                        ...construction.slots,
                        { ...original, id: insert, appearance: walnut },
                      ],
                    },
                  }),
                };
              },
              async build(job, control) {
                const output = await builder.build(job, control);
                if (output.kind !== "Witness" || (job.level > 0 && dropsInsert)) return output;
                const slots = job.prepared.construction.slots;
                return {
                  kind: "Witness",
                  value: {
                    ...output.value,
                    geometry: output.value.geometry.map((mesh) =>
                      mesh.surfaces.some((surface) =>
                        slots.some((slot) => slot.id === surface.slot && slot.part === "seat"),
                      )
                        ? inlay(mesh)
                        : mesh,
                    ),
                  },
                };
              },
            };
          },
        }),
      ],
    },
  };
}

it.each([true, false])(
  "streams a genuine cold native lease without losing a finer semantic slot (provider omits slot: %s)",
  async (dropsInsert) => {
    const stock = await installedFurnishing(),
      pack = makePack(stock.pin, dropsInsert);
    const packs = [await interior.assets(), pack];
    const edition = await installPlayerFloor(packs);
    const pinned = edition.metadata.packPin("finishwork");
    if (!pinned) throw Error("Missing independently installed edition");
    const { operations, genesis, base, journal } = await floorFixture(
      edition,
      await pack.current.link(pinned),
    );
    const host = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
    const owner = parseDurableId("layout:furniture", "");
    expect(
      await host.handle(
        journal,
        {
          ...base,
          entities: [{ id: "furniture", type, reuse: "new" }],
        },
        stop,
      ),
    ).toMatchObject({ kind: "Committed" });
    const archive = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(archive));
    expect(await restoreFurnishing(cold, operations, stop, edition)).toMatchObject([
      {
        owner,
        type,
        provider: operation,
      },
    ]);

    const telemetry = new Telemetry("test.floor-lod-slots", false);
    const span = telemetry.start("test.orbit-to-flight");
    const trace = telemetry.inject(span);
    let receive: ((reply: unknown) => void) | undefined;
    let dispatches = 0;
    const pool = new ComputePool(() => ({
      listen(onReply) {
        receive = onReply;
      },
      send(command, transfer) {
        const job = structuredClone(command, { transfer: [...transfer] });
        if (job.kind !== "compute.run" || !isAssetViewWork(job.input)) return;
        dispatches++;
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
    const picks = new Map<AbstractMesh, PickBinding>();
    const install = displayInstaller(scene, shadows, picks, (appearance) =>
      makePreviewFinish(appearance, scene),
    );
    try {
      const demand = { owner, type, setting: p.setting, manifests: edition.manifests, level: 0 };
      const near = await materializeWorldAssetView(cold, demand, pool, telemetry, stop);
      const far = await materializeWorldAssetView(
        cold,
        { ...demand, level: 1 },
        pool,
        telemetry,
        stop,
      );
      expect(near.binding).toBe(far.binding);
      expect(near.geometry.triangles).toBeGreaterThan(far.geometry.triangles);
      expect(near.geometry.parts).toEqual(far.geometry.parts);
      expect(
        far.geometry.meshes.some((mesh) =>
          mesh.surfaces.some((surface) => surface.part === "seat"),
        ),
      ).toBe(true);
      expect(
        far.geometry.meshes.some((mesh) =>
          mesh.surfaces.some((surface) => surface.slot === insert),
        ),
      ).toBe(!dropsInsert);

      expect(() => worldAssetDetail(cold, demand, far, pool, telemetry, trace)).toThrow(
        "Missing initial reference level",
      );
      const source = worldAssetDetail(cold, demand, near, pool, telemetry, trace);
      if (dropsInsert)
        await expect(source.load(1, stop)).rejects.toThrow(
          "Visual detail omitted a reference surface slot",
        );
      const slot = {
        source,
        densities: () => [0], // Far camera demand after opening the verified reference lease.
        upload: (geometry: typeof near.geometry) => install(geometry, near.binding.pose, owner),
        level: 0,
        release: install(near.geometry, near.binding.pose, owner),
      };
      const firstMeshes = [...picks.keys()];
      const retainedInsertion = () =>
        [...picks].some(
          ([mesh, pick]) =>
            pick.owner === owner &&
            pick.surfaces.some(
              (surface) =>
                surface.slot === insert &&
                surface.part === "seat" &&
                surface.appearance === walnut &&
                mesh.subMeshes.some(
                  (draw) =>
                    draw.indexStart === surface.firstIndex &&
                    draw.indexCount === surface.indexCount &&
                    draw.getMaterial(false)?.name === walnut,
                ),
            ),
        );
      expect(retainedInsertion()).toBe(true);
      let wake: (() => void) | undefined;
      const queue = streamDetail([slot], () => wake?.(), telemetry, trace);
      try {
        const earlier = dispatches;
        const delivered = new Promise<void>((complete) => {
          wake = complete;
        });
        expect(queue.painted()).toBe(false);
        await delivered;
        queue.painted();
        expect(retainedInsertion()).toBe(true);
        expect(slot.level).toBe(dropsInsert ? 0 : 1);
        expect(firstMeshes.every((mesh) => picks.has(mesh))).toBe(dropsInsert);
        // An unavailable inspection level must not enter an idle retry loop.
        queue.painted();
        expect(dispatches).toBe(earlier + 1);
        expect(cold.captureRootCheckpoint()).toEqual(archive);
      } finally {
        queue.dispose();
      }
    } finally {
      shadows.dispose();
      scene.dispose();
      engine.dispose();
      pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  },
);
