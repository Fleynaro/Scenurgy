import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { vi } from "vitest";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { SiteBatch } from "@scenurgy/settlement-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { materializeSite } from "../../../apps/client/compute/site";
import { openSpringSource } from "../../../apps/client/compute/site/spring-source";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import type { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";
import { tradeKit, springGrant } from "./spring-trade";
import { openTrade, type TradeSurvey } from "./spring-trade-world";

/** @param trade - Unchanged signed transaction and recovered journal.
 * @param scene - The real local Havok owner; the extension opens its own.
 * @returns An exact native display host. No registry lookup is replaced:
 * these independent installations are supplied only to the scoped APIs. */
async function display(trade: TradeSurvey, scene: Scene) {
  const { receiver: kit, cold, root } = trade;
  const head = cold.read();
  const life = new AbortController();
  const source = openSpringSource(kit, root.catalog, life.signal);
  if (!source) throw Error("Missing spring installation");
  const receiver = await tradeKit(springGrant(true), true);
  const telemetry = new Telemetry("test.spring.prepare", false);
  const span = telemetry.start("spring.window");
  const trace = telemetry.inject(span);
  const stream = transport(telemetry, receiver);
  const material = new PBRMaterial("review", scene);
  let shown = 0,
    uploads = 0;
  const dispose = (ok: boolean) => {
    life.abort();
    stream.pool.dispose();
    material.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  };
  try {
    const { request, plan } = source.project(trade.request, trade.plan);
    const original = await materializeSite(
      stream.pool,
      request,
      plan,
      telemetry,
      trace,
      life.signal,
      "near",
      root.catalog,
      source.receiver,
    );
    const host: Parameters<typeof openFrontier>[0] = {
      kit,
      request,
      plan,
      stock: kit.stock,
      original,
      seed: String(root.seed),
      catalog: root.catalog,
      telemetry,
      trace,
      scene,
      batches: new Map<AbstractMesh, SiteBatch>(),
      pool: stream.pool,
      status: { dataset: {} } as HTMLElement,
      // Leave this World current even while a single issued display
      // retires. A retained journal head alone cannot release a page.
      current: () => !life.signal.aborted && cold.read() === head,
      present(origin) {
        if (origin) shown++;
      },
      material: () => material,
      upload(mesh, batch, mat) {
        upload(mesh, batch, mat);
        uploads++;
      },
    };
    const tip = trade.run.cells.at(-1);
    if (!tip) throw Error("No signed spring tip");
    const metre = (i: number) => (i + 0.5 - plan.size / 2) * plan.cellSize;
    const eye = { position: [metre(tip[0]), 12, metre(tip[1])] as const, yaw: 0, pitch: 0 };
    return {
      trade,
      host,
      stream,
      source,
      receiver,
      eye,
      metre,
      dispose,
      signal: life.signal,
      get shown() {
        return shown;
      },
      get uploads() {
        return uploads;
      },
    };
  } catch (error) {
    dispose(false);
    throw error;
  }
}

type Review = Awaited<ReturnType<typeof display>>;

/** @param check - Use one complete display lifetime. Only the browser
 * clock, WASM asset transport and GPU device are replaced; the survey,
 * transferred buffers, materialized meshes and native V2 scenes are real. */
export async function springWindow(check: (review: Review) => Promise<void>) {
  const trade = await openTrade(true, new AbortController().signal);
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  await native(async (scene) => {
    vi.stubGlobal("window", { setTimeout });
    vi.stubGlobal("fetch", (url: unknown) => {
      if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
      return Promise.resolve(
        new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/wasm" } }),
      );
    });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      queueMicrotask(() => {
        cb(performance.now());
      });
    });
    try {
      const review = await display(trade, scene);
      let ok = false;
      try {
        await check(review);
        ok = true;
      } finally {
        review.dispose(ok);
        // The viewport retains ownership until pending transfers settle.
        await new Promise((r) => setTimeout(r, 1));
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
}
