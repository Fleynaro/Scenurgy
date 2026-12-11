import type { GenerationPack } from "@scenurgy/generation/planning";
export const portalsModule = Object.freeze({
  id: "nature:portals",
  load: () => import("./specialists/portals/generation"),
});
export const elevationModule = Object.freeze({
  id: "nature:elevation",
  load: () => import("./specialists/elevation/terrain-generation"),
});

/** Lazy trusted registration. Importing the manifest never constructs a model or opens a World. */
export default {
  id: "nature",
  specialists: [portalsModule, elevationModule],
  async layouts() {
    const [portal, elevation, design] = await Promise.all([
      portalsModule.load(),
      elevationModule.load(),
      import("./specialists/elevation/terrain-design"),
    ]);
    const [caves, surface] = await Promise.all([
      portal.installedTerrainPortals(),
      design.installedTerrain(),
    ]);
    return [
      { catalog: caves.catalog, open: portal.terrainPortalGeneration },
      { catalog: surface.catalog, open: elevation.terrainGeneration },
    ];
  },
  inspect: async (metadata, setting) => (await import("./inspection")).inspect(metadata, setting),
} satisfies GenerationPack;
