import { legacyCourtFeatures } from "./estate-court-fixture";
import { openVectorGeneration, owner, pageBounds, type Instance, type Lod, type Page } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { lampPoints } from "../../../apps/client/generation/street-lighting";
import { expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- measure real native compound geometry in its signed metres.
import { address, relative } from "../../../asset-packs/generation/urban/metric";

const site = (seed:number, page:Page, x:number,z:number,side:string) => ({
  seed, page, id:address("~auto:0:0:region","parcel",x,z,side,1)+":inward-block:",
});
const samples = [site(162,{x:0,z:-2},1,-1,"s"),site(237,{x:1,z:-2},1,-2,"n")];
async function sample(s:typeof samples[number], urbanDetail=.85, lod:Lod=1) {
  const gen=openVectorGeneration({version:1,mode:"exterior",seed:s.seed,features:legacyCourtFeatures(s.seed,urbanDetail),
    context:{era:"modern",region:"russia",density:.71,cost:.42,urbanDetail,warmth:.46}});
  const page=await gen.page({page:s.page,lod});
  expect(page.issues).toEqual([]);
  const group=page.instances.filter(i=>i.id.startsWith(s.id));
  const get=(k:string)=>group.find(i=>i.id===s.id+k);
  const lights=group.filter(i=>i.id.startsWith(s.id+"evening:"));
  return {group,lights,get,page};
}
function minimum(i: Instance) {
  let y=Infinity;
  for(const mesh of i.meshes)for(let j=1;j<mesh.positions.length;j+=3)y=Math.min(y,Number(mesh.positions[j]));
  return y+i.at.y;
}
it("picks two supported out-of-passage native light sockets, with night spill and no daytime spill", async()=>{
  for(const s of samples){
    const {group,lights,get}=await sample(s);
    const pad=get("pocket:play-surface"),path=get("pocket:walk"),gear=get("pocket:play-equipment"),seat=get("pocket:seat");
    if(!(pad&&path&&gear&&seat))throw Error("Missing actual completed recess");
    expect(lights).toHaveLength(2);
    expect(group.filter(i=>i.classId==="apartment")).toHaveLength(3);
    const grid=new SurfaceGrid(pageBounds(s.page));
    for(const i of [path,pad])for(const mesh of i.meshes)Array.from(grid.add(i,mesh));
    for(const lamp of lights){
      expect(lamp.classId).toBe("entry-path-light");
      expect(lamp.providerId).toBe("streetscape.street-light");
      expect(owner(lamp.at)).toEqual(owner(pad.at));
      const q=relative(pad.at,pad.yaw,lamp.at);
      expect(Math.abs(q.x)).toBeGreaterThan(1.48);
      expect(Math.abs(q.x)+.24).toBeLessThan(Number(pad.params?.width)/2);
      expect(Math.abs(q.z)+.24).toBeLessThan(Number(pad.params?.depth)/2);
      expect(grid.sample(lamp.at.x,lamp.at.z,5.23)?.kind).toBe("walk");
      expect(minimum(lamp)).toBeCloseTo(5.23,4);
      expect(lamp.meshes.some(m=>(m.emission??0)>0)).toBe(true);
    }
    const a=lights[0], b=lights[1];
    if(!a||!b)throw Error("Missing complete evening pair");
    expect(Math.hypot(a.at.x-b.at.x,a.at.z-b.at.z)).toBeGreaterThan(5);
    expect(lampPoints(lights,0)).toEqual([]);
    const spills=lampPoints(lights,1);
    expect(new Set(spills.map(l=>l.instanceId)).size).toBe(2);
    expect(spills.every(l=>l.height>1.6&&l.emission>0)).toBe(true);
    expect(lights.reduce((n,i)=>n+i.meshes.reduce((z,m)=>z+m.indices.length/3,0),0)).toBeLessThan(2600);
  }
}, 28000);

it("does not remove the useable yard or add new fixtures at lower local detail or Far",async()=>{
  const s=samples[0]; if(!s)throw Error("Missing exact native fixture");
  for(const [detail,lod] of [[.66,1],[.85,2]] as const){
    const {lights,get}=await sample(s,detail,lod);
    expect(lights).toEqual([]);
    expect(get("pocket:walk")?.params?.depth).toBe(2);
    expect(get("pocket:play-surface")).toBeDefined();
    expect(get("drive")?.params?.width).toBe(5.6);
  }
}, 28000);
