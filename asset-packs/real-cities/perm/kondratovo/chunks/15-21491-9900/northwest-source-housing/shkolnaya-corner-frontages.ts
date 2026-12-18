import {paintKrasavinskayaMarketSlab} from "../observed-krasavinskaya-market-slab";
import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";

/** Existing archive faces only. Reference names document the pano bearings,
 * rather than shipping a photograph, sign, text or estimated entrance anchor. */
const storeFront=["2025-09-15:1408502657_648875999_23_1758789880","2025-09-15:1408500241_648877785_23_1758789873"] as const;
const storeWest=["2026-09-15:1408503324_648880550_23_1788406889","2025-09-15:1408500241_648877785_23_1758789873"] as const;
const storeEast=["2025-09-15:1408505127_648874078_23_1758789890"] as const;
const slab=["2026-09-15:1408503324_648880550_23_1788406889","2025-09-15:1408500241_648877785_23_1758789873"] as const;
type Style="retail"|"west"|"east"|"apartments";
type Profile={style:Style;refs:readonly string[]};
export const shkolnayaCornerEvidence:Readonly<Record<string,Profile>>={
 "1985612221.0":{style:"retail",refs:storeFront},
 "1985612221.1":{style:"west",refs:storeWest},
 "1985612221.5":{style:"east",refs:storeEast},
 "1580105934.16":{style:"apartments",refs:slab},
 "1580105934.25":{style:"apartments",refs:slab},
};
type Wall=readonly [number,number,number,number,number,number];
type Span=readonly [number,number,Ink,string];

/** Split a wall into a disjoint surface partition. Materials and windows
 * change; the original footprint, absolute floor levels, normal and roof
 * triangles stay untouched through all LODs. */
export function paintShkolnayaCorner(s:Survey,id:string,index:number,w:Wall,origin:XZ=[0,0]){
 if(paintKrasavinskayaMarketSlab(s,id,index,w,origin))return true;
 const profile=shkolnayaCornerEvidence[id+"."+index];if(!profile||s.lod==="far")return false;
 const [lo,hi,x,z,X,Z]=w,[ox,oz]=origin,dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),h=hi-lo;
 if(l<3||h<5)return false;
 const n:XYZ=[dz/l,0,-dx/l],pt=(u:number,y:number):XYZ=>[x-ox+u*dx/l,lo+y,z-oz+u*dz/l];
 const k="kondratovo.shkolnaya.corner."+id+".w"+index;let pieces=0;
 function quad(a:number,b:number,y0:number,y1:number,ink:Ink,kind:string){
  if(b-a<1e-5||y1-y0<1e-5)return;
  s.quad(k+"."+kind+"."+pieces++,kind,ink,pt(a,y0),pt(b,y0),pt(b,y1),pt(a,y1),n);
 }
 /** A row is fully tiled: foreground features never sit over ground material. */
 function row(y0:number,y1:number,base:Ink,kind:string,spec:readonly Span[]=[]){
  let x=0;
  for(const [a,b,ink,label] of [...spec].sort((a,b)=>a[0]-b[0])){
   const begin=Math.max(x,a),end=Math.min(l,b);if(end-begin<1e-5)continue;
   quad(x,begin,y0,y1,base,kind);quad(begin,end,y0,y1,ink,label);x=end;
  }
  quad(x,l,y0,y1,base,kind);
 }
 function glass(a:number,b:number,n:number,ink:Ink,tag:string):Span[]{
  const divisions=s.lod==="near"?n:Math.min(2,n),step=(b-a)/divisions,panels:Span[]=[];
  for(let i=0;i<divisions;i++){
   const x=a+i*step,X=x+step,edge=s.lod==="near"?.073:.11;
   if(step<=edge*2)continue;
   panels.push([x,x+edge,"shopCharcoal","cornerWindowFrame"],[x+edge,X-edge,ink,tag],[X-edge,X,"shopCharcoal","cornerWindowFrame"]);
  }
  return panels;
 }
 if(profile.style==="retail"){
  const portal=14.0,opening=1.38;
  const left=portal-opening,right=portal+opening;
  // Portal placement is a visual approximation only. It adds no position
  // metadata, collision shape, hardware or navigable opening.
  const red:Span=[left,right,"marketWarmFascia","retailWarmPortal"];
  const end:Span[]=[[16.43,18.42,"weatheredTealRoof","streetTailPaint"],[18.42,l,"salmonPanel","streetTailPaint"]];
  const tall=glass(.38,3.55,3,"glass3","retailEndGlazing");
  row(0,.27,"seamConcrete","retailPlinth",[red]);
  row(.27,1.05,"honey","retailLowerPanel",[
   ...tall,[4.10,10.94,"shopCharcoal","retailDisplayStall"],red,...end,
  ]);
  row(1.05,2.77,"baseGray","retailPanel",[
   ...tall,...glass(4.10,11.38,7,"glass2","retailDisplayStall"),red,...end,
  ]);
  row(2.77,3.93,"baseGray","retailPanel",[...tall,[left-.16,right+.16,"shopCharcoal","retailPortalHeader"],...end]);
  row(3.93,4.65,"shopCharcoal","retailDarkGlazingBand",[...tall,...glass(4.10,17.92,12,"glass3","retailHighRibbon")]);
  row(4.65,5.83,"honey","retailOchreFascia");
  row(5.83,h,"roof","retailCoping");
  return true;
 }
 if(profile.style==="west"||profile.style==="east"){
  const west=profile.style==="west";
  const bands:Span[]=west?[[.23,l*.32,"weatheredTealRoof","cornerWingColor"],[l*.32,l*.81,"salmonPanel","cornerWingColor"]]:
                         [[l*.77,l*.96,"salmonPanel","cornerWingColor"]];
  row(0,.25,"seamConcrete","retailSidePlinth");
  row(.25,1.57,"honey","retailSidePanel",bands);
  row(1.57,3.10,west?"baseGray":"honey","retailSidePanel",bands);
  row(3.10,4.15,"baseGray","retailSideGlazeBand");
  row(4.15,h-.17,"honey","retailOchreFascia");
  row(h-.17,h,"roof","retailCoping");
  return true;
 }
 const floors=Math.round(h/3),module=l/5;
 for(let j=0;j<floors;j++){
  const y=h*j/floors,step=h/floors,panels:Span[]=[],windows:Span[]=[];
  for(let i=0;i<5;i++){
   const c=(i+.5)*module,w=module*(i%2===0?.735:.47),a=c-w/2,b=c+w/2;
   if(i%2===0)panels.push([a-.09,b+.09,"baseGray","cornerSilverLoggia"]);
   windows.push(...glass(a,b,i%2===0?4:2,(i+j)%7===0?"glass3":"glass","cornerApartmentGlass"));
  }
  row(y,y+step*.29,lo===0&&j===0?"seamConcrete":"chalk","cornerConcreteWall",panels);
  row(y+step*.29,y+step*.81,"chalk","cornerConcreteWall",windows);
  row(y+step*.81,y+step,"chalk","cornerConcreteWall",panels);
 }
 return true;
}
