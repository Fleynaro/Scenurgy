import { createHash } from "node:crypto";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { expect, it, vi } from "vitest";
import { parseWorldSeed, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import { terrainFrame } from "@scenurgy/nature-pack/elevation/terrain-design";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { acquireBrowserCompute } from "../../../apps/client/compute/compute-browser";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import { materializeSite } from "../../../apps/client/compute/site";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { isLandscapeWork } from "../../../apps/client/terrain/generation/landscape-wire";
import { runLandscapeWork } from "../../../apps/client/terrain/generation/landscape-work";
import { isCanopyWork } from "../../../apps/client/terrain/generation/stock-wire";
import { runCanopyWork } from "../../../apps/client/terrain/generation/stock-work";
import { terrainGenesis } from "../../../apps/client/terrain/terrain-region";
import * as display from "../../../apps/client/terrain/rendering/landscape-lease";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { roadSurvey } from "../assets/site-road";
import { landscapeFixture } from "./landscape-fixture";
import { range, settle } from "./flight-fixture";

const seed = 73109;
const W = surfaceCellMetres;
// Held-out signed wet/wooded boundary, outside the protected legacy survey.
const bank = { x: -16, z: -4 },
  seam = { x: -15, z: -4 };
const a = { x: -14, z: -4 },
  b = { x: -13, z: -4 },
  c = { x: -15, z: -4 };
/** @param c - Signed focus, never a scene-local transform. */
const eye = (c: SurfaceCell) => ({
  position: [(c.x + 0.5) * W, 70, (c.z + 0.5) * W] satisfies Vec3,
  yaw: Math.PI / 2,
  pitch: -0.5,
});
type View = Awaited<ReturnType<typeof range>>;

/** @param water - Actually uploaded bank. @returns A digest of its tight rendered positions,
 * normals and owned indices; mesh names and recipe labels cannot substitute. */
function meshDigest(water: Mesh) {
  const hash = createHash("sha256");
  for (const stream of [
    water.getVerticesData("position"),
    water.getVerticesData("normal"),
    water.getIndices(),
  ]) {
    if (!stream || Array.isArray(stream)) throw Error("Missing owned uploaded water");
    hash.update(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength));
  }
  return hash.digest("hex");
}

/** @param v - Actual Babylon view. @param cell - Signed tile's public owner.
 * @returns Only an enabled, live water draw. */
function water(v: View, cell: SurfaceCell) {
  const name = ["flight", "Surface water", cell.x, cell.z].join(":");
  const mesh = v.scene.meshes.find(
    (m): m is Mesh => m instanceof Mesh && m.isEnabled() && m.name === name,
  );
  if (!mesh) throw Error("Missing rendered water");
  return mesh;
}

