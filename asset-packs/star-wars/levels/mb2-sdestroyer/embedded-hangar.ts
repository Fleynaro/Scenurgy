import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { mb2EmbeddedHangarSize } from "./embedded-hangar-frame";
import { hangarBulkhead, hangarDeck, hangarPortalWall, hangarRim, hangarRoomLights } from "./embedded-hangar-finish";
import { measuredAdditionalCargo } from "./dressing";
import { cargoModule } from "./cargo";
import { catwalkGuardModule, measuredCatwalkGuards } from "./catwalk-guards";
import { hangarShoulderModule, measuredHangarShoulder } from "./hangar-shoulder";
import { hangarStripModule, measuredHangarStrips } from "./hangar-strip";
import { ladderModule, measuredCatwalkLadders } from "./ladders";
import { metresPerUnit } from "./layout";
import { Structure, deckModule, wallModule, type Detail, type Plane, type Profile } from "./modules";
import { deckSupport, measuredSupports } from "./supports";
import { decks } from "./survey";
import { soffitModule } from "./systems";

export { mb2EmbeddedHangarSize } from "./embedded-hangar-frame";

/** Portable western hangar from the authored MB2 survey. Source X is the
 * approach direction; the ship adapter expects +Z INTO the mouth. The
 * supported change of frame is the rigid quarter-turn (-z,y,x), not a
 * resize of these modules. Both rooms have their own surface ownership. */
const bounds = { west: 1040, east: 4648, south: -4088, north: -664, floor: 8, ceiling: 1472 } as const;
const sourceCenterZ = (bounds.south + bounds.north) / 2;
const origin: Vec3 = [bounds.west, bounds.floor, sourceCenterZ];
const m = (value: number) => value * metresPerUnit;
const x = (n: number) => m(n - bounds.west);
const y = (n: number) => m(n - bounds.floor);
const z = (n: number) => m(n - sourceCenterZ);
const rect = (u0: number, u1: number, v0: number, v1: number): Profile => [u0,u1,v0,v1,v0,v1];
const stockDepth = .12; // identical structural backing to the original Levels stock.

/** Seal the three former links without changing their measured threshold.
 * Two short leaves stay in the recess; the exterior of the ship is never
 * used as a background in this part of the room. */
function closePersonnelMouth(w: Structure, id: string, q: Plane, center: number, width: number, lod: Detail) {
  const h = m(200), half=width/2;
  const plane={...q,at:q.at-q.sign*.08};
  wallModule(w,id+".back",rect(center-half,center+half,0,h),plane,"refit-gasket",stockDepth,lod);
  const leafPlane={...q,at:q.at-q.sign*.025};
  for(const s of [-1,1] as const) {
    const a= s<0 ? center-half+.045 : center+.018;
    const b= s<0 ? center-.018 : center+half-.045;
    // The thin leaves terminate at the aperture jamb. Their first 45 mm
    // of reveal are inside the width; no plate overlaps adjacent wall.
    w.prism(id+(s<0?".left":".right"),"refit-shoulder",rect(a,b,.025,h-.045),
      (u,v,d)=>q.axis===0?[leafPlane.at-d*q.sign,v,u]:[u,v,leafPlane.at-d*q.sign],
      .047,q.axis===0?q.sign>0:q.sign<0,true,{coveredBack:true});
  }
}

/** Refit only the embedded western room. Preserve its calibrated size,
 * deck levels, exact raised walks, piers, ladders and three room links.
 * Wall panels, portal optics, footlights and floor are separate native
 * modules; the stand-alone level does not pass through this recipe. */
