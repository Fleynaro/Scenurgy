import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
type Wall=readonly [number,number,number,number,number,number];
type Style="longPanel"|"returnPanel"|"grayBalconies"|"brownSheet"|"creamAndBrown"|"redCabin";
type Span=readonly [number,number,Ink,string];
const a=["2025-09-15:1408505503_648839864_23_1758788406","2025-09-15:1408507674_648837808_23_1758788397","2025-09-15:1408504226_648841100_23_1758788415"] as const;
const b=["2025-09-15:1408504226_648841100_23_1758788415","2025-09-15:1408505610_648843649_23_1758788806"] as const;
const c=["2025-09-15:1408509660_648835461_23_1758788388","2025-09-15:1408511969_648833540_23_1758788379"] as const;
const d=["2025-09-15:1408506636_648853557_23_1758789780","2025-09-15:1408508980_648851411_23_1758789774","2026-09-15:1408509514_648853187_23_1788410992"] as const;
const e=["2025-09-15:1408507704_648846132_23_1758788814","2025-09-15:1408509613_648848378_23_1758788820"] as const;

/** Facade evidence is a dated observation, not a claim about today's building
 * or access. Each index is from the unchanged, signed archive shell. */
export const krasavinskayaConstructionFacadeEvidence:Readonly<Record<string,{style:Style;refs:readonly string[]}>>={
 "6181375029.30":{style:"longPanel",refs:a},"6181375029.60":{style:"longPanel",refs:a},
 "6181375029.31":{style:"returnPanel",refs:b},"6181375029.61":{style:"returnPanel",refs:b},
 "6181375029.26":{style:"grayBalconies",refs:c},"6181375029.56":{style:"grayBalconies",refs:c},
 "6181375029.28":{style:"grayBalconies",refs:c},"6181375029.58":{style:"grayBalconies",refs:c},
 "6065137229.0":{style:"brownSheet",refs:[b[0]]},"6065137229.2":{style:"creamAndBrown",refs:[b[1],e[0]]},
 "5742912957.0":{style:"redCabin",refs:e},"5742912957.3":{style:"redCabin",refs:d},
};

/** Existing source footprints and caps are never re-extruded; only these
 * signed exterior wall planes receive observed material and facade relief. */
