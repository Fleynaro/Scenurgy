import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Scene } from "@babylonjs/core/scene";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type { SiteBatch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import type { Telemetry } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import { expect, vi } from "vitest";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite, siteOutputBytes } from "../../../apps/client/compute/site";
import type { ComputePool } from "../../../apps/client/compute/compute-pool";
import type { FlightRange } from "../../../apps/client/rendering/flight";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import { upload } from "../../../apps/client/rendering/site/batch-upload";

/** Replace only the WASM asset transport, local window and frame clock.
 * The caller must always release the globals in its finally block. */
export async function flightEnvironment() {
  const wasm = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  vi.stubGlobal("fetch", (url: unknown) => {
    if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
    return Promise.resolve(
      new Response(new Uint8Array(wasm), { headers: { "Content-Type": "application/wasm" } }),
    );
  });
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    queueMicrotask(() => {
      cb(performance.now());
    });
  });
}

/** The real renderer's signed demand, page uploader and native switches.
 * NullEngine replaces WebGL only; real Worker receipts and Havok shapes
 * determine admission. No fake camera UI or authored support geometry. */
export async function projection(
  journal: WorldJournal,
  telemetry: Telemetry,
  stream: { readonly pool: ComputePool },
  saved?: GroundViewpoint,
) {
  const signal = new AbortController().signal,
    root = journal.head(),
    kit = await siteForLock(root.catalog),
    { request, plan, readback } = await restoreSite(journal, undefined, kit, undefined, {
      signal,
      detail: "near",
      maxBytes: siteOutputBytes,
    }),
    span = telemetry.start("test.flight.projection"),
    trace = telemetry.inject(span);
  const original = await materializeSite(
    { prepareAfterAdmission: stream.pool },
    request,
    plan,
    telemetry,
    trace,
    signal,
    "near",
    root.catalog,
    undefined,
    readback,
  );
  const engine = new NullEngine(),
    scene = new Scene(engine),
    material = new PBRMaterial("flight", scene),
    batches = new Map<AbstractMesh, SiteBatch>(),
    status = { dataset: {} } as HTMLElement;
  const extension = await openFrontier({
    kit,
    catalog: root.catalog,
    seed: root.seed,
    request,
    plan,
    stock: kit.stock,
    pool: stream.pool,
    borrowFrontier: () => ({ port: stream.pool, release() {} }),
    telemetry,
    trace,
    status,
    scene,
    batches,
    original,
    ...(saved && { saved }),
    current: () => journal.head() === root,
    material: () => material,
    upload,
    present() {},
  });
  return {
    scene,
    kit,
    request,
    plan,
    original,
    extension,
    batches,
    status,
    trace,
    dispose() {
      scene.dispose();
      engine.dispose();
      telemetry.finish(span, "ok");
    },
  };
}

/** @param range - The live renderer lease. @param status - Its exact status sink.
 * Do not treat a retained digest as activation of a pending replacement. */
export async function waitForFlight(range: FlightRange, status: HTMLElement) {
  await expect
    .poll(
      () => {
        const value = range.status();
        if (value === "streaming") return status.dataset.frontierSignature;
        // The old signature is purposely still present during a valid handoff.
        return value === "blocked" ? range.reason?.() : undefined;
      },
      { timeout: 16_000 },
    )
    .toMatch(/^[a-f0-9]{64}$/u);
  expect(range.status()).toBe("streaming");
  expect(status.dataset.collisionReady).toBe("true");
}
/** @param status - Signed activation. @returns Identity, physical census and focus. */
export const windowState = (status: HTMLElement) => {
  const d = status.dataset;
  return [
    d.frontierSignature,
    d.frontierSource,
    d.frontierRecipe,
    d.frontierDistricts,
    d.frontierBodies,
    d.frontierX,
    d.frontierZ,
  ];
};
