import {observedCard,Survey,type XYZ,type XZ,type Ink,type LOD} from "../../../../../construction/observed-model";
import source from "./g1580395064.source.json";

export const slobodskaya885=source;
export const slobodskaya885NorthEvidence={
 edge:5,
 stations:["1408454124_648965967_23_1758790629","1408451905_648964934_23_1758789075"],
 note:"Both public views show only the upper lining; the lower facade is obscured by trees.",
} as const;
type Box=readonly [number,number,number,number];
const cell="x5-z2", root="kondratovo.slob885.g1580395064.";
const up:XYZ=[0,1,0];
const ring:XZ[]=source.ring.map(v=>[v[0]!,v[1]!]);
const west=Math.min(...ring.map(v=>v[0])),east=Math.max(...ring.map(v=>v[0])),
 minZ=Math.min(...ring.map(v=>v[1])),maxZ=Math.max(...ring.map(v=>v[1]));
const origin:XZ=[(west+east)/2,(minZ+maxZ)/2];
export const slobodskaya885Bounds:Readonly<Record<string,Box>>=Object.freeze({
 [cell]:[west-.17,minZ-.14,east+.08,maxZ+.10],
});
const direction=Math.sign(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]*q[1]-p[1]*q[0];},0));

/** Lower brown cladding, stepped white upper lining and dark glazed wall bays.
 * Street views support sides 3 and 4; two more views support only upper side 5. */
