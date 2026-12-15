import { describe, it, expect } from "vitest";
import { follow } from "../../apps/client/generation/follow";
import type { FrameData } from "../../apps/client/generation/gateway";
import type { Page } from "@scenurgy/generation-pack";

function fixture(
  center: Page,
  radius: 0 | 1,
  anticipate = false,
  canPublish = () => true,
  runway: (candidate?: FrameData) => { height: number; reach: number } | undefined = () =>
    undefined,
) {
  const requests: { page: Page; accept(): void; reject(): void }[] = [];
  const installed: Page[] = [];
  let cancelled = 0;
  const range = follow({ position: [0, 8, 0], yaw: 0.31, pitch: -0.2 }, center, radius, {
    anticipate,
    canPublish,
    runway,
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

describe("high observer sweep", () => {
  const wide = () => ({ reach: 576, height: 204 });
  it("admits only a clear high camera, keeps native picking and a page of visual margin, and discards descent", () => {
    const { range } = fixture({ x: -1, z: 0 }, 1, true, () => true, wide);
    expect(range.observerGuard?.([900, 64])).toEqual([128, 64]);
    range.project([-64, 203.99, 64], [0, 0]);
    expect(range.observerGuard?.([900, 64])).toEqual([128, 64]);
    range.project([-64, 204, 64], [0, 0]);
    expect(range.observerGuard?.([900, 64])).toEqual([512, 64]);
    expect(range.guard([900, 64])).toEqual([128, 64]);
    expect(range.project([396, 201, 64], [1, 0]).position).toEqual([396, 204, 64]);
    expect(range.project([396, -40, 64], [0, 0]).position).toEqual([396, 204, 64]);
    expect(range.project([115, 203, 64], [-1, 0]).position).toEqual([115, 203, 64]);
    expect(range.observerGuard?.([900, 64])).toEqual([128, 64]);
    const single = fixture({ x: -1, z: 0 }, 0, true, () => true, wide).range;
    single.project([-64, 500, 64], [0, 0]);
    expect(single.observerGuard?.([900, 64])).toEqual([0, 64]);
  });
  it("does not churn worker tickets on every crossed cell; reacquires the signed eye directly when idle", async () => {
    const { range, requests, installed, count } = fixture(
      { x: 0, z: 0 },
      1,
      true,
      () => true,
      wide,
    );
    range.project([64, 244, 64], [0, 0]);
    for (const x of [40, -13, -90, -143, -210, -312, -450]) range.project([x, 244, 64], [-1, 0]);
    expect(requests.map((r) => r.page)).toEqual([{ x: -1, z: 0 }]);
    requests[0]?.accept();
    await Promise.resolve();
    expect(range.project([-450, 244, 64], [0, 0])).toEqual({
      position: [-450, 244, 64],
      origin: [-64, 64],
    });
    expect(range.guard([-450, 64])).toEqual([-256, 64]);
    range.project([-450, 244, 64], [0, 0]);
    expect(requests[1]?.page).toEqual({ x: -4, z: 0 });
    requests[1]?.accept();
    await Promise.resolve();
    range.project([-450, 244, 64], [0, 0]);
    expect(installed).toEqual([
      { x: -1, z: 0 },
      { x: -4, z: 0 },
    ]);
    expect(count()).toBe(0);
    expect(range.project([-450, 189, 64], [0, 0]).position).toEqual([-450, 189, 64]);
  });
  it("rejects a stale handoff that would place the camera over an unproven or taller incoming ring", async () => {
    const { range, requests, installed, count } = fixture(
      { x: 0, z: 0 },
      1,
      true,
      () => true,
      (candidate) => (candidate ? { height: 300, reach: 576 } : wide()),
    );
    range.project([64, 244, 64], [0, 0]);
    range.project([140, 244, 64], [1, 0]);
    requests[0]?.accept();
    await Promise.resolve();
    range.project([599, 244, 64], [1, 0]);
    expect(count()).toBe(1);
    expect(installed).toHaveLength(0);
    expect(requests[1]?.page).toEqual({ x: 4, z: 0 });
    range.project([64, 244, 64], [-1, 0]);
    requests[1]?.accept();
    await Promise.resolve();
    expect(range.project([64, 244, 64], [0, 0]).origin).toEqual([64, 64]);
    expect(installed).toHaveLength(0);
  });
});

describe("one signed single-page lead", () => {
  it("requests before the guard but waits for admission, the shared edge and presentation", async () => {
    let present = false;
    const { range, requests, installed, count } = fixture({ x: -1, z: 0 }, 0, true, () => present);
    range.project([-64, 8, 64], [1, 0]); // opening gaze
    for (const x of [-60, -56, -52]) range.project([x, 8, 64], [4, 0]);
    expect(requests.map((r) => r.page)).toEqual([{ x: 0, z: 0 }]);
    expect(range.status()).toBe("streaming");
    expect(range.guard([80, 64])).toEqual([0, 64]);
    requests[0]?.accept();
    await Promise.resolve();
    for (let x = -48; x <= 0; x += 4) {
      expect(range.project([x, 8, 64], [4, 0]).origin).toEqual([-64, 64]);
    }
    expect(installed).toHaveLength(0);
    present = true;
    expect(range.project([0, 8, 64], [4, 0]).origin).toEqual([64, 64]);
    expect(range.guard([80, 64])).toEqual([80, 64]);
    expect(count()).toBe(0);
    expect(requests).toHaveLength(1);
    expect(installed).toEqual([{ x: 0, z: 0 }]);
  });
  it("uses a committed crossing as one sample only on a straight, uninterrupted short traverse", async () => {
    for (const motion of ["through", "turn", "stop", "teleport"]) {
      const { range, requests, installed, count } = fixture({ x: 0, z: 0 }, 0, true);
      range.project([106, 8, 2], [0, 0]);
      range.project([114, 8, 0], [8, -2]);
      expect(requests.map((r) => r.page)).toEqual([{ x: 0, z: -1 }]);
      requests[0]?.accept();
      await Promise.resolve();
      range.project([114, 8, 0], [8, -2]);
      expect(requests).toHaveLength(1);
      expect(installed).toEqual([{ x: 0, z: -1 }]);
      if (motion === "stop") range.project([114, 8, 0], [0, 0]);
      if (motion === "teleport") range.project([74, 8, -10], [-40, -10]);
      if (motion === "turn") range.project([122, 8, -8], [8, -8]);
      else if (motion === "teleport") range.project([82, 8, -12], [8, -2]);
      else range.project([122, 8, -2], [8, -2]);
      expect(requests).toHaveLength(motion === "through" ? 2 : 1);
      if (motion === "through") expect(requests[1]?.page).toEqual({ x: 1, z: -1 });
      expect(installed).toHaveLength(1);
      expect(range.guard([135, -8])).toEqual([128, -8]);
      expect(count()).toBe(0);
      range.close();
    }
  });
  it("keeps one delayed ticket at the boundary and does not retry a rejected lead every tick", async () => {
    const { range, requests, installed } = fixture({ x: 0, z: 0 }, 0, true);
    range.project([68, 8, 64], [4, 0]);
    range.project([72, 8, 64], [4, 0]);
    requests[0]?.reject();
    await Promise.resolve();
    for (let x = 76; x <= 128; x += 4) range.project([x, 8, 64], [4, 0]);
    expect(requests).toHaveLength(1);
    expect(range.reason?.()).toBe("budget refusal");
    range.project([124, 8, 64], [-4, 0]);
    range.project([128, 8, 64], [4, 0]);
    range.project([128, 8, 64], [4, 0]);
    expect(requests).toHaveLength(2);
    expect(installed).toHaveLength(0);
    expect(range.guard([170, 64])[0]).toBe(128);
    requests[1]?.accept();
    await Promise.resolve();
    expect(range.project([128, 8, 64], [1, 0]).origin).toEqual([192, 64]);
  });
  it("drops prepared and late arrivals on stop, reversal, teleport and exit", async () => {
    for (const action of ["stop", "reverse", "teleport", "exit"]) {
      for (const ready of [false, true]) {
        const { range, requests, installed, count } = fixture({ x: 0, z: 0 }, 0, true);
        range.project([64, 8, 60], [0, -4]);
        range.project([64, 8, 56], [0, -4]);
        expect(requests[0]?.page).toEqual({ x: 0, z: -1 });
        if (ready) requests[0]?.accept();
        await Promise.resolve();
        if (action === "exit") range.close();
        if (action === "stop") range.project([64, 8, 56], [0, 0]);
        if (action === "reverse") range.project([64, 8, 60], [0, 4]);
        if (action === "teleport") range.project([64, 8, 8], [0, -48]);
        expect(count()).toBe(1);
        if (!ready) requests[0]?.accept();
        await Promise.resolve();
        expect(installed).toHaveLength(0);
        expect(requests).toHaveLength(1);
        expect(range.status()).toBe("streaming");
      }
    }
  });
  it("does not spend a worker on a stationary view, one isolated tap or a disabled lead", () => {
    for (const radius of [0, 1] as const) {
      for (const enabled of [true, false]) {
        const { range, requests } = fixture({ x: 0, z: 0 }, radius, enabled);
        for (let i = 0; i < 10; i++) range.project([64, 8, 64], [0, 0]);
        range.project([68, 8, 64], [4, 0]);
        range.project([68, 8, 64], [0, 0]);
        if (!enabled) for (let x = 72; x < 128; x += 4) range.project([x, 8, 64], [4, 0]);
        expect(requests).toHaveLength(0);
      }
    }
  });
});

it("predicts the first visible seam, revokes stale diagonal work and leaves neighbourhood timing unchanged", async () => {
  const lead = fixture({ x: 0, z: 0 }, 0, true);
  lead.range.project([68, 8, 65], [4, 1]);
  lead.range.project([72, 8, 66], [4, 1]);
  expect(lead.requests[0]?.page).toEqual({ x: 1, z: 0 });
  lead.range.project([73, 8, 70], [1, 4]);
  expect(lead.count()).toBe(1);
  lead.range.project([74, 8, 74], [1, 4]);
  expect(lead.requests[1]?.page).toEqual({ x: 0, z: 1 });
  lead.requests[0]?.accept();
  await Promise.resolve();
  expect(lead.installed).toHaveLength(0);
  expect(lead.range.guard([214, 200])).toEqual([128, 128]);
  lead.range.close();
  const ring = fixture({ x: 0, z: 0 }, 1, true);
  for (let x = 68; x < 88; x += 4) ring.range.project([x, 8, 64], [4, 0]);
  expect(ring.requests).toHaveLength(0);
  ring.range.project([88, 8, 64], [4, 0]);
  expect(ring.requests).toHaveLength(1);
  ring.range.close();
});
