/** The debris lives in the same three-dimensional chart as the section, not
 * in a camera projection or an atlas. A chip meeting the next triangle
 * therefore remains the same chip, including on a detached fragment. */
export const laminateTools = `
vec3 coreHash(vec3 p) {
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
// Tetrahedral interpolation, four hashes per sample. Partial easing retains
// angular creases across simplex boundaries without a blocky lattice edge.
// The largest coordinate advances first; ties use cyclic ordering so the
// simplex vertices on either side of a diagonal have matching values.
vec3 coreTear(vec3 p) {
  vec3 c=floor(p),f=p-c;
  f=mix(f,f*f*(3.-2.*f),.62);
  vec3 ge=step(f.yzx,f);
  vec3 a=ge*(1.-ge.zxy);
  vec3 b=max(ge,1.-ge.zxy);
  float hi=max(f.x,max(f.y,f.z)),lo=min(f.x,min(f.y,f.z));
  float mid=f.x+f.y+f.z-hi-lo;
  return (1.-hi)*coreHash(c)+(hi-mid)*coreHash(c+a)
    +(mid-lo)*coreHash(c+b)+lo*coreHash(c+1.)-.5;
}
// Sample a thick, buckled sheet in a torn stack. Thickness, clipping and
// exposed nickel margins vary independently. Return pigment and height,
// not a painted chamfer: a glint only appears under the actual PBR light.
vec2 coreFlake(vec3 sampleValue,float nick) {
  float span=abs(sampleValue.x+.24*sampleValue.y);
  float cut=min(.077+.119*sampleValue.z-span,sampleValue.y+.105+nick);
  float plate=smoothstep(-.021,.026,cut);
  float lip=1.-smoothstep(.003,.03,abs(cut));
  float peel=plate*(.75+1.18*sampleValue.z+.58*sampleValue.y);
  return vec2(peel+.88*lip,.47*peel+.23*plate+.38*lip);
}
// A small torn strip in an independently oriented local frame. Taper to
// zero before the hash can change at a cell boundary. Overlap three fields
// on different axes and scales to avoid an array of isolated plates.
vec3 coreScrap(vec3 at,float warp,float nick) {
  vec3 f=fract(at)-.5;
  vec3 r=coreHash(floor(at)+.17);
  vec3 a=normalize(r-.5+vec3(.001,.013,.007));
  vec3 b=normalize(cross(a,abs(a.z)<.8 ? vec3(0.,0.,1.) : vec3(0.,1.,0.)));
  vec3 c=cross(a,b);
  float s=dot(f,a),t=dot(f,b),u=dot(f,c);
  float shear=r.x-.5;
  float edgeRow=t-(.09+.23*r.x)*warp+s*shear*.37;
  float lip=edgeRow+s*(r.z-.43)*.51+.051*nick;
  float top=u+.25*s+.21*warp-(.12+.33*r.z)*abs(s);
  // Flattened strips, pinched sheet ends and folded channel sections
  // use independent cuts; no identical cross engraved on each piece.
  float taper=abs(edgeRow)-(.075+.16*r.y)*(1.+s*shear*2.);
  float clipLength=abs(s+.16*edgeRow)-(.32+.17*r.z)-.18*nick;
  float d=max(max(clipLength,taper), abs(top)-.21-.13*r.x);
  float clip=.5-max(abs(f.x),max(abs(f.y),abs(f.z)));
  float rim=1.-smoothstep(.004,.054,abs(d));
  float mask=(1.-smoothstep(-.037,.007,d))*smoothstep(0.,.078,clip);
  float ridge=(1.-smoothstep(.004,.048,abs(lip+.24*top-.13*shear)))
    *smoothstep(-.15,.14,nick+.22-r.z*.31);
  float groove=abs(s+.17*nick-.16*r.z+.27*top);
  float seam=(1.-smoothstep(.004,.018,groove))*smoothstep(.38,.72,r.x);
  float fold=r.y>.55 ? abs(lip) : -abs(edgeRow+.022);
  float torn=.52+1.76*r.x+1.42*top+1.82*rim+.86*ridge+nick*.47;
  float height=.033+.18*top+.096*edgeRow+.253*fold+.019*ridge+.018*rim;
  return vec3(torn*(1.-.54*seam),height-.013*seam,mask);
}
// Short strands cross over one another before disappearing into the fold.
// Break the ridges locally rather than printing uninterrupted long cables.
vec2 coreSwage(vec3 fold,float grain) {
  float track=fold.x+.14*fold.y+.102*grain;
  float run=smoothstep(.045,.21,fold.y+grain*.66-.18*abs(fold.z));
  float flank=abs(track)*8.8;
  float body=1.-smoothstep(.76,1.05,flank);
  float phase=track*(53.+24.*fold.z);
  float halfRound=.5+.5*cos(phase*2.);
  return run*body*vec2(.24+1.47*halfRound,.42+.37*halfRound);
}
`;

/** For exposed stock only. Grain strength modulates neutral material pigment
 * and relief, never ambient occlusion, radiance, opacity or the silhouette. */
