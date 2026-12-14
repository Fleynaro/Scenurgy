import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { fixed, LevelAssembly, scopedLevelId } from "../../shared/assembly";
import { terminalKey } from "./terminal-identity";

export { fixed };

/** Model-wide caps include the *intact* geometry, never just the inspection
 * subset. The presentation cap is separate from any individual room budget. */
export const palaceBudget = {
  maxTriangles: 850000,
  maxBytes: 64 * 1024 * 1024,
  maxRecords: 131072,
  maxDraws: 4096,
};

/** Stable namespace for the historical palace recipe and its scoped terminal IDs. */
export const scoped = (id: string, local: string) => scopedLevelId(id, local, "/theed-palace");

/** @param draw - One complete batch. @returns The unchanged batch, no batch,
 * or a clipped index partition. A Levels draw may contain both the ceiling
 * AND the window wall; hiding a material wholesale would erase both. */
function survey(draw: GalleryMesh): GalleryMesh | undefined {
  if (
    draw.part === "hangar.hangar.roof" ||
    draw.part === "core.hall.roof" ||
    draw.part.endsWith(".palace.roof")
  )
    return;
  if (!draw.part.startsWith("walk.") || !draw.surfaces) return draw;
  const keep = draw.surfaces.filter((s) => !/[.](ceiling|grid|lamp)(?:[.]|$)/u.test(s.part));
  if (keep.length === draw.surfaces.length) return draw;
  if (!keep.length) return;
  const indices = draw.indices.slice(
    0,
    keep.reduce((n, r) => n + r.indexCount, 0),
  );
  let offset = 0;
  const surfaces = keep.map((r) => {
    indices.set(draw.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), offset);
    const firstIndex = offset;
    offset += r.indexCount;
    return { ...r, firstIndex };
  });
  return { ...draw, indices, surfaces };
}

/** Preserve the existing Theed recipe and its selection of survey cuts. */
export class PalaceAssembly extends LevelAssembly {
  constructor() {
    super({
      label: "Palace",
      path: "/theed-palace",
      budget: palaceBudget,
      fixedReason: terminalKey("fixed"),
      survey,
    });
  }
}
