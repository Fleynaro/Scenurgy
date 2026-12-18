import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import type {ObservedFacadeWall} from "../yablokova-housing-strip/shkolnaya-observed-facades";

type Span=readonly [number,number];
type Piece=readonly [number,number,Ink,string];
type Layer={
 direction:Span; full:readonly Span[]; attic:readonly Span[]; pairs:readonly Span[]; upper:readonly Span[];
 refs:readonly string[]; blankEnd?:true;
};
const date25="2025-09-15:";
const date26="2026-09-15:";
export const krasavinskayaEastHouseProfiles:Readonly<Record<string,Layer>>={
 "1562720972.p0.f0.0.1":{direction:[10.82686,8.25306],full:[],attic:[],pairs:[],upper:[[0,1]],blankEnd:true,
  refs:[date25+"1408501584_648888365_23_1758789586",date25+"1408499585_648885916_23_1758789581"]},
 "1562720972.p0.f0.4.1":{direction:[9.83501,7.61825],full:[],attic:[],pairs:[],upper:[[0,1]],blankEnd:true,
  refs:[date25+"1408513675_648878391_23_1758789684"]},
 "1562720972.p0.f0.5.1":{direction:[15.91096,-19.98715],full:[[.025,.435]],attic:[[.47,.655],[.82,.982]],
  pairs:[[.49,.56],[.62,.685],[.727,.80]],upper:[[.65,.825]],
  refs:[date25+"1408515500_648880851_23_1758789679",date26+"1408515973_648882803_23_1788406286"]},
 "1562720972.p0.f0.7.1":{direction:[-12.73661,16.18076],full:[[.022,.407],[.568,.979]],attic:[],
  pairs:[[.448,.532]],upper:[[.42,.563]],
  refs:[date25+"1408503540_648890847_23_1758789591",date25+"1408505318_648893037_23_1758789596"]},
};

/** Existing 21m envelope, with a plane-constrained family of paired windows
 * and wide silver glazing. The only depth is a small inward reveal at Near;
 * nothing extends past the footprint or touches the archived corner/roof. */
