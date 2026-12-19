import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryStock } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";

/** Authored in real local metres. +Y is up. +X east, +Z north in the assembled street. */
export type XYZ = readonly [number, number, number];
export type XZ = readonly [number, number];
export type LOD = "near" | "mid" | "far";
type Finish = readonly [rgb:number, stock:GalleryStock, roughness:number, metallic:number, material:string];
/** Physical pigment only, no lighting/photo in textures. The runtime samples the metre-space
 * stock procedurally at the selected material-quality tier independently of geometrical LOD. */
export const swatches = {
  // Painted exterior panels from public panoramas; no photographic texture or baked light.
  civicCream:[0xccbea5,"plaster",.91,0,"concrete"], civicGreen:[0x609575,"plaster",.88,0,"concrete"],
  civicBlue:[0x5c82a7,"plaster",.88,0,"concrete"], civicYellow:[0xb9ae54,"plaster",.88,0,"concrete"],
  civicLime:[0x9cab50,"plaster",.89,0,"concrete"], civicApricot:[0xb67a4d,"plaster",.89,0,"concrete"],
  civicFoundation:[0x5b6570,"concrete",.92,0,"concrete"],
  observedLarch:[0x945d3d,"timber",.82,0,"wood"], observedLarchPale:[0xa26743,"timber",.85,0,"wood"],
  // Warm metal and oxidized copper for photographed roof finials; no baked shine.
  // Neutral thin sheet glass, chosen only by the two-date open transit shelter.
  transitClearGlazing:[0xbdcbc9,"glass",.25,.04,"glass"],
  gildedCopper:[0xc69b4c,"metal",.31,.84,"metal"], patinatedCopperRoof:[0x53756b,"metal",.70,.47,"metal"],
  courtyardPaver:[0xaa9f8a,"paving",.89,0,"concrete"], blankDrum:[0xdedede,"enamel",.77,.05,"metal"],
  shutterBuff:[0xb5ac91,"enamel",.74,.12,"metal"], shutterJoint:[0xa49e8b,"enamel",.75,.18,"metal"],
  russet:[0x925c4e,"brick",.85,0,"masonry"],
  agedBrownRibbedMetal:[0x5d433f,"metal",.74,.16,"metal"],
  balconyBrick:[0x956854,"brick",.86,0,"masonry"], pavement:[0x807d72,"asphalt",.91,0,"concrete"],
  smokeGlass:[0x65706e,"glass",.32,.19,"glass"], skyGlass:[0x8d9996,"glass",.29,.19,"glass"],
  curtain:[0xaab0a6,"glass",.35,.16,"glass"],
  warmBrick:[0xc3a574,"brick",.83,0,"masonry"], goldBrick:[0xd0ae70,"brick",.81,0,"masonry"],
  storefrontGreen:[0x538546,"enamel",.63,.19,"metal"], storeOrange:[0xcc772c,"enamel",.65,.19,"metal"],
  mustardPanel:[0xcaa251,"plaster",.87,0,"concrete"], salmonPanel:[0x9f6e5f,"plaster",.88,0,"concrete"],
  // Paint derived from the two public 2026 Yablokova facade views, not foliage or baked lighting.
  yablokovaMuralOlive:[0x777951,"plaster",.87,0,"concrete"],yablokovaMuralOutline:[0xb6b593,"plaster",.81,0,"paint"],
  yablokovaMuralGold:[0xcaa740,"plaster",.83,0,"paint"],
  // Opaque pigments of the 21 m Yablokova gable, without photographed shadows.
  yablokovaGableOlive:[0x777a46,"plaster",.91,0,"paint"],yablokovaGableOxide:[0xa35b36,"plaster",.91,0,"paint"],
  yablokovaGableOrange:[0xb66b42,"plaster",.91,0,"paint"],yablokovaGableDeepOlive:[0x3f4b32,"plaster",.91,0,"paint"],
  shkolnayaWarmGable:[0x806145,"plaster",.90,0,"paint"],
  warmBand:[0xab865e,"brick",.83,0,"masonry"], deepBrick:[0x715249,"brick",.84,0,"masonry"],
  darkBrick:[0x664a43,"brick",.84,0,"masonry"], terra:[0x9b491f,"metal",.72,.38,"metal"],
  bloom:[0xc2c9b6,"plaster",.91,0,"foliage"], soil:[0x62574b,"stone",.97,0,"soil"],
  mint: [0x73c2b9,"plaster",.81,0,"masonry"], chalk:[0xcecdc3,"plaster",.83,0,"masonry"], violet:[0x514164,"enamel",.58,.12,"metal"],
  faceGreen:[0x80a540,"enamel",.61,.12,"metal"], darkBlue:[0x3c617f,"enamel",.54,.18,"metal"],
  pale: [0xbdb9ad, "brick", .82, 0,"masonry"], honey:[0xd2ad73,"brick",.81,0,"masonry"],
  rust:[0xaa5841,"brick",.83,0,"masonry"], umber:[0x735b52,"brick",.82,0,"masonry"],
  baseGray:[0x9a9fa6,"plaster",.88,0,"masonry"], weatheredGreenRoof:[0x486863,"metal",.61,.30,"metal"],
  kondratovoThreeWeatheredGreen:[0x657554,"plaster",.88,0,"concrete"],
  kondratovoThreeCourtTerracotta:[0xa6523a,"plaster",.90,0,"concrete"], kondratovoThreeCourtDarkPlinth:[0x693e31,"plaster",.94,0,"concrete"],
  kondratovoFourSand:[0xb4a07e,"concrete",.91,0,"concrete"],
  kondratovoFivePeach:[0xdfb297,"plaster",.88,0,"concrete"],
  // Photo-matched zinc-gray north gable of Sadovoe No. 7; separate from its existing roof stock.
  sevenNorthGableSheet:[0x84959e,"metal",.79,.22,"metal"],
  weatheredTealRoof:[0x387c79,"metal",.66,.35,"metal"],
  weatheredAnthraciteRoof:[0x656467,"metal",.76,.26,"metal"],
  marketWarmFascia:[0xa73d35,"enamel",.68,.09,"metal"],marketRoseFascia:[0x9e3952,"enamel",.71,.07,"metal"],
  panelConcrete:[0x9c9986,"concrete",.91,0,"concrete"], fadedZincRoof:[0x777d7d,"metal",.63,.39,"metal"],
  seamConcrete:[0x7b786e,"concrete",.96,0,"concrete"],
  stone:[0x92908a,"concrete",.88,0,"concrete"], roof:[0x66696b,"asphalt",.91,0,"roofing"],
  sill:[0xc3bdb0,"concrete",.77,0,"concrete"], frame:[0xe6e1d4,"polymer",.48,0,"pvc"],
  glass:[0x637a84,"glass",.25,.25,"glass"], glass2:[0x465964,"glass",.29,.21,"glass"],
  glass3:[0x829298,"glass",.24,.19,"glass"], door:[0x514f50,"enamel",.58,.33,"metal"],
  zinc:[0x9ca5a5,"metal",.46,.65,"metal"], black:[0x383c3a,"enamel",.6,.30,"metal"],
  white:[0xf2eee3,"enamel",.52,.04,"metal"], blue:[0x245d99,"enamel",.46,.08,"metal"],
  yellow:[0xe2eb45,"enamel",.51,.04,"metal"], red:[0xd65344,"enamel",.56,.04,"metal"],
  // Dedicated optical glass for the observed static traffic phase. No photograph, baked bloom, or live signal controller.
  signalLampGreen:[0x38d2a1,"glass",.23,.04,"glass"],signalLampRed:[0xe93e40,"glass",.26,.04,"glass"],
  footwayLinkPaving:[0x79786f,"paving",.94,0,"concrete"],
  roadWearDark:[0x575854,"asphalt",.96,0,"asphalt"],
  roadWearDry:[0x646059,"asphalt",.95,0,"asphalt"],
  vergeAutumnLeaf:[0x877749,"plaster",.96,0,"foliage"],
  // Neutral cartographic water, not an asserted water level or dynamic optical simulation.
  stillWaterLayout:[0x58777d,"glass",.32,0,"water"],
  eastCourtRubber:[0x793f38,"asphalt",.97,0,"rubber"],
  roadsideTurf:[0x5d6c3d,"turf",.94,0,"soil"], vergeDirtTread:[0x796d56,"stone",.979,0,"soil"],
  raduzhnayaMouthGravel:[0x898273,"stone",.97,0,"soil"], raduzhnayaLocalGravel:[0x817766,"stone",.98,0,"soil"],
  roadWingTarmac:[0x6c6a65,"asphalt",.94,0,"asphalt"],
  roadPaintBrightYellow:[0xd7ae5b,"marking",.85,0,"paint"],
  roadPaintErodedYellow:[0xa89a78,"marking",.92,0,"paint"],
  roadPaintHistoricWhite:[0xd5d0bc,"marking",.84,0,"paint"],
  roadPaintFadedWhite:[0xc3ba9e,"marking",.87,0,"paint"],
  roadPaintFadedYellow:[0xc4a05b,"marking",.88,0,"paint"],
  // Muted red-violet sheet steel seen on the real attic roof, without baking sky or lighting into the texture.
  wineSheetRoof:[0x885d66,"metal",.72,.26,"metal"],
  brownSlateRoof:[0x534540,"asphalt",.88,0,"roofing"],
  tanShingle:[0x8f7e68,"asphalt",.90,0,"roofing"],
  roofCyan:[0x438f9b,"metal",.62,.37,"metal"], shopCharcoal:[0x354246,"metal",.77,.13,"metal"],
  kamskayaWeatheredFenceZinc:[0x777975,"metal",.87,.24,"metal"],
  kamskayaSilverTimber:[0x716955,"timber",.91,0,"wood"],
  kamskayaFenceShade:[0x53433e,"metal",.77,.16,"metal"],
  weatheredGaragePaving:[0x8b8172,"concrete",.95,0,"concrete"],
  garageRollSteel:[0x474440,"metal",.72,.29,"metal"],
  kamskayaOxideDoor:[0x884a37,"enamel",.79,.15,"metal"],
  kamskayaGreenSheet:[0x468766,"metal",.66,.25,"metal"],
  kamskayaBlueTimber:[0x375469,"timber",.84,0,"wood"],
  kamskayaGreenCladding:[0x254640,"metal",.80,.14,"metal"],
  shopWalnut:[0x563b34,"timber",.85,0,"wood"], creamSlat:[0xcbb89b,"timber",.82,0,"wood"],
  canopyCool:[0x4e5946,"broadleaf",.97,0,"foliage"], canopyOlive:[0x5c6245,"broadleaf",.97,0,"foliage"],
  canopyLeafTip:[0x70754e,"broadleaf",.95,0,"foliage"], canopyFadedOchre:[0x777151,"broadleaf",.97,0,"foliage"], canopyOchreLight:[0x8a805d,"broadleaf",.96,0,"foliage"],
  bark:[0x71624f,"timber",.92,0,"wood"], leaf:[0x526c3c,"plaster",.95,0,"foliage"],
  leaf2:[0x677c44,"plaster",.95,0,"foliage"], leaf3:[0x768547,"plaster",.93,0,"foliage"],
} as const satisfies Record<string,Finish>;
export type Ink=keyof typeof swatches;
type Range = NonNullable<GalleryMesh["surfaces"]>[number];
type Bucket={positions:number[];normals:number[];indices:number[];surfaces:Range[]};
const sym=(s:string)=>parseSymbol("real-cities:"+s,"/real-cities");
const sub=(a:XYZ,b:XYZ):XYZ=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:XYZ,b:XYZ):XYZ=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:XYZ,b:XYZ)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(v:XYZ):XYZ=>{const n=Math.hypot(...v)||1;return [v[0]/n,v[1]/n,v[2]/n]};
/** A drawing batches by actual material, not by window. Each uninterrupted range
 * carries a stable component ID and substance independently from its colour. */
