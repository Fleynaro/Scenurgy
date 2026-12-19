import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { mb2EmbeddedHangarSize } from "./embedded-hangar-frame";
export { mb2EmbeddedHangarSize } from "./embedded-hangar-frame";
import { measuredAdditionalCargo } from "./dressing";
import { cargoModule } from "./cargo";
import { catwalkGuardModule, measuredCatwalkGuards } from "./catwalk-guards";
import { factoryLightModule, factoryPractical, measuredFactoryLights } from "./factory-lights";
import { hangarShoulderJoins, hangarShoulderModule, measuredHangarShoulder } from "./hangar-shoulder";
import { hangarStripModule, measuredHangarStrips } from "./hangar-strip";
import { ladderModule, measuredCatwalkLadders } from "./ladders";
import { metresPerUnit, recoverSurveyProfile } from "./layout";
import { Structure, deckModule, rampModule, wallModule, type Detail, type Plane, type Profile } from "./modules";
import { surveyPartKey } from "./semantic";
import { deckSupport, measuredSupports, ownsUprightWall } from "./supports";
import { decks, walls } from "./survey";
import { soffitModule } from "./systems";

/**
 * Portable western hangar from the authored MB2 survey. Source X is the
 * approach direction; the ship adapter expects +Z INTO the mouth. The
 * supported change of frame is the rigid quarter-turn (-z,y,x), not a
 * resize of the cargo/guardrails. Both instances have a deck-centred
 * origin, separate surface owners and exactly the same human scale.
 */
const bounds = { west: 1040, east: 4648, south: -4088, north: -664, floor: 8, ceiling: 1472 } as const;
const sourceCenterZ = (bounds.south + bounds.north) / 2;
const origin: Vec3 = [bounds.west, bounds.floor, sourceCenterZ];
const m = (value: number) => value * metresPerUnit;
const x = (n: number) => m(n - bounds.west);
const y = (n: number) => m(n - bounds.floor);
const z = (n: number) => m(n - sourceCenterZ);
const rect = (u0: number, u1: number, v0: number, v1: number): Profile => [u0,u1,v0,v1,v0,v1];
const stockDepth = .12; // identical structural backing to the original Levels stock.


/** A source row is included only when its whole face belongs to this room.
 * Hanging ribs, sloped ramp cheeks, deck piers and wall shoulders retain
 * their individual profiles. In the first 4 m the original west WINDOW
 * sill is supplanted by the hull's level, unsealed flight entrance. */
function roomWall(axis: number, h: number, a: number, b: number, loA: number, loB: number) {
  if (axis === 0) {
    if (h < bounds.west || h > bounds.east || a < bounds.south || b > bounds.north) return false;
    return h > 1344 || Math.min(loA, loB) >= 1432;
  }
  if (h < bounds.south || h > bounds.north || a < bounds.west || b > bounds.east) return false;
  return b > 1344 || Math.abs(z(h)) >= mb2EmbeddedHangarSize.openingWidth/2 || Math.min(loA,loB)>=1432;
}

/** Make a proper closed inner hatch where the donor bay formerly continued
 * into another sector of the level. It is fixed background structure, NOT
 * another open exit. A real paired leaf seam remains between the rails. */
function closePersonnelMouth(w: Structure, id: string, q: Plane, center: number, width: number, lod: Detail) {
  const h = m(200), half=width/2;
  const plane={...q,at:q.at-q.sign*.08};
  wallModule(w,id+".back",rect(center-half,center+half,0,h),plane,"frame",stockDepth,lod);
  const leafPlane={...q,at:q.at-q.sign*.025};
  for(const s of [-1,1] as const) {
    const a= s<0 ? center-half+.045 : center+.018;
    const b= s<0 ? center-.018 : center+half-.045;
    // The thin leaves terminate at the aperture jamb. Their first 45 mm
    // of reveal are inside the width; no plate overlaps the adjacent wall.
    w.prism(id+(s<0?".left":".right"),"gate-leaf",rect(a,b,.025,h-.045),
      (u,v,d)=>q.axis===0?[leafPlane.at-d*q.sign,v,u]:[u,v,leafPlane.at-d*q.sign],
      .047,q.axis===0?q.sign>0:q.sign<0,true,{coveredBack:true});
  }
}

/** Build only this room's solids. We do not build, clip or clone the full
 * 203 m level and we do not load source meshes/images. The adaptation is
 * four short portal returns, a flush deck and three sealed former links. */
