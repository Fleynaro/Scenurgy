import source from "./kama-two-one.source.json";
import {observedFrontage,sign,windows,type VerifiedSource} from "../../../construction/observed-frontage";
const shop="1580394334",buildingSite="7091594116";
/** One archive address has two different dated conditions in the street images:
 * a hipped shop and an unfinished adjacent volume. Do not show a finished fictional building. */
export const kamaTwoOne=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово • Камская 2/1",category:"Магазины",
 description:"Действующий «Вкусный Домик» под зелёной вальмовой крышей; соседняя часть на съёмке 2025 показана как незавершённый каркас, а не достроенный корпус. Архивный вид оставляет оба базовых объёма.",
 witnesses:["1408441365_649006492_23_1759222401","1408443434_649008985_23_1759222397","1408439664_649004112_23_1759222404","1408444037_649010927_23_1759224098"],
 mainInk:"shutterBuff",base:"stone",roof:"weatheredGreenRoof",gableInk:"shutterBuff",
 openSide:(id)=>id===buildingSite,
 noRoof:(id)=>id===buildingSite,
 draw(w,mode){
  const l=w.length;
  if(w.part===shop){
   if(w.edge===2||w.edge===3){
    for(const [j,t] of [.18,.37,.60,.82].entries()){
     const u=l*t,door=j===2;
     windows(w,"shopLeaf"+j,u-.64,u+.64,door?.16:.55,2.27,door?1:2,"smokeGlass","shopWalnut");
    }
    w.solid("fascia","woodenFrieze","weatheredGreenRoof",l*.49,2.86,l-.11,.19,.19);
    if(w.edge===2)sign(w,"shopWords","ВКУСНЫЙ ДОМИК",l*.50,2.70,l*.73,.28,"yellow");
   }
   return;
  }
  if(mode==="archive")return;
  // The site is intentionally open between visible thin rails; the current archive does not justify another enclosed volume.
  for(const [j,t] of [.075,.30,.50,.72,.925].entries()){
   const x=l*t;w.strut("post"+j,"deepBrick",x,.019,x,3.11,.066,-.045);
  }
  for(const [i,y] of [2.31,3.02].entries())w.strut("crossbar"+i,"deepBrick",.12,y,l-.12,y,.048,-.045);
  if(w.edge===0||w.edge===2){
   const segments=Math.max(1,Math.floor(l/5.4));
   for(let i=0;i<segments;i++){
    const a=l*(i+.045)/segments,b=l*(i+.94)/segments,k=(a+b)*.5;
    w.strut("trussLeft"+i,"deepBrick",a,3.01,k,3.67,.053,-.045);
    w.strut("trussRight"+i,"deepBrick",k,3.67,b,3.01,.053,-.045);
   }
  }
  if(w.edge===2||w.edge===3){
   w.wall("archivedGreenFence","worksiteScreen","weatheredGreenRoof",.08,l-.08,.11,1.98,.087);
   if(w.lod==="near")for(let x=.18;x<l-.12;x+=.38)w.wall("screenLine"+Math.round(x*100),"corrugatedSheet","shopCharcoal",x,x+.017,.13,1.98,.093);
  }
 }
});
