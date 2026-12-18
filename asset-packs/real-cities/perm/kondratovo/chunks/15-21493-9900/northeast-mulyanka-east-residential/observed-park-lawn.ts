import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import evidence from "./observed-park-lawn.json";

const name="kondratovo.mulyanka.eastResidential.kufoninaPublicLawn";
const up:XYZ=[0,1,0];
const rnd=(i:number)=>.5+.5*Math.sin(i*3.746+1.168);

function fullCanopy(s:Survey,key:string,x:number,z:number,r:number,h:number,tone:string,seed:number){
 const L=s.baseFacadeLod==="near"?8:s.baseFacadeLod==="mid"?6:4;
 for(let j=0;j<L;j++){
  const a=j*2.39996323+seed*.784,dx=Math.cos(a),dz=Math.sin(a),phase=rnd(j+seed*3);
  const reach=r*(.43+.4*phase),top=h*(.51+.485*rnd(j*3+seed));
  const leaf=(w:number,t:number,y:number):XYZ=>[x+t*dx-w*dz,y,z+t*dz+w*dx];
  const root=leaf(0,0,-.041),tip=leaf(0,reach,top*.7),stem=leaf(0,reach*.72,top*.62);
  const wand=.016+phase*.025;
  s.tri(key,"schematicPublicShrubTwig","bark",root,leaf(-wand,reach*.55,top*.44),stem,up);
  // Individual angled leafy sprays, in two overlapping planes. All extremities
  // are strictly inside the baked clearance radius. No floating ball canopy.
  for(let k=0;k<2;k++){
   const shift=reach*(.45+.22*k),w=r*(.16+.10*phase),y=top*(.53+.22*k);
   const p=leaf(0,shift*.43,y*.6),a=leaf(w*.9,shift*.76,y*.93),b=leaf(-w,shift*.88,y*.85);
   const q=leaf(-w*.4,shift*.64,y*1.17),mid=leaf(0,reach*(.70+.08*k),y);
   const ink:Ink=tone==="rust"?(phase>.3?"vergeAutumnLeaf":"leaf2")
    :tone==="mixed"?(phase>.64?"vergeAutumnLeaf":"leaf2"):(phase>.6?"leaf2":"leaf");
   const rev:XYZ=[-dx,.18,-dz];
   const dir:XYZ=[dx,.40,dz];
   s.tri(key,"schematicPublicShrubFoliage",ink,p,a,mid,dir);
   s.tri(key,"schematicPublicShrubFoliage",ink,p,mid,b,rev);
   s.tri(key,"schematicPublicShrubFoliage",ink,b,mid,q,dir);
   s.tri(key,"schematicPublicShrubFoliage",ink,a,q,mid,rev);
  }
  s.tri(key,"schematicPublicShrubLeaf","leaf2",stem,tip,leaf(wand,reach*.83,top*.73),up);
 }
}

export function drawKufoninaPublicLawnPlants(s:Survey,cell?:string):void {
 for(const [i,q] of evidence.observedShrubMasses.entries()){
  const x=q.at[0]!,z=q.at[1]!;
  if(cell!==undefined&&cell!==`x${Math.floor(x/96)}-z${Math.floor(z/96)}`)continue;
  fullCanopy(s,name+".shrubs."+i,x,z,q.r,q.h,q.tone,i+1);
 }
}

/** Existing archive samples still stay inside verified vegetation; only their
 * schematic size and branching change to resemble the local young trees. */
export function drawKufoninaLawnSapling(s:Survey,key:string,ref:string,x:number,z:number):boolean {
 const i=evidence.retuneOldPlantSamples.indexOf(ref);
 if(i===-1)return false;
 const h=1.28+i*.15,offset=.13-.09*i;
 s.rod(key+".sapling","schematicPublicSaplingTrunk","bark",[x,-.041,z],[x+offset,h,z-.04],.035,.015,5);
 for(let j=0;j<3;j++){
  const a=i*.7+j*2.399963,span=.25+j*.04,dx=span*Math.cos(a),dz=span*Math.sin(a);
  const y=h-.44+j*.16;
  s.rod(key+".shoot."+j,"schematicPublicSaplingBranch","bark",
   [x+offset*.57,y-.21,z],[x+dx,y+.11,z+dz],.014,.005,5);
  for(let k=0;k<(s.baseFacadeLod==="near"?4:2);k++){
   const p=(n:number,v:number,t:number):XYZ=>[x+dx*t+Math.sin(k*1.6)*n,y+v,z+dz*t+Math.cos(k*1.6)*n];
   const ink:Ink=(i+j+k)%5===0?"vergeAutumnLeaf":k%2?"leaf2":"leaf";
   s.quad(key+".spray."+j+"."+k,"schematicPublicSaplingFoliage",ink,
    p(0,.01,1),p(.18,.22,1.14),p(0,.36,1.57),p(-.16,.22,.93),up);
  }
 }
 return true;
}
