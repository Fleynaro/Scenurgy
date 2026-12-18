import {crown} from "../../../../construction/street-plants";
import type {Survey,XZ,XYZ} from "../../../../construction/observed-model";
import type {AreaTile,CM} from "../../area/types";

/** Four archived public viewpoints of the ordinary frontage by number 8.
 * Roots and maximum crown sizes are deliberately approximate; photos do
 * not establish a species, individual foliage age, or parking capacity. */
export const eightLanePlantEvidence={
 tile:"15/21490/9903",road:"10644964",northernWalk:"14225698",
 stations:["1408431116_649028140_23_1691909203","1408431325_649026512_23_1691909207","1408431462_649025411_23_1691909209","1408431564_649024513_23_1691909212"],
 fork:{cell:"x2-z-4",root:[210.74,-296.41] as XZ,maxCrownM:9.4},shrub:{cell:"x2-z-3",root:[213.38,-272.65] as XZ,maxCrownM:3.1},
} as const;
export const eightLanePlantCells=[eightLanePlantEvidence.fork.cell,eightLanePlantEvidence.shrub.cell] as const;
const ev=eightLanePlantEvidence;

type Lobe=readonly [centre:XYZ,radii:XYZ,branch:XYZ];
type Stem=readonly [a:XYZ,b:XYZ,base:number,tip:number];
const fork:readonly Stem[]=[
 [[0,.01,0],[-.12,1.66,0],.245,.205],
 [[-.12,1.66,0],[-.47,3.68,-.92],.151,.095],
 [[-.12,1.66,0],[.57,3.58,.85],.13,.086],
 [[-.47,3.68,-.92],[-.22,5.75,-1.61],.095,.055],
 [[.57,3.58,.85],[.82,5.54,.53],.083,.042],
 [[.82,5.54,.53],[.44,7.58,.11],.042,.022],
];
/** Two pronounced fork axes, bent away from the adjacent shell. The seven
 * uneven lobes give one architectural silhouette rather than a replacement
 * tree for each lobe; branch positions outside the verified lower fork are representative. */
const forkLobes:readonly Lobe[]=[
 [[.38,7.57,-.04],[1.84,1.79,1.65],[.82,5.54,.53]],
 [[1.14,6.18,-1.32],[1.71,1.66,1.43],[.57,3.58,.85]],
 [[-.90,5.94,-1.40],[1.92,1.66,1.72],[-.47,3.68,-.92]],
 [[.92,5.37,1.53],[1.88,1.59,1.51],[.57,3.58,.85]],
 [[-.99,4.55,1.70],[1.40,1.56,1.31],[-.12,1.66,0]],
 [[-.39,3.98,-2.05],[1.54,1.71,1.35],[-.47,3.68,-.92]],
 [[.24,2.73,-.59],[.94,1.27,1.10],[-.12,1.66,0]],
 [[-.62,1.89,-1.47],[1.10,1.02,1.28],[-.12,1.66,0]],
];
const shrubStems:readonly Stem[]=[
 [[0,.012,0],[.17,1.27,-.17],.064,.041],
 [[.08,.015,.04],[.56,1.62,.49],.041,.023],
 [[.17,1.27,-.17],[.31,2.36,-.10],.038,.017],
];
const shrubLobes:readonly Lobe[]=[
 [[.50,2.14,-.38],[.94,.97,.98],[.17,1.27,-.17]],
 [[.68,1.95,.49],[.89,.84,.83],[.56,1.62,.49]],
 [[.94,1.46,-.20],[.59,.66,1.14],[.17,1.27,-.17]],
 [[.38,.72,.26],[.54,.51,.89],[.17,1.27,-.17]],
 [[.69,.42,-.49],[.44,.36,.78],[.08,.24,.04]],
];

