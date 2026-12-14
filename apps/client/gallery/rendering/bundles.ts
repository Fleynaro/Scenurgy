/** Exposed trunking: long bent conduits in a broken ceramic matrix, with
 * cross-ties and a finer coil inside the larger channels. None of the bands
 * represent illumination. Both pigment and gradient live in the original
 * three-dimensional stock, so two sides of a tear agree after separation. */
export const bundleFinish = `
  float pipeBand=1.-smoothstep(.11,.58,corePixel);
  float braidBand=1.-smoothstep(.026,.135,corePixel);
  float wireBand=1.-smoothstep(.005,.031,corePixel);

  // Vary the cross-section separately from the route. A common shear runs
  // continuously through several adjacent courses; relief dies away at a
  // fractured end rather than printing parallel ruled lines on every face.
  vec3 buckling=coreTear(coreP*vec3(.31,.43,.19)+3.64);
  vec3 bus=coreP+vec3(.31,.26,.18)*buckling+.15*coreP.yzx;
  vec3 ceramic=coreTear(bus*vec3(1.07,1.85,.78)+.28);
  vec3 runs=coreTear(bus*vec3(.83,1.13,.26)-5.23);
  vec3 ties=coreTear(bus.zxy*vec3(3.6,.8,.63)+1.44);
  float course=runs.x+.22*runs.y;
  float field=smoothstep(-.27,.16,runs.z+.52*ceramic.z);
  float span=course/(.148+.11*runs.y);
  float pipe=sqrt(max(0.,1.-span*span))*field;
  float cuff=(1.-smoothstep(.024,.077,abs(ties.x)))*field;
  float wire=.5+.5*cos(course*111.+1.6*ties.y);
  float strand=pipe*wire*(1.-cuff);
  vec3 grit=coreTear(bus*vec3(12.,8.,6.));
  float filler=abs(ceramic.x+.37*ceramic.z);
  float insulation=1.-smoothstep(.022,.091,filler);
  float pigment=pipeBand*(.8*buckling.z+.96*pipe-.2)
    +braidBand*(1.26*cuff*pipe+.79*ceramic.y+.55*insulation-.22)
    +wireBand*(.92*strand+.49*grit.y);
  surfaceAlbedo=clamp(surfaceAlbedo*max(.28,1.+detailAmount*pigment),0.,1.);

  // Scale the output-space derivatives back to the local section pitch.
  // A capital ship and a scale model expose equally deep virtual relief;
  // subpixel strands disappear *before* they can shimmer under a moving light.
  vec2 slopes=detailBand(.21*pipe+.16*buckling.x).yz*pipeBand
    +detailBand(.051*cuff*pipe+.041*insulation+.068*ceramic.y).yz*braidBand
    +detailBand(.012*strand+.012*grit.z).yz*wireBand;
  vec3 wx=dFdx(vPositionW),wy=dFdy(vPositionW);
  float ratio=sqrt((dot(coreDx,coreDx)+dot(coreDy,coreDy))/
    max(1.e-16,dot(wx,wx)+dot(wy,wy)));
  wx*=ratio; wy*=ratio;
  vec3 tx=cross(wy,normalW),ty=cross(normalW,wx);
  float jac=dot(wx,tx);
  vec3 slope=(tx*slopes.x+ty*slopes.y)*sign(jac)/
    max(1.e-16,max(abs(jac),.055*(dot(wx,wx)+dot(wy,wy))));
  normalW=normalize(normalW-detailAmount*slope*inversesqrt(1.+.55*dot(slope,slope)));
`;
