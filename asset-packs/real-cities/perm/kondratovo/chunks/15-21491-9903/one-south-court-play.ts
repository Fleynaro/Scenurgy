import type {Ink,Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaTile} from "../../area/types";
import {oneSouthCourtEvidence as evidence,oneSouthCourtObjects as layout,oneSouthCourtBeds as beds,oneSouthCourtCells,type CourtCell} from "./one-south-court-survey";
export {oneSouthCourtCells,oneSouthCourtEvidence,oneSouthCourtObjects} from "./one-south-court-survey";

const prefix="kondratovo.105867642.courtyardPlay.";
function frame(s:Survey,id:string,at:XZ,theta:number){
 const t:XZ=[Math.cos(theta),Math.sin(theta)],n:XZ=[-t[1],t[0]],out:XYZ=[n[0],0,n[1]],along:XYZ=[t[0],0,t[1]];
 const p=(u:number,y:number,v:number):XYZ=>[at[0]+u*t[0]+v*n[0],y,at[1]+u*t[1]+v*n[1]];
 const key=prefix+id+".";
 return {p,t,n,out,along,key,
  box:(tag:string,part:string,ink:Ink,u:number,y:number,v:number,w:number,h:number,l:number)=>
    s.box(key+tag,part,ink,p(u,y,v),t,n,w,h,l),
  rod:(tag:string,part:string,ink:Ink,a:XYZ,b:XYZ,r:number,tip=r,sides=s.lod==="near"?7:5)=>
    s.rod(key+tag,part,ink,p(a[0],a[1],a[2]),p(b[0],b[1],b[2]),r,tip,sides),
  quad:(tag:string,part:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,d:XYZ,away:XYZ)=>
    s.quad(key+tag,part,ink,p(a[0],a[1],a[2]),p(b[0],b[1],b[2]),p(c[0],c[1],c[2]),p(d[0],d[1],d[2]),away),
  tri:(tag:string,part:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away:XYZ)=>
    s.tri(key+tag,part,ink,p(a[0],a[1],a[2]),p(b[0],b[1],b[2]),p(c[0],c[1],c[2]),away)
 };
}

/** The silver top tube, blue A legs, and the one visible red seat.
 * An obscured hanger is not substituted with a second guessed seat. */
function swing(s:Survey){
 const {at,theta,clearance:h}=layout.swing,f=frame(s,"swing",at,theta),w=1.48;
 for(const i of [-1,1])for(const j of [-1,1])
  f.rod("leg."+i+"."+j,"swingFrameSupport","blue",[i*(w+.11),0,j*.57],[i*w,h,.0],.033,.026);
 f.rod("tube","swingTopTube","zinc",[-w-.10,h,0],[w+.10,h,0],.027);
 f.box("seat","swingSeat","salmonPanel",-.34,.38,-.035,.42,.043,.19);
 const rope=s.lod==="far"?.013:.007;
 for(const j of [-1,1])f.rod("hanger."+j,"swingHanger","seamConcrete",[-.34+j*.17,.40,-.035],[-.34+j*.17,h,0],rope,rope,4);
}