export class Survey {
  private buckets=new Map<Ink,Bucket>();
  constructor(readonly lod:LOD, readonly baseFacadeLod:LOD=lod, readonly wholeDistrictPreview=false){}
  /** Draw an outward-facing triangle; explicitly orient it if input survey ring winding varies. */
  tri(id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cornerNormals?:readonly [XYZ,XYZ,XYZ]) {
    let n=cross(sub(b,a),sub(c,a)); if(Math.hypot(...n)<1e-10)return;
    if(away && dot(n,away)<0){[b,c]=[c,b];if(cornerNormals)cornerNormals=[cornerNormals[0],cornerNormals[2],cornerNormals[1]];n=[-n[0],-n[1],-n[2]];}
    n=unit(n);let q=this.buckets.get(ink);
    if(!q){q={positions:[],normals:[],indices:[],surfaces:[]};this.buckets.set(ink,q);}
    const first=q.indices.length,ix=q.positions.length/3, prev=q.surfaces.at(-1);
    q.positions.push(...a,...b,...c);
    // Optional curved exterior field; ordinary masonry and hard-surface callers retain the identical flat normal buffers.
    if(cornerNormals){for(const raw of cornerNormals)q.normals.push(...unit(raw));}else q.normals.push(...n,...n,...n);
    q.indices.push(ix,ix+1,ix+2);
    if(prev?.part===id){q.surfaces[q.surfaces.length-1]={...prev,indexCount:prev.indexCount+3};}else{
      q.surfaces.push({firstIndex:first,indexCount:3,part:id,slot:parseLocalId(id,"/real-cities/owner"),partType:sym(kind),substance:sym(swatches[ink][4])});
    }
  }
  quad(id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,d:XYZ,normal:XYZ) {
    this.tri(id,kind,ink,a,b,c,normal);this.tri(id,kind,ink,a,c,d,normal);
  }
  /** Rectangular hardware in its facade frame. A unit tangent follows the wall;
   * outward normal can point either way, so orientation is not inferred from array ordering. */
  box(id:string,kind:string,ink:Ink,center:XYZ,du:XZ,dn:XZ,w:number,h:number,depth:number) {
    if(Math.min(w,h,depth)<=0)return;
    const v=(u:number,y:number,n:number):XYZ=>[center[0]+du[0]*u*w/2+dn[0]*n*depth/2,center[1]+y*h/2,center[2]+du[1]*u*w/2+dn[1]*n*depth/2];
    for(const k of [-1,1]){
      this.quad(id,kind,ink,v(-1,-1,k),v(1,-1,k),v(1,1,k),v(-1,1,k),[k*dn[0],0,k*dn[1]]);
      this.quad(id,kind,ink,v(k,-1,-1),v(k,-1,1),v(k,1,1),v(k,1,-1),[k*du[0],0,k*du[1]]);
      this.quad(id,kind,ink,v(-1,k,-1),v(1,k,-1),v(1,k,1),v(-1,k,1),[0,k,0]);
    }
  }
  /** Capped round section about any two points in 3D; helper axis is chosen perpendicular
   * to the main axis even for vertical posts. Circumferential allocations happen only for requested LOD. */
  rod(id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,r:number,tip=r,sides=this.lod==="near"?10:this.lod==="mid"?7:5) {
    if(r<=0||Math.hypot(...sub(b,a))<1e-5)return;
    const t=unit(sub(b,a)),u=unit(cross(t,Math.abs(t[1])>.85?[1,0,0]:[0,1,0])),v=cross(t,u);
    const rv=(i:number):XYZ=>{const angle=2*Math.PI*i/sides;return u.map((x,k)=>x*Math.cos(angle)+v[k]!*Math.sin(angle)) as unknown as XYZ;};
    const p=(pt:XYZ,e:XYZ,n:number):XYZ=>[pt[0]+n*e[0],pt[1]+n*e[1],pt[2]+n*e[2]];
    for(let i=0;i<sides;i++){const e=rv(i),f=rv(i+1),pa=p(a,e,r),qa=p(a,f,r),pb=p(b,e,tip),qb=p(b,f,tip);
      this.quad(id,kind,ink,pa,qa,qb,pb,e);this.tri(id,kind,ink,a,pa,qa,[-t[0],-t[1],-t[2]]);this.tri(id,kind,ink,b,pb,qb,t);}
  }
  model(facts:Record<string,string|number>={}):GalleryModel{
    return {meshes:[...this.buckets].map(([ink,q]):GalleryMesh=>{const [rgb,stock,roughness,metallic]=swatches[ink];
      return {part:"realcity."+ink,material:"real-cities:"+ink,stock,stockStrength:ink==="roadsideTurf"?.77:stock==="broadleaf"?.91:ink==="roadWingTarmac"||ink==="footwayLinkPaving"?.37:stock==="brick"?.6:.32,roughness,metallic,
        ...(ink==="transitClearGlazing"?{opacity:.24}:{}),
        color:[((rgb>>16)&255)/255,((rgb>>8)&255)/255,(rgb&255)/255],positions:new Float32Array(q.positions),
        normals:new Float32Array(q.normals),indices:q.positions.length/3>65535?new Uint32Array(q.indices):new Uint16Array(q.indices),surfaces:q.surfaces};
    }),facts};
  }
}
/** A house has no controls which can alter its position, scale or address. */
export function observedCard(id:string,name:string,category:string,description:string,build:(lod:LOD)=>GalleryModel):GalleryBuilder{
 return {id,name,category,description,tags:["Пермь","Кондратово","реальный город"],fields:[
 {key:"lod",label:"Детализация",group:"Показ",kind:"select",options:["near","mid","far"].map(value=>({value,label:value}))}],
 presets:[{name:"Уличный обзор",description,values:{lod:"near"}}],build:v=>build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near")};
}
