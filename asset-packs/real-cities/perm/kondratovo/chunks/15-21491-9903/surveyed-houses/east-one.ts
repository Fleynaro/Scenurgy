import source from "./east-one.json";
import type {HouseReview,ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {bank,field} from "../../../construction/registered-openings";
import {eastResidence} from "./east-lod";
import {drawEastOneSouthStock,eastOneSouthWall} from "./east-one-south-gallery";
import {sourcePoint} from "../../../coords";
import {Survey,type XZ,type XYZ} from "../../../../../construction/observed-model";

type Bay=readonly [centreM:number,widthM:number,loggia?:boolean];
type Front={readonly infill:boolean;readonly bays:readonly Bay[];readonly crown?:boolean};
const rows=[2.13,4.92,7.58,10.14,12.77] as const;
/** Read the original stepped north wall from west to east, not one repeated
 * white block per wall. Public station 1408449710 establishes the brick
 * risers flanking the entrance group and the white infill between them. */
const northSurvey:Readonly<Partial<Record<number,Front>>>={
  53:{infill:false,bays:[[2.15,1.27]]},54:{infill:false,bays:[]},
  55:{infill:true,bays:[[2.13,3.66,true]]},56:{infill:false,bays:[]},
  57:{infill:true,bays:[[2.00,1.42],[4.12,1.31]]},58:{infill:false,bays:[]},
  59:{infill:true,bays:[[2.08,3.83,true]]},60:{infill:false,bays:[]},
  61:{infill:false,bays:[[1.69,1.31]],crown:true},62:{infill:false,bays:[],crown:true},
  63:{infill:false,bays:[[1.67,1.47],[3.77,1.44]]},64:{infill:false,bays:[]},
  65:{infill:false,bays:[[1.01,1.33]],crown:true},66:{infill:false,bays:[],crown:true},
  67:{infill:true,bays:[[2.00,3.64,true]]},68:{infill:false,bays:[]},
  69:{infill:true,bays:[[1.49,1.28],[3.55,1.49],[5.09,1.04]]},70:{infill:false,bays:[]},
  71:{infill:true,bays:[[1.78,3.62,true]]},72:{infill:false,bays:[]},
  73:{infill:false,bays:[[2.11,1.33]]},
};
function northWall(w:ReviewedWall):number|undefined{
  const note=northSurvey[w.edgeIndex];
  if(!note)return;
  const L=w.length;
  if(note.infill)field(w,"onePaleInfill","chalk",0,L,3.72,11.82,.026);
  field(w,"oneRustCorniceBand","rust",0,L,w.h-.50,w.h-.045,.027);
  if(note.crown&&L>1.8){
    w.rect("oneRecessedPierHead","brickCornice","balconyBrick",.19,L-.19,w.h-1.86,w.h-.48,.033);
    if(w.lod!=="far"){
      w.rect("oneCorniceBed","brickCornice","russet",.11,L-.11,w.h-1.74,w.h-1.61,.062);
      w.rect("oneCorniceCap","brickCornice","balconyBrick",.09,L-.09,w.h-.45,w.h-.33,.064);
    }
  }
  let n=0;
  for(const [i,[centre,width,loggia]] of note.bays.entries())
    for(const [j,centreY] of rows.entries()){
      // The central mapped entrance is under a high porch: only the
      // independently visible stairwell lights above that porch remain here.
      if(w.edgeIndex===63&&j<=1)continue;
      const isBay=loggia&&j>0;
      n+=bank(w,{id:"northSurveyBank."+i+"."+j,centre,centreY,
        width:loggia&&!isBay?1.45:width,height:w.edgeIndex===63?1.05:isBay?1.24:1.35,
        panes:isBay?6:2,depth:isBay?.38:0,apron:isBay?"chalk":undefined,lowerPanelH:.40});
    }
  return n;
}
const profile:HouseReview={
  description:"Дом №1: кирпичные простенки между светлыми полями, отдельные группы остекления и розовый фронтон над исходной отметкой подъезда. Остальные фасады и кровля не уточнены.",
  unobserved:{family:"plain",bayM:3.75,wall:"russet",detail:"pale"},
  fronts:{
    north:{family:"cocoa-gallery",bayM:6,wall:"russet",detail:"chalk"},
    south:{family:"cocoa-gallery",bayM:6.55,wall:"russet",detail:"chalk"},
  },
  streetPlinth:"deepBrick", floors:()=>5,
  sightings:["1408448129_649036931_23_1691909671","1408447043_649036863_23_1691909665","1408449913_649042488_23_1691909451","1408449710_649035381_23_1759225438",
    "1408441758_649042028_23_1691909424","1408446095_649042376_23_1691909440","1408447640_649042443_23_1691909444",
    "1408448839_649042511_23_1691909448","1408452078_649042073_23_1691909459","1408453736_649041309_23_1691909485"],
  facadeEvidence:"street-matched north brick bands and porch, plus four wide, bowed south loggia fields and attached window bays; side treatments remain provisional",
  buildObservedWall:w=>northWall(w)??eastOneSouthWall(w),
};
const point=(p:number[]):XZ=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!);
const part=source.parts.find(p=>p.id==="105867642")!;
const entrance=source.doors.find(v=>v.source[2]==="2689872")!;
const arc=part.rings[0]!,a=point(arc[entrance.edge]!),b=point(arc[(entrance.edge+1)%arc.length]!);
const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[-t[1],t[0]];
const [ex,ez]=point(entrance.point),u=(ex-a[0])*t[0]+(ez-a[1])*t[1];
const outline=source.parts.flatMap(p=>p.rings.flatMap(r=>r.map(point)));
const mid=(axis:0|1)=>(Math.min(...outline.map(x=>x[axis]))+Math.max(...outline.map(x=>x[axis])))/2;
/** The photograph gives the north canopy silhouette, not the inner entry.
 * Place its frame outside the mapped door, with actual clear space below. */