export const laminateFinish = `
  vec3 q=detailPoint;
  vec3 qx=dFdx(q),qy=dFdy(q);
  float footprint=max(length(qx),length(qy));
  float broad=1.-smoothstep(.095,.62,footprint);
  float broken=1.-smoothstep(.021,.12,footprint);
  float threads=1.-smoothstep(.004,.024,footprint);
  float powder=1.-smoothstep(.002,.014,footprint);
  float bevel=1.-smoothstep(.012,.074,footprint);
  // Incommensurate, nonparallel shears; the same seam cannot keep running
  // through all scales. Only the coarse warp is shared between the layers.
  vec3 p=vec3(dot(q,vec3(.87,.27,-.41)),dot(q,vec3(-.38,.89,.19)),dot(q,vec3(.45,-.08,.83)));
  vec3 buckle=coreTear(p*.41);
  vec3 stock=p*.62+.27*buckle;
  vec3 block=coreTear(stock*vec3(.93,1.73,.85)+3.19);
  vec3 creases=coreTear((stock.zxy+.27*stock)*vec3(2.57,1.54,2.12)+5.3);
  vec3 splinters=coreTear((stock.yzx-.49*stock)*vec3(3.6,5.21,3.2)-6.1);
  vec3 chips=coreTear((stock.xzy+.35*stock.zyx)*vec3(8.6,6.4,7.7)+17.3);
  vec2 sheets=coreFlake(block,creases.z*.19);
  vec2 shards=coreFlake(creases,splinters.y*.19)+.72*coreFlake(splinters,chips.x*.3);
  vec3 weave=mix(block.yzx,block.zxy,smoothstep(-.11,.12,buckle.x));
  vec2 strands=coreSwage(weave,creases.y)+.74*coreSwage(creases.zxy,splinters.y);
  vec2 filings=coreFlake(chips,0.);
  vec3 rind=coreScrap(stock.zxy*1.34+vec3(.27,.16,.22)*block,.64*creases.z,splinters.x);
  vec3 plates=coreScrap((stock.yzx-.54*stock)*2.17+.19*block,.58*splinters.y,creases.y);
  vec3 rods=coreScrap((stock.xzy+.31*stock)*3.24,.49*chips.x,splinters.y);
  float oxide=.41+.31*block.z+.36*buckle.z;
  float steel=oxide+.91*sheets.x+broken*(.76*shards.x+.28*creases.x)
     +threads*(.93*strands.x+.45*filings.x+.24*splinters.x);
  steel=mix(steel,rind.x,rind.z*broken);
  steel=mix(steel,plates.x,plates.z*broken);
  steel=mix(steel,rods.x,rods.z*threads);
  // Suppress steep margins before their *normal* collapses to one pixel.
  // Keep the lower frequency sheet pigment visible a little longer. Form
  // each derivative before multiplying by a derivative-derived footprint.
  vec2 relief=detailBand(.28*block.x+.14*buckle.y+.072*sheets.y).yz*broad
    +detailBand(.026*shards.y+.083*creases.z).yz*broken
    +detailBand(.011*strands.y+.004*filings.y+.017*splinters.x).yz*threads;
  vec2 folded=detailBand(rind.y*rind.z*1.62+plates.y*plates.z).yz;
  relief=mix(relief,folded,max(rind.z,plates.z)*bevel);
  relief=mix(relief,detailBand(rods.y*rods.z*.64).yz,rods.z*threads);
  #ifdef SCENURGY_LAMINATE_HD
    vec3 burrs=coreTear((p.yxz-.57*stock.zxy)*vec3(9.,12.,8.)+.11*chips);
    vec2 swarf=coreFlake(burrs,buckle.x*.29);
    steel+=powder*(.23*swarf.x+.42*burrs.z);
    relief+=detailBand(.0019*swarf.y+.004*burrs.z).yz*powder;
  #endif
  surfaceAlbedo=clamp(surfaceAlbedo*mix(1.,clamp(steel,.075,4.8),broad*detailAmount),0.,1.);
  // Transform the two unfiltered height derivatives back through the
  // reciprocal surface basis. Taking a screen-axis vector sum would flatten
  // the relief under oblique views. Convert world spans to chart pitches:
  // a scaled model or a rotating chunk still carries the same asperities.
  vec3 vx=dFdx(vPositionW),vy=dFdy(vPositionW);
  float toChart=sqrt((dot(qx,qx)+dot(qy,qy))/max(1.e-18,dot(vx,vx)+dot(vy,vy)));
  vec3 across=cross(vy,normalW),along=cross(normalW,vx);
  float area=dot(vx,across);
  float safeArea=max(abs(area),.035*(dot(vx,vx)+dot(vy,vy)));
  vec3 slope=(across*relief.x+along*relief.y)*sign(area)/max(1.e-16,safeArea*toChart);
  // Avoid flipping the perturbed normal on subpixel slivers at a fold.
  normalW=normalize(normalW-detailAmount*slope*inversesqrt(1.+.31*dot(slope,slope)));
`;
