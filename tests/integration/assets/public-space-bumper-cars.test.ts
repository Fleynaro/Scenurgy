import assert from "node:assert/strict";
import { it } from "vitest";
import { validGalleryStock, type GalleryValues, type GeometryBatch } from "@scenurgy/asset-sdk";
import { publicSpaceManifest } from "@scenurgy/public-space-pack";
import bumperCars from "../../../asset-packs/public-space/bumper-cars";

const card=bumperCars.card(publicSpaceManifest);
const normal=card.presets[0]?.values ?? {};
const limits:GalleryValues={...normal,width:14,depth:10.6,corner:2.6,entryWidth:3.2,cars:10,carScale:1.10,bays:10,seed:901};
const nearEnd=(n:number,value:number)=>Math.abs(n-value)<2e-5;

/** Read only triangles in the selected SDK slot, not raw coincident positions
 * or conservative collision boxes. These are ranges actually in the draw. */
function points(geometry: readonly GeometryBatch[], slot:string|string[]){
  const keys=typeof slot==="string"?[slot]:slot;
  return geometry.flatMap(b=>b.surfaces.filter(s=>keys.includes(s.slot)).flatMap(s=>{
    const result:[number,number,number][]=[];
    for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i++){
      const j=b.indices[i]! * 3;
      result.push([b.positions[j]!,b.positions[j+1]!,b.positions[j+2]!]);
    }
    return result;
  }));
}
function span(p: readonly (readonly [number,number,number])[]) {
  assert(p.length>0);
  const x=p.map(v=>v[0]),z=p.map(v=>v[2]);
  return [Math.min(...x),Math.max(...x),Math.min(...z),Math.max(...z)] as const;
}

it("serves the chosen park frontage with a real level lip at all native movement tiers", () => {
  for(const p of [normal,limits,...card.presets.slice(1).map(s=>s.values)]) {
    const {lod:_discard, ...settings}=p;
    let contract:unknown;
    for(const lod of [0,1,2] as const){
      const stock=bumperCars.native.buildNative(settings as GalleryValues,lod);
      const lip=Number(settings.depth)/2,g=Number(settings.entryWidth)*.5;
      const view=stock.construction;
      const draft=view.attachments.find(a=>a.id==="datum.entry");
      assert(draft);
      assert.deepEqual(draft.pose.position,[0,.05,lip]);
      for(const q of view.supports)assert.equal(q.pose.position[1],0);
      if(contract) assert.deepEqual(view.attachments,contract);
      contract=view.attachments;
      const apron=points(stock.geometry,"boarding.apron");
      const front=apron.filter(v=>nearEnd(v[2],lip)&&nearEnd(v[1],.05));
      assert(front.some(v=>nearEnd(v[0],-g))&&front.some(v=>nearEnd(v[0],g)));
      const forward=stock.geometry.flatMap(b=>Array.from(b.positions).filter((_,k)=>k%3===2));
      assert(forward.reduce((max,z)=>Math.max(max,z), -Infinity)<=lip+2e-5,"roof and trim must stay behind the approach datum");
      const counts=stock.geometry.reduce((n,b)=>n+b.indices.length/3,0);
      assert(lod!==2||counts<=7500);
      const fleet=Array.from({length:Number(settings.cars)},(_,i)=> {
        const id="cars."+i;
        return span(points(stock.geometry,[id+".rubber-bumper",id+".chassis",id+".paint-shell"]));
      });
      for(let i=0;i<fleet.length;i++)for(let j=i+1;j<fleet.length;j++){
        const a=fleet[i]!,b=fleet[j]!;
        assert(a[1] < b[0] || b[1] < a[0] || a[3] < b[2] || b[3] < a[2],
          "Parked cars must not intersect even in the densest minimum-size arena.");
      }
    }
  }
});

it("builds procedural native Models at distinct levels, including unpreset cases", async () => {
  for(const p of [...card.presets.map(x=>x.values),limits]) {
    let last=40_001;
    for(const lod of ["near","mid","far"] as const) {
      const m=await card.build({...p,lod});
      const tris=m.meshes.reduce((n,b)=>n+b.indices.length/3,0);
      assert(tris<last && tris>=1000, "Every tier needs a distinct complete representation");
      if(lod==="far")assert(tris<=7500);
      last=tris;
      const parts=m.meshes.flatMap(m=>m.surfaces?.map(s=>s.part)??[m.part]);
      for(const key of ["circuit.floor","circuit.inner-contact","canopy.canvas-0","operator.counter","cars.0.rubber-bumper","cars.0.paint-shell","cars.0.back","boarding.apron"])
        assert(parts.some(p=>p===key || p.endsWith("."+key)),key);
      assert(parts.some(p=>p.includes("sign.letter-0"))===Boolean(p.marquee));
      assert(m.meshes.every(validGalleryStock),"all Models finishes are valid on the real vector packet boundary");
    }
  }
});

