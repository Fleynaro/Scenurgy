import type {
  AssetPart,
  SurfaceSlot,
  GalleryMesh,
  GeometryBatch,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, type SymbolDefinition, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../../shared/facets";
import { fixed } from "../../shared/assembly";
import {
  course,
  molten,
  type Finish,
  type Landform,
  type Lod,
  type TerrainParams,
} from "./profile";
import { finishTerrain } from "./material";

/** @returns A checked occurrence-local ID in the terrain namespace. */
export const local = (s: string) => parseLocalId(s, "/mustafar/terrain");
/** @returns A symbol shared by semantic parts, stock and physical reasons. */
export const key = (s: string) =>
  parseSymbol("star-wars:mustafar.terrain." + s, "/mustafar/terrain");
const regions: Record<Landform, string> = {
  ridge: "Volcanic ridge",
  escarpment: "Escarpment",
  terrace: "Works terrace",
  landing: "Dry basalt landing",
  shore: "Basalt shore",
  stream: "Lava current",
  island: "Basalt divide",
  cascade: "Lava cascade",
  feeder: "Lava tributary",
};
/** Stable vocabulary for the pack's ordinary semantic registration. */
export const terrainSymbols: readonly SymbolDefinition[] = [
  ...Object.entries({ ...regions, gorge: "Volcanic gorge" }).map(
    ([name, label]): SymbolDefinition => ({ id: key("part." + name), kind: "type", label }),
  ),
  ...[
    "basalt",
    "lava",
    "fixed",
    "molten",
    "resident",
    ...["basalt", "ash", "slag", "flow", "spill"].map((f) => "finish." + f),
  ].map((name): SymbolDefinition => ({ id: key(name), kind: "value", label: "Mustafar " + name })),
].map((d) => ({ ...d, settings: [parseSymbol("star-wars:galaxy", "")] }));

type Triangle = (name: string, role: Landform, coat: Finish, a: Vec3, b: Vec3, c: Vec3) => void;
/** The three feed slots share exact boundary rings with the far cliff.
 * Keep the grouping in section space: walls on either side of a feeder
 * must meet it without a coplanar stripe or a second shell beneath. */
const spills = [-88, -24, 32] as const;

/** Walk an upright parameter sheet with contiguous ordered X coordinates.
 * Grid samples are shared even where the semantic material changes. The
 * downstream edge is +Z, so winding (+Z) × (+X) gives positive Y. A hard
 * change in grade uses two true normals, never one averaged quad normal.
 * @param p - Resolved geological controls.
 * @param step - 1, 2 or 4 metre grid. All named seams lie on a 4 m knot.
 * @param emit - Contact compiler or material-major optical writer. */
function traverse(p: TerrainParams, step: number, emit: Triangle) {
  let a = course(-120, p);
  for (let z = -120; z < 120; z += step) {
    const b = course(z + step, p);
    const feeder = spills.findIndex((k) => z >= k && z < k + 4);
    for (let j = 0; j < a.length - 1; j++) {
      const start = a[j],
        right = a[j + 1],
        forward = b[j],
        diagonal = b[j + 1];
      if (
        !start ||
        !right ||
        !forward ||
        !diagonal ||
        right.p[0] <= start.p[0] ||
        diagonal.p[0] <= forward.p[0]
      )
        throw RangeError("Folded Mustafar section");
      let { role, finish, feature } = start;
      if (role === "landing" && (z < 48 || z >= 60)) {
        role = "terrace";
        feature = "works";
      }
      // For z<64 there is no dry island. At the point of transition all
      // three cross knots on the tongue lie exactly on the river datum.
      if (role === "island" && z < 64) {
        role = "stream";
        finish = "flow";
        feature = "centre";
      }
      // The upper headwall feeds the west thread. Keep its final ring
      // dry even on the coarsest grid; this is a closed, raised source.
      if (role === "stream" && z < -100) {
        const throat = feature === "west" && z >= -112;
        role = throat ? "feeder" : "ridge";
        feature = "source";
        finish = throat ? "flow" : "basalt";
      }
      if (role === "stream" && z >= 96 && z < 100) role = "cascade";
      if (feeder >= 0 && feature === "east" && (role === "shore" || role === "escarpment")) {
        role = "feeder";
        finish = "spill";
        feature = "tributary" + String(feeder);
      }
      // The raised volcanic spur at the back of the works drains
      // laterally before the controlled shelf. Downstream of the landing
      // a separate open chute can cross the exposed terrace all the way
      // to the main stream. Both are embedded *in* the same grid; no
      // overlap, no extra draw and no molten collider under a doorway.
      const back = z >= -12 && z < -8 && role === "escarpment" && feature === "west";
      const bypass =
        z >= 68 &&
        z < 72 &&
        (feature === "west" || feature === "works") &&
        (role === "escarpment" || role === "terrace" || role === "shore");
      if (back || bypass) {
        role = "feeder";
        feature = back ? "mineVent" : "bankVent";
        finish = "spill";
      }
      const id = "gorge." + feature + "." + role;
      // Alternating diagonals prevent a sawtooth crease running the entire
      // length of a curved, foreshortened bank. Both splits use CCW winding.
      const l = start.p,
        f = forward.p,
        r = right.p,
        d = diagonal.p;
      if ((j + z / step) % 2 === 0) {
        emit(id, role, finish, l, f, d);
        emit(id, role, finish, l, d, r);
      } else {
        emit(id, role, finish, l, f, r);
        emit(id, role, finish, r, f, d);
      }
    }
    a = b;
  }
}

/** @param p - Geological profile. One independent 2 m physical survey
 * has the middle tier's density but does not read back an optical mesh.
 * @returns LOD-independent dry collision and separate wet hit triangles.
 * Do not use a box across the ravine: that would support walkers mid-air. */
export function terrainContacts(p: TerrainParams) {
  const dry: number[] = [],
    wet: number[] = [];
  traverse(p, 2, (_id, _role, finish, a, b, c) => {
    (molten(finish) ? wet : dry).push(...a, ...b, ...c);
  });
  return { contact: new Float32Array(dry), hazard: new Float32Array(wet) };
}

/** Soften cinder slopes without welding away real part boundaries.
 * @param batches - Fresh provider-local facet buffers. Normals alone
 * change; no indices, positions, semantic ranges, or contacts are merged.
 * Aggregate unit-face contributions across coincident *rock* vertices.
 * Use one scalar key: X∈[−90,90], integer Z, so the 256 m stride cannot
 * alias two rows. The same position always receives the same average.
 * A true horizontal dock face and nearly opposed creases keep their
 * authored normals rather than interpolating across a hard undercut. */
function erodeCliffs(batches: readonly GeometryBatch[]) {
  const sums = new Map<number, [number, number, number]>();
  for (const write of [false, true])
    for (const b of batches) {
      if (b.id === "gorge.flow" || b.id === "gorge.spill") continue;
      const p = b.positions,
        n = b.normals;
      for (let i = 0; i < p.length; i += 3) {
        const key = (p[i] ?? NaN) + 256 * (p[i + 2] ?? NaN);
        const x = n[i] ?? NaN,
          y = n[i + 1] ?? NaN,
          z = n[i + 2] ?? NaN;
        const vector = sums.get(key);
        if (!write) {
          if (vector) {
            vector[0] += x;
            vector[1] += y;
            vector[2] += z;
          } else sums.set(key, [x, y, z]);
          continue;
        }
        if (!vector || y > 0.9999) continue;
        const [u, v, w] = vector,
          magnitude = Math.hypot(u, v, w);
        if (magnitude < 1e-6) continue;
        // Retain 23% of the face over gentle saddles, rising to 100%
        // below 0.1 alignment. A positive blend cannot reverse winding.
        const cosine = (x * u + y * v + z * w) / magnitude;
        const gain = Math.max(0, Math.min(0.77, (cosine - 0.1) * 1.7));
        const dx = x * (1 - gain) + (gain * u) / magnitude;
        const dy = y * (1 - gain) + (gain * v) / magnitude;
        const dz = z * (1 - gain) + (gain * w) / magnitude;
        const inv = 1 / Math.hypot(dx, dy, dz);
        n[i] = dx * inv;
        n[i + 1] = dy * inv;
        n[i + 2] = dz * inv;
      }
    }
}

/** Material-major output, semantic ranges per named landform. All parts
 * share the survey datum rather than unstable centroids of their LOD mesh. */
class Strata extends Facets<TerrainParams, Finish> {
  readonly parts: AssetPart[] = [{ id: local("gorge"), type: key("part.gorge"), pose: fixed }];
  readonly slots: SurfaceSlot[] = [];
  private readonly roles = new Map<string, Landform>();
  private readonly bindings = new Map<string, SurfaceSlot>();

  /** @param p - Validated controls. @param lod - Optical sampling only. */
  constructor(p: TerrainParams, lod: Lod) {
    super("gorge", p, lod, 1);
  }

  /** @param quality - Flow pixel tier for this request.
   * @returns Shared geometry with bounded 16-bit draw ranges and exact
   * optical identities. The dual-pass facet writer allocates exact storage. */
  pour(quality: GalleryTextureQuality): GalleryMesh[] {
    const material = finishTerrain(this.params, quality);
    const lift: Vec3 = [0, 1, 0];
    const draw: Triangle = (name, role, coat, a, b, c) => {
      if (!this.roles.has(name)) {
        this.roles.set(name, role);
        this.parts.push({
          id: local(name),
          type: key("part." + role),
          pose: fixed,
          parent: local("gorge"),
        });
      }
      const slot = name + "." + coat;
      if (!this.bindings.has(slot)) {
        const item: SurfaceSlot = {
          id: local(slot),
          part: local(name),
          substance: key(molten(coat) ? "lava" : "basalt"),
          appearance: key("finish." + coat),
          optical: { kind: "opaque" },
        };
        this.slots.push(item);
        this.bindings.set(slot, item);
      }
      this.owner = name;
      this.face(coat, lift, a, b, c);
    };
    const batches = this.build(() => {
      traverse(this.params, 2 ** this.level, draw);
    });
    erodeCliffs(batches);
    return batches.map((batch) => {
      const finish = batch.id.slice("gorge.".length) as Finish;
      const surfaces = batch.surfaces.map((s) => {
        const item = this.bindings.get(s.slot);
        const role = item && this.roles.get(item.part);
        if (!item || !role) throw RangeError("Missing gorge part");
        return { ...s, part: item.part, partType: key("part." + role), substance: item.substance };
      });
      return {
        part: "gorge",
        material: key("finish." + finish),
        ...material(batch, finish),
        positions: batch.positions,
        normals: batch.normals,
        indices: batch.indices,
        surfaces,
      };
    });
  }
}
/** @param p - Resolved profile.
 * @param lod - Which optical sampling grid to allocate.
 * @param quality - Material detail, orthogonal to that grid.
 * @returns A per-request writer and its resident surface representation. */
export function terrainMeshes(p: TerrainParams, lod: Lod, quality: GalleryTextureQuality) {
  const w = new Strata(p, lod);
  const meshes = w.pour(quality);
  return { meshes, parts: w.parts, slots: w.slots };
}
