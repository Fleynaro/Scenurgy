import {strict as check} from "node:assert";
import {it} from "vitest";
import {openVectorGeneration,type Instance,type VectorMap} from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- signed native test addresses.
import {address} from "../../../asset-packs/generation/urban/metric";

const f=[
 {seed:162,cost:.42,page:{x:0,z:-2},id:address("~auto:0:0:region","parcel",1,-1,"s",1)},
 {seed:273,cost:.26,page:{x:0,z:-1},id:address("~auto:0:0:region","parcel",0,-1,"e",1)},
] as const;
for(const a of f)it("grounds a contained soft estate verge and low planting at every LOD on "+String(a.seed),async()=>{
 const draw:VectorMap={version:1,mode:"exterior",seed:a.seed,features:[],
  context:{region:"russia",era:"modern",density:.71,urbanDetail:.85,warmth:.46,cost:a.cost}};
 const key=a.id+":long-residential-court:";
 const stock=(items:readonly Instance[],role:string)=>{const i=items.find(i=>i.id===key+role);check.ok(i,role);return i;};
 for(const lod of [2,1,0] as const){
  const next=await openVectorGeneration(draw).page({page:a.page,lod});
  check.deepEqual(next.issues,[]);
  const deck=stock(next.instances,"parking"), walk=stock(next.instances,"yard-access");
  check.equal(deck.params?.bays,10);
  check.equal(Number(walk.params?.depth).toFixed(2),"1.94");
  for(const name of ["yard-lawn","yard-planted-edge"] as const){
    const r=stock(next.instances,name);
    const p=r.meshes[0];check.ok(p);
    const triangles=r.meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
    check.ok(triangles>=31&&triangles<(lod===2?161:600),JSON.stringify({seed:a.seed,name,lod,triangles}));
    if(name==="yard-lawn"){
      const w=Number(r.params?.width),d=Number(r.params?.depth);
      check.equal(p.positions.length,99);check.equal(p.indices.length,144);
      const h=Array.from(p.positions).filter((_,i)=>i%3===1);
      const ring=Array.from(p.positions.slice(17*3)).filter((_,i)=>i%3===1);
      check.ok(h.every(y=>y<.058&&y>-.019)&&ring.every(y=>Math.abs(y-.006)<.022));
      const width=p.positions.filter((_,i)=>i%3===0),depth=p.positions.filter((_,i)=>i%3===2);
      check.ok(width.every(x=>Math.abs(x)<w*.493)&&depth.every(z=>Math.abs(z)<d*.493));
      if(lod===2)check.ok(!p.surfaceMap&&p.colors?.length===132);
      else {
        check.equal(p.surfaceMap?.width,lod===0?128:64);
        check.ok(new Set(p.surfaceMap?.rgba).size>27);
      }
    }else{
      check.equal(p.part,"estate-low-planting");
      check.ok(p.positions.every(Number.isFinite));
      const max=Math.max(...p.positions.filter((_,i)=>i%3===1));
      check.ok(max>=.25&&max<=.59,JSON.stringify({max,seed:a.seed}));
      check.ok(r.meshes.every(m=>!m.surfaceMap));
    }
  }
 }
},70_000);
