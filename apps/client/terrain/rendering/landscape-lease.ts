import { Material } from "@babylonjs/core/Materials/material";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { VegetationTileBinding } from "@scenurgy/nature-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { ResidentFootprint } from "../../rendering/atmosphere/horizon";
import { flightCellCount } from "../generation/flight-window";
import type { LandscapeTile } from "../generation/landscape-wire";
import type { terrainInspector } from "./inspection";
import { clearOfEntrance } from "../generation/landscape-cave";
import { decodeTreeTile, installTreeTile } from "./tree-lease";
import { bindSoil } from "./soil-binding";
import type { FlightGrove } from "./flight-grove";
import type { FlightCover } from "./flight-cover";
import type { CoverEntry } from "./cover-plan";
import type { TreeGrowth } from "../generation/canopy-climate";
import type { TreeTileLease } from "./tree-lease";

// Rebased cell coordinates describe lower corners. The middle cell spans
// [0,W] on both horizontal axes, not [-W/2,W/2].
const half = Math.sqrt(flightCellCount) * surfaceCellMetres * 0.5;
export const landscapeFootprint: ResidentFootprint = {
  x: surfaceCellMetres * 0.5,
  z: surfaceCellMetres * 0.5,
  halfWidth: half,
  halfDepth: half,
};

/** Borrowed, range-wide display resources. A single range shares its two PBR materials. */
export interface LandscapeResources {
  readonly scene: Scene;
  readonly ground: PBRMaterial;
  readonly water: PBRMaterial;
  readonly inspection: ReturnType<typeof terrainInspector>;
  /** @param signal - Lifetime of this upload. @returns Next browser frame or cancellation. */
  paint(signal: AbortSignal): Promise<void>;
  /** @param name - Bounded diagnostic operation. @returns Parented timing observation. */
  observe(name: string): Pick<OperationObservation, "finish">;
}

/** @param host - Trusted scene and reusable materials. @param tile - Already decoded tight arrays.
 * @param expectation - Forest pin from independently prepared inputs, never the reply itself.
 * @param signal - Current detail job. @returns A hidden lease ready for atomic activation.
 * Partial allocation, rejected pins, missing shaders and retirement all return their resources. */
