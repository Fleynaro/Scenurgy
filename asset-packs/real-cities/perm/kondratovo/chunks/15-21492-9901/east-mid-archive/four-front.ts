
import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import {paintBaseFacade,type BaseFacadeWall,type BaseFacadeStyle} from "../../../construction/base-facade";

type Stat={windowCount:number;schematicEntrances:number};
/** The distinctive orange recessed balconies are visible in 1408523160.
 * This handles one supported facade plane, not a generic palette over the whole tower. */
export function paintYablokovaFourFront(s:Survey,g:string,part:string,poly:number,r:number,edge:number,w:BaseFacadeWall,look:BaseFacadeStyle):Stat|undefined{
 if(s.lod==="far"||poly||r)return;
 const isCommercial=g==="6166030229"&&part===g&&(edge===0||edge===3);
 if(!isCommercial&&(g!=="4292480328"||part!=="6794231904"||edge!==3))return;
 const [ax,az]=w.a,[bx,bz]=w.b,L=Math.hypot(bx-ax,bz-az),u:XZ=[(bx-ax)/L,(bz-az)/L],n=w.outward;
 const p=(x:number,y:number,d=0):XYZ=>[ax+u[0]*x-n[0]*d,y,az+u[1]*x-n[1]*d];
 const norm:XYZ=[n[0],0,n[1]], id=w.id+".evidence";
 const rect=(k:string,ink:Ink,a:number,b:number,c:number,d:number,inset=0)=>{
  if(b-a<1e-5||d-c<1e-5)return;
  s.quad(id+"."+k,k,ink,p(a,c,inset),p(b,c,inset),p(b,d,inset),p(a,d,inset),norm);
 };
 if(isCommercial){
  if(edge===0){
   rect("commercialFoundation","baseGray",0,L,0,.26);
   rect("commercialMetalPanels","baseGray",0,L,.26,w.top-.23);
   rect("commercialRoofTrim","seamConcrete",0,L,w.top-.23,w.top);
  }else{
   // Blank western service wall and blue end panels. Photo doors can be
   // seen, but the exterior position and connection are not surveyed.
   const end=L-5.8;
   rect("commercialFoundation","shopCharcoal",0,L,0,.20);
   rect("commercialMetalPanels","baseGray",0,end,.20,4.0);
   rect("commercialBluePanel","darkBlue",end,L,.20,4.0);
   rect("commercialCanopyBand","baseGray",0,L,4.0,w.top);
  }
  return {windowCount:0,schematicEntrances:0};
 }
 const h0=3.10,hi=w.top-.16;
 const a=.48,b=L-.52;
 const center=w.entriesAt?.[0]??null;
 let official=0;
 if(center!==null&&center>.72&&center<L-.72){
  const lo=center-.66,up=center+.66;
  rect("entryGreyConcrete","baseGray",0,lo,0,h0);
  rect("entryGreyConcrete","baseGray",up,L,0,h0);
  rect("entryGreyConcrete","baseGray",lo,up,2.30,h0);
  rect("entryDoorJamb","frame",lo,lo+.073,0,2.30,.083);
  rect("entryDoorJamb","frame",up-.073,up,0,2.30,.083);
  rect("entryDoorHead","frame",lo+.073,up-.073,2.23,2.30,.083);
  rect("entryDoorGlass","smokeGlass",lo+.073,center-.029,0,2.23,.083);
  rect("entryDoorMullion","frame",center-.029,center+.029,0,2.23,.083);
  rect("entryDoorGlass","smokeGlass",center+.029,up-.073,0,2.23,.083);
  official=1;
 }else{
  const c=paintBaseFacade(s,{...w,id:id+".base",top:h0},{...look,wall:"baseGray",floors:1,accentPattern:"none"});
  official=c.schematicEntrances;
 }
 const yRows=12, row=(hi-h0)/yRows,depth=s.lod==="near"?.44:.26;
 rect("topConcreteBand","baseGray",0,L,hi,w.top);
 for(let i=0;i<yRows;i++){
  const y=h0+i*row,z=y+row,f=y+.46,t=z-.14;
  rect("balconyTerracottaPillar","terra",0,a,y,z);
  rect("balconyTerracottaPillar","terra",b,L,y,z);
  rect("balconyEdge","terra",a,b,y,f);
  rect("balconyEdge","terra",a,b,t,z);
  rect("balconyBack","deepBrick",a,b,f,t,depth);
  s.quad(id+".balconyReturn","balconyReturn","russet",p(a,f),p(a,f,depth),p(a,t,depth),p(a,t),[u[0],0,u[1]]);
  s.quad(id+".balconyReturn","balconyReturn","russet",p(b,f,depth),p(b,f),p(b,t),p(b,t,depth),[-u[0],0,-u[1]]);
  s.quad(id+".balconySlab","balconySlab","seamConcrete",p(a,f,depth),p(b,f,depth),p(b,f),p(a,f),[0,1,0]);
  s.quad(id+".balconySoffit","balconySoffit","terra",p(a,t),p(b,t),p(b,t,depth),p(a,t,depth),[0,-1,0]);
  const q=(b-a)/2;
  for(const [j,l] of [a,a+q].entries()){
   const key=id+".railing",r=l+q;
   s.rod(key,"balconyRailing","black",p(l,f+.84,.027),p(r,f+.84,.027),.023,.023,6);
   s.rod(key,"balconyRailing","black",p(l+.03,f+.12,.028),p(r-.03,f+.12,.028),.016,.016,5);
   for(const v of (s.lod==="near"?[.06,.31,.56,.81,.94]:[.06,.52,.94])){
    const x=l+v*q;
    s.rod(key,"balconyBaluster","black",p(x,f+.07,.027),p(x,f+.85,.027),.013,.013,5);
   }
   if(j===0)s.rod(key,"balconyCenterPost","terra",p(r,f+.01,.015),p(r,t,.015),.045,.045,5);
  }
 }
 return {windowCount:0,schematicEntrances:official};
}
