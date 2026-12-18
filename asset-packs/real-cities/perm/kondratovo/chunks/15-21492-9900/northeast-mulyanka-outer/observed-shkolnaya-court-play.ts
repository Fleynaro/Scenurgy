import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

export const shkolnayaCourtPlay={
 tile:"15/21492/9901",landscape:"1701881",index:159,cell:"x11-z12",
 // Read-only original lawn polygon; ground still comes from the source bed.
 lawn:[[1116.21098,1216.84693],[1093.36918,1198.75357],[1093.05186,1198.75348],
  [1089.87765,1202.56042],[1090.19488,1202.87782],[1113.03667,1220.97115],
  [1113.35398,1220.97124],[1116.21089,1217.16424]] as readonly XZ[],
 sourceWalk:"2001402",
 views:["1408522742_648870916_23_1788413374","1408519188_648867629_23_1788412896"],
 pieces:{
  tower:{at:[1108.7,1214.05] as XZ,u:[-1.78,2.24],v:[-.82,.82]},
  cottage:{at:[1105.3,1211.60] as XZ,u:[-1.06,1.06],v:[-.83,.83]},
 },
} as const;
const ex: XZ=[.785,.619],nx:XZ=[-.619,.785],up:XYZ=[0,1,0],y=.018;
const pre="kondratovo.shkolnaya.court1701881";
type Piece=keyof typeof shkolnayaCourtPlay.pieces;
const dot=(at:XZ,u:number,v:number,h=0):XYZ=>[at[0]+u*ex[0]+v*nx[0],y+h,at[1]+u*ex[1]+v*nx[1]];
export function shkolnayaPlayCorners(name:Piece):readonly XZ[]{
 const {at,u,v}=shkolnayaCourtPlay.pieces[name];
 return u.flatMap(a=>v.map(b=>{const p=dot(at,a,b);return [p[0],p[2]] as XZ;}));
}
const corners=(["tower","cottage"] as const).flatMap(shkolnayaPlayCorners);
export const shkolnayaCourtPlayBounds=[Math.min(...corners.map(p=>p[0])),Math.min(...corners.map(p=>p[1])),
 Math.max(...corners.map(p=>p[0])),Math.max(...corners.map(p=>p[1]))] as const;

