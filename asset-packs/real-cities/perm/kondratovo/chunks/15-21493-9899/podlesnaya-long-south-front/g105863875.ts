import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedCard,Survey} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

const name="kondratovo.podlesnayaLong."+source.owner;
const up:XYZ=[0,1,0];
const cp=source.facades as Readonly<Record<string,{profile:string}>>;
type Panel=(u:number,y:number,d?:number)=>XYZ;
function paintWear(s:Survey,key:string,point:Panel,normal:XYZ):void{
 for(const [a,b,c] of baked.wear[s.baseFacadeLod]){
  const p=(a:readonly number[]):XYZ=>point(a[0]!,a[1]!,.012);
  s.tri(key,"schematicExposedPaintLoss","deepBrick",p(a!),p(b!),p(c!),normal);
 }
}

export function drawPodlesnayaLongHome(s:Survey,cell?:string,center=false):number{
 if(cell!==undefined&&cell!==baked.owner)return 0;
 const [e,n,E,N]=baked.ownerBounds,ex=center?(e!+E!)*.5:0,nz=center?(n!+N!)*.5:0;
 const groundPoint=(p:readonly number[],h:number):XYZ=>[p[0]!-ex,h,p[1]!-nz];
 const H=source.heightM;
 for(const [a,b,c] of baked.roof)
  s.tri(name+".roof","archiveMeasuredPanelRoof","weatheredAnthraciteRoof",groundPoint(a!,H),groundPoint(b!,H),groundPoint(c!,H),up);
 const ring=source.ring.slice(0,-1);
 const sign=Math.sign(ring.reduce((c,p,i)=>{
  const q=ring[(i+1)%ring.length]!;
  return c+p[0]!*q[1]!-q[0]!*p[1]!;
 },0));
 const atWeld=(p:readonly number[])=>source.bridge.some(q=>p[0]===q[0]&&p[1]===q[1]);
 for(const [i,p] of ring.entries()){
  const b=ring[(i+1)%ring.length]!,dx=b[0]!-p[0]!,dz=b[1]!-p[1]!,L=Math.hypot(dx,dz);
  if(L<.001)continue;
  const u=dx/L,v=dz/L,x=sign*v,z=-sign*u,normal:XYZ=[x,0,z];
  const F:Panel=(w,h,d=0)=>[p[0]!-ex+w*u+x*d,h,p[1]!-nz+w*v+z*d];
  const key=name+".edge."+i,mode=s.baseFacadeLod;
  let j=0;
  const panel=(type:string,ink:Ink,a:number,b:number,y:number,Y:number,d=0)=>{
   if(b-a<.001||Y-y<.001)return;
   s.quad(key+"."+type+"."+j++,type,ink,F(a,y,d),F(b,y,d),F(b,Y,d),F(a,Y,d),normal);
  };
  const last=cp[(i+ring.length-1)%ring.length],next=cp[(i+1)%ring.length];
  const weld=L<.049&&atWeld(p)&&atWeld(b)&&!!last&&!!next;
  const f=cp[i];
  if(!f&&!weld){panel("unseenArchiveWall","baseGray",0,L,0,H);continue;}
  if(f?.profile==="wing-east"||f?.profile==="wing-return"){
   // Only the confirmed outward wing is painted. The mass, unobserved far north
   // and inner-west wall stay exactly as in the two original source fragments.
   panel("eastWingObservedRussetBase","rust",0,L,0,.79);
   panel("eastWingConcretePanel","seamConcrete",0,L,.79,H);
   if(f.profile==="wing-return")continue;
   const C=Math.min(9,Math.max(1,Math.round(L/3.85))),W=L/C;
   const rows=mode==="near"?source.floors:mode==="mid"?5:0,top=H-.32,dy=rows?(top-.79)/rows:0;
   for(let col=0;col<C;col++){
    const a=col*W,b=a+W,port=(col+Math.floor(i/2))%6;
    const balcony=port===1||port===2,stair=port===5;
    if(balcony)panel("eastWingPaleLoggiaBand",port===1?"pale":"chalk",a,b,.79,top,.003);
    if(mode==="near"&&col%2===1)panel("eastWingVerticalConcreteJoint","sill",a-.011,a+.011,.79,top,.006);
    for(let row=0;row<rows;row++){
     const y=.79+dy*row,L=a+W*(balcony?.067:stair?.24:.228),R=b-(L-a);
     const low=y+dy*(balcony?.36:stair?.44:.235),high=y+dy*(balcony?.83:stair?.7:.73);
     const phase=(row*7+col*13+i*3)%17;
     if(col===0&&row>0&&mode==="near")
      panel("eastWingPanelJoint","sill",0,C*W,y-.014,y+.014,.008);
     const glass:Ink=phase<4?"glass2":phase>12?"skyGlass":"smokeGlass";
     panel(balcony?"eastWingObservedGlazedLoggia":"eastWingSchematicWindow",glass,L,R,low,high,.014);
    }
   }
   continue;
  }
  panel("observedRussetPlinth","rust",0,L,0,.79);
  panel("observedPanelCrown","civicCream",0,L,H-.25,H);
  if(weld||f?.profile==="exterior-return"){
   panel("observedPlainPanelReturn","civicCream",0,L,.79,H-.25);
   continue;
  }
  const south=f?.profile==="south";
  const blank=south?source.weathering.endM+.12:0;
  if(south){
   panel("observedWeatheredPaintBase","civicCream",0,blank,.79,H-.25);
   paintWear(s,key+".paintChips",F,normal);
  }
  const C=Math.min(18,Math.max(1,Math.round((L-blank)/3.45))),W=(L-blank)/C;
  const rows=mode==="near"?source.floors:mode==="mid"?6:4,step=(H-.25-.79)/rows;
  for(let col=0;col<C;col++){
   const L=blank+col*W,R=L+W,scope=(col+(south?2:i))%7,loggia=scope===1||scope===4,stair=scope===5;
   const band:Ink=scope===0||scope===4||scope===5?"civicCream":scope%3===0?"deepBrick":"umber";
   panel("observedPanelPigment",band,L,R,.79,H-.25);
   if(mode==="far")continue;
   if(mode==="near"&&col>0)panel("observedPanelJoint","sill",L-.018,L+.018,.79,H-.25,.004);
   for(let row=0;row<rows;row++){
    const y=.79+step*row,lo=L+W*(loggia?.075:stair?.17:.242),hi=R-(lo-L);
    const bottom=y+step*(stair?.44:.253),top=y+step*(loggia?.82:stair?.68:.71);
    if(loggia)panel("observedBalconySkirt","chalk",lo,hi,y+.065,bottom+.01,.006);
    if(mode==="near"&&row>0&&col===0)panel("observedPanelJoint","sill",blank,L+W*C,y-.018,y+.018,.004);
    const phase=(row*17+col*7+i*2)%11;
    if(loggia&&mode==="near")panel("observedWoodenOrWhiteFrame",phase===6?"observedLarch":"frame",lo-.033,hi+.033,bottom-.032,top+.032,.008);
    const glass:Ink=phase<=2?"glass3":phase>=8?"skyGlass":"glass";
    panel(loggia?"schematicPanelLoggia":"schematicPanelWindow",glass,lo,hi,bottom,top,.013);
   }
  }
 }
 return 1;
}

export const longSouthHouse=observedCard("perm-kondratovo-archive-"+source.owner,"Подлесная: Г-образный панельный корпус",
 "Пермь / Кондратово / северо-восток","Два исходных фрагмента одного корпуса, южный фасад по панорамам.",
 lod=>{const s=new Survey(lod);drawPodlesnayaLongHome(s,undefined,true);return s.model({
  sourceGroup:source.owner,sourceFragments:2,maxHeightM:source.heightM,seamM:source.seamM,visiblePlanes:Object.keys(source.facades).length});});
