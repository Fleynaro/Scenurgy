/** Braced cellular stock. A warped hexagonal extrusion contains crushed
 * foil cells and irregular cross-webs instead of long pipe runs. Use a
 * single bind-space field on the liner, the fractured shell and moving
 * pieces. Pigment, not a baked light, differentiates the nickel edges. */
export const cellularFinish = `
  float webBand=1.-smoothstep(.095,.53,corePixel);
  float cellBand=1.-smoothstep(.024,.145,corePixel);
  float foilBand=1.-smoothstep(.006,.031,corePixel);
  vec3 strain=coreTear(.44*coreP+1.25);
  vec3 shifted=coreP+.17*coreP.zxy+.29*strain;
  vec3 crush=coreTear(shifted*vec3(.78,.96,1.56)-1.53);
  // Offset rows of regular hexagons have two rectangular sublattices.
  // Evaluate the nearest cell with a pair of dot products, not a search.
  // The long axis is deliberately oblique so transverse and lengthwise
  // tears expose different structure, even along parallel exterior panels.
  vec2 lattice=vec2(1.,1.732051);
  vec2 st=shifted.xy+vec2(.34,-.27)*shifted.z+.07*crush.yz;
  vec2 a=mod(st,lattice)-.5*lattice;
  vec2 b=mod(st+.5*lattice,lattice)-.5*lattice;
  vec2 cell=abs(dot(a,a)<dot(b,b)?a:b);
  float edge=.5-max(cell.x,dot(cell,vec2(.5,.8660254)));
  float lip=1.-smoothstep(.016,.072,edge);
  float web=(1.-smoothstep(.044,.173,edge))*smoothstep(-.31,.18,crush.z+.19);
  float shelf=1.-smoothstep(.054,.18,abs(crush.x+.23*crush.y));
  vec3 foil=coreTear(shifted*vec3(7.2,5.4,11.7)+2.61);
  float splinters=1.-smoothstep(.018,.084,abs(foil.x+.35*foil.z));
  float pigment=webBand*(1.61*strain.z+.86*web+.91*crush.y-.24)
    +cellBand*(1.25*lip+.63*shelf-.31)
    +foilBand*(.94*foil.y+.58*splinters-.1);
  surfaceAlbedo=clamp(surfaceAlbedo*max(.22,1.+detailAmount*pigment),0.,1.);

  // Differentiate unfiltered height, not the screen-space fade. Scale the
  // reciprocal basis into chart units so the material survives resizing.
  slopes=detailBand(.17*web+.14*crush.y+.18*strain.x).yz*webBand
    +detailBand(.028*lip+.043*shelf).yz*cellBand
    +detailBand(.017*foil.y+.005*splinters).yz*foilBand;
`;
