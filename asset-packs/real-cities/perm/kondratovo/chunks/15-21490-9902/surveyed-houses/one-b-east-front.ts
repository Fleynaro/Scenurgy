import type {Ink} from "../../../../../construction/observed-model";
import {field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

/** Public eastern viewpoints facing the long building from Kamskaya. The last
 * witness is an older view used to confirm the forms, not current tenants. */
export const oneBEastWitnesses=[
 "1408437237_648998385_23_1759222412","1408436730_648995050_23_1759222416",
 "1408436270_648991985_23_1759222420","1408435835_648989021_23_1759222424",
 "1408435435_648986157_23_1759222430","1408435161_648990682_23_1691911186",
] as const;
type BlockTone="ochre"|"topOchre"|"cement"|"glazedFoot";
type Stack=[from:number,to:number,tone:BlockTone,frontM:number];
interface EastWall {
 readonly background:Ink;
 readonly stacks:readonly Stack[];
 readonly pairs:readonly number[];
}
/** Edge indices belong to the unchanged archive ring, proceeding from south
 * to north. The distinct colour and setback sequences are facade observations,
 * not interchangeable patterns for neighbouring houses. */
const sections:Readonly<Partial<Record<number,EastWall>>>={
 5:{background:"baseGray",stacks:[[.045,.44,"glazedFoot",.38],[.49,.965,"cement",.27]],pairs:[]},
 6:{background:"panelConcrete",stacks:[[.08,.94,"ochre",.42]],pairs:[]},
 8:{background:"panelConcrete",stacks:[[.063,.965,"topOchre",.39]],pairs:[]},
 10:{background:"pale",stacks:[],pairs:[.26,.70]},
 12:{background:"panelConcrete",stacks:[],pairs:[.42]},
 14:{background:"baseGray",stacks:[[.085,.955,"topOchre",.37]],pairs:[]},
 16:{background:"panelConcrete",stacks:[[.06,.46,"cement",.28],[.49,.961,"cement",.34]],pairs:[]},
 19:{background:"pale",stacks:[],pairs:[.59]},
 21:{background:"baseGray",stacks:[[.078,.945,"topOchre",.41]],pairs:[]},
 23:{background:"baseGray",stacks:[[.067,.947,"ochre",.48]],pairs:[]},
 25:{background:"panelConcrete",stacks:[],pairs:[.31,.72]},
 27:{background:"pale",stacks:[],pairs:[.52]},
 29:{background:"baseGray",stacks:[[.072,.948,"topOchre",.43]],pairs:[]},
 31:{background:"baseGray",stacks:[[.035,.467,"ochre",.44],[.502,.97,"cement",.35]],pairs:[]},
 33:{background:"pale",stacks:[],pairs:[.34,.73]},
 35:{background:"baseGray",stacks:[[.074,.96,"topOchre",.43]],pairs:[]},
 37:{background:"panelConcrete",stacks:[[.033,.47,"ochre",.46],[.504,.962,"cement",.33]],pairs:[]},
};
export const oneBEastSections=Object.keys(sections).map(Number);
const returns=[9,11,13,15,18,20,22,24,26,28,30,32,34,36] as const;
export const oneBEastShopEdges=[11,13] as const;
const floorY=[4.90,7.77,10.64,13.50,16.38,19.24,22.09,24.96,27.80] as const;
const upperGlass:readonly Ink[]=["glass","curtain","glass3","glass2","skyGlass","glass","smokeGlass"];
const main="1563118802",shop="1580617824";

/** A frame and panes in one non-overlapping plane, well in front of the
 * backing. This keeps the broad windows stable at distance and doesn't
 * need a special glass shader or a photograph as a decal. */
function lights(w:ReviewedWall,id:string,centre:number,y:number,width:number,fullH:number,depth:number,count:number,retail=false,hasCase=true):number {
 const left=Math.max(.06,centre-width*.5),right=Math.min(w.length-.06,centre+width*.5);
 if(right-left<.41||!w.showAt(centre,y))return 0;
 const lo=y-fullH*.5,hi=y+fullH*.5,m=(right+left)*.5,span=right-left;
 const glassCount=Math.max(1,w.lod==="far"?Math.min(2,count):w.lod==="mid"?Math.ceil(count*.61):count);
 const rail=(tag:string,a:number,b:number,q:number,r:number)=>w.rect(id+".frame."+tag,"windowFrame","frame",a,b,q,r,depth);
 const f=retail?.069:.056;
 if(hasCase&&w.lod!=="far")w.box(id+".case","glazedBankCasing",retail?"shopCharcoal":"panelConcrete",m,y,span,fullH,depth-.048);
 rail("bottom",left,right,lo,lo+f);rail("top",left,right,hi-f,hi);
 for(let i=0;i<glassCount;i++){
  const u=left+span*i/glassCount,v=left+span*(i+1)/glassCount;
  rail("bar"+i,u,u+f,lo+f,hi-f);
  const end=i===glassCount-1?v-f:v;
  w.rect(id+".pane."+i,retail?"storeDisplayGlazing":"windowPane",
    retail?i%3===1?"glass2":"smokeGlass":upperGlass[(w.edgeIndex+Math.round(y)+i*2)%upperGlass.length]!,
    u+f,end,lo+f,hi-f,depth);
 }
 rail("end",right-f,right,lo+f,hi-f);
 return 1;
}

function stack(w:ReviewedWall,i:number,[a,b,tone,front]:Stack):number {
 const L=w.length,lo=a*L,hi=b*L,m=(lo+hi)*.5,width=hi-lo,d=w.lod==="far"?.24:front;
 const wash=tone==="cement"?"panelConcrete":"baseGray",name="eastLoggia."+i;
 // Separate side jambs turn back to the original facade. The permanent
 // panel field and the glazing form one continuous depth plane. No extra
 // opaque face can compete with the near glass or a mustard apron.
 const lower=3.63,upper=Math.min(w.h-.20,28.96),edge=.067;
 const left=lo+edge,right=hi-edge;
 w.box(name+".carrier","eastEnclosedLoggiaStack",wash,m,(lower+upper)*.5,width,upper-lower,d-.095);
 for(const [j,u] of [lo+edge*.5,hi-edge*.5].entries())
  w.box(name+".jamb."+j,"eastLoggiaJamb",wash,u,(lower+upper)*.5,edge,upper-lower,d);
 const from=lower+.069,to=upper-.065;
 w.box(name+".sill","eastLoggiaClosure",wash,m,(from+lower)*.5,right-left,from-lower,d);
 w.box(name+".eave","eastLoggiaClosure",wash,m,(to+upper)*.5,right-left,upper-to,d);
 let n=0;
 for(const [row,y] of floorY.entries()){
  const warm=(tone==="ochre"&&row<8)||(tone==="topOchre"&&row>=4&&row<8);
  const c:Ink=warm?"mustardPanel":tone==="glazedFoot"&&row<4?"seamConcrete":wash;
  const h=tone==="glazedFoot"&&row<=3?1.82:1.15,
   start=row>0?(floorY[row-1]!+y)*.5:from,
   end=row+1<floorY.length?(floorY[row+1]!+y)*.5:to,
   winWidth=width*.86,x0=m-winWidth*.5,x1=m+winWidth*.5,y0=y-h*.5,y1=y+h*.5;
  const tile=(tag:string,l:number,r:number,dn:number,up:number)=>w.rect(name+(warm?".cladding.":".field.")+row+"."+tag,
   "eastLoggiaSpandrel",c,l,r,dn,up,d);
  if(!w.showAt(m,y)){tile("solid",left,right,start,end);continue;}
  tile("under",left,right,start,y0);tile("above",left,right,y1,end);
  tile("left",left,x0,y0,y1);tile("right",x1,right,y0,y1);
  n+=lights(w,name+".light."+row,m,y,winWidth,h,d,
    Math.min(12,Math.max(3,Math.floor(width/.58))),false,false);
 }
 return n;
}

/** Visible shop composition: separate shop colours and glazing, not a
 * claim about tenant branding, indoor layout, or extra walkable access. */
function store(w:ReviewedWall,prefix:string,a:number,b:number,ink:Ink):number {
 const width=b-a,c=(a+b)*.5;
 w.rect(prefix+".base","publicStoreFacing","panelConcrete",a,b,.13,.69,.067);
 w.rect(prefix+".facing","publicStoreFacing",ink,a,b,.69,2.77,.079);
 w.rect(prefix+".fascia","publicStoreFascia","shopCharcoal",a+.12,b-.12,2.36,2.76,.133);
 let n=0;
 for(const [i,t] of (width>7.5?[.23,.54,.79]:[.25,.72]).entries())
  n+=lights(w,prefix+".display."+i,a+t*width,1.44,Math.min(2.42,width*.365),1.38,.21,3,true);
 // Broad pigment bands come from the reference; no lettering was copied.
 const accent=ink==="mustardPanel"?"storeOrange":ink==="russet"?"red":ink==="pale"?"chalk":"violet";
 w.rect(prefix+".fittedSign","observedShopFasciaColour",accent,c-width*.18,c+width*.17,2.45,2.65,.182);
 return n;
}

export function reviewOneBEastWall(w:ReviewedWall):number|undefined {
 const e=w.edgeIndex,L=w.length;
 if(w.base>0)return;
 if(w.partId===shop){
  if(e===11)return store(w,"eastAmberShop",.40,L*.43,"mustardPanel")+
   store(w,"eastDarkShop",L*.48,L-.55,"panelConcrete");
  if(e===13)return store(w,"eastCafeShop",.46,L*.58,"mustardPanel")+
   store(w,"eastPaleShop",L*.59,L-.29,"pale");
  return;
 }
 if(w.partId!==main)return;
 if((returns as readonly number[]).includes(e)&&w.outward[0]>=-.055){
  field(w,"eastSteppedReturn","pale",0,L,w.plinth,w.h,.054);return 0;
 }
 const selected=sections[e];
 if(!selected||w.outward[0]<.95)return;
 field(w,"eastStreetBacking",selected.background,0,L,w.plinth,w.h,.071);
 let n=0;
 for(const [i,v] of selected.stacks.entries())n+=stack(w,i,v);
 for(const [i,p] of selected.pairs.entries())for(const [row,y] of floorY.entries())
  n+=lights(w,"eastBrickPier."+i+"."+row,L*p,y+(e===27?.24:0),1.37,1.36,.149,2);
 // A visible shaded bay below the central block is an exterior depth cue
 // only. The source provides neither a portal void nor verified navigation.
 if(e===25){
  w.rect("eastObservedShadow","observedPortalShadow","shopCharcoal",L*.27,L*.83,.10,3.54,.155);
  w.box("eastPortalJambSouth","observedConcreteReturn","seamConcrete",L*.25,1.76,L*.065,3.42,.236);
  w.box("eastPortalJambNorth","observedConcreteReturn","seamConcrete",L*.855,1.76,L*.077,3.42,.236);
  w.rect("eastLintel","observedPublicLintel","panelConcrete",L*.19,L*.89,3.52,3.74,.215);
 }
 if(e===23)n+=store(w,"eastParcelCounter",L*.08,L*.91,"baseGray");
 if(e===29)n+=store(w,"eastRedWhiteRetail",L*.055,L*.91,"russet");
 if(e===31)n+=store(w,"eastYellowStripRetail",L*.06,L*.44,"mustardPanel")+
  store(w,"eastPaleStreetRetail",L*.55,L*.93,"pale");
 return n;
}
