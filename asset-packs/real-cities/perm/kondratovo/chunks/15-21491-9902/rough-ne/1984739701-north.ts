import type {FrontMass,FaceStrip} from "../../../rough-ne/shell";
/** Same rectangular two-storey archive footprint, now with the distinctive
 * northern outer face visible beyond the public street. Camera angles from
 * west, north-west and north agree on the top band and divided block rhythm.
 * No grounds, names, access geometry or interior added by this recipe. */
export const northBlockWitnesses=[
 "1408434570_648979465_23_1759222471","1408436944_648980431_23_1758789100",
 "1408439086_648978668_23_1758789095","1408441198_648976635_23_1758789091",
] as const;
const dryPiers=[
 [.013,.038],[.296,.320],[.656,.680],[.968,.989],
] as const;
const openingGroups=[
 [.066,.107,.166,.210,.257], [.355,.395,.429,.484,.527,.570,.615],
 [.718,.762,.802,.858,.906,.945],
] as const;
const windows:FaceStrip[]=[];
openingGroups.forEach((g,wing)=>g.forEach((u,bay)=>{
 windows.push(["northWing"+wing+"Glazing"+bay,"glass2",u-.012,u+.012,3.37,4.61,.062]);
 if((wing!==0||bay!==2)&&(wing!==1||bay!==2))windows.push(["northWing"+wing+"GroundGlazing"+bay,"smokeGlass",u-.011,u+.011,.85,2.15,.048]);
}));
const base:FaceStrip[]=[
 ["northPlinth","panelConcrete",.007,.992,0,.54,.055],
 ["northLowerOcherBand","mustardPanel",.018,.981,2.41,2.79,.070],
 ["northShadowParapet","baseGray",.009,.993,5.63,5.97,.122],
 ["northWestOrangeCourse","storeOrange",.038,.296,4.72,5.48,.077],
 ["northCentreOrangeCourse","storeOrange",.320,.656,4.66,5.44,.069],
 ["northEastOrangeCourse","storeOrange",.680,.968,4.68,5.50,.085],
 ...dryPiers.map(([a,b],i)=>["northSlateDivision"+i,i%2?"baseGray":"darkBlue",a,b,.19,5.96,.156]as const),
];
export const observedNorthBlockFront:FrontMass={
 part:"1984739701",edge:0,finish:"warmBrick",thinPanes:true,bands:[...base,...windows],
 farBands:[...base,
  ["northWestDistantGlazing","glass2",.064,.259,3.52,4.38,.059],
  ["northCentreDistantGlazing","glass2",.347,.619,3.52,4.38,.059],
  ["northEastDistantGlazing","glass2",.709,.950,3.52,4.38,.059],
 ],
};
