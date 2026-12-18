import type {Ink,LOD} from "../../../../../construction/observed-model";
import {sign} from "../../../construction/observed-frontage";

/** The ochre retail return occupies only the southern side of the mapped
 * low volume. In W1/W2 the northern fronts really are red/cocoa, so those
 * faces are outside this review. Keep the unmeasured frontage height at
 * the existing 3 m envelope; don't infer a new roof from an eave stripe. */
export function isSixASouthShop(part:string,ring:number,edge:number){
 return part==="1580524954"&&ring===0&&edge>=3&&edge<=5;
}
type StreetShop={
 readonly face:string;readonly edge:number;readonly height:number;readonly plinth:number;
 readonly length:number;readonly originZ:number;readonly tangentZ:number;readonly reverse:boolean;
 readonly lod:LOD;
 readonly rect:(id:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,d:number)=>void;
 readonly box:(id:string,kind:string,ink:Ink,u:number,y:number,d:number,w:number,h:number,depth:number)=>void;
};
/** W3/W4 agree on a deep horizontal eave over the ochre wall, one short
 * white window in a largely solid field, and a compact framed shopfront
 * just north of it. This is observed exterior trim, not a new doorway
 * or a replacement facade/footprint. */
export function sixASouthShop({face,edge,height,plinth,length,originZ,tangentZ,reverse,lod,rect,box}:StreetShop){
 const depth=.78,tall=.73,lip=height-.018,lower=lip-tall;
 const overhang=edge===3?depth:0; // meet the perpendicular fascia at the genuine outer corner
 box(face+".ochreFascia","retailOverhang","honey",(length+overhang)/2,(lip+lower)/2,
  depth/2,length+overhang,tall,depth);
 if(lod==="near")rect(face+".fasciaDrip","metalDrip","warmBand", (length+overhang)/2,lower+.049,
  length+overhang,.074,depth+.006);

 const clip=(p:number,q:number):readonly [number,number]=>{
  const a=(p-originZ)/tangentZ,b=(q-originZ)/tangentZ;
  return [Math.max(.037,Math.min(a,b)),Math.min(length-.037,Math.max(a,b))];
 };
 const pane=(id:string,l:number,r:number,bottom:number,head:number,count:number,frame:Ink="frame")=>{
  if(r-l<.33)return 0;
  const u=(r+l)/2,w=r-l,y=(bottom+head)/2,h=head-bottom;
  if(lod==="near")box(face+"."+id+".jamb","publicSashReveal",frame,u,y,.052,w,h,.104);
  else rect(face+"."+id+".jamb","publicSashReveal",frame,u,y,w,h,.105);
  const panes=lod==="far"?Math.max(1,Math.ceil(count/2)):count,step=w/panes;
  for(let i=0;i<panes;i++){
   rect(face+"."+id+".glass."+i,"publicDisplayGlazing",i%2?"glass2":"smokeGlass",l+(i+.5)*step,
    y,step-.064,h-.12,.114);
  }
  if(lod!=="far")rect(face+"."+id+".divider","publicDisplayTransom",frame,u,bottom+h*.68,w,.052,.122);
  return 1;
 };
 if(edge===3){
  return pane("returnLight",length*.21,length*.325,1.14,1.67,2);
 }
 let count=0;
 if(edge===4){
  const [a,b]=clip(-72.92,-71.11);
  count+=pane("singleLight",a,b,1.13,1.82,3);
  const [lo,hi]=clip(-66.86,-62.03);
  count+=pane("retailGroup",lo,hi,plinth+.11,lower+.058,5,"shopCharcoal");
  const u=Math.min(length-2.31,hi-1.52);
  sign({lod,reverse,wall:(tag,kind,ink,a,b,y0,y1,z=depth+.012)=>
   rect(face+"."+tag,kind,ink,(a+b)/2,(y0+y1)/2,b-a,y1-y0,z)},
   "pharmacyTitle","АПТЕКА",u,lower+.22,4.36,.32,"storefrontGreen",depth+.016);
 }else if(edge===5){
  const [lo,hi]=clip(-61.48,-59.40);
  count+=pane("retailEnd",lo,hi,plinth+.11,lower+.058,2,"shopCharcoal");
 }
 return count;
}
