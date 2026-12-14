import { expect, it } from "vitest";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import type { MutationGrant } from "@scenurgy/world";
import { executeAssetView } from "../../../apps/client/assets/committed/asset-view-worker";
import { isAssetViewWork } from "../../../apps/client/assets/committed/asset-view-protocol";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import type { ComputeReply } from "../../../apps/client/compute/compute-protocol";
import { materializeWorldAssetView } from "../../../apps/client/world/world-asset-view";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import { loadWorkerCatalog } from "../../../apps/client/assets/committed/worker-catalog";
import { loadWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { previewByteLimit } from "../../../apps/client/assets/preview/asset-preview-protocol";

/** @param value - Local test identity. @returns Canonical durable key. */
const id = (value: string) => parseDurableId(value, "");

it.each(["entity", "writer", "receipt"] as const)(
  "fences returned view geometry after a change to the %s",
  async (change) => {
    const manifest = starWarsManifest;
    const pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
    const manifests = [{ pin, text: canonicalJson(manifest) }];
    // Cold link a real compact prop that fits the committed reader's original
    // budget. A 20 m apartment requires a different representation envelope.
    const frame = id("fixture:frame");
    const world = id("fixture:world");
    const timeline = id("fixture:timeline");
    const writerEpoch = 1;
    const control = { signal: new AbortController().signal };
    const catalog = (await loadWorkerCatalog(manifests, control.signal)).lock;
    const input = {
      frame,
      seed: parseWorldSeed(1729),
      catalog,
      feature: "fixture/walkway",
      reads: [],
      scope: { min: [-8, -2, -8], max: [8, 5, 8] } as const,
      budget: { bytes: previewByteLimit, triangles: 12000, work: 128 },
      token: {
        world,
        timeline,
        writerEpoch,
        revision: 0,
        session: id("fixture:stock"),
        branch: parseLocalId("base", ""),
        job: parseLocalId("plan", ""),
      },
      dependencyFingerprint: await canonicalHash([]),
      params: { shape: "span", length: 4, width: 1.6, stripePattern: "none" },
    };
    const type = parseSymbol("star-wars:walkway.Deck", "");
    const setting = starWarsSetting;
    const operation = (await loadWorkerAssetRegistry(manifests, catalog, control.signal)).open(
      type,
      "star-wars:walkway.make",
      { setting },
    );
    const prepared = await operation.prepare(input, control);
    if (prepared.kind !== "Witness")
      throw Error("Cannot prepare view fixture: " + JSON.stringify(prepared));
    const recipe = prepared.value;
    const built = await operation.build({ ...input, prepared: recipe, level: 2 }, control);
    if (built.kind !== "Witness") throw Error("Cannot materialize view fixture");
    const triangles = built.value.geometry.reduce((n, mesh) => n + mesh.indices.length / 3, 0);
    expect(triangles).toBeGreaterThan(0);
    const owner = id("fixture:owner");
    const journal = new WorldJournal({
      world,
      timeline,
      writerEpoch,
      catalog: input.catalog,
      seed: input.seed,
      revision: 0,
      nextSequence: 1,
    });
    const grant: MutationGrant = {
      world,
      timeline,
      continuity: id("fixture:story"),
      roles: [],
      genesisTypes: [type],
      destroyIds: [owner],
      subjectGenesis: [],
      assetBindings: [
        {
          owner,
          frame: input.frame,
          provider: recipe.provider,
          packageDigest: recipe.packageDigest,
        },
      ],
    };
    const first = journal.begin(
      {
        world,
        timeline,
        catalog: input.catalog,
        commandId: id("fixture:first"),
        hash: await canonicalHash("place"),
      },
      grant,
    );
    if (first.kind !== "Attempt") throw new Error("Expected fresh publication");
    const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
    journal.commit(
      await journal.prepare(
        first.attempt,
        {
          bindings: {},
          events: [
            { kind: "Entity.Genesis", entity: { id: owner, types: [type] } },
            {
              kind: "Asset.Bind",
              binding: { schemaVersion: 1, owner, frame: input.frame, pose, recipe },
            },
          ],
        },
        ({ after }) => after.asset(owner)?.recipe.digest === recipe.digest,
      ),
    );

    let releaseReply: ((send: () => void) => void) | undefined;
    let failReply: ((why: unknown) => void) | undefined;
    const materialized = new Promise<() => void>((resolve, reject) => {
      releaseReply = resolve;
      failReply = reject;
    });
    const telemetry = new Telemetry("asset.view.fixture", false);
    const controller = new AbortController();
    let receive: ((response: unknown) => void) | undefined;
    const pool = new ComputePool(() => ({
      listen: (next) => {
        receive = next;
      },
      send: (command, transfer) => {
        const wire = structuredClone(command, { transfer: [...transfer] });
        if (wire.kind !== "compute.run" || !isAssetViewWork(wire.input)) return;
        // Run the production decoder, provider rebuild, projection and
        // buffer transfer. The fixture holds only delivery timing so the
        // World mutation occurs after actual geometry has been emitted.
        void executeAssetView(wire.input, telemetry, controller.signal)
          .then(({ output, transfer: buffers }) => {
            releaseReply?.(() =>
              receive?.(
                structuredClone(
                  {
                    kind: "compute.completed",
                    version: 1,
                    id: wire.id,
                    output,
                  } satisfies ComputeReply,
                  { transfer: buffers },
                ),
              ),
            );
          })
          .catch((error: unknown) => failReply?.(error));
      },
      dispose: () => {
        receive = undefined;
      },
    }));
    try {
      const pending = materializeWorldAssetView(
        journal,
        { setting, owner, manifests, type, level: 2 },
        pool,
        telemetry,
        controller.signal,
      ).then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );
      const deliver = await materialized;
      if (change === "writer") {
        journal.acquireWriter();
      } else {
        const competing = journal.begin(
          {
            world,
            timeline,
            catalog: input.catalog,
            commandId: id("fixture:competing"),
            hash: await canonicalHash(change),
          },
          grant,
        );
        if (competing.kind !== "Attempt") throw new Error("Expected competing command ownership");
        journal.commit(
          await journal.prepare(
            competing.attempt,
            {
              bindings: {},
              events: change === "entity" ? [{ kind: "Entity.Destroy", entity: owner }] : [],
            },
            () => true,
          ),
        );
      }
      deliver();
      const result = await pending;
      if (change === "receipt") {
        // Pure receipt order is independent of the binding. The exact
        // accepted far representation is still usable at the same revision.
        expect(result).toMatchObject({
          value: { geometry: { digest: recipe.digest, triangles } },
        });
        expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 2 });
      } else {
        expect(result).toMatchObject({
          error: { code: change === "entity" ? "StaleRevision" : "StaleWriter" },
        });
      }
    } finally {
      controller.abort();
      pool.dispose();
      await telemetry.shutdown();
    }
  },
);
