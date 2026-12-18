import source from "./g1594676506.source.json";
import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";

const ref={...source,ownerTile:source.sourceTile,refs:[source.sourceTile],label:source.id} as unknown as VerifiedSource;
const survey=observedFrontage(ref,{
 heading:"Подлесная: светлая бетонная стенка сервисного двора",category:"Дома",
 description:"Окрашенный бетон видимого торца с выветрившимися горизонтальными швами. Оба исходных объёма сохранены; без инженерных элементов, проходов и деталей доступа.",
 witnesses:["1408623054_648821633_23_1692013901","1408622976_648821093_23_1692013903","1408623077_648822127_23_1692013900"],
 mainInk:"shutterBuff",base:"seamConcrete",roof:"fadedZincRoof",partNamespace:"archivePodlesnayaPaintedService",
 draw(w,mode){
  if(mode==="archive"||w.part!=="1594676506-1"||w.edge!==0)return;
  const L=w.length;
  w.wall("washedConcrete","surveyedPaintedConcrete","civicCream",.02,L-.02,.46,w.top-.02,.014);
  for(const [i,y] of [1.50,3.98,6.51].entries()){
   w.wall("joint"+i,"surveyedConcreteJoint","seamConcrete",.045,L-.06,y,y+.036,.018);
   if(w.lod!=="far")w.wall("jointFading"+i,"surveyedJointRepair","pale",.05+L*.08,L*(i%2?.77:.95),y+.06,y+.15,.018);
  }
 },
});

// These are street structures, not residential assets.
export const owner={...survey,card:{...survey.card,category:"Пермь / Кондратово / Строения"}};
