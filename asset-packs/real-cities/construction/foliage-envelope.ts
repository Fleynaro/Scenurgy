import type {Ink,Survey,XYZ} from "./observed-model";
/** Approximate deciduous canopy, not a guessed tree inventory. Each [E,N,radius,top,base]
 * knot is authored in survey metres by the source owner. No trunk, collider, or new
 * coordinates are inferred by this reusable builder; LOD changes only the packing. */
export type CrownKnot=readonly [number,number,number,number,number];
export function measuredFoliage(d:Survey,part:string,knots:readonly CrownKnot[],mode:"market"|"cool"|"warm"){
 if(knots.length<2)return;
const tau=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v));
const noise=(s:number)=>{const v=Math.sin(s*91.137+20.789)*42378.78;return v-Math.floor(v)};
function profile(t:number){
 const u=clamp(t)*(knots.length-1),i=Math.min(knots.length-2,Math.floor(u)),f=u-i,A=knots[i]!,B=knots[i+1]!,mix=(j:0|1|2|3|4)=>A[j]+(B[j]-A[j])*f;
 const dx=B[0]-A[0],dz=B[1]-A[1],len=Math.hypot(dx,dz);return {e:mix(0),n:mix(1),width:mix(2),top:mix(3),lower:mix(4),tx:dx/len,tz:dz/len,nx:-dz/len,nz:dx/len};
}
type Lump={t:number;lateral:number;v:number;rx:number;along:number;ry:number;salt:number};
function stamp(d:Survey,s:Lump,sides:number,belts:number,leaves:number){
 const p=profile(s.t),y=p.lower+s.v*(p.top-p.lower),spread=p.width,
  e=p.e+p.nx*s.lateral*spread,n=p.n+p.nz*s.lateral*spread;
 const maxH=Math.min(y-p.lower,p.top-y),ry=Math.min(s.ry,maxH)*(.92+.11*noise(s.salt+39));
 const rx=spread*Math.min(s.rx,1.04-Math.abs(s.lateral)),rt=s.along,phase=noise(s.salt+6)*tau;
 const tinged=(mode==="market"?s.t<.58:mode==="warm"?s.t>.18&&s.t<.89:s.t<.22)&&Math.sin(s.t*18.9+phase*.35)>.1;
 const ink:Ink=tinged?(noise(s.salt+223)>.53?"canopyFadedOchre":"canopyOlive"):noise(s.salt+36)>.46?"canopyCool":"canopyOlive";
 const get=(a:number,lat:number)=>{
  const c=Math.cos(a),sine=Math.sin(a),cs=Math.sin(lat),up=Math.cos(lat);
  const wob=1+cs*(.145*Math.cos(3*a+phase+1.6*lat)+.096*Math.sin(5*a-phase*.7-lat*1.7));
  const dx=cs*c*rx*wob,dz=cs*sine*rt*wob,wx=p.nx*dx+p.tx*dz,wz=p.nz*dx+p.tz*dz;
  return {q:[e+wx,y+(up+.09*cs*Math.sin(a*3+phase))*ry,n+wz] as XYZ,out:[p.nx*c*cs+p.tx*sine*cs,up,p.nz*c*cs+p.tz*sine*cs] as XYZ};
 };
 // Keep the soft interior behind the outer leaves. Interpolated tangent normals are
 // important here: faceted, plaster-lit hulls look like rocks at the real market distance.
 const inner=d.lod==="near"?.905:d.lod==="mid"?.95:1;
 const interior=(q:XYZ):XYZ=>[e+(q[0]-e)*inner,y+(q[1]-y)*inner,n+(q[2]-n)*inner];
 const rings=Array.from({length:belts+1},(_,j)=>Array.from({length:sides},(_,i)=>get(i*tau/sides,Math.PI*j/belts)));
 for(let j=0;j<belts;j++)for(let i=0;i<sides;i++){
  const k=(i+1)%sides,A=rings[j]!,B=rings[j+1]!,away=get((i+.5)*tau/sides,Math.PI*(j+.5)/belts).out;
  const a=A[i]!,b=A[k]!,c=B[k]!,z=B[i]!;
  d.tri(part,"observedFoliageBand",ink,interior(a.q),interior(b.q),interior(c.q),away,[a.out,b.out,c.out]);
  d.tri(part,"observedFoliageBand",ink,interior(a.q),interior(c.q),interior(z.q),away,[a.out,c.out,z.out]);
 }
 // Three tapered leaflets per spray, growing in alternating directions rather than
 // all pointing vertically. The gaps between leaflets at the skyline are actual air.
 for(let j=0;j<leaves;j++){
  const k=s.salt*11+j*7.33,a=noise(k+.3)*tau,lat=.1+2.75*noise(k+130.6),hit=get(a,lat),w=.052+.044*noise(k+193);
  const o=hit.out,lu=Math.hypot(o[0],o[2])||1,ux=o[2]/lu,uz=-o[0]/lu;
  const vx=o[1]*uz,vy=o[2]*ux-o[0]*uz,vz=-o[1]*ux;
  const phi=noise(k+909)*tau,co=Math.cos(phi),si=Math.sin(phi);
  const ta:XYZ=[ux*co+vx*si,vy*si,uz*co+vz*si],cross:XYZ=[-ux*si+vx*co,vy*co,-uz*si+vz*co];
  const P=(u:number,v:number,r:number):XYZ=>[hit.q[0]+ta[0]*u+cross[0]*v+o[0]*r,hit.q[1]+ta[1]*u+cross[1]*v+o[1]*r,hit.q[2]+ta[2]*u+cross[2]*v+o[2]*r];
  for(let lobe=0;lobe<3;lobe++){
   const side=lobe===1?-1:lobe===0?1:.12,base=(lobe-1)*w*.64,delta=w*(.91+noise(k+lobe+1)*.6),dr=w*(.91+noise(k+lobe+666)*.67);
   const b=P(base,0,.016),h=P(base+delta*.50,side*dr*.46+w*.30,.037),tip=P(base+delta,side*dr,.056),l=P(base+delta*.47,side*dr*.44-w*.30,.034);
   const pigment:Ink=tinged&&noise(k+lobe*45)>.40?"canopyOchreLight":noise(k+lobe*16)>.48?"canopyLeafTip":"canopyOlive";
   d.quad(part+".sprays","deciduousLeafSpray",pigment,b,h,tip,l,o);
  }
 }
}
 const near=d.lod==="near",mid=d.lod==="mid",far=!near&&!mid;
 // The band is connected through overlapping irregular low-, mid- and upper-crown
 // volumes. It has NO solid extrusion or flat end planes; gaps transmit small patches
 // of sky, especially between the low northern and taller southern foliage.
 const reduced=mode!=="market";
 const length=knots.slice(1).reduce((s,b,i)=>s+Math.hypot(b[0]-knots[i]![0],b[1]-knots[i]![1]),0);
 const n=reduced?(far?3:Math.max(4,Math.min(8,Math.round(length/1.55)))):far?12:17;
 const belts=reduced?(far?2:near?4:3):far?3:near?5:4,sides=reduced?(far?5:near?7:6):far?6:near?9:7;
 for(let i=0;i<n;i++){
  const t=.026+.949*(i+.16*Math.sin(i*1.87))/(n-1),salt=i+3;
  stamp(d,{t,lateral:.03*Math.sin(i*2.1),v:.49,rx:.80,along:(reduced?Math.min(1.3,.29+.66*length/(n-1)):far?1.74:1.45),ry:4.8,salt},sides,belts,near?(reduced?3:5):0);
  // Top lobes share the same broad profile in every LOD.
  stamp(d,{t:clamp(t+.014*Math.cos(i*1.2)),lateral:.28*Math.sin(i*1.42+.8),v:.835,rx:.63,along:(reduced?.64:1.04)+.48*noise(salt+98),ry:2.35,salt:salt+60},sides,belts,near?(reduced?5:12):0);
 }
 const facets=reduced?(near?n*2:mid?n:0):near?68:mid?32:0;
 for(let i=0;i<facets;i++){const salt=i+125,t=.028+.944*(i+.37*noise(salt+55))/facets,side=(i%2?1:-1)*(.39+.24*noise(salt+6));
  stamp(d,{t,lateral:side,v:.23+.50*noise(salt+9),rx:.33+.18*noise(salt+7),along:.55+.61*noise(salt+33),ry:.58+.85*noise(salt+48),salt},reduced?(near?6:5):near?8:6,reduced?3:near?4:3,near?(reduced?4:13):0);
 }
}