type Bay=readonly [number,number,number,number,number,number];
const bays:Readonly<Record<number,readonly Bay[]>>={
 3:[[.026,.117,6.12,7.77,1,1],[.126,.238,5.90,7.69,2,1],[.564,.697,6.07,8.06,2,1],[.790,.915,2.77,4.42,2,1]],
 4:[[.213,.475,2.10,4.61,3,1],[.596,.697,2.65,4.74,1,2],[.851,.942,4.09,4.54,1,1],
    [.297,.486,6.22,8.20,2,1],[.605,.691,6.16,9.12,1,2],[.877,.953,7.71,8.16,1,1]],
 5:[[.170,.224,8.85,10.25,1,1],[.306,.388,8.67,10.25,1,1],[.498,.580,8.68,10.27,1,1],
    [.688,.754,8.67,10.25,1,1],[.882,.946,8.92,10.38,1,1]],
};
type Segment=readonly [number,number,number,number];
const upper:Readonly<Record<number,readonly Segment[]>>={
 3:[[0,1,6.28,5.61]],
 4:[[0,.284,6.15,6.15],[.284,.513,6.15,6.39],[.513,.714,7.96,8.31],[.714,1,8.31,8.46]],
 5:[[0,1,8.44,8.13]],
};
function draw(s:Survey,local:boolean,detailed:boolean){
 const o=local?origin:[0,0];
 const at=(p:XZ,y:number):XYZ=>[p[0]-o[0]!,y,p[1]-o[1]!];
 const vtx=(p:readonly number[]):XYZ=>[p[0]!-o[0]!,p[1]!,p[2]!-o[1]!];
 let windows=0;
 const roof=detailed?source.roof:source.rawRoof;
 for(const [a,b,c] of roof)
  s.tri(root+"roof",detailed?"observedShallowFoldedRoof":"archiveRoof",detailed?"brownSlateRoof":"roof",vtx(a!),vtx(b!),vtx(c!),up);
 for(const [i,a] of ring.entries()){
  const b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
  const n:XYZ=[direction*dz/l,0,-direction*dx/l],k=root+"face"+i;
  const P=(u:number,y:number,d=0):XYZ=>[a[0]+dx*u+n[0]*d-o[0]!,y,a[1]+dz*u+n[2]*d-o[1]!];
  if(!detailed){s.quad(k+".archiveWall","sourceExactResidentialWall","pale",at(a,0),at(b,0),at(b,source.height),at(a,source.height),n);continue;}
  const bound=source.borders[i]!;
  const proj=(p:number[])=>((p[0]!-a[0])*dx+(p[2]!-a[1])*dz)/(l*l);
  const yAt=(u:number)=>{
   for(let j=1;j<bound.length;j++){
    const a=bound[j-1]!,b=bound[j]!,low=proj(a),high=proj(b);
    if(u<=high+1e-6&&high>low)return a[1]!+(b[1]!-a[1]!)*((u-low)/(high-low));
   }
   return bound.at(-1)![1]!;
  };
  const q=(name:string,kind:string,ink:Ink,u:number,v:number,y:number,h:number,d=.0)=>
   s.quad(k+"."+name,kind,ink,P(u,y,d),P(v,y,d),P(v,h,d),P(u,h,d),n);
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
  // Mutually exclusive bands: do not lay a painted white plane over a full brown plane.
  const breaks=[0,1,...bound.slice(1,-1).map(proj),...(upper[i]??[]).slice(1).map(r=>r[0])].sort((a,b)=>a-b);
  for(let j=1;j<breaks.length;j++){
   const u=breaks[j-1]!,v=breaks[j]!;if(v-u<1e-7)continue;
   const band=upper[i]?.find(r=>r[0]<=(u+v)*.5&&r[1]>=(u+v)*.5);
   const yt=yAt(u),ht=yAt(v);
   const yu=band?mix(band[2],band[3],(u-band[0])/(band[1]-band[0])):yt;
   const yv=band?mix(band[2],band[3],(v-band[0])/(band[1]-band[0])):ht;
   s.quad(k+".lower","observedDarkCladding",band?"darkBrick":"umber",P(u,0),P(v,0),P(v,yv),P(u,yu),n);
   if(band)s.quad(k+".upper","observedOffWhiteUpperLining","chalk",P(u,yu),P(v,yv),P(v,ht),P(u,yt),n);
   if(s.lod!=="far")s.quad(k+".fascia","thinCopingAtRoofEdge","brownSlateRoof",P(u,yt-.11,.037),P(v,ht-.11,.037),P(v,ht,.037),P(u,yt,.037),n);
  }
  if(s.lod==="far")continue;
  for(const [j,[a,b,y,ideal,nx,ny]] of (bays[i]??[]).entries()){
   const t=Math.min(ideal,yAt(a)-.17,yAt(b)-.17);if(t-y<.28)continue;
   q("reveal"+j,"observedBuffWindowReveal","warmBand",a-.007,b+.007,y-.069,t+.058,.027);
   q("frame"+j,"darkWindowFrame","black",a-.002,b+.002,y-.019,t+.021,.041);
   q("pane"+j,"observedGlazedPanel",j%3===0?"glass2":"smokeGlass",a+.004,b-.004,y+.035,t-.025,.050);
   if(s.lod==="near"){
    for(let p=1;p<nx;p++){const u=mix(a,b,p/nx);q("mullion"+j,"darkWindowMullion","black",u-.002,u+.002,y,t,.063);}
    for(let p=1;p<ny;p++){const h=mix(y,t,p/ny);q("rail"+j,"darkWindowMeetingRail","black",a,b,h-.029,h+.029,.063);}
   }
   windows++;
  }
  if(i===5){
   // The shallow exterior box and panel joints are visible above the trees.
   // No electrical routing, ductwork or undocumented openings are inferred.
   const t:XZ=[dx/l,dz/l],nn:XZ=[n[0],n[2]];
   s.box(k+".northAirHousing","witnessedExteriorUnitHousing","chalk",P(.095,9.72,.126),t,nn,.67,.61,.27);
   if(s.lod==="near"){
    q("northAirShadow","observedDarkHousingFront","shopCharcoal",.075,.114,9.51,9.91,.263);
    for(const [j,u] of [.143,.265,.452,.633,.797,.976].entries()){
     const top=Math.min(yAt(u)-.14,10.66);
     q("northPanelJoint"+j,"finePanelJoint","sill",u-.00085,u+.00085,8.46-.31*u,top,.009);
    }
    const cut=[0,.164,.228,.301,.392,.492,.585,.684,.758,.877,.950,1];
    for(let j=1;j<cut.length;j+=2)q("northHorizontalJoint"+j,"finePanelJoint","sill",cut[j-1]!,cut[j]!,9.39,9.413,.009);
   }
  }
  if(i===4){
   // The photographed round gable vent is a static external inset, not a hollow interior.
   const circle=(id:string,r:number,extra:number,ink:Ink)=>{
    const u=.919,y=9.81,steps=s.lod==="near"?12:8;
    for(let t=0;t<steps;t++){
     const v=(j:number)=>{const a=j*Math.PI*2/steps;return P(u+r*Math.cos(a)/l,y+r*Math.sin(a),extra);};
     s.tri(k+"."+id,"roundExteriorVent",ink,P(u,y,extra),v(t),v(t+1),n);
    }
   };
   circle("ventReveal",.31,.026,"baseGray");circle("ventCenter",.265,.032,"black");
   q("lowerBayLintel","observedGlazedBayLintel","warmBand",.072,.495,4.63,4.72,.071);
   q("sideReturn","observedRecessSideLining","warmBand",.074,.209,2.06,4.64,.019);
  }
 }
 if(detailed&&s.lod!=="far"){
  // Two small uncapped white stacks are visible together above the roof in the wider view.
  // They are exterior silhouettes only; the mounting faces overlap the roof.
  for(const [i,[x,z,y]] of [[479.24,272.44,10.64],[481.37,273.09,10.66]].entries()){
   const P=(v:number):XYZ=>[x!-o[0]!,v,z!-o[1]!];
   s.box(root+"ventStack"+i,"observedWhiteVentStack","chalk",P(y!),[1,0],[0,1],.57,1.58,.59);
   s.box(root+"ventCap"+i,"observedDarkVentLip","black",P(y!+.81),[1,0],[0,1],.65,.105,.67);
  }
 }
 return {windows,archivedHeightM:source.height,crestEstimateM:Math.max(...roof.flat().map(p=>p[1]!))};
}
export function drawSlobodskaya885(s:Survey,active?:string,detailed=true){
 if(active&&active!==cell)return;
 return draw(s,false,detailed);
}
const build=(lod:LOD,photo=true)=>{const s=new Survey(lod);return s.model(draw(s,true,photo));};
const card=observedCard("perm-kondratovo-lower-slobodskaya-1580395064","Кондратово / Бело-коричневый дом на Слободской","Пермь / Кондратово / Дома",
 "Видимые светлые панели, остекление и силуэт кровли. Исходный контур MapToGame, материалы процедурные.",build);
export const slobodskaya885Card={...card,fields:[...card.fields,{key:"heightMode",kind:"select" as const,label:"Высоты",
 options:[{value:"panorama",label:"По панорамам"},{value:"archive",label:"Исходные"}]}],build:(v:Readonly<Record<string,unknown>>)=>
 build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",v.heightMode!=="archive")};
