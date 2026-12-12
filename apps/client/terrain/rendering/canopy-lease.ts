import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { isSurfaceCell, parseLocalId, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec2, Vec3 } from "@scenurgy/contracts";
import type { TreeDetail, TreeSpecies } from "@scenurgy/nature-pack/landscape";
import { WindowHorizon } from "../../rendering/atmosphere/horizon";
import { surfaceAtFace } from "../../rendering/preview-surfaces";
import type { CanopyStock } from "../generation/canopy-work";
import { CanopyFinish } from "./canopy-finish";
import {
  groupCanopy,
  treeMatrices,
  maturity,
  compactCanopyTriangles,
  fullCanopyTriangles,
} from "./canopy-plan";
import type { Stand, TreeGroup } from "./canopy-plan";
import type { TreeTileLease } from "./tree-lease";
import { landscapeFootprint } from "./landscape-lease";

const W = surfaceCellMetres;
type Level = TreeGroup["level"];
type Bank = Map<Level, Mesh>;
const zero = { x: 0, z: 0 };

/** @param mesh - One hidden, exclusively owned prototype. @param level -
 * Verified fixed stock and buffers, not a per-tree vertex expansion.
 * @param material - The range's one shared PBR finish. */
function bind(mesh: Mesh, level: Level, material: PBRMaterial) {
  const v = new VertexData(),
    g = level.g;
  if (!g.colors) throw Error("Unshaded canopy");
  v.positions = g.positions;
  v.normals = g.normals;
  v.colors = g.colors;
  v.indices = g.indices;
  // Do not share a Babylon Geometry between independent instance banks:
  // thinInstanceSetBuffer also installs the four world vertex attributes
  // on that Geometry. A clone could overwrite its still-visible sibling.
  v.applyToMesh(mesh, false);
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  mesh.material = material;
  mesh.isPickable = true;
  mesh.thinInstanceEnablePicking = true;
  // A disabled neutral instance primes the *actual* colour + matrix shader
  // variant before the window is allowed to replace any visible owner.
  mesh.thinInstanceSetBuffer(
    "matrix",
    Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
    16,
    true,
  );
  mesh.thinInstanceSetBuffer("color", Float32Array.of(1, 1, 1, 1), 4, true);
}

/** @param scene - Borrowed flight scene. @param finest - Host's detail floor.
 * @returns A fixed pool of at most two banks of nine draws. A terrain
 * handoff binds only the back bank. The previous bank remains live and
 * pickable if a later owner, matrix array or shader fails preflight. */
