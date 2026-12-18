import type {Ink,Survey,XZ} from "../../../../../construction/observed-model";
import {paintSourceShell,type SourceShell} from "./facade-frame";

export const southKamskayaGlazedTower={id:"5650956557",row:1437,stations:[1759222508,1759222503],
 westWalls:[1,3,5],glazedWall:3,roofY:51,glazedRows:16} as const;

export function drawSouthKamskayaGlazedTower(s:Survey,g:SourceShell,o:XZ):boolean{
 const p=southKamskayaGlazedTower;
 return paintSourceShell(s,"kondratovo.kamskaya.glazed-tower.b"+p.id,g,o,20,p.roofY,"roof",(f,i)=>{
  const {face,inset,len}=f;
  face("concrete-base","observedKamskayaTowerPodium","pale",0,len,0,3.54);
  if(i===p.glazedWall){
   face("loggia-field","observedKamskayaBrickLoggiaGrid","rust",0,len,3.54,p.roofY);
   const widths=[0,.247,.502,.748,1] as const;
   for(let j=0;j<4;j++){
    const a=widths[j]!*len+.24,b=widths[j+1]!*len-.24;
    if(s.lod==="far"){
     // Preserve the material breakup, not the tiny individual frames.
     face("glazed-stack"+j,"observedKamskayaGlazedStack","glass2",a,b,3.79,50.35,.015);
     continue;
    }
    for(let k=0;k<p.glazedRows;k++){
     const y=3.79+k*2.88+(k%4===0?.12:0),Y=3.79+(k+1)*2.88;
     const ink:Ink=(k+j*3)%11===5?"smokeGlass":(k*3+j)%13===8?"glass":"glass2";
     inset("loggia"+j+"-"+k,ink,(a+b)/2,b-a,y,Y,"shopCharcoal",4);
     if(s.lod==="near")face("transom","observedKamskayaLoggiaTransom","shopCharcoal",a+.035,b-.035,y+(Y-y)*.57,y+(Y-y)*.57+.040,.031);
    }
   }
   for(const y of [15.32,26.83,38.35])face("concrete-joint","observedKamskayaHorizontalJoint","sill",0,len,y,y+.09,.017);
  }else if(i===1||i===5){
   const north=i===1,fields=north?[.13,.37,.60,.83]:[.16,.41,.69];
   face("clad-lower","observedKamskayaContrastingCladding","chalk",0,len,3.54,16.3);
   face("clad-upper","observedKamskayaContrastingCladding",north?"panelConcrete":"chalk",0,len,16.3,p.roofY);
   face("cladding-joint","observedKamskayaHorizontalJoint","sill",0,len,16.3,16.55,.020);
   for(const [j,t] of fields.entries()){
    const c=t*len,w=len*(north?.128:.151);
    face("graphite-bay"+j,"observedKamskayaGraphiteBay","shopCharcoal",c-w*.58,c+w*.58,3.65,50.45,.013);
    if(s.lod==="far")continue;
    for(let k=0;k<p.glazedRows;k++){
     const y=4.15+k*2.89;
     inset("tower-window"+j+"-"+k,(k*2+j)%15===7?"smokeGlass":"glass2",c,w,y,y+1.48,"black",north?2:3);
    }
   }
  }else{
   const warm=[0,2,4,6,7,8,9,10,12,14,16,17,18,19].includes(i);
   face("unresolved-cladding","kamskayaTowerEnvelopeCladding",warm?"russet":"panelConcrete",0,len,3.54,p.roofY);
  }
  if(s.lod!=="far"&&(i===1||i===3||i===5))for(const [j,t] of [.14,.39,.65,.87].entries())
   inset("seen-podium-window"+j,"smokeGlass",len*t,Math.min(1.7,len*.14),.80,2.58,"baseGray",2);
  // Construction hoardings block final access in the 2025 views. Do not
  // propose residential entrances based on an open service/construction bay.
 });
}
