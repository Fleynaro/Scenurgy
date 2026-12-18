import source from "./g6457134482.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";
import type {XYZ} from "../../../../../construction/observed-model";

/** Keep the four archive footprint corners, break the 6 m shell into wooden
 * eaves and a gable. The foreground sheet shed is a different owner. */
const r=source.parts[0]!.polys[0]!.rings[0]!;
const eave=3.76,top=6;
const p=(i:number,h=eave):XYZ=>[r[i]![0]!/100,h,r[i]![1]!/100];
const ridge=(i:number,j:number):XYZ=>[(r[i]![0]!+r[j]![0]!)/200,top,(r[i]![1]!+r[j]![1]!)/200];
const E=ridge(1,2),W=ridge(0,3);
const normal=(i:number,j:number):XYZ=>{const [a,,c]=p(i),[b,,d]=p(j),l=Math.hypot(b-a,d-c);return [(d-c)/l,0,-(b-a)/l];};
const pitched:NonNullable<VerifiedSource["pitched"]>={
 part:source.id,eaveM:eave,
 triangles:[[p(0),p(1),E],[p(0),E,W],[p(3),W,E],[p(3),E,p(2)]],
 borders:[],
 risers:[
  {points:[p(1),p(2),E,E],outward:normal(1,2)},
  {points:[p(3),p(0),W,W],outward:normal(3,0)},
 ],
};
export const shosseynayaTimberFrontage=observedFrontage({...source,pitched,ownerTile:"15/21491/9901",refs:["15/21491/9901"],label:"6457134482"} as unknown as VerifiedSource,{
 heading:"Кондратово · деревянный дом на Шоссейной",category:"Дома",
 description:"Светлое горизонтальное дерево, двухскатная крыша и одно видимое верхнее окно. Нижний вход закрыт отдельной постройкой.",
 witnesses:["1408458950_648882536_23_1758789347","1408456504_648884467_23_1758789340","1408454190_648886309_23_1758789333"],
 mainInk:"creamSlat",base:"shutterBuff",roof:"weatheredAnthraciteRoof",gableInk:"creamSlat",partNamespace:"archiveSouthwestTimber",
 draw(w,mode){
  if(mode==="archive")return;
  const l=w.length;
  if(w.edge===1){
   // Weathered boards on the known street-facing plane. Gable rows shorten
   // along the genuine roof rakes and never float above the sloping roof.
   const step=w.lod==="near"?.172:w.lod==="mid"?.355:.68;
   for(let i=1;i*step+.10<top;i++){
    const y=i*step+.10,inset=y<eave?.022:Math.max(.022,l*.5*(y+.027-eave)/(top-eave));
    w.wall("streetBoardLap"+i,"boardCladdingSeam",i%5===0?"bark":"shutterJoint",inset,l-inset,y,y+.024,.017);
   }
   windows(w,"atticDoubleSash",l*.411,l*.589,4.14,5.08,2,"glass3","frame");
   w.wall("atticTransom","timberWindowHead","frame",l*.403,l*.597,5.074,5.14,.083);
   w.wall("atticSill","timberWindowSill","chalk",l*.397,l*.603,4.085,4.15,.085);
   w.strut("rakeTrimLeft","weatheredAnthraciteRoof",.04,eave+.025,l*.5,5.945,.039,.037);
   w.strut("rakeTrimRight","weatheredAnthraciteRoof",l*.5,5.945,l-.04,eave+.025,.039,.037);
  }
  if(w.edge===0||w.edge===2)w.wall("sideEaveOnly","timberEave","shopWalnut",.017,l-.016,eave-.15,eave,.031);
 },
});
