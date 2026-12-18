import { Survey, observedCard, type Ink, type XZ, type XYZ } from "../../../../construction/observed-model";
import { plazaArtCard, placePlaza } from "./public-plaza";
import { roadSign } from "../../../../signs/public-street-signs";
import { fixedPoints as points, groundEstimate, parkingSlots, publicGuardrail, shrubs, triangulate } from "./street-observations";
/** The real lamp is a narrow black pole with a short raked arm, an extended angled head and a collar,
 * NOT the twin-head motorway lantern used by a nearby procedural style pack. */
export function lamp(d:Survey,id:string,x:number,z:number,heightScale=1,armScale=1){
  const at=(dx:number,y:number,dz:number):XYZ=>[x+dx*armScale,y*heightScale,z+dz*armScale];
  d.rod(id+".base","poleFoot","black",at(0,0,0),at(0,.35,0),.098,.089);
  d.rod(id+".mast","lampMast","black",at(0,.12,0),at(0,6.52,0),.079,.047);
  d.rod(id+".arm","lampArm","black",at(0,6.44,0),at(-.63,7.06,.04),.055,.035);
  d.rod(id+".housing","lampShade","black",at(-.56,6.99,.04),at(-1.07,7.18,.06),.099,.071);
  if(d.lod!=="far")d.rod(id+".lens","lampOptic","white",at(-.68,6.96,.044),at(-1.00,7.09,.056),.067,.049);
}
export function rail(d:Survey,a:XZ,b:XZ,idPrefix="publicGuardrail"){
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.max(1,Math.round(length/2.5));
 const p=(u:number,y:number):XYZ=>[a[0]+u*(b[0]-a[0]),y,a[1]+u*(b[1]-a[1])];
 for(let i=0;i<=count;i++){const id=idPrefix+".post."+i;
   d.rod(id,"railPost","zinc",p(i/count,0),p(i/count,.90),.032);if(i===count)break;
   d.rod(idPrefix+".top."+i,"guardrail","zinc",p(i/count,.85),p((i+1)/count,.85),.025);
   d.rod(idPrefix+".low."+i,"guardrail","zinc",p(i/count,.25),p((i+1)/count,.25),.018);
   if(d.lod!=="far")for(const sign of [-1,1])d.rod(idPrefix+".diagonal."+i+"."+String(sign+1),"crossBrace","zinc",p(i/count,sign>0?.27:.82),p((i+1)/count,sign>0?.82:.27),.014);}
}
/** Leaf clumps around branches, not uniformly scaled billboards. The irregular ridge changes per whorl.
 * Every visual sample uses the same deterministic seed; reducing LOD removes twig clumps, not trees. */
