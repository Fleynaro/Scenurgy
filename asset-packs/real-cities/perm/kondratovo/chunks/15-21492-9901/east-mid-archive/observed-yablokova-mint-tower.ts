import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {BaseFacadeWall} from "../../../construction/base-facade";

export const yablokovaMintTower={
 owner:"4622388623",part:"4622388573",tile:"15/21492/9901",record:1324,edge:2,
 height:48,width:25.074,bearing:321.67,
 primary:"1408528079_648887724_23_1788415127",
 overview:"1408527723_648883983_23_1788415087",
} as const;
// Approximate paint positions on the single mint stair panel. The more
// open distant angle confirms the tall outline but not small worn edges.
const paint=[
 [.18,5.6,1.52],[.56,5.5,1.67],[.84,7.2,1.20],[.34,8.1,1.04],[.70,9.55,1.49],
 [.18,10.96,1.06],[.44,11.86,1.10],[.89,12.6,1.38],[.55,14.7,1.71],[.24,15.10,1.34],
 [.79,16.9,1.09],[.39,17.4,1.54],[.20,19.65,1.32],[.56,20.06,1.20],[.78,22.37,1.35],
 [.42,23.1,1.65],[.23,25.25,.84],[.60,25.2,1.07],[.83,26.50,.95],[.42,28.24,1.23],
 [.18,29.42,.77],[.71,30.18,1.07],[.44,31.9,1.21],[.84,33.60,.91],[.54,34.4,1.22],
 [.22,36.53,.84],[.74,37.30,.98],[.42,38.39,.94],[.64,41.96,.81],[.84,43.32,.90],
] as const;
const colors:readonly Ink[]=["yablokovaMuralGold","yablokovaMuralGold","mustardPanel","civicYellow"];
const clip=(poly:readonly XZ[],l:number,r:number,b:number,t:number):XZ[]=>{
 let p=[...poly];
 for(const [axis,target,sign] of [[0,l,1],[0,r,-1],[1,b,1],[1,t,-1]] as const){
  const q:XZ[]=[];
  for(const [i,a] of p.entries()){
   const c=p[(i+1)%p.length]!,f=(a[axis]-target)*sign,g=(c[axis]-target)*sign;
   if(f>=0)q.push(a);
   if((f>=0)!==(g>=0)){const k=f/(f-g);q.push([a[0]+(c[0]-a[0])*k,a[1]+(c[1]-a[1])*k]);}
  }
  p=q;
 }
 return p;
};

