import {
  PANEL_ENTRY_BASE, PANEL_ENTRY_FRACTION, PANEL_ENTRY_PERIODS, PANEL_ENTRY_SECTIONS,
} from "@scenurgy/generation-pack/preview/panel-entry";

/** Decode only the distinct panel range. The existing trapezoid and opt-in
 * House atlas continue to send ordinary positive effective width. */
export const panelTag = `courseWidth <= -${PANEL_ENTRY_BASE.toFixed(1)}`;
export const panelDefinitions = `
vec3 panelRecipe(float tag) {
  float code=floor(-tag+.5)-${PANEL_ENTRY_BASE.toFixed(1)};
  float index=floor(code/${PANEL_ENTRY_FRACTION.toFixed(1)});
  float sections=1.+floor(index/${PANEL_ENTRY_PERIODS.toFixed(1)});
  float periods=1.+mod(index,${PANEL_ENTRY_PERIODS.toFixed(1)});
  float share=mod(code,${PANEL_ENTRY_FRACTION.toFixed(1)})/${PANEL_ENTRY_FRACTION.toFixed(1)};
  return vec3(periods/sections,share,sections);
}`;
/** Use the already present neutral texture gutter in the derivative-free path. */
export const panelFallback = `
if(vCourseWidth<0. && courseUV.y>=0. && courseUV.y<1.) {
  vec3 panel=panelRecipe(vCourseWidth);
  if(abs(fract(courseUV.x/panel.x)-.5)<panel.y*.5) legacyCourseUV=vec2(0.);
}`;

/** Subtract the EXACT intersection of the old bay window and the stair core
 * at first-storey height. Filtering the two masks separately would be wrong
 * when a distant fragment straddles neighboring glazing and masonry. */
export const panelFilter = `
if(vCourseWidth<0. && bayLo.y<1. && bayHi.y>0.) {
  vec3 panel=panelRecipe(vCourseWidth);
  float h=max(0.,min(bayHi.y,vGroundBay.z)-max(bayLo.y,vGroundBay.y));
  if(h>0.) {
    float first=max(0.,floor(bayLo.x/panel.x));
    float erased=0.;
    for(int j=0;j<${String(PANEL_ENTRY_SECTIONS)};j++) {
      float k=first+float(j);
      if(k>=panel.z || k*panel.x>=bayHi.x) break;
      float mid=(k+.5)*panel.x;
      float lo=max(mid-.5*panel.x*panel.y,bayLo.x);
      float hi=min(mid+.5*panel.x*panel.y,bayHi.x);
      if(hi>lo) {
        erased+=(bayIntegral(vec2(hi,0.),startBay,sizeBay)-
                 bayIntegral(vec2(lo,0.),startBay,sizeBay)).x;
      }
    }
    glassArea-=erased*h/(pixelBay.x*pixelBay.y);
  }
}`;