export function paintKrasavinskayaConstructionFront(s:Survey,id:string,index:number,w:Wall,origin:XZ):boolean{
 const p=krasavinskayaConstructionFacadeEvidence[id+"."+index];if(!p)return false;
 const [lo,hi,x,z,X,Z]=w,[ox,oz]=origin,dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),h=hi-lo;
 if(l<1||h<2.8)return false;
 const tx=dx/l,tz=dz/l,n:XYZ=[tz,0,-tx],k="kondratovo.krasavinskaya.construction.b"+id+".w"+index;
 const lod=s.wholeDistrictPreview?"far":s.baseFacadeLod;
 const pt=(u:number,y:number,nm=0):XYZ=>[x-ox+tx*u+tz*nm,lo+y,z-oz+tz*u-tx*nm];
 const quad=(u:number,v:number,y:number,Y:number,ink:Ink,tag:string,da=0,db=da)=>{
  if(v-u<1e-5||Y-y<1e-5)return;
  s.quad(k+"."+tag,tag,ink,pt(u,y,da),pt(v,y,db),pt(v,Y,db),pt(u,Y,da),n);
 };
 function row(y:number,Y:number,ink:Ink,tag:string,spans:readonly Span[]=[]){
  const cuts=[0,l,...spans.flatMap(([a,b])=>[a,b])].sort((a,b)=>a-b);
  for(let i=1;i<cuts.length;i++){
   const a=cuts[i-1]!,b=cuts[i]!,u=(a+b)*.5,t=spans.find(([lo,hi])=>lo<u&&hi>u);
   quad(a,b,y,Y,t?.[2]??ink,t?.[3]??tag);
  }
 }
 if(p.style==="brownSheet"||p.style==="creamAndBrown"||p.style==="redCabin"){
  const red=p.style==="redCabin",brown=red?"marketWarmFascia":"agedBrownRibbedMetal";
  const metal:Span[]=p.style==="creamAndBrown"?[[l*.09,l*.40,"blankDrum","constructionCreamSheet"],[l*.53,l*.88,"sill","constructionCreamSheet"]]:[];
  const redPanel:Span[]=red?[[l*.24,l*.71,"blankDrum","constructionPaleInset"]]:[];
  row(0,.14,"civicFoundation","constructionCabinBase");
  row(.14,h*.36,brown,"constructionCabinSheet",metal);
  row(h*.36,h*.77,brown,"constructionCabinSheet",[...redPanel,...metal]);
  row(h*.77,h-.15,brown,"constructionCabinSheet",metal);
  row(h-.15,h,"shopCharcoal","constructionCabinCoping");
  return true;
 }

 const levels=lo===0?(lod==="far"?3:7):1,dy=h/levels;
 const subtype=p.style;
 const balconies=(subtype==="longPanel"?[[.088,.236],[.698,.842]]:subtype==="returnPanel"?[[.09,.29],[.69,.89]]:[[.18,.40],[.71,.89]]) as readonly (readonly [number,number])[];
 const windowPlaces=subtype==="longPanel"?[.316,.448,.613,.937]:subtype==="returnPanel"?[.407,.586]:[.06,.53,.648];
 const lift=lod==="near"?.36:lod==="mid"?.18:0;
 for(let j=0;j<levels;j++){
  const y=j*dy,Y=y+dy,plinth=j===0&&lo===0?.34:y,high=Y-(lod==="near"?.026:0);
  if(plinth>y)row(y,plinth,"civicFoundation","constructionPanelPlinth");
  const strip:Span[]=subtype==="longPanel"?[[.038*l,.275*l,"civicBlue","constructionPaleBlueBay"]]:[];
  const slots:Span[]=windowPlaces.flatMap((m,i)=>{
   const u=m*l,a=u-Math.min(.59,l*.064),b=u+Math.min(.59,l*.064);
   const empty=j<2&&(i+j)%3===1;
   if(empty||lod==="far")return [[a,b,empty?"shopCharcoal":"glass3",empty?"constructionShadowOpening":"constructionWindow"] as Span];
   return [[a,a+.05,"frame","constructionPVCFrame"],[a+.05,u-.017,"glass3","constructionWindow"],
    [u-.017,u+.017,"frame","constructionPVCFrame"],[u+.017,b-.05,"glass3","constructionWindow"],[b-.05,b,"frame","constructionPVCFrame"]] as Span[];
  });
  // Each facade receives the original archive plane, with exterior balconies
  // attached along their back edge. Openings are shaded panels, not playable interiors.
  row(plinth,y+dy*.40,"baseGray","constructionWallPanel",strip);
  row(y+dy*.40,y+dy*.79,"baseGray","constructionWallPanel",[...slots,...strip]);
  row(y+dy*.79,high,"baseGray","constructionWallPanel",strip);
  if(high<Y)row(high,Y,"sill","constructionHorizontalJoint");
  for(const [b,[a,A]] of balconies.entries()){
   const u=a*l,U=A*l,low=y+dy*.13,top=y+dy*.24;
   if(lift===0){quad(u,U,top,top+.11,"sill","constructionSlabFascia",.009);continue;}
   const depth=b===0?lift:lift*.84;
   // Supporting cap, front edge and both returns form a solid cantilever;
   // back edge sits on the signed exterior panel at normal offset zero.
   s.quad(k+".slab","constructionSlabTop","panelConcrete",pt(u,top),pt(U,top),pt(U,top,depth),pt(u,top,depth),up);
   s.quad(k+".slab","constructionSlabBottom","civicFoundation",pt(u,low),pt(U,low),pt(U,low,depth),pt(u,low,depth),[0,-1,0]);
   s.quad(k+".slab","constructionSlabReturn","baseGray",pt(u,low),pt(u,low,depth),pt(u,top,depth),pt(u,top),[-tx,0,-tz]);
   s.quad(k+".slab","constructionSlabReturn","baseGray",pt(U,low),pt(U,low,depth),pt(U,top,depth),pt(U,top),[tx,0,tz]);
   quad(u,U,low,top,"sill","constructionSlabFascia",depth);
   if(subtype==="longPanel"&&b===0)quad(u,U,top,top+.48,"civicBlue","constructionPalePanelBalustrade",depth-.027);
   if(lod==="near"&&j>0&&b===1)quad(u+.03,U-.03,top,top+.23,"baseGray","constructionBareBalconyLip",depth-.019);
  }
 }
 return true;
}
const up:XYZ=[0,1,0];
