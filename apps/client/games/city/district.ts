import type { Pin, VectorMap } from "@scenurgy/generation-pack";

/** @param id - Stable address. @param x - Easting, metres. @param z - Northing, metres.
 * @param floors - Number of occupied levels. @param brick - Use a pitched brick block.
 * @returns One ordinary vector pin, facing the street from either bank. */
function block(id: string, x: number, z: number, floors: number, brick: boolean): Pin {
  return {
    kind: "point",
    role: "object",
    id,
    at: { x, z },
    yaw: x < 64 ? Math.PI / 2 : -Math.PI / 2,
    need: {
      classId: "apartment",
      providerId: "russia.khrushchyovka",
      params: {
        interior: true,
        sections: 1,
        floors,
        bays: 2,
        plinth: 0.4,
        depth: 11.4,
        coreWidth: 2.8,
        storeyHeight: 2.8,
        entranceSide: "front",
        ...(brick && { finish: "brick", endFinish: "brick", roof: "gable", wallColour: 0xc19678 }),
      },
    },
  };
}

/** Small editable City document. Geometry and ground still come from ordinary
 * owner pages. Keep the two opposing entrances and a continuous parking lane
 * on the starting page so a first visit needs no teleport or special spawner. */
export const district: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 476,
  context: { era: "modern", region: "russia", urbanRelief: 0 },
  features: [
    {
      kind: "area",
      role: "city",
      id: "Quarter",
      context: { density: 0.22, urbanDetail: 0.45 },
      points: [
        { x: -89, z: -90 },
        { x: 217, z: -90 },
        { x: 217, z: 218 },
        { x: -89, z: 218 },
      ],
    },
    {
      kind: "line",
      role: "road",
      id: "Avenue",
      width: 5,
      points: [
        { x: 64, z: -190 },
        { x: 64, z: 330 },
      ],
    },
    block("East", 80, 59, 5, false),
    block("West", 48, 68, 3, true),
  ],
};

/** @param id - Stable street address. @param x - Easting. @param z - Northing.
 * @param need - Native recipe for the lot. @returns A street-facing editable pin.
 * Keep occupant geometry explicit so unrelated city infill keeps its usual cost. */
function lot(id: string, x: number, z: number, need: NonNullable<Pin["need"]>): Pin {
  return {
    kind: "point",
    role: "object",
    id,
    at: { x, z },
    yaw: x < 64 ? Math.PI / 2 : -Math.PI / 2,
    need: { ...need, params: { ...need.params, interior: true } },
  };
}

/** The same approach street with six different occupied parcels. Pin positions
 * leave a fire lane between footprints including eaves and projecting stairs. */
export const mixedStreet: VectorMap = {
  ...district,
  features: [
    ...district.features.filter((f) => f.kind !== "point"),
    lot("Office", 84, 59, {
      classId: "commercial",
      providerId: "buildings.commercial",
      params: {
        purpose: "office",
        width: 24,
        depth: 18,
        floors: 3,
        footprint: "rectangle",
        plan: "paired",
        taper: 0,
        setbacks: 0,
        glassOpacity: 0.35,
        glazing: 0.62,
      },
    }),
    lot("Shops", 46, 65, {
      classId: "apartment",
      providerId: "russia.brezhnevka",
      params: {
        sections: 1,
        bays: 2,
        depth: 12,
        plinth: 0.66,
        annexDepth: 1.9,
        coreStep: 0.1,
        storeyHeight: 2.88,
        floors: 5,
      },
    }),
    lot("Villa", 81, 26, {
      classId: "house",
      providerId: "buildings.houses",
      params: {
        width: 12,
        depth: 10,
        plinth: 0.36,
        floors: 2,
        cladding: "wood",
        roof: "gable",
      },
    }),
    lot("Masonry", 46, 29, {
      classId: "apartment",
      providerId: "russia.stalinka",
      params: {
        sections: 1,
        flankBays: 2,
        depth: 12,
        plinth: 0.45,
        projection: 0.3,
        corner: "none",
        floors: 3,
        groundHeight: 4.2,
        shopRate: 0,
      },
    }),
    lot("Apartments", 46, 99, {
      classId: "apartment",
      providerId: "buildings.apartments",
      params: {
        width: 21,
        depth: 14,
        floors: 3,
        sections: 1,
        annex: "none",
        footprint: "bar",
        twist: 0,
        taper: 0,
        driftX: 0,
        driftZ: 0,
      },
    }),
    lot("Workshop", 87, 99, {
      classId: "industrial",
      providerId: "buildings.industrial",
      params: {
        width: 22,
        depth: 24,
        floors: 2,
        serviceRooms: "paired",
        stacks: 0,
        pipes: 0,
      },
    }),
  ],
};
