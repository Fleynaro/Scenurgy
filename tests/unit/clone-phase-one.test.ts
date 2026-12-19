import { describe,expect,it } from "vitest";
import { Atelier, contour } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/forms";
import { fittedSkeleton,landmarks } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/rig";
describe("native clone construction",()=>{
  it("uses the current shared palette and scales every pivot, including the digit chain",()=>{
    const m=landmarks(),a=fittedSkeleton(m,1),b=fittedSkeleton(m,1.12);
    expect(a).toHaveLength(61);expect(a.map(j=>j.id)).toEqual(b.map(j=>j.id));
    for(const [i,j] of b.entries()){expect(j.parent).toBeLessThan(i);expect(j.at).toEqual(a[i]!.at.map(n=>n*1.12));}
    expect(a[a.find(j=>j.id==="leftIndex2")!.parent]?.id).toBe("leftIndex1");
  });
  it("rejects collapsed axes and missing rig datums",()=>{
    expect(()=>contour([0,0,0],[0,0,0],[[0,1,1],[1,1,1]])).toThrow();
    expect(()=>fittedSkeleton(new Map(),1)).toThrow(/datum/);
  });
  it("retains real material hit ranges and distinct density tiers",()=>{
    const s=new Atelier(1);s.d.joint("head",null,[0,0,0]);s.group("root",null,[0,0,0]);
    const f=contour([0,0,0],[0,1,0],[[0,.20,.18],[1,.17,.13]]);
    s.shell("shell","ArmorPlate","root","shell",f,"head",[0,1],36);
    const draws=([0,1,2] as const).map(l=>s.d.render(l,new AbortController().signal)[0]!);
    expect(draws[0]!.indices.length).toBeGreaterThan(draws[1]!.indices.length);
    expect(draws[1]!.indices.length).toBeGreaterThan(draws[2]!.indices.length);
    expect(draws.every(d=>d.surfaces?.[0]?.indexCount===d.indices.length)).toBe(true);
  });
});
