import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {measuredFoliage} from "../../../../../construction/foliage-envelope";
import layout from "./surface.generated.json";
import source from "./source.json";

export const sadovoeFourEasternPlaySource=source, sadovoeFourEasternPlayLayout=layout;
export const sadovoeFourEasternPlayCell=source.cell;
const stem="kondratovo.sadovoe4.eastPlay.",up:XYZ=[0,1,0];
const to=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const at=(p:readonly number[],y:number):XYZ=>[p[0]!,y,p[1]!];
const teal:Ink="weatheredTealRoof",blue:Ink="roofCyan",orange:Ink="storeOrange";
const rod=(s:Survey,k:string,part:string,a:XYZ,b:XYZ,r:number,ink:Ink)=>
 s.rod(stem+k,part,ink,a,b,r,r,s.lod==="near"?7:5);

function eastRail(s:Survey){
 // This observed low rail is a boundary only on the lane side. No barrier
 // or parking change is inferred in the unsighted corners of the yard.
 let panels=0;
 for(let i=1;i<source.rail.length;i++){
  const a=to(source.rail[i-1]!),b=to(source.rail[i]!),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const count=Math.ceil(len/1.94),sides=s.lod==="near"?9:5;
  const P=(u:number,y:number):XYZ=>[a[0]+(b[0]-a[0])*u,y,a[1]+(b[1]-a[1])*u];
  for(let j=0;j<count;j++){
   const left=j/count,right=(j+1)/count,h=.56+.012*Math.sin(2.4*(panels+1)),k="rail."+panels,
    ink:Ink=panels%4===2?"roofCyan":teal;
   rod(s,k+".stile","originalLowLaneSideRailing",P(left,.011),P(left,h+.022),.025,ink);
   rod(s,k+".top","originalLowLaneSideRailing",P(left,h),P(right,h),.017,ink);
   if(s.lod!=="far"){
    rod(s,k+".base","originalLowLaneSideRailing",P(left,.132),P(right,.132),.012,ink);
    let p=P(left+.1*(right-left),.137);
    for(let q=1;q<=sides;q++){
     const v=q/sides, end=P(left+(.1+.8*v)*(right-left),.137+.285*Math.sin(v*Math.PI));
     rod(s,k+".arch"+q,"curvedMintRailingFill",p,end,.009,ink);p=end;
    }
   }
   panels++;
  }
  if(i===source.rail.length-1)
   rod(s,"rail.final","originalLowLaneSideRailing",P(1,.011),P(1,.573),.025,teal);
 }
 return panels;
}

