import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";
import { openVectorGeneration, owner, pageBounds, type Area, type Feature, type Line, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";

const pad = ({x,z}: XZ)=>x+":"+z;
const round = ({x,z}:XZ):XZ=>({x:Math.round(1000*x)/1000,z:Math.round(1000*z)/1000});

/** @returns An editable 4-corner feature in the road survey plane, not a placement reservation. */
function box(at:XZ,yaw:number,wide:number,long:number) {
  return [[-wide/2,-long/2],[wide/2,-long/2],[wide/2,long/2],[-wide/2,long/2]]
    .map(([x=0,z=0])=>round(offset(at,yaw,x,z)));
}

type PageJob = Parameters<ReturnType<typeof openVectorGeneration>["page"]>[0];
/** @returns Original collectors, both complete editor towns and matching regional controls. */
function drawing(seed:number, eastX:number, angle:number, bias:number, region:"russia"|"american") {
  const west={x:-338,z:-158}, east={x:eastX,z:260};
  const left:Area={kind:"area",role:"settlement",id:"west-village",points:box(west,0,227,227),
    context:{region:"russia",density:.53}};
  const right:Area={kind:"area",role:"city",id:"east-town",points:box(east,0,299,291),
    context:{region,density:.66}};
  const line=(at:XZ,r:number,yaw:number,id:string,width:number):Line=>({
    kind:"line",role:"road",id,width,points:[round(offset(at,yaw,-9,-r)),round(offset(at,yaw,7,r))],
  });
  const a=line(west,67,angle,"first-collector",11.4),
    b=line({x:east.x-bias,z:east.z-.63*bias},bias?70:105,angle+.15,"second-collector",13.7);
  const map:VectorMap={version:1,mode:"exterior",seed,
    context:{region:"russia",era:"modern",density:.55,urbanDetail:.68},features:[left,right,a,b]};
  return {map, west, east};
}

function authored(map:VectorMap,at:XZ) {
  const p=prepareMap(map);
  assert.deepEqual(p.issues,[]);assert(p.prepared);
  // The optional connector belongs to prepared stock, not to the editor.
  const canonical=validateMap(map).map;
  assert(canonical);
  for(const signed of canonical.features){
    const retained:Feature|undefined=p.prepared.map.features.find(f=>f.id===signed.id);
    if(signed.kind==="line"&&signed.role==="road"){
      // Existing signed normalization may extend a route at either end;
      // all explicitly drawn stations must remain, in order.
      assert(retained?.kind==="line");
      let i=0;
      for(const q of retained.points)
        if(pad(q)===pad(signed.points[i]??{x:NaN,z:NaN}))++i;
      assert.equal(i,signed.points.length);
    } else assert.deepEqual(retained,signed);
  }
  const features=p.prepared.forPage(owner(at)).features;
  return {p:p.prepared,list:features.filter((f):f is Line=>
    f.kind==="line"&&f.id.startsWith("~auto:rural-road:town-pair:"))};
}

function scenario(seed:number, width:number, shift=0, biasAngle=0) {
  const draw=seed===149?drawing(seed,268,1.34,0,"russia"):drawing(seed,224,.45,38,"american");
  const path=authored(draw.map,draw.west).list[0];
  assert(path);
  const i=Math.floor(path.points.length/2);
  const dir=heading(path.points[0]!,path.points.at(-1)!);
  const original=interpolate(path.points[i]!,path.points[i+1]!,.5);
  const mid=offset(original,dir,0,shift);
  const river:Line={kind:"line",role:"river",id:"editor-freshwater-corridor",width,
    points:[offset(mid,dir+biasAngle,-550,0),offset(mid,dir+biasAngle,550,0)]};
  return {...draw, path, mid, dir, river};
}

type TestWorld = ReturnType<typeof scenario>;
/** @param fixture - Two normal signed towns with a separate original river.
 * @param lod - Native mesh detail, not an abstract planning representation. */
async function drive(fixture: TestWorld, lod: 0 | 2, reopen?: VectorMap) {
  const {map,west,mid,river}=fixture;
  const withWater=reopen??{...map,features:[...map.features,river]};
  const {p,list}=authored(withWater,west);
  assert.equal(list.length,1);
  const road=list[0]!, width=road.width!;
  const sky=new Set(road.points.map(q=>pad(owner(q))));
  assert(sky.size>=3);
  const surface=surfaceFor(p.featuresFor({min:{x:mid.x-320,z:mid.z-320},max:{x:mid.x+320,z:mid.z+320}}));
  const across:XZ[]=[], samples=new Map<string,PageJob["page"]>();
  function take(at:XZ) { const q=owner(at);samples.set(pad(q),q); }
  for(const [i,a] of road.points.entries()) {
    const b=road.points[i+1]; if(!b)break;
    const len=distance(a,b),yaw=heading(a,b),steps=Math.ceil(len/.7);
    for(let j=0;j<=steps;j++){
      for(const side of [-2,-.55,.55,2]) {
        const point=offset(a,yaw,side,len*j/steps);
        take(point);
        if((i===0 && len*j/steps<9)||(i===road.points.length-2 && len*(steps-j)/steps<9))continue;
        across.push(point);
      }
    }
  }
  for(const f of map.features){
    if(f.kind!=="line"||f.role!=="road")continue;
    for(const p of f.points)take(p);
    for(const [a,b] of f.points.slice(1).map((b,i)=>[f.points[i]!,b] as const))
      for(const t of [.25,.5,.75])take(interpolate(a,b,t));
  }
  for(const q of [...samples.values()].reverse()){
    const b=pageBounds(q), after={x:(b.min.x+b.max.x)/2,z:(b.min.z+b.max.z)/2};
    // Native owner handoffs cannot flip which geometry serves the water.
    assert.deepEqual(authored(withWater,after).list, [road]);
  }
  const minX=8*Math.floor((Math.min(...road.points.map(p=>p.x))-100)/8);
  const minZ=8*Math.floor((Math.min(...road.points.map(p=>p.z))-100)/8);
  const radius=8*Math.ceil((Math.max(...road.points.map(p=>Math.max(p.x-minX,p.z-minZ)))+100)/8);
  const grip=new SurfaceGrid({min:{x:minX,z:minZ},max:{x:minX+radius,z:minZ+radius}});
  const run=openVectorGeneration(withWater);
  const all=new Map<string,Awaited<ReturnType<typeof run.page>>["instances"][number]>();
  for(const p of samples.values()){
    const f=await run.page({page:p,lod});
    assert.deepEqual(f.issues,[]);
    for(const i of f.instances){
      if(i.providerId!=="routes:network")continue;
      assert(!all.has(i.id),"Duplicate native occurrence across signed page owners");
      all.set(i.id,i);
      for(const mesh of i.meshes)if(mesh.material==="routes:road") {
        for (const _ of grip.add(i,mesh)) { /* production tyre grid */ }
      }
    }
  }
  const bridges=[...all.values()].filter(i=>i.classId==="bridge");
  assert.equal(bridges.length,1);
  const bridge=bridges[0]!;
  assert.equal(bridge.source,road.id);
  assert(Math.abs(bridge.at.y-5.08)<.01);
  assert(bridge.meshes.some(m=>m.material==="routes:road")&&bridge.meshes.some(m=>m.positions.some(
    (value,index)=>index%3===1&&value+bridge.at.y < -.75,
  )),"The native deck needs support below the water, not just a painted roadway");
  let flooded=0, lowest=Infinity;
  for(const pt of across){
    const sample=grip.sample(pt.x,pt.z);
    assert(sample?.kind==="road"&&sample.y>5.03&&sample.y<5.19,`Missing tyre contact at ${pad(pt)}`);
    if(surface.waterAt(pt)!==undefined){
      ++flooded; lowest=Math.min(lowest,sample.y);
      assert(distance(bridge.at,pt)<40,"Another wet course escaped the audited deck");
    }
  }
  assert(flooded>=60&&across.length>=1300&&lowest>5.03&&width>=6.8&&samples.size>=4);
  for(const source of ["first-collector","second-collector"]){
    assert([...all.values()].some(i=>i.classId==="road"&&i.source===source),"Signed collector vanished");
  }
  for(const q of [road.points[0]!,road.points.at(-1)!]){
    assert([...all.values()].some(i=>i.classId==="junction"&&distance(i.at,q)<.01&&Number(i.params?.exits)>=3),
      "Both ends must enter original town junctions, not dead-end near them");
  }
  console.info("freshwater-route",{ seed:map.seed, lod, owners:samples.size,wheels:across.length,
    overWater:flooded,nativeBridge:bridge.id, width });
  const occurrences=[bridge,...[...all.values()].filter(i=>i.classId==="junction"&&
    [road.points[0]!,road.points.at(-1)!].some(p=>distance(i.at,p)<.01))];
  assert.equal(occurrences.length,3);
  const native=occurrences.map(i=>{
    const hash=createHash("sha256");
    hash.update(JSON.stringify([i.id,i.at,i.yaw,i.params]));
    for(const m of i.meshes){
      hash.update(m.material);
      for(const a of [m.positions,m.indices,m.normals]){
        if(a)hash.update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));
      }
    }
    return {id:i.id,geometry:hash.digest("hex")};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {road,native,owners:samples.size,wheels:across.length,overWater:flooded,lowest};
}

it("connects authored towns across one supported freshwater reach, including wheels and mesh bearings",async()=>{
  await drive(scenario(120,28),2);
},60_000);

it("leaves lakes, sea, an oblique reach, a confluence and a wider river out of auto-bridge stock",()=>{
  const f=scenario(120,28);
  const strip=(id:string, role: "lake"|"sea"):Area=>({kind:"area",role,id,points:box(f.mid,f.dir,1100,31)});
  const candidate=(features:VectorMap["features"])=>authored({...f.map,features:[...f.map.features,...features]},f.west).list;
  for(const [tag,features] of [
    ["lake",[strip("editor-lake","lake")]],
    ["sea",[strip("editor-sea","sea")]],
    ["oblique", [scenario(120,28,0,.86).river]],
    ["wide", [{...f.river,width:78}]],
    ["two-reaches",[f.river,{...f.river,id:"next-river",points:f.river.points.map(p=>offset(p,f.dir,0,50))}]],
    ["confluence",[f.river,{...f.river,id:"joined-tributary",points:[offset(f.mid,f.dir,21,0),offset(f.mid,f.dir,9,146)]}]],
    ["signed-recreation-zone",[f.river,{kind:"area",role:"district",id:"signed-river-reserve",
      points:box(f.mid,f.dir,325,82),context:{landUse:"industrial"}}]],

  ] as const) assert.deepEqual(candidate(features),[],tag);
},45_000);

it("does not erase a signed route over the same reach, or compete with it",()=>{
  const f=scenario(120,28);
  const manual:Line={kind:"line",role:"road",id:"signed-crossing",width:9,
    points:[offset(f.mid,f.dir,76,-105),offset(f.mid,f.dir,76,105)]};
  const input={...f.map,features:[...f.map.features,f.river,manual]};
  const selected=authored(input,f.west);
  assert.deepEqual(selected.list,[]);
  const expected=prepareMap({...f.map,features:[...f.map.features,f.river,manual]}).prepared?.map.features.find(f=>f.id===manual.id);
  assert(expected);
  assert.deepEqual(selected.p.forPage(owner(f.mid)).features.find(f=>f.id===manual.id),expected);
},45_000);

it("does not replace a usable old dry road just because a river is visible nearby",()=>{
  const f=scenario(120,28);
  // Entire water trace remains on one side; every old owner and the
  // previously proven traveller's dry centreline must be byte-identical.
  const away:Line={...f.river,points:[offset(f.mid,f.dir,115,-120),offset(f.mid,f.dir,115,120)]};
  const input={...f.map,features:[...f.map.features,away]};
  assert.deepEqual(authored(input,f.west).list,[f.path]);
});
it("refuses an otherwise straight freshwater reach with unsupported undisturbed approaches",()=>{
  const f=scenario(149,28);
  assert.deepEqual(authored({...f.map,features:[...f.map.features,f.river]},f.west).list,[]);
});



it("reopens the editor's working bridge, a separate continued river and a separate lake",async()=>{
  const base=scenario(120,28);
  const extra:Line={kind:"line",role:"river",id:"editor-separate-river",width:18,continuation:"end",
    points:[{x:1010,z:-754},{x:1192,z:-754}]};
  const lake:Area={kind:"area",role:"lake",id:"editor-separate-lake",
    points:box({x:788,z:-1045},.18,111,92)};
  const augmented={...base.map,features:[...base.map.features,base.river,extra,lake]};
  const editor=validateMap(augmented).map;assert(editor);
  // The editor exports its admitted drawing as JSON, not prepared tails
  // or generated instances; the import path validates the parsed document.
  const saved=JSON.stringify(editor);
  assert(!saved.includes("~auto:"));
  const reopened=validateMap(JSON.parse(saved) as unknown).map;assert(reopened);
  assert.deepEqual(reopened,editor);
  const reopen=authored(reopened,base.west).p;
  const donor=reopen.map.features.find(f=>f.id===extra.id);
  assert.deepEqual(donor,editor.features.find(f=>f.id===extra.id));
  assert(donor?.kind==="line"&&donor.continuation==="end");
  const last=donor.points.at(-1)!;
  const after=reopen.forPage(owner(last)).features.find(f=>f.id==="~auto:river-extension:editor-separate-river:end");
  assert(after?.kind==="line"&&after.role==="river");
  assert.equal(after.width,donor.width);
  assert.deepEqual(after.points[0],last);
  assert(after.points.length>=5&&distance(after.points.at(-1)!,last)>96);
  const tangent=heading(donor.points[0]!,last);
  assert(Math.cos(heading(last,after.points[1]!)-tangent)>.99999);
  const witness=interpolate(after.points[1]!,after.points[2]!,.5);
  const water=surfaceFor(reopen.featuresFor({min:{x:646,z:-1175},max:{x:1730,z:-410}}));
  assert(water.waterAt(witness)!==undefined&&water.waterAt({x:788,z:-1045})!==undefined);
  assert.equal(water.waterAt({x:896,z:-874}),undefined,"Separate water must keep dry land between the sources");
  const old=await drive(base,2), next=await drive(base,2,reopened);
  assert.deepEqual(next,old,"Far bridge, both original outlets, course and tyre contact must be unchanged");
  console.info("bridge-editor-reopen",{seed:editor.seed,bridge:next.native[0]?.id,unchangedActors:next.native.length,
    sameTyres:next.wheels,sameOverWater:next.overWater,continuedRiver:after.id,tailMetres:distance(last,after.points.at(-1)!)});
},60_000);



/** A narrow auto-certified country bridge must not trade away a through
 * lane for a sidewalk that has no receiving path on either bank. Check
 * physical native asphalt, not counts or colour from a preview. */
async function fullDeckSection(width: number, shift: number, lod: 0 | 2) {
  const f = scenario(120, width, shift);
  const map = { ...f.map, features: [...f.map.features, f.river] };
  const { list, p } = authored(map, f.west);
  assert.equal(list.length, 1);
  const road = list[0]!;
  assert.equal(road.width, 7);
  const crop = { min: offset(f.mid, 0, -112, -112), max: offset(f.mid, 0, 112, 112) };
  const land = surfaceFor(p.featuresFor(crop));
  const job = openVectorGeneration(map), pages = new Map<string, PageJob["page"]>();
  for (const s of [-85, -45, 0, 45, 85]) for (const side of [-9, 0, 9]) {
    const q = owner(offset(f.mid, f.dir, side, s)); pages.set(pad(q), q);
  }
  const instances = [];
  for (const page of pages.values()) {
    const pack = await job.page({ page, lod, crop });
    assert.deepEqual(pack.issues, []);
    instances.push(...pack.instances.filter(i => i.source === road.id &&
      (i.classId === "road" || i.classId === "bridge" || i.classId === "junction")));
  }
  const decks = instances.filter(i => i.classId === "bridge");
  assert.equal(decks.length, 1);
  const deck = decks[0]!;
  assert.equal(new Set(instances.map(i => i.id)).size, instances.length);
  const asphalt = deck.meshes.find(m => m.material === "routes:road");
  assert(asphalt);
  const lanes = new Set(asphalt.surfaces?.map(f => /\.lane\.([0-9]+)$/.exec(f.part)?.[1]));
  assert.deepEqual(lanes, new Set(["0", "1"]));
  assert(!deck.meshes.some(i => i.material === "routes:walk"));
  const metal = deck.meshes.find(m => m.material === "routes:parapet");
  const slab = deck.meshes.find(m => m.material === "routes:slab");
  const piers = deck.meshes.find(m => m.material === "routes:shaft");
  assert(metal && slab && piers, "keep the real parapets, deck and two sets of bearings");
  const foundations = piers.surfaces?.filter(f => f.part.endsWith(".column") && f.indexCount > 0) ?? [];
  assert.equal(foundations.length, 2);
  let left = Infinity, right = -Infinity, first = Infinity, last = -Infinity;
  for (let i = 0; i < asphalt.positions.length; i += 3) {
    const x = asphalt.positions[i]!, z = asphalt.positions[i + 2]!;
    left = Math.min(left, x); right = Math.max(right, x);
    first = Math.min(first, z); last = Math.max(last, z);
  }
  assert(Math.abs(left + 3.25) < .0005 && Math.abs(right - 3.25) < .0005);
  const center = offset(deck.at, deck.yaw, 0, (first + last) * .5);
  assert(land.waterAt(center) !== undefined, "this must exercise the actual wet deck");
  const native = new SurfaceGrid(crop);
  for (const i of instances)
    for (const m of i.meshes) if (m.material === "routes:road")
      for (const _ of native.add(i, m)) void _;
  let wheelContacts = 0, overWater = 0;
  // Two opposing cars, each at its native lane centre ±1.625 m with
  // a 1.85 m tyre track. See both abutments and the unbroken dry approaches.
  for (const side of [-2.55, -.7, .7, 2.55]) for (let z = first - 11; z <= last + 11; z += .155) {
    const p = offset(deck.at, deck.yaw, side, z), hit = native.sample(p.x, p.z);
    assert(hit?.kind === "road" && Math.abs(hit.y - 5.08) < .008, JSON.stringify({ width, shift, lod, side, z, hit }));
    if (land.waterAt(p) !== undefined) overWater++;
    wheelContacts++;
  }
  assert(overWater > 490);
  return { width, shift, lod, span: last - first, lanes: [3.25, 3.25], wheelContacts, overWater };
}

it("continues two full opposed rural lanes over both native abutments without widening or losing barriers", async () => {
  for (const [width, shift] of [[28, 0], [26, -14]] as const) for (const lod of [0, 2] as const)
    console.info("editor-bridge-lane-section", JSON.stringify(await fullDeckSection(width, shift, lod)));
}, 60_000);

it("retains both original sidewalks and parapets on an independently signed bridge", async () => {
  const f = scenario(120, 28);
  const manual: Line = { id: "manual-footway-bridge", kind: "line", role: "road", width: 9,
    points: [offset(f.mid, f.dir, 76, -105), offset(f.mid, f.dir, 76, 105)] };
  const map = { ...f.map, features: [...f.map.features, f.river, manual] };
  const selected = authored(map, f.west);
  assert.deepEqual(selected.list, []);
  const center = offset(f.mid, f.dir, 76, 0);
  const pages = [center, ...[-76, 76].flatMap(x => [-76, 76].map(z => offset(center, 0, x, z)))].map(owner);
  const native = openVectorGeneration(map);
  const seen = new Set<string>();
  for (const page of pages) {
    const id = pad(page);
    if (seen.has(id)) continue;
    seen.add(id);
    const frame = await native.page({ page, lod: 2 });
    assert.deepEqual(frame.issues, []);
    for (const item of frame.instances.filter(i => i.classId === "bridge" && i.source === manual.id)) {
      const walks = item.meshes.find(m => m.material === "routes:walk")?.surfaces ?? [];
      assert(walks.some(s => s.part.includes(".left.sidewalk") && s.indexCount > 0));
      assert(walks.some(s => s.part.includes(".right.sidewalk") && s.indexCount > 0));
      assert(item.meshes.some(m => m.material === "routes:parapet" && m.indices.length > 0));
      seen.add(item.id);
    }
  }
  assert([...seen].filter(id => id.startsWith("[")).length >= 2);
}, 45_000);

