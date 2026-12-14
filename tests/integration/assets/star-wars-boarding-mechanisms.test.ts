import { expect, it } from "vitest";
import { applyPose, type GalleryMesh } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import gallery from "@scenurgy/star-wars-pack/gallery";
import type { Vec3 } from "@scenurgy/contracts";

function card(id: string) {
  const builder = gallery.find((builder) => builder.id === id);
  if (!builder) throw Error("Missing Gallery builder " + id);
  return builder;
}

function triangles(meshes: readonly GalleryMesh[], owner: string): Vec3[] {
  return meshes.flatMap((m) =>
    (m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }])
      .filter(({ part }) => part === owner)
      .flatMap(({ firstIndex, indexCount }) =>
        Array.from(
          m.indices.subarray(firstIndex, firstIndex + indexCount),
          (i): Vec3 => [
            m.positions[3 * i] ?? NaN,
            m.positions[3 * i + 1] ?? NaN,
            m.positions[3 * i + 2] ?? NaN,
          ],
        ),
      ),
  );
}

/** A held-out intermediate opening translated to the authored closed mesh.
 * Geometry proves the actual panel follows its hinge; comparing names or
 * unsigned extents alone would also pass a backwards or unscaled hinge. */
it.each([
  ["x-wing", "opening", 47, "s-foils", "port.lower"],
  ["x-wing", "opening", 29, "s-foils", "starboard.upper"],
  ["arc-170", "foilAngle", 7, "radiators", "starboard.wing.lower"],
  ["arc-170", "foilAngle", 6, "radiators", "port.wing.upper"],
  ["eta-2-jedi-starfighter", "upperFoils", 42, "upper-radiators", "port.upper"],
  ["eta-2-jedi-starfighter", "lowerFoils", 83, "lower-radiators", "starboard.lower"],
  ["x-wing", "canopy", 33, "canopy", "canopy"],
  ["y-wing", "canopy", 37.5, "canopy", "canopy"],
  ["delta-7", "canopy", 47, "canopy", "canopy"],
  ["arc-170", "aftCanopy", 55, "navigator-canopy", "navigator.hood"],
  ["naboo-n1-starfighter", "opening", 39.5, "canopy", "canopy"],
  ["eta-2-jedi-starfighter", "canopy", 29, "canopy", "lid"],
  ["slave-i", "door", 62, "boarding-hatch", "port.entry.leaf0"],
  ["lambda", "fold", 44, "wing-fold", "port.wing"],
] as const)(
  "%s passes its existing pose through a real reversible mechanism",
  async (id, field, source, controlId, sample) => {
    const b = card(id);
    const base = { ...b.presets[0]?.values, lod: "mid" };
    const posed = await b.build({ ...base, [field]: source });
    const closed = await b.build({ ...base, [field]: 0 });
    const manifest = posed.mechanisms;
    const control = manifest?.controls.find((m) => m.id === controlId);
    if (!manifest || !control) throw Error("Missing fitted mechanism in " + id);
    const state = createMechanismState(manifest);
    expect(control.initial).toBeGreaterThan(0);
    state.setTarget(control, 0, 0);
    const pose = state.poses(control.durationTicks).find(({ part }) => part === sample);
    const initial = triangles(posed.meshes, sample);
    const expected = triangles(closed.meshes, sample);
    expect(initial.length).toBeGreaterThanOrEqual(12);
    expect(initial.length).toBe(expected.length);
    if (!pose?.rotation) throw Error("No rigid pose for " + sample);
    let error = 0,
      displacement = 0;
    for (const [i, a] of initial.entries()) {
      const p = applyPose(a, { position: pose.translation, rotation: pose.rotation });
      const q = expected[i];
      if (!q) throw Error("Missing geometry witness");
      error = Math.max(error, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      displacement = Math.max(displacement, Math.hypot(a[0] - q[0], a[1] - q[1], a[2] - q[2]));
    }
    expect(displacement).toBeGreaterThan(0.045);
    expect(error).toBeLessThan(0.00002);
    if (id === "naboo-n1-starfighter")
      expect(control.outputs.some(({ part }) => part === "canopy.rim")).toBe(false);
    if (id === "arc-170")
      expect(
        manifest.controls
          .find((m) => m.id === "pilot-canopy")
          ?.outputs.some(({ part }) => part === sample),
      ).toBe(false);
  },
  15000,
);

it("omits Firespray access on the shell-only model instead of moving a blank door", async () => {
  const b = card("slave-i");
  const ship = await b.build({ ...b.presets[0]?.values, interior: false, lod: "far" });
  expect(ship.mechanisms?.controls.some(({ id }) => id === "boarding-hatch")).not.toBe(true);
});

it("keeps every moving nacelle lens centred and round over the full wing stroke", async () => {
  const b = card("x-wing");
  const p = { ...b.presets[0]?.values, lod: "far", gear: false, length: 12.5, spread: 16 };
  const deployed = await b.build({ ...p, opening: 100 }),
    folded = await b.build({ ...p, opening: 0 });
  const manifest = deployed.mechanisms,
    control = manifest?.controls.find((c) => c.id === "s-foils");
  if (!manifest || !control) throw Error("Missing live foil");
  const state = createMechanismState(manifest);
  state.setTarget(control, 0, 0);
  const poses = state.poses(control.durationTicks);
  // The independently built round lens is tessellated from local +X; a
  // retained lens rolls its seam with its wing. Match concentric rings,
  // not the phase of an arbitrary tessellation spoke.
  const centre = (points: Vec3[]) =>
    points.reduce<Vec3>(
      (sum, q) => [
        sum[0] + q[0] / points.length,
        sum[1] + q[1] / points.length,
        sum[2] + q[2] / points.length,
      ],
      [0, 0, 0],
    );
  const radii = (points: Vec3[], c: Vec3) =>
    points.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])).sort((a, b) => a - b);
  for (const side of ["port", "starboard"])
    for (const bank of ["upper", "lower"]) {
      const owner = side + "." + bank + ".pod.light";
      const pose = poses.find((p) => p.part === owner);
      if (!pose?.rotation) throw Error("Missing drive transform");
      const expected = triangles(folded.meshes, owner);
      const actual = triangles(deployed.meshes, owner).map((v) =>
        applyPose(v, { position: pose.translation, rotation: pose.rotation }),
      );
      expect(actual.length).toBeGreaterThan(12);
      expect(actual.length).toBe(expected.length);
      const a = centre(actual),
        b = centre(expected),
        target = radii(expected, b);
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.00002);
      expect(
        Math.max(...radii(actual, a).map((r, i) => Math.abs(r - Number(target[i])))),
      ).toBeLessThan(0.00002);
    }
}, 15000);
