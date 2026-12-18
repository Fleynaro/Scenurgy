import type {Ink, Survey, XYZ, XZ} from "../../../../../construction/observed-model";

type WindowSet=Readonly<Record<number,readonly number[]>>;
type PhotoHome={
 wall:Ink;gable:Ink;roof:Ink;plinth:Ink;frontGable:number;rise:number;
 windows:WindowSet;attic:readonly number[];stationIds:readonly string[];
};
/**
 * Street-visible walls only. Fractions place recognizable windows along the
 * unchanged archive wall. Camera bearings and parallax identify gable edges,
 * while their rises above the 3m archive eave are judged from the panoramas.
 * Back faces are kept solid, and no interiors/entries are inferred.
 */
const profiles:Readonly<Record<string,PhotoHome>>={
 "1579912453":{wall:"shopWalnut",gable:"shopWalnut",roof:"brownSlateRoof",plinth:"umber",
  frontGable:2,rise:1.9,windows:{2:[.20,.46,.74]},attic:[2],stationIds:["1408526399","1408525104"]},
 "1579912953":{wall:"chalk",gable:"observedLarch",roof:"weatheredAnthraciteRoof",plinth:"sill",
  frontGable:1,rise:2.35,windows:{0:[.22,.49,.75],1:[.30,.64],3:[.29,.62]},attic:[1,3],stationIds:["1408525104","1408524090"]},
 "1579913053":{wall:"rust",gable:"rust",roof:"agedBrownRibbedMetal",plinth:"panelConcrete",
  frontGable:2,rise:2.2,windows:{1:[.21],2:[.28,.61],3:[.75]},attic:[2],stationIds:["1408525104","1408524090"]},
};
export const westHouseReview=(id:string)=>profiles[id];
const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
function normalUp(a:XYZ,b:XYZ,c:XYZ):XYZ{
 const u:XYZ=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v:XYZ=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
 const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
 const l=Math.hypot(x,y,z),sign=y<0?-1:1;
 return [sign*x/l,sign*y/l,sign*z/l];
}
export function drawWestObservedHome(s:Survey,id:string,key:string,corners:readonly XZ[],eave:number):boolean{
 const p=profiles[id];if(!p||corners.length!==4)return false;
 const xyz=(v:XZ,h:number):XYZ=>[v[0],h,v[1]];
 const g=p.frontGable,opposite=(g+2)%4,a=corners[g]!,b=corners[(g+1)%4]!,c=corners[(g+2)%4]!,d=corners[(g+3)%4]!;
 const top=eave+p.rise, r0=xyz(mid(a,b),top), r1=xyz(mid(c,d),top);
 const a3=xyz(a,eave),b3=xyz(b,eave),c3=xyz(c,eave),d3=xyz(d,eave);
 s.quad(key+".westRoof.a","observedGableRoof",p.roof,a3,d3,r1,r0,normalUp(a3,d3,r1));
 s.quad(key+".westRoof.b","observedGableRoof",p.roof,b3,c3,r1,r0,normalUp(b3,c3,r1));
 const winding=Math.sign(corners.reduce((sum,v,j)=>{const w=corners[(j+1)%4]!;return sum+v[0]*w[1]-v[1]*w[0];},0));
 for(const [side,v] of corners.entries()){
  const w=corners[(side+1)%4]!,dx=w[0]-v[0],dz=w[1]-v[1],len=Math.hypot(dx,dz);
  if(len<.01)throw Error("Invalid reviewed western house edge "+id);
  const out:XYZ=[winding*dz/len,0,-winding*dx/len],pkey=key+".westFace."+side;
  const point=(u:number,y:number,bias=0):XYZ=>[v[0]+dx*u/len+out[0]*bias,y,v[1]+dz*u/len+out[2]*bias];
  const rect=(name:string,part:string,ink:Ink,lo:number,hi:number,y0:number,y1:number,bias=0)=>
   s.quad(pkey+"."+name,part,ink,point(lo,y0,bias),point(hi,y0,bias),point(hi,y1,bias),point(lo,y1,bias),out);
  const band=id==="1579913053"?.35:.23;
  rect("plinth","observedPlinth",p.plinth,0,len,0,band);
  rect("wall","observedExteriorWall",p.wall,0,len,band,eave);
  if(side===g||side===opposite){
   s.tri(pkey+".gable","observedGableInfilling",p.gable,point(0,eave),point(len,eave),point(len/2,top),out);
  }
  const slots=p.windows[side]??[];
  const furnishings=(label:string,u:number,cy:number,width:number,height:number)=>{
   const lo=u-width/2,hi=u+width/2,y0=cy-height/2,y1=cy+height/2;
   if(s.baseFacadeLod==="far"){rect(label,"observedOpening","glass2",lo,hi,y0,y1,.016);return;}
   rect(label+".frame","observedWindowFrame","frame",lo-.085,hi+.085,y0-.075,y1+.075,.012);
   rect(label+".glass","observedOpening","glass2",lo,hi,y0,y1,.023);
   if(s.baseFacadeLod==="near"){
    rect(label+".mullion","observedWindowFrame","frame",u-.023,u+.023,y0,y1,.034);
    if(id!=="1579913053")rect(label+".cross","observedWindowFrame","frame",lo,hi,cy-.024,cy+.024,.035);
    rect(label+".sill","observedWindowSill","sill",lo-.13,hi+.13,y0-.09,y0-.038,.051);
   }
  };
  slots.forEach((f,i)=>furnishings("opening"+i,len*f,1.56,id==="1579913053"?.83:.79,id==="1579912453"?1.24:1.12));
  if(p.attic.includes(side))furnishings("attic",len/2,eave+p.rise*.45,.45,.69);
  if(s.baseFacadeLod!=="far"&&id!=="1579912453"){
   rect("cornice","observedCornice",id==="1579913053"?"frame":"sill",0,len,eave-.12,eave+.025,.02);
  }
 }
 return true;
}