function crown(d:Survey,id:string,ink:Ink,base:XYZ,rx:number,ry:number,rz:number,salt:number){
 const sides=d.lod==="near"?11:d.lod==="mid"?8:6,lats=d.lod==="far"?4:6;
 const p=(i:number,j:number):XYZ=>{const theta=2*Math.PI*i/sides,phi=Math.PI*j/lats,rad=Math.sin(phi);
   const wobble=1+rad*(.09*Math.sin(3*theta+.6*salt+phi*2)+.066*Math.cos(5*theta+salt*.23-2*phi));
   return [base[0]+rad*rx*wobble*Math.cos(theta),base[1]+ry*Math.cos(phi)+.035*ry*rad*Math.sin(4*theta+salt),base[2]+rad*rz*wobble*Math.sin(theta)];};
 for(let j=0;j<lats;j++)for(let i=0;i<sides;i++){
   const a=p(i,j),b=p(i+1,j),c=p(i+1,j+1),e=p(i,j+1);
   const n:XYZ=[(a[0]+c[0])/2-base[0],(a[1]+c[1])/2-base[1],(a[2]+c[2])/2-base[2]];
   d.quad(id,"leafCluster",ink,a,b,c,e,n);
 }
}
function tree(d:Survey,id:string,x:number,z:number,height:number,width:number,seed:number){
 const v=(dx:number,y:number,dz:number):XYZ=>[x+dx,y,z+dz],h=height;
 d.rod(id+".trunk","treeTrunk","bark",v(0,0,0),v(.12,h*.43,-.11),h*.022,h*.014);
 const whorls=d.lod==="near"?10:d.lod==="mid"?7:4;
 for(let i=0;i<whorls;i++){const angle=i*2.399963+seed,rx=Math.cos(angle),rz=Math.sin(angle),f=i/(whorls-1),
   radius=width*(.81-.44*f),level=h*(.47+.40*f),top=v(rx*radius,level,rz*radius),start=v(.12,h*(.26+.26*f),-.11);
   d.rod(id+".limb."+i,"treeLimb","bark",start,top,h*(.013-.005*f),h*.0035);
   const inks=["leaf","leaf2","leaf3"] as const;
   crown(d,id+".crown."+i,inks[(i+seed)%3]!,top,width*(.49-.08*f),h*(.18-.045*f),width*(.49-.07*f),i+seed);
   if(d.lod==="near"){const end=v(rx*radius+rz*.42,level+h*.09,rz*radius-rx*.32);
     d.rod(id+".twig."+i,"twig","bark",v(rx*radius*.71,level-h*.1,rz*radius*.71),end,.028,.007);
     crown(d,id+".twigLeaves."+i,inks[(i+1+seed)%3]!,end,width*.25,h*.09,width*.29,i*3+seed);}
 }
 crown(d,id+".top","leaf2",v(0,h*.82,-.04),width*.64,h*.18,width*.61,seed+28);
}
function bush(d:Survey,id:string,x:number,z:number,size:number){
 const n=d.lod==="near"?9:d.lod==="mid"?6:4;
 for(let i=0;i<n;i++){const a=i*2.4+size*.7,q=.34*size*(.6+.4*Math.sin(i+1)),cx=x+q*Math.cos(a),cz=z+q*Math.sin(a),cy=size*(.46+.15*Math.sin(i*1.72));
   if(d.lod!=="far")d.rod(id+".stem."+i,"shrubStem","bark",[x,.04,z],[cx,cy,cz],.019,.008);
   crown(d,id+".crown."+i,i%3===0?"leaf2":"leaf",[cx,cy,cz],size*.34,size*.40,size*.34,i+9);}
}
export const furnitureCards=[plazaArtCard,
 observedCard("karl-marx-streetlight","Светильник с наклонным оголовком","Пермь / Кондратово / Улица","Один тип светильника, опора привязана по панорамам.",lod=>{const d=new Survey(lod);lamp(d,"lamp",0,0);return d.model();}),
 observedCard("karl-marx-x-rail","Секция дорожного ограждения","Пермь / Кондратово / Улица","Модуль уличного ограждения с Х-образными раскосами.",lod=>{const d=new Survey(lod);rail(d,[-1.25,0],[1.25,0]);return d.model();}),
 observedCard("karl-marx-leafy-tree","Лиственное дерево","Пермь / Кондратово / Озеленение","Положение по панорамам; порода и отдельные ветви реконструированы.",lod=>{const d=new Survey(lod);tree(d,"tree",0,0,5.8,2.1,7);return d.model();}),
 observedCard("karl-marx-leafy-shrub","Придомовой куст","Пермь / Кондратово / Озеленение","Повторяемая модель куста в полосе у дома №4.",lod=>{const d=new Survey(lod);bush(d,"shrub",0,0,1.8);return d.model();}),
];
/** Placements refer to PUBLIC street furniture visible in the selected tile. Nothing is placed at a
 * campus entrance. One lamp observed from several angles != several lamps. Camera bearings and
 * the archive semantics remain data, not game spawn rules. */
export function drawFixtures(d:Survey){
 placePlaza(d);
 for(const [id,p] of [["west",points.crossingWest],["east",points.crossingEast]] as const){
    const ang=id==="west"?2:182;
    roadSign(d,"crossing."+id+".front","crossing",p.x,p.z,ang);
    // Opposing pictures show signs in both directions. Their *back-to-back* separate plates
    // must not share coplanar faces or spawn a second roadside post.
    roadSign(d,"crossing."+id+".back","crossing",p.x-.058*Math.sin(ang*Math.PI/180),p.z-.058*Math.cos(ang*Math.PI/180),ang+180,false);
 }
 const no=points.noStopping;roadSign(d,"stopping","no-stopping",no.x,no.z,182);
 roadSign(d,"stopping.warning","hump",no.x,no.z,182,false,2.72);
 const parking=triangulate([["A",217,768,960,60],["B",325,667,960,60]]);
 roadSign(d,"parking","parking",parking.x,parking.z,90);
 const priority=groundEstimate("A",220,246,211);roadSign(d,"priority","priority",priority[0],priority[1],3);
 lamp(d,"crossingLamp",points.lamp.x,points.lamp.z);
 rail(d,publicGuardrail[0],publicGuardrail[1]);
 tree(d,"streetTree",points.streetTree.x,points.streetTree.z,5.8,2.18,7);
 tree(d,"yardTree",points.yardTree.x,points.yardTree.z,3.8,1.45,3);
 for(const [i,p] of shrubs.entries())bush(d,"facadeShrub."+i,p[0],p[1],i===0?1.63:1.88);
 return {publicFlowerbeds:1,observedSculptures:1,signedCrossingPosts:2,treesFromPanoramas:2,shrubsFromPanoramas:2,virtualParkingPoses:parkingSlots.length,
  parkingOrientation:"degrees clockwise from north; slots are metadata only",unconfirmedTrafficLights:0};
}

