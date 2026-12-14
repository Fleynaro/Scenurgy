import { Material } from "@babylonjs/core/Materials/material";
import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { packMaterialSurfaces } from "../rendering/material-batches";
import type { restoreCrossing } from "./generation";

type Crossing = NonNullable<Awaited<ReturnType<typeof restoreCrossing>>>;
type Buffers = Pick<GeometryBatch, "positions" | "normals" | "indices">;
/** These names identify the five distinct owners from the committed crossing request. */
export type CrossingRenderLayer = "land" | "river" | "west" | "bridge" | "east";

/** A projection owns only its Babylon handles. It cannot authorize a crossing, register physics
 * shapes, or reinterpret the two real street slabs as cosmetic markings on the terrain. */
export interface CrossingRenderLease {
  readonly meshes: Readonly<Record<CrossingRenderLayer, Mesh>>;
  /** @param layer - The native mesh owner. @param face - Mesh-global triangle picked by Babylon.
   * @returns Exact original triangle, including after material batching, or nothing after disposal. */
  sourceFaceAt(layer: CrossingRenderLayer, face: number): number | undefined;
  /** Release all meshes and shared materials exactly once, without disposing the host scene. */
  dispose(): void;
}

// Neutral inspection swatches, not stored properties of the World. Keep the finite slot list
// explicit: rendering an unrecognized slot as arbitrary wood would conceal a broken provider.
const palette = {
  ground: "#9b9e76",
  water: "#39859b",
  stone: "#b5aa97",
  timber: "#966540",
} as const;
type Finish = keyof typeof palette;
const builtSlots = ["stone", "timber"] as const;
type BoundGroup = {
  readonly slot: Finish;
  readonly firstIndex: number;
  readonly indexCount: number;
};
interface Upload {
  readonly src: Buffers;
  readonly indices: Buffers["indices"];
  readonly groups: readonly BoundGroup[];
  readonly original?: Uint16Array;
}

/** Check sizes before iterating or allocating any GPU resource. Both hydrology and the
 * structures are bounded assets in this edition, not an unrestricted mesh importer. */
function admit(src: Buffers): void {
  const n = src.positions.length,
    i = src.indices.length;
  if (
    !n ||
    n % 3 ||
    n > 3 * 16_384 ||
    src.normals.length !== n ||
    !i ||
    i % 3 ||
    i > 3 * 16_384 ||
    !src.positions.every(Number.isFinite) ||
    !src.normals.every(Number.isFinite) ||
    src.indices.some((v) => v >= n / 3)
  )
    throw new RangeError("Invalid or oversized crossing render buffers");
}
/** Preserve native order for the single water sheet and all site terrain triangles. */
function plain(src: Buffers, slot: "ground" | "water"): Upload {
  admit(src);
  return {
    src,
    indices: src.indices,
    groups: [{ slot, firstIndex: 0, indexCount: src.indices.length }],
  };
}
/** Providers keep original indices ordered by physical part; only the render index stream may be permuted. */
function construction(src: GeometryBatch): Upload {
  admit(src);
  const packed = packMaterialSurfaces(src, builtSlots);
  return { src, indices: packed.indices, groups: packed.groups, original: packed.sourceFaces };
}

/** Project the five coldly reconstructed sources without making another river, flattening its banks,
 * or translating the bridge independently of its two approach seams. This does not certify movement.
 * @param scene - Host-owned right-handed metre scene.
 * @param crossing - Verified reconstruction from a committed journal prefix.
 * @param observe - Optional aggregate render operation; exporter errors cannot affect native ownership.
 * @returns One disposable mesh per semantic owner with a reversible native-face mapping. */
