import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={a:XZ;b:XZ;n:XZ;h:number};
type Entrance={id:string;u:number;at:XZ};
type UV=readonly [number,number];
type Rect=readonly [number,number,number,number];
export const shkolnayaPaintedEntries={
 owner:"4622394714",part:"4622394714",tile:"15/21492/9901",record:1313,edge:2,
 lengthM:75.78374,heightM:27,bearing:322.29781,firstUsableRank:2,
 primary:"1408522563_648879267_23_1758789971",
 confirmation:"1408524979_648877346_23_1758789966",
 entries:["617881","617882","617883"],
} as const;

// Broad leaf-like spiral and staggered single cells, not a row of floating
// hex stamps. The solid rows and one thin stair glazing column authenticate
// each shaft independently of the adjacent light-grey panel widths.
const motifs:readonly (readonly [number,number,number,number,Ink])[]=[
 [.17,.12,.17,.052,"yablokovaMuralGold"],[.29,.19,.16,.036,"mustardPanel"],[.62,.236,.13,.033,"mustardPanel"],
 [.20,.246,.14,.030,"yablokovaMuralGold"],[.23,.37,.31,.069,"yablokovaMuralGold"],
 [.09,.55,.13,.038,"mustardPanel"],[.25,.567,.156,.044,"yablokovaMuralGold"],
 [.407,.602,.16,.046,"yablokovaMuralGold"],[.53,.653,.17,.043,"mustardPanel"],
 [.69,.712,.16,.047,"yablokovaMuralGold"],[.26,.68,.197,.047,"yablokovaMuralGold"],
 [.31,.761,.17,.046,"mustardPanel"],[.44,.817,.17,.045,"yablokovaMuralGold"],
 [.66,.857,.17,.061,"yablokovaMuralGold"],[.20,.95,.30,.087,"mustardPanel"],
 [.56,.956,.26,.095,"yablokovaMuralGold"],[.82,.96,.20,.070,"mustardPanel"],
];

const clip=(poly:readonly UV[],r:Rect)=>{
 let p=[...poly];
 for(const [axis,value,sign] of [[0,r[0],1],[0,r[1],-1],[1,r[2],1],[1,r[3],-1]] as const){
  const q:UV[]=[];
  for(const [i,a] of p.entries()){
   const b=p[(i+1)%p.length]!,x=(a[axis]-value)*sign,y=(b[axis]-value)*sign;
   if(x>=0)q.push(a);
   if((x>=0)!==(y>=0)){
    const c=x/(x-y);
    q.push([a[0]+c*(b[0]-a[0]),a[1]+c*(b[1]-a[1])]);
   }
  }
  p=q;
 }
 return p;
};

