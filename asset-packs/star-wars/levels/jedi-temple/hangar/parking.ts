import {
  applyPose,
  composePoses,
  type AssetConstruction,
  type GalleryMesh,
  type GeometryBatch,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { decodeLaatParameters } from "../../../spacecraft/ships/laat/parameters";
import { boxContact, framesFor, hasFloorContact } from "../../invisible-hand/contact";
import type { LevelOccurrence } from "../../shared/assembly";
import { signs, tau } from "./stock";
import type { Controls, Detail } from "./controls";

/** The packed query stream is only a convenience for triangle probes.
 * The authoritative construction keeps every analytic collider unchanged.
 * Use fixed angular sampling for round contact in all three projections. */
function parkingContact(c: AssetConstruction) {
  const frame = framesFor(c),
    soup = [
      ...boxContact({
        ...c,
        colliders: c.colliders.filter((c) => c.response === "solid" && c.shape.kind === "box"),
      }),
    ];
  for (const collider of c.colliders) {
    if (collider.response !== "solid" || collider.shape.kind === "box") continue;
    if (collider.shape.kind !== "sphere") throw Error("Unsupported parked contact: " + collider.id);
    const pose = composePoses(frame(collider.part), collider.pose),
      r = collider.shape.radius;
    const at = (i: number, j: number): Vec3 => {
      const a = (i * tau) / 16,
        b = (j * Math.PI) / 8;
      return applyPose(
        [r * Math.cos(a) * Math.cos(b), r * Math.sin(b), r * Math.sin(a) * Math.cos(b)],
        pose,
      );
    };
    for (let i = 0; i < 16; i++)
      for (let j = -4; j < 4; j++) {
        if (j !== 3) soup.push(...at(i, j), ...at(i, j + 1), ...at(i + 1, j + 1));
        if (j !== -4) soup.push(...at(i, j), ...at(i + 1, j + 1), ...at(i + 1, j));
      }
  }
  return new Float32Array(soup);
}

/** Coalesce only position/normal-only opaque ranges using the *same*
 * provider appearance. Preserve range owners for vision, transparent draw
 * boundaries for sorting, and the common root for inspection. The airframe
 * is batched once, never reauthored or re-triangulated per parking spot. */
function combine(draws: readonly GalleryMesh[], craft: AssetConstruction) {
  const groups = new Map<string, GalleryMesh[]>();
  const root = craft.parts.find((p) => !p.parent);
  if (!root) throw Error("LAAT/i provider lacks an inspection root");
  const ready: GalleryMesh[] = [];
  for (const mesh of draws) {
    if ((mesh.opacity ?? 1) < 1 || mesh.colors || mesh.surfaceMap || mesh.skin || mesh.flow) {
      ready.push(mesh);
      continue;
    }
    const items = groups.get(mesh.material) ?? [];
    items.push(mesh);
    groups.set(mesh.material, items);
  }
  for (const items of groups.values()) {
    const head = items[0];
    if (!head) throw Error("Empty parking draw");
    const len = items.reduce((a, d) => a + d.positions.length, 0);
    if (items.length === 1 || len / 3 > 65535) {
      ready.push(...items);
      continue;
    }
    const positions = new Float32Array(len),
      normals = new Float32Array(len);
    const indices = new Uint16Array(items.reduce((a, d) => a + d.indices.length, 0));
    const surfaces: NonNullable<GalleryMesh["surfaces"]>[number][] = [];
    let base = 0,
      offset = 0;
    for (const mesh of items) {
      if (!mesh.surfaces || !mesh.normals) throw Error("Incomplete LAAT/i range");
      positions.set(mesh.positions, base);
      normals.set(mesh.normals, base);
      for (const r of mesh.surfaces) surfaces.push({ ...r, firstIndex: r.firstIndex + offset });
      for (const id of mesh.indices) indices[offset++] = id + base / 3;
      base += mesh.positions.length;
    }
    ready.push({ ...head, part: root.id, positions, normals, indices, surfaces });
  }
  return ready;
}

/** Request a single validated Republic Attack Gunship from the existing
 * Star Wars provider. Assembly can instance that result twice. Intercept
 * the provider's original part/slot ranges, not a material lookup: with
 * running lights off several distinct lenses have the same enamel. */
export async function parkedLaat(c: Controls, lod: Detail): Promise<LevelOccurrence> {
  const [{ starWarsManifest, linkLaat }, { finishes }] = await Promise.all([
    import("../../../index"),
    import("../../../spacecraft/ships/laat/materials"),
  ]);
  const { livery, doorOpening, runningLights, weathering } = c;
  const params = decodeLaatParameters({ livery, doorOpening, runningLights, weathering });
  let construction: AssetConstruction | undefined;
  const byIndices = new Map<ArrayBufferLike, GeometryBatch>();
  const model = await buildGalleryProvider(
    starWarsManifest,
    (pin) => {
      const source = linkLaat(pin);
      return {
        ...source,
        open() {
          const operation = source.open();
          return {
            ...operation,
            prepare: operation.prepare.bind(operation),
            async build(request, control) {
              const result = await operation.build(request, control);
              if (result.kind === "Witness")
                for (const batch of result.value.geometry)
                  byIndices.set(batch.indices.buffer, batch);
              return result;
            },
          };
        },
      };
    },
    { ...params },
    lod,
    c.seed,
    finishes(c.weathering),
    undefined,
    "standard",
    (value) => {
      construction = value;
    },
  );
  if (!construction) throw Error("Missing LAAT/i construction");
  const meshes = model.meshes.map((mesh) => {
    if (mesh.surfaces?.length) return mesh;
    const batch = byIndices.get(mesh.indices.buffer);
    const slot = batch?.surfaces.find(
      (range) =>
        range.indexCount === mesh.indices.length &&
        batch.indices.byteOffset + range.firstIndex * mesh.indices.BYTES_PER_ELEMENT ===
          mesh.indices.byteOffset,
    );
    if (!slot) throw Error("Cannot resolve LAAT/i drawing range");
    return { ...mesh, surfaces: [{ ...slot, firstIndex: 0, part: mesh.part }] };
  });
  return {
    construction,
    meshes: combine(meshes, construction),
    contact: parkingContact(construction),
  };
}

/** A boardingDeck socket is for access, NOT a landing jack. Observe all
 * four corners of the provider's actual cabin sole on solid floor before
 * publishing a static parked occurrence. Authored centreline stays at Y=0. */
export function verifyParking(deck: Float32Array, craft: AssetConstruction, pose: LocalPose) {
  const sole = craft.colliders.find((c) => c.id === "cabin.sole" && c.response === "solid");
  if (!sole || sole.response !== "solid" || sole.shape.kind !== "box")
    throw Error("LAAT/i has no bearing sole");
  const frame = composePoses(pose, composePoses(framesFor(craft)(sole.part), sole.pose)),
    [w, h, d] = sole.shape.size;
  for (const x of signs)
    for (const z of signs) {
      const foot = applyPose([(x * w) / 2, -h / 2, (z * d) / 2], frame);
      if (!hasFloorContact(deck, foot)) throw RangeError("LAAT/i lacks physical support");
    }
}
