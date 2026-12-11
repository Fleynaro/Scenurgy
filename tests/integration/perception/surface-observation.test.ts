import { expect, it, vi } from "vitest";
import { observeSurfaceField } from "../../../apps/client/perception/surface-observation";
import type { SightPose, SightProfile } from "../../../apps/client/perception/surface-observation";
import { createStaticOpticalRays } from "../../../apps/client/perception/static-rays";
import type { StaticOpticalInstance } from "../../../apps/client/perception/static-rays";
import type { OpticalSegment } from "../../../apps/client/perception/worker/wire";
import { box, full, glass, sheet, stamp, wood } from "./optical-fixture";

const eye: SightPose = { eye: [0.06, 0.019, -2], yaw: Math.PI / 2, pitch: 0 };
const profile: SightProfile = {
  horizontalFov: Math.PI / 6,
  verticalFov: Math.PI / 6,
  near: 0.04,
  range: 4,
  minTransmission: 0.6,
  minSamples: 2,
};
/** @param instances - Every independently known surface in the test frame.
 * @param covered - Full cells, or an intentional gap. @returns A batch backend over actual placed triangles. */
function service(instances: readonly StaticOpticalInstance[], covered = full) {
  const cast = createStaticOpticalRays(stamp, covered, instances);
  return (segments: readonly OpticalSegment[]) =>
    Promise.resolve({
      kind: "Observed" as const,
      stamp,
      rays: segments.map((s) => cast({ ...s, expected: stamp })),
    });
}
it("names only the actually exposed patch behind two 0.8 panes when incident transmission satisfies the observer", async () => {
  const a = sheet("front", -1, glass),
    b = sheet("inner", 0, glass),
    target = sheet("target", 1, wood),
    hidden = sheet("secret", 1.4, wood);
  const query = service([a.instance, b.instance, target.instance, hidden.instance]);
  // Every sampled line meets the two real transmissive squares then the nearer opaque target.
  // The normative threshold is numeric; exact semantic name, internal slot and the hidden square cannot leak.
  const allowed = vi.fn((hit: { instance: string }) =>
    hit.instance === target.instance.id ? "striped panel" : "secret internal dossier",
  );
  const signal = new AbortController().signal;
  const visible = await observeSurfaceField(eye, profile, query, allowed, () => true, signal);
  expect(visible).toEqual({
    kind: "Sampled",
    surfaces: ["left", "ahead", "right"].map((direction) => ({
      direction,
      description: "striped panel",
    })),
  });
  expect(JSON.stringify(visible)).not.toContain("object:");
  expect(allowed.mock.calls.every(([s]) => s.instance === target.instance.id)).toBe(true);
  allowed.mockClear();
  expect(
    await observeSurfaceField(
      eye,
      { ...profile, minTransmission: 0.65 },
      query,
      allowed,
      () => true,
      signal,
    ),
  ).toEqual({ kind: "Sampled", surfaces: [] });
  expect(allowed).not.toHaveBeenCalled();
});
it("keeps a cold gap unknown, reports an unfamiliar opaque face generically and discards a late eye", async () => {
  const target = sheet("unknown", 1, wood).instance,
    signal = new AbortController().signal;
  const uncertain = await observeSurfaceField(
    eye,
    profile,
    service([target], [box(-2, -0.5), box(0.5, 2)]),
    () => "secret",
    () => true,
    signal,
  );
  expect(uncertain).toEqual({ kind: "Partial", surfaces: [] });
  const bare = await observeSurfaceField(
    eye,
    profile,
    service([target]),
    () => undefined,
    () => true,
    signal,
  );
  expect(bare).toMatchObject({
    kind: "Sampled",
    surfaces: [{ description: "surface" }, { description: "surface" }, { description: "surface" }],
  });
  let live = true;
  const disclosure = vi.fn(() => "private");
  const old = observeSurfaceField(eye, profile, service([target]), disclosure, () => live, signal);
  live = false;
  expect(await old).toEqual({ kind: "Stale" });
  expect(disclosure).not.toHaveBeenCalled();
  const aborted = new AbortController();
  aborted.abort();
  expect(
    await observeSurfaceField(
      eye,
      profile,
      service([target]),
      disclosure,
      () => true,
      aborted.signal,
    ),
  ).toEqual({ kind: "Cancelled" });
});
it("samples within the actual eye orientation and fixed angular field, irrespective of the camera's frame size", async () => {
  const query = vi.fn(service([sheet("ahead", 1, wood).instance]));
  const away = { ...eye, yaw: -Math.PI / 2 };
  await observeSurfaceField(
    away,
    profile,
    query,
    () => "panel",
    () => true,
    new AbortController().signal,
  );
  const rays = query.mock.calls[0]?.[0];
  expect(rays).toHaveLength(9);
  for (const ray of rays ?? []) {
    // Looking along -Z: every ray moves away from the front panel, traverses exactly 4m,
    // and remains strictly inside each half-angle. Rotate the opposite direction independently.
    const dx = ray.to[0] - away.eye[0],
      dy = ray.to[1] - away.eye[1],
      dz = ray.to[2] + 2;
    expect(dz).toBeLessThan(0);
    expect(Math.hypot(dx, dy, dz)).toBeCloseTo(4, 12);
    expect(Math.abs(Math.atan2(dx, -dz))).toBeLessThan(profile.horizontalFov / 2);
    expect(Math.abs(Math.atan2(dy, -dz))).toBeLessThan(profile.verticalFov / 2);
  }
});

it("keeps single-hit anonymous patches independent and drops unavailable or superseded batches before naming anything", async () => {
  const signal = new AbortController().signal;
  const privateName = vi.fn(() => "unauthorized combined label");
  const one = sheet("single", 1, wood).instance;
  // In each sector three different owners cover one sample each. Pooling by the shared
  // material slot or visual category instead of evidence ownership would falsely recognize all three.
  const reading = await observeSurfaceField(
    eye,
    profile,
    async (rays) => {
      const actual = await service([one])(rays);
      return {
        ...actual,
        rays: actual.rays.map((r, i) =>
          r.kind === "Blocked"
            ? {
                ...r,
                surface: {
                  ...r.surface,
                  instance: sheet("different-" + String(i), 1, wood).instance.id,
                },
              }
            : r,
        ),
      };
    },
    privateName,
    () => true,
    signal,
  );
  expect(privateName).not.toHaveBeenCalled();
  expect(reading).toMatchObject({
    kind: "Sampled",
    surfaces: [{ description: "surface" }, { description: "surface" }, { description: "surface" }],
  });
  const missing = await observeSurfaceField(
    eye,
    profile,
    () => Promise.resolve({ kind: "Unknown", reason: "WorkerUnavailable" }),
    privateName,
    () => true,
    signal,
  );
  expect(missing).toEqual({ kind: "Unavailable" });
  await expect(
    observeSurfaceField(
      eye,
      { ...profile, range: Infinity },
      service([]),
      privateName,
      () => true,
      signal,
    ),
  ).rejects.toThrow(/Invalid sensor/);
});
