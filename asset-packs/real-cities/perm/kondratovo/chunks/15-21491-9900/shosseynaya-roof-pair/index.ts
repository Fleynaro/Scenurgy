import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

interface House {
 readonly pageRow:number;
 readonly id:string;
 readonly ring:readonly [XZ,XZ,XZ,XZ];
 readonly eave:number;
 readonly ridge:number;
 readonly refs:readonly number[];
 readonly roof:Ink;
 readonly wall:Ink;
}
const hip:House={pageRow:363,id:"1580109684",ring:[[643.802,1249.466],[649.197,1242.486],[658.398,1249.786],[653.003,1256.448]],eave:3.02,ridge:5.34,
 refs:[1758789397,1758789389,1758789404],roof:"wineSheetRoof",wall:"shopWalnut"};
const gable:House={pageRow:364,id:"1580367364",ring:[[708.565,1296.796],[713.960,1290.133],[721.892,1296.798],[716.814,1303.144]],eave:3.70,ridge:6.16,
 refs:[1758789410,1758789416,1758789404],roof:"weatheredAnthraciteRoof",wall:"yablokovaMuralOutline"};
export const westShosseynayaTwoRoofEvidence={hip,gable};
const midpoint=(a:XZ,b:XZ,t=.5):XZ=>[(1-t)*a[0]+t*b[0],(1-t)*a[1]+t*b[1]];
const up:XYZ=[0,1,0];

/** Turn the two original plan-only outlines into their observed roof
 * silhouettes. Heights are visual estimates; the archive's adjacent 3 m
 * auxiliary part at #363 still draws unchanged in the surrounding renderer. */
export function drawWestShosseynayaTwoRoofPlans(d:Survey,id:string,plans:readonly number[][],o:XZ):boolean {
 const house=id===hip.id?hip:id===gable.id?gable:undefined;
 if(!house||plans.length!==2)return false;
 const k="kondratovo.shosseynaya.west.roof-pair.b"+house.id,r=house.ring;
 const p=([x,z]:XZ,h:number):XYZ=>[x-o[0],h,z-o[1]];
 const e=(a:XZ)=>p(a,house.eave);
 const at=(i:number)=>r[i%4]!;
 for(let i=0;i<4;i++){
  const a=at(i),b=at(i+1),len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
  const n:XYZ=[dz,0,-dx],key=k+".wall"+i;
  const v=(u:number,h:number,bump=0):XYZ=>[a[0]+dx*u+dz*bump-o[0],h,a[1]+dz*u-dx*bump-o[1]];
  const rect=(tag:string,ink:Ink,x:number,X:number,y:number,Y:number,bump=0)=>{
   if(X>x&&Y>y)d.quad(key+"."+tag,tag,ink,v(x,y,bump),v(X,y,bump),v(X,Y,bump),v(x,Y,bump),n);
  };
  rect("unobscuredBody",house.wall,0,len,.20,house.eave);
  rect("baseCourse","seamConcrete",0,len,0,.20);
  if(house!==gable)continue;
  const isEnd=i===1||i===3;
  if(isEnd)d.tri(key+".gable","observedSandGable",house.wall,e(a),e(b),v(len/2,house.ridge),n);
  if(i===3||i===0){
   const pane=(w:number,y:number,h:number,u:number)=>{
    rect("windowCasing","sill",u-w/2-.063,u+w/2+.063,y-.054,y+h+.066,.032);
    rect("observedWindow","smokeGlass",u-w/2,u+w/2,y,y+h,.045);
    if(d.lod!=="far")rect("windowMullion","frame",u-.023,u+.023,y,y+h,.059);
   };
   if(i===3){pane(1.16,house.eave+.21,.96,len*.50);pane(.64,1.66,1.43,len*.71);}
   else pane(.75,1.40,1.29,len*.635);
  }
  if(isEnd&&d.lod!=="far"){
   d.rod(key+".eave.trim","observedDarkRake","black",e(a),v(len/2,house.ridge),.029,.029,5);
   d.rod(key+".eave.trim","observedDarkRake","black",v(len/2,house.ridge),e(b),.029,.029,5);
  }
 }
 if(house===hip){
  const A=midpoint(at(0),at(1)),B=midpoint(at(2),at(3));
  const RA=p(midpoint(A,B,.30),house.ridge),RB=p(midpoint(A,B,.68),house.ridge);
  d.tri(k+".roof","hipRoofEnd",house.roof,e(at(0)),e(at(1)),RA,up);
  d.quad(k+".roof","hipRoofSide",house.roof,e(at(1)),e(at(2)),RB,RA,up);
  d.tri(k+".roof","hipRoofEnd",house.roof,e(at(2)),e(at(3)),RB,up);
  d.quad(k+".roof","hipRoofSide",house.roof,e(at(3)),e(at(0)),RA,RB,up);
  if(d.lod!=="far"){
   const roofTrim="agedBrownRibbedMetal";
   d.rod(k+".ridgeCap","hipRoofRidgeCap",roofTrim,RA,RB,.035,.035,5);
   for(const [a,b] of [[at(0),RA],[at(1),RA],[at(2),RB],[at(3),RB]] as const)d.rod(k+".hipCap","hipRoofSeamCap",roofTrim,e(a),b,.026,.026,5);
  }
 }else{
  const P=p(midpoint(at(1),at(2)),house.ridge),Q=p(midpoint(at(3),at(0)),house.ridge);
  d.quad(k+".roof","observedDarkGableRoof",house.roof,e(at(0)),e(at(1)),P,Q,up);
  d.quad(k+".roof","observedDarkGableRoof",house.roof,e(at(2)),e(at(3)),Q,P,up);
 }
 return true;
}
