import { cellularFinish } from "./honeycomb";
import { bundleFinish } from "./bundles";
import { machineryFinish } from "./machinery";
/** Fresh section, in authored model metres. The fourth coordinate selects
 * the exposed core and never modifies opacity, emissive colour or lighting.
 * Work is limited to newly exposed fragments in one ordinary PBR draw. */
export const sectionFinish = `
  vec3 coreP=detailPoint.xyz;
  float coreKind=floor(detailPoint.w+0.5);
  vec3 coreDx=dFdx(coreP),coreDy=dFdy(coreP);
  float corePixel=max(length(coreDx),length(coreDy));
  if(coreKind>5.5) {
    vec2 slopes;
    if(coreKind>6.5) {
      ${cellularFinish}
    } else {
      ${bundleFinish}
    }
    // Shared chart metric: the same physical slope on both the exposed
    // stock and the detached piece, even if their transforms now differ.
    vec3 wx=dFdx(vPositionW),wy=dFdy(vPositionW);
    float ratio=sqrt((dot(coreDx,coreDx)+dot(coreDy,coreDy))/
      max(1.e-16,dot(wx,wx)+dot(wy,wy)));
    wx*=ratio; wy*=ratio;
    vec3 tx=cross(wy,normalW),ty=cross(normalW,wx);
    float jac=dot(wx,tx);
    vec3 slope=(tx*slopes.x+ty*slopes.y)*sign(jac)/
      max(1.e-16,max(abs(jac),.055*(dot(wx,wx)+dot(wy,wy))));
    normalW=normalize(normalW-detailAmount*slope*inversesqrt(1.+.55*dot(slope,slope)));
  } else if(coreKind>4.5) {
    ${machineryFinish}
  } else {
  float coarse=1.-smoothstep(.012,.075,corePixel);
  float fine=1.-smoothstep(.002,.014,corePixel);
  float mass=0.,grain=0.;
  vec3 tint=vec3(1.);
  if(coreKind<.5) {
    // Broken metallic grain, direction changes between the two scales.
    mass=detailNoise(coreP*vec3(47.,25.,41.));
    grain=detailNoise((coreP.yzx+coreP*.31)*vec3(217.,96.,176.));
  } else if(coreKind<1.5) {
    // Split timber is mostly long fibres. A lightly wandering growth
    // line is a secondary hint, not evenly spaced dark stripes across
    // every cut. Preserve the same bind-space field across triangles.
    float fibres=detailNoise(coreP*vec3(51.,3.8,43.));
    float rings=length(coreP.xz+.004*vec2(sin(coreP.y*2.),cos(coreP.y*2.4)));
    float warped=rings*189.+1.5*fibres;
    mass=.25*fibres+.065*sin(warped);
    grain=.56*detailNoise(coreP*vec3(275.,10.,253.));
    tint=vec3(.92,.97,1.);
  } else if(coreKind<2.5) {
    // Mineral inclusions at two scales, with dark voids between grains.
    float aggregate=detailNoise(coreP*63.);
    mass=.57*aggregate+.2*smoothstep(.19,.42,aggregate);
    grain=detailNoise(coreP*266.);
    tint=vec3(.91,.96,1.);
  } else if(coreKind<3.5) {
    // No opaque pigment masquerading as glazing. This colours only the
    // small cut edge; broad fracture pieces retain their source opacity.
    mass=.21*detailNoise(coreP*145.);
    grain=0.;
    tint=vec3(.7,.9,1.);
  } else {
    mass=.32*sin((coreP.y+coreP.x*.16)*194.);
    grain=.41*detailNoise(coreP*217.);
    tint=vec3(.81,.93,1.);
  }
  float patternValue=coarse*mass+fine*grain*.47;
  surfaceAlbedo=clamp(surfaceAlbedo*(vec3(1.)+detailAmount*tint*patternValue),0.,1.);
  // Derive relief before applying the screen-derived attenuation weights.
  vec2 slope=detailBand(mass).yz*coarse+detailBand(grain).yz*fine*.26;
  vec3 vx=dFdx(vPositionW), vy=dFdy(vPositionW);
  vec3 across=cross(vy,normalW),along=cross(normalW,vx);
  float area=dot(vx,across);
  vec3 relief=(across*slope.x+along*slope.y)*sign(area)
    /max(1.e-16,max(abs(area),.05*(dot(vx,vx)+dot(vy,vy))));
  normalW=normalize(normalW-.0022*detailAmount*relief*inversesqrt(1.+.08*dot(relief,relief)));
  }
`;
