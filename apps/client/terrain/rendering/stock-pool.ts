import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { treeCovered, treeCutoff } from "@scenurgy/nature-pack/trees";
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
import type { SurfaceCell, Vec2 } from "@scenurgy/contracts";
import type { TreeDetail } from "@scenurgy/nature-pack/landscape";
import { WindowHorizon } from "../../rendering/atmosphere/horizon";
import { surfaceAtFace } from "../../rendering/preview-surfaces";
import type { FlightStock, StockDraw } from "./stock-groups";
import { landscapeFootprint } from "./landscape-lease";

const W = surfaceCellMetres;
type Level = FlightStock["batches"][number];
type Bank = Map<Level, Mesh>;
const zero = { x: 0, z: 0 };

/** @param mesh - One hidden, exclusively owned prototype. @param level -
 * Verified fixed stock and buffers, not a per-instance vertex expansion.
 * @param material - The range's one shared PBR finish. */
function bind(mesh: Mesh, level: Level, material: PBRMaterial) {
  const v = new VertexData(),
    g = level.g;
  if (!g.colors) throw Error("Unshaded stock");
  v.positions = g.positions;
  v.normals = g.normals;
  v.colors = g.colors;
  if (g.mapping.kind === "uv0") v.uvs = g.mapping.uv;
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

/** Mechanics stay separate from family rules. In particular filtering
 * a trunk and testing a grass patch have no common gameplay semantics. */
interface Projection<
  Name extends string,
  Stock extends FlightStock,
  Tile,
  Entry,
  Identity extends { key: string },
> {
  readonly name: string;
  readonly finest: TreeDetail;
  readonly cap: number;
  family(stock: Stock): Name;
  finish(material: PBRMaterial): void;
  groups(
    centre: SurfaceCell,
    eye: Vec2,
    tiles: readonly Tile[],
    stock: ReadonlyMap<Name, Stock>,
    finest: TreeDetail,
  ): readonly StockDraw<Entry, Stock>[];
  matrices(
    centre: SurfaceCell,
    sites: readonly Entry[],
  ): { matrices: Float32Array; tints: Float32Array };
  identify(entry: Entry, origin: SurfaceCell): Identity;
}

/** @param scene - Borrowed flight scene. @param profile - Explicit signed
 * family and quality. @returns Two fixed, independent banks. Handoff writes
 * only the hidden bank. The current table stays pickable when another
 * tile, material or upload refuses. Only a complete window can swap. */
export function stockPool<
  Name extends string,
  Stock extends FlightStock,
  Tile,
  Entry,
  Identity extends { key: string },
>(scene: Scene, profile: Projection<Name, Stock, Tile, Entry, Identity>) {
  const { finest } = profile;
  const stocks = new Map<Name, Stock>();
  type Draw = StockDraw<Entry, Stock>;
  let front: Bank = new Map(),
    back: Bank = new Map();
  let live = new Map<AbstractMesh, Draw>(),
    waiting: Map<AbstractMesh, Draw> | undefined;
  // Plain profiles retain their one shared material. Textured profiles
  // own one atlas per stock, shared by both banks and every LOD.
  const finishes = new Map<string, PBRMaterial>();
  let disposed = false;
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
        throw Error("Stock origin outside display precision envelope");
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
      for (const group of live.values()) {
        const entry = group.sites[index];
        if (entry) return profile.identify(entry, display).key;
      }
      return undefined;
    },
    owns,
    inspect(mesh: AbstractMesh, face: number, index: number, uv?: Vec2) {
      if (!owns(mesh) || !Number.isInteger(index)) return;
      const group = live.get(mesh),
        entry = group?.sites[index];
      if (!group || !entry) return;
      const surface = surfaceAtFace(group.level.g.surfaces, face);
      const slot = surface && group.stock.parts.get(surface.slot);
      if (!slot) return;
      if (
        "atlas" in group.stock &&
        slot.optical.kind === "transmissive" &&
        (!uv || !treeCovered(group.stock.atlas, uv[0], uv[1]))
      )
        return;
      return {
        ...profile.identify(entry, display),
        part: slot.part,
        material: parseLocalId(slot.appearance.split(":")[1], "/stock/material"),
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
      for (const finish of finishes.values()) finish.dispose(false, true);
      finishes.clear();
      instances = triangles = 0;
    },
  };
  const admit = (centre: SurfaceCell, eye: Vec2, stands: readonly Tile[]) => {
    waiting = undefined;
    if (stale()) return false;
    try {
      const groups = profile.groups(centre, eye, stands, stocks, finest);
      const queued = new Map<AbstractMesh, Draw>();
      let total = 0;
      for (const group of groups) {
        const mesh = back.get(group.level);
        if (!mesh || mesh.isEnabled() || !mesh.isReady(true, true)) return false;
        const { matrices, tints } = profile.matrices(centre, group.sites);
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
      if (total > profile.cap) return false;
      prepared = { ...centre };
      waiting = queued;
      return true;
    } catch {
      return false;
    }
  };
  return {
    lease,
    has: (family: Name) => stocks.has(family),
    /** @param stock - Trusted, decoded stock. @param paint - One repaint fence before upload.
     * @param signal - Issuing owner. Reserve a family just once, even after long travel. */
    async install(
      stock: Stock,
      paint: (signal: AbortSignal) => Promise<void>,
      signal: AbortSignal,
    ) {
      signal.throwIfAborted();
      if (
        stale() ||
        stock.finest !== finest ||
        stocks.has(profile.family(stock)) ||
        !scene.getEngine().getCaps().instancedArrays
      )
        throw Error("Invalid stock installation");
      const created: Mesh[] = [];
      const atlas = "atlas" in stock ? stock.atlas : undefined;
      const finishKey = atlas ? profile.family(stock) : "";
      let material = finishes.get(finishKey);
      try {
        await paint(signal);
        signal.throwIfAborted();
        if (stale()) throw Error("Retired stock range");
        if (!material) {
          material = new PBRMaterial(profile.name, scene);
          material.albedoColor = Color3.White();
          material.metallic = 0;
          material.roughness = 0.91;
          new WindowHorizon(material, () => landscapeFootprint);
          if (atlas) {
            const albedo = RawTexture.CreateRGBATexture(
              atlas.pixels,
              atlas.side,
              atlas.side,
              scene,
              true,
              false,
              Texture.TRILINEAR_SAMPLINGMODE,
            );
            material.albedoTexture = albedo;
            albedo.gammaSpace = true;
            albedo.hasAlpha = true;
            albedo.wrapU = Texture.WRAP_ADDRESSMODE;
            albedo.wrapV = Texture.CLAMP_ADDRESSMODE;
            material.useAlphaFromAlbedoTexture = true;
            material.transparencyMode = Material.MATERIAL_ALPHATEST;
            material.alphaCutOff = treeCutoff;
            material.backFaceCulling = false;
            material.twoSidedLighting = true;
          } else profile.finish(material);
        }
        for (const level of stock.batches)
          for (const bank of [front, back]) {
            const mesh = new Mesh(
              [profile.name, profile.family(stock), level.level, bank === front ? 0 : 1].join(":"),
              scene,
            );
            created.push(mesh);
            bank.set(level, mesh);
            mesh.setEnabled(false);
            bind(mesh, level, material);
          }
        const deadline = performance.now() + 12000;
        while (created.some((m) => !m.isReady(true, true))) {
          if (stale() || performance.now() >= deadline) throw Error("Stock shader unavailable");
          await paint(signal);
          signal.throwIfAborted();
        }
        finishes.set(finishKey, material);
        stocks.set(profile.family(stock), stock);
      } catch (error) {
        for (const mesh of created) mesh.dispose();
        if (!finishes.has(finishKey)) material?.dispose(false, true);
        for (const bank of [front, back]) for (const level of stock.batches) bank.delete(level);
        throw error;
      }
    },
    admit,
    /** Swap the exact group table alongside the visible bank. */
    present() {
      if (!waiting || stale()) throw Error("Missing stock staging");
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
