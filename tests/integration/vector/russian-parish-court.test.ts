import { expect,it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Bounds, type Instance, type Page, type ProjectedMesh, type XZ, type XYZ } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, streets } from "@scenurgy/generation-pack/urban";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { massingOptions } from "../../../asset-packs/generation/urban/infill";
import { distance, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { parishCourt } from "../../../asset-packs/generation/urban/parish/court";
import { parishPlanting } from "../../../asset-packs/generation/urban/parish/planting";
import { extent } from "../../../asset-packs/generation/urban/parish/joins";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const key=(p:XZ)=>p.x+":"+p.z;
const n=(x:number)=>Math.round(x*1e4)/1e4;
const eps=1e-7;
type Hit={lo:number;hi:number;y0:number;y1:number;part:string;from:string};
type Face={a:XYZ;b:XYZ;c:XYZ;part:string;from:string;gx:number;gz:number};
/** Consume the exact indexed visible shell, not shader material masks or AABBs. */
function faces(i:Instance,frame:Instance,keep:(m:ProjectedMesh,part:string)=>boolean):Face[]{
  const pivot=relative(frame.at,frame.yaw,i.at);
  const out:Face[]=[];
  const cos=Math.cos(i.yaw-frame.yaw),sin=Math.sin(i.yaw-frame.yaw);
  for(const m of i.meshes) {
    const v=(k:number):XYZ=>{
      const j=Number(m.indices[k])*3;
      const x=Number(m.positions[j]),z=Number(m.positions[j+2]);
      return {x:pivot.x+cos*x+sin*z,y:i.at.y+Number(m.positions[j+1]),z:pivot.z-sin*x+cos*z};
    };
    for(const s of m.surfaces??[{part:m.part,firstIndex:0,indexCount:m.indices.length}]) {
      if(!keep(m,s.part))continue;
      for(let k=s.firstIndex;k<s.firstIndex+s.indexCount;k+=3) {
        const a=v(k),b=v(k+1),c=v(k+2);
        const ux=b.x-a.x,uz=b.z-a.z,uy=b.y-a.y,vx=c.x-a.x,vz=c.z-a.z,vy=c.y-a.y;
        const area=uz*vx-ux*vz;
        if(area<=eps)continue;
        const gx=(vy*uz-uy*vz)/area,gz=(uy*vx-vy*ux)/area;
        if(Math.hypot(gx,gz)>.35)continue;
        out.push({a,b,c,part:s.part,from:i.id,gx,gz});
      }
    }
  }
  return out;
}
/** Cut upward triangles at a frontage X station so the road mouth and pad
 * derive from the actual navigation surface, not their nominal dimensions. */
function lines(r:Face[],x:number) {
  return r.flatMap<Hit>((t)=>{
    const q=[t.a,t.b,t.c,t.a] as const, s:number[]=[];
    for(let i=0;i<3;i++) {
      const a=q[i]!,b=q[i+1]!,l=a.x-x,m=b.x-x;
      if(Math.abs(l)<=eps)s.push(a.z);
      if(l*m<0&&Math.abs(l)>eps&&Math.abs(m)>eps)s.push(a.z+l/(l-m)*(b.z-a.z));
    }
    const lo=Math.min(...s),hi=Math.max(...s);
    if(hi-lo<=eps)return [];
    const y=(z:number)=>t.a.y+t.gx*(x-t.a.x)+t.gz*(z-t.a.z);
    return [{lo,hi,y0:y(lo),y1:y(hi),part:t.part,from:t.from}];
  });
}
const stairs=(p:string)=>/^(nave|west)\.stairs\.tread\d+$/u.test(p);
const land=(p:string)=>/^(nave|west)\.stairs\.landing$/u.test(p);
const walk=(m:ProjectedMesh,p:string)=>m.material==="routes:walk"||
  (m.material==="routes:kerb"&&p.endsWith(".street-lip"));
const nativePublic=(i:Instance)=>i.providerId==="routes:network"&&
  (i.classId==="road"||i.classId==="junction");

/** Project the real leaf triangles into the same approximate elevated sightline
 * as the editor. Count the union in physical square metres to reject tall
 * but nearly empty twig envelopes without snapshotting renderer pixels. */
function foliageCover(i:Instance):number {
  type Point=readonly [number,number];
  const direction={x:.26,z:-.65}, screenRight={x:.93,z:.37};
  const step=.05, cells=new Set<string>();
  for(const mesh of i.meshes) {
    const vertex=(index:number):Point=>{
      const at=Number(mesh.indices[index])*3;
      const p=offset({x:0,z:0},i.yaw,Number(mesh.positions[at]),Number(mesh.positions[at+2]));
      return [screenRight.x*p.x+screenRight.z*p.z,
        direction.x*p.x+direction.z*p.z+.68*Number(mesh.positions[at+1])];
    };
    const side=(a:Point,b:Point,x:number,y:number)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
    for(const surface of mesh.surfaces??[]) {
      if(!/-leaf-\d+$/u.test(surface.part))continue;
      for(let k=surface.firstIndex;k<surface.firstIndex+surface.indexCount;k+=3) {
        const a=vertex(k),b=vertex(k+1),c=vertex(k+2);
        const xmin=Math.ceil(Math.min(a[0],b[0],c[0])/step),xmax=Math.floor(Math.max(a[0],b[0],c[0])/step);
        const ymin=Math.ceil(Math.min(a[1],b[1],c[1])/step),ymax=Math.floor(Math.max(a[1],b[1],c[1])/step);
        for(let x=xmin;x<=xmax;x++)for(let y=ymin;y<=ymax;y++) {
          const signs=[side(a,b,x*step,y*step),side(b,c,x*step,y*step),side(c,a,x*step,y*step)];
          if(signs.every(v=>v>=-eps)||signs.every(v=>v<=eps))cells.add(x+":"+y);
        }
      }
    }
  }
  return cells.size*step*step;
}

it.each([1,2] as const)("joins the real parish and working public footway at native LOD %s",async(lod)=>{
  const vector=russiaWorldExamples.find(e=>e.name==="Mixed city · American and Russian districts")?.map;
  if(!vector)throw Error("Original signed editor fixture is missing");
  const {prepared,issues}=prepareMap(vector);
  expect(issues).toEqual([]);
  if(!prepared)throw Error("Scene did not validate");
  const design=prepared;
  expect(design.map.seed).toBe(30691);
  expect(design.map.features.some(f=>f.kind==="point"&&f.need?.classId==="church")).toBe(false);
  const noBuild=async()=>{throw Error("A nominal lease scan must not build a provider");};
  const survey=(p:Page)=>{
    const map=design.forPage(p),bounds=pageBounds(p);
    return {map,bounds,reservations:[],surface:surfaceFor(map),
      ...(design.protectedLand&&{protectedLand:design.protectedLand})};
  };
  const around=(bounds:Bounds)=>{
    const map=design.featuresFor(bounds);
    return {map,bounds,reservations:[],surface:surfaceFor(map),
      ...(design.protectedLand&&{protectedLand:design.protectedLand})};
  };
  function candidates(page:Page){
    const {surface,...surveyed}=survey(page);
    const input={...surveyed,page,lod,contextAt:design.contextAt,resolve:noBuild,
      surveyAt:(p:XZ)=>survey(owner(p)),transitAt:around};
    const plan=streets(input,surface);
    const {layout}=publicWay(plan,input,surface);
    const lots=frontages(plan,layout,surface);
    return lots.flatMap(lot=>[...massingOptions(lot,layout,{plan,surface,lots})].flatMap(({slot,options})=>
      options.some(o=>o.providerId==="russia.church")
        ? [{page,lot,slot,plan,layout,surface,options:options.map(o=>o.providerId??o.classId)}] : []));
  }
  const nominated:Array<ReturnType<typeof candidates>[number]>=[];
  for(let z=0;z<=2;z++)for(let x=-4;x<=-2;x++)nominated.push(...candidates({x,z}));
  const imageTarget={x:-430,z:112};
  const ranked=nominated.sort((a,b)=>distance(a.slot.at,imageTarget)-distance(b.slot.at,imageTarget));
  console.log("NOMINATIONS "+JSON.stringify(ranked.map(({page,lot,slot,options})=>({
    page,id:slot.id,source:lot.source,at:slot.at,yaw:n(lot.yaw),corner:lot.station,
    core:lot.centerScore,width:lot.width,depth:lot.depth,roadWidth:lot.roadWidth,options,
  }))));
  expect(ranked.length).toBeGreaterThan(0);
  const trial=ranked[0]!;
  const session=openVectorGeneration(vector);
  const used=new Set<string>(),instances:Instance[]=[];
  async function load(page:Page) {
    if(used.has(key(page)))return;
    if(used.size===2)throw Error("Proof budget exceeds two native owners");
    used.add(key(page));
    const result=await session.page({page,lod});
    expect(result.issues).toEqual([]);
    instances.push(...result.instances);
  }
  await load(trial.page);
  const nativeChurch=instances.find(i=>i.id===trial.slot.id&&i.providerId==="russia.church"&&i.classId==="church");
  if(!nativeChurch)throw Error("Closest parish nomination was not built as a native church");
  const church:Instance=nativeChurch;
  expect(key(owner(church.at))).toBe(key(trial.page));
  const stairF=faces(church,church,(_m,p)=>stairs(p));
  const deckF=faces(church,church,(_m,p)=>land(p));
  const treads=lines(stairF,0);
  expect(treads.some(t=>t.hi>0)).toBe(true);
  expect(lines(deckF,0).length).toBeGreaterThan(0);
  const toe=treads.sort((a,b)=>b.hi-a.hi||a.y1-b.y1)[0]!;
  const toePoint=offset(church.at,church.yaw,0,toe.hi);
  const toward=trial.plan.pieces.flatMap(p=>{
    if(p.classId!=="road"&&p.classId!=="junction")return [];
    const a=relative(church.at,church.yaw,p.at);
    if(a.z<toe.hi-0.8||Math.abs(a.x)>52||a.z>toe.hi+65)return [];
    const projection=p.route.nodes.map(q=>relative(church.at,church.yaw,offset(p.at,p.yaw,q.x,q.z)));
    const abs=(l:number)=>Math.abs(l);
    const cross=projection.some(v=>v.x<=0)&&projection.some(v=>v.x>=0);
    return [{p,weight:(cross?0:25)+a.z-toe.hi+Math.min(abs(a.x),30)*.25}];
  }).sort((a,b)=>a.weight-b.weight);
  // Road pivots may belong to the neighbour even though the geometry reaches
  // our front apron. Choose one other actual owner, never populate a grid.
  function channel(x:number) {
    return lines(instances.filter(nativePublic).flatMap(i=>faces(i,church,walk)),x)
      .filter(q=>q.hi>toe.hi&&q.lo>=toe.hi-0.8&&q.lo<=toe.hi+35).sort((a,b)=>a.lo-b.lo);
  }
  if(!channel(0).length) {
    const other=toward.find(({p})=>key(owner(p.at))!==key(trial.page));
    if(other)await load(owner(other.p.at));
  }
  const pad=instances.find(i=>i.id===church.id+":paving"&&i.providerId==="generation:parish-court");
  if(!pad)throw Error("Built church kept its generic slab, not the fitted public court");
  const apron=faces(pad,church,(_m,p)=>p.endsWith(".walk"));
  const measurements=[-.75,0,.75].map(x=>{
    const q=channel(x)[0];
    if(!q)return {x};
    const covers=lines(apron,x).filter(a=>a.lo<=toe.hi+.002&&a.hi>=toe.hi-.002);
    const m=lines(apron,x).filter(a=>a.hi>=toe.hi-.002&&a.lo<=q.lo+.002);
    let edge=toe.hi;
    for(const a of m.sort((a,b)=>a.lo-b.lo))if(a.lo<=edge+.003)edge=Math.max(edge,a.hi);
    const last=m.filter(a=>a.lo<=q.lo+.003&&a.hi>=q.lo-.003)[0];
    const yAt=(a:Hit,z:number)=>a.y0+(a.y1-a.y0)*(z-a.lo)/(a.hi-a.lo);
    return {x,route:q.from,part:q.part,offset:n(q.lo-toe.hi),y:n(q.y0),
      toeAtPadY:covers.length?n(Math.max(...covers.map(a=>yAt(a,toe.hi)))):null,
      pathGap:n(Math.max(0,q.lo-edge)),pathStep:last?n(Math.abs(q.y0-yAt(last,q.lo))):null,
    };
  });
  const corner=instances.filter(i=>i.classId==="junction"&&nativePublic(i))
    .sort((a,b)=>distance(a.at,toePoint)-distance(b.at,toePoint))[0];
  console.log("PARISH "+JSON.stringify({id:church.id,source:church.source,provider:church.providerId,
    at:church.at,yaw:church.yaw,owners:[...used],lot:{at:trial.lot.at,width:trial.lot.width,
    depth:trial.lot.depth,verge:trial.lot.verge,roadWidth:trial.lot.roadWidth,
    bounds:trial.lot.bounds},params:church.params,pad:pad&&{at:pad.at,params:pad.params},
    toe:{z:n(toe.hi),y:n(toe.y1),part:toe.part,point:toePoint,treads:stairF.length},
    nearestJunction:corner&&{id:corner.id,at:corner.at,distance:n(distance(corner.at,toePoint))},
    measurements}));
  expect(nativePublic(instances.find(i=>i.id===measurements[1]?.route)??church)).toBe(true);
  expect(measurements[1]?.offset).toBeGreaterThan(0);
  expect(church.at).toEqual({x:-209.70355185799033,z:83.37646390537962,y:5.23});
  expect(church.yaw).toBeCloseTo(0.2614064282085747,10);
  expect(church.params?.corners).toBe(4);
  expect(toe.part).toBe("nave.stairs.tread3");
  expect(toe.hi).toBeCloseTo(9.27,4);
  for (const lane of measurements) {
    expect(lane.route).toBeTruthy();
    expect(lane.toeAtPadY).toBeCloseTo(5.23,4);
    expect(lane.pathGap).toBeLessThan(0.003);
    expect(lane.pathStep).toBeLessThan(0.004);
  }
  const rails=instances.filter(i=>i.id.startsWith(church.id+":parish:west-fence-"));
  expect(rails).toHaveLength(2);
  const boxes=rails.map(i=>{
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const mesh of i.meshes)for(let k=0;k<mesh.positions.length;k+=3) {
      const pt=offset(i.at,i.yaw,Number(mesh.positions[k]),Number(mesh.positions[k+2]));
      const p=relative(church.at,church.yaw,pt);
      minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
      minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);
    }
    return {minX,maxX,minZ,maxZ};
  }).sort((a,b)=>a.minX-b.minX);
  expect(boxes[0]!.maxX).toBeLessThan(-1.56);
  expect(boxes[1]!.minX).toBeGreaterThan(1.56);
  expect(boxes.every(p=>p.minZ>toe.hi+2&&p.maxZ<toe.hi+(measurements[1]?.offset??0)-2)).toBe(true);
  const oldPlants=instances.filter(i=>i.id.startsWith(church.id+":parish:plant:"));
  const plants=instances.filter(i=>i.id.startsWith(church.id+":parish:drift:"));
  expect(instances.filter(i=>i.id.startsWith(church.id+":parish:bed:"))).toEqual([]);
  expect(plants.some(i=>i.meshes.some(m=>m.material==="garden-soil"))).toBe(false);
  const body=extent(church);
  if(!body)throw Error("Native church measures no envelope");
  expect(oldPlants).toHaveLength(0);
  const shrubs=plants.filter(i=>i.classId==="shrub"), sedge=plants.filter(i=>i.classId==="grass");
  const cover=shrubs.map(foliageCover);
  if(lod===1) {
    expect(shrubs).toHaveLength(3);
    expect(shrubs.filter(i=>i.id.includes(":flank"))).toHaveLength(2);
    expect(sedge.length).toBeGreaterThanOrEqual(1);
    expect(sedge.length).toBeLessThanOrEqual(3);
    expect(Math.max(...shrubs.map(i=>Number(i.params?.height)))-
      Math.min(...shrubs.map(i=>Number(i.params?.height)))).toBeGreaterThan(.19);
    expect(Math.min(...cover)).toBeGreaterThan(.16);
    expect(cover.reduce((sum,v)=>sum+v,0)).toBeGreaterThan(.92);
    const flank=shrubs.filter(i=>i.id.includes(":flank"));
    expect(distance(flank[0]!.at,flank[1]!.at)).toBeGreaterThan(1.9);
    expect(distance(flank[0]!.at,flank[1]!.at)).toBeLessThan(2.65);
  } else expect(plants).toHaveLength(0);
  const facadeParts=church.meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part));
  expect(facadeParts.filter(part=>/^nave\.(?:south|north|east).*door/u.test(part))).toEqual([]);
  let plantTriangles=0, leafTriangles=0;
  const growth=[];
  for (const plant of plants) {
    let minX=Infinity,maxX=0,minZ=Infinity,maxZ=-Infinity,bottom=Infinity,top=-Infinity;
    for(const m of plant.meshes) {
      plantTriangles+=m.indices.length/3;
      leafTriangles+=(m.surfaces??[]).filter(p=>/-leaf-\d+$|^blade-\d+$/u.test(p.part)).reduce((sum,p)=>sum+p.indexCount/3,0);
      for(let i=0;i<m.positions.length;i+=3) {
        const local=relative(church.at,church.yaw,
          offset(plant.at,plant.yaw,Number(m.positions[i]),Number(m.positions[i+2])));
        minX=Math.min(minX,Math.abs(local.x)); maxX=Math.max(maxX,Math.abs(local.x));
        minZ=Math.min(minZ,local.z);maxZ=Math.max(maxZ,local.z);
        const y=plant.at.y+Number(m.positions[i+1]);
        bottom=Math.min(bottom,y);top=Math.max(top,y);
      }
    }
    expect(maxX).toBeLessThan(trial.lot.width/2-.25);
    expect(minZ).toBeGreaterThan(-trial.lot.depth/2+.39);
    expect(maxZ).toBeLessThan(Math.min(...boxes.map(b=>b.minZ))-.034);
    if(plant.id.includes(":flank")) {
      expect(minX).toBeGreaterThan(body.x+.7);
      expect(maxZ).toBeLessThan(toe.hi-.31);
    } else {
      expect(minX).toBeGreaterThan(3.15);
      expect(minZ).toBeGreaterThan(toe.hi+.42);
    }
    expect(bottom).toBeLessThanOrEqual(plant.at.y+0.008);
    expect(top).toBeGreaterThan(plant.at.y+0.12);
    expect(top).toBeLessThan(plant.at.y+1.55);
    growth.push({child:plant.id.slice(church.id.length+8),width:n(maxX-minX),height:n(top-bottom)});
  }
  expect(plantTriangles).toBeLessThan(14_000);
  if(lod===1) {
    expect(leafTriangles).toBeGreaterThan(1_100);
    const garden={church,lot:trial.lot,bodyHalf:body.x+.42,rear:body.low-.42,toe:toe.hi,
      fence:Math.min(...boxes.map(b=>b.minZ)),seatSide:(-1 as const),hasSeat:true};
    const nope=async()=>{throw Error("An unsuitable side envelope must not ask for nursery stock");};
    expect(await parishPlanting(trial.layout,trial.surface,{region:"russia",plantCover:0},garden,nope)).toBeUndefined();
    expect(await parishPlanting(trial.layout,{...trial.surface,bearing:()=>({min:4.8,max:5.2})},
      {region:"russia",urbanDetail:1},garden,nope)).toBeUndefined();
    const dormant:number[]=[];
    await parishPlanting(trial.layout,trial.surface,{region:"russia",urbanDetail:1,winter:1},garden,
      async(_tag,classId,_x,_z,_w,_d,_y,params)=>{
        if(classId==="shrub")dormant.push(Number(params.density));
        return undefined;
      });
    expect(dormant.length).toBeGreaterThan(0);
    expect(dormant.every(v=>v===0)).toBe(true);
  }
  console.log("GARDEN "+JSON.stringify({lod,plants:plants.length,cover:cover.map(n),plantTriangles,leafTriangles,growth,
    gate:n(boxes[1]!.minX-boxes[0]!.maxX),seats:instances.filter(i=>i.id===church.id+":parish:seat").length}));

  // These negatives share the real church and plot. Removing the native
  // public receiver or shrinking the deed must not fabricate fence/path.
  const oldPad:Instance={...pad,providerId:"base.public-paving",params:{width:32,depth:41.5,rise:.23}};
  expect(await parishCourt(trial.layout,trial.surface,trial.plan.pieces,
    {church,lot:{...trial.lot,width:19}},oldPad,async()=>{throw Error("Cramped lot resolved stock");})).toBeUndefined();
  expect(await parishCourt(trial.layout,trial.surface,trial.plan.pieces,
    {church,lot:trial.lot},oldPad,async()=>undefined)).toBeUndefined();
},38_000);
