import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={p:XZ;q:XZ;n:XZ;top:number};
type Bay="loggia"|"stair";
export const mulyankaSoutheastEvidence={
 owner:"5170197746",height:48,storiesAboveBase:15,
 // These records are the two neighboring archive clips of one owner.
 // The technical closing edges (9900 face 11 / 9901 face 19) are not exterior elevations.
 elevations:[
  {tile:"15/21492/9901",index:1341,end:13,faces:[0,2,4,6,8,10,12]},
  {tile:"15/21492/9900",index:635,faces:[0,2,4,6,8,10,22]},
 ],
 panoramaKeys:[
  "1408530694_648875190_23_1758788881",
  "1408529584_648873674_23_1758788878",
  "1408528801_648872772_23_1788413652",
  "1408535164_648874509_23_1788417123",
 ],
} as const;
// Approximate southern bay rhythms in each actual signed exterior plane.
// The painted end uses a hand-fitted arrangement: much of the upper wall
// remains olive while the lower cluster grows toward the southeast corner.
const clusters:readonly (readonly [number,number,number,Ink])[]=[
 [.19,5.6,1.55,"faceGreen"],[.29,6.65,1.31,"yablokovaMuralGold"],[.68,6.9,1.88,"yablokovaMuralGold"],
 [.05,8.75,1.18,"yablokovaMuralGold"],[.18,9.3,.77,"faceGreen"],[.33,10.05,1.14,"mustardPanel"],
 [.34,12.25,2.38,"yablokovaMuralGold"],[.13,13.35,1.16,"faceGreen"],[.55,13.56,1.09,"yablokovaMuralGold"],
 [.25,15.1,.90,"faceGreen"],[.71,15.31,1.03,"yablokovaMuralGold"],[.40,16.9,2.06,"yablokovaMuralGold"],
 [.08,18.3,1.70,"yablokovaMuralGold"],[.28,19.01,1.03,"faceGreen"],[.44,20.37,.79,"mustardPanel"],
 [.24,22.07,1.31,"yablokovaMuralGold"],[.09,24.19,.87,"faceGreen"],[.35,25.25,.84,"faceGreen"],
 [.48,26.8,.74,"yablokovaMuralGold"],[.11,29.3,1.13,"yablokovaMuralGold"],
 [.28,30.18,.72,"faceGreen"],[.14,31.48,.63,"yablokovaMuralGold"],[.26,36.78,1.18,"yablokovaMuralGold"],
 [.08,38.35,.72,"faceGreen"],[.34,41.09,.98,"faceGreen"],[.14,43.68,1.35,"yablokovaMuralGold"],
 [.26,46.1,.80,"yablokovaMuralGold"],
 [.11,5.75,.48,"mustardPanel"],[.56,8.35,.67,"mustardPanel"],[.36,8.90,.57,"faceGreen"],
 [.57,10.36,.71,"yablokovaMuralGold"],[.50,13.89,.50,"mustardPanel"],[.62,18.16,.47,"yablokovaMuralGold"],
 [.15,24.3,.49,"mustardPanel"],[.41,26.35,.43,"mustardPanel"],[.07,33.42,.51,"mustardPanel"],
];

