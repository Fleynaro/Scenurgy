import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type Lod, type Page, type ProjectedMesh } from "@scenurgy/generation-pack";
import { unpackPanelEntry, packPanelEntry } from "@scenurgy/generation-pack/preview/panel-entry";
import { entryAtlasRows } from "@scenurgy/generation-pack/preview/entry-courses";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const river = JSON.stringify(["streets","River-town","parcel",-1,-1,"n",1]);
const pair = JSON.stringify(["streets","~auto:0:0:region","parcel",-2,0,"n",0])+":panel-court:block-1";
const precision = (n:number) => +n.toFixed(5);
const required = <T,>(value:T|undefined, part:string):T => {
  if(value===undefined)throw Error("Missing "+part);
  return value;
};
type V=[number,number,number];
type Box={lo:V;hi:V};
type S=NonNullable<ProjectedMesh["surfaces"]>[number];
const range=(r:S)=>Array.from({length:r.indexCount},(_,j)=>r.firstIndex+j);
const point=(m:ProjectedMesh,n:number):V=>[Number(m.positions[n*3]),Number(m.positions[n*3+1]),Number(m.positions[n*3+2])];
const mins=(p:readonly V[]):V=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.min(...p.map(q=>q[2]))];
const maxs=(p:readonly V[]):V=>[Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1])),Math.max(...p.map(q=>q[2]))];
const rect=(p:readonly V[]):Box=>({lo:mins(p),hi:maxs(p)});
const finite=(p:Box)=>[...p.lo,...p.hi].every(Number.isFinite);
const overlap=(a0:number,a1:number,b0:number,b1:number)=>Math.max(0,Math.min(a1,b1)-Math.max(a0,b0));

/** Test-lab fixture only: inspect a solid leaf or real window by its public surface range. */
function stock(i:Instance,take:(s:S)=>boolean){
  return i.meshes.flatMap(m=>(m.surfaces??[]).filter(take).map(s=>({
    part:s.part,type:s.partType,opening:s.windowOpening,
    ...rect(range(s).map(j=>point(m,Number(m.indices[j])))),
  })));
}
/** A pane's visible front projection, subtracting solid jamb and sash bars
 * in front of it. Geometry metric, not a photometric glass measurement. */
function clear(i:Instance,name:string) {
  const glass=required(stock(i,s=>s.part===name)[0],name);
  const parent=name.slice(0,-5);
  const bits=stock(i,s=>s.part.startsWith(parent+".")&&s.partType==="russia:WindowFrame")
    .filter(b=>b.hi[2]>=glass.hi[2]-1e-5&&overlap(b.lo[0],b.hi[0],glass.lo[0],glass.hi[0])>0);
  const coords=(d:0|1)=>[...new Set([glass.lo[d],glass.hi[d],...bits.flatMap(b=>
    [b.lo[d],b.hi[d]].map(v=>Math.max(glass.lo[d],Math.min(glass.hi[d],v))))])].sort((a,b)=>a-b);
  const x=coords(0),y=coords(1);
  let area=0, ax=Infinity, bx=-Infinity, ay=Infinity, by=-Infinity;
  for(let u=1;u<x.length;u++)for(let v=1;v<y.length;v++){
    const a=Number(x[u-1]),b=Number(x[u]),c=Number(y[v-1]),d=Number(y[v]);
    if(bits.some(p=>(a+b)*.5>p.lo[0]&&(a+b)*.5<p.hi[0]&&(c+d)*.5>p.lo[1]&&(c+d)*.5<p.hi[1]))continue;
    area+=(b-a)*(d-c); ax=Math.min(ax,a);bx=Math.max(bx,b);ay=Math.min(ay,c);by=Math.max(by,d);
  }
  return { part:name, key:glass.opening, z:precision(glass.hi[2]),
    box:glass, width:precision(bx-ax),height:precision(by-ay),area:precision(area) };
}

function local(i:Instance,h:Instance,p:V):V{
  const c=Math.cos(i.yaw),s=Math.sin(i.yaw);
  const x=h.at.x+p[0]-i.at.x,z=h.at.z+p[2]-i.at.z;
  return [c*x-s*z,h.at.y+p[1]-i.at.y,s*x+c*z];
}

/** Read the *actual* signed front of this occurrence from Horizon's owner
 * index range. No call to regionalSkyline or resampled scalar stock. */