function tower(s:Survey){
 const {at,theta}=layout.tower,f=frame(s,"tower",at,theta);
 const H=1.13,w=.61,l=.49,eave=1.99,peak=2.49;
 for(const i of [-1,1])for(const j of [-1,1])
  f.box("post."+i+"."+j,"playTowerPost","darkBlue",i*w,eave/2,j*l,.084,eave,.084);
 f.box("deck","playTowerFloor","creamSlat",0,H-.075,0,w*2+.11,.15,1.08);
 for(const side of [-1,1]){
  f.tri("gable."+side,"playTowerGable","shutterBuff",[-.75,eave,side*.57],[.75,eave,side*.57],[0,peak,side*.57],
   [side*f.out[0],0,side*f.out[2]]);
  f.quad("roof."+side,"playTowerRoof","weatheredGreenRoof",[side*.75,eave,-.62],[side*.75,eave,.62],[0,peak,.62],[0,peak,-.62],[0,1,0]);
 }
 // The photograph distinguishes a steel slide directed south from the blue
 // stair/ramp on the east. Leaving the north and south access apertures open
 // is more faithful than four solid side panels.
  for(const side of [-1,1]){
    for(const u of [-.47,.47]){
      f.box("railing."+side+"."+u,"playDeckRail","darkBlue",u,1.63,side*.50,.23,.057,.063);
      f.box("panel."+side+"."+u,"playDeckGuard","faceGreen",u,1.37,side*.51,.21,.46,.058);
    }
    if(side===1)f.box("railingBack","playDeckRail","darkBlue",.0,1.63,.50,.92,.057,.063);
  }
  // The green low play screen sits beside, not across, the slide. Its open
  // geometric handholds are not holes baked into a color texture.
  for(const u of [.665,1.14])f.box("screenFoot."+u,"playScreenSupport","darkBlue",u,.472,-.474,.062,.944,.069);
  if(s.lod==="far")f.box("screen","playClimbScreen","faceGreen",.90,.535,-.474,.48,.85,.036);
  else for(let j=0;j<3;j++)for(let i=0;i<2;i++){
    const u=.78+i*.24,y=.255+j*.28,ou=.12,oy=.14,r=.055;
    const z=-.49, key="screen."+i+"."+j;
    const v=(a:number,hole:boolean):XYZ=>{
      const c=Math.cos(a),s=Math.sin(a),l=hole?r:Math.min(ou/Math.max(.0000001,Math.abs(c)),oy/Math.max(.0000001,Math.abs(s)));
      return [u+c*l,y+s*l,z];
    };
    const corner=Math.atan2(oy,ou),angles=[0,corner,Math.PI/2,Math.PI-corner,Math.PI,Math.PI+corner,Math.PI*1.5,Math.PI*2-corner,Math.PI*2];
    for(let k=1;k<angles.length;k++){
      const a=angles[k-1]!,b=angles[k]!,l=v(a,true),r=v(b,true);
      const back=(p:XYZ):XYZ=>[p[0],p[1],p[2]+.039];
      f.quad(key,"playClimbScreen","faceGreen",v(a,false),v(b,false),r,l,[0,0,-1]);
      f.quad(key+".back","playClimbScreen","faceGreen",back(v(a,false)),back(v(b,false)),back(r),back(l),[0,0,1]);
      f.quad(key+".rim","playClimbHole","canopyOlive",l,r,[r[0],r[1],z+.039],[l[0],l[1],z+.039],[Math.cos(a),Math.sin(a),0]);
    }
  }
 const chute=[[H+.016,-.42],[H-.11,-.72],[.64,-.99],[.23,-1.30],[.075,-1.55]] as const;
 for(let i=1;i<chute.length;i++){
  const [a,z]=chute[i-1]!,[b,t]=chute[i]!;
  f.quad("slideBed."+i,"playSlideChute","zinc",[-.245,a,z],[.245,a,z],[.245,b,t],[-.245,b,t],[0,1,0]);
  for(const edge of [-1,1]){
   const u=edge*.249;
   f.quad("slideReturn."+edge+"."+i,"playSlideRail","baseGray",[u,a,z],[u,b,t],[u,b+.116,t],[u,a+.116,z],
    [edge*f.along[0],0,edge*f.along[2]]);
  }
 }
 for(const i of [-1,1])f.rod("slideLeg."+i,"playSlideFoot","baseGray",[i*.19,0,-1.29],[i*.19,.243,-1.29],.034,.035);
 for(const side of [-1,1]){
  const z=side*.38;
  f.rod("rampStringer."+side,"playRampSupport","darkBlue",[.53,H-.07,z],[2.02,.04,z],.052,.049);
  f.rod("rampRail."+side,"playRampRail","darkBlue",[.55,H+.49,z],[2.00,.48,z],.032,.031);
  for(const j of (s.lod==="far"?[0,2]:[0,1,2,3])){
   const u=.55+j*.44,y=H*(1-j*.286);
   f.rod("rampBaluster."+side+"."+j,"playRampBaluster","blue",[u,y-.08,z],[u,y+.47,z],.024,.024,5);
  }
  f.rod("rampFoot."+side,"playRampFoot","baseGray",[1.96,0,z],[1.96,.21,z],.035);
 }
 for(let i=0,N=s.lod==="far"?3:7;i<N;i++){
  const k=(i+.5)/N;
  f.box("tread."+i,"playRampTread","creamSlat",.57+1.43*k,H*(1-k),0,1.43/N+.04,.08,.82);
 }
}

