import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
/** #7A: visible architectural silhouette, not an interior or access model. The six survey
 * angles put the large roof lantern on the north projecting part of the archive polygon
 * and the smaller teal one on the middle roof. Geolocation and vertical pose differ among
 * years/stations, so retain the original in plan and round the inferred elevations. */
export function addSevenAUpper(s:Survey,shift:XZ){
 const west:XZ=[187,181.32],east:XZ=[196.52,182.59],L=Math.hypot(east[0]-west[0],east[1]-west[1]);
 const U:XZ=[(east[0]-west[0])/L,(east[1]-west[1])/L],D:XZ=[U[1],-U[0]],
  origin:XZ=[(east[0]+west[0])/2-shift[0],(east[1]+west[1])/2-shift[1]];
 const at=(u:number,y:number,d:number):XYZ=>[origin[0]+U[0]*u+D[0]*d,y,origin[1]+U[1]*u+D[1]*d];
 const plan=(u:number,d:number):XZ=>{const p=at(u,0,d);return [p[0],p[2]];};
 const block=(name:string,kind:string,ink:Ink,u:number,y:number,d:number,w:number,h:number,l:number)=>
  s.box("nc7a.tower."+name,kind,ink,at(u,y,d),U,D,w,h,l);
 // Existing six-metre mapped mass is the base. The bell gallery is open: tapered arch
 // undersides, jamb returns and air between piers are geometry, not painted black disks.
 // Dark arched timber motif and three inset squares on the public-facing elevation are
 // visible in the north views. Only the decorative outer face is represented; no access
 // geometry, route, security features or operational layout is reconstructed.
 const facade=(u:number,y:number):XYZ=>at(u,y,-.040),out:XYZ=[-D[0],0,-D[1]];
 const panel=(name:string,ink:Ink,x0:number,x1:number,y0:number,y1:number)=>s.quad("nc7a.north.decoration."+name,"ornamentalPanel",ink,facade(x0,y0),facade(x1,y0),facade(x1,y1),facade(x0,y1),out);
 const px=.12,r=.82,cy=2.65;
 panel("timber","shopWalnut",px-r,px+r,.30,cy);for(let n=0,N=s.lod==="near"?12:7;n<N;n++){
  const t0=n*Math.PI/N,t1=(n+1)*Math.PI/N;
  s.tri("nc7a.north.decoration.round","archedTimber","shopWalnut",facade(px,cy),facade(px+r*Math.cos(t0),cy+r*Math.sin(t0)),facade(px+r*Math.cos(t1),cy+r*Math.sin(t1)),out);}
 panel("insetWest","russet",-3.12,-2.62,5.97,6.51);panel("insetEast","russet",2.69,3.18,5.99,6.52);panel("plaque","sill",-.39,.38,5.15,5.98);
 const w=4.60,deep=6.75,d0=.24,foot=9.16,top=13.12;
 block("base","belfryBase","chalk",0,(6+foot)/2,d0+deep/2,2*w,foot-6,deep);
 block("lowerLine","cornice","sill",0,foot-.035,d0+deep/2,2*w+.21,.13,deep+.2);
 block("galleryDeck","belfryDeck","seamConcrete",0,foot+.025,d0+deep/2,2*w+.03,.07,deep+.02);
 function gallery(tag:string,A:XZ,B:XZ,out:XZ,count:number){
  const len=Math.hypot(B[0]-A[0],B[1]-A[1]),t:XZ=[(B[0]-A[0])/len,(B[1]-A[1])/len],thick=.34,pi=.66,r=(len-pi*(count+1))/(2*count),spring=10.72,rise=1.10;
  const P=(u:number,y:number,inside=0):XYZ=>[A[0]+t[0]*u-out[0]*inside,y,A[1]+t[1]*u-out[1]*inside];
  for(let i=0;i<=count;i++){const u=i*(2*r+pi)+pi/2;
   s.box("nc7a.arc."+tag+".pier."+i,"belfryPier","chalk",P(u,(top+foot)/2,thick/2),t,out,pi,top-foot,thick);}
  const seg=s.lod==="near"?12:s.lod==="mid"?7:5;
  for(let k=0;k<count;k++){
   const off=pi+k*(2*r+pi),curve=(j:number)=>{const a=Math.PI*j/seg;return [off+r*(1-Math.cos(a)),spring+rise*Math.sin(a)] as XZ;};
   for(let j=0;j<seg;j++){const [x0,h0]=curve(j),[x1,h1]=curve(j+1),id="nc7a.arc."+tag+"."+k+".";
    for(const z of [0,thick]){const n:XYZ=[out[0]*(z?-1:1),0,out[1]*(z?-1:1)];
     s.quad(id+(z?"return":"voussoir"),"archSpandrel","chalk",P(x0,h0,z),P(x1,h1,z),P(x1,top,z),P(x0,top,z),n);}
    s.quad(id+"soffit","archSoffit","sill",P(x0,h0),P(x0,h0,thick),P(x1,h1,thick),P(x1,h1),[0,-1,0]);
   }
  }
 }
 const ux=XZtoNormal(U,1),nx=XZtoNormal(D,-1),nz=XZtoNormal(D,1),uu=XZtoNormal(U,-1);
 gallery("north",plan(-w,d0),plan(w,d0),nx,3);
 gallery("west",plan(-w,d0+deep),plan(-w,d0),uu,2);
 gallery("east",plan(w,d0),plan(w,d0+deep),ux,2);
 gallery("rear",plan(w,d0+deep),plan(-w,d0+deep),nz,2);
 block("archCornice","cornice","sill",0,top-.035,d0+deep/2,2*w+.20,.17,deep+.20);
 const center=d0+deep/2;
 const ring=(x:number,z:number,y:number)=>[at(-x,y,center-z),at(x,y,center-z),at(x,y,center+z),at(-x,y,center+z)];
 const low=ring(w+.17,deep/2+.18,top+.04),upper=ring(1.97,1.85,14.22);
 for(let i=0;i<4;i++){const j=(i+1)%4;s.quad("nc7a.tower.hip."+i,"belfryRoof","patinatedCopperRoof",low[i]!,low[j]!,upper[j]!,upper[i]!,[0,1,0]);}
 block("upperBody","lanternBase","chalk",0,14.62,center,3.8,1.03,3.55);
 function lathe(tag:string,cx:XZ,rows:readonly (readonly [number,number,Ink])[],sides:number){
  for(let i=1;i<rows.length;i++){const [lastY,lastR]=rows[i-1]!,[y,r,ink]=rows[i]!;
   for(let j=0;j<sides;j++){const a=j*Math.PI*2/sides,b=(j+1)*Math.PI*2/sides;
    const pos=(theta:number,y:number,r:number):XYZ=>[cx[0]+Math.cos(theta)*r,y,cx[1]+Math.sin(theta)*r],
    norm:XYZ=[Math.cos((a+b)*.5),0,Math.sin((a+b)*.5)];
    const id="nc7a."+tag+".band."+i,A=pos(a,lastY,lastR),B=pos(b,lastY,lastR),C=pos(b,y,r),E=pos(a,y,r);
    if(tag==="large.onion"||(tag==="small.roof"&&y>11.5)){
     // Real smooth copper/gilding, not a series of flat polygonal rings. Keep the deliberate
     // hard crease on architectural cornices; average meridian tangents only on the domes.
     const vertex=(theta:number,k:number):XYZ=>{const before=rows[Math.max(0,k-1)]!,after=rows[Math.min(rows.length-1,k+1)]!;
      const dy=after[0]-before[0],dr=after[1]-before[1];return [Math.cos(theta)*dy,-dr,Math.sin(theta)*dy];};
     const n0=vertex(a,i-1),n1=vertex(b,i-1),n2=vertex(b,i),n3=vertex(a,i);
     s.tri(id,"visibleLantern",ink,A,B,C,norm,[n0,n1,n2]);s.tri(id,"visibleLantern",ink,A,C,E,norm,[n0,n2,n3]);
    }else s.quad(id,"visibleLantern",ink,A,B,C,E,norm);}
  }
 }
 const c=plan(0,center),gold:Ink="gildedCopper",copper:Ink="patinatedCopperRoof",quality=s.lod==="near"?20:s.lod==="mid"?14:10;
 lathe("large.copperSkirt",c,[[15.03,2.1,copper],[15.35,2.47,copper],[16.19,1.52,copper],[16.31,1.64,copper],[16.46,1.58,copper],
 [16.68,1.25,copper],[17.04,.76,copper],[17.22,.73,"chalk"],[17.28,.80,"chalk"],[18.16,.83,"chalk"],[18.30,.72,"sill"]],10);
 // Revolved onion: slight lower lip, swollen shoulder, then a long taper. No baked light.
 lathe("large.onion",c,[[18.28,.71,gold],[18.45,.88,gold],[18.78,1.12,gold],[19.17,1.23,gold],[19.49,1.21,gold],[19.82,1.07,gold],[20.15,.82,gold],[20.47,.50,gold],[20.78,.24,gold],[21.03,.12,gold],[21.20,.05,gold]],quality);
 function cross(tag:string,c:XZ,y:number,scale:number){const p=(x:number,h:number):XYZ=>[c[0]+x*U[0],y+h,c[1]+x*U[1]];
  s.rod("nc7a."+tag+".shaft","roofFinial",gold,p(0,0),p(0,1.58*scale),.044*scale,.035*scale,5);
  s.rod("nc7a."+tag+".bar","roofFinial",gold,p(-.39*scale,1.11*scale),p(.39*scale,1.11*scale),.042*scale,.042*scale,5);}
 cross("large.cross",c,21.14,1);
 // The second, smaller finial was isolated on two northern oblique views; its two
 // bearings intersect the middle roof. It is not a copy of the large gallery.
 const small:XZ=[190.3-shift[0],170.9-shift[1]];
 lathe("small.roof",small,[[6.0,1.62,"chalk"],[9.20,1.68,"chalk"],[9.45,1.9,copper],[10.07,1.06,copper],[10.23,1.14,copper],
  [10.5,.65,copper],[10.70,.57,"chalk"],[11.35,.54,"chalk"],[11.48,.46,copper],[11.74,.65,copper],[12.10,.77,copper],[12.40,.73,copper],[12.74,.47,copper],[13.00,.24,copper],[13.26,.05,copper]],s.lod==="far"?8:12);
 cross("small.cross",small,13.21,.70);
 return {reviewedStreetCameras:6,northBelfryOpenArches:3,observedUpperLanterns:2,estimatedBelfryDeckM:foot,estimatedRoofTipM:22.72,maxHeightM:22.72,
  facadeEvidence:"Six public source views: independent north three-arch belfry, gold onion, smaller central teal lantern; archive height untouched. Approximate working upper heights, not a reconstruction of the interior."};
}
function XZtoNormal(v:XZ,sgn:number):XZ{return [v[0]*sgn,v[1]*sgn];}

