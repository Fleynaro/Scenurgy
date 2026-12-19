import { expect, it } from "vitest";
import { openVectorGeneration, LIMITS, type Instance } from "@scenurgy/generation-pack";
import { relative } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const planted=(tree:Instance)=>tree.id.endsWith(":terrace-tree");
const page={x:1,z:1};

it("carries the same planted sockets through graded approaches, cold season and skyline",async()=>{
  const map=russiaWorldExamples.find(e=>e.map.seed===30691 && e.map.features.some(f=>f.id==="Kama"))?.map;
  if(!map) throw Error("Missing hillside case");
  const gen=openVectorGeneration(map);
  let expected:string[]|undefined;
  const sockets=new Map<string, Instance>();
  let leafy=0;
  for (const lod of [1,0,2] as const) {
    const result=await gen.page({page,lod});
    expect(result.issues).toEqual([]);
    const instances=result.instances, plantedTrees=instances.filter(planted);
    const signatures=plantedTrees.map(t=>JSON.stringify([t.id,t.at,t.yaw])).sort();
    const stamp={page,lod,epoch:1,revision:1};
    const bytes=packetBytes(readPacket({result,stamp,elapsedMs:0},stamp));
    const prior=packetBytes(readPacket({result:{...result,instances:instances.filter(i=>!planted(i))},stamp,elapsedMs:0},stamp));
    const triangles=(trees:readonly Instance[])=>trees.reduce((a,t)=>a+t.meshes.reduce((b,m)=>b+m.indices.length/3,0),0);
    let error=0,checks=0;
    const inventory:string[]=[];
    for(const tree of plantedTrees){
      const family=tree.id.slice(0,-":terrace-tree".length);
      const host=instances.find(i=>i.id===family+":terrace");
      if(!host) throw Error("Check adjacent holder: "+tree.id);
      const local=relative(host.at,host.yaw,tree.at);
      const grid=new SurfaceGrid({min:{x:0,z:0},max:{x:384,z:384}});
      let envelope:{x:number;z:number;left:number;right:number;back:number;front:number}|undefined;
      for(const mesh of host.meshes){
        if(mesh.material!=="garden-soil")continue;
        const p=mesh.positions;
        let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
        for(let v=0;v<p.length;v+=3){
          left=Math.min(left,Number(p[v])); right=Math.max(right,Number(p[v]));
          back=Math.min(back,Number(p[v+2])); front=Math.max(front,Number(p[v+2]));
        }
        if(local.x>left&&local.x<right&&local.z>back&&local.z<front){
          envelope={...local,left,right,back,front};
          Array.from(grid.add(host,mesh));
        }
      }
      if(!envelope || Math.abs(host.yaw-tree.yaw)>1e-7) throw Error("Detached crown");
      const floor=grid.sample(tree.at.x,tree.at.z);
      if(!floor) throw Error("No native earth");
      error=Math.max(error,Math.abs(floor.y-tree.at.y));
      for(const m of tree.meshes){
        for(let n=0;n<m.positions.length;n+=3){
          const u=local.x+Number(m.positions[n]),v=local.z+Number(m.positions[n+2]);
          const margin=Math.min(u-envelope.left,envelope.right-u,v-envelope.back,envelope.front-v);
          if(margin<.21) throw Error("Canopy headroom or path clearance");
          checks++;
        }
      }
      inventory.push(tree.id+" @ "+tree.at.x.toFixed(2)+","+tree.at.z.toFixed(2));
    }
    const growth=triangles(plantedTrees), total=triangles(instances);
    const charts = new Set(plantedTrees.flatMap(t=>t.meshes.flatMap(
      m=>m.surfaceMap ? [m.surfaceMap.rgba.buffer] : []
    )));
    const whole=readPacket({result,stamp,elapsedMs:0},stamp);
    const old=readPacket({result:{...result,instances:instances.filter(i=>!planted(i))},stamp,elapsedMs:0},stamp);
    const priorBuffers = new Set(buffers(old));
    const increment = buffers(whole).filter(b=>!priorBuffers.has(b));
    const atlas = increment.reduce((n,b)=>n+(charts.has(b) ? b.byteLength : 0),0);
    const streams = increment.reduce((n,b)=>n+(!charts.has(b) ? b.byteLength : 0),0);
    console.log("TreeBytes",JSON.stringify({lod,charts:charts.size,atlas,streams,metadata:bytes-prior-atlas-streams}));
    console.log("TreeSockets",JSON.stringify({lod,checks,error,bytes,prior,growth,total,inventory}));
    expect(charts.size).toBe(1);
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    expect(bytes/prior).toBeLessThan(1.05);
    expect(growth/(total-growth)).toBeLessThan(.05);
    expect(error).toBeLessThan(.0001);
    expect(plantedTrees.length).toBeGreaterThanOrEqual(2);
    if(expected)expect(signatures).toEqual(expected);else {expected=signatures; for(const t of plantedTrees) sockets.set(t.id,t); leafy=growth;}
  }
  const sector=await gen.page({page:{x:0,z:0},lod:2,horizon:true});
  expect(sector.issues).toEqual([]);
  const cover=sector.instances.find(t=>t.at.x===128&&t.at.z===128);
  const draw = cover?.meshes.find(m => m.part === "horizon");
  if (!cover || !draw?.surfaces) throw Error("No skyline batch");
  const trunks = draw.surfaces.filter(r => r.part.endsWith(":terrace-tree"));
  expect(trunks.map(r=>r.part).sort()).toEqual([...sockets.keys()].sort());
  // A native Horizon stem starts at the same projected socket. The
  // three points of the first ring are centred on the signed bed.
  for (const part of trunks) {
    const trunk = sockets.get(part.part);
    if (!trunk) throw Error("No far host");
    const v = new Set(draw.indices.subarray(part.firstIndex,part.firstIndex+part.indexCount));
    const stem = [...v].sort((a,b)=>a-b).slice(0,3);
    const centre=(k:number)=>stem.reduce((sum,i)=>sum+Number(draw.positions[3*i+k]),0)/3;
    expect(cover.at.x + centre(0)).toBeCloseTo(trunk.at.x,4);
    expect(cover.at.y + centre(1)).toBeCloseTo(trunk.at.y,4);
    expect(cover.at.z + centre(2)).toBeCloseTo(trunk.at.z,4);
  }
  const winter=await openVectorGeneration({...map,context:{...map.context,winter:1,snow:.9}}).page({page,lod:1});
  expect(winter.issues).toEqual([]);
  const bare=winter.instances.filter(planted);
  expect(bare.map(t=>JSON.stringify([t.id,t.at,t.yaw])).sort()).toEqual(expected);
  const limbs=bare.reduce((sum,t)=>sum+t.meshes.reduce((n,m)=>n+m.indices.length/3,0),0);
  expect(limbs).toBeLessThan(leafy);
  const clear=await openVectorGeneration({...map,context:{...map.context,plantCover:0}}).page({page,lod:1});
  expect(clear.issues).toEqual([]);
  expect(clear.instances.some(planted)).toBe(false);
  console.log("TreeSeason",JSON.stringify({branches:limbs,leafy,trunks:trunks.length}));
},30000);
