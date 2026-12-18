import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import catalog from "../../asset-packs/real-cities/gallery";
import { streetParking } from "../../asset-packs/real-cities/perm/kondratovo/parking";

const cases = [
  ["x2-z2", "kondratovo.ne.street.speedTable."],
  ["x2-z1", "kondratovo.ne.turnFrontage."],
  ["x0-z-2", "sc.square3319938995."],
  ["x2-z-4", "kondratovo.numberEight.streetBifurcatedTree."],
  ["x2-z-3", "kondratovo.numberEight.gardenDome."],
  ["x-2-z-2", "sadovoe.eastParking."],
  ["x0-z-3", "sc.bay645728.gravel"],
  ["x-3-z-2", "sadovoe.west."],
  ["x-2-z1", "nw.sports."],
  ["x-2-z-3", "sadovoe.southBend3689585."],
] as const;
const streetSeam = ["x0-z0", "x0-z1"] as const;
const paintSeam = ["x-3-z0", "x-3-z1"] as const;
const vergeCells = [...paintSeam,"x-2-z0","x-2-z1"] as const;
const eastCrossingCells = ["x4-z-4","x4-z-5"] as const;
const neEdgeCells = ["x2-z1","x2-z2","x3-z-1","x3-z0"] as const;
const scLaneCells = ["x0-z-3","x1-z-3"] as const;
const landscapeCells = ["x-3-z-2","x-2-z-2"] as const;
const bankCells = ["x3-z-4","x3-z-5",...eastCrossingCells] as const;
const fourCourtCells = ["x0-z-1","x1-z-1"] as const;
const scWestCells = ["x-1-z-3","x-1-z-4","x0-z-3","x0-z-4"] as const;
const eightFrontCells = ["x-1-z0","x-1-z1","x-1-z2","x0-z0","x0-z1","x0-z2"] as const;
const eightWestCells = ["x0-z1","x0-z2"] as const;
const nwPlayCells = ["x-1-z-1","x-2-z-1"] as const;
const indexedParts = new WeakMap<GalleryModel, string[]>();
function parts(model: GalleryModel, prefix: string) {
  let index = indexedParts.get(model);
  if (!index) {
    index = [...new Set(model.meshes.flatMap(m => (m.surfaces ?? []).map(s => s.part)))].sort();
    indexedParts.set(model, index);
  }
  return index.filter(part => part.startsWith(prefix));
}