function buildLocalStructure(lod: Detail) {
  const w = new Structure(), {width,height,depth,openingWidth,openingHeight}=mb2EmbeddedHangarSize;
  const half=width/2, halfOpen=openingWidth/2;
  deckModule(w,"structure.deck.apron",rect(0,depth,-half,half),0,"apron",stockDepth);
  soffitModule(w,{id:"structure.ceiling.hangar-west",p:rect(0,depth,-half,half),y:height,thickness:stockDepth});
  const shoulder=measuredHangarShoulder(metresPerUnit,origin),posts=measuredSupports(metresPerUnit,origin);
  const wallFinish=["bulkhead","frame"] as const;
  for (const [axis,sign,h,paint,a,b,loA,hiA,loB,hiB] of walls) {
    if(!roomWall(axis,h,a,b,loA,loB)) continue;
    const X=axis===0?z:x, plane:Plane={axis:axis===0?0:2,sign:sign>0?1:-1,at:(axis===0?x:z)(h)};
    const p=recoverSurveyProfile([X(a),X(b),y(loA),y(hiA),y(loB),y(hiB)]);
    if(posts.some(post=>ownsUprightWall(post,plane,p,stockDepth)))continue;
    const id="structure.wall.s"+surveyPartKey([axis,sign,h,paint,a,b,loA,hiA,loB,hiB]);
    wallModule(w,id,p,plane,wallFinish[paint===0?0:1],stockDepth,lod,hangarShoulderJoins(shoulder,plane,p,stockDepth));
  }

  // The host owns the bulkhead exterior at source X=0. Our finished face
  // is .12 m inboard, its backing ends exactly at the interface. Do not
  // build a second central slab, a transparent black rectangle or a sill
  // across the threshold. Only stock outside the open width/height exists.
  const inside:Plane={axis:0,at:stockDepth,sign:1};
  for(const [part,a,b,foot,head] of [
    ["left",-half,-halfOpen,0,height],["right",halfOpen,half,0,height],
    ["lintel",-halfOpen,halfOpen,openingHeight,height]
  ] as const) wallModule(w,"structure.mouth."+part,rect(a,b,foot,head),inside,"bulkhead",stockDepth,lod);

  // The paired MB2 transfer walks above the working deck: 3 distinct
  // upper grate pieces, 5 piers, 3 ladders, 4 continuous guard rails.
  for(const [level,paint,u0,u1,v0,v1,v2,v3] of decks) {
    if(level!==264||paint!==2||u0<bounds.west||u1>bounds.east||Math.min(v0,v1,v2,v3)<bounds.south||Math.max(v0,v1,v2,v3)>bounds.north)continue;
    deckModule(w,"structure.catwalk.deck.x"+u0, [x(u0),x(u1),z(v0),z(v1),z(v2),z(v3)],y(level),"grate",m(8));
  }
  for(const post of posts)deckSupport(w,post);
  for(const rail of measuredCatwalkGuards(metresPerUnit,origin))catwalkGuardModule(w,rail,lod);
  for(const ladder of measuredCatwalkLadders(metresPerUnit,origin))ladderModule(w,ladder,lod);
  for(const [i,left] of [1520,2096,2672,3248,3824].entries()) {
    // At the southern wall each two-stage ramp changes its pitch at
    // Z=-3944, while the central east/west approach remains unobstructed.
    for(const [j,[start,level,run,rise]] of ([[-3736,8,208,120],[-3944,128,104,128]] as const).entries())
      rampModule(w,"structure.ramp.b"+i+".s"+j,{at:[x(left+96),y(level),z(start)],heading:Math.PI,
        width:m(192),run:m(run),rise:m(rise),depth:stockDepth},lod);
  }
  hangarShoulderModule(w,shoulder);
  for(const strip of measuredHangarStrips(metresPerUnit,origin))if(strip.id.includes(".west."))hangarStripModule(w,strip);
  const standards=measuredFactoryLights(metresPerUnit,origin);
  for(const lamp of standards)factoryLightModule(w,lamp,lod);
  // Only original cargo *in this room* is instantiated, not the cargo
  // from the corridors/other chambers. No arbitrary scatter during build.
  for(const box of measuredAdditionalCargo(metresPerUnit,origin)) {
    if(box.at[0]>0 && box.at[0]<depth && Math.abs(box.at[2])<half)cargoModule(w,box,lod);
  }
  closePersonnelMouth(w,"structure.hatch.east",{axis:0,at:depth,sign:-1},z(-2712),m(192),lod);
  closePersonnelMouth(w,"structure.hatch.south",{axis:2,at:-half,sign:1},x(3056),m(384),lod);
  closePersonnelMouth(w,"structure.hatch.north",{axis:2,at:half,sign:-1},x(3264),m(384),lod);
  return {w,standards};
}

/** Rotate an owned position/normal stream with determinant +1. All room
 * depths remain positive; reverse lookup for survey QA is (z,y,-x). */
function roomFrame(v:ArrayLike<number>):Float32Array {
  const out=new Float32Array(v.length);
  for(let i=0;i<v.length;i+=3){out[i]=-v[i+2]!;out[i+1]=v[i+1]!;out[i+2]=v[i]!;}
  return out;
}
const localVec=([u,h,v]:Vec3):Vec3=>[-v,h,u];

/** Independently addressable handoff to a ship mount. The outward bearing
 * of an open -Z mouth is -PI/2 measured from +X towards +Z. Unlit/emissive
 * strips, procedural PBR stock and semantic source slots survive placement.
 * The ship chooses which of the four physical lamps enter its light budget. */
export function buildMb2EmbeddedHangar(detail:Detail,prefix:string) {
  if(detail!==0&&detail!==1&&detail!==2)throw new RangeError("Invalid embedded MB2 room detail");
  parseLocalId(prefix,"MB2 embedded hangar occurrence");
  const {w,standards}=buildLocalStructure(detail);
  const owner=(id:string)=>prefix+id.slice("structure".length);
  const meshes:GalleryMesh[]=w.draws().map(q=>({...q,part:prefix,
    positions:roomFrame(q.positions), normals:roomFrame(q.normals!),
    surfaces:q.surfaces!.map(r=>({...r,part:owner(r.part),slot:parseLocalId(owner(r.slot),"")}))}));
  const mouth:Socket={via:prefix,at:[0,0,0],yaw:-Math.PI/2,width:mb2EmbeddedHangarSize.openingWidth,
    height:mb2EmbeddedHangarSize.openingHeight,profile:"square"};
  const lights=standards.map(st=>{const p=factoryPractical(st);return {...p,id:owner(p.id!),at:localVec(p.at),
    ...(p.beam?{beam:{...p.beam,direction:localVec(p.beam.direction)}}:{})};});
  return {meshes, contact:roomFrame(w.contact), mouth, port:passageAttachment(prefix,prefix+".mouth",mouth), lights};
}