it("does not redeliver the same verified wet/wooded fringe during a repeated signed flight", async () => {
  const [field, survey] = await Promise.all([landscapeFixture(seed), roadSurvey(false)]);
  const log = new Telemetry("test.shared-wet-rewind", false),
    span = log.start("test.wet-window"),
    trace = log.inject(span);
  const land = new AbortController(),
    siteLife = new AbortController();
  let rooms = 0;
  let hold: { kind: "site" | "terrain"; receipt(deliver: () => void): void } | undefined;
  const packets: { cell: SurfaceCell; bytes: number }[] = [];
  const measured = new Map<string, number>();
  const upload = display.uploadLandscape;
  const charges = vi.spyOn(display, "uploadLandscape").mockImplementation(async (...args) => {
    const result = await upload(...args);
    measured.set([result.value.cell.x, result.value.cell.z].join("/"), result.bytes);
    return result;
  });
  /** Real installed kernels and detached messages. Only delivery timing is controlled. */
  class Transport extends EventTarget {
    constructor() {
      super();
      rooms++;
    }
    /** @param command - One ordinary job. @param buffers - Input ownership moves to the worker. */
    postMessage(command: ComputeCommand, buffers: ArrayBuffer[]) {
      if (command.kind !== "compute.run") return;
      const work = structuredClone(command, { transfer: buffers }).input;
      expect(buffers.every((v) => !v.byteLength)).toBe(true);
      const kind = isSiteJob(work) ? "site" : isLandscapeWork(work) ? "terrain" : undefined;
      const deferred = hold?.kind === kind ? hold : undefined;
      if (deferred) hold = undefined;
      const result = isSiteJob(work)
        ? executeSiteWork(work, log, land.signal)
        : isLandscapeWork(work)
          ? runLandscapeWork(work, log, land.signal)
          : isCanopyWork(work)
            ? runCanopyWork(work, log, land.signal)
            : Promise.reject(Error("Unexpected job"));
      void result.then(
        ({ output, transfer }) => {
          if (isLandscapeWork(work))
            packets.push({
              cell: work.cell,
              bytes: transfer.reduce((n, v) => n + v.byteLength, 0),
            });
          const value: unknown = structuredClone(output, { transfer });
          expect(transfer.every((v) => !v.byteLength)).toBe(true);
          const deliver = () => {
            this.dispatchEvent(
              new MessageEvent("message", {
                data: { kind: "compute.completed", version: 1, id: command.id, output: value },
              }),
            );
          };
          if (deferred) deferred.receipt(deliver);
          else deliver();
        },
        () => {
          this.dispatchEvent(
            new MessageEvent("message", {
              data: { kind: "compute.failed", version: 1, id: command.id },
            }),
          );
        },
      );
    }
    terminate() {}
  }
  vi.stubGlobal("Worker", Transport);
  const ground = acquireBrowserCompute(land.signal),
    site = acquireBrowserCompute(siteLife.signal);
  let view: View | undefined, cold: View | undefined;
  try {
    const pin = field.land.forest(bank)?.expected(bank);
    if (!pin) throw Error("Missing actual mixed shore");
    const root = decodeTreeTile((await field.tile(bank)).forest, pin).candidates[0];
    if (!root) throw Error("Missing real signed crown");
    const rootPoint = [root.xM, root.heightMm / 1000, root.zM] satisfies Vec3;
    const bookmark = {
      ...eye(a),
      frame: terrainFrame,
      centre: eye(a).position,
      focus: a,
      witness: field.land.canopyRecipe,
    };
    view = await range(
      "compact",
      bookmark,
      undefined,
      false,
      undefined,
      ground.port,
      field.journal,
    );
    expect(await settle(view.flight)).toBe("streaming");
    expect(view.host.visibleOrigin).toEqual(a);
    expect(packets).toHaveLength(25);
    const startDraw = water(view, bank);
    const initialHash = meshDigest(startDraw);
    const rootKey = view.hit(rootPoint, a).Feature;
    expect(rootKey).toBe(root.key);
    const mergedFringe = [...measured].filter(([key]) => key.startsWith(String(bank.x) + "/"));
    const aFringeBytes = mergedFringe.reduce((bytes, [, charge]) => bytes + charge, 0);
    const aResident = Number(view.dataset["flightBytes"]);
    const siteTerminal = new Promise<() => void>((resolve) => {
      hold = { kind: "site", receipt: resolve };
    });
    const opening = materializeSite(
      { prepareAfterAdmission: site.port },
      survey.request,
      survey.plan,
      log,
      trace,
      siteLife.signal,
      "near",
      survey.catalog,
    );
    void opening.catch(() => {});
    const deliver = await siteTerminal;
    view.flight.project(eye(a).position, [1, 0]);
    expect(view.flight.status()).toBe("loading");
    expect(water(view, bank)).toBe(startDraw);
    deliver();
    expect((await opening).batches.length).toBeGreaterThan(0);
    expect(await settle(view.flight)).toBe("streaming");
    expect(view.host.visibleOrigin).toEqual(b);
    const mid = water(view, seam);
    const middleHash = meshDigest(mid);
    const bFringeBytes = [...measured]
      .filter(([key]) => key.startsWith(String(b.x + 2) + "/"))
      .reduce((bytes, [, charge]) => bytes + charge, 0);
    const bResident = Number(view.dataset["flightBytes"]);
    expect(packets).toHaveLength(30);
    expect(startDraw.isDisposed()).toBe(false);
    expect(startDraw.isEnabled()).toBe(false);
    expect(view.host.inspection.accepts(startDraw)).toBe(false);
    expect(Number(view.dataset["flightUnits"])).toBe(30);
    expect(Number(view.dataset["flightParked"])).toBe(5);
    expect(Number(view.dataset["flightParkedBytes"])).toBe(aFringeBytes);
    expect(bResident).toBe(aResident + bFringeBytes);
    expect(bResident).toBeLessThan(3 * 1024 * 1024);
    expect(aFringeBytes).toBeLessThanOrEqual(512 * 1024);
    expect(bFringeBytes).toBeLessThanOrEqual(512 * 1024);
    for (let i = 0; i < 3; i++) {
      view.flight.project(eye(b).position, [-1, 0]);
      expect(await settle(view.flight)).toBe("streaming");
      expect(view.host.visibleOrigin).toEqual(a);
      expect(water(view, bank)).toBe(startDraw);
      expect(meshDigest(water(view, bank))).toBe(initialHash);
      expect(Number(view.dataset["flightParkedBytes"])).toBe(bFringeBytes);
      expect(Number(view.dataset["flightUnits"])).toBe(30);
      expect(view.host.inspection.accepts(startDraw)).toBe(true);
      expect(view.hit(rootPoint, a).Feature).toBe(rootKey);
      view.flight.project(eye(a).position, [1, 0]);
      expect(await settle(view.flight)).toBe("streaming");
      expect(view.host.visibleOrigin).toEqual(b);
      expect(water(view, seam)).toBe(mid);
      expect(meshDigest(water(view, seam))).toBe(middleHash);
      expect(Number(view.dataset["flightParkedBytes"])).toBe(aFringeBytes);
    }
    const repeatClose = packets.length;
    expect(repeatClose).toBe(30);
    expect(packets.slice(30, repeatClose).reduce((sum, item) => sum + item.bytes, 0)).toBe(0);

    // Keep ownership, lengths and target coordinates identical but replace one
    // actual parked water vertex. A stale certificate must not show it again.
    const altered = startDraw.getVerticesData("position");
    if (!altered) throw Error("Missing parked water data");
    altered[1] = Number(altered[1]) + 0.125;
    startDraw.setVerticesData("position", altered);
    view.flight.project(eye(b).position, [-1, 0]);
    expect(await settle(view.flight)).toBe("blocked");
    expect(view.host.visibleOrigin).toEqual(b);
    expect(view.host.inspection.accepts(startDraw)).toBe(false);
    expect(startDraw.isDisposed()).toBe(true);
    expect(Number(view.dataset["flightParkedBytes"])).toBe(0);
    expect(water(view, seam)).toBe(mid);
    expect(meshDigest(mid)).toBe(middleHash);
    expect(packets).toHaveLength(30);
    const stopped = await view.close(eye(b));
    view = undefined;
    if (!stopped) throw Error("Missing pinned camera bookmark");
    const recovered = WorldJournal.recover(
      await terrainGenesis(parseWorldSeed(seed)),
      structuredClone(field.journal.captureRootCheckpoint()),
    );
    expect(recovered.head()).toEqual(field.journal.head());
    cold = await range(
      "compact",
      structuredClone(stopped),
      undefined,
      false,
      undefined,
      ground.port,
      recovered,
    );
    expect(await settle(cold.flight)).toBe("streaming");
    expect(cold.host.visibleOrigin).toEqual(b);
    expect(meshDigest(water(cold, seam))).toBe(middleHash);
    expect(packets.length - repeatClose).toBe(25); // Cold can never borrow a warm presentation handle.
    expect(rooms).toBe(1);

    // Turn the cold B into A once. Its now-parked east fringe must release
    // before new C reserves/displays a single surface, not after pressure.
    const east = cold.scene.meshes.find(
      (m): m is Mesh =>
        m instanceof Mesh &&
        m.isEnabled() &&
        m.name === ["flight", "Terrain surface", b.x + 2, b.z].join(":"),
    );
    if (!east) throw Error("Missing cold east boundary");
    cold.flight.project(eye(b).position, [-1, 0]);
    expect(await settle(cold.flight)).toBe("streaming");
    expect(cold.host.visibleOrigin).toEqual(a);
    expect(east.isDisposed()).toBe(false);
    expect(east.isEnabled()).toBe(false);
    expect(cold.host.inspection.accepts(east)).toBe(false);
    const continuation = new Promise<() => void>((resolve) => {
      hold = { kind: "terrain", receipt: resolve };
    });
    cold.flight.project(eye(a).position, [-1, 0]);
    const complete = await continuation;
    expect(cold.flight.status()).toBe("loading");
    expect(cold.host.visibleOrigin).toEqual(a);
    expect(east.isDisposed()).toBe(true);
    complete();
    expect(await settle(cold.flight)).toBe("streaming");
    expect(cold.host.visibleOrigin).toEqual(c);
    expect(packets).toHaveLength(30 + 25 + 5 + 5);
  } finally {
    await view?.close();
    await cold?.close();
    siteLife.abort();
    land.abort();
    charges.mockRestore();
    vi.unstubAllGlobals();
    await field.close();
    log.finish(span, "ok");
    await log.shutdown();
  }
}, 22000);
