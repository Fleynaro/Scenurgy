import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";

/** Street-level public playground which is actually present on the north end of the #8A frontage.
 * (u,v) is the independent local frame of archived road 6515563; no object is put at the
 * panorama origin. Six cameras constrain the coloured tower, slide toe and timber sand pit.
 * Hand-traced edges are estimates, not measured construction dimensions. */
export function drawEightAPlay(s:Survey,at:(u:number,v:number)=>XZ){
 const p=(u:number,v:number,y:number):XYZ=>{const [e,n]=at(u,v);return [e,y,n]};const g=.055;
 const orig=at(0,0),east=at(0,1),north=at(1,0),a:XZ=[north[0]-orig[0],north[1]-orig[1]],b:XZ=[east[0]-orig[0],east[1]-orig[1]];
 const id="nc8street.play.",lod=s.lod==="near"?0:s.lod==="mid"?1:2;
 const rod=(key:string,kind:string,ink:Ink,u0:number,v0:number,y0:number,u1:number,v1:number,y1:number,r:number)=>{
  s.rod(id+key,kind,ink,p(u0,v0,y0),p(u1,v1,y1),r,r,lod===0?7:lod===1?5:4);};
 const box=(key:string,kind:string,ink:Ink,u:number,v:number,y:number,w:number,h:number,d:number)=>{
  s.box(id+key,kind,ink,p(u,v,y),a,b,w,h,d);};
 // Slightly clipped upper corners of the red/yellow cheek boards. The area below
 // the platform is air; the slim red legs and ladder are independently modeled.
 const tu=106.92,tv=8.91,w=.72,deck=1.09;
 for(const sign of [-1,1]){
  const u=tu+sign*w/2,ink=sign<0?"yellow":"red",tip=sign<0?1.99:2.08;
  const ring:XZ[]=[[tv-.46,deck+.025],[tv+.45,deck+.025],[tv+.46,tip-.21],[tv+.33,tip],[tv-.28,tip],[tv-.46,tip-.16]];
  for(const f of [-1,1]){
   const side=u+f*.023,normal:XYZ=[a[0]*f,0,a[1]*f];
   for(let j=2;j<ring.length;j++){const point=(i:number)=>p(side,...ring[i]!);s.tri(id+"slide.side."+sign,"slideCheek",ink,point(0),point(j-1),point(j),normal);}}
  for(let j=0;j<ring.length;j++){const q=ring[j]!,r=ring[(j+1)%ring.length]!,dv=r[0]-q[0],dh=r[1]-q[1];
   s.quad(id+"slide.side."+sign,"slideCheek",ink,p(u-.023,...q),p(u+.023,...q),p(u+.023,...r),p(u-.023,...r),[dh*b[0],-dv,dh*b[1]]);}
  for(const t of [-1,1])rod("slide.legs","slideSupport","red",u,tv+t*.38,g,u,tv+t*.38,deck+.045,.035);
  const fu=tu+sign*.252;rod("slide.ladder.upright","slideLadder","red",fu,tv-.95,g,fu,tv-.36,deck+.10,.021);
 }
 box("slide.landing","slideDeck","balconyBrick",tu,tv,deck,w,.085,.89);
 const shape:XZ[]=[[tv+.38,deck+.035],[tv+.60,deck+.01],[tv+1.23,.66],[tv+1.74,.35],[tv+1.98,.25],[tv+2.18,.245]];
 for(let j=1;j<shape.length;j++){const [v0,y0]=shape[j-1]!,[v1,y1]=shape[j]!,q=.268;
  s.quad(id+"slide.chute","slideChute","blue",p(tu-q,v0,y0),p(tu+q,v0,y0),p(tu+q,v1,y1),p(tu-q,v1,y1),[0,1,0]);
  s.quad(id+"slide.underside","slideChute","darkBlue",p(tu-q,v0,y0-.023),p(tu+q,v0,y0-.023),p(tu+q,v1,y1-.023),p(tu-q,v1,y1-.023),[0,-1,0]);
  for(const sign of [-1,1]){const u=tu+q*sign;
   s.quad(id+"slide.lip","slideRim","blue",p(u,v0,y0-.023),p(u,v1,y1-.023),p(u,v1,y1+.088),p(u,v0,y0+.088),[a[0]*sign,0,a[1]*sign]);
   if(lod===0)rod("slide.rolled-edge","slideRim","blue",u,v0,y0+.085,u,v1,y1+.085,.012);}}
 if(lod<2){for(let i=1;i<=4;i++){const t=i/5,v=tv-.95+.59*t;rod("slide.rung","slideLadder","zinc",tu-.251,v,g+1.11*t,tu+.251,v,g+1.11*t,.020);}
  // Two legs hold the curved run-out above the ground.
  for(const h of [-1,1])rod("slide.foot","slideSupport","darkBlue",tu+h*.217,tv+1.86,g,tu+h*.217,tv+1.86,.315,.025);}
 // Low box, not a featureless filled timber cube: even far retains four planks
 // and an independently shaded granular soil surface just below the rim.
 const su=102.59,sv=8.86,sx=1.98,sz=1.54,bw=.097,rim=.18;
 for(const h of [-1,1]){
  box("sandpit.edge-u","sandboxBoard","creamSlat",su+h*(sx-bw)/2,sv,g+rim/2,bw,rim,sz);
  box("sandpit.edge-v","sandboxBoard","creamSlat",su,sv+h*(sz-bw)/2,g+rim/2,sx-2*bw,rim,bw);}
 s.quad(id+"sandpit.fill","sandboxFill","courtyardPaver",p(su-sx/2+bw,sv-sz/2+bw,g+.09),p(su+sx/2-bw,sv-sz/2+bw,g+.09),p(su+sx/2-bw,sv+sz/2-bw,g+.09),p(su-sx/2+bw,sv+sz/2-bw,g+.09),[0,1,0]);
 // Only the two identifiable side frames are included; do not infer seats or
 // ropes which are not legible from the archived public street.
 const support=(name:string,u:number,v:number,height:number,span:number,ink:Ink,beam:Ink)=>{
  for(const side of [-1,1])for(const foot of [-1,1])rod(name+".legs","playFrameSupport",ink,u+side*span/2,v+foot*.65,g,u+side*span/2,v,height,.028);
  rod(name+".cross","playFrameCrossbar",beam,u-span/2-.05,v,height,u+span/2+.05,v,height,.035);};
 support("south-frame",95.27,7.86,1.77,1.62,"red","yellow");
 support("north-frame",110.58,10.48,1.77,1.71,"darkBlue","darkBlue");
 // Wire frontage, not a solid barrier. Only its clearly seen street run is
 // shown; we make no claim about unseen perimeter, openings, or access.
 const stations:XZ[]=[[94.96,6.42],[97.46,6.19],[100.02,6.00],[102.53,5.88],[104.98,5.83],[107.47,5.89],[109.97,6.05],[112.36,6.04]];
 for(let i=0;i<stations.length;i++){const [u,v]=stations[i]!;
  rod("wire.posts","publicPlayBorder","weatheredGreenRoof",u,v,g,u,v,1.22,.024);
  if(!i)continue;const [j,k]=stations[i-1]!;
  for(const y of lod===0?[.15,.42,.7,.97,1.10]:lod===1?[.15,.66,1.10]:[1.10])
   rod("wire.horizontal","publicPlayWire","weatheredGreenRoof",j,k,y,u,v,y,lod===2?.014:.009);
  if(lod<2){const count=lod===0?11:4;
   for(let q=1;q<=count;q++){const t=q/(count+1),uu=j+(u-j)*t,vv=k+(v-k)*t;rod("wire.vertical","publicPlayWire","weatheredGreenRoof",uu,vv,.15,uu,vv,1.10,.007);}}}
}
