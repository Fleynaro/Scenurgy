import source from "./g6457134602.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
import type {XYZ} from "../../../../../construction/observed-model";

const ring=source.parts[0]!.polys[0]!.rings[0]!,eave=2.44;
const P=(i:number,h=eave):XYZ=>[ring[i]![0]!/100,h,ring[i]![1]!/100];
const from=P(0),to=P(1),high1=P(2,3),high0=P(3,3);
const dir=(i:number,j:number):XYZ=>{const [a,,c]=P(i),[b,,d]=P(j),l=Math.hypot(b-a,d-c);return [(d-c)/l,0,-(b-a)/l]};
const pitched:NonNullable<VerifiedSource["pitched"]>={
 part:source.id,eaveM:eave,triangles:[[from,to,high1],[from,high1,high0]],borders:[],
 risers:[{points:[to,P(2),high1,to],outward:dir(1,2)},{points:[P(2),P(3),high0,high1],outward:dir(2,3)},{points:[P(3),from,from,high0],outward:dir(3,0)}],
};
export const shosseynayaLeanFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:source.id} as unknown as VerifiedSource,{
 heading:"Кондратово — низкий корпус со светлым профлистом",category:"Дома",
 description:"Светлая фальцевая кровля, тёмный деревянный карниз. Вход скрыт, не добавлен.",
 witnesses:["1408454190_648886309_23_1758789333","1408451798_648888106_23_1758789328"],
 mainInk:"shopWalnut",base:"bark",roof:"zinc",gableInk:"bark",partNamespace:"archiveSouthwestOnePitch",
 draw(w){
  if(w.edge!==2&&w.edge!==1)return;
  const l=w.length;
  w.wall("lowVerticalFlashing","lightSheetFascia","fadedZincRoof",.013,l-.014,eave-.15,eave,.051);
  if(w.edge===2){
   for(const [i,t] of [.43,.52,.62,.72,.81].entries()){
    const x=t*l;
    windows(w,"littleUnderEaveOpening"+i,x-.205,x+.205,1.66,2.13,1,"smokeGlass","bark");
   }
   for(let i=1,n=w.lod==="near"?8:w.lod==="mid"?4:1;i<n;i++){
    const u=i*l/n;
    w.wall("boardLap"+i,"visibleBoardJoint","black",u-.009,u+.009,.51,1.52,.025);
   }
  }else if(w.lod!=="far")w.wall("woodReturn","agedBoardReturn","bark",.021,l-.022,1.29,1.336,.020);
 },
});
