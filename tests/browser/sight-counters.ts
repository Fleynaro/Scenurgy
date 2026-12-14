import { expect, type Page } from "@playwright/test";
import type { ComputeCommand, ComputeReply } from "../../apps/client/compute/compute-protocol";
import type { OpticalRayResult, OpticalStamp } from "../../apps/client/perception/static-rays";
import type { OpticalWork } from "../../apps/client/perception/worker/wire";

type Meter = Record<
  "snapshot" | "pack" | "install" | "batch" | "release" | "capture" | "ray",
  number
>;

/** Same reader for both realms. A quiet unrelated worker is not an optical job. */
function readMeter(): Meter | null {
  const list = performance.getEntriesByName("scenurgy.optics.work", "mark");
  if (!list.length) return null;
  if (list.length !== 1 || !(list[0] instanceof PerformanceMark))
    throw Error("Unbounded work marks");
  return list[0].detail as Meter;
}

/** @param page - Real player, not an optical worker fixture.
 * @param observations - Number of complete nine-ray glances so far.
 * @returns Independent host and worker counters. A synchronous main-thread ray
 * or a discarded second capture must fail, even with the correct public cue. */
export async function checkSightWork(page: Page, observations: number) {
  const main = await page.evaluate(readMeter),
    workers = (
      await Promise.all(page.workers().map((worker) => worker.evaluate(readMeter)))
    ).filter((x) => x !== null);
  expect(main).toEqual(
    observations
      ? {
          snapshot: 1,
          pack: 1,
          install: 1,
          batch: observations,
          release: 0,
          capture: 0,
          ray: 0,
        }
      : null,
  );
  expect(workers).toEqual(
    observations
      ? [
          {
            snapshot: 0,
            pack: 0,
            install: 0,
            batch: 0,
            release: 0,
            capture: 1,
            ray: 9 * observations,
          },
        ]
      : [],
  );
  return { main, workers };
}

type Terminal =
  | { kind: "Installed"; stamp: OpticalStamp }
  | { kind: "Observed"; stamp: OpticalStamp; results: OpticalRayResult[] };
interface Job {
  readonly action: OpticalWork["action"];
  readonly lease: string;
  readonly metadata: unknown;
  readonly bytes: number;
  readonly buffers: number;
  data?: Terminal;
}

/** @param page - Setup page before Generate.
 * @returns Test-only passive observers. No application state is written,
 * no reply synthesized and no geometry buffer copied or replaced. */
export async function watchSight(page: Page) {
  const meter = await page.evaluateHandle(() => {
    const canvas = document.querySelector("#viewport"),
      status = document.querySelector("#status");
    if (!(canvas instanceof HTMLCanvasElement) || !(status instanceof HTMLElement))
      throw Error("No ordinary terrain player");
    let frames = 0,
      last = -1;
    // Count a frame only with the full indexed terrain submission. Repeated
    // passes, a blank canvas and a stalled rAF loop cannot advance this alone.
    const gl = WebGL2RenderingContext.prototype;
    gl.drawElements = new Proxy(Reflect.get(gl, "drawElements"), {
      apply(draw, ctx: WebGL2RenderingContext, args: unknown[]) {
        Reflect.apply(draw, ctx, args);
        const t = document.timeline.currentTime;
        if (
          ctx.canvas === canvas &&
          args[0] === ctx.TRIANGLES &&
          args[1] === 3 * Number(status.dataset.triangles) &&
          typeof t === "number" &&
          t !== last
        ) {
          frames++;
          last = t;
        }
      },
    });

    // The normal worker adapter separately checks the lease, stamp, trace,
    // geometry and allowed face. Observe actual terminal identities only here,
    // in a private test handle, never through the actor's DOM or diagnostics.
    const jobs: Job[] = [];
    let sent = 0;
    Worker.prototype.postMessage = new Proxy(Reflect.get(Worker.prototype, "postMessage"), {
      apply(send, worker: Worker, args: unknown[]) {
        const cmd = args[0] as ComputeCommand | undefined;
        if (cmd?.kind === "compute.run") {
          const work = cmd.input as OpticalWork | undefined;
          if (work?.kind === "optics.static" && ++sent <= 4) {
            const job: Job = {
              action: work.action,
              lease: work.lease,
              metadata: JSON.parse(work.metadata) as unknown,
              buffers: work.buffers.length,
              bytes: work.buffers.reduce((n, b) => n + b.byteLength, 0),
            };
            jobs.push(job);
            const terminal = (event: MessageEvent<ComputeReply>) => {
              if (event.data.id !== cmd.id) return;
              worker.removeEventListener("message", terminal);
              if (event.data.kind !== "compute.completed") return;
              const reply = event.data.output as { lease: string; action: string; data: Terminal };
              if (reply.lease === job.lease && reply.action === job.action) job.data = reply.data;
            };
            worker.addEventListener("message", terminal);
          }
        }
        Reflect.apply(send, worker, args);
      },
    });
    return { frames: () => frames, read: () => ({ sent, jobs }) };
  });
  return {
    /** @returns A barrier of real draws, not an elapsed timeout or pool count. */
    async draws() {
      const count = () => meter.evaluate((m) => m.frames());
      const first = await count();
      await expect
        .poll(count, { intervals: [50, 100, 250], timeout: 20000 })
        .toBeGreaterThanOrEqual(first + 5);
      return (await count()) - first;
    },
    async receipts(sent: number) {
      const observed = await meter.evaluate((m) => m.read());
      expect(observed.sent).toBe(sent);
      return observed.jobs;
    },
    dispose: () => meter.dispose(),
  };
}