function horizonFront(i:Instance,h:Instance) {
  const match=h.meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part===i.id).map(r=>({m,r})));
  const picked=match.flatMap(({m,r})=>{
    if(!m.courseProfile||!m.courseWidth||!m.surfaceMap)return [];
    const faces=[];
    for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j+=3) {
      const ids=Array.from(m.indices.slice(j,j+3)), n=Number(ids[0]);
      const nz=Number(m.normals?.[n*3])*Math.sin(i.yaw)+Number(m.normals?.[n*3+2])*Math.cos(i.yaw);
      const ground=Number(m.courseProfile[n*3+1]);
      if(nz<.99999||!ground)continue;
      const tagged=ids.map(id=>({
        xyz:local(i,h,point(m,id)),u:Number(m.surfaceMap?.uv[id*2]),v:Number(m.surfaceMap?.uv[id*2+1]),
        frontSlot:Number(m.courseWidth?.[id]),ground,
      }));
      faces.push(...tagged);
    }
    return faces;
  });
  if(!picked.length)return {ok:false as const,ranges:match.length};
  const box=rect(picked.map(p=>p.xyz)), alpha=Math.min(...picked.map(p=>p.u)), beta=Math.max(...picked.map(p=>p.u));
  const bottomV=Math.min(...picked.map(p=>p.v)),topV=Math.max(...picked.map(p=>p.v)),N=beta-alpha;
  const packed=required(picked[0],"front coordinate").ground;
  expect(finite(box)).toBe(true);
  expect(picked.every(p=>p.ground===packed)).toBe(true);
  expect(alpha).toBe(0);
  expect(N).toBeGreaterThan(0);
  expect(Math.round(N)).toBe(N);
  expect(box.hi[2]-box.lo[2]).toBeLessThan(.002);
  expect(picked.every(p=>Math.abs(p.u/N-(p.xyz[0]-box.lo[0])/(box.hi[0]-box.lo[0]))<.0001)).toBe(true);
  const pitch=(box.hi[0]-box.lo[0])/N;
  const rise=(box.hi[1]-box.lo[1])/(topV-bottomV);
  const datum=box.lo[1]-bottomV*rise;
  const frac=((packed>>>16)&255)/255;
  const start=datum+rise*((packed>>>8)&255)/255, end=datum+rise*(packed&255)/255;
  const windows=Array.from({length:N},(_,j)=>{
    const x=box.lo[0]+pitch*(j+.5);
    return {centre:x,l:x-pitch*frac*.5,r:x+pitch*frac*.5,b:start,t:end};
  });
  return {ok:true as const,range:match.length,box,packed,N,pitch,datum,rise,windows,
    slot:[...new Set(picked.map(q=>q.frontSlot))],atlas:match.map(q=>q.m.entryCourses?.byteLength??0)};
}
type Front=Extract<ReturnType<typeof horizonFront>,{ok:true}>;
function shade(f:Front,b:Box) {
  const nearest=required([...f.windows].sort((p,q)=>
    Math.abs(p.centre-(b.lo[0]+b.hi[0])*.5)-Math.abs(q.centre-(b.lo[0]+b.hi[0])*.5))[0],"nearest proxy");
  const xs=overlap(nearest.l,nearest.r,b.lo[0],b.hi[0]),ys=overlap(nearest.b,nearest.t,b.lo[1],b.hi[1]);
  return { xGap:precision(nearest.centre-(b.lo[0]+b.hi[0])*.5), width:precision(nearest.r-nearest.l),
    height:precision(nearest.t-nearest.b), xOverlap:precision(xs),yOverlap:precision(ys),area:precision(xs*ys), rectangle:nearest };
}

