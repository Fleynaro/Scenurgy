import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import { prepareCover, readCover } from "@scenurgy/nature-pack/landscape";
import type { CoverForm } from "@scenurgy/nature-pack/landscape";
import type { VegetationTile } from "@scenurgy/nature-pack";
import type { LandscapeTile } from "../generation/landscape-wire";
import type { CoverWork } from "../generation/stock-wire";
import { coverBudget, decodeCover } from "../generation/stock-work";
import { stockPool } from "./stock-pool";
import { landscapeFootprint } from "./landscape-lease";
import { WindowHorizon } from "../../rendering/atmosphere/horizon";
import { SoilFinish } from "./soil-finish";
import type { CanopyQuality, StockHost } from "./flight-grove";
import { groupCover, coverMatrices, compactCoverTriangles, fullCoverTriangles } from "./cover-plan";

const W = surfaceCellMetres;

/** @param host - Installed signed source and shared compute pool. @param quality -
 * Presentation budget, not a change to accepted roots. @returns A separate
 * opaque PBR pool. Ground detail is neither a tree depth caster nor an
 * authority for support or obstruction. */
export function flightCover(host: StockHost, quality: CanopyQuality) {
  const finest = quality === "compact" ? 2 : 0;
  const pool = stockPool(host.scene, {
    name: "flight-cover",
    finest,
    cap: finest === 2 ? compactCoverTriangles : fullCoverTriangles,
    groups: groupCover,
    matrices: coverMatrices,
    family: (stock) => stock.form,
    finish(material) {
      material.roughness = 0.95;
    },
    identify({ cell, site }, display) {
      const position: Vec3 = [
        (cell.x - display.x) * W + site.x,
        site.heightMm / 1000,
        (cell.z - display.z) * W + site.z,
      ];
      return { key: site.key, position, cell, form: site.form, face: site.face };
    },
  });
  const { catalog, seed, pin } = host.source,
    recipe = host.landscape.coverRecipe;
  const load = async (form: CoverForm, signal: AbortSignal) => {
    if (pool.has(form)) return;
    signal.throwIfAborted();
    const prepared = await prepareCover(form, catalog);
    signal.throwIfAborted();
    const input: CoverWork = {
      kind: "terrain.ground-stock",
      version: 1,
      form,
      finest,
      seed,
      pin,
      catalog,
      recipe,
      stock: prepared.digest,
      trace: host.trace,
    };
    const stock = await host.compute.submit({
      key: ["cover", recipe, prepared.digest, finest].join("/"),
      priority: 10,
      input,
      signal,
      reserveBytes: coverBudget(finest),
      decode: (value) => decodeCover(value, input, prepared),
      observe: () => host.observe("terrain.flight.ground-stock.dispatch"),
    });
    await pool.install(stock, host.paint, signal);
  };
  const ground = new PBRMaterial("upland-soil", host.scene);
  ground.albedoColor = Color3.White();
  ground.metallic = 0;
  ground.roughness = 0.94;
  new WindowHorizon(ground, () => landscapeFootprint);
  const soil = new SoilFinish(ground, quality === "compact");
  return {
    ...pool,
    quality,
    ground,
    /** @param cell - Newly installed centre. @returns Displayed stock.
     * Do not move the optical frame on request, load or admission failure. */
    present(cell: SurfaceCell) {
      const current = pool.present();
      soil.frame.move([cell.x * W, cell.z * W]);
      return current;
    },
    /** Retire the presentation along with both understorey banks. */
    dispose() {
      pool.lease.dispose();
      ground.dispose();
    },
    /** @param tile - Checked physical surface buffers. @param forest -
     * Actual surviving owners. @param signal - Same staging lifetime.
     * @returns Local entries detached from all wire buffers. */
    async stage(tile: LandscapeTile, forest: VegetationTile, signal: AbortSignal) {
      signal.throwIfAborted();
      const { cell, positions, indices, cave, water } = tile;
      const sites = readCover(
        tile.cover,
        host.landscape.landscape,
        { cell, positions, indices, forest, ...(cave && { cave }), ...(water && { water }) },
        (name) => host.observe(name),
      );
      for (const family of new Set(sites.map((s) => s.form))) await load(family, signal);
      return sites.map((site) => ({ site, cell: tile.cell }));
    },
  };
}
export type FlightCover = ReturnType<typeof flightCover>;