function buildLocalStructure(lod: Detail) {
  const w = new Structure(), optics = new Structure(), {width,height,depth}=mb2EmbeddedHangarSize;
  const half=width/2;
  hangarDeck(w,lod);
  soffitModule(w,{id:"structure.ceiling.hangar-west",p:rect(0,depth,-half,half),y:height,thickness:stockDepth});
  hangarPortalWall(w,optics,lod);
  hangarRim(w,lod);

  // The door centers, clear sizes and retained catwalks come from the
  // survey. Refitted side liners end along the primary room's own walls.
  const sides=[
    {name:"east",q:{axis:0,at:depth,sign:-1},lo:-half,hi:half,at:z(-2712),width:m(192)},
    {name:"south",q:{axis:2,at:-half,sign:1},lo:0,hi:depth,at:x(3056),width:m(384)},
    {name:"north",q:{axis:2,at:half,sign:-1},lo:0,hi:depth,at:x(3264),width:m(384)},
  ] as const;
  for(const {name,q,lo,hi,at,width} of sides) {
    hangarBulkhead(w,optics,"structure.cladding."+name,q,lo,hi,{at,width},lod);
    closePersonnelMouth(w,"structure.hatch."+name,q,at,width,lod);
  }

  // The paired MB2 transfer walks above the working deck: 3 distinct
  // upper grate pieces, 5 piers, 3 ladders, 4 continuous guard rails.
  for(const [level,paint,u0,u1,v0,v1,v2,v3] of decks) {
    if(level!==264||paint!==2||u0<bounds.west||u1>bounds.east||Math.min(v0,v1,v2,v3)<bounds.south||Math.max(v0,v1,v2,v3)>bounds.north)continue;
    deckModule(w,"structure.catwalk.deck.x"+u0, [x(u0),x(u1),z(v0),z(v1),z(v2),z(v3)],y(level),"grate",m(8));
  }
  for(const post of measuredSupports(metresPerUnit,origin))deckSupport(w,post);
  for(const rail of measuredCatwalkGuards(metresPerUnit,origin))catwalkGuardModule(w,rail,lod);
  for(const ladder of measuredCatwalkLadders(metresPerUnit,origin))ladderModule(w,ladder,lod);
  hangarShoulderModule(w,measuredHangarShoulder(metresPerUnit,origin));
  for(const strip of measuredHangarStrips(metresPerUnit,origin))if(strip.id.includes(".west."))hangarStripModule(w,strip);
  // Preserve a small amount of measured gear along the outboard walks.
  // The rated 12.8 m centre lane stays deliberately clear of loose cargo
  // and freestanding poles so the lit walls read like the visual reference.
  for(const box of measuredAdditionalCargo(metresPerUnit,origin)) {
    if(box.at[0]>0 && box.at[0]<depth && Math.abs(box.at[2])>6.36 && Math.abs(box.at[2])<half)cargoModule(w,box,lod===0 && box.width<1?1:lod);
  }
  return {w,optics};
}

/** Rotate an owned position/normal stream with determinant +1. All room
 * depths remain positive; reverse lookup for survey QA is (z,y,-x). */
function roomFrame(v:ArrayLike<number>):Float32Array {
  const out=new Float32Array(v.length);
  for(let i=0;i<v.length;i+=3){out[i]=-v[i+2]!;out[i+1]=v[i+1]!;out[i+2]=v[i]!;}
  return out;
}

/** Native stock, fixtures and portal metadata for two independently
 * addressable ship mounts. No personal reference image is an input. */
export function buildMb2EmbeddedHangar(detail:Detail,prefix:string) {
  if(detail!==0&&detail!==1&&detail!==2)throw new RangeError("Invalid embedded MB2 room detail");
  parseLocalId(prefix,"MB2 embedded hangar occurrence");
  const {w,optics}=buildLocalStructure(detail);
  const owner=(id:string)=>prefix+id.slice("structure".length);
  // Each real cheek lens faces its own side only. This embedded batch leaves the original
  // MB2 material and its other portal/soffit appearances are unchanged.
  const sideOptics=optics.draws().map(q=>({...q,material:"star-wars:mb2-structure-refit-cheek-white",
    frontFacesOnly:true as const,surfaces:q.surfaces!.map(r=>({...r,slot:parseLocalId(r.slot.replace(/\.refit-diffuser$/,".refit-cheek-white"),"")}))}));
  const meshes:GalleryMesh[]=[...w.draws(),...sideOptics].map(q=>({...q,part:prefix,
    positions:roomFrame(q.positions), normals:roomFrame(q.normals!),
    ...(q.material.endsWith("-refit-polished-deck")||q.material.endsWith("-refit-deck-plate")?{planarReflection:{y:0,strength:.74}}:{}),
    surfaces:q.surfaces!.map(r=>({...r,part:owner(r.part),slot:parseLocalId(owner(r.slot),"")}))}));
  const mouth:Socket={via:prefix,at:[0,0,0],yaw:-Math.PI/2,width:mb2EmbeddedHangarSize.openingWidth,
    height:mb2EmbeddedHangarSize.openingHeight,profile:"square"};
  return {meshes, contact:roomFrame(w.contact), mouth, port:passageAttachment(prefix,prefix+".mouth",mouth), lights:hangarRoomLights(prefix)};
}