function porch(d:Survey,centred=false) {
  const cx=centred?mid(0):0,cz=centred?mid(1):0;
  const at=(s:number,h:number,depth:number):XYZ=>[a[0]+(u+s)*t[0]+depth*n[0]-cx,h,a[1]+(u+s)*t[1]+depth*n[1]-cz];
  const stem="kondratovo.105867642.2689872.northFrontPorch";
  const front=1.28,edge=2.18,bottom=2.84,eave=4.14,ridge=5.56,away:XYZ=[n[0],0,n[1]];
  // A true inclined two-plane cover and a hollow access opening, not a
  // rectangular balcony across the doorway. The silhouette of the larger
  // porch does not delete the already mapped doorway and landing.
  d.tri(stem+".gable","porchGable","salmonPanel",at(-edge,eave,front),at(edge,eave,front),at(0,ridge,front),away);
  d.quad(stem+".frontBand","porchFascia","salmonPanel",at(-edge,bottom,front),at(edge,bottom,front),
    at(edge,eave,front),at(-edge,eave,front),away);
  for(const side of [-1,1]) {
    const s=side*(edge+.02);
    d.quad(stem+".slope."+side,"porchRoof","roof",at(s,eave-.02,-.023),at(s,eave-.02,front+.10),
      at(0,ridge+.04,front+.10),at(0,ridge+.04,-.023),[0,1,0]);
    const pier=stem+".leg."+side,centre=side*(edge-.17),lo=centre-.17,hi=centre+.17,back=front-.25,outer=front+.02,top=bottom+.055;
    if(d.lod==="far"){
      // At Far the top is enclosed by the fascia, the bottom is on the
      // ground, and the rear faces toward the wall. Keep the 3 visible faces.
      d.quad(pier,"porchPier","salmonPanel",at(lo,0,outer),at(hi,0,outer),at(hi,top,outer),at(lo,top,outer),away);
      d.quad(pier,"porchPier","salmonPanel",at(lo,0,back),at(lo,0,outer),at(lo,top,outer),at(lo,top,back),[-t[0],0,-t[1]]);
      d.quad(pier,"porchPier","salmonPanel",at(hi,0,outer),at(hi,0,back),at(hi,top,back),at(hi,top,outer),[t[0],0,t[1]]);
    }else d.box(pier,"porchPier","salmonPanel",at(centre,top/2,front-.115),t,n,.34,top,.27);
    if(d.lod!=="far"){
      for(const row of [3.38,3.58])d.quad(stem+".recess."+side+"."+row,"porchRecess","darkBrick",
        at(side*.25,row,front+.012),at(side*1.65,row,front+.012),at(side*1.65,row+.12,front+.012),at(side*.25,row+.12,front+.012),away);
    }
  }
}

/** This fixed address owns one external mesh builder, independent of neighbors. */
const residence=eastResidence(source,profile);
export const houseEastOne={
  card:{...residence.card,build:async(values:Parameters<typeof residence.card.build>[0])=>{
    const model=await residence.card.build(values),frame=new Survey(values.lod==="far"?"far":values.lod==="mid"?"mid":"near");
    porch(frame,true);
    drawEastOneSouthStock(frame,arc.map(point),[mid(0),mid(1)]);
    return {...model,meshes:[...model.meshes,...frame.model().meshes]};
  }},
  place:(draw:Survey,mode:StudyHeightMode="panorama")=>{
    const facts=residence.place(draw,mode);
    porch(draw);
    drawEastOneSouthStock(draw,arc.map(point),[0,0]);
    return facts;
  },
};
