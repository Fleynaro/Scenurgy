import type { Ink, LOD, XYZ, XZ } from "../../../../../construction/observed-model";
interface Front{
  face:string; originZ:number; tangentZ:number; height:number; plinth:number; step:number; floors:number; length:number; lod:LOD;
  rect:(id:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,depth:number)=>void;
  box:(id:string,kind:string,ink:Ink,u:number,y:number,offset:number,w:number,h:number,gauge:number)=>void;
  point:(u:number,y:number,depth:number)=>XYZ; hidden:(point:XZ,height:number)=>boolean;
  liftUpperFloor:(floor:number)=>number;
}
const glass=["smokeGlass","skyGlass","glass2","skyGlass","curtain","glass","smokeGlass"] as const;
/** Four public 360 stations show differently sized groups and distinct, non-repeating
 * vertical brick fields. Longitudinal marks below are metre intervals on this SPECIFIC
 * east front. Reuse across LODs, never as a template for an unrelated address. */
export function sixAEastFront(f:Front):number{
 const {face,originZ,tangentZ,height:H,plinth,step,floors,length:len,rect,box,point,hidden,lod,liftUpperFloor}=f;
 const across=(za:number,zb:number)=>{const a=(za-originZ)/tangentZ,b=(zb-originZ)/tangentZ;return [Math.max(0,Math.min(a,b)),Math.min(len,Math.max(a,b))] as const;};
 const paint:readonly (readonly [number,number,Ink])[]=[[-77,-68.5,"darkBrick"],[-68.5,-49.2,"warmBrick"],
   [-49.2,-46.0,"russet"],[-46.0,-35.25,"darkBrick"],[-35.25,-11.8,"warmBrick"],[-11.8,-9.6,"deepBrick"]];
 if(H<=3.2){
  const y=H-.26;box(face+".shopCornice","lowCommercialCornice","balconyBrick",len/2,y,.19,len,.49,.42);
  const z=originZ+tangentZ*len/2;
  if((z> -32&&z< -14)||(z< -50&&z> -70))rect(face+".shopNameplate","publicShopNameplate","faceGreen",len/2,y,Math.min(3.2,len*.46),.34,.414);
 }
 if(H<=12)return 0;
 for(const [za,zb,ink] of paint){const [lo,hi]=across(za,zb);if(hi-lo<.08)continue;
  const start=ink==="warmBrick"?Math.min(H,7.35):plinth;
  rect(face+".observedBrick."+Math.abs(za*10),"brickField",ink,(lo+hi)/2,(H+start)/2,hi-lo,H-start,.034);
  if(start>plinth)rect(face+".occupiedBase"+Math.abs(za*10),"brickField",za===-35.25?"russet":"deepBrick",
   (lo+hi)/2,(plinth+start)/2,hi-lo,start-plinth,.034);
 }
 // Nose-level and upper protected galleries are not identical bays. Reject hidden
 // portions shared between archive wings rather than painting through the roof.
 const upper:readonly (readonly [number,number,number])[]=[[-75.3,-72.9,3],[-69.2,-68.3,1],[-65.9,-65,1],
   [-63,-57,6],[-56,-50.7,5],[-48.1,-46.7,2],[-42.8,-41.9,1],[-40.1,-38.8,2],[-36.2,-31.0,5],
   [-30.3,-24.3,6],[-23.4,-18.7,5],[-18.1,-12,6]];
 const lower:readonly (readonly [number,number,number])[]=[[-74.8,-73,2],[-68.6,-67,2],[-62.6,-61.5,1],
   [-58.1,-56.8,2],[-54.2,-52.9,2],[-48.0,-46.8,1],[-43.1,-41.6,2],[-40.3,-38.7,2],
   [-33.7,-30.7,3],[-29.9,-28.3,2],[-25.2,-23.9,2],[-19.0,-17.4,2],[-14.5,-12.9,2]];
 let count=0;
 for(let fl=0;fl<floors;fl++){const cy=.52+(fl+.52)*step+liftUpperFloor(fl),isUpper=cy>8.0;
  for(const [gi,[za,zb,lights]] of (isUpper?upper:lower).entries()){
   const [lo,hi]=across(za,zb),u=(hi+lo)/2,w=hi-lo,pt=point(u,cy,.16);if(w<.09||hidden([pt[0],pt[2]],cy))continue;
   const id=face+".actualBay."+fl+"."+gi,h=isUpper?1.46:1.55,depth=isUpper&&lights>=4?.25:.057;
   if(lod!=="far" && depth>.1)box(id+".oriel","glazedReturn","frame",u,cy,depth/2,w,h,depth);
   else rect(id+".frame","windowFrame","frame",u,cy,w,h,depth);
   for(let c=0;c<lights;c++){
    const [l,hz]=across(za+.061+(zb-za-.11)*c/lights,za-.029+(zb-za-.11)*(c+1)/lights);if(hz-l<=.04)continue;
    rect(id+".glass."+c,"windowPane",glass[(c+2*gi+fl)%glass.length]!,
      (l+hz)/2,cy,hz-l,h-.12,depth+.008);}
   if(lod==="near")rect(id+".sill","windowSill","sill",u,cy-h/2-.022,w+.075,.065,depth+.013);
   count++;
  }
 }return count;
}

