import type {Survey,XZ,XYZ,Ink} from "../../../../../construction/observed-model";

/** Fixed massing of three individually distinguished plants on the public-facing grass strip.
 * Crown outlines/season and undergrowth are not claims about species or ownership. */
export const sadovoePublicPlantGroups=[
 {east:-176.63,north:-208.09,height:3.34,kind:"narrow-ochre"},
 {east:-175.20,north:-208.88,height:2.32,kind:"round-leafy"},
 {east:-172.83,north:-208.17,height:2.39,kind:"round-leafy"},
] as const;
const P=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
const street=[[ -159.73,-235.69],[-157.83,-202.67],[-151.80,-166.45]] as const;
/** Physical west edge of a class-8 ribbon, including both ends of the outside bevel.
 * The sidewalk shoulder attaches to those actual points rather than altering the centreline. */
const off=(a:XZ,b:XZ):XZ=>{const x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z);return [-2.1*z/l,2.1*x/l];};
const sample=(a:XZ,b:XZ,n:number):XZ=>{const q=off(a,b);return [a[0]+q[0]+(n-a[1]-q[1])*(b[0]-a[0])/(b[1]-a[1]),n];};
const inner=(n:number)=>-163.03+(n+205.49)*.026;

/** Smooth, slightly irregular overlapping leaf masses; ellipsoid normals prevent
 * the retail viewer's sun from making a rounded shrub look like a polyhedron. */
function softFoliage(s:Survey,id:string,ink:Ink,c:XYZ,rx:number,ry:number,rz:number,salt:number){
 const sides=s.lod==="near"?13:s.lod==="mid"?10:7,rings=s.lod==="near"?7:s.lod==="mid"?5:4;
 function vertex(i:number,j:number):[XYZ,XYZ]{const a=i*2*Math.PI/sides,p=j*Math.PI/rings,sp=Math.sin(p),cp=Math.cos(p),co=Math.cos(a),si=Math.sin(a);
  const w=1+sp*(.100*Math.sin(a*3+salt+p)+.065*Math.cos(a*5-p*2+salt*.4));
  return [[c[0]+rx*co*sp*w,c[1]+ry*(cp+.053*sp*Math.cos(a*3+salt)),c[2]+rz*si*sp*w],[co*sp/rx,cp/ry,si*sp/rz]];}
 for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i+1,j+1),d=vertex(i,j+1),away:XYZ=[a[1][0]+c[1][0],a[1][1]+c[1][1],a[1][2]+c[1][2]];
  s.tri(id,"observedLeafVolume",ink,a[0],b[0],c[0],away,[a[1],b[1],c[1]]);s.tri(id,"observedLeafVolume",ink,a[0],c[0],d[0],away,[a[1],c[1],d[1]]);}
}
function roundedShrub(s:Survey,id:string,x:number,z:number,h:number,phase:number){
 const n=s.lod==="near"?6:s.lod==="mid"?5:3;
 // All LODs retain an actual connection to the soil; the photographed lower
 // shoots are part of the silhouette, not a row of hovering foliage spheres.
 s.rod(id+".base","shrubStem","bark",[x,.006,z],[x+.024,h*.55,z],.044,.021,5);
 for(let i=0;i<n;i++){const a=i*2.399+phase,dx=Math.sin(a)*h*.24,dz=Math.cos(a)*h*.23;
  s.rod(id+".twig."+i,"shrubStem","bark",[x+.01,h*.11,z],[x+dx,h*.54,z+dz],.025,.011,4);
  const hh=h*(.396+.035*Math.sin(a)),y=h*(.46+.039*Math.cos(a*2));
  softFoliage(s,id+".spray."+i,i%3===0?"leaf2":i%3===1?"canopyOlive":"leaf",[x+dx,y,z+dz],h*(.27+.02*Math.sin(a)),hh,h*.29,i+phase);}
 softFoliage(s,id+".heart","leaf2",[x+.05,h*.608,z],h*.39,h*.392,h*.35,phase);
}
/** Public grass edge: south pedestrian ribbon 18381929, west class-7 road
 * 3495268, east the surveyed parking rear lip/footway. The photographed northern
 * edge of the study is the house, not an invented concrete kerb. */
