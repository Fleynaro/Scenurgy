import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import type {Ink} from "../../../../../construction/observed-model";
/** On the side of the public through-drive №22 has one stack of glazed
 * loggias. The east portion is uninterrupted red brick; the recessed west
 * portion is pale. Six upper glazed bands are visible below the existing
 * archived roof, plus one distinct low window. Their dimensions are estimates,
 * not claims to a newly measured roof or a new entrance. */
export function southPassageEnd(w:ReviewedWall,mode:StudyHeightMode):number|undefined {
  if(mode!=="panorama"||w.partId!=="105897835"||w.base!==0||![0,1,75].includes(w.edgeIndex))return;
  const L=w.length,main=w.edgeIndex===75;
  w.rect("observed22.publicBase","concreteSocle","baseGray",0,L,0,w.plinth,.019);
  w.rect("observed22.publicBrick","actualBrickEnd",main?"rust":"honey",0,L,w.plinth,w.h,.017);
  if(!main)return 0;
  // The mapped edge runs EAST -> WEST. The light recessed pier is on the
  // western end, the very broad unbroken masonry panel is to its east.
  const top=w.h-1.42,bottom=4.4,pitch=(top-bottom)/6, left=.514*L, right=.928*L;
  w.rect("observed22.lowerBuff","brickLightReturn","honey",.64*L,L,w.plinth,bottom,.024);
  w.rect("observed22.firstCourse","projectingEndCourse","balconyBrick",0,L,bottom-.13,bottom+.025,.09);
  w.rect("observed22.low.reveal","lowPublicWindowReveal","sill",.784*L,.886*L,2.01,3.83,.036);
  w.rect("observed22.low.glass","lowPublicWindow","glass2",.792*L,.878*L,2.07,3.77,.046);
  if(w.lod!=="far")w.rect("observed22.low.mullion","casementMullion","frame",.832*L,.839*L,2.07,3.77,.057);
  const apron:readonly Ink[]=["sill","balconyBrick","chalk","sill","balconyBrick","balconyBrick"];
  const glass:readonly Ink[]=["glass2","smokeGlass","skyGlass","glass3","smokeGlass","skyGlass"];
  for(let n=0;n<6;n++){
    const row="observed22.publicStack."+n, y=bottom+pitch*n,lo=y+pitch*.39,hi=y+pitch*.94;
    w.rect(row+".apron","loggiaSpandrel",apron[n]!,left,right,y+.035,lo,.068);
    w.rect(row+".frame","loggiaFrame","frame",left,right,lo,hi,.075);
    w.rect(row+".glazing","oneLoggiaAcross",glass[n]!,left+.065,right-.065,lo+.062,hi-.07,.087);
    if(w.lod!=="far"){
      const panes=[3,3,2,3,3,2][n]!;
      for(let j=1;j<panes;j++){const u=left+(right-left)*j/panes;
        w.rect(row+".mullion."+j,"loggiaWindowBar","frame",u-.033,u+.033,lo+.05,hi-.05,.098);}
      if(w.lod==="near")w.box(row+".sill","loggiaDripEdge","sill",(left+right)*.5,lo-.021,right-left,.06,.134);
    }
  }
  return 7;
}