function fixtures(s:Survey,only:typeof source.fixtures[number]){
 const a=only.yawDeg*Math.PI/180,u:XZ=[Math.cos(a),Math.sin(a)],v:XZ=[-u[1],u[0]],f=to(only.at);
 const P=(x:number,y:number,n:number):XYZ=>[f[0]+x*u[0]+n*v[0],y,f[1]+x*u[1]+n*v[1]];
 const k=only.kind+".";
 const post=(part:string,x:XYZ,y:XYZ,paint:Ink,r=.028)=>rod(s,k+part,part,x,y,r,paint);
 const box=(part:string,x:number,y:number,n:number,wide:number,h:number,de:number,ink:Ink)=>
  s.box(stem+k+part,part,ink,P(x,y,n),u,v,wide,h,de);
 if(only.kind==="basketball"){
  post("witnessedHoopStandard",P(-.72,.012,0),P(-.72,2.38,0),blue,.063);
  post("witnessedHoopOverhang",P(-.72,2.38,0),P(.105,2.96,0),blue,.051);
  post("witnessedHoopBrace",P(-.70,2.15,0),P(-.08,2.71,0),teal,.027);
  box("observedRustOrangeBackboard",.10,3.124,0,.057,.857,1.173,orange);
  for(const n of [-.54,.54])box("oldBackboardRim",.136,3.129,n,.017,.813,.035,"terra");
  for(const y of [2.77,3.477])box("oldBackboardRim",.137,y,0,.016,.028,1.094,"terra");
  // The old board has a faint square. No textual texture and no assumed
  // net where one cannot be distinguished on the stored pictures.
  if(s.lod!=="far"){
   for(const y of [2.92,3.22])box("wornHoopTarget",.140,y,0,.012,.023,.47,"roadPaintFadedWhite");
   for(const n of [-.223,.223])box("wornHoopTarget",.140,3.07,n,.012,.30,.022,"roadPaintFadedWhite");
  }
  const m=s.lod==="near"?16:10;
  const ring=(q:number)=>{const a=q/m*Math.PI*2;return P(.411+.197*Math.cos(a),2.965,.197*Math.sin(a));};
  post("basketBrace",P(.132,2.953,0),ring(m/2),"terra",.020);
  for(let i=1;i<=m;i++)post("oldSteelBasketRim",ring(i-1),ring(i),"terra",.010);
 }else{
  // Rail exercise/climb frame. The unobstructed painted tubes are known;
  // no swings, hanging chain, deck or slide can be read here.
  const posts:readonly [number,number,number,Ink][]=[
   [-1.04,-.43,2.18,blue],[1.04,-.43,2.18,blue],[-1.04,.43,2.18,blue],[1.04,.43,2.18,blue],
  ];
  for(const [j,[x,z,h,ink]] of posts.entries())
   post("paintedClimbStandard"+j,P(x,.013,z),P(x,h,z),ink,.034);
  for(const z of [-.43,.43])post("sandyCourtFrameTop",P(-1.04,2.147,z),P(1.04,2.147,z),orange,.028);
  for(const x of [-1.04,1.04]){
   if(s.lod!=="far")for(let j=1;j<=6;j++)
     post("observedClimbingLadderRung",P(x,.14+j*.264,-.425),P(x,.14+j*.264,.425),j>4?blue:orange,.020);
   post("observedFrameEndRung",P(x,2.138,-.43),P(x,2.138,.43),orange,.024);
  }
  const n=s.lod==="near"?7:s.lod==="mid"?5:3;
  for(let j=1;j<=n;j++){
   const x=-1.05+2.10*j/(n+1);
   post("overheadFrameRung",P(x,2.146,-.428),P(x,2.146,.428),j%3===0?teal:orange,.019);
  }
 }
}
const rand=(k:number)=>{const a=Math.sin(k*57.5805+23.217)*28259.588;return a-Math.floor(a)};
const mix=(a:XYZ,b:XYZ,u:number):XYZ=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
/** Near foliage shows real branches and open sky between sprays, instead of
 * solid dark lobes where the public view crosses very close to the railing. */