function seesaw(s:Survey){
 const {at,theta}=layout.seesaw,f=frame(s,"seesaw",at,theta);
 for(const j of [-1,1])f.rod("pivotLeg."+j,"seesawSupport","darkBlue",[0,0,j*.37],[0,.46,0],.038,.036);
 f.rod("beam","seesawBeam","shutterBuff",[-1.28,.27,0],[1.28,.67,0],.040,.038);
 for(const i of [-1,1]){
  const y=.47+i*.18;
  f.box("seat."+i,"seesawSeat","darkBlue",i*1.14,y+.035,0,.24,.048,.29);
  f.rod("gripStem."+i,"seesawGripStem","faceGreen",[i*.91,y-.016,0],[i*.91,y+.235,0],.022,.022,5);
  f.rod("grip."+i,"seesawGrip","darkBlue",[i*.91,y+.235,-.134],[i*.91,y+.235,.134],.016,.016,5);
 }
}

/** Low east gabled playhouse: open-facing, with a solid cyan knee-wall
 * on the photographed side and yellow/wooden eaves. */
function cubby(s:Survey){
 const {at,theta}=layout.cubby,f=frame(s,"cubby",at,theta),u=.68,v=.50,eave=1.15,peak=1.78;
 for(const i of [-1,1])for(const j of [-1,1])f.box("post."+i+"."+j,"cubbyPost","creamSlat",i*u,eave/2,j*v,.081,eave,.08);
 f.box("floor","cubbyFloor","creamSlat",0,.055,0,1.37,.11,1.03);
 f.box("measuredCyanSide","cubbySide","mint",0,.37,-v,1.26,.59,.056);
 f.box("backKneeWall","cubbyBack","creamSlat",-u,.34,0,.061,.55,1.02);
 for(const i of [-1,1]){
  f.tri("gableBack."+i,"cubbyGable","shutterBuff",[i*u,eave-.02,-v-.048],[i*u,eave-.02,v+.048],[i*u,peak,0],
   [i*f.along[0],0,i*f.along[2]]);
  f.quad("roof."+i,"cubbyRoof","tanShingle",[-u-.13,eave,i*(v+.13)],[u+.13,eave,i*(v+.13)],[u+.13,peak,0],[-u-.13,peak,0],[0,1,0]);
  f.rod("gableFascia."+i,"cubbyFascia","shutterBuff",[u+.138,eave-.016,i*(v+.126)],[u+.138,peak+.008,0],.037,.034,5);
  f.box("innerBench."+i,"cubbyIntegralSeat","creamSlat",-.16,.343,i*.35,.87,.053,.19);
 }
}

function sandbox(s:Survey){
 const {at,theta}=layout.sandbox,f=frame(s,"sandbox",at,theta),r=.95;
 const colors:Ink[]=["salmonPanel","darkBlue","shutterBuff","faceGreen","salmonPanel","shutterBuff"];
 for(let k=0;k<6;k++){
  const q=(i:number,rr:number,h:number):XYZ=>[Math.cos(i*Math.PI/3)*rr,h,Math.sin(i*Math.PI/3)*rr];
  const a=q(k,r,.17),b=q(k+1,r,.17),c=q(k+1,r-.115,.17),d=q(k,r-.115,.17);
  f.quad("rim."+k,"sandboxRim",colors[k]!,a,b,c,d,[0,1,0]);
  f.quad("side."+k,"sandboxWall",colors[k]!,q(k,r,.0),q(k+1,r,.0),b,a,[a[0]+b[0],0,a[2]+b[2]]);
  f.tri("sand","sandboxSand","vergeDirtTread",[0,.062,0],q(k,r-.103,.062),q(k+1,r-.103,.062),[0,1,0]);
 }
}

