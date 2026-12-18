import { Survey, type XYZ, type XZ, type Ink } from "../../../../construction/observed-model";

/** Actual opposing public-side treatments beside the NW street markings, not a bilateral
 * sidewalk rule. Three downloaded street stations in September 2025 see a narrow paved
 * eastern walk beside the sports frontage; the opposite residential side is grass, with
 * an interruption in the upstand. Samples are from 784×480 straightened views.
 * Numbers below measure a public-surface envelope, not the boundaries of properties. */
export const northwestCheckerVerges={
 street:"3495268", tile:"15/21490/9902", projection:"horizontal ENU m",
 witnesses:[
  {station:"1408388829_648986236_23_1759223512",yaw:207,pitch:-19,hfov:94,
   westCurb:[[493,187],[507,211],[545,247],[600,300],[676,375]],eastCurb:[[282,190],[227,214],[142,250],[32,300]],eastWalkEdge:[[249,190],[187,214],[97,250],[2,290]]},
  {station:"1408388829_648986236_23_1759223512",yaw:30,pitch:-11,hfov:94,
   westLowEdge:[[127,400],[214,337],[245,307]],westCurb:[[332,245],[360,210]]},
  {station:"1408390404_648983653_23_1759223508",yaw:207,pitch:-12,hfov:78,
   westCurb:[[510,235],[550,268],[600,315],[653,370],[704,426]],eastCurb:[[231,237],[162,257],[108,277],[37,303]]},
  {station:"1408387421_648988785_23_1759223517",yaw:25,pitch:-6,hfov:39,look:"separate southern view of both edges at the junction"},
 ],
 // The centreline is the unmodified archived road. Its public-corner junction is station 0;
 // reserve the corner and stop before the northern driveway rather than invent a connection.
 axis:[[-215.94,86.38],[-208.64,97.17],[-192.45,123.19],[-181.34,142.56]],
 cells:["x-3-z0","x-3-z1","x-2-z0","x-2-z1"], eastWalk:[9.5,46.6],westGrass:[8.2,47.0],
 lowWest:[20.2,26.6],horizontalToleranceM:1.15,
} as const;
const a=northwestCheckerVerges.axis, lens=a.slice(1).map((b,i)=>Math.hypot(b[0]-a[i]![0],b[1]-a[i]![1])),ds=[0];
for(const l of lens)ds.push(ds[ds.length-1]!+l);
function point(t:number,side:number,y:number):XYZ {
 let j=0;while(j<lens.length-1&&t>ds[j+1]!+1e-8)j++;
 const b=a[j]!,c=a[j+1]!,l=lens[j]!,dx=(c[0]-b[0])/l,dz=(c[1]-b[1])/l,u=t-ds[j]!;
 let nx=-dz,nz=dx;
 // A shared mitre point preserves joins. Its perpendicular projection on BOTH source
 // segments has the requested width, including exactly 3.25 m at the native asphalt edge.
 if(j+1<lens.length&&Math.abs(t-ds[j+1]!)<1e-7){const h=a[j+2]!,l2=lens[j+1]!,nx2=-(h[1]-c[1])/l2,nz2=(h[0]-c[0])/l2,v=1+nx*nx2+nz*nz2;nx=(nx+nx2)/v;nz=(nz+nz2)/v;}
 return [b[0]+u*dx+side*nx,y,b[1]+u*dz+side*nz];
}
const mix=(a:XYZ,b:XYZ,t:number):XYZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function trim(p:XYZ[],f:(v:XYZ)=>number){const r:XYZ[]=[];for(let i=0;i<p.length;i++){
 const a=p[i]!,b=p[(i+1)%p.length]!,da=f(a),db=f(b);if(da>=0)r.push(a);
 if((da>=0)!==(db>=0))r.push(mix(a,b,da/(da-db)));}return r;
}
const rise=(t:number)=>t<19.7||t>27.1?1:t<20.2?(20.2-t)/.5:t>26.6?(t-26.6)/.5:0;
const west=(t:number)=>4.08+.31*Math.max(0,Math.min(1,(t-9)/20));
const east=(t:number)=>3.25+.20*Math.max(0,Math.min(1,(t-34)/10));
const eastWalk=(t:number)=>.80+.20*Math.max(0,Math.min(1,(t-11)/30));
const grassWidth=(t:number)=>.76+.15*Math.sin(t*.087);
export function drawNorthwestCheckerVerges(s:Survey,cell?:string):void{
 const m=cell&&/^x(-?\d+)-z(-?\d+)$/.exec(cell);
 if(cell&&(!m||!(northwestCheckerVerges.cells as readonly string[]).includes(cell)))return;
 const ix=m?Number(m[1]):0,iz=m?Number(m[2]):0;
 function poly(id:string,kind:string,ink:Ink,p:XYZ[],normal:XYZ=[0,1,0]){
  if(m){p=trim(p,q=>q[0]-ix*96);p=trim(p,q=>(ix+1)*96-q[0]);p=trim(p,q=>q[2]-iz*96);p=trim(p,q=>(iz+1)*96-q[2]);}
  for(let i=1;i<p.length-1;i++)s.tri("nw.checkerStreet."+id,kind,ink,p[0]!,p[i]!,p[i+1]!,normal);
 }
 function strip(start:number,end:number,e:boolean){
 const stops=new Set<number>([start,end,...ds.filter(t=>t>start&&t<end),...([19.7,20.2,26.6,27.1].filter(t=>t>start&&t<end))]);
 for(let i=0;i<=Math.ceil((end-start)/2);i++){const t=start+i*2;if(t<end)stops.add(t);}
 const band=[...stops].sort((a,b)=>a-b),key=e?"east":"west";
 for(let j=1;j<band.length;j++){
  const t=band[j-1]!,u=band[j]!;
  // Positive offset is the west side. Only the difference OUTSIDE the canonical
  // asphalt gets a paved/gravel shoulder; no centreline, lanes or collisions change.
  const sec=(t:number)=>{const inner=e?-east(t):west(t),sign=e?-1:1,base=e?1:rise(t),height=.031+.078*base;
   return [point(t,sign*3.25,.025),point(t,inner,.026),point(t,inner,height),point(t,inner+sign*.12,height),
    point(t,inner+sign*(.12+(e?eastWalk(t):grassWidth(t))),e?.098:.079)] as const;};
  const A=sec(t),B=sec(u),row="."+j;
  if((e?east(u):west(u))>3.251)poly(key+".shoulder"+row,"roadShoulder","roadWingTarmac",[A[0],B[0],B[1],A[1]]);
  if(e||rise((u+t)/2)>.001){
   const nx=B[1][2]-A[1][2],nz=A[1][0]-B[1][0],normal:XYZ=e?[-nx,0,-nz]:[nx,0,nz];
   poly(key+".curbFace"+row,"curbFace","seamConcrete",[A[1],B[1],B[2],A[2]],normal);
   poly(key+".curbCap"+row,"curbStone","stone",[A[2],B[2],B[3],A[3]]);
  }else poly(key+".lowEarth"+row,"lowRoadEdge","vergeDirtTread",[A[1],B[1],B[3],A[3]]);
  poly(key+".outside"+row,e?"publicFootway":"grassVerge",e?"footwayLinkPaving":"roadsideTurf",[A[3],B[3],B[4],A[4]]);
 }
 }
 strip(...northwestCheckerVerges.eastWalk,true);strip(...northwestCheckerVerges.westGrass,false);
 // Grass blade positions are an explicitly inferred microtexture inside the measured
 // ground strip. Do not treat the clumps as surveyed individual plants. No fences,
 // entrances, shrubs or invisible continuation are implied by this layer.
 if(s.lod!=="far")for(let i=0;i<42;i++){
  const t=8.6+i*.91,offset=west(t)+.24+(.5+.5*Math.sin(i*2.39))*(grassWidth(t)-.29);
  for(let j=0;j<(s.lod==="near"?7:3);j++){const v=t+.038*Math.cos(i+j*3.7),d=offset+.061*Math.sin(i*1.12+j*4.2),h=.14+.032*(1+Math.sin(j*2.3+i));
   const b=point(v,d,.082),c=point(v+.018,d+.011,.082),tip=point(v+.013+.019*Math.cos(i+j),d+.035,h);
   poly("growth."+i+"."+j,"inferredGroundGrass",j%3===0?"canopyOlive":"canopyCool",[b,c,tip]);
  }
 }
}
