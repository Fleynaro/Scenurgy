import { describe, expect, it, vi } from "vitest";
import type { GalleryModel, GallerySpatialPlan, GameCellLod } from "@scenurgy/asset-sdk";
import {
  SpatialSession,
  demand,
  type SpatialStats,
} from "../../apps/client/gallery/spatial-stream";
import { validSpatialPlan } from "../../apps/client/gallery/spatial-plan";
const ranges = [
  ["inside", 0],
  ["next", 104],
  ["outer", 202],
  ["absent", 660],
] as const;
const p: GallerySpatialPlan = {
  cells: ranges.map(([id, x]) => ({ id, box: [x, 0, x + 3, 3] })),
  gridMetres: 96,
  near: 66,
  mid: 144,
  far: 236,
  hysteresis: 10,
  overviewHeight: 280,
};
const repr = (n: number): GalleryModel => ({
  meshes: [
    {
      part: "house",
      material: "brick",
      color: [0.3, 0.3, 0.3],
      positions: new Float32Array(n * 9),
      indices: new Uint16Array(n * 3),
    },
  ],
});
describe("game cells follow current native camera, independently of map tile boundaries", () => {
  it("bounds and sorts Near/Mid/Far; beyond the radius there is no requested data", () => {
    expect(demand(p, [0, 3, 0], new Map()).map((o) => [o.id, o.lod])).toEqual([
      ["inside", "near"],
      ["next", "mid"],
      ["outer", "far"],
    ]);
    expect(demand(p, [3000, 2, 3000], new Map())).toEqual([]);
    expect(demand(p, [3000, 400, 3000], new Map())).toEqual([]);
  });
  it("uses a Schmitt band at the Near edge and at the overview altitude", () => {
    const one = { ...p, cells: [p.cells[0]!] };
    const ask = (x: number, old: GameCellLod) =>
      demand(one, [x, 2, 1], new Map([["inside", old]]))[0]?.lod;
    expect(ask(74, "near")).toEqual("near");
    expect(ask(81, "near")).toEqual("mid");
    expect(ask(68, "mid")).toEqual("mid");
    expect(ask(59, "mid")).toEqual("near");
    expect(demand(p, [0, 400, 0], new Map()).map((o) => o.id)).toEqual(["overview"]);
    expect(demand(p, [0, 275, 0], new Map([["overview", "far"]])).map((o) => o.id)).toEqual([
      "overview",
    ]);
    expect(
      demand(p, [0, 265, 0], new Map([["overview", "far"]])).some((o) => o.id === "overview"),
    ).toBe(false);
  });
  it("limits active jobs, drops stale completions after travel, and releases resident geometry", () => {
    const jobs: {
      id: string;
      lod: GameCellLod;
      done: (m: GalleryModel | undefined, ms: number) => void;
      cancel: ReturnType<typeof vi.fn>;
    }[] = [];
    const live = new Map<string, GalleryModel>(),
      reports: SpatialStats[] = [];
    const s = new SpatialSession(
      p,
      (id, lod, done) => {
        const cancel = vi.fn();
        jobs.push({ id, lod, done, cancel });
        return cancel;
      },
      (actions) => {
        for (const a of actions) {
          if (a.model) live.set(a.id, a.model);
          else live.delete(a.id);
        }
      },
      (q) => reports.push(q),
    );
    s.update(0, 2, 0);
    expect(jobs.map((j) => j.id)).toEqual(["inside", "next"]);
    jobs[0]!.done(repr(2), 4);
    expect(jobs.map((j) => j.id)).toEqual(["inside", "next", "outer"]);
    expect([...live.keys()]).toEqual(["inside"]);
    s.update(660, 2, 0);
    expect(live.size).toEqual(0);
    expect(jobs[1]!.cancel).toHaveBeenCalledOnce();
    expect(jobs[2]!.cancel).toHaveBeenCalledOnce();
    jobs[1]!.done(repr(8), 4);
    expect(live.size).toEqual(0);
    jobs[3]!.done(repr(1), 2);
    expect([...live.keys()]).toEqual(["absent"]);
    expect(reports.at(-1)).toMatchObject({
      near: 1,
      mid: 0,
      far: 0,
      queued: 0,
      triangles: 1,
      builds: 2,
      errors: 0,
    });
    s.close();
    expect(live.size).toEqual(0);
  });
  it("never replaces a working LOD with a late old result and reuses still-in-radius cached LOD", () => {
    const one = { ...p, cells: [p.cells[0]!] };
    const jobs: { lod: GameCellLod; done: (m: GalleryModel | undefined, ms: number) => void }[] =
      [];
    let live: GalleryModel | undefined;
    const s = new SpatialSession(
      one,
      (_id, lod, done) => {
        jobs.push({ lod, done });
        return () => {};
      },
      (a) => {
        live = a.at(-1)?.model;
      },
      () => {},
    );
    const old = repr(4),
      mid = repr(2);
    s.update(0, 2, 0);
    jobs[0]!.done(old, 1);
    s.update(100, 2, 0);
    expect(live).toBe(old);
    jobs[1]!.done(mid, 1);
    s.update(2, 2, 0);
    expect(live).toBe(old);
    expect(jobs.map((q) => q.lod)).toEqual(["near", "mid"]);
    s.close();
  });
  it("preserves the visible city while superseding its scheduler until an equal full replacement is ready",()=>{
    const writes=vi.fn(),pending=vi.fn(),jobs:((m:GalleryModel|undefined,ms:number)=>void)[]=[];
    const s=new SpatialSession({...p,cells:p.cells.slice(0,2)},(_id,_lod,done)=>{jobs.push(done);return pending;},writes,()=>{},1);
    s.update(0,2,0);jobs[0]!(repr(3),1);expect(writes).toHaveBeenCalledTimes(1);
    s.close(false);expect(pending).toHaveBeenCalledTimes(1);jobs[1]!(repr(7),1);
    expect(writes).toHaveBeenCalledTimes(1); // stale worker result cannot clear or replace the visible owner
  });
  it("rejects invalid/unbounded worker contracts rather than creating open-ended loads", () => {
    expect(validSpatialPlan(p)).toBe(true);
    expect(validSpatialPlan({ ...p, far: 0 })).toBe(false);
    expect(validSpatialPlan({ ...p, near: Number.NaN })).toBe(false);
    expect(validSpatialPlan({ ...p, cells: [p.cells[0]!, p.cells[0]!] })).toBe(false);
    expect(validSpatialPlan({ ...p, cells: [{ id: "bad/name", box: [0, 0, 96, 96] }] })).toBe(
      false,
    );
    expect(validSpatialPlan({ ...p, cells: [{ id: "a", box: [1, 0, 0, 1] }] })).toBe(false);
    expect(validSpatialPlan({ ...p, cells: [{ id: "overview", box: [0, 0, 96, 96] }] })).toBe(
      false,
    );
  });
});