/** Distinct crown envelopes seen in the near reciprocal frames. Layered
 * radial evergreen sprays follow branch structure; their needles are
 * procedural and do not imply an exact photographed branch count. */
function spruce(s:Survey,id:"westSpruce"|"eastSpruce"){
 const {at,theta,clearance}=layout[id],f=frame(s,id,at,theta),west=id==="westSpruce",h=west?8.05:6.25,width=clearance;
 const lean=west?.53:.29,seed=west?71:139;
 const rand=(n:number)=>{const a=Math.sin((n+seed)*12.9898)*43758.5453;return a-Math.floor(a);};
 const tiers=s.lod==="near"?13:s.lod==="mid"?9:6;
 const arms=s.lod==="near"?9:s.lod==="mid"?7:5;
 const pts=s.lod==="near"?5:s.lod==="mid"?3:1;
 f.rod("trunk","spruceTrunk","bark",[0,0,0],[lean,h-.15,.08],west?.135:.102,.023);
 for(let i=0;i<tiers;i++){
  const frac=(i+.57)/tiers,y=h*(.10+.88*frac),a0=frac*lean;
  for(let j=0;j<arms;j++){
   const k=i*17+j*97,a=j*2*Math.PI/arms+i*2.39996323+.38*(rand(k)-.5),x=Math.cos(a),z=Math.sin(a);
   const length=width*Math.pow(1-frac,.82)*(.73+.30*rand(k+1)),dy=length*(-.16+.37*rand(k+2));
   const branchY=y+(rand(k+41)-.44)*.37;
   const base:XYZ=[a0,branchY,.08*y/h],tip:XYZ=[a0+x*length,branchY+dy,base[2]+z*length];
   if(s.lod!=="far")f.rod("wood","spruceBough","bark",base,tip,.027*(1-frac)+.007,.004,4);
   for(let p=0;p<pts;p++){
    const u=.16+.72*p/pts,len=length*(1-u),wide=Math.max(.086,len*(.43+.19*rand(k+p+8))),lo=branchY+dy*u;
    const c:XYZ=[base[0]+x*length*u,lo,base[2]+z*length*u];
    const front:XYZ=[base[0]+x*length*(u+.62*(1-u)),lo+dy*.50+.095,base[2]+z*length*(u+.62*(1-u))];
    for(const side of [-1,1]){
     const a:XYZ=[c[0]+x*len*.26-z*side*wide,c[1]+len*(.22+.25*rand(p+17)),c[2]+z*len*.26+x*side*wide];
     const b:XYZ=[c[0]+x*len*.51-z*side*wide*.62,c[1]-len*.11,c[2]+z*len*.51+x*side*wide*.62];
     f.tri("needles","spruceNeedleSpray",rand(k+p+side+12)>.59?"canopyLeafTip":"canopyCool",c,a,front,[0,1,0]);
     if(s.lod!=="far")f.tri("needles","spruceNeedleSpray","canopyOlive",a,b,front,[0,1,0]);
     if(s.lod==="near")f.tri("needles","spruceNeedleSpray","canopyCool",c,b,front,[0,.6,.4]);
    }
   }
  }
 }
}

