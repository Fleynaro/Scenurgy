import type {Survey,XZ} from "../../../../../construction/observed-model";
import {paintSourceShell,type SourceShell} from "./facade-frame";

export const southKamskayaLowStore={id:"6064055209",row:1421,stations:[1759222487,1691907780,1691907722,1691907720],
 frontWall:3,brickReturnWalls:[4,5,6,7],entry:.76} as const;

export function drawSouthKamskayaLowStore(s:Survey,g:SourceShell,o:XZ):boolean{
 const p=southKamskayaLowStore,returns=new Set<number>(p.brickReturnWalls);
 return paintSourceShell(s,"kondratovo.kamskaya.ochre-storefront.b"+p.id,g,o,9,3,"weatheredAnthraciteRoof",(f,i)=>{
  const {face,inset,len}=f;
  if(i===p.frontWall||i===2){
   face("plaster","observedKamskayaOchreShopPlaster","kondratovoFourSand",0,len,0,3);
   if(i===p.frontWall){
    // One uninterrupted window row and the road-facing glass door are seen
    // above parked cars. The opposite storefront and its access stay unknown.
    for(const [j,t] of [.10,.285,.50].entries())inset("front-window"+j,"glass2",t*len,1.20,.85,2.01,"frame",2);
    const c=p.entry*len;
    inset("entry","glass2",c,2.15,.023,2.02,"frame",3);
    face("entry-head","observedOchreShopTimberHead","shopWalnut",c-1.55,c+1.55,2.02,2.51,.055);
    if(s.lod==="near")face("entry-kick","observedEntranceKickPlate","frame",c-.73,c+.72,.07,.29,.037);
   }
  }else if(returns.has(i)){
   face("blockwork","observedKamskayaPaleMasonryReturn","pale",0,len,0,2.64);
   face("brick-head","observedKamskayaBrickCrown","russet",0,len,2.64,3);
   if(i===7&&s.lod!=="far")face("vent","observedKamskayaWallVent","baseGray",len*.55-.28,len*.55+.28,2.21,2.31,.019);
  }else face("unconfirmed-return","archivedKamskayaSideWall","baseGray",0,len,0,3);
 });
}
