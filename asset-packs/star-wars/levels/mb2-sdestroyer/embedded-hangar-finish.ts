import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { mb2EmbeddedHangarSize as room } from "./embedded-hangar-frame";
import { hangarWallDetail } from "./embedded-hangar-wall-detail";
import { Structure, deckModule, wallLift, type Detail, type Paint, type Plane, type Profile } from "./modules";

const p = (a:number,b:number,c:number,d:number):Profile=>[a,b,c,d,c,d];
const steel = "refit-panel";
const collar = "refit-shoulder";
const gasket = "refit-gasket";
const white = "refit-diffuser";
const blue = "refit-blue";
const joint = "refit-deck-joint";

/** This layer is room-local in the donor frame: X is depth and Z runs
 * across. It uses no shifted guest transforms, image plates or baked light. */
const base = {
  backing: .12, shellY: room.height - .32, runnerTop: 2.42,
  pitch: 5.6, upperBottom: 2.47, collarGuard: .43, lipDepth: .018,
  kickTop: 1.52, kickFoot: .94, seam: .034,
  bladeWidth: .19, bladeSeam: .13, flightLensDepth: .31,
} as const;

const reverse = (q:Plane) => q.axis===0 ? q.sign>0 : q.sign<0;

/** Surface stack measured along its inward normal. Folded armor and lamps
 * are separate faces and owners; do not model seams as dark pigment. */
function raised(w:Structure,id:string,paint:Paint,q:Plane,a:number,b:number,lo:number,hi:number,inset:number,thickness:number,solid=false) {
  if(b-a<.025||hi-lo<.02)return;
  if(!solid && thickness<=.035){patch(w,id,paint,q,[[a,lo,inset],[b,lo,inset],[b,hi,inset],[a,hi,inset]]);return;}
  w.prism(id,paint,p(a,b,lo,hi),wallLift(q,inset),thickness,reverse(q),solid,solid ? undefined : {coveredBack:true});
}

/** Four positively oriented points in the same [u,y,inset] wall chart. */
function patch(w:Structure,id:string,paint:Paint,q:Plane,[[a,b,c],[d,e,f],[g,h,j],[k,l,m]]:readonly [Vec3,Vec3,Vec3,Vec3]) {
  const P=wallLift(q);
  const pts=[P(a,b,-c),P(d,e,-f),P(g,h,-j),P(k,l,-m)] as const;
  if(reverse(q))w.panel(id,paint,pts[0],pts[3],pts[2],pts[1]); else w.panel(id,paint,...pts);
}

/** Flared foot at the same station as the vertical light. Its face slopes
 * to the floor, leaving a separate flush blue guide strip on either side. */
function kick(w:Structure,id:string,q:Plane,u:number,lod:Detail) {
  const a=u-.44,b=u+.44,foot=base.kickFoot,top=.235,lo=.035,hi=base.kickTop;
  patch(w,id+".face",collar,q,[[a,lo,foot],[b,lo,foot],[b,hi,top],[a,hi,top]]);
  const P=wallLift(q);
  for(const [x,side] of [[a,-1],[b,1]] as const) {
    const A=P(x,lo,-foot), B=P(x,hi,-top), C=P(x,lo,-.11);
    if((side>0)!==reverse(q))w.facet(id+".cheek"+side,gasket,A,B,C);
    else w.facet(id+".cheek"+side,gasket,A,C,B);
  }
  // The bent diffuser follows the slope instead of sticking vertically
  // through the boot. Keep a little buffer from both bevels.
  const at=(y:number)=>foot+(top-foot)*(y-lo)/(hi-lo)+.012;
  const [y0,y1]=lod===2?[.32,1.30]:[.22,1.37];
  patch(w,id+".lens",white,q,[[u-.082,y0,at(y0)],[u+.082,y0,at(y0)],[u+.082,y1,at(y1)],[u-.082,y1,at(y1)]]);
}