function nearTree(s:Survey,f:typeof source.trees[number],i:number){
 const [e,n]=to(f.at),brush=f.form==="brush",h=f.h,w=f.w,salt=29+i*613;
 const stemAt=(u:number):XYZ=>[e+w*.12*u*u,.015+(h*.83-.015)*u,n+w*.078*u];
 for(let k=1;k<=5;k++){
  const j=k/5,pre=(k-1)/5,r=f.stem;
  s.rod(stem+"t"+i+".trunk","witnessedYardPlantStem","bark",stemAt(pre),stemAt(j),r*(1-.79*pre),r*(1-.79*j),7);
 }
 for(let k=0;k<(brush?15:19);k++){
  const j=(k+.65)/(brush?15:19),k0=salt+k*41,ang=2.39996323*k+.30*i,
   at=stemAt(brush?.06+.78*j:.26+.69*j);
  const reach=w*(.46+.47*rand(k0))*Math.sin(Math.PI*(.17+.77*j))+.15*w;
  const tip:XYZ=[at[0]+Math.cos(ang)*reach,Math.min(h*.94,at[1]+h*(.15+.09*rand(k0+1))),at[2]+Math.sin(ang)*reach];
  s.rod(stem+"t"+i+".limb","yardDeciduousLimb","bark",at,tip,f.stem*.27,f.stem*.064,5);
  for(let m=0;m<8;m++){
   const k1=k0+m*137,p=mix(at,tip,.24+.73*(m+.2*rand(k1))/8),az=ang+((-1)**m)*(.46+1.12*rand(k1+6)),
    d=w*(.21+.18*rand(k1+7)),q:XYZ=[p[0]+d*Math.cos(az),
      Math.min(h-.11,p[1]+h*(.036+.071*rand(k1+8))),p[2]+d*Math.sin(az)];
   s.rod(stem+"t"+i+".twig","yardDeciduousTwig","bark",p,q,.007,.0022,3);
   for(let leaf=1;leaf<=8;leaf++){
    const k2=k1+leaf*8,a=mix(p,q,(leaf-.42)/8);
    for(const dir of [-1,1]){
     const psi=az+dir*(.60+.77*rand(k2+dir)),dx=Math.cos(psi),dz=Math.sin(psi),
      length=.088+rand(k2+dir*11)*.082+w*.044,side=.038+.020*rand(k2+7),
      tilt=.068*(rand(k2+18)-.19),v:XYZ=[a[0]+dx*length,a[1]+tilt,a[2]+dz*length],
      l:XYZ=[a[0]+dx*length*.53-dz*side,a[1]+tilt*.27+.009,a[2]+dz*length*.53+dx*side],
      r:XYZ=[a[0]+dx*length*.52+dz*side,a[1]+tilt*.73-.011,a[2]+dz*length*.52-dx*side];
     const col:Ink=rand(k2+93)>.49?"canopyOlive":rand(k2+3)>.32?"canopyLeafTip":"canopyFadedOchre";
     // Each blade is real sparse geometry, not an alpha photocard or a
     // baked blob shadow. Tilt gives the radial sprays different normals.
     s.tri(stem+"t"+i+".leaf","yardDeciduousLeaf",col,a,l,v,[.1,1,.08]);
     s.tri(stem+"t"+i+".leaf","yardDeciduousLeaf",col,a,v,r,[.1,1,.08]);
    }
   }
  }
 }
}
function tree(s:Survey,f:typeof source.trees[number],i:number){
 const [e,n]=to(f.at),b=f.form==="brush",h=f.h,w=f.w,k="crown."+i;
 if(s.lod==="near"){nearTree(s,f,i);return;}
 rod(s,k+".trunk","witnessedYardPlantStem",[e,.011,n],[e+w*.06,h*.75,n+w*.055],f.stem,"bark");
 const l=b?.07:h*.25;
 measuredFoliage(s,stem+k,[[e-w*.82,n-.14,w*.21,h*.72,l],[e-w*.53,n+.12,w*.57,h*.88,l],
  [e+.04,n+.27,w*.82,h,l+.12],[e+w*.57,n+.05,w*.61,h*.90,l+.14],[e+w*.85,n-.13,w*.29,h*.76,l+.19]],
  i%2===0?"warm":"cool");
}
export function drawSadovoeFourEasternPlayCourt(s:Survey,cell?:string){
 const proof={sadovoeFourPlayEarthTriangles:0,sadovoeFourPlayBedTriangles:0,sadovoeFourPlayFixtures:0,sadovoeFourPlayRailPanels:0,
              sadovoeFourPlayPlantMasses:0};
 if(cell && cell!==source.cell)return proof;
 for(const kind of ["ground","beds"] as const){
  const y=kind==="beds"?.026:.024,ink:Ink=kind==="beds"?"roadsideTurf":"vergeDirtTread";
  for(const [a,b,c] of layout.surfaces[kind]){
   if(!a||!b||!c)throw Error("Invalid documented courtyard triangle");
   s.tri(stem+"tread."+kind,kind==="beds"?"observedPlantingBed":"photoFittedWornSportsEarth",ink,at(a,y),at(b,y),at(c,y),up);
   if(kind==="beds")proof.sadovoeFourPlayBedTriangles++;
   else proof.sadovoeFourPlayEarthTriangles++;
  }
 }
 proof.sadovoeFourPlayRailPanels=eastRail(s);
 for(const f of source.fixtures){fixtures(s,f);proof.sadovoeFourPlayFixtures++;}
 for(const [i,t] of source.trees.entries()){tree(s,t,i);proof.sadovoeFourPlayPlantMasses++;}
 return proof;
}
