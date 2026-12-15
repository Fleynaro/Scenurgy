import { ENTRY_TEXELS } from "@scenurgy/generation-pack/preview/entry-courses";

/** Linear byte decoding and analytic area integration, after legacy bayIntegral
 * is declared. Both axes filter in face coordinates, not screen distance.
 * A footprint straddling two storeys accumulates their separate contributions. */
export const entryDefinitions = `
#ifdef SCENURGY_ENTRIES
uniform sampler2D scEntryRuns;
vec4 entryBytes(float col) {
  return floor(texture2D(scEntryRuns,
    vec2((col+.5)/${String(ENTRY_TEXELS)}.,(floor(vEntrySlot+.5)-.5)/scEntryRows)
  )*255.+.5);
}
vec2 entryPair(vec4 b) { return vec2(dot(b.xy,vec2(256.,1.)),dot(b.zw,vec2(256.,1.)))/65535.; }
float entryPrimitive(float t,float w) {
  return floor(t)*w + clamp(fract(t)-(1.-w)*.5,0.,w);
}
float entryRun(vec2 run,vec2 dial,vec2 range) {
  if (dial.x<1. || run.y<=run.x) return 0.;
  float gain=dial.x/(run.y-run.x);
  vec2 t=(clamp(range,vec2(run.x),vec2(run.y))-run.x)*gain;
  float w=dial.y/255.;
  return (entryPrimitive(t.y,w)-entryPrimitive(t.x,w))/gain;
}
float entryCorrection(vec2 a,vec2 b,vec2 pixel,vec3 bay,float legacy,vec4 header,int row) {
  float mode=row==0 ? header.y : header.z;
  float floorY=float(row);
  float glassY=max(0.,min(b.y,floorY+bay.z)-max(a.y,floorY+bay.y));
  if (mode<.5 || glassY<=0.) return 0.;
  float col=1.+4.*floorY;
  float pitch=max(1.,header.w);
  vec2 leftRight=vec2(a.x,b.x)/pitch;
  if (mode>1.5) {
    // A guard-only row removes exactly the old glass intersecting its door,
    // but keeps the regular grid outside the independently known opening.
    vec2 guard=entryPair(entryBytes(col))*pitch;
    vec2 t=clamp(vec2(a.x,b.x),vec2(guard.x),vec2(guard.y));
    float hidden=entryPrimitive(t.y,bay.x)-entryPrimitive(t.x,bay.x);
    return -hidden/pixel.x*glassY/pixel.y;
  }
  vec4 d=entryBytes(col+3.);
  float area=entryRun(entryPair(entryBytes(col+1.)),d.xy,leftRight)
           + entryRun(entryPair(entryBytes(col+2.)),d.zw,leftRight);
  return (area*pitch/pixel.x-legacy)*glassY/pixel.y;
}
#endif
`;

/** Only tagged faces and footprints intersecting the two front rows sample.
 * Metadata-free stock keeps the exact existing analytic window function. */
export const entryFilter = `
#ifdef SCENURGY_ENTRIES
if (vEntrySlot>=.5 && vEntrySlot<scEntryRows+.5 && bayLo.y<2. && bayHi.y>0.) {
  vec4 header=entryBytes(0.);
  if (header.x==1.) {
    glassArea+=entryCorrection(bayLo,bayHi,pixelBay,vGroundBay,filledBay.x,header,0);
    glassArea+=entryCorrection(bayLo,bayHi,pixelBay,vUpperBay,filledBay.x,header,1);
  }
}
#endif
`;