export async function uploadLandscape(
  host: LandscapeResources & { readonly grove?: FlightGrove; readonly understorey?: FlightCover },
  tile: LandscapeTile,
  expectation: VegetationTileBinding | undefined,
  signal: AbortSignal,
) {
  const meshes: Mesh[] = [];
  let trees: TreeTileLease | undefined;
  let growth: readonly TreeGrowth[] | undefined;
  let cover: readonly CoverEntry[] | undefined;
  const dispose = () => {
    for (const mesh of meshes.splice(0)) {
      host.inspection.layers.delete(mesh);
      mesh.dispose();
    }
    trees?.dispose();
  };
  let bytes = 0;
  /** @param geometry - One full bank or its clipped water. @param title - Surface attribution.
   * @param material - Borrowed material. @param colors - Optional linear RGBA stream.
   * @param areaM2 - Water XZ area measured by the transport decoder.
   * @returns The hidden mesh for any bank-specific attribute installation. */
  function install(
    geometry: Pick<LandscapeTile, "positions" | "normals"> & {
      readonly indices: Uint16Array | Uint32Array;
    },
    title: string,
    material: PBRMaterial,
    colors?: Float32Array,
    areaM2?: number,
  ) {
    const mesh = new Mesh(["flight", title, tile.cell.x, tile.cell.z].join(":"), host.scene);
    meshes.push(mesh);
    mesh.setEnabled(false);
    const data = new VertexData();
    data.positions = geometry.positions;
    data.normals = geometry.normals;
    data.indices = geometry.indices;
    if (colors) data.colors = colors;
    data.applyToMesh(mesh, false);
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.material = material;
    // Only open ground receives forest shade. A projected crown cannot
    // establish light paths into a cave or through the water surface.
    mesh.receiveShadows = geometry === tile;
    bytes +=
      geometry.indices.byteLength +
      geometry.positions.byteLength +
      geometry.normals.byteLength +
      (colors?.byteLength ?? 0);
    host.inspection.layers.set(mesh, {
      title,
      material: material.name,
      cell: tile.cell,
      ...(areaM2 !== undefined && { areaM2 }),
      ...(geometry === tile.cave && { surfaces: tile.cave.surfaces }),
    });
    return mesh;
  }
  try {
    signal.throwIfAborted();
    const cave = tile.cave;
    // Validate the forest namespace and the surviving entrance mask before any
    // Babylon allocation. A coherent foreign stand must not stage even its bank.
    const checked = expectation && decodeTreeTile(tile.forest, expectation);
    if (checked) {
      if (checked.owner.x !== tile.cell.x || checked.owner.z !== tile.cell.z)
        throw Error("Foreign forest owner");
      if (cave && checked.candidates.some((t) => !clearOfEntrance(cave.site, tile.cell, t)))
        throw Error("Vegetation over landscape entrance");
    } else if (tile.forest !== null) throw Error("Unexpected landscape vegetation");
    // One worker result per animation frame. Compiling a material before the whole window
    // is ready cannot expose an isolated island or replace the last valid inspector.
    await host.paint(signal);
    signal.throwIfAborted();
    const signed = host.grove && !host.grove.retained(tile.cell) ? host.grove : undefined;
    if (signed ? !expectation || !tile.growth : tile.growth !== undefined)
      throw Error("Unexpected signed vegetation");
    const plants = signed && host.understorey;
    if (plants ? !tile.cover : tile.cover !== undefined)
      throw Error("Unexpected signed ground cover");
    const climate = tile.soil;
    if (!!climate !== !!plants) throw Error("Unexpected signed soil");
    const bank = install(tile, "Terrain surface", plants?.ground ?? host.ground, tile.colors);
    if (climate) {
      bindSoil(bank, climate);
      // Charge both the tight CPU copy and one device attribute. Shared
      // program and uniforms fall within the existing cover pool allowance.
      bytes += 2 * climate.byteLength;
    }
    if (cave) install(cave, "Cave", host.ground, cave.colors);
    if (tile.water) install(tile.water, "Surface water", host.water, undefined, tile.water.areaM2);
    if (checked) {
      if (signed) {
        growth = await signed.stage(checked, tile.growth, signal);
        // >=22 out of 25 owners use this pool. Fixed range share covers
        // paired prototype arrays, slot indexes and both instance banks.
        bytes += (signed.quality === "compact" ? 48 : 92) * 1024 + growth.length * 512;
        if (plants) {
          cover = await plants.stage(tile, checked, signal);
          // As for the canopy, every window has at least 22 signed cells.
          // Share both prototype banks, labels and shader data. Charge
          // detached identity, both matrix/tint arrays and local grouping
          // separately for each real admitted root. Never retain a ledger.
          bytes += (plants.quality === "compact" ? 12 : 32) * 1024 + cover.length * 640;
        }
      } else {
        trees = installTreeTile(host.scene, tile.forest, expectation, {
          originCell: tile.cell,
          horizon: landscapeFootprint,
          observe: (name) => host.observe(name),
        });
        // Include both thin matrices plus a conservative charge for two prototype meshes
        // and the detached feature table. Native driver / shader overhead is measured separately.
        bytes += trees.drawMeshes * 8192 + trees.instanceCount * (2 * 16 * 4 + 512);
      }
    }
    const deadline = performance.now() + 12000;
    while (meshes.some((mesh) => !mesh.isReady(true)) || (trees && !trees.isReady())) {
      if (performance.now() >= deadline) throw Error("Landscape shader unavailable");
      await host.paint(signal);
      signal.throwIfAborted();
    }
    const cell = tile.cell;
    return {
      bytes,
      value: {
        cell,
        trees,
        ...(growth && { growth }),
        ...(cover && { cover }),
        triangles: (tile.indices.length + (cave?.indices.length ?? 0)) / 3,
        caveTriangles: (cave?.indices.length ?? 0) / 3,
        waterTriangles: (tile.water?.indices.length ?? 0) / 3,
        /** @param origin - Nearby signed frame address. Rebase only complete meshes, not vertices. */
        show(origin: SurfaceCell) {
          for (const mesh of meshes) {
            mesh.position.set(
              (cell.x - origin.x) * surfaceCellMetres,
              0,
              (cell.z - origin.z) * surfaceCellMetres,
            );
            mesh.setEnabled(true);
          }
          trees?.rebase(origin);
          trees?.setEnabled(true);
        },
        dispose,
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
export type LandscapeLease = Awaited<ReturnType<typeof uploadLandscape>>["value"];
