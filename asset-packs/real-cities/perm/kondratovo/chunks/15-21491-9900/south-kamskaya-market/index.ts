import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Three public angles recognize the 3m box at the corner and the combined
 * waiting bay; the visible tall roof behind it is not part of this owner. */
export const southKamskayaMarketEvidence={id:"1580452434",tile:"15/21490/9901",row:1172,
 stations:[1759222537,1759222534,1759222541],frontWall:2,
 doorFraction:.381,bayStart:.72,bayEnd:.963,recessM:.84,title:"КОНДРАТОВО"} as const;
type Shape={readonly walls:readonly (readonly number[])[];readonly tops:readonly (readonly number[])[]};
const titleRuns:Readonly<Record<string,readonly string[]>>={
 К:["1001","1010","1100","1010","1001"],О:["0110","1001","1001","1001","0110"],
 Н:["1001","1001","1111","1001","1001"],Д:["0110","0100","0100","1111","1001"],
 Р:["1110","1001","1110","1000","1000"],А:["0110","1001","1111","1001","1001"],
 Т:["1111","0010","0010","0010","0010"],В:["1110","1001","1110","1001","1110"],
};
export function drawSouthKamskayaMarket(d:Survey,id:string,g:Shape,o:XZ):boolean{
 const p=southKamskayaMarketEvidence;
 if(id!==p.id||g.walls.length!==4||!g.tops.length||
    g.walls.some(([lo,hi])=>lo!==0||hi!==3)||g.tops.some(([y])=>y!==3))return false;
 const k="kondratovo.south-kamskaya.market.b"+id;
 const pt=(x:number,y:number,z:number):XYZ=>[x-o[0],y,z-o[1]];
 const faceInk:Ink="kamskayaGreenCladding";
 for(const [w,seg] of g.walls.entries()){
  const [,,a,z,b,Z]=seg as readonly [number,number,number,number,number,number];
  const len=Math.hypot(b-a,Z-z),u:XZ=[(b-a)/len,(Z-z)/len],n:XZ=[u[1],-u[0]],normal:XYZ=[n[0],0,n[1]];
  const v=(f:number,y:number,e=0):XYZ=>pt(a+(b-a)*f+n[0]*e,y,z+(Z-z)*f+n[1]*e);
  const panel=(name:string,kind:string,ink:Ink,l:number,r:number,L:number,H:number,off=0)=>
    d.quad(k+"."+name,kind,ink,v(l,L,off),v(r,L,off),v(r,H,off),v(l,H,off),normal);
  if(w!==p.frontWall){
   panel("return"+w,"observedCorrugatedShopWall",faceInk,0,1,0,2.38);
   panel("return-fascia"+w,"observedPaleShopFascia","chalk",0,1,2.38,3);
   continue;
  }
  const [l,r,back]=[p.bayStart,p.bayEnd,-p.recessM],door=p.doorFraction;
  const posts=(name:string,kind:string,ink:Ink,at:number,bottom:number,top:number,depth:number,thickness:number)=>
    d.box(k+"."+name,kind,ink,v(at,(bottom+top)/2,depth/2),u,n,thickness,top-bottom,Math.abs(depth));
  panel("fascia","observedPaleShopFascia","chalk",0,1,2.48,3);
  const fDoorL=door-.515/len,fDoorR=door+.515/len;
  panel("left","observedCorrugatedShopWall",faceInk,0,fDoorL,0,2.48);
  panel("right","observedCorrugatedShopWall",faceInk,fDoorR,l,0,2.48);
  panel("door-header","observedCorrugatedShopWall",faceInk,fDoorL,fDoorR,2.06,2.48);
  panel("door-recess","observedShopDoorShadow","shopCharcoal",fDoorL,fDoorR,0,2.06,-.12);
  panel("entry-door","observedWhiteShopDoor","chalk",fDoorL+.038/len,fDoorR-.038/len,.06,2.02,-.102);
  if(d.lod!=="far")panel("door-glass","observedShopDoorGlass","smokeGlass",door-.292/len,door+.292/len,.99,1.81,-.098);
  posts("entry-jamb-left","observedEntranceJamb","shopCharcoal",fDoorL,0,2.06,-.13,.065);
  posts("entry-jamb-right","observedEntranceJamb","shopCharcoal",fDoorR,0,2.06,-.13,.065);
  const V=(x:number,y:number,e:number):XYZ=>v(door+x/len,y,e);
  // Shallow formed canopy in the public view, below the signed 3m cap.
  for(const [i,s] of [-1,1].entries())
   d.quad(k+".door-canopy"+i,"observedEntranceCanopy",faceInk,V(0,2.49,.018),V(s*1.04,2.27,.018),V(s*1.04,2.22,.56),V(0,2.43,.56),[0,1,0]);
  panel("shelter-header","observedBusShelterFascia","chalk",l,r,2.08,2.48);
  panel("east-pier","observedShelterEndPanel",faceInk,r,1,0,2.48);
  panel("shelter-back","observedWaitingBayLining","panelConcrete",l,r,0,2.08,back);
  for(const [i,s] of [l,r].entries())
   d.quad(k+".shelter-return"+i,"observedWaitingBayReturn","panelConcrete",v(s,0),v(s,0,back),v(s,2.08,back),v(s,2.08),[u[0]*(i===0?1:-1),0,u[1]*(i===0?1:-1)]);
  d.quad(k+".shelter-soffit","observedWaitingBaySoffit","chalk",v(l,2.08),v(r,2.08),v(r,2.08,back),v(l,2.08,back),[0,-1,0]);
  d.quad(k+".shelter-floor","observedPublicBayThreshold","pavement",v(l,.022),v(r,.022),v(r,.022,back),v(l,.022,back),[0,1,0]);
  const mid=(l+r)/2,bw=(r-l)*len*.87;
  d.box(k+".bench-seat","observedShelterBench","shopCharcoal",v(mid,.46,back+.28),u,n,bw,.045,.30);
  d.box(k+".bench-back","observedShelterBench","shopCharcoal",v(mid,.73,back+.13),u,n,bw,.10,.045);
  for(const f of [.15,.52,.84])d.box(k+".bench-foot","observedShelterBenchSupport","shopCharcoal",v(l+(r-l)*f,.24,back+.29),u,n,.047,.43,.045);
  if(d.lod==="near"){
   const glyph=(r-l-.040)/(p.title.length*5);
   for(const [i,c] of [...p.title].entries())for(const [y,row] of titleRuns[c]!.entries()){
    for(let x=0;x<row.length;){
     if(row[x]!=="1"){x++;continue;}
     const a=x;while(row[x]==="1")x++;
     const f=l+.024+glyph*(5*i+a),g=l+.024+glyph*(5*i+x),h=2.40-.050*y;
     panel("transit-name","observedTransitName","shopCharcoal",f,g,h-.047,h,.005);
    }
   }
   for(const f of [door-.78/len,door+.90/len])d.box(k+".porch-light","observedEntryFixture","chalk",v(f,2.42,.10),u,n,.13,.084,.085);
  }
 }
 for(const cap of g.tops){
  const [h,a,z,b,Z,c,C]=cap as readonly [number,number,number,number,number,number,number];
  d.tri(k+".roof","archivedBuildingCap","agedBrownRibbedMetal",pt(a,h,z),pt(b,h,Z),pt(c,h,C),[0,1,0]);
 }
 return true;
}