export function installCrossingRender(
  scene: Scene,
  crossing: Crossing,
  observe?: (phase: string) => Pick<OperationObservation, "finish">,
): CrossingRenderLease {
  const meshes: Mesh[] = [],
    tables: MultiMaterial[] = [],
    finishes = new Map<Finish, PBRMaterial>(),
    picks = new Map<
      CrossingRenderLayer,
      { readonly count: number; readonly original?: Uint16Array }
    >();
  let operation: Pick<OperationObservation, "finish"> | undefined,
    installed = false,
    triangles = 0;
  try {
    operation = observe?.("renderer.crossing.install");
  } catch {
    /* Observer cannot veto rendering. */
  }
  const dispose = () => {
    picks.clear(); // A released lease cannot retain index permutations or answer stale picks.
    for (const mesh of meshes.splice(0)) mesh.dispose(false, false);
    for (const table of tables.splice(0)) table.dispose(false, false);
    for (const finish of finishes.values()) finish.dispose(false, false);
    finishes.clear();
  };
  try {
    const { site, deck } = crossing;
    const { tile, water } = site;
    if (
      !scene.useRightHandedSystem ||
      [water.frame, deck.frame, site.west.frame, site.east.frame].some((f) => f !== tile.frame) ||
      tile.cell.x !== water.cell.x ||
      tile.cell.z !== water.cell.z
    )
      throw Error("Crossing render sources must share one right-handed frame and surface cell");
    // Do not retain a second generated mesh. Only the small packed index stream and its inverse
    // are new; all vertices, face winding, authored surface slots and exact seam heights survive.
    const landSlot = tile.geometry.surfaces[0];
    if (
      tile.geometry.surfaces.length !== 1 ||
      landSlot?.slot !== "ground" ||
      landSlot.firstIndex !== 0 ||
      landSlot.indexCount !== tile.geometry.indices.length
    )
      throw Error("Unknown crossing terrain material partition");
    const draws: Record<CrossingRenderLayer, Upload> = {
      land: plain(tile.geometry, "ground"),
      river: plain(water, "water"),
      west: construction(site.west.geometry),
      bridge: construction(deck.geometry),
      east: construction(site.east.geometry),
    };
    const finish = (slot: Finish) => {
      let m = finishes.get(slot);
      if (!m) {
        m = new PBRMaterial("crossing:" + slot, scene);
        finishes.set(slot, m);
        m.albedoColor = Color3.FromHexString(palette[slot]).toLinearSpace();
        m.roughness = slot === "water" ? 0.26 : slot === "timber" ? 0.84 : 0.93;
        m.metallic = 0;
      }
      return m;
    };
    const upload = (layer: CrossingRenderLayer) => {
      const draw = draws[layer],
        m = new Mesh("crossing:" + layer, scene);
      meshes.push(m); // Register before the first allocation that can throw.
      const vertices = new VertexData();
      vertices.positions = draw.src.positions;
      vertices.normals = draw.src.normals;
      vertices.indices = draw.indices;
      vertices.applyToMesh(m, false);
      m.sideOrientation = Material.CounterClockWiseSideOrientation;
      m.receiveShadows = true;
      if (layer === "land" || layer === "river") {
        // Nature publishes tile-local XZ but frame-local Y. Roads and deck are already in the
        // shared frame; applying the cell offset to those as well would disconnect their joins.
        m.position.set(tile.cell.x * surfaceCellMetres, 0, tile.cell.z * surfaceCellMetres);
      }
      const first = draw.groups[0];
      if (!first) throw Error("Missing crossing render partition");
      if (draw.groups.length === 1) m.material = finish(first.slot);
      else {
        const table = new MultiMaterial("crossing:" + layer + ":slots", scene);
        tables.push(table);
        m.material = table;
        m.releaseSubMeshes();
        for (const group of draw.groups) {
          const index = table.subMaterials.length;
          table.subMaterials.push(finish(group.slot));
          new SubMesh(
            index,
            0,
            m.getTotalVertices(),
            group.firstIndex,
            group.indexCount,
            m,
            m,
            false,
          ).setBoundingInfo(m.getBoundingInfo());
        }
      }
      const count = draw.indices.length / 3;
      picks.set(layer, { count, ...(draw.original ? { original: draw.original } : {}) });
      triangles += count;
      return m;
    };
    const result = {
      land: upload("land"),
      river: upload("river"),
      west: upload("west"),
      bridge: upload("bridge"),
      east: upload("east"),
    };
    installed = true;
    return {
      meshes: result,
      sourceFaceAt: (layer, face) => {
        const binding = picks.get(layer);
        return binding && Number.isSafeInteger(face) && face >= 0 && face < binding.count
          ? (binding.original?.[face] ?? face)
          : undefined;
      },
      dispose,
    };
  } finally {
    if (!installed) dispose();
    try {
      operation?.finish(installed ? "ok" : "error", installed ? "Installed" : "InstallFailed", {
        "scenurgy.renderer.triangles": triangles,
        "scenurgy.renderer.meshes": meshes.length,
      });
    } catch {
      /* A failing sink owns neither the buffers nor their release. */
    }
  }
}
