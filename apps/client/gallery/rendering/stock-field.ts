// All coordinates are in object metres. A fragment's chart is selected from
// the actual triangle plane, not a vertex's interpolated bevel normal. This
// keeps both triangles of a wall, slivers at a kerb and yawed instances on
// the same registration without storing a second copy of the position stream.
const chart = `
#ifdef SCENURGY_STOCK_FIELD
  varying vec3 stockPoint;
#endif
`;

// The cubic field returns [value, d/dx, d/dy] in framebuffer pixels. Its
// analytic derivative avoids both extra texture taps and undefined nested
// screen derivatives. Each octave measures its *own* anisotropic footprint.
// A mostly grazing footprint can still resolve the width of a brush stroke.
const field = `
#ifdef SCENURGY_STOCK_FIELD
float stockRoughnessDelta=0.0;
struct StockFrame { vec2 point; vec2 dx; vec2 dy; };
float stockHash(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 stockBand(vec2 p, vec2 dx, vec2 dy) {
  // A grazing view of a roadway still resolves aggregate across the
  // carriageway. Use footprint area, bounded to 2.6:1 anisotropy, instead
  // of abruptly discarding both axes when only one starts to minify.
  float longest=max(length(dx),length(dy));
  float span=max(.38*longest,sqrt(abs(dx.x*dy.y-dy.x*dx.y)));
  if(span>=1.24) return vec3(0.);
  vec2 grid=floor(p), u=fract(p), t=u*u*(3.-2.*u);
  float a=stockHash(grid), b=stockHash(grid+vec2(1.,0.));
  float c=stockHash(grid+vec2(0.,1.)), d=stockHash(grid+vec2(1.,1.));
  float v=mix(mix(a,b,t.x),mix(c,d,t.x),t.y)-.5;
  vec2 grad=6.*u*(1.-u)*vec2(mix(b-a,d-c,t.y),mix(c-a,d-b,t.x));
  return vec3(v,dot(grad,dx),dot(grad,dy))*(1.-smoothstep(.32,1.24,span));
}
vec3 stockLayer(StockFrame frame, vec2 freq) {
  return stockBand(frame.point*freq,frame.dx*freq,frame.dy*freq);
}
// Coverage of a mortar or open joint, including its shallow bevel. The
// smoothstep derivative is with respect to physical distance, not a derivative
// of an already antialiased screen result. Far bonds fade instead of flashing.
vec3 stockJoint(float u, float pitch, vec2 delta, float width) {
  float footprint=max(abs(delta.x),abs(delta.y));
  float halfEdge=max(.0015,.58*footprint);
  float centre=fract(u/pitch+.5)-.5;
  float t=clamp(.5+(abs(centre)*pitch-.5*width)/(2.*halfEdge),0.,1.);
  float slope=-3.*t*(1.-t)*sign(centre)/halfEdge;
  float visible=1.-smoothstep(.12,.65,footprint/pitch);
  return visible*vec3((1.-t*t*(3.-2.*t))*min(1.,width/(2.*halfEdge)),slope*delta);
}
#endif
`;