it("keeps the 50k signed inspection budget when high geometry is requested",async()=>{
  if(!card.buildGeometry)throw Error("Missing inspection contract");
  const m=await card.buildGeometry({...limits,lod:"near"},{geometryQuality:"ultra"});
  assert(m.meshes.reduce((n,b)=>n+b.indices.length/3,0)<=50_000);
});

type Pt = readonly [number,number,number];
type Limits = readonly [Pt,Pt];
function envelope(ps:readonly Pt[]):Limits {
  assert(ps.length>0);
  let ax=Infinity,ay=Infinity,az=Infinity,bx=-Infinity,by=-Infinity,bz=-Infinity;
  for(const [x,y,z] of ps){ax=Math.min(ax,x);ay=Math.min(ay,y);az=Math.min(az,z);bx=Math.max(bx,x);by=Math.max(by,y);bz=Math.max(bz,z);}
  return [[ax,ay,az],[bx,by,bz]];
}
function intersection(a:Limits,b:Limits,name:string){
  for(const i of [0,1,2] as const)
    assert(Math.min(a[1][i],b[1][i])-Math.max(a[0][i],b[0][i])>.0002,name+" has daylight on axis "+i);
}
/** All actual crossings of a vertical ray through the selected triangle slot. */
function rayY(ps:readonly Pt[],x:number,z:number){
  const out:number[]=[];
  for(let i=0;i+2<ps.length;i+=3){
    const a=ps[i]!,b=ps[i+1]!,c=ps[i+2]!;
    const u=(b[0]-a[0]),v=(b[2]-a[2]),r=(c[0]-a[0]),s=(c[2]-a[2]);
    const det=u*s-v*r;
    if(Math.abs(det)<1e-10)continue;
    const l=((x-a[0])*s-(z-a[2])*r)/det,h=(u*(z-a[2])-v*(x-a[0]))/det;
    if(l>=-2e-7&&h>=-2e-7&&l+h<=1+2e-7)
      out.push(a[1]+l*(b[1]-a[1])+h*(c[1]-a[1]));
  }
  assert(out.length>0,"No triangle beneath the probe");
  return out;
}