/** Lengthwise lenses have their own stable surfaces and mating socket.
 * Gap after each opaque coupling is a designed shadow break (130 mm). */
function blade(w:Structure,id:string,q:Plane,u:number,hi:number,lod:Detail) {
  const a=u-base.bladeWidth/2,b=u+base.bladeWidth/2;
  const lo=base.kickTop+.13;
  raised(w,id+".carrier",gasket,q,a-.10,b+.10,lo-.11,hi+.09,.190,lod===2?.020:.075);
  const n=4, len=(hi-lo-(n-1)*base.bladeSeam)/n;
  for(let i=0;i<n;i++) {
    const l=lo+i*(len+base.bladeSeam),h=l+len, tip=lod===0?.072:0;
    const inset=.204;
    if(!tip){patch(w,id+".lens"+i,white,q,[[a,l,inset],[b,l,inset],[b,h,inset],[a,h,inset]]);continue;}
    const c=a+tip,d=b-tip;
    patch(w,id+".lens"+i,white,q,[[a,l+tip,inset],[b,l+tip,inset],[b,h-tip,inset],[a,h-tip,inset]]);
    patch(w,id+".lens"+i,white,q,[[c,l,inset],[d,l,inset],[b,l+tip,inset],[a,l+tip,inset]]);
    patch(w,id+".lens"+i,white,q,[[a,h-tip,inset],[b,h-tip,inset],[d,h,inset],[c,h,inset]]);
  }
}

/** Utility panels, faceted footings, luminous guides and tall light
 * carriers share the bay station. Near/Mid use real stepped cassettes;
 * Far retains the large silhouettes, seams and color/emission intent. */
function wallFit(w:Structure,id:string,q:Plane,start:number,end:number,lod:Detail,top=base.shellY) {
  const span=end-start,n=Math.max(1,Math.round(span/base.pitch)),pitch=span/n;
  if(span<.17)return;
  for(let k=0;k<n;k++) {
    const a=start+k*pitch,b=a+pitch,key=id+".bay"+k;
    if(lod!==2) { hangarWallDetail(w,q,key,a,b,top,lod,k); continue; }
    const u=a+pitch*.22,narrow=pitch<1.6;
    const lay=(name:string,mat:Paint,l:number,r:number,y0:number,y1:number,inset:number)=>
      raised(w,key+"."+name,mat,q,l,r,y0,y1,inset,.02);
    const lips=narrow?[a+.045,b-.045]:[a+.052,u-.23,u+.23,b-.052];
    for(let i=0;i<lips.length;i+=2)
      lay("skin"+i,(i+k)%3===1?"refit-panel-muted":steel,lips[i]!,lips[i+1]!,base.upperBottom,top,.149);
    lay("waist",collar,a+.02,b-.02,base.runnerTop-.14,base.runnerTop+.05,.174);
    lay("runner",gasket,a+.012,b-.012,.066,.49,.138);
    if(!narrow) {
      kick(w,key+".boot",q,u,lod);
      blade(w,key+".light",q,u,Math.min(top-.22,14.74),lod);
    }
    for(const [i,[l,r]] of ([[a+.10,narrow?b-.11:u-.52],[narrow?b-.11:u+.52,b-.10]] as const).entries()) {
      if(r-l<.145)continue;
      lay("service"+i+".cover",collar,l,r,.59,base.runnerTop-.22,.134);
      lay("service"+i+".guide0",blue,l+.040,r-.034,.15,.365,.145);
    }
  }
}

/** Original closed personnel links occupy a solid socket with discrete
 * visible trim. Span cladding stops at a clearance on both sides, rather
 * than pasting a painted door on top of continuing armor. */
