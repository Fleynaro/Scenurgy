
import { it } from "vitest";
import { strict as check } from "node:assert";
import { LIMITS, openVectorGeneration, pageBounds, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles, type EnvelopeCache } from "../../../apps/client/games/drive/obstacles";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- sample native contact in the planner's exact geometry frame.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
const context = {era:"modern",region:"russia",density:.71,cost:.42,warmth:.46,urbanDetail:.85} as const;
const fixtures=[
  {seed:138,page:{x:1,z:0},parent:address("~auto:0:0:region","parcel",1,1,"w",0),lods:[0,1,2]},
  {seed:237,page:{x:-1,z:-1},parent:address("~auto:0:0:region","parcel",-2,-1,"w",1),lods:[1]},
] as const;

/** The generic vehicle AABB includes eaves and the porch. Near the stair
 * use the actual native triangles at body height instead of inventing an
 * obstacle over the landing. The doorway itself can remain closed. */
function porchOcclusion(home:Instance, dx:number, a:number, b:number){
  for(const height of [.74,1.16]) for(const mesh of home.meshes) {
    const {indices,positions:p}=mesh;
    for(let i=0;i<indices.length;i+=3){
      const ids=[3*Number(indices[i]),3*Number(indices[i+1]),3*Number(indices[i+2])] as const;
      if(ids.every(k=>Number(p[k+2])<=a)||ids.every(k=>Number(p[k+2])>=b)) continue;
      const slice:{x:number,z:number}[]=[];
      for(const [u,v] of [[ids[0],ids[1]],[ids[1],ids[2]],[ids[2],ids[0]]] as const){
        const y=Number(p[u+1]), yy=Number(p[v+1]);
        if((y<=height)===(yy<=height))continue;
        const t=(height-y)/(yy-y);
        slice.push({x:Number(p[u])+(Number(p[v])-Number(p[u]))*t,z:Number(p[u+2])+(Number(p[v+2])-Number(p[u+2]))*t});
      }
      const [u,v]=slice;
      if(u&&v&&(u.x<=dx)!==(v.x<=dx)){
        const q=u.z+(v.z-u.z)*(dx-u.x)/(v.x-u.x);
        if(q>a&&q<b)return true;
      }
    }
  }
  return false;
}

