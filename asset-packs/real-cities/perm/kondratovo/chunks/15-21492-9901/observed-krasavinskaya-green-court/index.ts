import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
type Interval=readonly [number,number,Ink,string];
type Profile={native:Wall; style:"lime-loggia"|"east-mosaic"|"west-visible-colour";panos:readonly string[]};
const d="2025-09-15:";
export const krasavinskayaGreenCourt:Readonly<Record<number,Profile>>={
 1:{native:[0,27,941.654,1189.790,949.272,1180.273],style:"west-visible-colour",
  panos:[d+"1408502657_648875999_23_1758789880"]},
 5:{native:[0,27,1016.868,1151.413,1025.751,1158.714],style:"east-mosaic",
  panos:[d+"1408515500_648880851_23_1758789679",d+"1408520153_648881154_23_1758789975"]},
 6:{native:[0,27,1025.751,1158.714,985.439,1209.197],style:"lime-loggia",
  panos:[d+"1408511730_648875920_23_1758789689",d+"1408513675_648878391_23_1758789684"]},
};

const pixels:readonly (readonly Ink[])[]=[
 ["civicLime","civicYellow","civicApricot","civicLime","civicGreen","civicYellow","civicApricot","civicGreen"],
 ["civicGreen","civicLime","civicYellow","civicApricot","civicGreen","civicGreen","civicYellow","civicApricot"],
 ["civicGreen","civicGreen","civicApricot","civicYellow","civicLime","civicGreen","civicGreen","civicGreen"],
 ["civicGreen","civicGreen","civicGreen","civicGreen","civicGreen","civicGreen","civicGreen","civicYellow"],
];
const fractions=[0,.12,.23,.35,.47,.59,.72,.84,1] as const;

/** The chosen native sides of the same original 27 m owner. The visible
 * eastern abstract colour field is rebuilt as a few matte pigment pieces,
 * not copied imagery. The west end is too oblique to reproduce the pattern. */