function town(seed:number,winter=false,atlas=false){
  const entry=required(russiaWorldExamples.find(e=>e.map.seed===seed&&(!winter||e.map.context?.winter===1)),"city preset");
  return openVectorGeneration(entry.map,atlas?{horizonEntries:true}:{});
}
type Town=ReturnType<typeof town>;
async function read(t:Town,page:Page,lod:Lod,horizon=false,atlas=false){
  const flags=horizon?{horizon:true as const}:{};
  const result=await t.page({page,lod,...flags});
  expect(result.issues).toEqual([]);
  const stamp={page,lod,...flags,...(atlas?{horizonEntries:true as const}:{}),epoch:1,revision:1};
  const bytes=packetBytes(readPacket({result,stamp,elapsedMs:0},stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  return {rows:result.instances,bytes,result,stamp};
}


/** Integrate the tested proxy rectangles in the same local chart as the shader.
 * Upper rows retain the old window programme; masking slices only the solid cores. */
function colourArea(f:Front,b:Box,cores:readonly (readonly [number,number])[]=[],row=0):number {
  return f.windows.reduce((sum,w)=>{
    const l=Math.max(w.l,b.lo[0]),r=Math.min(w.r,b.hi[0]),dy=overlap(w.b+row*f.rise,w.t+row*f.rise,b.lo[1],b.hi[1]);
    if(r<=l||dy<=0)return sum;
    const off=row===0?cores.reduce((acc,[a,b])=>acc+overlap(l,r,a,b),0):0;
    return sum+Math.max(0,r-l-off)*dy;
  },0);
}
function guard(f:Front){
  const tag=required(f.slot[0],"front tag");
  expect(f.slot).toEqual([tag]);
  const mask=required(unpackPanelEntry(tag),"panel front recipe");
  const scale=f.box.hi[0]-f.box.lo[0],step=scale/mask.sections;
  expect(mask.periods).toBe(f.N);
  const width=step*mask.share;
  const cores=Array.from({length:mask.sections},(_,n)=>{
    const x=f.box.lo[0]+(n+.5)*step;
    return [x-width*.5,x+width*.5] as const;
  });
  return {mask,cores,tag,width};
}

async function inspect(seed:number,winter:boolean,page:Page,id:string,lods:readonly Lod[]){
  const t=town(seed,winter), samples=[];
  for(const lod of lods){
    const {rows,bytes}=await read(t,page,lod);
    const i=required(rows.find(r=>r.id===id),"native signed apartment");
    expect(i.providerId).toBe("russia.khrushchyovka");
    const doors=stock(i,p=>p.partType==="russia:EntranceDoor"&&p.part.endsWith(".door"));
    expect(doors.length).toBeGreaterThan(0);
    expect(doors.every(finite)).toBe(true);
    const name=id===river?"front.s1.f1.left1.window.pane":"front.s0.f1.right1.window.pane";
    const observed=clear(i,name);
    expect(observed.area).toBeGreaterThan(.15);
    samples.push({lod,i,doors,observed,bytes,rows});
  }
  const a=required(samples[0],"reference native").i, p={x:2*Math.floor(page.x/2),z:2*Math.floor(page.z/2)};
  const h=await read(t,p,2,true);
  const batch=required(h.rows.find(i=>i.providerId==="generation:horizon"&&owner(i.at).x===page.x&&owner(i.at).z===page.z),"Horizon owner");
  const shell=horizonFront(a,batch);
  if(!shell.ok)throw Error("Signed Horizon face missing");
  const {cores,tag,width}=guard(shell);
  expect(cores).toHaveLength(2);
  const coreWidth=Number(a.params?.coreWidth);
  expect(width).toBeLessThanOrEqual(coreWidth+.00002);
  expect(coreWidth-width).toBeLessThan((shell.box.hi[0]-shell.box.lo[0])/2/4096+.00002);
  for(const physical of samples){
    expect(physical.i.at).toEqual(a.at);
    expect(physical.i.yaw).toBe(a.yaw);
    expect(physical.doors).toEqual(samples[0]?.doors);
    expect(physical.observed.width).toBeCloseTo(1.382,4);
    expect(physical.observed.height).toBeCloseTo(seed===23041?1.172:1.262,4);
    if(seed===23041)expect(physical.i.meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.windowRoom)).filter(q=>q===11)).toHaveLength(8);
    for(const [index,door] of physical.doors.entries()){
      const interval=required(cores[index],"native core on door");
      expect((interval[0]+interval[1])/2).toBeCloseTo((door.lo[0]+door.hi[0])/2,4);
      expect(shade(shell,door).area).toBeCloseTo(1.28574,4); // the legacy proxy covered the whole leaf.
      expect(colourArea(shell,door,cores)).toBeLessThan(1e-6);
      const upstairs={lo:[door.lo[0],door.lo[1]+shell.rise,door.lo[2]] as V,
        hi:[door.hi[0],door.hi[1]+shell.rise,door.hi[2]] as V};
      expect(colourArea(shell,upstairs,cores,1)).toBe(colourArea(shell,upstairs,[],1));
      expect(colourArea(shell,upstairs,cores,1)).toBeGreaterThan(1);
    }
    expect(colourArea(shell,physical.observed.box,cores)).toBe(colourArea(shell,physical.observed.box));
    expect(colourArea(shell,physical.observed.box,cores)).toBeGreaterThan(1);
  }
  const mesh=required(batch.meshes.find(m=>m.part==="horizon"),"signed batch");
  const original=required(mesh.courseWidth,"Horizon tag stream");
  const target=required(mesh.surfaces?.find(s=>s.part===id),"building semantic range");
  const ids=new Set(range(target).map(j=>Number(mesh.indices[j])));
  const tagged=[...ids].filter(id=>original[id]===tag);
  const pos=required(tagged[0],"first tagged vertex");
  expect(tagged).toHaveLength(4);
  for(const j of [...ids].filter(j=>!tagged.includes(j)))expect(original[j]).toBeGreaterThan(0);
  const packet=(w:Float32Array,offOwner=false)=>({
    stamp:h.stamp,elapsedMs:0,result:{...h.result,instances:h.rows.map(i=>i!==batch?i:{
      ...i,...(offOwner?{providerId:"buildings.houses"}:{}),
      meshes:i.meshes.map(m=>m===mesh?{...m,courseWidth:w}:m),
    })},
  });
  // Equivalent wire shape and byte charge if the old single positive width
  // is restored; no new arrays besides the original comparison stream.
  const ordinary=new Float32Array(original);
  for(const p of tagged)ordinary[p]=1;
  expect(packetBytes(readPacket(packet(ordinary),h.stamp))).toBe(h.bytes);
  const bad=new Float32Array(original);bad[pos]=1;
  expect(()=>readPacket(packet(bad),h.stamp)).toThrow("mixed entry course ownership");
  bad[pos]=-257;
  expect(()=>readPacket(packet(bad),h.stamp)).toThrow("facade course widths");
  expect(()=>readPacket(packet(original,true),h.stamp)).toThrow("facade course widths");

  if(seed===23041){
    // A genuinely installed nearby ordinary house must keep its regular
    // packet in the default path and its independent old atlas when opted in.
    const normal=required(samples[0]?.rows.find(i=>i.providerId==="buildings.houses"),"same-page House");
    const oldHouse=horizonFront(normal,batch);
    if(!oldHouse.ok)throw Error("Same-page ordinary House missing front");
    expect(oldHouse.slot).toEqual([1]);
    expect(oldHouse.atlas).toEqual([0]);
    const alt=await read(town(seed,winter,true),p,2,true,true);
    const opt=required(alt.rows.find(i=>owner(i.at).x===page.x&&owner(i.at).z===page.z),"opt-in atlas owner");
    const ownHouse=horizonFront(normal,opt);
    if(!ownHouse.ok)throw Error("Opt-in House front missing");
    const slot=required(ownHouse.slot[0],"House atlas slot");
    expect(slot).toBeLessThan(0);
    expect(slot).toBeGreaterThanOrEqual(-64);
    const altMesh=required(opt.meshes.find(m=>m.part==="horizon"),"opt-in mass");
    expect(entryAtlasRows(altMesh.entryCourses)).toBeGreaterThanOrEqual(-slot);
    expect(ownHouse.windows).toEqual(oldHouse.windows);
    const altPanel=horizonFront(a,opt);
    if(!altPanel.ok)throw Error("Default panel mask not retained alongside the atlas");
    expect(altPanel.slot).toEqual([tag]);
    expect(altMesh.positions).toEqual(mesh.positions);
    expect(altMesh.indices).toEqual(mesh.indices);
  }
  console.log("PanelEntranceMask",JSON.stringify({
    seed,id,at:a.at,yaw:a.yaw,tag,width,cores,geometry:[mesh.positions.length/3,mesh.indices.length/3],bytes:h.bytes,
  }));
}

it("masks the earlier photographed native River town and its real Horizon face",async()=>{
  await inspect(23041,true,{x:-1,z:-1},river,[0,1,2]);
},24000);
it("masks a rotated, independently built two-entry panel court",async()=>{
  await inspect(176,false,{x:-1,z:0},pair,[1,2]);
},17000);


it("uses a fail-closed Float32 panel range separate from existing House atlas and taper",()=>{
  for(const [count,bays,share] of [[1,3,.311],[2,10,.159],[8,75,.342]] as const){
    const packed=packPanelEntry(count,bays,share);
    expect(packed).toBeLessThan(-256);
    expect(Math.fround(packed)).toBe(packed);
    const p=required(unpackPanelEntry(packed),"round-trip");
    expect([p.sections,p.periods]).toEqual([count,bays]);
    expect(p.share).toBeLessThanOrEqual(share);
    expect(share-p.share).toBeLessThan(1/4096);
  }
  for(const x of [0,1,2,-1,-64,-256,-257,-65535.5,-99999999,NaN])
    expect(unpackPanelEntry(x)).toBeUndefined();
  expect(packPanelEntry(9,12,.23)).toBe(0);
  expect(packPanelEntry(2,1,.13)).toBe(0);
});
