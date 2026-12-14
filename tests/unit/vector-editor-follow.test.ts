import { describe, it, expect } from "vitest";
import { follow } from "../../apps/client/generation/follow";
import type { FrameData } from "../../apps/client/generation/gateway";
import type { Page } from "@scenurgy/generation-pack";

function fixture(center: Page, radius: 0 | 1, anticipate = false, canPublish = () => true) {
  const requests: { page: Page; accept(): void; reject(): void }[] = [];
  const installed: Page[] = [];
  let cancelled = 0;
  const range = follow({ position: [0, 8, 0], yaw: 0.31, pitch: -0.2 }, center, radius, {
    anticipate,
    canPublish,
    load(page) {
      return new Promise<FrameData>((resolve, reject) => {
        requests.push({
          page,
          accept() {
            resolve({
              center: page,
              radius,
              hour: 15,
              lod: 2,
              map: { version: 1, mode: "exterior", seed: 11, features: [] },
              stats: {
                epoch: 1,
                revision: 1,
                pages: 1,
                owners: 0,
                bytes: 0,
                workers: 1,
                workerMs: 1,
                wallMs: 1,
                cacheHits: 0,
              },
              instances: [
                {
                  id: "ground",
                  classId: "terrain",
                  providerId: "test",
                  at: { x: 0, y: 0, z: 0 },
                  yaw: 0,
                  meshes: [],
                },
              ],
            });
          },
          reject() {
            reject(Error("budget refusal"));
          },
        });
      });
    },
    replace(frame) {
      installed.push(frame.center);
    },
    cancel() {
      cancelled++;
    },
    notice() {},
  });
  return { range, requests, installed, count: () => cancelled };
}

describe("automatic window handoff", () => {
  it("surveys just one neighbour early, holds the seam, and cancels on retreat", async () => {
    const { range, requests, installed, count } = fixture({ x: 0, z: 0 }, 1, true);
    range.project([64, 8, 64], [1, 0]); // opening yaw, no travel
    expect(requests).toHaveLength(0);
    range.project([88, 8, 64], [24, 0]);
    expect(requests[0]?.page).toEqual({ x: 1, z: 0 });
    requests[0]?.accept();
    await Promise.resolve();
    for (const x of [110, 126, 131, 135]) {
      expect(range.project([x, 8, 64], [1, 0]).origin).toEqual([64, 64]);
      expect(range.status()).toBe("streaming");
    }
    expect(requests).toHaveLength(1);
    expect(installed).toEqual([]);
    expect(range.project([137, 8, 64], [2, 0]).origin).toEqual([192, 64]);
    range.project([225, 8, 64], [88, 0]);
    expect(requests[1]?.page).toEqual({ x: 2, z: 0 });
    range.project([192, 8, 64], [-33, 0]);
    requests[1]?.accept();
    await Promise.resolve();
    expect(count()).toBe(1);
    expect(installed).toEqual([{ x: 1, z: 0 }]);
  });
  it("keeps the last published signed origin until a complete window and uses an 8 m deadband", async () => {
    const { range, requests, installed, count } = fixture({ x: 0, z: 0 }, 1);
    expect(range.resume).toEqual({ position: [64, 8, 64], yaw: 0.31, pitch: -0.2 });
    range.project([-6, 8, 60], [-3, 0]);
    expect(requests).toHaveLength(0);
    expect(range.project([-13, 8, 60], [-7, 0]).origin).toEqual([64, 64]);
    expect(requests[0]?.page).toEqual({ x: -1, z: 0 });
    expect(range.guard([-2000, 111])).toEqual([-128, 111]);
    expect(range.project([-3, 8, 60], [10, 0]).origin).toEqual([64, 64]);
    expect(count()).toBe(0);
    requests[0]?.accept();
    await Promise.resolve();
    const position = [-2, 8, 60] as const;
    expect(range.project(position, [1, 0])).toEqual({ position, origin: [-64, 64] });
    expect(installed).toEqual([{ x: -1, z: 0 }]);
    range.project([3, 8, 60], [5, 0]);
    expect(requests).toHaveLength(1);
    expect(range.guard([-900, 111])).toEqual([-256, 111]);
  });
  it("fences results after reverse, supersession, late delivery and flight exit", async () => {
    const { range, requests, installed, count } = fixture({ x: 0, z: 0 }, 1);
    range.project([-18, 8, 60], [-1, 0]);
    range.project([1, 8, 60], [19, 0]);
    expect(count()).toBe(1);
    range.project([157, 8, 64], [156, 0]);
    range.project([158, 8, 159], [1, 95]);
    expect(requests[2]?.page).toEqual({ x: 1, z: 1 });
    requests[0]?.accept();
    requests[1]?.accept();
    await Promise.resolve();
    expect(range.project([158, 8, 159], [0, 0]).origin).toEqual([64, 64]);
    range.close();
    requests[2]?.accept();
    await Promise.resolve();
    expect(range.project([158, 8, 159], [0, 0]).origin).toEqual([64, 64]);
    expect(installed).toEqual([]);
    expect(count()).toBe(3);
  });
  it("does not ping-pong or slide on a stationary exact shared edge 998 km away", async () => {
    const { range, requests, installed } = fixture({ x: -7800, z: 0 }, 0);
    const x = -7800 * 128;
    expect(range.guard([x - 1, 64])).toEqual([x, 64]);
    range.project([x, 8, 64], [-3, 0]);
    requests[0]?.accept();
    await Promise.resolve();
    for (let i = 0; i < 12; i++)
      expect(range.project([x, 8, 64], [0, 0]).origin).toEqual([x - 64, 64]);
    expect(installed).toEqual([{ x: -7801, z: 0 }]);
    expect(requests).toHaveLength(1);
  });
  it("keeps the old projection after a failed frontier and retries only after retreat", async () => {
    const { range, requests } = fixture({ x: 0, z: 0 }, 1);
    range.project([-12, 8, 70], [-4, 0]);
    requests[0]?.reject();
    await Promise.resolve();
    expect(range.status()).toBe("blocked");
    for (let i = 0; i < 10; i++) range.project([-16, 8, 75], [-1, 0]);
    expect(range.reason?.()).toBe("budget refusal");
    expect(requests).toHaveLength(1);
    range.project([8, 8, 75], [24, 0]);
    range.project([-23, 8, 75], [-31, 0]);
    expect(requests).toHaveLength(2);
  });
});

it("does not move picking or native authority while presentation is deferred", async () => {
  let clear = false;
  const { range, requests, installed } = fixture({ x: 0, z: 0 }, 1, true, () => clear);
  const attempt = () => range.project([150, 8, 64], [8, 0]);
  attempt();
  requests[0]?.accept();
  await Promise.resolve();
  for (let n = 0; n < 6; n++) {
    expect(attempt().origin).toEqual([64, 64]);
    expect(range.guard([300, 64])).toEqual([256, 64]);
  }
  expect(installed).toHaveLength(0);
  clear = true;
  expect(attempt().origin).toEqual([192, 64]);
  expect(installed).toEqual([{ x: 1, z: 0 }]);
  expect(range.guard([300, 64])).toEqual([300, 64]);
});