export function drawShkolnayaCourtPlay(d:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==shkolnayaCourtPlay.cell)return 0;
 const tier=d.baseFacadeLod,far=d.lod==="far"||tier==="far",high=d.lod==="near"&&tier==="near";
 const equipment=(name:Piece)=>{
  const at=shkolnayaCourtPlay.pieces[name].at,P=(u:number,v:number,h=0)=>dot(at,u,v,h);
  const K=pre+"."+name;
  const cub=(id:string,type:string,m:Ink,u:number,v:number,h:number,l:number,hh:number,ww:number)=>
   d.box(K+"."+id,type,m,P(u,v,h),ex,nx,l,hh,ww);
  const rod=(id:string,type:string,m:Ink,a:XYZ,b:XYZ,r:number)=>
   d.rod(K+"."+id,type,m,a,b,r,r,high?5:4);
  const panel=(id:string,type:string,m:Ink,a:XYZ,b:XYZ,c:XYZ,q:XYZ,n=up)=>
   d.quad(K+"."+id,type,m,a,b,c,q,n);
  const worn=(u:number,length:number,width:number)=>{
   // The photographed bare wear is local beneath the equipment; it is not
   // a new polygon of pavement and never reaches the adjacent footway.
   const outline=[[-.81,-.43],[.38,-.50],[.99,-.27],[1,.26],[.55,.48],[-.61,.44],[-1,.17],[-1,-.18]];
   for(const [i,p] of outline.entries()){
    const n=outline[(i+1)%outline.length]!;
    d.tri(K+".wear","observedPlaySoil","soil",P(u,0,.020),P(u+p[0]!*length/2,p[1]!*width,.020),P(u+n[0]!*length/2,n[1]!*width,.020),up);
   }
  };
  if(name==="tower"){
   worn(.09,3.8,1.4);
   const posts=[-.64,.64] as const,edge=.58;
   for(const a of posts)for(const b of [-edge,edge])
    cub("column."+a+"."+b,"yellowPlayColumn","mustardPanel",a,b,1.11,.095,2.22,.094);
   cub("deck","woodenPlayDeck","kondratovoFourSand",0,0,.94,1.51,.125,1.32);
   cub("roof-middle","playRoofFrame","weatheredGreenRoof",0,0,2.21,1.66,.08,1.54);
   for(const s of [-1,1]){
    panel("roof."+s,"turquoisePlayRoof","weatheredTealRoof",P(-.85,0,2.43),P(.85,0,2.43),P(.85,s*.76,2.20),P(-.85,s*.76,2.20));
    cub("deck-guard."+s,"colouredPlayGuard","blue",-.02,s*.605,1.27,1.27,.33,.072);
    rod("deck-rail."+s,"playSafetyRail","mustardPanel",P(-.64,s*.62,1.49),P(.64,s*.62,1.49),.029);
   }
   const slide=[[.66,1.02],[.89,.94],[1.24,.65],[1.59,.36],[1.90,.17],[2.19,.12]];
   for(let i=0;i<slide.length-1;i++){
    const [a,b]=slide[i]!,[c,h]=slide[i+1]!;
    panel("slide-pan."+i,"shapedPlaySlide","zinc",P(a!,-.235,b!),P(c!,-.235,h!),P(c!,.235,h!),P(a!,.235,b!));
    if(!far)for(const s of [-1,1])
     rod("slide-lip."+i+"."+s,"mutedPlaySlideEdge","mustardPanel",P(a!,s*.248,b!+.048),P(c!,s*.248,h!+.048),.026);
   }
   for(const b of [-.31,.31]){
    rod("ladder-edge."+b,"playLadder","kondratovoFourSand",P(-1.73,b,.04),P(-.64,b,1.05),.038);
    if(!far)rod("ladder-handrail."+b,"playSafetyRail","mustardPanel",P(-1.62,b,.42),P(-.66,b,1.42),.023);
   }
   if(!far)for(let i=1;i<=5;i++){
    const u=-1.73+1.09*i/5.;
    cub("step."+i,"playLadderRung","kondratovoFourSand",u,0,.04+1.01*i/5,.16,.06,.65);
   }
  }else{
   worn(0,1.81,1.24);
   for(const a of [-.70,.70])for(const b of [-.52,.52])
    cub("frame."+a+"."+b,"playCottagePost","darkBrick",a,b,.73,.081,1.46,.079);
   cub("floor","playCottageDeck","kondratovoFourSand",0,0,.15,1.48,.104,1.16);
   for(const b of [-1,1]){
    const v=b*.556;
    cub("lower."+b,"playCottageRosePanel","marketRoseFascia",0,v,.49,1.42,.66,.053);
    cub("upper."+b,"playCottageRosePanel","marketRoseFascia",0,v,1.34,1.42,.23,.053);
    cub("side-a."+b,"playCottageRosePanel","marketRoseFascia",-.57,v,1.01,.31,.47,.053);
    cub("side-b."+b,"playCottageRosePanel","marketRoseFascia",.57,v,1.01,.31,.47,.053);
    panel("roof."+b,"bluePlayCottageRoof","blue",P(-.89,0,1.76),P(.89,0,1.76),P(.89,.71*b,1.47),P(-.89,.71*b,1.47));
    if(!far)rod("eave."+b,"playCottageEave","weatheredTealRoof",P(-.88,b*.70,1.47),P(.88,b*.70,1.47),.028);
   }
   cub("rear","playCottageRear","marketRoseFascia",-.715,0,.63,.057,.83,1.10);
   if(high){
    cub("mini-threshold","playCottageThreshold","kondratovoFourSand",.86,0,.07,.29,.12,.69);
    rod("ridge","playCottageRidge","darkBlue",P(-.90,0,1.76),P(.90,0,1.76),.027);
   }
  }
 };
 equipment("tower");equipment("cottage");
 return 2;
}