it("connects object mounts to the signed rendered mesh, not only to support metadata",()=>{
  const low:GalleryValues={...limits,headroom:3.82,rise:.76,carScale:.88,seed:2,backSlats:true,pickups:true};
  const high:GalleryValues={...limits,width:18,depth:13,headroom:4.9,rise:1.48,seed:9999,backSlats:true,pickups:true};
  for(const {lod:_ignore,...p} of [normal,low,high,...card.presets.slice(1).map(s=>s.values)])for(const lod of [0,1,2] as const){
    const {geometry,construction}=bumperCars.native.buildNative(p,lod);
    const bounds=(id:string)=>envelope(points(geometry,id));
    const gate=Number(p.entryWidth)/2,edge=Number(p.depth)/2;
    const deck=points(geometry,"circuit.floor");
    const aperture=construction.attachments.find(a=>a.id==="datum.entry");
    assert.deepEqual(aperture?.pose.position,[0,.05,edge]);

    for(const side of ["front","rear"]){
      const eave=bounds("canopy."+side+".eave");
      for(let i=0;i<4;i++){
        const post=bounds("frame."+side+"-column-"+i),foot=bounds("frame."+side+"-foot-"+i);
        assert(nearEnd(foot[0][1],0));
        intersection(post,foot,side+" column footing");
        intersection(post,eave,side+" column meets eave");
        if(lod<2){
          const brace=bounds("frame."+side+"-brace-"+i);
          intersection(brace,post,side+" knee brace/post");
          intersection(brace,eave,side+" knee brace/eave");
        }
      }
    }
    const canopy=points(geometry,Array.from({length:Number(p.bays)},(_,i)=>"canopy.canvas-"+i));
    for(let i=0;i<=Number(p.bays);i+=(lod===2?2:1)){
      const rib=points(geometry,"frame.rafter-"+i), eb=envelope(rib);
      const x=(eb[0][0]+eb[1][0])*.5;
      for(const t of [-.67,.17,.62]){
        const z=(edge-.24)*t;
        const fabric=Math.min(...rayY(canopy,x,z)),steel=rayY(rib,x,z);
        assert(nearEnd(Math.max(...steel)-fabric,.012));
        assert(nearEnd(fabric-Math.min(...steel),.088));
      }
    }

    if(p.backSlats)for(let k=0;k<3;k++)for(let i=0;i<4;i+=(lod===2?2:1)){
      const root="drift.rear-"+k+"-slat-"+i,wood=bounds(root);
      const postA=bounds("frame.rear-column-"+k),postB=bounds("frame.rear-column-"+(k+1));
      for(const [support,suffix] of [[postA,"-left-saddle"],[postB,"-right-saddle"]] as const){
        const saddle=bounds(root+suffix);
        intersection(wood,support,root+" wood seats to shared post");
        intersection(saddle,support,root+" saddle attaches to post");
        intersection(saddle,wood,root+" saddle holds the end of the slat");
      }
    }

    for(const side of ["west","east"] as const){
      const root="boarding."+side,rail=bounds(root+".rail"),inside=bounds(root+".jamb"),
        outside=bounds(root+".outer-post"), nearFoot=bounds(root+".jamb-foot"), farFoot=bounds(root+".foot");
      assert(nearEnd(nearFoot[0][1],0)&&nearEnd(farFoot[0][1],0));
      intersection(rail,inside,root+" rail at jamb");
      intersection(rail,outside,root+" rail at approach post");
      intersection(inside,nearFoot,root+" jamb into foot");
      intersection(outside,farFoot,root+" outer post into foot");
      for(const bound of [rail,inside,outside,nearFoot,farFoot]){
        assert(side==="west"?bound[1][0]<-gate:bound[0][0]>gate,"Boarding mount must stay outside even the smallest aperture");
        assert(bound[1][2]<edge);
      }
      if(lod<2){
        const marking=points(geometry,root+".sill-mark"),b=envelope(marking),x=(b[0][0]+b[1][0])*.5;
        const apron=points(geometry,"boarding.apron");
        const zFlat=b[0][2]+.22,zSlope=b[1][2]-.14;
        assert(nearEnd(Math.max(...rayY(marking,x,zFlat))-Math.max(...rayY(deck,x,zFlat)),.0012));
        assert(nearEnd(Math.max(...rayY(marking,x,zSlope))-Math.max(...rayY(apron,x,zSlope)),.0012));
      }
    }

    for(let i=0;i<Number(p.cars);i++){
      const id="cars."+i,body=points(geometry,id+".chassis");
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const caster=points(geometry,id+".caster-"+sx+"-"+sz),[lo,hi]=envelope(caster);
        const x=(lo[0]+hi[0])*.5,z=(lo[2]+hi[2])*.5;
        const solidFloor=Math.max(...rayY(deck,x,z)),support=rayY(caster,x,z);
        assert(nearEnd(Math.min(...support),solidFloor),"caster is placed on actual floor");
        assert(Math.max(...support)-Math.min(...rayY(body,x,z))>.045,"caster enters actual chassis above");
      }
      const shell=bounds(id+".paint-shell"),skirt=bounds(id+".rubber-bumper");
      assert(nearEnd(shell[0][1]-skirt[1][1],-.015),"shell seats into rubber band");
      if(p.pickups&&lod<2){
        const socket=bounds(id+".pole-socket"),pole=bounds(id+".pole");
        intersection(socket,pole,id+" pickup joins the visible socket");
        const x=(socket[0][0]+socket[1][0])*.5,z=(socket[0][2]+socket[1][2])*.5;
        assert(Math.max(...rayY(body,x,z))-socket[0][1]>.008,id+" socket enters actual chassis");
      }
    }
    const colours=construction.slots.filter(s=>s.id.endsWith(".paint-shell")).map(s=>s.appearance);
    const stock=[...new Set(colours)].map(colour=>colours.filter(c=>c===colour).length);
    assert.equal(stock.length,3,"all three selected stocks present");
    assert(Math.max(...stock)-Math.min(...stock)<=1,"fleet swatches should remain visually balanced");
  }
});
