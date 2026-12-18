import type {FaceStrip,FrontMass} from "../../../rough-ne/shell";
import type {Ink} from "../../../../../construction/observed-model";

/** Four public headings agree on the south/east turn. The blue storefront
 * names, access points and advertising are intentionally not built. */
export const towerReturnWitnesses=[
 "1408434570_648979465_23_1759222471","1408436944_648980431_23_1758789100",
 "1408439086_648978668_23_1758789095","1408441198_648976635_23_1758789091",
] as const;
const t="4499840500", plinth="6982851160";
const tag=(k:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,d?:number):FaceStrip=>
 d===undefined?[k,ink,u0,u1,y0,y1]:[k,ink,u0,u1,y0,y1,d];
type ReturnBand=readonly [number,number];

/** Each sampled bay is constrained to its own observed outer source wall.
 * This sequence represents the visible vertical arrangement, not a counted
 * room plan. Far keeps the main dark channel and its stone/white returns. */
function brickReturn(edge:number,skin:"russet"|"warmBand",bays:readonly ReturnBand[]):FrontMass{
 const mass=[
  tag("sunwardMasonryBase","seamConcrete",.005,.995,0,3.48,.066),
  tag("sunwardFacadeBelt","shopCharcoal",.003,.997,3.38,3.68,.083),
 ];
 const close=[...mass],far=[...mass];
 for(const [k,[a,b]] of bays.entries()){
  const well=tag("sunwardDarkVerticalReturn"+k,"shopCharcoal",a-.025,b+.025,3.68,47.76,.04);
  close.push(well);far.push(well);
  for(let f=0;f<14;f++){
   const h=4.21+f*3.06;
   close.push(tag("sunwardBrickBayGlazing"+k+"r"+f,"smokeGlass",a,b,h,h+1.62,.054));
  }
  far.push(tag("sunwardSimplifiedGlazing"+k,"glass2",a+.02,b-.02,4.48,46.84,.054));
 }
 return {part:t,edge,finish:skin,bands:close,farBands:far,thinPanes:true};
}
function loggiaReturn(edge:number,sides:[number,number],accent:"chalk"|"pale"):FrontMass{
 const [a,b]=sides;
 const size=[
  tag("sunwardMasonryBase","seamConcrete",.006,.994,0,3.48,.058),
  tag("sunwardFacadeBelt","shopCharcoal",.003,.997,3.34,3.64,.080),
  tag("sunwardLoggiaBacking","shopCharcoal",a,b,3.66,47.86,.044),
  tag("sunwardLightJamb",accent,a-.038,a+.064,3.67,47.84,.104),
  tag("sunwardLightJamb",accent,b-.068,b+.034,3.67,47.84,.104),
 ];
 const near:FaceStrip[]=[...size],far:FaceStrip[]=[...size];
 for(let j=0;j<14;j++){
  const y=3.82+j*3.065;
  near.push(tag("sunwardLoggiaGlazing"+j,j%5===3?"skyGlass":"glass2",a+.08,b-.08,y,y+2.72,.059));
  if(j%3===0)near.push(tag("sunwardStoneSill","sill",a-.022,b+.019,y+2.74,y+2.87,.092));
 }
 far.push(tag("sunwardSimplifiedGlazing","glass2",a+.082,b-.083,3.88,47.23,.060));
 return {part:t,edge,finish:accent,bands:near,farBands:far,thinPanes:true};
}
/** The panel group over the low podium is visible above it from both
 * public directions. This is the long recessed wall (11), not the low
 * building in front of it. Curtain-wall columns sit on that same facade. */
function glazedPodiumLink(edge:number,feet:readonly number[]):FrontMass{
 const back=[
  tag("sunwardLinkStoneBase","seamConcrete",.013,.986,0,3.47,.038),
  tag("sunwardLinkDarkHead","shopCharcoal",.017,.983,3.42,3.76,.062),
  tag("sunwardLinkGlazedField","shopCharcoal",.036,.964,3.76,47.73,.038),
  ...feet.map(u=>tag("sunwardLinkLightMullion","chalk",u-.020,u+.020,3.76,47.76,.097)),
 ];
 const near:FaceStrip[]=[...back],far:FaceStrip[]=[...back];
 for(let k=1;k<feet.length;k++){
  const a=feet[k-1]!+.027,b=feet[k]!-.027;
  if(b-a<.08)continue;
  for(let f=0;f<14;f++){
   const h=3.96+f*3.07;
   near.push(tag("sunwardLinkGlazing"+k+"r"+f,f%5===3?"skyGlass":"glass2",a,b,h,h+2.55,.059));
   if(f%2===0)near.push(tag("sunwardLinkHorizontalReveal","baseGray",a,b,h+2.58,h+2.71,.072));
  }
  far.push(tag("sunwardSimplifiedGlazing"+k,"glass2",a,b,4.05,47.23,.060));
 }
 return {part:t,edge,finish:"pale",bands:near,farBands:far,thinPanes:true};
}
const shortRebate=(edge:number,finish:Ink):FrontMass=>({part:t,edge,finish,bands:[
 tag("sunwardGroundStone","seamConcrete",.005,.995,0,3.47,.044),
 tag("sunwardVerticalRecess","shopCharcoal",.225,.801,3.75,47.76,.036),
]});
export const towerStreetReturnFaces:readonly FrontMass[]=[
 // From the two street directions these sit on alternating planes, not
 // one rectangular facade; the source footprint owns each angle.
 brickReturn(14,"russet",[[.20,.41],[.57,.79]]),
 brickReturn(15,"russet",[[.24,.50]]),
 shortRebate(16,"russet"),
 brickReturn(17,"russet",[[.345,.641]]),
 loggiaReturn(19,[.140,.852],"chalk"),
 shortRebate(20,"pale"),
 brickReturn(21,"russet",[[.12,.323],[.576,.801]]),
 brickReturn(23,"russet",[[.286,.610]]),
 loggiaReturn(8,[.158,.851],"chalk"),
 loggiaReturn(6,[.147,.841],"pale"),
 glazedPodiumLink(11,[.068,.309,.553,.755,.934]),
 glazedPodiumLink(13,[.075,.421,.737,.920]),
 shortRebate(10,"warmBand"),
 // The actual low podium stays independently supported at three metres.
 // Public camera silhouettes establish a fascia, not a doorway count.
 {part:plinth,edge:1,finish:"seamConcrete",bands:[
  tag("sunwardPodiumFascia","shopCharcoal",.012,.988,2.18,2.91,.083),
  tag("sunwardPodiumOpaqueInfill","smokeGlass",.152,.411,.61,2.12),
  tag("sunwardPodiumOpaqueInfill","smokeGlass",.553,.823,.63,2.16),
 ]},
 {part:plinth,edge:5,finish:"seamConcrete",bands:[
  tag("sunwardPodiumFascia","shopCharcoal",.012,.988,2.19,2.93,.080),
  tag("sunwardPodiumOpaqueInfill","smokeGlass",.224,.760,.72,2.10),
 ]},
];