export function drawSadovoeLawn(s:Survey,cell?:string){
 const neighbor=cell==="x-3-z-3",split=-192;
 const west=(n:number):XZ=>[-180.41+(n+223.31)*(-47.61/54.01)+3.25*Math.hypot(47.61,54.01)/54.01,n];
 const atFoot=(x:number)=>-223.31+(x+180.41)*.96/18.77+.8*Math.hypot(.96,18.77)/18.77;
 const zs=atFoot(west(-222.4)[0]);const a:XZ=[-168.47,-221.76],b:XZ=[-167.85,-206.35],c:XZ=[inner(-206.78),-206.78];
 const bands:readonly (readonly XZ[])[]=[
  [west(zs),[-168.47,atFoot(-168.47)],a,b,west(b[1])],
  [west(b[1]),b,c,[inner(-198.72),-198.72],west(-198.72)]
 ];
 function clipped(poly:readonly XZ[]):XZ[]{if(!cell)return [...poly];const out:XZ[]=[];for(let i=0;i<poly.length;i++){const p=poly[i]!,q=poly[(i+1)%poly.length]!,pin=neighbor?p[0]<=split:p[0]>=split,qin=neighbor?q[0]<=split:q[0]>=split;
  if(pin)out.push(p);if(pin!==qin)out.push([split,p[1]+(q[1]-p[1])*(split-p[0])/(q[0]-p[0])]);}return out;}
 for(const [k,poly] of bands.entries()){const c=clipped(poly);for(let i=1;i<c.length-1;i++)s.tri("sadovoe.parking.lawnFootprint."+k,"publicGrassSurface","roadsideTurf",P(c[0]!,.012),P(c[i]!,.012),P(c[i+1]!,.012),[0,1,0]);}
}
export function drawSadovoePlanting(s:Survey){
 const id="sadovoe.parking.";
 const [t,g1,g2]=sadovoePublicPlantGroups;
 s.rod(id+"reddening.trunk","shrubStem","bark",[t.east,0,t.north],[t.east+.08,1.66,t.north+.04],.059,.028);
 softFoliage(s,id+"reddening.head","canopyFadedOchre",[t.east,t.height*.58,t.north],.66,t.height*.42,.63,19);
 if(s.lod!=="far")softFoliage(s,id+"reddening.side","canopyOlive",[t.east-.28,1.24,t.north+.16],.48,.77,.44,25);
 for(const [i,g] of [g1,g2].entries())roundedShrub(s,id+"vergeGroup"+i,g.east,g.north,g.height,i*1.7+.3);
 // The near station shows the outside footway corner at (717,373) and the
 // inside rail foot at (625,359): around 1.7 m apart in the ENU ground fit.
 const [a,b,c]=street,d1=off(a,b),d2=off(b,c),border:XZ[]=[sample(a,b,-206.78),
   [b[0]+d1[0],b[1]+d1[1]],[b[0]+d2[0],b[1]+d2[1]],sample(b,c,-198.72)];
 const strip=(n:number,out:boolean):XZ=>[inner(n)+(out?1.52:0),n];
 for(let i=1;i<border.length;i++){const f=border[i-1]!,q=border[i]!,j=f[1],k=q[1],u=strip(j,false),v=strip(k,false),u1=strip(j,true),v1=strip(k,true);
  s.quad(id+"publicFootway","walk","footwayLinkPaving",P(u,.072),P(v,.072),P(v1,.072),P(u1,.072),[0,1,0]);
  s.quad(id+"curbAlongFootway","publicCurb","sill",P(u1,.025),P(v1,.025),P(v1,.072),P(u1,.072),[1,0,0]);
  s.quad(id+"publicRoadShoulder","road","roadWingTarmac",P(u1,.025),P(v1,.025),P(q,.025),P(f,.025),[0,1,0]);}
 // Low ochre lawn rail turns at the footway, not across the vehicle aisle or bays.
 // Only six visibly corroborated post locations on this short right-angled stretch.
 const posts:XZ[]=[[-167.10,-204.68],[-165.12,-205.17],[-163.19,-205.49],[-163.13,-203.53],[-163.07,-201.27],[-163.02,-198.72]];
 for(let i=0;i<posts.length;i++){const n=posts[i]!;
  s.rod(id+"rail.post."+i,"lowLawnRail","roadPaintErodedYellow",P(n,.014),P(n,.76),.024,.024,s.lod==="near"?7:5);
  if(i)s.rod(id+"rail.top."+i,"lowLawnRail","roadPaintErodedYellow",P(posts[i-1]!,.75),P(n,.75),.03,.03,s.lod==="near"?7:5);}
}
