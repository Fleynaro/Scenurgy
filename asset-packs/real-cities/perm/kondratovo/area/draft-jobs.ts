import type { Survey } from "../../../construction/observed-model";
import type { ArchiveBuilding, AreaTile } from "./types";
import {roughOwner,type RoughProfile} from "../construction/rough-owner";

/** Drafts are deliberately independent of the reviewed address registry. The original source
 * group remains the authority for plan position; this interface permits using that packet
 * directly instead of copying the same footprint into every generated owner module. */
export type DraftMode = "archive" | "panorama";
export type DraftSourceDraw = (survey: Survey, source: ArchiveBuilding, mode: DraftMode) => unknown;
export type DraftPlace = (survey: Survey, mode: DraftMode) => unknown;
/** Existing evidence retains its native drawer. Unreviewed legacy modules may
 * opt in from the actual source packet or retain their authored coarse palette
 * by loading the same owner's base mode. Archive comparison never opts in. */
type BaseOwner = {readonly profile?: RoughProfile|undefined} | {readonly load:()=>Promise<DraftPlace>};
export type DraftOwner = (
  | { readonly draw: DraftSourceDraw }
  | { readonly load: () => Promise<DraftPlace> }) & {readonly base?: BaseOwner};

/** @param tiles Selected source tiles, or the already loaded physical game-cell payload.
 * @param owners Draft registry indexed by stable source-group ID.
 * @param reserved Exact IDs with pre-existing authored owners; never replace any of those.
 * @returns One draft draw job per actual canonical source record, in packet order. */
export function draftJobs(
  tiles: readonly AreaTile[],
  owners: ReadonlyMap<string, DraftOwner>,
  reserved: ReadonlySet<string>,
) {
  const jobs: { source: ArchiveBuilding; owner: DraftOwner }[] = [], seen = new Set<string>();
  for (const tile of tiles) for (const source of tile.buildings) {
    const owner = owners.get(source.id);
    if (!owner || reserved.has(source.id)) continue;
    if (seen.has(source.id)) throw new Error("Duplicate Kondratovo draft source: " + source.id);
    seen.add(source.id);
    jobs.push({ source, owner });
  }
  return jobs;
}

/** @param jobs Source jobs for this physical window only.
 * @param survey Active LOD survey.
 * @param mode Display policy for archive vs. provisional exterior.
 * @returns Once lazy modules resolve and have drawn in a deterministic order. */
export async function drawDraftJobs(
  jobs: ReturnType<typeof draftJobs>,
  survey: Survey,
  mode: DraftMode,
): Promise<void> {
  const draws = await Promise.all(jobs.map(async ({source, owner}) => {
    const base=owner.base;
    if(mode==="panorama"&&base){
      if("load" in base){const place=await base.load();return ()=>place(survey,mode);}
      return ()=>roughOwner(source,base.profile,source.refs[0]).placeBase(survey);
    }
    if ("draw" in owner) return () => owner.draw(survey, source, mode);
    const place = await owner.load();
    return () => place(survey, mode);
  }));
  for (const draw of draws) draw();
}
