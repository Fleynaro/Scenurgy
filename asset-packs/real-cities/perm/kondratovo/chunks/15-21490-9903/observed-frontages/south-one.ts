import raw from "./south-one.source.json";
import {observedFrontage,windows,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";
import {northEave,northGableCentres,photographedSouthOneRoof} from "./south-one-roof";

const main="1580487604";
const verified:VerifiedSource={
 ...raw,
 parts:raw.parts.map(part=>({
  ...part,
  polys:part.polys.map(shape=>({
   ...shape,
   rings:shape.rings.map(ring=>ring.map(point=>{
    // JSON inference cannot state that each registered integer pair is a
    // centimetre ENU tuple; narrow the imported archive rather than cast it.
    const [x,z]=point;
    if(point.length!==2||x===undefined||z===undefined||!Number.isInteger(x)||!Number.isInteger(z))
     throw Error("Invalid archived South One point");
    return [x,z] as const;
   })),
  })),
 })),
};
const mainPart=verified.parts.find(p=>p.id===main);
if(!mainPart)throw Error("Missing the archived South One main volume");
const roof=photographedSouthOneRoof(mainPart);

/** Keep the original coarse archive windows for an unambiguous archive
 * comparison; this is not used as evidence in the photographed mode.
 * @param w One straight wall in the archived facade frame. */
function archiveFace(w:FrontWall){
 const l=w.length;
 if(w.outward[1]>.66)for(const [i,t] of [.27,.75].entries()){
  const x=l*t;
  windows(w,"gableLight"+i,x-.55,x+.55,3.90,4.76,2,"glass2","frame");
  if(w.lod==="near")for(let j=0;j<4;j++)
   w.wall("woodHorizontal"+i+"."+j,"timberGableCourse","balconyBrick",x-.62,x+.62,3.60+j*.28,3.66+j*.28,.030);
 }
 if(w.lod!=="far")for(const [i,t] of [.24,.53,.80].entries()){
  const x=l*t;windows(w,"lowerAprx"+i,x-.4,x+.4,1.38,2.54,2,"glass2","frame");
  w.wall("stoneLintel"+i,"lintel","sill",x-.49,x+.49,2.55,2.63,.034);
 }
}

/** Draw only spans proven to sit below the roof-wall intersection.
 * @param w Edge in its original direction, not reordered by image axis.
 * @param tag Semantic name scoped to the wall edge.
 * @param lower Bottom height in metres; the entire upper course must fit.
 * @param upper Upper height in metres.
 * @param surface Local material of the observed facade field.
 * @param setback Positive thin offset along the outward surface normal. */
function course(w:FrontWall,tag:string,lower:number,upper:number,surface:"bark"|"creamSlat"|"pale"|"shopWalnut",setback=.023){
 const profile=roof.borders[w.edge],origin=profile?.[0];
 if(!profile||!origin)return;
 const u=(p:typeof origin)=>Math.hypot(p[0]-origin[0],p[2]-origin[2]);
 let first:number|undefined,last=0;
 function flush(){
  if(first!==undefined)w.wall(tag,"streetFacadeCourse",surface,first,last,lower,upper,setback);
  first=undefined;
 }
 for(let i=1;i<profile.length;i++){
  const a=profile[i-1]!,b=profile[i]!,x=a[1]-upper-.033,y=b[1]-upper-.033;
  if(x<=0&&y<=0){flush();continue;}
  const t=x*y<0?x/(x-y):0,ca=u(a),cb=u(b);
  first??=x<0?ca+(cb-ca)*t:ca;
  last=y<0?ca+(cb-ca)*t:cb;
  if(y<=0)flush();
 }
 flush();
}

/** The two exposed facets only: wet-dark red timber, zinc, pale masonry
 * and isolated window sets. Vegetation hides the north floor and the other
 * elevations, which are kept neutral rather than filled with copy windows. */
function streetFace(w:FrontWall){
 const l=w.length;
 if(w.lod!=="far"&&(w.edge===2||w.edge===7)){
  const profile=roof.borders[w.edge],origin=profile?.[0];
  if(profile&&origin){
   const along=(x:number,z:number)=>Math.min(l-.01,Math.max(.01,Math.hypot(x-origin[0],z-origin[2])));
   for(let i=1;i<profile.length;i++){
    const [x,y,z]=profile[i-1]!,[a,b,c]=profile[i]!;
    // This thin dark zinc trim is backed by the actual wall/roof edge.
    // Its upper face stays below the roof plane, not a floating outline.
    w.strut("visibleZincFold"+i,"shopCharcoal",along(x,z),y-.049,along(a,c),b-.049,.039,.037);
   }
  }
 }
 if(w.edge===2){
  for(const [i,c] of northGableCentres.entries())
   windows(w,"northTimberAttic"+i,c-.43,c+.43,5.62,6.43,i===0?2:3,"glass2","bark");
  if(w.lod!=="far")for(let i=0;i<7;i++){
   const h=northEave+.25+i*.365;
   course(w,"timberCladdingNorthLight"+i,h,h+.04,i%3===0?"creamSlat":"shopWalnut");
  }
  if(w.lod==="near")course(w,"timberEdgeNorth",northEave+.071,northEave+.156,"shopWalnut",.032);
 }else if(w.edge===7){
  // The clapboard gable begins above a wide strip of lime masonry, not
  // at the low zinc eave in the neighboring front-gable part.
  course(w,"limeMasonryWestReturn",northEave,6.82,"pale",.014);
  course(w,"timberBoundaryWest",6.83,6.965,"bark");
  if(w.lod!=="far")for(let i=0;i<9;i++){
   const h=7.06+i*.36;
   course(w,"timberCladdingWestLight"+i,h,h+.043,i%3===0?"creamSlat":"shopWalnut");
  }
  windows(w,"westLoftLight",l*.507-.47,l*.507+.47,8.88,9.43,2,"smokeGlass","bark");
  for(const [i,t] of [.19,.51,.84].entries()){
   const c=l*t,j=i===1?.59:.51;
   windows(w,"westUpperMasonry"+i,c-j,c+j,3.70,4.93,2,"glass3","frame");
   windows(w,"westLowerMasonry"+i,c-.44,c+.44,1.47,2.61,i===1?2:1,"glass2","frame");
   if(w.lod!=="far")w.wall("westernSill"+i,"windowSill","sill",c-.65,c+.65,3.66,3.72,.083);
  }
  for(const [i,t] of [.326,.699,.947].entries()){
   const p=l*t,d=i===2?.205:.27;
   w.wall("brickPierWest"+i,"warmBrickPier","balconyBrick",p-d,p+d,.51,5.29,.020);
   if(w.lod!=="far")w.wall("brickPierWestHeader"+i,"warmBrickPier","balconyBrick",p-d,p+d,5.34,6.72,.026);
  }
 }
}

/** Registered street view of a single residence; retain original polygon,
 * adjoining parts, street placement and absence of mapped entry anchors. */
export const southOne=observedFrontage({...verified,pitched:roof},{
 heading:"Кондратово · дом 1, южная улица",category:"Дома",
 description:"Два северных деревянных щипца и высокий западный щипец за светлой цинковой кровлей. Видимая двухэтажная кладка и боковые оконные ряды восстановлены по уличным панорамам; скрытый низ северной стороны оставлен без новых проёмов.",
 witnesses:["1408415636_649032395_23_1759225496","1408418649_649032709_23_1759225491","1408412517_649032114_23_1759225500"],
 mainInk:"pale",base:"panelConcrete",roof:"zinc",gableInk:"bark",
 draw(w,mode){
  if(w.part!==main||w.length<3.5)return;
  if(mode==="archive")archiveFace(w);else streetFace(w);
 },
});