export function hangarBulkhead(w:Structure,id:string,q:Plane,lo:number,hi:number,hatch:{at:number;width:number},lod:Detail) {
  const left=hatch.at-hatch.width/2,right=hatch.at+hatch.width/2,h=2.5,edge=.10;
  raised(w,id+".backing.left",gasket,q,lo,left,0,room.height,0,base.backing,true);
  raised(w,id+".backing.right",gasket,q,right,hi,0,room.height,0,base.backing,true);
  raised(w,id+".header",gasket,q,left,right,h,room.height,0,base.backing,true);
  wallFit(w,id+".left",q,lo+edge,left-edge,lod);
  wallFit(w,id+".right",q,right+edge,hi-edge,lod);
  raised(w,id+".above-hatch",steel,q,left+.025,right-.025,h+.23,base.shellY,.148,.073);
  raised(w,id+".hatch-header",collar,q,left-edge,right+edge,h,h+.20,.176,.188);
  for(const [a,b,n] of [[left-edge,left,"a"],[right,right+edge,"b"]] as const)
    raised(w,id+".hatch-jamb."+n,collar,q,a,b,.018,h,.176,.182);
}

/** Lapped stock outside the rectangular connection to the ship. The
 * nearby light spline is an inset, not a second square face across it. */
export function hangarPortalWall(w:Structure,lod:Detail) {
  const q:Plane={axis:0,at:base.backing,sign:1},a=room.openingWidth/2,H=room.openingHeight,b=room.width/2;
  raised(w,"structure.mouth.left",gasket,q,-b,-a,0,room.height,0,base.backing,true);
  raised(w,"structure.mouth.right",gasket,q,a,b,0,room.height,0,base.backing,true);
  raised(w,"structure.mouth.lintel",gasket,q,-a,a,H,room.height,0,base.backing,true);
  wallFit(w,"structure.cladding.entry.left",q,-b+.08,-a-base.collarGuard,lod);
  wallFit(w,"structure.cladding.entry.right",q,a+base.collarGuard,b-.08,lod);
  // Large lintel carrier follows the room chart and leaves a deliberate
  // 0.34 m margin from the portal, avoiding a flush coincident face.
  for(let i=0;i<6;i++) {
    const l=-a+i*room.openingWidth/6,r=l+room.openingWidth/6;
    raised(w,"structure.cladding.entry.lintel"+i,steel,q,l+.036,r-.036,H+base.collarGuard,base.shellY,.155,.095);
  }
}

type Rim = {half:number; bottom:number; top:number; radius:number};
function roundedRect(c:Rim,segments:number):readonly (readonly [number,number])[] {
  const r=c.radius, corners=[[c.half-r,c.bottom+r,-Math.PI/2],[c.half-r,c.top-r,0],
    [r-c.half,c.top-r,Math.PI/2],[r-c.half,c.bottom+r,Math.PI]] as const;
  return corners.flatMap(([u,y,t])=>Array.from({length:segments+1},(_,i)=>{
    const a=t+Math.PI*i/(2*segments);return [u+r*Math.cos(a),y+r*Math.sin(a)] as const;
  }));
}

/** Sealed metal and opaque milky glass annuli from real rounded profiles.
 * The clear middle has no quad. Corners are the only cut-in relative to the
 * nominal rectangle; 14.75 m either side and 0.30–11.75 m high stay open.
 * Radius and detail sample sets are independent, preserving the profile. */
