import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildVenatorInspection } from "@scenurgy/star-wars-pack/levels/venator/installation";
import { blocked } from "./triangle-contact-fixture";

const bridgeIds = ["bridgeDeck", "portBridgeDeck"] as const;

/** @param geometry - Actual indexed draw that owns the transparent panes.
 * @param owner - Exact part range inside that draw.
 * @returns Centroid of the vertices of this convex aperture, in ship metres. */
function paneCenter(
  geometry: GalleryMesh,
  owner: NonNullable<GalleryMesh["surfaces"]>[number],
): Vec3 {
  const centre: [number, number, number] = [0, 0, 0];
  for (let i = owner.firstIndex; i < owner.firstIndex + owner.indexCount; i++) {
    const j = 3 * Number(geometry.indices[i]);
    for (const axis of [0, 1, 2] as const)
      centre[axis] += Number(geometry.positions[j + axis]) / owner.indexCount;
  }
  return centre;
}

/** @returns Both sides of the short interval from the pane to outside its own pod.
 * Horizontal normals are scaled as directions before measuring physical length. */
function rayDirection(owner: string, beam: number): Vec3 {
  const facet = /visor\.(port|starboard)([1-4])\.glass$/u.exec(owner);
  if (!facet) {
    if (owner.includes(".wing.")) return owner.includes(".wing.port.") ? [1, 0, 0] : [-1, 0, 0];
    return [0, 0, 1];
  }
  const theta = (Number(facet[2]) * Math.PI) / 9;
  const x = ((facet[1] === "port" ? 1 : -1) * Math.sin(theta) * beam) / 100,
    z = Math.cos(theta);
  const inverse = 1 / Math.hypot(x, z);
  return [x * inverse, 0, z * inverse];
}

const moved = ([x, y, z]: Vec3, [u, v, w]: Vec3, length: number): Vec3 => [
  x + length * u,
  y + length * v,
  z + length * w,
];

it.each([
  { lod: "near", length: 1000, beam: 100, bridgeHeight: 100 },
  { lod: "mid", length: 1351, beam: 90, bridgeHeight: 108 },
])(
  "retains all 30 clear windows and keeps two upper rooms under hull at $lod",
  async (p) => {
    const vessel = await buildVenatorInspection({ ...p, includeInteriors: true });
    const shell = vessel.meshes.filter((m) => !m.part.includes("."));
    const opaque = vessel.meshes.filter((m) => (m.opacity ?? 1) >= 0.93);
    const k = p.length / 1000,
      width = (k * p.beam) / 100,
      h = p.bridgeHeight / 100;
    const elevation = (y: number) => k * (44 + (y - 44) * h);

    for (const id of bridgeIds) {
      const side = id === "bridgeDeck" ? 1 : -1;
      const lens = vessel.meshes.find(
        (m) => m.part.startsWith(id + ".") && m.material.endsWith(".glass"),
      );
      if (!lens?.surfaces) throw Error("Missing actual mounted glazing");
      const groups = lens.surfaces.filter((r) => r.part.endsWith(".glass"));
      expect(groups).toHaveLength(15);
      expect(lens.opacity).toBeLessThan(0.5);
      expect(vessel.meshes.some((m) => "planarReflection" in m)).toBe(false);

      for (const owner of groups) {
        const centre = paneCenter(lens, owner);
        const dir = rayDirection(owner.part, p.beam);
        // Start just past the optical surface and continue beyond the old belt.
        // Checking shell alone keeps this independent of lens back-face rules.
        const probe = moved(centre, dir, 4.7 * k);
        expect(blocked(shell, probe, dir, 4.65 * k), "Exterior obscures " + owner.part).toBe(false);
      }

      // Negative controls: both the undertray and the roof remain, centred over
      // this particular room. No original hull contact intrudes into the aisle
      // or the open aft pressurization throat behind the briefing table.
      for (const y of [159, 166.7]) {
        expect(
          blocked(shell, [side * 24 * width, elevation(y), -146 * k], [0, 0, 1], 1.1 * k),
        ).toBe(true);
      }
      const interior = opaque.filter((m) => m.part.startsWith(id + "."));
      const aftMouth: Vec3 = [side * 24 * width + 0.31 * width, elevation(162.07), -164.42 * k];
      expect(blocked(shell, aftMouth, [0, 0, 1], 1.2 * k)).toBe(false);
      expect(blocked(interior, aftMouth, [0, 0, 1], 1.2 * k)).toBe(false);
      const cam = vessel.cameraLocations?.find((c) => c.id === id + "-bow");
      if (!cam) throw Error("Mounted bridge has no bow-view camera");
      const vec = [
        cam.target[0] - cam.eye[0],
        cam.target[1] - cam.eye[1],
        cam.target[2] - cam.eye[2],
      ] as const;
      const length = Math.hypot(...vec);
      const dir = [vec[0] / length, vec[1] / length, vec[2] / length] as const;
      const probe = moved(cam.eye, dir, 3.5 * k);
      expect(blocked([lens], probe, dir, 3.5 * k)).toBe(true);
      expect(blocked(opaque, probe, dir, 3.5 * k)).toBe(false);
    }
    const bounds = bridgeIds.map((id) => {
      const maps = vessel.meshes.filter((m) => m.part.startsWith(id + "."));
      let x = Infinity,
        z = -Infinity,
        y = -Infinity;
      for (const m of maps)
        for (let q = 0; q < m.positions.length; q += 3) {
          // More than 22 nominal metres separate the inboard sill of one room
          // and the other room, even before the connecting pylon gap is visible.
          const sign = id === "bridgeDeck" ? 1 : -1;
          x = Math.min(x, sign * Number(m.positions[q]));
          y = Math.max(y, Number(m.positions[q + 1]));
          z = Math.max(z, Number(m.positions[q + 2]));
        }
      return { x, y, z };
    });
    for (const b of bounds) {
      expect(b.x).toBeGreaterThan(11 * width);
      expect(b.y).toBeLessThan(elevation(165.0));
      expect(b.z).toBeLessThan(-146 * k);
    }
    expect(Number(vessel.facts.Triangles)).toBeLessThan(p.lod === "near" ? 150000 : 85000);
  },
  30000,
);
