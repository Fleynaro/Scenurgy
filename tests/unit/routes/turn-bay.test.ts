import assert from "node:assert/strict";
import { it } from "vitest";
import { projectTurnBay, roadPorts, roadSettings, turnBayWidthAt, type TurnBay } from "@scenurgy/routes-pack/roadway";

const bed={origin:[0,0,0] as const,heading:0,length:57};
const wide=roadSettings({lanes:5,laneWidth:3.26,opposing:.6,walkLeft:2,walkRight:2,shoulder:.25,reflectorPitch:0});
const compact=roadSettings({...wide,lanes:4,laneWidth:3.375,opposing:.5});
const footway={road:.17,garden:.075};
const program=(end:TurnBay["end"]):TurnBay=>({end,originalWidth:18,storage:19,taper:26});
type Draw=ReturnType<typeof projectTurnBay>["meshes"][number];

/** Independent point-in-triangle test against the projected wearing surface. */
function height(draw:Draw,x:number,z:number) {
  const p=draw.positions;
  for(let i=0;i<draw.indices.length;i+=3){
    const a=3*draw.indices[i]!,b=3*draw.indices[i+1]!,c=3*draw.indices[i+2]!;
    const vx=p[b]!-p[a]!,vz=p[b+2]!-p[a+2]!,wx=p[c]!-p[a]!,wz=p[c+2]!-p[a+2]!;
    const det=vz*wx-vx*wz;
    const u=(z-p[a+2]!)*wx-(x-p[a]!)*wz,v=(x-p[a]!)*vz-(z-p[a+2]!)*vx;
    if(det>1e-8&&u>=-1e-5&&v>=-1e-5&&u+v<=det+1e-5)
      return p[a+1]!+(u*(p[b+1]!-p[a+1]!)+v*(p[c+1]!-p[a+1]!))/det;
  }
  return undefined;
}
it("adds a usable fifth strip and leaves four full lanes and two walks at either far socket",()=>{
  for(const lod of [0,1,2] as const)for(const end of ["start","end"] as const){
    const bay=program(end);
    const p=projectTurnBay(bed,wide,bay,lod,undefined,footway),far=end==="start"?"end":"start";
    assert.deepEqual(p.ports.filter(x=>x.id.startsWith("link.e0."+far)).map(x=>({...x,id:x.id.slice(8)})),
      roadPorts(bed,compact).filter(x=>x.id.startsWith(far)));
    assert.equal(p.ports.find(x=>x.id==="link.e0."+end)?.profile?.lanes,5);
    const road=p.meshes.find(x=>x.material==="routes:road")!, walk=p.meshes.find(x=>x.material==="routes:walk")!;
    const check=(mesh:Draw,x:number,d:number)=>height(mesh,end==="start"?x:-x,end==="start"?d:bed.length-d);
    assert.equal(check(road,7.95,3),0);
    assert.equal(check(road,7.95,55),undefined);
    assert.equal(check(road,.76,10),0);
    for(let d=.19;d<bed.length;d+=.23){
      const outer=turnBayWidthAt(20.8,bay,d),extra=(outer-18)/2*(3.26/2)/1.4;
      const lane=(outer/2-2.25-extra)/2;
      for(const sign of [-1,1])for(const k of [.5,1.5])for(const tire of [-.78,.78])
        assert.equal(check(road,sign*(extra+lane*k)+tire,d),0);
      for(const side of [-1,1])assert(Math.abs(check(walk,side*(outer/2-.53),d)!-.15)<1e-5);
    }
    assert(p.meshes.some(m=>m.surfaces?.some(s=>s.part.endsWith(".left-arrow"))));
  }
});
it("declines a short or undersized approach without shaving footways or inventing a lane",()=>{
  assert.throws(()=>projectTurnBay({...bed,length:44},wide,program("start"),0,undefined,footway),RangeError);
  assert.throws(()=>projectTurnBay(bed,roadSettings({...wide,laneWidth:3.07}),program("end"),0,undefined,footway),RangeError);
});
