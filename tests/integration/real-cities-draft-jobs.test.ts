import { expect, it } from "vitest";
import { draftJobs, drawDraftJobs, type DraftOwner } from "../../asset-packs/real-cities/perm/kondratovo/area/draft-jobs";
import { Survey } from "../../asset-packs/real-cities/construction/observed-model";
import type { ArchiveBuilding, AreaTile } from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const building = (id: string): ArchiveBuilding => ({id, refs: [], parts: []});
const tile = (...buildings: ArchiveBuilding[]): AreaTile =>
  ({key:"15/21490/9903", available:true, sourceCount:buildings.length, buildings, streets:[]});

it("draws only the loaded and unreserved archive groups, in canonical order", async () => {
  const calls: string[] = [];
  const first = building("first"), second = building("second");
  const source: DraftOwner = {draw: (_survey, group, mode) => calls.push(group.id + ":" + mode)};
  const owners = new Map<string, DraftOwner>([
    ["first", {load: async () => () => calls.push("first:lazy")}],
    ["second", source],
    ["reviewed", source],
    ["unloaded", {load: async () => { throw new Error("Unloaded draft imported"); }}],
  ]);
  const jobs = draftJobs([tile(first, second, building("reviewed"), building("unknown"))], owners, new Set(["reviewed"]));
  expect(jobs.map(x => x.source)).toEqual([first, second]);
  await drawDraftJobs(jobs, new Survey("mid"), "panorama");
  expect(calls).toEqual(["first:lazy", "second:panorama"]);
});

it("rejects duplicated provisional source ownership instead of drawing twice", () => {
  const duplicate = building("draft");
  const owners = new Map<string, DraftOwner>([["draft",{draw: () => undefined}]]);
  expect(() => draftJobs([tile(duplicate), tile(duplicate)],owners,new Set())).toThrow("Duplicate Kondratovo draft source");
});