export function drawMulyankaSoutheastFace(s:Survey,owner:string,index:number,edge:number,id:string,w:Wall):boolean{
 if(owner!==mulyankaSoutheastEvidence.owner||w.top!==mulyankaSoutheastEvidence.height)return false;
 const record=mulyankaSoutheastEvidence.elevations.find(r=>r.index===index);
 if(!record)return false;
 // Both retained closed solids keep their cap. These two back-to-back
 // technical edges are a survey clip, not opposing 48 m window facades.
 if(index===635&&edge===11||index===1341&&edge===19){
  const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
  s.quad(id+".archiveCap","sourceWall","chalk",at(w.p,0),at(w.q,0),at(w.q,w.top),at(w.p,w.top),[w.n[0],0,w.n[1]]);
  return true;
 }
 const end="end" in record&&record.end===edge;
 const az=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360;
 if(!end&&(!(record.faces as readonly number[]).includes(edge)||az<134||az>149))return false;
 if(end&&(az<226||az>237))return false;
 const dx=w.q[0]-w.p[0],dz=w.q[1]-w.p[1],L=Math.hypot(dx,dz),nx=w.n[0],nz=w.n[1],N:XYZ=[nx,0,nz];
 const pre=id+".mulyankaSE."+index;
 const at=(u:number,y:number,d=0):XYZ=>[w.p[0]+u*dx/L+nx*d,y,w.p[1]+u*dz/L+nz*d];
 const rect=(id:string,label:string,ink:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(r-l<.002||t-b<.002)return;
  s.quad(pre+"."+id,label,ink,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near"&&index===1341&&[4,6,8].includes(edge);
 const base=3.18,max=w.top-.17;
 const glass=(tag:string,left:number,right:number,b:number,t:number,lights:number)=>{
  const depth=-.025,frame:Ink=far?"sill":"frame",j=.050;
  rect(tag+".glass","seObservedRecessGlazing","glass2",left,right,b,t,depth-.005);
  if(high)rect(tag+".sill","seLoggiaTrim",frame,left,right,b,b+j,depth);
  if(high){
   rect(tag+".head","seLoggiaTrim",frame,left,right,t-j,t,depth);
   for(let i=1;i<lights;i++){
    const u=left+(right-left)*i/lights;
    rect(tag+".post."+i,"seLoggiaTrim",frame,u-j/2,u+j/2,b+j,t-j,depth);
   }
  }
 };
 if(end){
  rect("gable", "seOliveEnd", "panelConcrete",0,L,base,max);
  // Clip paint to the exact wall and subtract later paint from earlier
  // islands before triangulation. A single physical plane prevents sparkle
  // at medium distances where nearly coincident painted layers fight.
  const slice=(poly:readonly XZ[],distance:(p:XZ)=>number):XZ[]=>{
   const out:XZ[]=[];
   for(const [i,p] of poly.entries()){
    const q=poly[(i+1)%poly.length]!,a=distance(p),b=distance(q);
    if(a>=0)out.push(p);
    if((a>=0)!==(b>=0)){
     const f=a/(a-b);out.push([p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])]);
    }
   }
   return out;
  };
  const paint=clusters.filter(([, ,r])=>!far||r>=1.24).map(([u,y,r,ink])=>{
   let shape:XZ[]=Array.from({length:6},(_,i)=>[u*L+Math.cos(Math.PI/3*i+Math.PI/6)*r,y+Math.sin(Math.PI/3*i+Math.PI/6)*r]);
   for(const [axis,value,keep] of [[0,.09,1],[0,L-.09,-1],[1,base+.03,1],[1,max-.025,-1]] as const)
    shape=slice(shape,p=>(p[axis]-value)*keep);
   return {ink,shape};
  });
  const subtract=(poly:readonly XZ[],clip:readonly XZ[])=>{
   const pieces:XZ[][]=[];let rem:readonly XZ[]=poly;
   for(const [i,a] of clip.entries()){
    const b=clip[(i+1)%clip.length]!,dx=b[0]-a[0],dy=b[1]-a[1];
    if(Math.hypot(dx,dy)<1e-6)continue;
    const d=(p:XZ)=>dx*(p[1]-a[1])-dy*(p[0]-a[0]);
    const outer=slice(rem,p=>-d(p));
    if(outer.length>=3)pieces.push(outer);
    rem=slice(rem,d);
    if(rem.length<3)break;
   }
   return pieces;
  };
  for(const [k,{ink,shape}] of paint.entries()){
   let visible=[shape];
   for(const {shape:top} of paint.slice(k+1))
    if(top.length>=3&&visible.length){
     const x0=Math.min(...top.map(c=>c[0])),x1=Math.max(...top.map(c=>c[0]));
     const y0=Math.min(...top.map(c=>c[1])),y1=Math.max(...top.map(c=>c[1]));
     visible=visible.flatMap(p=>p.every(c=>c[0]<x0)||p.every(c=>c[0]>x1)||p.every(c=>c[1]<y0)||p.every(c=>c[1]>y1)?[p]:subtract(p,top));
    }
   for(const poly of visible)for(let j=1;j<poly.length-1;j++){
    const [a,b,c]=[poly[0]!,poly[j]!,poly[j+1]!],plane=.016;
    if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<.000005)continue;
    s.tri(pre+".mural."+k,"seObservedHexPaint",ink,at(...a,plane),at(...b,plane),at(...c,plane),N);
   }
  }
  // Old glazing is visible in the photographed slate base; no doorway
  // or navigation point is inferred on this end.
  rect("gable-head","seSlateBase","baseGray",0,L,2.71,base);
  rect("gable-foot","seSlateBase","seamConcrete",0,L,0,.89);
  let u=0;
  for(let i=0;i<5;i++){
   const c=(i+.5)*L/5;
   rect("gable-pier-"+i,"seSlateBase","baseGray",u,c-.37,.89,2.71);
   rect("gable-plinth-glass-"+i,"sePlinthGlazing","smokeGlass",c-.37,c+.37,.89,2.71,-.025);
   u=c+.37;
  }
  rect("gable-pier-end","seSlateBase","baseGray",u,L,.89,2.71);
 }else{
  const modes:readonly Bay[]=L>7.5&&index===1341?["loggia","stair","loggia"]:edge%6===0?["stair","loggia"]:["loggia","stair"];
  const widths=modes.length===3?[.455,.20,.345]:modes[0]==="stair"?[.44,.56]:[.64,.36];
  const rows=switchRows(far,s.baseFacadeLod==="mid",mulyankaSoutheastEvidence.storiesAboveBase),step=(max-base)/rows;
  let left=0;
  for(const [j,mode] of modes.entries()){
   const right=j===modes.length-1?L:left+L*widths[j]!,bw=right-left;
   const shade:Ink=mode==="loggia"?"baseGray":"chalk",cladding=mode==="loggia"?"sePaleLoggia":"seCreamPier";
   const bl=left+(mode==="loggia"?.105:bw*.25),br=right-(mode==="loggia"?.105:bw*.25);
   rect("pier-left-"+j,cladding,shade,left,bl,base,max);
   rect("pier-right-"+j,cladding,shade,br,right,base,max);
   let last=base;
   for(let k=0;k<rows;k++){
    const y=base+k*step,b=y+step*.45,t=y+step*.875,tag="bay-"+j+"-"+k;
    rect(tag+".apron",cladding,shade,bl,br,last,b);
    const count=mode==="stair"?1:Math.max(2,Math.min(4,Math.round((br-bl)/.98)));
    glass(tag,bl,br,b,t,count);
    last=t;
    if(high&&mode==="loggia"&&j===0&&bw>2.65&&edge===8){
     const n=Math.floor(bw/.52);
     for(let q=1;q<n;q++){
      const u=left+q*bw/n;
      rect(tag+".rib-"+q,"seShortCladdingRib","sill",u,u+.022,y+.04,b-.035,.002);
     }
    }
   }
   rect("pier-top-"+j,cladding,shade,bl,br,last,max);
   left=right;
  }
  if(index===1341&&[2,4,6,8].includes(edge)){
   // Thin green fascia is resolved in the street image. Preserve the existing
   // grade and don't fabricate the shop or a door behind the outlying fence.
   rect("lower-foot","seSlateBase","seamConcrete",0,L,0,.73);
   rect("lower-head","seSlateBase","seamConcrete",0,L,2.66,2.89);
   rect("lower-green-fascia","seObservedGreenFascia","kondratovoThreeWeatheredGreen",0,L,2.89,base);
   const count=far?1:Math.max(2,Math.floor(L/1.30));let u=0;
   for(let k=0;k<count;k++){
    const a=(k+.5)*L/count,g=L*.33/count;
    rect("lower-pier-"+k,"seSlateBase","seamConcrete",u,a-g,.73,2.66);
    rect("lower-glass-"+k,"sePlinthGlazing","smokeGlass",a-g,a+g,.73,2.66,-.025);
    u=a+g;
   }
   rect("lower-pier-end","seSlateBase","seamConcrete",u,L,.73,2.66);
  }else rect("lower-concrete","seSlateBase","seamConcrete",0,L,0,base);
 }
 rect("roof-coping","sourceRoofEdge","roof",0,L,max,w.top);
 return true;
}
const switchRows=(far:boolean,compressed:boolean,n:number)=>far?5:compressed?10:n;
