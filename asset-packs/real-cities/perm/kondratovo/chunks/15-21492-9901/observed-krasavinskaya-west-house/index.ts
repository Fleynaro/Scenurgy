import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import type {ObservedFacadeWall} from "../yablokova-housing-strip/shkolnaya-observed-facades";

const court="2026-09-15:1408503324_648880550_23_1788406889";
const portico="2026-09-15:1408500023_648882914_23_1788406674";
const street="2025-09-15:1408500241_648877785_23_1758789873";
type Interval=readonly [number,number,Ink,string];
type XSpan=readonly [number,number];
type Profile={
 lengthM:number; bays:readonly XSpan[]; pairs:readonly XSpan[]; ochre:readonly XSpan[];
 source:readonly string[]; end?:true;
};

/** Covered portions and door markings are deliberately independent: a
 * panorama suggests the cladding layout, only signed MapToGame anchors
 * permit a door leaf. All fractions are local to the same original plane. */
export const krasavinskayaWestHouseProfiles:Readonly<Record<string,Profile>>={
 "1562720968.p0.f1.0.1":{lengthM:26.466,
  bays:[[.07,.23],[.46,.63],[.76,.92]],pairs:[[.28,.37],[.66,.72],[.94,.985]],
  ochre:[[.25,.44],[.64,.75],[.925,.995]],source:[court,portico]},
 "1562720968.p0.f1.0.2":{lengthM:11.999,
  bays:[],pairs:[],ochre:[[.07,.96]],source:[court],end:true},
 "1562720968.p0.f1.1.3":{lengthM:63.379,
  bays:[[.043,.164],[.222,.347],[.405,.512],[.585,.722],[.790,.881]],
  pairs:[[.012,.037],[.174,.207],[.362,.397],[.527,.570],[.744,.775],[.903,.938],[.952,.981]],
  ochre:[[.008,.031],[.172,.214],[.358,.404],[.516,.583],[.732,.785],[.893,.993]],source:[court,street]},
 "1562720968.p0.f1.2.1":{lengthM:8.078,
  bays:[[.12,.62]],pairs:[[.73,.91]],ochre:[[.66,.96]],source:[court]},
};

/** Replaces, never overlays, the original visible panel block. The archive's
 * counterclockwise wall runs point into this wing; invert their stored normal
 * on these verified courtyard-facing runs. The reverse side is not redrawn. */
export function drawKrasavinskayaWestHouse(s:Survey,w:ObservedFacadeWall){
 const cfg=krasavinskayaWestHouseProfiles[w.key];
 if(!cfg||s.lod==="far"||s.wholeDistrictPreview)return undefined;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz);
 if(Math.abs(L-cfg.lengthM)>.018||w.floor!==0||w.height!==27)return undefined;
 const normal:XYZ=[-w.outward[0],0,-w.outward[1]];
 const p=(u:number,y:number):XYZ=>[w.a[0]+u*dx/L,y,w.a[1]+u*dz/L];
 let piece=0,windows=0;
 function tile(a:number,b:number,y:number,Y:number,m:Ink,kind:string){
  if(b-a<1e-5||Y-y<1e-5)return;
  s.quad(w.id+".westCourt."+kind+"."+piece++,kind,m,p(a,y),p(b,y),p(b,Y),p(a,Y),normal);
 }
 // Foreground intervals and substrate ranges remain disjoint. Clipping by
 // exact interval endpoints keeps the area independent of LOD.
 function row(y:number,Y:number,base:Ink,int:readonly Interval[]=[],ochre:readonly XSpan[]=[]){
  const stops=[0,L,...int.flatMap(q=>[q[0],q[1]]),...ochre.flatMap(q=>[q[0]*L,q[1]*L])]
   .map(t=>Math.max(0,Math.min(L,t))).sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){
   const a=stops[i-1]!,b=stops[i]!,u=(a+b)*.5,v=int.find(q=>u>=q[0]&&u<=q[1]);
   if(v)tile(a,b,y,Y,v[2],v[3]);
   else{
    const upper=ochre.some(q=>u>=q[0]*L&&u<=q[1]*L);
    tile(a,b,y,Y,upper?"mustardPanel":base,upper?"westCourtyardOchre":"westCourtyardPanel");
   }
  }
 }
 const plinth=.58,stem=2.92;
 const sourceEntries=w.entries.filter((u,i,a)=>u>.65&&u<L-.65&&a.slice(0,i).every(v=>Math.abs(v-u)>2.10));
 if(cfg.end){
   // The steep source photo confirms the ochre/coral attic block, but not
   // the entire mural. Keep only the broad observed colour; omit lettering
   // and the unresolvable figure. This plane has no evidence for windows.
   row(0,plinth,"civicFoundation");
   for(let j=0;j<9;j++){
    const y=plinth+j*stem,Y=Math.min(26.69,y+stem),top=j>=5;
    const coral:Interval[]=top?[[.09*L,.36*L,"salmonPanel","partialOchreEndMural"]]:[];
    row(y,Y-.021,"baseGray",coral,top?cfg.ochre:[]);
    row(Y-.021,Y,"seamConcrete",[],top?cfg.ochre:[]);
   }
   row(26.69,27,"sill");
   return {windows:0,entrances:0,observed:1};
 }
 const near=s.lod==="near";
 const openings:Interval[]=sourceEntries.flatMap(u=>[
  [Math.max(0,u-.85),u-.67,"frame","signedCourtyardEntryFrame"],[u-.67,u+.67,"glass2","signedCourtyardEntry"],[u+.67,Math.min(L,u+.85),"frame","signedCourtyardEntryFrame"],
 ]);
 row(0,plinth,"civicFoundation",openings);
 for(let j=0;j<9;j++){
  const y=plinth+j*stem,Y=Math.min(26.69,y+stem),top=j>=5,ochre=top?cfg.ochre:[];
  const eligible=(q:XSpan)=>j!==0||!sourceEntries.some(u=>q[0]*L<u+1.23&&q[1]*L>u-1.23);
  const bays=cfg.bays.filter(eligible),pairs=cfg.pairs.filter(eligible);
  const skirts:Interval[]=bays.map(([a,b])=>[a*L,b*L,"baseGray","courtyardSilverSkirt"]);
  const glazed:Interval[]=[];
  for(const [a,b] of [...bays,...pairs]){
   const A=a*L,B=b*L,balcony=bays.some(v=>v[0]===a),n=near?(balcony?Math.max(3,Math.min(7,Math.round((B-A)/.85))):2):2,d=(B-A)/n,bar=near?.049:.072;
   if(d<bar*2)continue;
   windows++;
   for(let i=0;i<n;i++){
    const u=A+i*d,U=u+d;
    glazed.push([u,u+bar,"frame","courtyardWhiteFrame"],
     [u+bar,U-bar,(i+j)%7===0?"glass3":(i+j)%5===0?"curtain":"glass",balcony?"courtyardSilverLoggiaGlass":"courtyardPairedWindow"],
     [U-bar,U,"frame","courtyardWhiteFrame"]);
   }
  }
  row(y,y+.83,"chalk",j===0?[...openings,...skirts]:skirts,ochre);
  if(j===0){
   row(y+.83,2.38,"chalk",[...openings,...glazed],ochre);
   row(2.38,y+2.32,"chalk",glazed,ochre);
  }else row(y+.83,y+2.32,"chalk",glazed,ochre);
  row(y+2.32,Y-.022,"chalk",skirts,ochre);
  row(Y-.022,Y,"sill",[],ochre);
 }
 row(26.69,27,"sill");
 return {windows,entrances:sourceEntries.length,observed:1};
}
