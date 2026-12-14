/** Crushed equipment bays. Smoothly warped runners lie beneath overlapping
 * bands of sheared, crimped sheet. This is a continuous local volume field,
 * not an array of prepainted plates or a shell behind the damage surface.
 * Pigment is neutral; slope responds to the actual lights of the viewer. */
export const machineryFinish = `
  float rackBand=1.-smoothstep(.15,.65,corePixel);
  float foldBand=1.-smoothstep(.041,.19,corePixel);
  float cableBand=1.-smoothstep(.008,.048,corePixel);
  vec3 bend=coreTear(coreP*vec3(.39,.43,.21)+11.2);
  vec3 tray=coreP+.36*bend+.16*coreP.zxy;
  vec3 rack=coreTear(tray*vec3(1.05,1.64,.67)+1.13);
  vec3 sheared=coreTear((tray.yzx+.24*tray)*vec3(2.6,2.3,4.5)+.27*rack);
  vec3 packing=coreTear((tray.zxy-.31*tray.yzx)*vec3(7.1,9.4,6.3)+.32*sheared);
  // Broken metal folds clip the runners. At a free edge the bright metal
  // margin has a different width from the dent on the other side of it.
  float slot=rack.x+.35*rack.z+.09*sheared.y;
  float flange=1.-smoothstep(.014,.083,abs(abs(slot)-.14));
  float lip=1.-smoothstep(.014,.064,abs(sheared.y+.26*sheared.x));
  float cover=smoothstep(-.054,.034,sheared.x+.39*rack.z);
  float trayHeight=.43*rack.y+.56*flange+.36*smoothstep(.06,.15,slot);
  // The harness is thickest under bent flanges. Its strand count depends
  // on local compression; adjacent troughs do not share a repeated tile.
  float run=(tray.x+.31*tray.y+.21*tray.z+.18*bend.y+.078*rack.x);
  float conduit=.5+.5*cos(8.1*run+3.*bend.z);
  float cables=conduit*(1.-cover);
  float strand=.5+.5*cos(79.*run+11.*rack.y+4.*sheared.z);
  float enamel=1.+rackBand*(1.11*trayHeight+.57*cables-.39)
    +foldBand*(1.22*lip*cover+1.31*sheared.z+.81*cables-.29)
    +cableBand*(.97*strand*cables+.85*packing.y-.11);
  surfaceAlbedo=clamp(surfaceAlbedo*mix(1.,clamp(enamel,.16,2.68),detailAmount),0.,1.);
  // Reconstruct the tangent-plane gradient in chart units. The limit on
  // slope keeps the visible silhouette stable under a grazing camera.
  vec2 relief=detailBand(.19*trayHeight+.077*cables).yz*rackBand
    +detailBand(.043*lip*cover+.078*sheared.x+.035*cables).yz*foldBand
    +detailBand(.009*strand*cables+.011*packing.y).yz*cableBand;
  vec3 vx=dFdx(vPositionW),vy=dFdy(vPositionW);
  float toChart=sqrt((dot(coreDx,coreDx)+dot(coreDy,coreDy))/
    max(1.e-16,dot(vx,vx)+dot(vy,vy)));
  vec3 across=cross(vy,normalW),along=cross(normalW,vx);
  float area=dot(vx,across);
  float safeArea=max(abs(area),.05*(dot(vx,vx)+dot(vy,vy)));
  vec3 slope=(across*relief.x+along*relief.y)*sign(area)/max(1.e-16,safeArea*toChart);
  normalW=normalize(normalW-detailAmount*slope*inversesqrt(1.+.48*dot(slope,slope)));
`;