// Pigment and roughness vary independently. No camera-dependent colour,
// contact shadow, AO, glare, light spill or reflection is put into albedo.
// Process numbers are a small uniform vocabulary in physical-surface.ts.
const response = `
#ifdef SCENURGY_STOCK_FIELD
  vec3 stockDX=dFdx(stockPoint), stockDY=dFdy(stockPoint);
  vec3 stockAxis=abs(cross(stockDX,stockDY));
  bool stockTop=stockAxis.y>=max(stockAxis.x,stockAxis.z);
  bool stockSide=stockAxis.x>stockAxis.z;
  vec2 stockUV=stockTop ? stockPoint.xz : (stockSide ? stockPoint.zy : stockPoint.xy);
  vec2 stockX=stockTop ? stockDX.xz : (stockSide ? stockDX.zy : stockDX.xy);
  vec2 stockY=stockTop ? stockDY.xz : (stockSide ? stockDY.zy : stockDY.xy);
  StockFrame stockFrame=StockFrame(stockUV,stockX,stockY);
  float fabrication=stockProcess.x;
  bool brushed=fabrication==5.;
  bool wood=fabrication==7. || fabrication==13.;
  bool glaze=fabrication==8.;
  bool aggregate=fabrication>=10. && fabrication<=12.;
  // A board's grain is longitudinal. Draw rings from a slightly bowed
  // radial section; neighbouring boards do not repeat the same figure.
  vec3 bloomStock=stockLayer(stockFrame,vec2(1.38,1.64));
  vec3 dustStock=stockLayer(stockFrame,vec2(6.91,4.47));
  float mottling=(aggregate ? .62 : 1.)*(.28*bloomStock.x+.27*dustStock.x);
  vec2 slopeStock=.14*bloomStock.yz+.16*dustStock.yz;
  float profileStock=.21*bloomStock.x-.23*dustStock.x;
  float turfDry=0.;
  float leafMaturity=0.;
  if(fabrication==17.) {
    // Projected cellular broad scales represent groups of leaves, not lighting.
    // Actual silhouettes and gaps live in the pack's 3D geometry. Keep leaf
    // venation independent of camera angle; derivative filtering fades minified detail.
    mat2 skewLeaf=mat2(.83,.56,-.56,.83);
    StockFrame leafFrame=StockFrame(skewLeaf*stockUV,skewLeaf*stockX,skewLeaf*stockY);
    vec3 bunch=stockLayer(leafFrame,vec2(1.85,2.55));
    vec3 leaflet=stockLayer(leafFrame,vec2(9.0,15.0));
    vec3 veins=stockLayer(leafFrame,vec2(28.,42.));
    leafMaturity=smoothstep(-.32,.34,.69*bunch.x+.61*leaflet.x);
    mottling=.83*bunch.x+1.23*leaflet.x+.49*veins.x;
    slopeStock=.29*leaflet.yz+.45*veins.yz;
    profileStock=.42*leaflet.x+.17*veins.x;
  } else if(fabrication==16.) {
    // Turf has long living/dry patches, then finer clumps. Neither locks to a
    // tile or triangle: the city pack supplies metre-space ground coordinates.
    vec3 season=stockLayer(stockFrame,vec2(.20,.275));
    vec3 tuft=stockLayer(stockFrame,vec2(13.5,20.0));
    turfDry=smoothstep(-.16,.38,.79*season.x+.31*bloomStock.x);
    mottling=.52*season.x+.51*bloomStock.x+.48*dustStock.x+.32*tuft.x;
    slopeStock=.31*dustStock.yz+.42*tuft.yz;
    profileStock=.38*tuft.x-.24*season.x;
  } else if(wood) {
    if(fabrication==13. && !stockTop) {
      stockFrame=StockFrame(stockUV.yx,stockX.yx,stockY.yx);
    }
    vec3 bow=stockLayer(stockFrame,vec2(1.71,7.9));
    stockFrame.point.y+=.022*bow.x+.08*stockPoint.z;
    stockFrame.dx.y+=.022*bow.y+.08*stockDX.z;
    stockFrame.dy.y+=.022*bow.z+.08*stockDY.z;
    vec3 latewood=stockLayer(stockFrame,vec2(2.8,56.));
    mottling+=.72*latewood.x;
    slopeStock+=.68*latewood.yz;
    profileStock-=.62*latewood.x;
  } else if(fabrication==1.) {
    // Sediment laminae thread through dressed stone. Break their stratum
    // with broad inclusions rather than adding a brick grid to every face.
    vec3 bedding=stockLayer(stockFrame,vec2(2.34,18.83));
    float vein=1.-smoothstep(.017,.109,abs(dustStock.x+.32*bedding.x+.23*bloomStock.x));
    mottling+=.22*bedding.x+.16*vein;
    profileStock+=.22*bedding.x-.28*vein;
  } else if(fabrication==3. || fabrication==2.) {
    // Fine run-off of mineral pigment. Stucco takes a shorter trowel;
    // poured cement carries long, narrow variations in its binder.
    vec3 runs=stockLayer(stockFrame, fabrication==3. ? vec2(26.,1.7) : vec2(9.,19.));
    mottling+=(.16+.51*stockWear)*runs.x;
    profileStock+=.41*runs.x;
  } else if(brushed || fabrication==6.) {
    vec3 roll=stockLayer(stockFrame,vec2(1.53,28.8));
    mottling+=(brushed ? .51 : .22)*roll.x;
    profileStock+=.53*roll.x;
  } else if(fabrication==14.) {
    // Injection flow is broad and faint. Unlike rolled metal, an embossed
    // plastic shell has no longitudinal brush scratches or metallic tint.
    vec3 flow=stockLayer(stockFrame,vec2(4.7,17.2));
    mottling=.29*mottling+.17*flow.x;
    profileStock=.51*profileStock+.26*flow.x;
  } else if(glaze) {
    // Slightly rolled glazing: low-frequency stress affects reflections
    // via the live normal, never by painting a reflection onto the pane.
    vec3 bend=stockLayer(stockFrame,vec2(.75,1.13));
    slopeStock+=32.*bend.yz;
    profileStock+=.35*bend.x;
  }
  // The material, not a new mesh, represents joints where a long wall or
  // footway is intentionally a single inexpensive draw.
  vec2 jointSlope=vec2(0.);
  float binder=0.;
  if(stockUnit.x>0.) {
    vec2 pitch=stockUnit.xy;
    float row=floor(stockUV.y/pitch.y);
    float run=stockUV.x+mod(row,2.)*stockUnit.w*pitch.x;
    vec2 cell=vec2(floor(run/pitch.x),row);
    float visible=1.-smoothstep(.18,.76,max(length(stockX/pitch),length(stockY/pitch)));
    float batch=(stockHash(cell)-.5)*visible;
    mottling+=(fabrication==0. ? .51 : .28)*batch;
    profileStock+=.36*batch;
    vec3 a=stockJoint(run,pitch.x,vec2(stockX.x,stockY.x),stockUnit.z);
    vec3 b=stockJoint(stockUV.y,pitch.y,vec2(stockX.y,stockY.y),stockUnit.z);
    vec3 edge=a.x>b.x ? a : b;
    binder=edge.x;
    jointSlope=-.0028*edge.yz;
    profileStock+=.64*binder;
  }
  vec3 grainStock=stockLayer(stockFrame,wood ? vec2(8.2,102.) :
                             brushed ? vec2(2.1,103.) : vec2(27.79));
  // A 36 mm matrix is subtle in asphalt, coarse in loose ballast.
  // The broken mineral faces below, not this field, supply most of its contrast.
  float granules=(fabrication==11. ? .72 : .31)*grainStock.x;
  slopeStock+=.45*grainStock.yz;
  profileStock+=.47*grainStock.x;
  #ifdef SCENURGY_STOCK_RELIEF
    // Coarse crushed gravel, small asphalt chips, exposed cement pores,
    // resolvable brush striations and wood fibres have different spectra.
    vec2 chips=wood ? vec2(8.47,276.) : (brushed ? vec2(3.35,326.) :
      (fabrication==11. ? vec2(46.83) : vec2(94.83,85.27)));
    // Short mould stipple vs. open-cell foam. Both use the same two
    // band-limited samples, not a dedicated map or an added shading pass.
    if(fabrication==14.) chips=vec2(328.,369.);
    if(fabrication==15.) chips=vec2(211.,195.);
    // Cross two independent lattices so a road isn't a field of tiny
    // squares. Preserve the longitudinal grain of rolled and sawn stock.
    mat2 skew=mat2(.8,.6,-.6,.8);
    StockFrame chipFrame=stockFrame;
    if(!wood && !brushed) {
      chipFrame=StockFrame(skew*stockFrame.point,skew*stockFrame.dx,skew*stockFrame.dy);
    }
    vec3 shard=stockLayer(chipFrame,chips);
    vec3 grit=stockLayer(stockFrame,chips*vec2(2.73,3.79));
    float high=shard.x+.78*grit.x;
    if(aggregate) {
      float fleck=smoothstep(.09,.43,high);
      float pit=smoothstep(.17,.48,-high);
      // A few irregular, sharply bounded aggregate faces stand out of
      // the fine binder. Keep the road marking and its base in registration.
      float broken=smoothstep(.12,.23,abs(high)+.34*grainStock.x);
      granules+=.65*high+.5*fleck-.18*pit+.22*broken*sign(high);
      profileStock+=.59*pit-.49*fleck;
      // The reflective paint film thins to reveal the material below.
      // Keep coverage and the geometry of the line intact for picking.
      if(fabrication==12.) {
        float chip=smoothstep(.29,.52,-high-.35*dustStock.x);
        granules-=chip*(.27+1.08*stockWear);
      }
    } else if(fabrication==15.) {
      // A cut through cellular material exposes clustered, rounded voids.
      // Limit the gradient across the rim and let unresolved cells fade.
      float cell=clamp((-high-.095)/.34,0.,1.);
      float pore=cell*cell*(3.-2.*cell);
      granules+=.28*high-.41*pore;
      profileStock+=.65*pore;
      slopeStock+=.64*cell*(1.-cell)*(shard.yz+.78*grit.yz);
    } else if(fabrication==14.) {
      // Tiny peaks polish sooner than the valleys on a moulded grip.
      profileStock-=(.54+.43*stockWear)*high;
      granules+=.37*high;
    } else if(fabrication<4.) {
      float pit=smoothstep(.24,.52,-high);
      granules+=.47*high-.23*pit;
      profileStock+=.46*pit;
    } else {
      granules+=(wood ? .64 : .32)*high;
      profileStock+=.52*high;
    }
    slopeStock+=.69*shard.yz+.21*grit.yz;
    #ifdef SCENURGY_STOCK_FINE
      // Ultra keeps a final submillimetre band when the pixel can resolve it.
      // The secondary skew band breaks up rectilinear chips at grazing range.
      vec3 facet=stockBand(skew*stockFrame.point*52.,skew*stockFrame.dx*52.,skew*stockFrame.dy*52.);
      vec3 tooth=stockLayer(stockFrame,chips*vec2(7.7,10.9));
      granules+=(aggregate ? .47 : .29)*facet.x+.35*tooth.x;
      profileStock+=.39*facet.x+.33*tooth.x;
      slopeStock+=.48*facet.yz+.079*tooth.yz;
    #endif
  #endif
  float wearTint=fabrication==2. ? 1.+.87*stockWear : 1.;
  float gain=1.+stockProcess.y*wearTint*(mottling+granules);
  vec3 pigment=surfaceAlbedo*clamp(gain,.16,1.95);
  if(fabrication==17.)pigment*=mix(vec3(.93,1.025,.96),vec3(1.10,1.01,.88),leafMaturity);
  if(fabrication==16.)pigment*=mix(vec3(.91,1.045,.96),vec3(1.29,1.02,.79),turfDry);
  // The mortar is a real contrasting mineral; metal panel gaskets use a
  // dark neutral rubber. Neither value contains light or ambient occlusion.
  vec3 mortar= fabrication==0. ? vec3(.39,.345,.284) :
    (fabrication==6. ? vec3(.021,.023,.027) : .34*surfaceAlbedo);
  surfaceAlbedo=clamp(mix(pigment,mortar,.88*binder),vec3(0.),vec3(1.));
  stockRoughnessDelta=profileStock*stockProcess.z;
  #ifdef SCENURGY_STOCK_RELIEF
    // Surface-gradient bump mapping. Invert the two world differentials
    // instead of normalizing them independently: scale and handedness stay
    // correct on oblique glazing and on the underside of a thin panel.
    vec3 cxStock=cross(dFdy(vPositionW),normalW);
    vec3 cyStock=cross(normalW,dFdx(vPositionW));
    float detStock=dot(dFdx(vPositionW),cxStock);
    vec2 dhStock=stockProcess.w*slopeStock+jointSlope;
    vec3 gradStock=(cxStock*dhStock.x+cyStock*dhStock.y)*sign(detStock)/max(abs(detStock),1.e-12);
    normalW=normalize(normalW-gradStock*min(1.,.48/max(length(gradStock),.0001)));
  #endif
#endif
`;

/** @param stage - Babylon PBR program.
 * @returns Shared insertion points. The metallic hook runs in reflectivityBlock,
 * hence the fragment-local scalar written before lighting rather than a second
 * evaluation of the procedural field. Nothing touches the alpha/optics path. */
export function stockShader(stage: string): Record<string, string> | null {
  if (stage === "vertex")
    return {
      CUSTOM_VERTEX_DEFINITIONS: chart,
      CUSTOM_VERTEX_UPDATE_POSITION:
        "\n#ifdef SCENURGY_STOCK_FIELD\nstockPoint=positionUpdated;\n#endif\n",
    };
  if (stage !== "fragment") return null;
  return {
    CUSTOM_FRAGMENT_DEFINITIONS: chart + field,
    CUSTOM_FRAGMENT_BEFORE_LIGHTS: response,
    CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
#ifdef SCENURGY_STOCK_FIELD
  metallicRoughness.g=clamp(metallicRoughness.g+stockRoughnessDelta,.045,1.);
#endif
`,
  };
}
