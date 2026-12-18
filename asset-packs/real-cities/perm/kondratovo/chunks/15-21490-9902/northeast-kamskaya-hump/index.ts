import type {Survey,XYZ} from "../../../../../construction/observed-model";
/** Recorded asphalt on the public street. Across from the separate 20/hump
 * post; pose is aligned to the actual archived road 13565979, not that sign.
 * The archived exterior views resolve the long asphalt table and the pale
 * checker remnants but not its vertical engineering dimensions. */
export const kamskayaSpeedTable={
 id:"kondratovo.ne.street.speedTable",
 roadId:"13565979",cell:"x2-z2",
 center:[239.61,208.45],direction:[-.17857,.9839274],
 widthM:6.93,depthM:4.22,flatHalfDepthM:1.55,
 halfEdgeTaperM:.17,heightApproxM:.070,datum:.027,
 nearWitness:"1408434087_648976354_23_1759222475",
 reverseWitness:"1408433437_648973379_23_1759222480",
 validation:"Exterior asphalt model only; source roadway and its collision/navigation data stay unchanged",
} as const;
const t=kamskayaSpeedTable;
const up=[0,1,0] as const;
const du=[t.direction[1],-t.direction[0]] as const, dv=t.direction;
const u0=t.widthM/2,v0=t.depthM/2;
function top(u:number,v:number,pad=0):XYZ{
 const L=Math.max(0,Math.min(1,(v0-Math.abs(v))/(v0-t.flatHalfDepthM)));
 const W=Math.max(0,Math.min(1,(u0-Math.abs(u))/t.halfEdgeTaperM));
 return [t.center[0]+u*du[0]+v*dv[0],t.datum+t.heightApproxM*Math.min(W,L)+pad,t.center[1]+u*du[1]+v*dv[1]];
}
const hash=(n:number)=>((Math.imul(n+13,0x9e3779b9)>>>9)%4096)/4096;
/** Two separate visually documented shoulder edges and two worn checker
 * pairs. No seed-dependent count or speculative roads in the display. */
export function drawNortheastKamskayaHump(d:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==t.cell)return 0;
 const name=t.id;
 // Each taper is partitioned into corner facets along the bevel diagonal.
 // The profile is min(transverse ramp, lateral ramp), so neither the
 // clear asphalt plate nor the checker material floats in a corner.
 const x=[-u0,-u0+t.halfEdgeTaperM,u0-t.halfEdgeTaperM,u0];
 const z=[-v0,-t.flatHalfDepthM,t.flatHalfDepthM,v0];
 for(let i=1;i<x.length;i++)for(let j=1;j<z.length;j++){
  const a=top(x[i-1]!,z[j-1]!),b=top(x[i]!,z[j-1]!),c=top(x[i]!,z[j]!),q=top(x[i-1]!,z[j]!);
  const corner=(i===1||i===3)&&(j===1||j===3);
  const shade=i===2&&j===2?"roadWingTarmac":"roadWearDry";
  if(corner&&(i===1)!==(j===1))d.quad(name+".asphalt","publicAsphaltSpeedTable",shade,b,c,q,a,up);
  else d.quad(name+".asphalt","publicAsphaltSpeedTable",shade,a,b,c,q,up);
 }
 // The paint is visibly old and interrupted. Keep the two staggered
 // sequences; spacing omits isolated illegible flakes from the capture.
 for(const side of [-1,1]){
  const panel=name+(side<0?".southChecks":".northChecks");
  for(let row=0;row<2;row++)for(let n=0;n<10;n++){
   const k=n+10*row+(side<0?0:20);
   if(k===2||k===17||k===30||k===38)continue;
   const a=-3.185+.658*n+.292*row,b=a+.239+.052*hash(k);
   const p=side*(1.60+row*.239),q=p+side*(.161+.045*hash(k+51));
   const shade=hash(k+102)<.24?"roadPaintFadedWhite":"roadPaintErodedYellow";
   // Chip a corner in the silhouette rather than storing wear in a
   // photograph. Bright fragments are sparse in the close witness.
   const chip=.029+.053*hash(k+243);
   const patch=[top(a,p,.004),top(b-chip,p,.004),top(b,p+side*chip,.004),top(b,q,.004),top(a+.022,q,.004)];
   for(let i=2;i<patch.length;i++)d.tri(panel,"weatheredSpeedTablePaint",shade,patch[0]!,patch[i-1]!,patch[i]!,up);
  }
 }
 return 1;
}