export function hangarRim(w:Structure,lod:Detail) {
  const a=room.openingWidth/2,h=room.openingHeight,d=base.flightLensDepth;
  const n=[10,6,3][lod]!;
  const inner=roundedRect({half:a-.009,bottom:.008,top:h-.009,radius:.76},n);
  const lens=roundedRect({half:a+.258,bottom:.002,top:h+.258,radius:1.09},n);
  const outside=roundedRect({half:a+.392,bottom:0,top:h+.392,radius:.20},n);
  const P=([u,y]:readonly [number,number],z:number):Vec3=>[z,y,u];
  for(let i=0;i<inner.length;i++) {
    const j=(i+1)%inner.length;
    const I=inner[i]!, J=inner[j]!, A=lens[i]!, B=lens[j]!, C=outside[i]!, D=outside[j]!;
    w.panel("structure.mouth.rounded-collar",collar,P(A,d),P(B,d),P(D,d-.038),P(C,d-.038));
    // Both emitted surfaces are part of the one same continuous real light
    // assembly. The narrow reveal high point matches the planar lens.
    w.panel("structure.mouth.glass-diffuser",white,P(I,d),P(J,d),P(B,d),P(A,d));
    w.panel("structure.mouth.glass-reveal",white,P(J,d),P(I,d),P(I,d-.087),P(J,d-.087));
    w.panel("structure.mouth.collar-stock",gasket,P(D,d-.038),P(C,d-.038),P(C,.11),P(D,.11));
  }
  // A planar return joins the barely raised bottom optic to the deck. The
  // maximum step is 2 mm, not a threshold strip protruding into flight.
  const L=a-.76;
  deckModule(w,"structure.mouth.flush-lens",p(d-.004,d+.105,-L,L),.002,white,.002);
}

/** Recessed 34 mm plate joints and lapped 16 mm chamfers. Batches do not
 * duplicate shadow/lighting pixels. Near and Mid preserve the same tile
 * boundaries, true panel geometry, and writable semantic owners. */
export function hangarDeck(w:Structure,lod:Detail) {
  const D=room.depth,R=room.width/2,d=base.lipDepth;
  w.prism("structure.deck.substrate",joint,p(0,D,-R,R),(u,v,n)=>[u,-d-n,v],base.backing-d,true,false);
  // Ground collision is the designed contact plane, not the metal joints
  // and not a function of detail. Keep contact consistent even on Far.
  w.contactOnlyFace([0,0,-R],[0,0,R],[D,0,R]);
  w.contactOnlyFace([0,0,-R],[D,0,R],[D,0,-R]);
  if(lod===2) {
    w.panel("structure.deck.far-apron","refit-polished-deck",[0,0,-R],[0,0,R],[D,0,R],[D,0,-R]);
    return;
  }
  const cols=15,rows=13, gap=base.seam/2;
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
    const [xa,xb]=[i*D/rows+gap,(i+1)*D/rows-gap];
    const [za,zb]=[-R+j*2*R/cols+gap,-R+(j+1)*2*R/cols-gap];
    // Choose between two closely matched mill batches. Model does not know
    // which direction the camera, lamps or brightest wall happen to face.
    const paint=(i*17+j*7+Math.floor(i*j/3))%9<3?"refit-deck-plate":"refit-polished-deck", key="structure.deck.tile"+i+"_"+j;
    const bevel=lod===0?.016:.002;
    const a:Vec3=[xa,0,za],b:Vec3=[xa,0,zb-bevel],c:Vec3=[xb-bevel,0,zb-bevel],e:Vec3=[xb-bevel,0,za];
    w.panel(key,paint,a,b,c,e);
    if(lod===0) {
      // Only the two lapped edges are bevelled. Each joint has a straight
      // mate and one chamfer. Avoid two coincident decorative bevel layers.
      const B:Vec3=[xa,-d,zb],C:Vec3=[xb,-d,zb],E:Vec3=[xb,-d,za];
      w.panel(key+".chamfer","refit-deck-edge",B,C,c,b);
      w.panel(key+".chamfer","refit-deck-edge",C,E,e,c);
    }
  }
}

type Practical=NonNullable<GalleryStage["lights"]>[number];
/** Room-frame fixtures. The finite photometry (candela divided by squared
 * range) illuminates the case faces and metal. Only the first goes into
 * each ship socket with the host's maximum two actual practicals. */
export function hangarRoomLights(prefix:string):readonly Practical[] {
  return [
    {id:prefix+".light.main",at:[0,15.8,20],color:0xf9fbff,range:65,intensity:900},
    {id:prefix+".light.aperture",at:[-8.6,9.3,1.8], color:0xfff7e9, range:33,intensity:370},
  ];
}
