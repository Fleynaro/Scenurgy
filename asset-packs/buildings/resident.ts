import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Draft, Finish, V } from "./houses/draft";
import { mesh, slot } from "./houses/mesh";
import { houses } from "./houses/symbols";
import { closeDecks } from "./apartments/interior/tiles";

// All tiers keep doorways, lights, rails, partitions and the occupied section.
// These fittings only dress other stock. Removing a window frame must never
// turn its glass into an implied opening for the projectile or pedestrian.
const fittings = new Set([
  "DoorHandle",
  "DoorHinge",
  "Skirting",
  "Downpipe",
  "Gutter",
  "WindowLatch",
  "Baluster",
  "WindowSill",
  "Shutter",
  "Bracket",
  "RailingPost",
  "Sill",
  "Cornice",
]);
const trim = new Set([
  "WindowFrame",
  "WindowMullion",
  "Mullion",
  "Transom",
  "StringCourse",
  "CladdingFin",
  "FacadeFin",
  "WindowTrim",
  "WindowTransom",
  "Band",
]);

/** @param d - Worker-owned uncut, open-door survey. Consumed on entry.
 * @param finishes - Native procedural swatches in metre space.
 * @param stock - Substrates before paint, independent of tint and weather.
 * @param tier - Neighbourhood distance 0..2. Only trim can change between visits.
 * @param entry - Ground portal in local metres and outward yaw in radians.
 * @returns One draw per finish, with exact surface ownership for local removal.
 * A sealed shell or synthetic room card cannot describe a resident building. */
export function residentStock(
  d: Draft,
  finishes: Readonly<Record<string, GalleryFinish>>,
  stock: Record<Finish, string>,
  tier: number,
  entry?: { readonly position: V; readonly yaw: number },
): GalleryModel {
  closeDecks(d);
  if (tier) {
    let n = 0;
    for (const shape of d.shapes) {
      if (fittings.has(shape.type) || (tier === 2 && trim.has(shape.type))) continue;
      d.shapes[n++] = shape;
    }
    d.shapes.length = n;
  }
  const owners = new Map(d.shapes.map((s) => [slot(s), s]));
  const meshes = mesh(d).map((batch): GalleryMesh => {
    const surfaces = batch.surfaces.map((range) => {
      const s = owners.get(range.slot);
      if (!s) throw Error("Missing resident construction owner");
      return {
        ...range,
        part: s.id,
        partType: houses.key(s.type),
        substance: houses.key(stock[s.finish]),
      };
    });
    const first = surfaces[0],
      role = first && owners.get(first.slot)?.finish;
    if (!role) throw Error("Empty occupied batch");
    const material = houses.paint(role),
      appearance = finishes[material];
    if (!appearance) throw Error("Missing occupied finish");
    const { rgb, ...settings } = appearance;
    return {
      ...settings,
      part: role,
      material,
      color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
      surfaces,
    };
  });
  const model = { meshes, facts: { LOD: tier, "Measured members": d.shapes.length } };
  const floor = d.shapes.find(
    (s) =>
      s.type === "FloorSlab" ||
      s.type === "Foundation" ||
      s.type === "MarketFloor" ||
      s.type === "CourtSlab",
  );
  if (!entry || !floor) return model;
  const {
    position: [x, y, z],
    yaw,
  } = entry;
  // Stay within the opening so a narrow reception vestibule cannot put
  // the camera behind its first wall. Local +Z points toward the street.
  const inside = (distance: number, height: number): V => [
    x - distance * Math.sin(yaw),
    y + height,
    z - distance * Math.cos(yaw),
  ];
  return {
    ...model,
    cameraLocations: [
      {
        id: "lobby",
        label: "Ground entrance",
        description: "View inward from the surveyed entry",
        eye: inside(0.62, 1.58),
        target: inside(5, 1.18),
        fov: 1.28,
        owners: [floor.id],
      },
    ],
  };
}