export function drawKrasavinskayaEastHouse(s:Survey,w:ObservedFacadeWall){
 const cfg=krasavinskayaEastHouseProfiles[w.key];
 if(!cfg||s.lod==="far"||s.wholeDistrictPreview||w.floor!==0||w.height!==21)return undefined;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz);
 if(Math.abs(dx-cfg.direction[0])>.001||Math.abs(dz-cfg.direction[1])>.001)return undefined;
 const n:XYZ=[w.outward[0],0,w.outward[1]],t:XYZ=[dx/L,0,dz/L],away:XYZ=[-t[0],0,-t[2]];
 const p=(u:number,y:number,inside=0):XYZ=>[w.a[0]+u*t[0]-n[0]*inside,y,w.a[1]+u*t[2]-n[2]*inside];
 const near=s.lod==="near";
 let serial=0,windows=0;
 function tile(a:number,b:number,y:number,Y:number,m:Ink,kind:string){
  if(b-a<1e-5||Y-y<1e-5)return;
  const id=w.id+".eastCourt."+kind+"."+serial++,glass=kind==="eastHouseGlazedPair"||kind==="eastHouseGlazedLoggia";
  const inset=glass&&near?(kind==="eastHouseGlazedPair"?.104:.061):0;
  s.quad(id,kind,m,p(a,y,inset),p(b,y,inset),p(b,Y,inset),p(a,Y,inset),n);
  if(inset){
   s.quad(id+".reveal.left","eastHouseInnerReveal","sill",p(a,y),p(a,y,inset),p(a,Y,inset),p(a,Y),t);
   s.quad(id+".reveal.right","eastHouseInnerReveal","sill",p(b,y),p(b,y,inset),p(b,Y,inset),p(b,Y),away);
   s.quad(id+".reveal.base","eastHouseInnerReveal","frame",p(a,y),p(b,y),p(b,y,inset),p(a,y,inset),[0,1,0]);
   s.quad(id+".reveal.top","eastHouseInnerReveal","seamConcrete",p(a,Y),p(b,Y),p(b,Y,inset),p(a,Y,inset),[0,-1,0]);
  }
 }
 function row(y:number,Y:number,base:Ink,pieces:readonly Piece[]=[],ochre:readonly Span[]=[]){
  const stops=[0,L,...pieces.flatMap(q=>[q[0],q[1]]),...ochre.flatMap(q=>[q[0]*L,q[1]*L])]
   .map(t=>Math.max(0,Math.min(L,t))).sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){
   const a=stops[i-1]!,b=stops[i]!,u=(a+b)*.5,v=pieces.find(q=>u>=q[0]&&u<=q[1]);
   if(v)tile(a,b,y,Y,v[2],v[3]);
   else{
    const top=ochre.some(q=>u>=q[0]*L&&u<=q[1]*L);
    tile(a,b,y,Y,top?"civicApricot":base,top?"eastHouseOchre":"eastHouseField");
   }
  }
 }
 const porch=w.entries.filter((u,i,a)=>u>.65&&u<L-.65&&a.slice(0,i).every(v=>Math.abs(v-u)>2.10));
 const entries:Piece[]=porch.map(u=>[Math.max(.09,u-.67),Math.min(L-.09,u+.67),"glass2","eastHouseSignedLeaf"]);
 const plinth=.62,step=2.86,header=20.64;
 row(0,plinth,"civicFoundation",cfg.blankEnd?[]:entries);
 for(let j=0;j<7;j++){
   const y=plinth+j*step,Y=Math.min(header,y+step),top=j===5||j===6,ochre=top?cfg.upper:[];
   if(cfg.blankEnd){
    row(y,Y-.021,"baseGray",[],ochre);
    row(Y-.021,Y,"seamConcrete",[],ochre);
    continue;
   }
   const allowed=(q:Span)=>j!==0||!porch.some(u=>q[0]*L<u+1.05&&q[1]*L>u-1.05);
   const balconies=[...cfg.full,...(top?cfg.attic:[])].filter(allowed);
   const pairs=cfg.pairs.filter(q=>allowed(q)&&!balconies.some(p=>Math.min(p[1],q[1])-Math.max(p[0],q[0])>0));
   const skirts:Piece[]=balconies.map(([a,b])=>[a*L,b*L,"baseGray","eastHouseSilverCladding"]);
   const panes:Piece[]=[];
   for(const q of [...balconies,...pairs]){
    const a=q[0]*L,b=q[1]*L,balcony=balconies.includes(q);
    const count=near?(balcony?Math.max(4,Math.min(11,Math.floor((b-a)/.86))):2):2,d=(b-a)/count,bar=near?.052:.071;
    if(d<=2*bar)continue;
    windows++;
    for(let i=0;i<count;i++){
     const u=a+i*d,U=u+d;
     panes.push([u,u+bar,"frame","eastHouseMullion"],[u+bar,U-bar,(i+j)%6===1?"glass3":(i+j)%5===0?"curtain":"glass",balcony?"eastHouseGlazedLoggia":"eastHouseGlazedPair"],[U-bar,U,"frame","eastHouseMullion"]);
    }
   }
   row(y,y+.88,"chalk",j===0?[...entries,...skirts]:skirts,ochre);
   if(j===0){
    row(y+.88,2.38,"chalk",[...entries,...panes],ochre);
    row(2.38,y+2.31,"chalk",panes,ochre);
   }else row(y+.88,y+2.31,"chalk",panes,ochre);
   row(y+2.31,Y-.021,"chalk",skirts,ochre);
   row(Y-.021,Y,"sill",[],ochre);
 }
 row(header,21,"sill");
 return {windows,entrances:cfg.blankEnd?0:porch.length,observed:1};
}