function distance([x,n]:XZ,lines:readonly (readonly CM[])[]){
 let d=Infinity;
 for(const line of lines)for(let i=1;i<line.length;i++){
  const [a,b]=[line[i-1]!,line[i]!],e=a[0]/100,z=a[1]/100,ux=b[0]/100-e,uz=b[1]/100-z,w=ux*ux+uz*uz;
  if(w<=1e-8)continue;
  const t=Math.max(0,Math.min(1,((x-e)*ux+(n-z)*uz)/w));
  d=Math.min(d,Math.hypot(x-e-t*ux,n-z-t*uz));
 }
 return d;
}
function fixedPlant(s:Survey,id:string,root:XZ,stems:readonly Stem[],lobes:readonly Lobe[],small:boolean){
 const P=([e,y,n]:XYZ):XYZ=>[root[0]+e,y,root[1]+n];
 for(const [a,b,r,t] of stems)s.rod(id+".trunk","observedDeciduousFork","bark",P(a),P(b),r,t);
 for(const [j,[center,radii,branch]] of lobes.entries()){
  const [rx,ry,rz]=radii, key=id+".crown."+j, near=s.lod==="near",far=s.lod==="far";
  const tint=j%3===0?"canopyFadedOchre":"canopyOlive";
  // Only the far LOD uses a closed whole-crown proxy. A shaded opaque core
  // near the road reads like separate mossy balls from its matching camera.
  if(far)crown(s,key+".inner",tint,P(center),.94*rx,.94*ry,.94*rz,j+13);
  s.rod(id+".mainBranches","structuralBranch","bark",P(branch),P(center),small?.016:.040,small?.006:.014,near?5:3);
  if(far)continue;
  const fan=(k:number)=>{const a=Math.sin(k*57.13+13.172*(j+1)+.09*root[1])*41534.872;return a-Math.floor(a);};
  const count=small?(near?162:91):(near?284:159);
  for(let i=0;i<count;i++){
   const ny=2*(i+.48)/count-1,r=Math.sqrt(1-ny*ny),phi=i*2.39996323+fan(j+2)*6.28,spread=.45+.48*fan(i+.51);
   const v:XYZ=[Math.cos(phi)*r,ny,Math.sin(phi)*r];
   const offset:XYZ=[rx*spread*v[0],ry*spread*v[1],rz*spread*v[2]];
   const origin:XYZ=[center[0]+offset[0],center[1]+offset[1],center[2]+offset[2]];
   const twig:XYZ=[center[0]+offset[0]*.63,center[1]+offset[1]*.63,center[2]+offset[2]*.63];
   if(near&&i%6===0)s.rod(key+".sprigs","leafBearingTwig","bark",P(twig),P(origin),.0032,.0014,3);
   for(const direction of [-1,0,1]){
    const a=phi+direction*.96+fan(i+direction*.19),u=Math.cos(a),w=Math.sin(a),l=(small?.129:.183)+.139*fan(i+.22*direction),
     h=.036+.037*fan(i+.14),yaw=(fan(i+2)-.45)*l*1.41,tilt=h*(fan(i+direction*.31)-.38)*1.79;
    const pt=(o:number,k:number,z:number):XYZ=>P([origin[0]+u*o-w*k,origin[1]+z,origin[2]+w*o+u*k]);
    const stem=pt(0,0,0),tip=pt(l,0,yaw),left=pt(l*.47,h,yaw*.49+tilt+.016),right=pt(l*.39,-h,yaw*.52-tilt-.014);
    const color=fan(i+direction*2.2)<.33?"canopyLeafTip":tint;
    s.tri(key+".leaves","broadDeciduousLeaf",color,stem,left,tip,[0,1,0]);
    s.tri(key+".leaves","broadDeciduousLeaf",color,stem,tip,right,[0,1,0]);
   }
  }
 }
}
/** Full mode draws both; two adjacent 96 m cells draw one each. Roots are
 * tied to the ordinary road context and do not touch the paved centreline. */
export function drawEightLanePlants(s:Survey,tiles:readonly AreaTile[],cell?:string){
 const t=tiles.find(a=>a.key===ev.tile&&a.available);
 const road=t?.streets.find(a=>a.id===ev.road&&a.kind==="road"&&a.cls==="8")?.lines;
 let verifiedForkedStreetTrees=0,verifiedRoundedGardenShrubs=0;
 if(!t||!road?.length)return {verifiedForkedStreetTrees,verifiedRoundedGardenShrubs};
 if((cell===undefined||cell===ev.fork.cell)&&distance(ev.fork.root,road)>4.4){
  fixedPlant(s,"kondratovo.numberEight.streetBifurcatedTree",ev.fork.root,fork,forkLobes,false);verifiedForkedStreetTrees=1;
 }
 const foot=t.streets.find(a=>a.id===ev.northernWalk&&a.kind==="walk")?.lines;
 if((cell===undefined||cell===ev.shrub.cell)&&foot?.length&&distance(ev.shrub.root,road)>4.4&&distance(ev.shrub.root,foot)>3.6){
  fixedPlant(s,"kondratovo.numberEight.gardenDome",ev.shrub.root,shrubStems,shrubLobes,true);verifiedRoundedGardenShrubs=1;
 }
 return {verifiedForkedStreetTrees,verifiedRoundedGardenShrubs};
}
