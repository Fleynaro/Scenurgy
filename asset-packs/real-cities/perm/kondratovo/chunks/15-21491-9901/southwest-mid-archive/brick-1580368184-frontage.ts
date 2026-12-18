import source from "./g1580368184.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import type {XYZ} from "../../../../../construction/observed-model";

/** Low brick building on Vodoprovodnaya. The public rail-side photo shows a
 * shallow roof, its older gray masonry above the warm brick, and one steel leaf.
 * The September 2025 excavation, equipment and plastic barriers are temporary. */
const r=source.parts[0]!.polys[0]!.rings[0]!,eave=2.66;
const p=(i:number,h=eave):XYZ=>[r[i]![0]!/100,h,r[i]![1]!/100];
const ridge=(i:number,j:number):XYZ=>[(p(i)[0]+p(j)[0])/2,3,(p(i)[2]+p(j)[2])/2];
const N=ridge(3,0),S=ridge(1,2);
const outward=(i:number,j:number):XYZ=>{const [a,,c]=p(i),[b,,d]=p(j),l=Math.hypot(b-a,d-c);return [(d-c)/l,0,-(b-a)/l];};
const pitched:NonNullable<VerifiedSource["pitched"]>={
 part:source.id,eaveM:eave,triangles:[[p(0),p(1),S],[p(0),S,N],[p(2),p(3),N],[p(2),N,S]],borders:[],
 risers:[{points:[p(1),p(2),S,S],outward:outward(1,2)},{points:[p(3),p(0),N,N],outward:outward(3,0)}],
};
export const vodoprovodnayaBrickFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — низкий кирпичный корпус на Водопроводной",category:"Дома",
 description:"Кирпич, серый верх простенка, низкая кровля и один видимый металлический вход.",
 witnesses:["1408485269_648915522_23_1758790372","1408484165_648916375_23_1758790518"],
 mainInk:"balconyBrick",base:"seamConcrete",roof:"weatheredAnthraciteRoof",gableInk:"panelConcrete",partNamespace:"archiveSouthwestBrick",
 draw(w){
  if(w.edge!==1&&w.edge!==2)return;
  const l=w.length;
  w.wall("upperGrayMasonry","weatheredMasonryBand","panelConcrete",.015,l-.015,2.15,eave,.015);
  w.wall("eaveEdge","roofFascia","black",.016,l-.016,eave-.075,eave+.025,.031);
  if(w.lod!=="far")w.wall("upperMortarBreak","constructionMortarLine","warmBand",.017,l-.017,2.13,2.17,.026);
  if(w.edge!==1)return;
  // The left leaf on the street-facing wall is distinct in station 1408485269.
  // Projection fixes its along-wall position; this is a visual panel, not a
  // survey-grade entry anchor or a door that changes the archive footprint.
  const u=l*.742;
  w.wall("steelLeafJamb","utilityLeafJamb","seamConcrete",u-.43,u+.43,.105,1.98,.034);
  w.wall("identifiedSteelLeaf","utilitySteelLeaf","baseGray",u-.367,u+.367,.125,1.91,.042);
  if(w.lod==="near")w.wall("leafLatch","utilityLeafLatch","zinc",u+.21,u+.28,1.04,1.09,.053);
 },
});