it("registers the observed streetscape in Models and exactly one game cell per feature", async () => {
  const card = catalog.find(c => c.id === "perm-kondratovo-karl-marx")!;
  const values = { ...card.presets[0]!.values, heightMode: "panorama", lod: "mid" };
  expect(catalog.filter(c => c.id === "perm-kondratovo-sc-square-3319938995")).toHaveLength(1);
  expect(catalog.filter(c => c.id.startsWith("perm-kondratovo-sportground-"))).toHaveLength(4);
  expect(catalog.filter(c => c.id.startsWith("perm-kondratovo-public-play-"))).toHaveLength(2);
  const parking = streetParking.slots.filter(p => p.id.startsWith("sadovoe-east-observed-"));
  expect(parking).toHaveLength(8);
  expect(parking.every(p => "autoPlace" in p && p.autoPlace === false)).toBe(true);
  vi.stubGlobal("fetch", async (raw: string) => {
    const name = decodeURIComponent(new URL(raw, "http://localhost").pathname).split("/").at(-1)!;
    if (![...cases.map(([key])=>key),...streetSeam,...vergeCells,...bankCells,...neEdgeCells,...scLaneCells,...landscapeCells,...fourCourtCells,...scWestCells,...nwPlayCells,...eightWestCells,...eightFrontCells,"x-3-z-1","x3-z1","x3-z2"].some(key => key + ".json" === name)) throw Error("Unexpected game cell " + name);
    return Response.json(JSON.parse(readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/" + name, "utf8")));
  });
  // Several independent ownership assertions inspect the same immutable output.
  // Cache only within this test and keep diagnostic builds distinct from normal ones.
  const cellsByMode = new Map<string, Promise<GalleryModel>>();
  const load = (parking: boolean, key: string, lod: "mid") => {
    const cacheKey = (parking ? "parking:" : "model:") + key;
    let pending = cellsByMode.get(cacheKey);
    if (!pending) {
      pending = card.spatial!.cell(parking ? {...values, view:"parking"} : values, key, lod);
      cellsByMode.set(cacheKey, pending);
    }
    return pending;
  };
  try {
    const full = await card.build(values);
    const cells = await Promise.all(cases.map(([key]) => load(false, key, "mid")));
    const archive = await card.build({ ...values, heightMode: "archive" });
    const court=parts(full,"sadovoe.court1478183.");
    const courtIndex=cases.findIndex(([key])=>key==="x-2-z-2");
    expect(court.length).toBeGreaterThan(0);
    expect(parts(cells[courtIndex]!,"sadovoe.court1478183.")).toEqual(court);
    expect(parts(archive,"sadovoe.court1478183.")).toEqual([]);
    for(const [key,prefix] of [["x-2-z-2","sadovoe.play1551111855."],["x2-z2","kondratovo.ne.kamskayaWestMouth."],["x-2-z-2","sadovoe.drive10663828."],["x-3-z-2","sadovoe.connector15231247."]] as const){
      const expected=parts(full,prefix);
      expect(expected.length,prefix).toBeGreaterThan(0);
      expect(cells.filter(cell=>parts(cell,prefix).length)).toHaveLength(1);
      expect(parts(cells[cases.findIndex(([id])=>id===key)]!,prefix)).toEqual(expected);
      expect(parts(archive,prefix)).toEqual([]);
    }
    const guidancePrefix="kondratovo.ne.kamskayaLead.";
    const guidanceParts=["x2-z1","x2-z2"].map(key=>parts(cells[cases.findIndex(([id])=>id===key)]!,guidancePrefix));
    expect(guidanceParts.every(cell=>cell.length>0)).toBe(true);
    expect(guidanceParts.flat().sort()).toEqual(parts(full,guidancePrefix));
    expect(parts(archive,guidancePrefix)).toEqual([]);
    const split = await Promise.all(streetSeam.map(key => load(false, key, "mid")));
    const splitParts = split.map(m=>parts(m,"nc8street."));
    expect(splitParts.every(p=>p.length>0)).toBe(true);
    expect([...new Set(splitParts.flat())].sort()).toEqual(parts(full,"nc8street."));
    expect(parts(archive,"nc8street.")).toEqual([]);
    const eightWestModels=await Promise.all(eightWestCells.map(key=>load(false,key,"mid")));
    const eightWestParts=eightWestModels.map(model=>parts(model,"nc8.westCross."));
    expect(eightWestParts.every(list=>list.length>0)).toBe(true);
    expect(eightWestParts.flat().sort()).toEqual(parts(full,"nc8.westCross."));
    expect(parts(archive,"nc8.westCross.")).toEqual([]);
    const oldCross=(model:GalleryModel,id:string)=>model.meshes.flatMap(m=>m.surfaces??[]).some(s=>s.part.includes(".f"+id+".crossing."));
    for(const id of ["13257790","17412876"]){ expect(oldCross(archive,id),id).toBe(true); expect(oldCross(full,id),id).toBe(false); expect(eightWestModels.some(m=>oldCross(m,id)),id).toBe(false); }
    const paint = await Promise.all(paintSeam.map(key => load(false, key, "mid")));
    const paintParts = paint.map(m=>parts(m,"nw.speedTable3495268."));
    expect(paintParts.every(p=>p.length>0)).toBe(true);
    expect([...new Set(paintParts.flat())].sort()).toEqual(parts(full,"nw.speedTable3495268."));
    expect(parts(archive,"nw.speedTable3495268.")).toEqual([]);
    const nwDrive=await load(false,"x-3-z-1","mid");
    const nwDriveParts=parts(full,"nw.drive19391052.");
    expect(nwDriveParts.length).toBeGreaterThan(0);
    expect(parts(nwDrive,"nw.drive19391052.")).toEqual(nwDriveParts);
    expect(parts(archive,"nw.drive19391052.")).toEqual([]);
    const nwDriveDebug=await load(true,"x-3-z-1","mid");
    const nwDriveSlots=streetParking.slots.filter(slot=>slot.id.startsWith("kondratovo-nw-mixed-drive-"));
    expect(nwDriveSlots).toHaveLength(2);
    expect(nwDriveSlots.every(slot=>"autoPlace" in slot&&slot.autoPlace===false)).toBe(true);
    expect(nwDriveDebug.meshes.filter(m=>m.part.startsWith("diagnostic/virtual-parking/kondratovo-nw-mixed-drive-"))).toHaveLength(2);
    const eastApron=await load(false,"x-2-z-1","mid");
    const eastApronParts=parts(full,"nw.eastApron19391052.");
    expect(eastApronParts.length).toBeGreaterThan(0);
    expect(parts(eastApron,"nw.eastApron19391052.")).toEqual(eastApronParts);
    expect(parts(archive,"nw.eastApron19391052.")).toEqual([]);
    const apronDebug=await load(true,"x-2-z-1","mid");
    expect(apronDebug.meshes.filter(m=>m.part.startsWith("diagnostic/virtual-parking/kondratovo-nw-east-apron-"))).toHaveLength(4);
    const verge = await Promise.all(vergeCells.map(key => load(false, key, "mid")));
    const vergeParts = verge.map(m=>parts(m,"nw.checkerStreet."));
    expect(vergeParts.filter(p=>p.length>0).length).toBeGreaterThan(1);
    expect([...new Set(vergeParts.flat())].sort()).toEqual(parts(full,"nw.checkerStreet."));
    expect(parts(archive,"nw.checkerStreet.")).toEqual([]);
    const eastern = await Promise.all(eastCrossingCells.map(key=>load(false,key,"mid")));
    const eastParts = eastern.map(m=>parts(m,"sadovoe.east9072552."));
    expect(eastParts.every(p=>p.length>0)).toBe(true);
    expect([...new Set(eastParts.flat())].sort()).toEqual(parts(full,"sadovoe.east9072552."));
    expect(parts(archive,"sadovoe.east9072552.")).toEqual([]);
    const axis = (m:GalleryModel) => m.meshes.flatMap(x=>x.surfaces??[]).some(s=>s.part.includes(".f9072552.crossing."));
    expect(eastern.every(m=>!axis(m))).toBe(true);
    expect(axis(archive)).toBe(true);
    const neEdges = await Promise.all(neEdgeCells.map(key=>load(false,key,"mid")));
    const edgeParts = neEdges.map(m=>parts(m,"kondratovo.ne.publicEdges."));
    expect(edgeParts.every(p=>p.length>0)).toBe(true);
    expect([...new Set(edgeParts.flat())].sort()).toEqual(parts(full,"kondratovo.ne.publicEdges."));
    const branchPrefix="kondratovo.ne.branchWalk.";
    const branchCells=["x2-z1","x3-z1","x3-z2"] as const;
    const branchParts=(await Promise.all(branchCells.map(id=>load(false,id,"mid")))).map(m=>parts(m,branchPrefix));
    expect(branchParts.every(list=>list.length>0)).toBe(true);
    expect([...new Set(branchParts.flat())].sort()).toEqual(parts(full,branchPrefix));
    expect(parts(archive,branchPrefix)).toEqual([]);
    const unpaintedAxis = (m:GalleryModel) => m.meshes.flatMap(x=>x.surfaces??[]).some(s=>s.part.includes(".f734605.crossing."));
    expect(neEdges.every(m=>!unpaintedAxis(m))).toBe(true);
    expect(unpaintedAxis(archive)).toBe(true);
    const scLane = await Promise.all(scLaneCells.map(key=>load(false,key,"mid")));
    const scLaneParts = scLane.map(m=>parts(m,"sc.lane2293416"));
    expect(scLaneParts.every(p=>p.length>0)).toBe(true);
    expect([...new Set(scLaneParts.flat())].sort()).toEqual(parts(full,"sc.lane2293416"));
    expect(parts(archive,"sc.lane2293416")).toEqual([]);
    for(const [keys, prefix] of [[landscapeCells,"sadovoe.residential."],[bankCells,"sadovoe.reviewedBank371."],[fourCourtCells,"fourcourt."],[scWestCells,"sc.westLink11852634"],[nwPlayCells,"nw.play."],[eightFrontCells,"nc8.westFront."]] as const){
      const chunkParts=(await Promise.all(keys.map(key=>load(false,key,"mid")))).map(m=>parts(m,prefix));
      expect(chunkParts.every(p=>p.length>0),prefix).toBe(true);
      expect([...new Set(chunkParts.flat())].sort(),prefix).toEqual(parts(full,prefix));
      expect(parts(archive,prefix)).toEqual([]);
    }
    expect(parts(split[1]!,"nc8street.play.").length).toBeGreaterThan(0);
    expect(parts(split[0]!,"nc8street.play.")).toEqual([]);
    const diagnostics = await Promise.all(["x0-z-3","x-2-z-2"].map(key=>load(true,key,"mid")));
    expect(diagnostics[0]!.meshes.filter(m=>m.part.startsWith("diagnostic/virtual-parking/kondratovo-unmarked-645728-"))).toHaveLength(2);
    expect(diagnostics[1]!.meshes.filter(m=>m.part.startsWith("diagnostic/virtual-parking/sadovoe-east-observed-"))).toHaveLength(8);
    const eightDiagnostics = await Promise.all(streetSeam.map(key=>load(true,key,"mid")));
    const eightParts = eightDiagnostics.flatMap(m=>m.meshes).filter(m=>m.part.startsWith("diagnostic/virtual-parking/kondratovo-eight-apron-")).map(m=>m.part);
    expect(eightParts).toHaveLength(19);
    expect(new Set(eightParts).size).toBe(19);
    const eightWestSlots=streetParking.slots.filter(p=>p.id.startsWith("kondratovo-eight-west-"));
    expect(eightWestSlots).toHaveLength(17);
    expect(eightWestSlots.every(p=>"autoPlace" in p&&p.autoPlace===false)).toBe(true);
    const eightWestGuides=(await Promise.all(eightFrontCells.map(id=>load(true,id,"mid")))).flatMap(m=>m.meshes).filter(m=>m.part.startsWith("diagnostic/virtual-parking/kondratovo-eight-west-"));
    expect(eightWestGuides.map(m=>m.part).sort()).toEqual(eightWestSlots.map(p=>"diagnostic/virtual-parking/"+p.id).sort());
    expect(eightWestSlots.filter(p=>"headingPolarityReviewed" in p&&p.headingPolarityReviewed===false)).toHaveLength(5);
    expect(eightWestGuides.filter(m=>m.indices.length===54)).toHaveLength(5);
    expect(eightWestGuides.filter(m=>m.indices.length===57)).toHaveLength(12);
    expect((await Promise.all(eightFrontCells.map(id=>load(false,id,"mid")))).flatMap(m=>m.meshes).some(m=>m.part.startsWith("diagnostic/virtual-parking/"))).toBe(false);
    const fourSlots = streetParking.slots.filter(p=>p.id.startsWith("kondratovo-four-apron-"));
    const fourDiagnostics = await Promise.all(fourCourtCells.map(key=>load(true,key,"mid")));
    const fourParts = fourDiagnostics.flatMap(m=>m.meshes).filter(m=>m.part.startsWith("diagnostic/virtual-parking/kondratovo-four-apron-")).map(m=>m.part);
    expect(fourSlots).toHaveLength(8);
    expect(fourParts.sort()).toEqual(fourSlots.map(p=>"diagnostic/virtual-parking/"+p.id).sort());
    expect(fourSlots.every(p=>"autoPlace" in p&&p.autoPlace===false)).toBe(true);
    expect(streetParking.slots.filter(p=>p.id.startsWith("kondratovo-eight-apron-")).every(p=>"autoPlace" in p&&p.autoPlace===false)).toBe(true);
    for (const [i, [, prefix]] of cases.entries()) {
      const expected = parts(full, prefix);
      expect(expected.length, prefix).toBeGreaterThan(0);
      expect(parts(cells[i]!, prefix), prefix).toEqual(expected);
      expect(cells.filter(c => parts(c, prefix).length)).toHaveLength(1);
      // The public court surface is shared; Archive mode is not a switch for all street data.
      expect(parts(archive, prefix)).toEqual(prefix==="sc.bay645728.gravel"?expected:[]);
      expect(cells[i]!.meshes.some(m=>m.part.startsWith("diagnostic/virtual-parking/"))).toBe(false);
    }
  } finally { vi.unstubAllGlobals(); }
}, 20000); // Two full district builds and streamed owners; not a performance assertion.
