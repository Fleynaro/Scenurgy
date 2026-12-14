import {
  checkedGalleryValues,
  type AssetRig,
  type MotionVec,
  type GalleryGeometryQuality,
  type GalleryMesh,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import {
  characterEyes,
  charactersManifest,
  linkHuman,
  palette,
  parameters,
} from "@scenurgy/characters-pack";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { vehicleChassis, type SeatPort, type VehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { bindMechanisms } from "../../gallery/interactions/partition";

/** One palette per body; structured clone retains repeated passenger references. */
interface Performer {
  readonly rig: AssetRig;
  readonly crown: number;
  readonly mesh: GalleryMesh;
  /** A cockpit uses the same retained skin draw, less its final head indices. */
  readonly firstPerson?: { readonly eye: MotionVec; readonly bodyIndices: number };
}

/** Fully built worker payload. No callbacks, Babylon objects or live controls. */
export interface DriveVehicle {
  readonly model: GalleryModel;
  readonly rig: VehicleChassis;
  readonly crew: readonly { readonly seat: SeatPort; readonly actor: Performer }[];
}

/** @param driver - Whether the occupant is the operator. @param level - Human LOD.
 * @returns Native character mesh with one skin draw instead of a material draw
 * per garment. Preserve pigment in linear space; do not bake illumination or
 * upload the gallery's expressions / motion clip library into every passenger. */
async function performer(driver: boolean, level: number): Promise<Performer> {
  const p = parameters({
    height: driver ? 1.74 : 1.64,
    legLength: 0.58,
    armLength: 0.68,
    top: driver ? "longSleeve" : "tee",
    topColor: driver ? 0x497fba : 0xd78c45,
    hair: driver ? "swept" : "fringe",
    hairColor: driver ? 0x30251e : 0x80583e,
    femininity: driver ? 0.25 : 0.75,
    bottom: "jeans",
  });
  // Follow the actual semantic hierarchy, not a vertex-height clip: a
  // raised wrist may pass the chin. Teeth, hair and both eyeballs all
  // belong to the same hidden subtree even if they share body materials.
  const parents = new Map<string, string | undefined>();
  const { meshes, rig } = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    p,
    level,
    1,
    palette(p, level),
    undefined,
    "standard",
    driver
      ? ({ parts }) => {
          for (const { id, parent } of parts) parents.set(id, parent);
        }
      : undefined,
  );
  if (!rig) throw Error("Character cannot be posed");
  const count = meshes.reduce((n, m) => n + m.positions.length / 3, 0);
  const positions = new Float32Array(3 * count),
    normals = new Float32Array(3 * count);
  const colors = new Float32Array(4 * count),
    bones = new Float32Array(4 * count),
    weights = new Float32Array(4 * count);
  const size = meshes.reduce((n, m) => n + m.indices.length, 0);
  const indices = count > 65535 ? new Uint32Array(size) : new Uint16Array(size);
  let start = 0,
    cursor = 0,
    tail = size,
    crown = 0;
  for (const m of meshes) {
    if (!m.normals || !m.skin || (m.opacity ?? 1) !== 1)
      throw Error("Expected opaque skinned character");
    positions.set(m.positions, 3 * start);
    normals.set(m.normals, 3 * start);
    bones.set(m.skin.indices, 4 * start);
    weights.set(m.skin.weights, 4 * start);
    // Stable whole triangles: compact head ranges into the suffix, leaving
    // every wheel update and first-person switch free of buffer uploads.
    for (const range of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length },
    ]) {
      let id: string | undefined = range.part;
      while (id && id !== "head" && id !== "neck") id = parents.get(id);
      const hidden = driver && !!id;
      if (hidden) tail -= range.indexCount;
      let to = hidden ? tail : cursor;
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++)
        indices[to++] = start + (m.indices[i] ?? 0);
      if (!hidden) cursor = to;
    }
    const rgb = m.color.map((c) => Math.pow(c, 2.2));
    for (let i = 0; i < m.positions.length / 3; i++) {
      crown = Math.max(crown, m.positions[i * 3 + 1] ?? 0);
      for (let c = 0; c < 3; c++)
        colors[4 * (start + i) + c] = (rgb[c] ?? 1) * (m.colors?.[4 * i + c] ?? 1);
      colors[4 * (start + i) + 3] = 1;
    }
    start += m.positions.length / 3;
  }
  if (cursor !== tail || (driver && (tail === size || tail === 0)))
    throw Error("Missing driver face partition");
  const eyes = driver && characterEyes(p);
  const eye: MotionVec | undefined = eyes
    ? [
        (eyes.left[0] + eyes.right[0]) / 2,
        (eyes.left[1] + eyes.right[1]) / 2,
        (eyes.left[2] + eyes.right[2]) / 2,
      ]
    : undefined;
  return {
    ...(eye && { firstPerson: { eye, bodyIndices: cursor } }),
    rig: { ...rig, clips: [], expressions: [] },
    crown,
    mesh: {
      part: "occupant",
      material: "fabric",
      color: [1, 1, 1],
      positions,
      normals,
      colors,
      indices,
      skin: { indices: bones, weights, morphs: [] },
    },
  };
}

/** @param values - Exact registered card assignment. @param geometryQuality -
 * Device budget, separate from camera LOD. @param passengers - Requested companions
 * (0..3), clipped to real ports. @returns Data for one player vehicle.
 * Model inspection may intentionally hide the cabin; driving loads that cabin
 * locally at least at Mid, without changing the saved inspection parameters.
 * Flight fracture stock is not needed to collide with world objects. */
export async function buildDriveVehicle(
  values: GalleryValues,
  geometryQuality: GalleryGeometryQuality,
  passengers: number = geometryQuality === "high" || geometryQuality === "ultra" ? 3 : 1,
): Promise<DriveVehicle> {
  if (!Number.isInteger(passengers) || passengers < 0 || passengers > 3)
    throw RangeError("Invalid passenger count");
  const card = gallery.find((item) => item.id === "modern-car");
  if (!card?.buildGeometry) throw Error("Missing drive provider");
  const parameters = checkedGalleryValues(card, values);
  const assignment = {
    ...parameters,
    cabinDetails: true,
    destructible: false,
    lod: parameters.lod === "near" ? "near" : "mid",
  };
  const source = await card.buildGeometry(assignment, { geometryQuality });
  const rig = vehicleChassis(source);
  if (
    !source.mechanisms ||
    !rig ||
    rig.wheels.length !== 4 ||
    !rig.seats.some((seat) => seat.steering)
  )
    throw Error("Vehicle has no usable driving position");
  // Partition the ephemeral mount by the channels this game will consume.
  // Closed doors and dormant lamps keep their surfaces, materials and exact
  // part ranges but need no extra transform draws or per-frame hinge solve.
  // Never remove controls from the provider or mutate the user's Models build.
  const model = bindMechanisms({
    meshes: source.meshes,
    mechanisms: {
      schemaVersion: 1,
      controls: source.mechanisms.controls.filter((control) => "drive" in control),
    },
    ...(source.motionParents && { motionParents: source.motionParents }),
  });
  const driver = await performer(true, geometryQuality === "eco" ? 2 : 1);
  const places = rig.seats.filter((seat) => !seat.steering).slice(0, passengers);
  const crew = rig.seats.filter((seat) => seat.steering).map((seat) => ({ seat, actor: driver }));
  if (places.length) {
    const actor = await performer(false, 2);
    for (const seat of places) crew.push({ seat, actor });
  }
  return { model, rig, crew };
}
