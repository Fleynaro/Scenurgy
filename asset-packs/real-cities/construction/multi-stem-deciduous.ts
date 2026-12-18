import type {Survey, Ink, XYZ} from "./observed-model";

/** A mature roadside clump may fork from ground level rather than form a single upright trunk.
 * Plan, supporting ground and silhouette come from the geographic owner. The fork shapes,
 * leaf impulses and subdivision inside the recorded envelope are illustrative and deterministic. */
export interface MultiStemShape { at:readonly [number,number]; spread:readonly [number,number];
 height:number; crownBase:number; stems:number; phase:number; seed:number; drift:readonly [number,number] }
const tau=Math.PI*2;
const noise=(n:number)=>{const z=Math.sin(n*83.926+17.37)*41797.97;return z-Math.floor(z)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function canopy(d:Survey,id:string,mid:XYZ,size:XYZ,ph:number,ink:Ink,small=false){
 const [rx,ry,rz]=size,lod=d.wholeDistrictPreview?d.baseFacadeLod:d.lod,near=lod==="near",far=lod==="far";
 const sides=far?5:small?near?6:5:near?9:7,belts=far?3:small?3:near?5:4;
 const move=(a:number,t:number)=>{
  const c=Math.cos(a),s=Math.sin(a),h=Math.sin(t),y=Math.cos(t),w=1+h*(.11*Math.cos(3*a+ph+t)+.08*Math.sin(4*a-.7*ph+1.7*t));
  return {point:[mid[0]+rx*h*c*w,mid[1]+ry*(y+.065*h*Math.sin(3*a+ph)),mid[2]+rz*h*s*w] as XYZ,
   normal:[h*c/rx,y/ry,h*s/rz] as XYZ};
 };
 const rings=Array.from({length:belts+1},(_,j)=>Array.from({length:sides},(_,i)=>move(i*tau/sides,j*Math.PI/belts)));
 for(let j=0;j<belts;j++)for(let i=0;i<sides;i++){
   const k=(i+1)%sides,a=rings[j]![i]!,b=rings[j]![k]!,c=rings[j+1]![k]!,e=rings[j+1]![i]!,out=move((i+.5)*tau/sides,(j+.5)*Math.PI/belts).normal;
   d.tri(id+".leaves","deciduousCrown",ink,a.point,b.point,c.point,out,[a.normal,b.normal,c.normal]);
   d.tri(id+".leaves","deciduousCrown",ink,a.point,c.point,e.point,out,[a.normal,c.normal,e.normal]);
 }
 if(!near)return;
 // Small tapered leaf pairs break the solid silhouette, but detail is bounded to the Near LOD.
 for(let j=0;j<(small?3:8);j++){
   const salt=j*13+ph*29.3,a=noise(salt)*tau,t=.24+2.58*noise(salt+25),pt=move(a,t);
   const u:XYZ=[Math.sin(a),0,-Math.cos(a)],v:XYZ=[Math.cos(a)*Math.cos(t),-Math.sin(t),Math.sin(a)*Math.cos(t)];
   const outward:XYZ=[Math.cos(a)*Math.sin(t),Math.cos(t),Math.sin(a)*Math.sin(t)],width=.047+.033*noise(salt+19);
   const P=(x:number,y:number,b:number):XYZ=>[pt.point[0]+u[0]*x+v[0]*y+outward[0]*b,pt.point[1]+v[1]*y+outward[1]*b,pt.point[2]+u[2]*x+v[2]*y+outward[2]*b];
   for(const side of [-1,1])d.quad(id+".tips","deciduousLeafPair",noise(salt)>.56?"canopyLeafTip":"canopyOlive",
    P(0,0,0),P(width*.86*side,width*.41,.025),P(width*1.78*side,width*1.21,.054),P(width*.60*side,width*.94,.025),outward);
 }
}
export function multiStemDeciduous(d:Survey,id:string,p:MultiStemShape){
 const [e,n]=p.at,[rx,rz]=p.spread,h=p.height,low=p.crownBase,lod=d.wholeDistrictPreview?d.baseFacadeLod:d.lod,near=lod==="near",far=lod==="far",stems=p.stems,phase=p.phase,seed=p.seed;
 const stemSides=near?8:far?4:6,stemsDrawn=far?Math.max(2,stems-1):stems;
 for(let i=0;i<stemsDrawn;i++){
  const a=phase+i*tau/stems+.35*(noise(i+seed)-.5),dx=Math.cos(a),dz=Math.sin(a),salt=seed+19*i;
  const stem=(r:number,y:number,tw=0):XYZ=>[e+rx*(dx*r-dz*tw),y,n+rz*(dz*r+dx*tw)];
  const top=mix(low+.72,h*.60,noise(salt+2)),r=.084+.043*noise(salt+5),start=stem(.042,.006),fork=stem(.22,low*.74,.037),end=stem(.40,top,.075);
  d.rod(id+".stem"+i,"forkedStreetTrunk","bark",start,fork,r,r*.78,stemSides);
  d.rod(id+".stem"+i,"forkedStreetTrunk","bark",fork,end,r*.79,r*.41,stemSides);
  if(!far)d.rod(id+".branch"+i,"canopyBranch","bark",end,stem(.65,Math.min(h-.95,top+.98),-.104),r*.41,.024,near?6:4);
 }
 // Staggered lobes leave visible air underneath the crowns and between trunks. There
 // is no contact disk (the existing mapped lawn is not repainted with a tree shadow).
 const depth=h-low,ce=e+p.drift[0],cn=n+p.drift[1];
 canopy(d,id,[ce,low+depth*.53,cn],[rx*.68,depth*.36,rz*.68],phase,"canopyCool");
 for(let i=0;i<(far?5:8);i++){
  const a=phase+i*tau/(far?5:8),r=seed+41*i,v=.35+.25*noise(r+11);
  const y=low+depth*v,lower=low+.18+.93*noise(r+93),ry=Math.min(y-lower,h-y)*(1-.08*noise(r+77));
  canopy(d,id,[ce+rx*(.52+.17*noise(r+32))*Math.cos(a),y,cn+rz*(.44+.18*noise(r+7))*Math.sin(a)],
   [rx*(.37+.16*noise(r+2)),ry,rz*(.36+.16*noise(r+75))],a+noise(r+72),noise(r+3)>.47?"canopyCool":"canopyOlive",true);
 }
 // One asymmetric upper lobe puts the true top above a fork rather than on a factory-perfect dome.
 canopy(d,id,[ce+.226*rx*Math.cos(phase+2),h-.173*depth,cn+.22*rz*Math.sin(phase+2)],[rx*.43,.17*depth,rz*.38],phase+2,"canopyOlive",far);
 for(let i=0;i<(near?18:far?3:9);i++){
  const a=phase+i*2.3999,r=seed+743*i;
  const y=low+(.20+.58*noise(r+87))*depth;
  canopy(d,id,[ce+rx*(.71+.16*noise(r+57))*Math.cos(a),y,cn+rz*(.66+.21*noise(r+75))*Math.sin(a)],
   [rx*(.17+.13*noise(r+45)),Math.min(y-low,.49+.55*noise(r+2)),rz*(.18+.13*noise(r+9))],a+noise(r),noise(r+76)>.4?"canopyCool":"canopyOlive",true);
 }
}
/** Reuse the same broadleaf envelope/materials for independently mapped low shrub beds. */
export {canopy as deciduousCrown};
