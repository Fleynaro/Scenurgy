import {drawScSquareGround} from "./public-memorial-ground";
import {observedCard,Survey,type Ink,type XYZ,type XZ} from "../../../../../../construction/observed-model";
import {nativeModel,cameraFromSurvey} from "../../../../native-frame";

/** The two adjacent mapped points denote one visible commemorative ensemble,
 * not two independently scattered copies of a standard obelisk. The capital
 * letters on the dark tablets cannot be read in the archived public views:
 * do not invent, trace or print names or dates. No interior model or photos. */
export const scMemorialEvidence={
  mapped:[{id:"3319938995",metres:[20.33,-161.69] as XZ},{id:"3319938375",metres:[20.01,-166.13] as XZ}],
  streetStations:["1408411395_649009804_23_1759224159","1408414646_649010074_23_1759224153","1408408729_649012196_23_1759225547","1408408866_649009737_23_1759225554"],
  cell:"x0-z-2",widthM:16.5,heightM:6.9,sitePrecision:"Source POIs in cm ENU; external proportions and facade-only plate rhythm estimated from street panoramas, not a measured site survey.",
} as const;
const a=scMemorialEvidence.mapped,en=a[0].metres[0]-a[1].metres[0],nn=a[0].metres[1]-a[1].metres[1],l=Math.hypot(en,nn);
const front:XZ=[en/l,nn/l],right:XZ=[nn/l,-en/l],origin=a[1].metres,normal:XYZ=[front[0],0,front[1]];
const stem="sc.square3319938995.";
const P=(x:number,y:number,n:number):XYZ=>[origin[0]+right[0]*x+front[0]*n,y,origin[1]+right[1]*x+front[1]*n];
function block(s:Survey,id:string,tag:string,ink:Ink,x:number,n:number,y:number,w:number,h:number,depth:number){
 s.box(stem+id,tag,ink,P(x,y+h/2,n),right,front,w,h,depth);
}
function plinth(s:Survey,id:string,ink:Ink,x:number,n:number,y:number,h:number,wl:number,dl:number,wh:number,dh:number) {
 const A=([u,v]:XZ,top:boolean)=>P(x+u*(top?wh:wl)/2,y+(top?h:0),n+v*(top?dh:dl)/2);
 const r:XZ[]=[[-1,-1],[1,-1],[1,1],[-1,1]];
 for(let i=0;i<4;i++){const u=r[i]!,v=r[(i+1)%4]!,m=(u[0]+v[0])/2,p=(u[1]+v[1])/2;
  s.quad(stem+id,"cutMemorialStone",ink,A(u,false),A(v,false),A(v,true),A(u,true),[right[0]*m+front[0]*p,0,right[1]*m+front[1]*p]);}
 s.quad(stem+id,"cutMemorialStone",ink,A(r[0]!,true),A(r[1]!,true),A(r[2]!,true),A(r[3]!,true),[0,1,0]);
}
function plaque(s:Survey,id:string,x:number,z:number,y:number,w:number,h:number) {
 if(s.lod==="near")block(s,id+".edge","tabletBevel","seamConcrete",x,z-.012,y-.02,w+.045,h+.04,.05);
 block(s,id+".front","unletteredStoneTablet","black",x,z+.026,y,w,h,.036);
}
function bronzeStar(s:Survey,y:number){
 const pt=(i:number,back:boolean)=>{const a=i*Math.PI/5+Math.PI/2,r=i%2?.135:.34;return P(Math.cos(a)*r,y+Math.sin(a)*r,back?-.03:.05);};
 const c=P(0,y,.14),back=P(0,y,-.04),tint:Ink="shutterBuff";
 for(let i=0;i<10;i++){const j=(i+1)%10;t(s,i,tint,c,pt(i,false),pt(j,false));s.tri(stem+"star.back","castStar",tint,back,pt(j,true),pt(i,true),[-normal[0],0,-normal[2]]);
  s.quad(stem+"star.edge","castStarEdge","shopWalnut",pt(i,true),pt(j,true),pt(j,false),pt(i,false),[Math.cos((i+.5)*Math.PI/5+Math.PI/2)*right[0],Math.sin((i+.5)*Math.PI/5+Math.PI/2),Math.cos((i+.5)*Math.PI/5+Math.PI/2)*right[1]]);
 }
 function t(q:Survey,i:number,ink:Ink,a:XYZ,b:XYZ,c:XYZ){q.tri(stem+"star.surface","castStar",i%2===0?"roadPaintBrightYellow":ink,a,b,c,normal);}
}
function wallWing(s:Survey,side:-1|1){
 const id=side===1?"east":"west";const make=(suffix:string,mid:number,width:number,top:number)=>{
  block(s,id+suffix+".toe","tabletWallFooting","stone",mid,-.49,0,width+.07,.14,.53);
  block(s,id+suffix+".stone","lightStoneWing","sill",mid,-.49,.14,width,top-.14,.39);
  block(s,id+suffix+".coping","stoneCoping","sill",mid,-.49,top,width+.085,.07,.45);};
 make(".inner",side*3.48,2.95,2.48);make(".outer",side*6.6,3.3,1.82);
 // The photograph resolves five single outer tablets and a two-height inner
 // group. Represent the plaques, not the unverified lettering on each plaque.
 if(s.lod==="far")return;
 for(let j=0;j<5;j++)plaque(s,id+".outer.p"+j,side*(5.32+j*.63),-.275,.69,.38,.72);
 for(let j=0;j<4;j++)plaque(s,id+".inner.top"+j,side*(2.42+j*.66),-.275,1.59,.39,.61);
 for(let j=0;j<2;j++)plaque(s,id+".inner.low"+j,side*(2.5+j*.75),-.275,.68,.44,.60);
}
function flowerSprig(s:Survey,u:number,n:number,seed:number){
 const base=P(u,.505,n),N=s.lod==="near"?8:4;
 for(let i=0;i<N;i++){const a=i*2.39996+seed*3,v=.22+.025*(i%3),x=u+Math.cos(a)*v,z=n+Math.sin(a)*v*.72;const h=.60+.034*(i%3);
  s.rod(stem+"flowers.stems","sprigStem","canopyOlive",base,P(x,h,z),.009,.006,4);
  const c=P(x,h+.033,z),t:Ink=(i+seed)%4===0?"creamSlat":"red";
  for(let j=0;j<5;j++){const v1=j*1.2566,v2=(j+1)*1.2566;
   s.tri(stem+"flowers.petals","laidFlowers",t,c,P(x+.061*Math.cos(v1),h,z+.054*Math.sin(v1)),P(x+.061*Math.cos(v2),h,z+.054*Math.sin(v2)),[0,1,0]);}
 }
}
export function drawSouthCentralMemorial(s:Survey,cell?:string) {
 if(cell&&cell!==scMemorialEvidence.cell)return;
 drawScSquareGround(s);
 // White shallow sloped flower slab at the front mapped point. The dark
 // central shaft belongs over the rear point rather than over that slab.
 plinth(s,"slopeFoot","sill",0,3.48,0,.19,6.12,2.55,6.03,2.50);
 plinth(s,"flowerSlab","sill",0,3.42,.19,.31,5.83,2.32,5.29,1.81);
 plinth(s,"stoneStep","stone",0,0,0,.34,4.52,2.36,4.38,2.26);
 plinth(s,"darkSole","black",0,0,.34,.19,4.03,1.93,3.82,1.86);
 plinth(s,"columnFoot","shopCharcoal",0,0,.53,.57,1.67,1.25,1.60,1.19);
 plinth(s,"collar","black",0,0,1.10,.14,1.80,1.25,1.73,1.17);
 plinth(s,"shaft","black",0,0,1.24,4.88,1.05,.69,.67,.43);
 plinth(s,"top","shopCharcoal",0,0,6.12,.13,.84,.59,.79,.53);
 s.rod(stem+"finial","starStem","shutterBuff",P(0,6.25,0),P(0,6.60,0),.047,.042,s.lod==="far"?4:6);bronzeStar(s,6.56);
 wallWing(s,-1);wallWing(s,1);
 if(s.lod!=="far")for(let i=0;i<5;i++)flowerSprig(s,-1.69+i*.81,3.43+(i%2-.5)*.24,i);
}
export const scMemorialCard=observedCard("perm-kondratovo-sc-square-3319938995","Кондратово: мемориал в сквере","Пермь / Кондратово / 15-21490-9903 / Скверы","Две точки карты, одна композиция по уличным панорамам: стела, ступенчатые плиты и светлый цветник. Тексты и имена не воспроизводятся.",lod=>{
 const s=new Survey(lod);drawSouthCentralMemorial(s);const m=s.model({"Map":scMemorialEvidence.mapped.map(p=>p.id).join(", "),"Public reference stations":4,"Survey":scMemorialEvidence.sitePrecision});
 const meshes=m.meshes.map(g=>{const p=g.positions.slice();for(let j=0;j<p.length;j+=3){p[j]=p[j]!-origin[0];p[j+2]=p[j+2]!-origin[1];}return {...g,positions:p};});
 const result=nativeModel({...m,meshes});return {...result,stage:{profile:"landscape" as const,floor:"earth" as const,sky:"day" as const,camera:cameraFromSurvey(-3,4.6,19,170,-6,57,16/9)}};
});