export function paintYablokovaMintTower(s:Survey,g:string,part:string,poly:number,ring:number,edge:number,w:BaseFacadeWall){
 const src=yablokovaMintTower;
 if(g!==src.owner||part!==src.part||poly!==0||ring!==0||edge!==src.edge||w.top!==src.height||w.bottom!==0)return;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.outward,az=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-src.width)>.08||Math.abs(az-src.bearing)>.28)return;
 if((w.entriesAt?.length??0)>0||w.entryAt!=null)return;
 const tx=dx/L,tz=dz/L,N:XYZ=[n[0],0,n[1]],pre=w.id+".mintTower";
 const at=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*tx+n[0]*d,y,w.a[1]+u*tz+n[1]*d];
 const row=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(Math.min(r-l,t-b)<.002)return;
  s.quad(pre+"."+id,type,m,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const floors=far?4:s.baseFacadeLod==="mid"?12:15,base=3.35,top=w.top-.19,step=(top-base)/floors;
 const l=L*.338,r=L*.677,W=r-l;
 const marks=paint.map(([u,y,r0],i)=>{
  const R=Math.min(r0,...paint.map(([v,z,r],j)=>j===i?r0:Math.hypot((u-v)*W,y-z)*r0/(r0+r)*.98));
  const A=Array.from({length:6},(_,k):XZ=>{const a=k*Math.PI/3+Math.PI/6;return [l+W*u+Math.cos(a)*R,y+Math.sin(a)*R];});
  return {A,y,R,ink:colors[i%colors.length]!};
 });
 const mint=(tag:string,u:number,v:number,b:number,t:number)=>{
  row(tag,"mintTowerPanel","mint",u,v,b,t);
  // Paint is clipped around windows and the signed wall edges. All
  // islands share one paint plane without overlapping each other.
  for(const [i,p] of marks.entries()){
   if(p.y+p.R<b||p.y-p.R>t||far&&p.R<.85)continue;
   const C=clip(p.A,u+.016,v-.016,b+.012,t-.012);
   for(let j=1;j<C.length-1;j++){
    const [a,b,c]=[C[0]!,C[j]!,C[j+1]!];
    if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<.000005)continue;
    s.tri(pre+".motif-"+tag+"-"+i,"mintTowerPaintHex",p.ink,at(...a,.016),at(...b,.016),at(...c,.016),N);
   }
  }
 };
 let count=0;
 const glass=(tag:string,l:number,r:number,b:number,t:number,m:Ink,d:number,c:number)=>{
  const width=(r-l)/c,pad=c>1?.055:0;
  for(let i=0;i<c;i++){
   const a=l+i*width,v=a+width,ink:Ink=(i*2+tag.length)%7===3&&m==="glass2"?"glass":m;
   row(tag+".pane-"+i,"mintTowerGlazing",ink,a,v-pad,b,t,d);
   if(pad)row(tag+".divider-"+i,"mintTowerWhiteFrame","frame",v-pad,v,b,t,d+.015);
   count++;
  }
 };
 const leftWin=l+W*.095,rightWin=r-W*.16,ww=.72;
 let last=base;
 for(let j=0;j<floors;j++){
  const y=base+j*step,lo=y+step*(far?.45:.365),hi=y+step*(far?.66:.827),tag="stair-"+j;
  mint(tag+".apron",l,r,last,lo);
  mint(tag+".left",l,leftWin-ww*.5,lo,hi);
  mint(tag+".in-between",leftWin+ww*.5,rightWin-ww*.5,lo,hi);
  mint(tag+".right",rightWin+ww*.5,r,lo,hi);
  glass(tag+".left-window",leftWin-ww*.5,leftWin+ww*.5,lo,hi,"glass2",-.032,1);
  glass(tag+".right-window",rightWin-ww*.5,rightWin+ww*.5,lo,hi,"glass2",-.032,1);
  last=hi;
 }
 mint("mint-top",l,r,last,top);
 for(const [lo,hi,kind,lights] of [[0,.126,"window",1],[.126,.338,"loggia",6],[.677,.889,"loggia",6],[.889,1,"window",1]] as const){
  const a=L*lo,b=L*hi,W=b-a,wide=kind==="loggia",pad=wide?.115:Math.max(.15,(W-1.42)*.5),p=a+pad,q=b-pad,tag="outer-"+lo;
  const stock:Ink=wide?"baseGray":"chalk",label=wide?"mintTowerSilverApron":"mintTowerWhitePier";
  row(tag+".left",label,stock,a,p,base,top);
  row(tag+".right",label,stock,q,b,base,top);
  let y0=base;
  for(let j=0;j<floors;j++){
   const y=base+j*step,lo=y+step*.365,hi=y+step*(far?.67:wide?.86:.79),k=tag+".row-"+j;
   row(k+".apron",label,stock,p,q,y0,lo);
   glass(k,p,q,lo,hi,"glass2",-.029,high?(wide?lights:2):1);
   if(!far)row(k+".sill","mintTowerWindowSill","sill",p,q,lo,lo+.050,-.016);
   y0=hi;
  }
  row(tag+".top",label,stock,p,q,y0,top);
  row(tag+".ground","mintTowerSlatyBase","seamConcrete",a,b,0,base);
 }
 row("roof-edge","sourceRoofEdge","roof",0,L,top,w.top);
 row("center-base","mintTowerCenterBase","panelConcrete",l,r,0,.24);
 row("center-header","mintTowerCanopyHeader","weatheredTealRoof",l,r,2.77,base);
 glass("base-glazing",l,r,.24,2.77,"smokeGlass",-.024,far?1:high?7:4);
 if(!far){
  const u=(l+r)*.5,t:XZ=[tx,tz],v=1.04;
  s.box(pre+".vestibule-cap","mintTowerTealVestibule","weatheredTealRoof",at(u,2.96,v*.5),t,n,W+.28,.29,v);
  s.box(pre+".vestibule-sill","mintTowerConcreteSill","sill",at(u,.068,v*.5),t,n,W+.16,.135,v);
  for(const [i,a] of [l,r].entries()){
   s.box(pre+".vestibule-return-"+i,"mintTowerTealVestibule","weatheredTealRoof",at(a,1.49,v*.5),t,n,.16,2.91,v);
  }
  glass("outer-vestibule-glazing",l+.095,r-.095,.244,2.77,"smokeGlass",v-.067,high?7:4);
 }
 return {windowCount:count,schematicEntrances:0};
}
