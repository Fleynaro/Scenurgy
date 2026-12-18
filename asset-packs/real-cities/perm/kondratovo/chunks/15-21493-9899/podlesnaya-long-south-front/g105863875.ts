import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedCard,Survey} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

const name="kondratovo.podlesnayaLong."+source.owner;
const up:XYZ=[0,1,0];
const cp=source.facades as Readonly<Record<string,{profile:string}>>;
const noise=(t:number)=>{const a=Math.sin(t*12.98+78.233)*43758.5453;return a-Math.floor(a);};
type Panel=(u:number,y:number,d?:number)=>XYZ;
function paintWear(s:Survey,key:string,point:Panel,normal:XYZ):void{
 const f=source.weathering,detail=s.baseFacadeLod;
 const count=detail==="near"?32:detail==="mid"?15:6;
 for(let i=0;i<count;i++){
  // Procedural loss of a visible pale paint coat. Each patch is independent
  // of the photo pixels and stays in the photographed blind band.
  const row=i%8,column=(i/8)|0;
  const x=f.startM+.51+(f.endM-f.startM-1.02)*(column+.55*noise(i*2+1))/4;
  const y=f.lowM+.44+(f.highM-f.lowM-.88)*(row+.52*noise(i*3+9))/8;
  const sx=.18+.49*noise(i*4+8),sy=.3+1.02*noise(i*7+6);
  const c=point(x,y,.012),ink:Ink=i%5===1?"darkBrick":i%3===0?"umber":"deepBrick";
  const l=Array.from({length:6},(_,j)=>{
   const a=j*Math.PI/3+noise(i)*.83;
   return point(Math.max(f.startM,Math.min(f.endM,x+Math.cos(a)*sx*(.65+.6*noise(i*6+j)))),
    Math.max(f.lowM,Math.min(f.highM,y+Math.sin(a)*sy*(.65+.6*noise(i+j*7)))),.012);
  });
  for(let j=0;j<l.length;j++)s.tri(key,"schematicExposedPaintLoss",ink,c,l[j]!,l[(j+1)%l.length]!,normal);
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
