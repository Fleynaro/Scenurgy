import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

type CivicSource={id:string;parts:readonly {id:string;h:number;minH:number;polys:readonly {rings:readonly number[][][];roof:readonly number[]}[]}[]};
const up:XYZ=[0,1,0];
export const eastCivicEvidence={
 source:"15/21492/9901 / 5170196486",
 stations:["1408524562_648896811_23_1758788945","1408526201_648897732_23_1788418511",
 "1408534249_648889275_23_1758788920","1408536778_648887275_23_1758788915"],
 observedFaces:[2,3], approximateEntryFraction:.445
} as const;

/** The source civic polygon has a genuine courtyard hole. Preserve all original
 * XY and roof indices. The west and north elevations have corroborated colour
 * proportions/marks; other elevations and the courtyard retain neutral shells.
 * No inferred balconies, extra storeys or changed building geometry. */
export function drawEastCivicSchool(s:Survey,source:CivicSource,center=false){
 const p=source.parts[0]!,poly=p.polys[0]!,roofY=p.h,y=p.minH;
 const point=(v:number[]):XZ=>[v[0]!/100,v[1]!/100];
 const outer=poly.rings[0]!.map(point),xs=outer.map(b=>b[0]),zs=outer.map(b=>b[1]);
 const centerX=center?(Math.min(...xs)+Math.max(...xs))/2:0,centerZ=center?(Math.min(...zs)+Math.max(...zs))/2:0;
 const scene=(v:XZ,h:number):XYZ=>[v[0]-centerX,h,v[1]-centerZ];
 const id="archiveEastMid."+source.id+"."+p.id+".0";
 const full=s.lod==="near"&&s.baseFacadeLod==="near",far=s.lod==="far"||s.baseFacadeLod==="far";
 const nodes=poly.rings.flat().map(point);
 for(let i=0;i<poly.roof.length;i+=3)s.tri(id+".roof","archiveRoof","weatheredAnthraciteRoof",
  scene(nodes[poly.roof[i]!]!,roofY),scene(nodes[poly.roof[i+1]!]!,roofY),scene(nodes[poly.roof[i+2]!]!,roofY),up);
 let windows=0;
 for(const [j,ring] of poly.rings.entries()){
  const vv=ring.map(point);
  const orient=Math.sign(vv.reduce((sum,a,i)=>{const b=vv[(i+1)%vv.length]!;return sum+a[0]*b[1]-a[1]*b[0];},0))*(j===0?1:-1);
  for(const [i,a] of vv.entries()){
   const b=vv[(i+1)%vv.length]!,dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),t:XZ=[dx/L,dz/L];
   const out:XZ=[orient*t[1],-orient*t[0]],v:XYZ=[out[0],0,out[1]];
   const at=(u:number,h:number,bias=0):XYZ=>scene([a[0]+t[0]*u+out[0]*bias,a[1]+t[1]*u+out[1]*bias],h);
   const name=id+".wall"+j+"."+i;
   let r=0;
   const face=(role:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,o=.026)=>
    s.quad(name+"."+role+"."+r++,role,ink,at(x0,y0,o),at(x1,y0,o),at(x1,y1,o),at(x0,y1,o),v);
   const panel=(ink:Ink,left:number,right:number,low:number,high:number)=>face("civicCladding",ink,L*left,L*right,low,high,.009);
   const pane=(ink:Ink,start:number,end:number,low:number,high:number)=>{
    if(full){
     face("civicWindowFrame","frame",start,end,low,high,.031);
     face("civicWindowGlass",ink,start+.13,end-.13,low+.09,high-.09,.038);
     if(end-start>1.3)face("civicMullion","frame",(start+end)/2-.044,(start+end)/2+.044,low,high,.052);
    }else face("civicWindowGlass",ink,start,end,low,high);
    windows++;
   };
   const rows=(lo:number,hi:number,n:number,levels:readonly number[],h:number)=>{
    const l=lo*L,r=hi*L,w=(r-l)/n;
    for(const yr of levels)for(let k=0;k<n;k++){
     const x=l+k*w,cut=far?.08:Math.min(.34,w*.19);
     pane(k%3===0?"glass":"glass2",x+cut,x+w-cut,yr,yr+h);
    }
   };
   face("civicEnvelope",j?"baseGray":"chalk",0,L,y,roofY,0);
   if(j===0)face("civicPlinth","seamConcrete",0,L,y+.015,1.08,.014);
   if(j!==0)continue;
   if(i===2){
    panel("darkBlue",.64,1,1.08,roofY);
    panel("baseGray",.064,.123,.14,roofY);
    panel("shopCharcoal",.19,.637,2.50,10.72);
    if(far){
     rows(.715,.96,2,[2.13,5.05,9.33],1.16);
     rows(.221,.588,4,[3.19],7.03);
     rows(.02,.062,1,[3,6,9],1.33);
    }else{
     rows(.712,.979,full?8:6,[1.93,4.52,6.67,9.67],1.28);
     rows(.018,.062,1,[2.68,5.54,8.35],1.46);
     rows(.075,.111,1,[2.39,4.74,7.27,9.37],1.38);
     const start=.205*L,w=.415*L/(full?9:6),pans=full?9:6;
     for(let k=0;k<pans;k++){
      const left=start+k*w;
      face("civicVerticalGlassBay",k%4===0?"glass3":k%3===0?"weatheredTealRoof":"glass2",left+.10,left+w-.32,3.171,10.57,.038);
      face("civicVerticalFin","baseGray",left+w-.26,left+w-.095,3.08,10.7,.044);
      if(full)face("civicHorizontalRail","glass",left+.16,left+w-.38,6.49,6.555,.051);
     }
    }
    const a=L*.332,b=L*.57;
    // Recess plane stays behind every window LOD, not coplanar with glass.
    face("civicEntranceRecess","shopCharcoal",a,b,.095,2.83,.018);
    rows(.36,.521,far?2:4,[.15],2.42);
    // The single covered public entry is aligned with the two photo angles.
    // The envelope/body height remains the source's 12 m.
    s.box(name+".entryCap","observedEntranceCanopy","chalk",at((a+b)/2,2.895,.75),t,out,b-a,.16,1.52);
    if(full)for(const u of [.345,.554])s.box(name+".entryPier."+u,"observedEntrancePier","baseGray",at(L*u,1.35,1.37),t,out,.19,2.69,.2);
   }else if(i===3){
    panel("darkBlue",0,.44,1.08,roofY);
    rows(.03,.418,far?2:full?9:6,[2.21,5.7,9.59],1.21);
    rows(.46,.93,far?3:full?12:8,[2.24,5.75,9.55],1.29);
   }
  }
 }
 return {sourceGroup:source.id,sourcePartCount:source.parts.length,maxHeightM:roofY,sourceFrame:"perm-kondratovo-enu-v1",
  sourceCourtyards:poly.rings.length-1,observedFacades:2,visibleWindowGroups:windows,
  evidence:"West/North visible in four public panoramas, source envelope/courtyard exact, entrances approximate"};
}