export function drawShkolnayaPaintedEntryFace(s:Survey,owner:string,part:string,face:string,w:Wall,points:readonly Entrance[]){
 const e=shkolnayaPaintedEntries;
 if(owner!==e.owner||part!==e.part||!face.endsWith(".facade."+e.edge)||w.h!==e.heightM)return false;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.n;
 const bearing=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-e.lengthM)>.025||Math.abs(bearing-e.bearing)>.12)return false;
 const t:XZ=[dx/L,dz/L],normal:XYZ=[n[0],0,n[1]],pre=face+".paintedEntries";
 const p=(u:number,y:number,d=0):XYZ=>[w.a[0]+t[0]*u+n[0]*d,y,w.a[1]+t[1]*u+n[1]*d];
 const far=s.lod==="far"||s.baseFacadeLod==="far",near=s.lod==="near"&&s.baseFacadeLod==="near";
 const slots=[...points].sort((a,b)=>a.u-b.u);
 if(slots.length!==3||!e.entries.every((id,i)=>slots[i]!.id===id))return false;
 const row=(id:string,label:string,ink:Ink,l:number,r:number,b:number,h:number,d=0)=>{
  if(Math.min(r-l,h-b)<.002)return;
  s.quad(pre+"."+id,label,ink,p(l,b,d),p(r,b,d),p(r,h,d),p(l,h,d),normal);
 };
 const base=.62,top=w.h-.19,rows=far?4:9,step=(top-base)/rows;
 const elevations=Array.from({length:rows},(_,j)=>{
  const y=base+j*step;
  return [y+step*(far?.45:.365),y+step*(far?.67:.773)] as const;
 });
 const window=(id:string,label:string,l:number,r:number,b:number,h:number,lights:number,depth:number,variation:number)=>{
  row(id+".glass",label,variation%6===1?"glass":"glass3",l,r,b,h,depth);
  if(!far)row(id+".sill","paintedEntryWindowSill","sill",l,r,b,b+.044,depth+.011);
  if(!near)return;
  row(id+".head","paintedEntryWindowFrame","frame",l,r,h-.039,h,depth+.011);
  for(let i=1;i<lights;i++){
   const x=l+(r-l)*i/lights;
   row(id+".frame-"+i,"paintedEntryWindowFrame","frame",x-.022,x+.022,b+.044,h-.039,depth+.012);
  }
 };
 const jamb=(id:string,label:string,ink:Ink,l:number,r:number,bot:number,hi:number)=>row(id,label,ink,l,r,bot,hi);

 // Three paint shafts follow the three independent archive entry anchors.
 // Widths are visually estimated; all original caps and location receipts survive.
 const widths=[6.38,7.23,6.70];
 const runs=slots.map((a,i)=>[a.u-widths[i]!/2,a.u+widths[i]!/2] as const);
 const layouts=[
  [["loggia",.61],["plain",.39]],
  [["loggia",.26],["plain",.133],["plain",.15],["plain",.156],["loggia",.301]],
  [["loggia",.29],["plain",.156],["plain",.138],["plain",.15],["loggia",.266]],
  [["loggia",.55],["plain",.45]],
 ] as const;
 for(const [i,layout] of layouts.entries()){
  const l=runs[i-1]?.[1]??0,r=runs[i]?.[0]??L;
  let u=l;
  for(const [j,[kind,f]] of layout.entries()){
   const v=j===layout.length-1?r:u+(r-l)*f,W=v-u,loggia=kind==="loggia";
   const margin=loggia?.22:Math.max(.18,(W-1.42)/2),a=u+margin,b=v-margin,id="wing-"+i+"."+j;
   const ink:Ink=loggia?"baseGray":"chalk",label=loggia?"paintedEntrySilverSpandrel":"paintedEntryPalePanel";
   jamb(id+".left",label,ink,u,a,base,top);jamb(id+".right",label,ink,b,v,base,top);
   let last=base;
   for(const [k,[y,h]] of elevations.entries()){
    row(id+".apron-"+k,label,ink,a,b,last,y);
    window(id+".window-"+k,loggia?"paintedEntryLoggiaGlazing":"paintedEntryCasement",a,b,y,h,loggia?Math.ceil((b-a)/.86):2,-.027,k+j);
    last=h;
   }
   row(id+".head-infill",label,ink,a,b,last,top);
   row(id+".base","paintedEntryDarkPlinth","civicFoundation",u,v,0,base);
   u=v;
  }
 }

 for(const [i,a] of slots.entries()){
  const [l,h]=runs[i]!,W=h-l,k="shaft-"+a.id,paintLo=2.57;
  const left=l+.10,right=h-.10,colL=l+W*.674,colR=l+W*.882;
  const boxes:Rect[]=[[left,colL,paintLo,top],[colR,right,paintLo,top]];
  let last=paintLo;
  for(const [j,[winLo,winHi]] of elevations.entries()){
   if(winLo<paintLo+.10)continue;
   const b=winLo+(winHi-winLo)*.12,y=winHi-(winHi-winLo)*.09;
   boxes.push([colL,colR,last,b]);
   window(k+".stair-"+j,"paintedEntryStairWindow",colL,colR,b,y,2,-.021,j);
   last=y;
  }
  boxes.push([colL,colR,last,top]);
  for(const [j,b] of boxes.entries())row(k+".mint-"+j,"paintedEntryMintShaft","mint",...b);
  row(k+".panel-edge-left","paintedEntrySheetEdge","fadedZincRoof",l,left,paintLo,top);
  row(k+".panel-edge-right","paintedEntrySheetEdge","fadedZincRoof",right,h,paintLo,top);
  for(const [j,[u,v,ru,rv,ink]] of motifs.entries()){
   if(far&&rv<.044)continue;
   const x=l+W*(u+([.018,0,-.013][i]!*(j%3===0?1:-1))),y=top-(top-paintLo)*(v+[.016,0,-.012][i]!);
   const hex=Array.from({length:6},(_,s):UV=>[x+Math.cos(Math.PI*s/3)*ru*W,y+Math.sin(Math.PI*s/3)*rv*(top-paintLo)]);
   for(const b of boxes){
    const patch=clip(hex,b);
    for(let q=1;q<patch.length-1;q++){
     const [a,b,c]=[patch[0]!,patch[q]!,patch[q+1]!],area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
     if(area>1e-5){
      const offset=.002+ j*.00011;
      s.tri(pre+"."+k+".mural-"+j,"paintedEntryGoldMural",ink,p(a[0],a[1],offset),p(b[0],b[1],offset),p(c[0],c[1],offset),normal);
     }
    }
   }
  }
  const C=a.u,half=1.51,depth=1.46,threshold=.10,head=2.32+threshold;
  row(k+".base-left","paintedEntryDarkPlinth","civicFoundation",l,C-half,0,base);
  row(k+".base-right","paintedEntryDarkPlinth","civicFoundation",C+half,h,0,base);
  row(k+".infill-left","paintedEntryMintShaft","mint",l,C-half,base,paintLo);
  row(k+".infill-right","paintedEntryMintShaft","mint",C+half,h,base,paintLo);
  row(k+".opening","observedPortal","smokeGlass",C-half,C+half,threshold,threshold+2.01,-.015);
  row(k+".opening-sill","paintedEntryDarkPlinth","civicFoundation",C-half,C+half,0,threshold);
  row(k+".opening-head","paintedEntryMintShaft","mint",C-half,C+half,threshold+2.01,paintLo);
  if(s.lod==="far")continue;

  // Widen the witnessed fascia along the wall; keep the archived approach and original pad.
  // Glazed half and the adjacent clear leg are visible in both panorama angles.
  const key="kondratovo.shkolnaya-east.seam.entry."+a.id,coverHalf=W/2+.24;
  s.box(key+".canopy","entryCanopy","weatheredTealRoof",p(C,head,depth*.5),t,n,coverHalf*2,.25,depth);
  s.box(key+".platform","entryPlatform","panelConcrete",p(C,threshold*.5,depth*.53),t,n,half*2+.24,threshold,depth+.14);
  for(const sign of [-1,1]){
   const m=C+sign*(coverHalf-.11);
   s.box(key+".post."+sign,"canopyPost","zinc",p(m,threshold+1.06,depth-.08),t,n,.108,2.12,.105);
   s.box(key+".side."+sign,"vestibuleReturn","weatheredTealRoof",p(m,threshold+1.06,depth*.52),t,n,.12,2.12,depth*.87);
  }
  const from=C+.28,to=C+coverHalf-.18;
  // The door aperture remains at the surveyed centre; no second entrance or
  // new connection is inferred from this exterior enfilade.
  row(k+".front-glazing","paintedEntryVestibuleGlazing","smokeGlass",from,to,.17,head-.16,depth-.085);
  s.box(key+".sill", "paintedEntryVestibuleThreshold","panelConcrete",p((from+to)/2,.057,depth/2),t,n,to-from,.114,depth);
  row(k+".front-sill","paintedEntryVestibuleFrame","frame",from,to,.15,.198,depth-.07);
  row(k+".front-head","paintedEntryVestibuleFrame","frame",from,to,head-.19,head-.142,depth-.07);
  for(let j=0;j<=(near?4:2);j++){
   const x=from+(to-from)*j/(near?4:2);
   row(k+".front-frame-"+j,"paintedEntryVestibuleFrame","frame",x-.027,x+.027,.173,head-.16,depth-.064);
  }
  if(near)row(k+".front-transom","paintedEntryVestibuleFrame","frame",from,to,1.14,1.19,depth-.061);
 }
 row("roof-edge","sourceRoofEdge","roof",0,L,top,w.h);
 return true;
}