export function canopyPool(scene: Scene, finest: TreeDetail) {
  const stocks = new Map<TreeSpecies, CanopyStock>();
  let front: Bank = new Map(),
    back: Bank = new Map();
  let live = new Map<AbstractMesh, TreeGroup>(),
    waiting: Map<AbstractMesh, TreeGroup> | undefined;
  let material: PBRMaterial | undefined,
    disposed = false;
  let current: SurfaceCell = zero,
    display: SurfaceCell = zero,
    prepared: SurfaceCell = zero;
  let enabled = false,
    triangles = 0,
    instances = 0;
  const stale = () => disposed || scene.isDisposed;
  const active = () =>
    [...live.keys()].filter((m): m is Mesh => m instanceof Mesh && m.isEnabled());
  const owns = (mesh: AbstractMesh) => !stale() && enabled && mesh.isEnabled() && live.has(mesh);
  const lease = {
    get instanceCount() {
      return instances;
    },
    get triangles() {
      return triangles;
    },
    get drawMeshes() {
      return live.size;
    },
    activeMeshes: active,
    isReady() {
      return !stale() && [...front.values(), ...back.values()].every((m) => m.isReady(true, true));
    },
    rebase(next: SurfaceCell) {
      if (disposed) return;
      if (
        !isSurfaceCell(next) ||
        Math.abs(current.x - next.x) > 128 ||
        Math.abs(current.z - next.z) > 128
      )
        throw Error("Tree origin outside display precision envelope");
      display = { ...next };
      for (const m of live.keys()) {
        m.position.set((current.x - next.x) * W, 0, (current.z - next.z) * W);
        m.computeWorldMatrix(true);
      }
    },
    setEnabled(value: boolean) {
      if (disposed) return;
      enabled = value;
      for (const mesh of live.keys()) mesh.setEnabled(value);
    },
    keyAt(index: number) {
      // Thin indices are batch-local. A naked index is unambiguous only in
      // a single-stock stand. Multi-stock inspection always supplies a mesh.
      if (live.size !== 1 || !Number.isInteger(index)) return;
      for (const group of live.values()) return group.sites[index]?.site.key;
      return undefined;
    },
    owns,
    inspect(mesh: AbstractMesh, face: number, index: number) {
      if (!owns(mesh) || !Number.isInteger(index)) return;
      const group = live.get(mesh),
        entry = group?.sites[index];
      if (!group || !entry) return;
      const surface = surfaceAtFace(group.level.g.surfaces, face);
      const slot = surface && group.stock.parts.get(surface.slot);
      if (!slot) return;
      const { site, species, vigour } = entry;
      const position: Vec3 = [
        site.xM - display.x * W,
        site.heightMm / 1000,
        site.zM - display.z * W,
      ];
      const cell = { x: Math.floor(site.xM / W), z: Math.floor(site.zM / W) };
      return {
        key: site.key,
        position,
        cell,
        part: slot.part,
        material: parseLocalId(slot.appearance.split(":")[1], "/tree/material"),
        growth: { species, vigour, maturity: maturity(entry) },
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      live.clear();
      waiting = undefined;
      stocks.clear();
      for (const bank of [front, back]) {
        for (const mesh of bank.values()) mesh.dispose();
        bank.clear();
      }
      material?.dispose();
      instances = triangles = 0;
    },
  } satisfies TreeTileLease;
  const admit = (centre: SurfaceCell, eye: Vec2, stands: readonly Stand[]) => {
    waiting = undefined;
    if (stale()) return false;
    try {
      const groups = groupCanopy(centre, eye, stands, stocks, finest);
      const queued = new Map<AbstractMesh, TreeGroup>();
      let total = 0;
      for (const group of groups) {
        const mesh = back.get(group.level);
        if (!mesh || mesh.isEnabled() || !mesh.isReady(true, true)) return false;
        const { matrices, tints } = treeMatrices(centre, group.sites);
        // Replace with tight buffers. Babylon's picking cache traverses its
        // cached matrix list, not a truncated active count. Replacing it here
        // also removes retired identities when a returning stand is smaller.
        mesh.position.setAll(0);
        mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
        mesh.thinInstanceSetBuffer("color", tints, 4, true);
        mesh.computeWorldMatrix(true);
        if (
          mesh.thinInstanceCount !== group.sites.length ||
          mesh.getTotalIndices() !== group.level.triangles * 3
        )
          return false;
        total += mesh.thinInstanceCount * group.level.triangles;
        queued.set(mesh, group);
      }
      if (total > (finest === 2 ? compactCanopyTriangles : fullCanopyTriangles)) return false;
      prepared = { ...centre };
      waiting = queued;
      return true;
    } catch {
      return false;
    }
  };
  return {
    lease,
    has: (species: TreeSpecies) => stocks.has(species),
    /** @param stock - Trusted, decoded stock. @param paint - One repaint fence before upload.
     * @param signal - Issuing owner. Reserve a family just once, even after long travel. */
    async install(
      stock: CanopyStock,
      paint: (signal: AbortSignal) => Promise<void>,
      signal: AbortSignal,
    ) {
      signal.throwIfAborted();
      if (
        stale() ||
        stock.finest !== finest ||
        stocks.has(stock.species) ||
        !scene.getEngine().getCaps().instancedArrays
      )
        throw Error("Invalid stock installation");
      const created: Mesh[] = [];
      try {
        await paint(signal);
        signal.throwIfAborted();
        if (stale()) throw Error("Retired tree range");
        if (!material) {
          material = new PBRMaterial("flight-tree", scene);
          material.albedoColor = Color3.White();
          material.metallic = 0;
          material.roughness = 0.91;
          new WindowHorizon(material, () => landscapeFootprint);
          new CanopyFinish(material);
        }
        for (const level of stock.batches)
          for (const bank of [front, back]) {
            const mesh = new Mesh(
              ["flight-tree", stock.species, level.level, bank === front ? 0 : 1].join(":"),
              scene,
            );
            created.push(mesh);
            bank.set(level, mesh);
            mesh.setEnabled(false);
            bind(mesh, level, material);
          }
        const deadline = performance.now() + 12000;
        while (created.some((m) => !m.isReady(true, true))) {
          if (stale() || performance.now() >= deadline) throw Error("Tree shader unavailable");
          await paint(signal);
          signal.throwIfAborted();
        }
        stocks.set(stock.species, stock);
      } catch (error) {
        for (const mesh of created) mesh.dispose();
        for (const bank of [front, back]) for (const level of stock.batches) bank.delete(level);
        throw error;
      }
    },
    admit,
    /** Swap the exact group table alongside the visible bank. */
    present() {
      if (!waiting || stale()) throw Error("Missing forest staging");
      lease.setEnabled(false);
      [front, back] = [back, front];
      current = display = prepared;
      live = waiting;
      waiting = undefined;
      triangles = instances = 0;
      for (const [mesh, group] of live) {
        if (mesh instanceof Mesh) {
          instances += mesh.thinInstanceCount;
          triangles += mesh.thinInstanceCount * group.level.triangles;
        }
      }
      lease.setEnabled(true);
      return lease;
    },
  };
}
export type CanopyPool = ReturnType<typeof canopyPool>;