for (const f of fixtures) it("keeps both private door approaches and fence joints on seed " + String(f.seed), async () => {
  const match = russiaWorldExamples.find(x=>x.map.seed===f.seed&&!x.map.features.length)?.map;
  const map:VectorMap=match??{version:1,mode:"exterior",seed:f.seed,context,features:[]};
  const session=openVectorGeneration(map);
  for(const lod of f.lods){
    const stamp={page:f.page,lod,epoch:1,revision:1} as const;
    const result=await session.page({page:f.page,lod});
    const bytes=packetBytes(readPacket({stamp,result,elapsedMs:0},stamp));
    const group=result.instances.filter(i=>i.id.startsWith(f.parent+":private-sector:"));
    const houses=group.filter(i=>i.classId==="house");
    const paving=group.filter(i=>i.params?.layout==="garden-home");
    const fences=group.filter(i=>i.classId==="fence");
    check.deepEqual(result.issues,[]);
    check.ok(bytes<=LIMITS.pageBytes);
    check.equal(houses.length,2);
    check.equal(paving.length,2);
    check.equal(new Set(houses.map(i=>i.providerId)).size,2);
    check.ok(Math.abs(Number(paving[0]?.params?.depth)-Number(paving[1]?.params?.depth))>1.3);
    const grid=new SurfaceGrid(pageBounds(f.page)), cache:EnvelopeCache=new WeakMap();
    const occ=[...result.instances.flatMap(row=>[...obstacles(row,cache)])].filter(b=>b&&b.yMin<6.9&&b.yMax>5.29);
    for(const i of result.instances) if (i.classId==="road"||i.classId==="public-paving")
      for(const m of i.meshes) Array.from(grid.add(i,m));
    let contacts=0, joints=0;
    for(const home of houses) {
      const area=paving.find(p=>p.id===home.id+":paving");
      check.ok(area);
      const depth=Number(area.params?.depth), end=depth/2;
      const start=end-Number(area.params?.apron)-Number(area.params?.garden);
      const wall=relative(area.at,area.yaw,home.at);
      check.ok(Math.abs(wall.x)<1e-4);
      check.ok(Math.abs(wall.z+Number(home.params?.depth)/2-start)<.03);
      for(const dx of [-.47,0,.47])
        check.ok(!porchOcclusion(home,dx,Number(home.params?.depth)/2+.28,Number(home.params?.depth)/2+end-start+.55),
          "native porch beam intersects doorway approach");
      for(let z=start+.28;z<=end+.55;z+=.22) for(const dx of [-.47,0,.47]){
        const p=offset(area.at,area.yaw,dx,z);
        const touch=grid.sample(p.x,p.z,5.23);
        const blocked=occ.find(b=>{
          if (!b || b.id===home.id) return false;
          const sq=relative(b,b.yaw,p);
          return Math.abs(sq.x)<b.halfWidth+.018&&Math.abs(sq.z)<b.halfLength+.018;
        });
        if(!touch||Math.abs(touch.y-5.23)>.022||touch.kind!=="walk"||blocked)
          throw Error("wrong frontage "+JSON.stringify({seed:f.seed,lod,home:home.id,dx,z,start,end,touch,blocked,p}));
        contacts++;
      }
      const perimeter=fences.filter(i=>i.id.startsWith(home.id+":fence:")).sort((a,b)=>a.id.localeCompare(b.id));
      check.ok(perimeter.length>=4);
      const legs=(i:Instance):[number,number,number][]=>{
        const raw:unknown=JSON.parse(String(i.params?.survey));
        check.ok(Array.isArray(raw));
        return raw.map((part:unknown) => {
          check.ok(Array.isArray(part)&&part.length===3&&part.every(n=>typeof n==="number"));
          return [Number(part[0]),Number(part[1]),Number(part[2])];
        });
      };
      for(let k=1;k<perimeter.length;k++){
        const a=perimeter[k-1],b=perimeter[k];
        check.ok(a&&b);
        const end=legs(a).at(-1),start=legs(b)[0];
        check.ok(end&&start);
        const p=offset(a.at,a.yaw,end[0],end[2]),q=offset(b.at,b.yaw,start[0],start[2]);
        check.ok(Math.hypot(p.x-q.x,p.z-q.z)<1e-5);
        check.ok(a.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("pier."+String(legs(a).length-1)+"."))));
        check.ok(b.meshes.every(m=>!m.surfaces?.some(s=>s.part.startsWith("pier.0."))));
        joints++;
      }
    }
    check.ok(contacts >= 370);
    check.ok(joints >= 10);
  }
}, 30_000);


it("does not reserve a split sector through authored zero density, another region or zero detail", async () => {
  const primary=fixtures[0], witness=russiaWorldExamples.find(x=>x.map.seed===primary.seed&&!x.map.features.length)?.map;
check.ok(witness);
const points=(x:number,z:number)=>[{x:x-.12,z:z-.9},{x:x+.12,z:z-.9},{x:x+.12,z:z+.9},{x:x-.12,z:z+.9}];
const blockedMap:VectorMap={...witness,features:[{id:"Author-No-Build",kind:"area",role:"context",priority:3,
  context:{density:0},points:points(215.17,79.18)}]};
for(const [tag,map] of [
  ["painted interior ribbon",blockedMap],
  ["regional override",{...witness,context:{...witness.context,region:"american"}}],
  ["detail zero",{...witness,context:{...witness.context,urbanDetail:0}}],
] as const) {
  const result=await openVectorGeneration(map).page({page:primary.page,lod:1});
  check.deepEqual(result.issues,[]);
  check.ok(result.instances.every(i=>!i.id.startsWith(primary.parent+":private-sector:")),tag);
  const old=result.instances.find(i=>i.id===primary.parent);
  // This hard off-lot override is already an unbuilt address in the exact
  // pre-subdivision drawing. The split must not resurrect either owner.
  if (tag === "painted interior ribbon") check.equal(old, undefined);
}
}, 30_000);
