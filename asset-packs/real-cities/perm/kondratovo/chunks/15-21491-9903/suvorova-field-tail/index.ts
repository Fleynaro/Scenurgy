
import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {deciduousCrown,multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import geometry from "./surface.generated.json";

export const suvorovaFieldTailGeometry=geometry;
export const suvorovaFieldTailEvidence={
 date:"2025-09-15",tile:"15/21491/9903",road:"13565979",sidewalk:"18357094",
 stations:["1408466568_649052907_23_1759222342","1408467719_649055669_23_1759222340",
 "1408468924_649058554_23_1759222337","1408470177_649061529_23_1759222335",
 "1408471441_649064527_23_1759222332","1408472676_649067479_23_1759222330"],
} as const;
const layer={
 asphalt:[.025,"roadWingTarmac","archivedSuvorovaAsphalt"],
 walk:[.056,"pavement","actualEasternPublicSidewalk"],
 border:[.018,"roadsideTurf","photographedGreensBesideRaisedPavement"],
 shoulder:[.018,"vergeDirtTread","roughShoulderOutsideOriginalRoad"],
 paint:[.045,"roadPaintFadedWhite","photographedSolidRoadMarking"],
} as const satisfies Record<string,readonly [number,Ink,string]>;
type Piece=keyof typeof layer;
const packed=geometry.cells as Readonly<Record<string,Partial<Record<Piece,number[][][]>>>>;
const curbs=geometry.curbs as Readonly<Record<string,number[][][]>>;
const crowns=geometry.crowns as Readonly<Record<string,number[][]>>;
const up:XYZ=[0,1,0];
export const suvorovaFieldTailCells=Object.keys(packed);
export const suvorovaFieldTailBounds=Object.fromEntries(suvorovaFieldTailCells.map(id=>{
 const points=Object.values(packed[id]!).flat(2),growth=crowns[id]??[];
 const xs=points.map(p=>p[0]!),zs=points.map(p=>p[1]!);
 const margin=.14; // width beyond a packed ground cell is the concrete verge lip.
 return [id,[Math.min(...xs)-margin,Math.min(...zs)-margin,
   Math.max(Math.max(...xs)+margin,...growth.map(p=>p[0]!+2.9)),
   Math.max(Math.max(...zs)+margin,...growth.map(p=>p[1]!+2.9))].map((v,j)=>j<2?Math.min(v,...growth.map(p=>p[j]!-2.9)):v)];
})) as Readonly<Record<string,readonly number[]>>;

function kerb(s:Survey,id:string,a:XZ,b:XZ){
 const e=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(e,z),u:XZ=[e/l,z/l],n:XZ=[-u[1],u[0]];
 const at=(d:number,h:number,t:number):XYZ=>[a[0]+u[0]*d+n[0]*t,h,a[1]+u[1]*d+n[1]*t];
 const h=.126; // Join the released north curb height with no step at the tile clip.
 s.quad(id+".face","publicConcreteKerbFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,h,.057),at(0,h,.057),[n[0],0,n[1]]);
 s.quad(id+".crown","roughConcreteKerbCrown","sill",at(0,h,.057),at(l,h,.057),at(l,h+.013,-.064),at(0,h+.013,-.064),up);
 if(s.lod!=="far")s.quad(id+".back","publicConcreteKerbBack","seamConcrete",at(0,.014,-.064),at(l,.014,-.064),at(l,h+.013,-.064),at(0,h+.013,-.064),[-n[0],0,-n[1]]);
}

export function drawSuvorovaFieldTail(s:Survey,activeGameCell?:string,overview=false){
 const count={asphalt:0,walk:0,border:0,shoulder:0,paint:0,kerbs:0,shrubs:0};
 for(const id of activeGameCell?[activeGameCell]:suvorovaFieldTailCells){
  for(const [key,[y,ink,kind]] of Object.entries(layer) as [Piece,(typeof layer)[Piece]][]){
   if(overview&&key!=="asphalt")continue;
   const at=([x,z]:number[]):XYZ=>[x!,y,z!];
   for(const [a,b,c] of packed[id]?.[key]??[])if(a&&b&&c){
    const src=key==="walk"?"18357094":key==="asphalt"?"13565979":"observed";
    s.tri(`suvorova.fieldTail.${src}.${key}.${id}`,kind,ink,at(a),at(b),at(c),up);count[key]++;
   }
  }
  if(overview)continue;
  for(const [k,[a,b]] of (curbs[id]??[]).entries())if(a&&b){kerb(s,"suvorova.fieldTail.kerb."+id+"."+k,[a[0]!,a[1]!],[b[0]!,b[1]!]);count.kerbs++;}
  for(const [x,z,r,h,i] of crowns[id]??[]){
   if(x===undefined||z===undefined||r===undefined||h===undefined||i===undefined)continue;
   const tag="suvorova.fieldTail.brush."+id+"."+i;
   // These clusters represent the observed scrub belt, not a tree-by-tree survey.
   if(s.lod!=="far"){
    if(i%3===0)multiStemDeciduous(s,tag,{at:[x,z],spread:[r,r*1.14],height:h,crownBase:.39,phase:1.55*i,seed:729+i*23,stems:3+i%2,drift:[Math.cos(i)*.19,Math.sin(i)*.11]});
    else{
     // Coulisse plants alternate mature forks with denser plants growing
     // down to the verge. They are year-round masses, not uniform topiary.
     const turns=s.lod==="near"?7:5,span=h*(i%4===0?.81:.68),phase=i*2.39;
     deciduousCrown(s,tag+".body",[x,.43*span,z],[r*.89,span*.42,r*1.23],phase,"canopyOlive");
     for(let j=0;j<turns;j++){
      const a=phase+j*2.3999,xx=x+Math.sin(a)*r*(.39+.08*(j%3)),zz=z+Math.cos(a)*r*.69;
      const yy=span*(.42+.069*(j%5)),crownH=span*(.28+.026*(j%3));
      s.rod(tag+".stem."+j,"streetfrontShrubStem","bark",[x,.015,z],[xx,yy,zz],.027,.009,5);
      deciduousCrown(s,tag+".shoot."+j,[xx,yy,zz],[r*(.43+.03*j),crownH,r*.55],a,j%3===0?"canopyFadedOchre":"canopyOlive",true);
     }
    }
    for(const k of [-1,1]){
     const xx=x+.38*k,zz=z-.91*k,top=.75+(i%4)*.11;
     s.rod(tag+".outerStem."+k,"streetfrontShrubStem","bark",[xx,.018,zz],[xx+.19,top,zz+.20],.021,.009,5);
     deciduousCrown(s,tag+".understory."+k,[xx+.16,top*.82,zz+.17],[.57,.48,.74],i*.913+k,k===1?"canopyOlive":"canopyFadedOchre");
    }
   }else deciduousCrown(s,tag+".lowSilhouette",[x,h*.58,z],[r,.41*h,r*1.1],i*.913,"canopyOlive");
   count.shrubs++;
  }
 }
 return count;
}
