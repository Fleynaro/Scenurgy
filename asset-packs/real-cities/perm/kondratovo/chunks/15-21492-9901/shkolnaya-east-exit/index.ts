import {observedCard,Survey,type Ink,type XYZ} from "../../../../../construction/observed-model";
import layout from "./east-exit.generated.json";
import source from "./east-exit.source.json";

export const shkolnayaEastExitBounds=layout.bounds;
export const shkolnayaEastExitEvidence=source;
type Patch={kind:string;tris:number[][][]};
const cells:Readonly<Record<string,Readonly<Record<string,Patch>>>>=layout.cells;
const tag="kondratovo.shkolnaya.eastExit.";
const service=layout.service;
const ink:Readonly<Record<string,[Ink,string,number]>>={
 walk:["footwayLinkPaving","signedEastExitFootway",.12],
 apron:["pavement","observedServiceApron",.035],
};

/** A 3m utility exterior photographed from the south approach. The archive
 * owns the exact corner positions, roof and one game cell. Only the two
 * positively identified faces carry additional blue and slate panels. */
function utility(s:Survey,local=false){
 const ring=service.ring as [number,number][],top=service.top;
 const x0=local?(ring[0]![0]+ring[2]![0])/2:0,z0=local?(ring[0]![1]+ring[2]![1])/2:0;
 const p=([x,z]:readonly number[],y:number):XYZ=>[x!-x0,y,z!-z0];
 const id=tag+"utility"+source.structure.id,shapes=source.structure.visibleFaces;
 const winding=ring.reduce((A,[x,y],i)=>{const [z,w]=ring[(i+1)%ring.length]!;return A+x*w-z*y;},0)>0?1:-1;
 let paintedFaces=0;
 s.quad(id+".roof","archiveUtilityRoof","weatheredAnthraciteRoof",p(ring[0]!,top),p(ring[1]!,top),p(ring[2]!,top),p(ring[3]!,top),[0,1,0]);
 for(const [i,[x,z]] of ring.entries()){
  const [X,Z]=ring[(i+1)%ring.length]!,dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),n:XYZ=[winding*dz/l,0,-winding*dx/l];
  const w=(u:number,y:number):XYZ=>p([x+u*dx/l,z+u*dz/l],y);
  const a=id+".wall."+i;
  const panel=(l:number,r:number,y0:number,y1:number,m:Ink,k:string)=>{
   if(r-l>1e-4&&y1-y0>1e-4)s.quad(a+"."+k,k,m,w(l,y0),w(r,y0),w(r,y1),w(l,y1),n);
  };
  if(!shapes.includes(i)||s.lod==="far"){
   panel(0,l,0,top,"baseGray","archiveUtilitySide");continue;
  }
  paintedFaces++;
  panel(0,l,0,.24,"shopCharcoal","utilityGroundSkirt");
  // Use disjoint in-plane fill; no face sits behind blue metal or dark grilles.
  const [L,R]=i===1?[l*.59,l*.85]:[l*.19,l*.78];
  panel(0,L,.24,2.77,"baseGray","utilityPanel");
  panel(R,l,.24,2.77,"baseGray","utilityPanel");
  if(i===1){
   panel(L,R,.24,2.42,"darkBlue","utilityBluePanel");
   panel(L,R,2.42,2.77,"baseGray","utilityPanel");
  }else{
   const width=R-L,base=.43,low=.80,high=2.24,top=2.51;
   panel(L,R,.24,base,"baseGray","utilityPanel");
   panel(L,R,base,low,"darkBlue","utilityPanelBase");
   if(s.lod==="near"){
    const panels=7,step=(high-low)/panels;
    for(let i=0;i<panels;i++){
     panel(L+width*.08,R-width*.08,low+i*step,low+i*step+.045,"zinc","utilityLouvre");
     panel(L+width*.08,R-width*.08,low+i*step+.045,low+(i+1)*step,"darkBlue","utilityOpaqueVent");
    }
   }else panel(L+width*.08,R-width*.08,low,high,"darkBlue","utilityOpaqueVent");
   panel(L,L+width*.08,low,high,"darkBlue","utilityPanelTrim");
   panel(R-width*.08,R,low,high,"darkBlue","utilityPanelTrim");
   panel(L,R,high,top,"darkBlue","utilityPanelBase");
   panel(L,R,top,2.77,"baseGray","utilityPanel");
  }
  panel(0,l,2.77,top,"darkBlue","utilityRoofLip");
 }
 return {sourceGroup:source.structure.id,originalHeightM:top,paintedFaces,owner:service.cell};
}

const card=observedCard("perm-kondratovo-shkolnaya-utility-4186446663","Кондратово, техническая постройка у Школьной","Пермь / Кондратово / Школьная",
 "Оболочка из MapToGame. Серо-синие видимые стороны восстановлены по двум панорамам, без подписей и интерьера.",lod=>{
  const s=new Survey(lod);return s.model(utility(s,true));
 });
export const shkolnayaSideServiceCard=card;

export function drawShkolnayaEastExit(s:Survey,cell?:string){
 let triangles=0,paintedFaces=0,serviceOwners=0;
 const at=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];
 for(const [k,plans] of Object.entries(cells)){
  if(cell!==undefined&&cell!==k)continue;
  for(const [id,q] of Object.entries(plans)){
   const [material,name,y]=ink[q.kind]!;
   for(const [a,b,c] of q.tris){
    s.tri(tag+id+"."+k,name,material,at(a!,y),at(b!,y),at(c!,y),[0,1,0]);triangles++;
   }
  }
 }
 if(cell===undefined||cell===service.cell){
  paintedFaces=utility(s).paintedFaces;
  serviceOwners++;
 }
 return {triangles,paintedFaces,serviceOwners};
}