function clipEast(poly:readonly XZ[],max:boolean){
 const b=384,inside=(p:XZ)=>max?p[0]<=b:p[0]>=b,out:XZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,c=poly[(i+1)%poly.length]!,ai=inside(a),ci=inside(c);
  if(ai)out.push(a);
  if(ai!==ci){const t=(b-a[0])/(c[0]-a[0]);out.push([b,a[1]+(c[1]-a[1])*t]);}
 }return out;
}
function dirt(s:Survey,cell:CourtCell) {
 let n=0;
 for(const bed of beds){
  const ring=clipEast(bed.ring,cell==="x3-z-5");
  if(ring.length<3)continue;
  const point=([x,z]:XZ):XYZ=>[x,.017,z],key=prefix+"earth."+bed.id+"."+cell;
  // Small star-shaped surface cut from the recorded pocket, not a road replacement.
  for(let i=1;i<ring.length-1;i++)s.tri(key,"courtyardPlayEarth","vergeDirtTread",point(ring[0]!),point(ring[i]!),point(ring[i+1]!),[0,1,0]);
  n++;
 }
 return n;
}
/** Raised thin blades occur at the irregular verge of the observed pocket,
 * with a clean sandy middle. They represent continuous growth, not a series
 * of separately mapped plants. No blade starts over a footway. */
function fringingGrass(s:Survey,cell:CourtCell) {
 if(s.lod==="far")return;
 for(const {id,ring} of beds)for(let k=0;k<ring.length;k++){
  const a=ring[k]!,b=ring[(k+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
  const N=Math.max(2,Math.round(l/(s.lod==="near"?.36:.74)));
  for(let i=0;i<N;i++){
   const j=17*k+43*i,r=Math.sin(j*129.432+11)*.5+.5,base=(i+.28+.41*r)/N,depth=.06+(r*r)*.55;
   const x=a[0]+base*dx+dz/l*depth,z=a[1]+base*dz-dx/l*depth;
   if((x<384)!==(cell==="x3-z-5")||r<.18)continue;
   const m=prefix+"naturalVerge."+id+"."+cell;
   for(let p=0,steps=s.lod==="near"?7:3;p<steps;p++){
    const th=p*2.39996323+j*.113,u=Math.cos(th),v=Math.sin(th),d=.03+.066*(p%4),xx=x+u*d,zz=z+v*d;
    const h=.058+.17*((p+i+k)%7)/6,w=.013+(p%3)*.008,y=.015,lean=.032+h*.28;
    const a:XYZ=[xx-u*w,y,zz-v*w],b:XYZ=[xx+u*w,y,zz+v*w],q:XYZ=[xx+.25*lean,y+h*.63,zz-u*lean*.44],t:XYZ=[xx+v*lean,y+h,zz-u*lean];
    const ink:Ink=(p+i)%5===0?"vergeAutumnLeaf":(p+i)%3===0?"leaf3":"canopyOlive";
    s.tri(m,"courtyardGrassBlade",ink,a,b,q,[v,.18,-u]);
    if(s.lod==="near")s.tri(m,"courtyardGrassBlade",ink,q,b,t,[v,.18,-u]);
   }
  }
 }
}

type Key=keyof typeof layout;
const draw:Readonly<Record<Key,(s:Survey)=>void>>={swing,tower,seesaw,cubby,sandbox,westSpruce:s=>spruce(s,"westSpruce"),eastSpruce:s=>spruce(s,"eastSpruce")};
/** Use original source proof gates. The complete model draws the identical
 * two cell contributions; attached objects remain wholly in the cell
 * containing their ground anchor, even when a branch crosses the seam. */
export function drawOneSouthCourt(s:Survey,tiles:readonly AreaTile[],cell?:string){
 let objects=0,earth=0;
 if(cell!=null&&!oneSouthCourtCells.some(k=>k===cell))return {courtPlayObjects:objects,courtPlayBedSlices:earth};
 const featureIds=new Set(tiles.flatMap(t=>t.streets.map(x=>x.id)));
 if(![...evidence.walks,...evidence.drives].every(k=>featureIds.has(k)))return {courtPlayObjects:objects,courtPlayBedSlices:earth};
 for(const k of oneSouthCourtCells){
  if(cell!=null&&cell!==k)continue;
  earth+=dirt(s,k);fringingGrass(s,k);
  for(const id of Object.keys(draw) as Key[]){
   if((layout[id].at[0]<384)!==(k==="x3-z-5"))continue;
   draw[id](s);objects++;
  }
 }
 return {courtPlayObjects:objects,courtPlayBedSlices:earth};
}