export function paintKrasavinskayaGreenCourt(s:Survey,id:string,plane:number,wall:Wall,origin:XZ):boolean{
 if(id!=="1562720969"||s.lod==="far"||s.baseFacadeLod==="far"||s.wholeDistrictPreview)return false;
 const q=krasavinskayaGreenCourt[plane];
 if(!q||wall.some((v,i)=>Math.abs(v-q.native[i]!)>.0031))return false;
 const [lo,hi,x,z,X,Z]=wall,dx=X-x,dz=Z-z,L=Math.hypot(dx,dz),H=hi-lo,t:XYZ=[dx/L,0,dz/L],n:XYZ=[dz/L,0,-dx/L];
 const p=(u:number,y:number,d=0):XYZ=>[x-origin[0]+u*t[0]-d*n[0],lo+y,z-origin[1]+u*t[2]-d*n[2]];
 const near=s.baseFacadeLod==="near",key="kondratovo.krasavinskaya.greenCourt."+id+".w"+plane;
 let serial=0;
 function tile(a:number,b:number,y:number,Y:number,ink:Ink,kind:string){
  if(b-a<1e-5||Y-y<1e-5)return;
  const g=key+"."+kind+"."+serial++,d=near&&kind==="greenCourtGlazing"?.075:0;
  s.quad(g,kind,ink,p(a,y,d),p(b,y,d),p(b,Y,d),p(a,Y,d),n);
  if(d){
   s.quad(g+".sill","greenCourtWindowReveal","sill",p(a,y),p(b,y),p(b,y,d),p(a,y,d),[0,1,0]);
   s.quad(g+".head","greenCourtWindowReveal","seamConcrete",p(a,Y),p(b,Y),p(b,Y,d),p(a,Y,d),[0,-1,0]);
   s.quad(g+".left","greenCourtWindowReveal","frame",p(a,y),p(a,y,d),p(a,Y,d),p(a,Y),t);
   s.quad(g+".right","greenCourtWindowReveal","frame",p(b,y),p(b,y,d),p(b,Y,d),p(b,Y),[-t[0],0,-t[2]]);
  }
 }
 if(q.style!=="lime-loggia"){
  const start=15.48,end=26.42;
  tile(0,L,0,.62,"civicFoundation","greenCourtEndPlinth");
  const heights=[.62,3.8,6.6,9.52,12.43,start];
  for(let i=1;i<heights.length;i++){
   const a=heights[i-1]!,b=heights[i]!;
   tile(0,L,a,b-.024,"baseGray","greenCourtBlindEnd");
   tile(0,L,b-.024,b,"seamConcrete","greenCourtPanelJoint");
  }
  if(q.style==="west-visible-colour"){
   tile(0,L,start,end,"civicGreen","greenCourtSeenTint");
  }else if(!near){
   tile(0,L,start+1.9,end,"civicGreen","greenCourtMosaicGround");
   tile(0,L,start,start+1.9,"civicYellow","greenCourtMosaicOchre");
   // Mid also uses a disjoint upper field; never draw behind an opaque band.
  }else{
   // Author the composition on a skewed lattice. Each quadrilateral gets one
   // split and shared corners, so adjacent patches never produce depth acne.
   const rows=pixels.length,cols=fractions.length-1;
   const node=(i:number,j:number):XYZ=>{
    const f=fractions[i]!,v=j/rows,inside=i>0&&i<cols,inner=j>0&&j<rows;
    const u=f+(inside?.028*Math.sin(i*1.67+j*1.43):0);
    return p(u*L,start+(v+(inner?.075*Math.sin(i*1.18-j*1.93):0))*(end-start));
   };
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const [a,b,c,e]=[node(i,j),node(i+1,j),node(i+1,j+1),node(i,j+1)];
    const ink=pixels[j]![i]!,other=(i+j)%3===1?"civicGreen":ink;
    s.tri(key+".mosaic."+serial++,"greenCourtMosaicColour",ink,a,b,c,n);
    s.tri(key+".mosaic."+serial++,"greenCourtMosaicColour",other,a,c,e,n);
   }
  }
  tile(0,L,end,H,"sill","greenCourtCoping");
  return true;
 }

 const modules=[
  {lo:0,hi:.20,bay:.55,ratio:.55},{lo:.20,hi:.39,bay:.48,ratio:.62},
  {lo:.39,hi:.59,bay:.57,ratio:.55},{lo:.59,hi:.78,bay:.52,ratio:.53},
  {lo:.78,hi:1,bay:.44,ratio:.55},
 ];
 function row(y:number,Y:number,spans:readonly Interval[],green:readonly Interval[]=[]){
  const stops=[0,L,...spans.flatMap(k=>[k[0],k[1]]),...green.flatMap(k=>[k[0],k[1]])].sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){
   const a=Math.max(0,stops[i-1]!),b=Math.min(L,stops[i]!),m=(a+b)*.5;
   const q=spans.find(k=>m>=k[0]&&m<=k[1])??green.find(k=>m>=k[0]&&m<=k[1]);
   tile(a,b,y,Y,q?.[2]??"chalk",q?.[3]??"greenCourtPanel");
  }
 }
 function pane(out:Interval[],a:number,b:number,count:number,seed:number){
  const d=(b-a)/count,f=near?.043:.071;
  if(d<2*f)return;
  for(let i=0;i<count;i++){
   const A=a+i*d,B=A+d;
   out.push([A,A+f,"frame","greenCourtMullion"],[A+f,B-f,(i+seed)%7===0?"glass3":(i+seed)%5===0?"curtain":"glass","greenCourtGlazing"],[B-f,B,"frame","greenCourtMullion"]);
  }
 }
 tile(0,L,0,.64,"civicFoundation","greenCourtPlinth");
 const floor=(26.62-.64)/9;
 for(let j=0;j<9;j++){
  const y=.64+j*floor,Y=y+floor,up=j>=5,skirts:Interval[]=[],windows:Interval[]=[],paint:Interval[]=[];
  for(const [k,m] of modules.entries()){
   const a=m.lo*L,b=m.hi*L,l=b-a,c=a+l*m.bay,w=l*m.ratio*(up?1:.52),left=c-w/2,right=c+w/2;
   skirts.push([left,right,"baseGray","greenCourtSilverCladding"]);
   pane(windows,left,right,near?Math.max(3,Math.min(7,Math.round(w/.78))):2,k+j);
   for(const u of [a+l*.115,b-l*.13]){
    if(u+.72<left||u-.72>right)pane(windows,u-.64,u+.64,near?2:1,k+j+2);
   }
   if(up)paint.push([a+.06,b-.06,"faceGreen","greenCourtLimeBand"]);
  }
  row(y,y+.88,skirts,paint);
  row(y+.88,y+2.42,windows,paint);
  row(y+2.42,Y-.025,skirts,paint);
  tile(0,L,Y-.025,Y,"sill","greenCourtPanelJoint");
 }
 tile(0,L,26.62,H,"sill","greenCourtCoping");
 return true;
}
