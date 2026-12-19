import {strict as check} from "node:assert";
import {it} from "vitest";
import {openVectorGeneration,type VectorMap,type Instance,type Lod} from "@scenurgy/generation-pack";
import {ResidentGround} from "../../../apps/client/games/drive/ground";
// eslint-disable-next-line no-restricted-imports -- use the real signed native lot frame.
import {address,offset,relative} from "../../../asset-packs/generation/urban/metric";
const f=[
 {seed:162,cost:.42,landUse:"mixed",ax:65,az:-162,page:{x:0,z:-2},road:{x:0,z:-2},id:address("~auto:0:0:region","parcel",1,-1,"s",1),expected:["play-slide","pergola","bench"]},
 {seed:273,cost:.26,landUse:"residential",ax:24,az:-113,page:{x:0,z:-1},road:{x:0,z:-2},id:address("~auto:0:0:region","parcel",0,-1,"e",1),expected:["swing","sandpit","bench"]},
] as const;
for(const a of f)it("publishes the measured alternative with established routes and uses on "+String(a.seed),async()=>{
 const root=a.id+":long-residential-court:";
 const added=(i:Instance)=>i.id.startsWith(root+"kit-");
 const draw=(urbanDetail:number,declared=true):VectorMap=>({version:1,mode:"exterior",seed:a.seed,
  features:declared?[{id:"family-district-context",kind:"area",role:"context",context:{landUse:a.landUse,cost:a.cost},
    points:[{x:a.ax-29,z:a.az-29},{x:a.ax+29,z:a.az-29},{x:a.ax+29,z:a.az+29},{x:a.ax-29,z:a.az+29}]}]:[],
  context:{region:"russia",era:"modern",density:.71,urbanDetail,cost:a.cost,warmth:.46}});
 const by=(rr:readonly Instance[],role:string)=>{const v=rr.find(p=>p.id===root+role);check.ok(v,role);return v;};
 for(const lod of [1,2,0] as readonly Lod[]){
  const world=openVectorGeneration(draw(.85)),r=await world.page({page:a.page,lod});
  check.deepEqual(r.issues,[]);
  const extras=r.instances.filter(added);
  const pieces=extras.filter(i=>!i.id.startsWith(root+"kit-floor-"));
  const floors=extras.filter(i=>i.id.startsWith(root+"kit-floor-"));
  check.deepEqual(pieces.map(i=>i.classId).sort(),[...a.expected].sort());
  check.ok(floors.length>=3&&floors.length<=20);
  const addedTriangles=extras.reduce((n,i)=>n+i.meshes.reduce((sum,m)=>sum+m.indices.length/3,0),0);
  check.ok(addedTriangles<=([10450,5950,2580] as const)[lod]);
  for(const role of ["yard-lawn","yard-seat","yard-planted-edge","bar-1","bar1"])
    check.ok(by(r.instances,role).meshes.length>0);
  check.ok(!r.instances.some(i=>i.id===root+"yard-activity"||i.id===root+"yard-sand"));
  const receiving=a.road.z===a.page.z?r:await world.page({page:a.road,lod});
  check.deepEqual(receiving.issues,[]);
  const all=[...new Map([...r.instances,...receiving.instances].map(v=>[v.id,v])).values()];
  const surface=new ResidentGround({center:a.page,radius:1,instances:all});
  const deck=by(r.instances,"parking");check.equal(deck.params?.bays,10);
  if(receiving!==r)check.ok(!receiving.instances.some(i=>i.id.startsWith(root+"kit-")));
  const courses=[...floors,...["path-1","path1","yard-access","yard-play","yard-rest"].map(role=>by(r.instances,role))];
  const patches=courses.map(i=>{
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(const m of i.meshes)for(let k=0;k<m.positions.length;k+=3){
      const p=relative(deck.at,deck.yaw,offset(i.at,i.yaw,Number(m.positions[k]),Number(m.positions[k+2])));
      x0=Math.min(x0,p.x);z0=Math.min(z0,p.z);x1=Math.max(x1,p.x);z1=Math.max(z1,p.z);
    }
    return {i,x0,z0,x1,z1};
  });
  const patchesBy=(id:string)=>patches.find(p=>p.i.id===root+id)!;
  const gate=patchesBy("yard-access"), nearLeft=patchesBy("path-1"),nearRight=patchesBy("path1");
  const face=(q:typeof gate,k:number)=>q.x0+(q.x1-q.x0)*k;
  const bx=(nearRight.x0+nearRight.x1)/2;
  const left=Math.abs(face(nearLeft,.5)-face(gate,.5))<Math.abs(bx-face(gate,.5));
  const hand=left?-1:1,edge=left?nearLeft.x0:nearRight.x1,entryZ=(gate.z0+gate.z1)/2;
  const datum=by(r.instances,"yard-access").at.y;
  const top=(x:number)=>datum+.23-(.23-.035)*Math.min(1,Math.max(0,hand*(x-edge)/2.85));
  // Traverse the actual index, not a declared radius or metadata box. At
  // 10 cm stations the stroller must never fall through a crack, leap up
  // a kerb, or lose a surface at the change between public and yard paving.
  for(let i=0;i<=35;i++)for(const dz of [-.45,0,.45]){
    const x=edge+hand*(i/10-.12),world=offset(deck.at,deck.yaw,x,entryZ+dz);
    const hit=surface.sample(world.x,world.z,top(x));
    check.ok(hit?.kind==="walk"&&Math.abs(hit.y-top(x))<.012,JSON.stringify({a:a.seed,lod,i,dz,hit,x,edge,entryZ,top:top(x)}));
  }
  const shares=(a:typeof gate,b:typeof gate)=>{
    const xa=Math.max(a.x0,b.x0),xb=Math.min(a.x1,b.x1),za=Math.max(a.z0,b.z0),zb=Math.min(a.z1,b.z1);
    if(!(xb>=xa-.0001&&zb>=za-.0001&&(xb-xa>.12||zb-za>.12)))return false;
    const reach=xb-xa>=zb-za;
    return [.18,.5,.82].every(t=>{
      const x=reach?xa+(xb-xa)*t:(xa+xb)/2;
      const w=offset(deck.at,deck.yaw,x,reach?(za+zb)/2:za+(zb-za)*t);
      const hit=surface.sample(w.x,w.z,top(x));
      return hit?.kind==="walk"&&Math.abs(hit.y-top(x))<.012;
    });
  };
  const reached=new Set([left?nearLeft:nearRight]);
  for(let n=0;n<patches.length;n++)for(const p of patches)
    if([...reached].some(other=>other!==p&&shares(p,other)))reached.add(p);
  let probes=0;
  for(const p of patches.filter(q=>q.i.id!==nearLeft.i.id&&q.i.id!==nearRight.i.id)){
    check.ok(reached.has(p),"unreachable "+p.i.id);
    for(const m of p.i.meshes)for(let k=0;k<m.indices.length;k+=3){
      const abc=[0,1,2].map(j=>{const v=m.indices[k+j]!*3;return [m.positions[v]!,m.positions[v+1]!,m.positions[v+2]!] as const;});
      const [a,b,c]=abc;
      check.ok(a&&b&&c);
      if(Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))<.000001)continue;
      const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
      const wp=offset(p.i.at,p.i.yaw,x,z),height=p.i.at.y+(a[1]+b[1]+c[1])/3;
      const hit=surface.sample(wp.x,wp.z,height);
      check.ok(hit?.kind==="walk"&&Math.abs(hit.y-height)<.012);
      probes++;
    }
  }
  check.ok(probes>30);
  for(const p of [...pieces,by(r.instances,"yard-seat")]){
    const pos=relative(deck.at,deck.yaw,p.at);
    check.ok([...reached].some(b=>pos.x>=b.x0-.0001&&pos.x<=b.x1+.0001&&pos.z>=b.z0-.0001&&pos.z<=b.z1+.0001));
    const hit=surface.sample(p.at.x,p.at.z,p.at.y);
    check.ok(hit?.kind==="walk"&&Math.abs(hit.y-p.at.y)<.011,JSON.stringify({seed:a.seed,lod,role:p.classId,hit}));
    // Actual shoe/column/frame foot vertices, not just the nominal pivot.
    let bottom=Infinity;
    for(const m of p.meshes)for(let k=1;k<m.positions.length;k+=3)bottom=Math.min(bottom,m.positions[k]!);
    let supports=0;
    for(const m of p.meshes)for(let k=0;k<m.positions.length;k+=3){
      if(m.positions[k+1]!>bottom+.003)continue;
      const foot=offset(p.at,p.yaw,m.positions[k]!,m.positions[k+2]!);
      const support=surface.sample(foot.x,foot.z,p.at.y+bottom);
      check.ok(support?.kind==="walk"&&Math.abs(support.y-(p.at.y+bottom))<.016,
        JSON.stringify({role:p.id,foot,bottom,support,base:p.at.y}));
      supports++;
    }
    check.ok(supports>=2);
    check.ok(p.at.y-datum<.055,"an inset playground cannot retain the old 23 cm plinth");
  }
  console.log("FAMILY_CONTACT",{seed:a.seed,lod,probes,ramp:108,pieces:pieces.length,addedTriangles});
 }
 const tight=await openVectorGeneration(draw(.78)).page({page:a.page,lod:1});
 check.ok(!tight.instances.some(added));
 check.ok(by(tight.instances,"yard-activity").meshes.length>0);
 if(a.seed===162){
   const unchanged=await openVectorGeneration(draw(.85,false)).page({page:a.page,lod:1});
   check.ok(!unchanged.instances.some(added));
   check.ok(by(unchanged.instances,"yard-activity").meshes.length>0);
 }
},75_000);
