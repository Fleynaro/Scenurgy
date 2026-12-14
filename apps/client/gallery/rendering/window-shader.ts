// A front chart on the sealed opening, never screen-space parallax. The
// approach follows J. van Dongen, Interior Mapping (CGI 2008): intersect
// the three candidate planes analytically, keeping the first positive hit.
// Furnishings are clipped to that same interval, including at a corner.
const channel = "varying vec4 apertureChart;\n";
const library = `
#ifdef SCENURGY_ROOMS
float roomDice(float key){
  vec3 p=fract(vec3(key)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float insideRect(vec2 q, vec2 radius, float aa) {
  vec2 delta=abs(q)-radius;
  return 1.-smoothstep(-aa,aa,max(delta.x,delta.y));
}
// Coordinates of walls include their lower trim and door. In particular,
// side walls also have a design: a raking view need not hit the far wall.
vec3 roomWall(vec2 p,float k,float aa){
  vec3 wall=mix(vec3(.45,.51,.56),vec3(.77,.64,.48),roomDice(k+20.));
  vec3 trim=mix(vec3(.17,.11,.085),vec3(.115,.156,.17),roomDice(k+30.));
  float gate=mix(.18,.8,step(.5,roomDice(k+4.)));
  vec2 door=p-vec2(gate,.36);
  vec2 art=p-vec2(mix(.46,1.-gate,roomDice(k+27.)),.56);
  float design=roomDice(k+42.);
  if (design<.4){
    // Shelves, books and voids share a wall plane but not a repeated decal.
    vec2 rack=p-vec2(.51,.345);
    float surround=insideRect(rack,vec2(.36,.345),aa);
    float bay=insideRect(rack,vec2(.345,.329),aa);
    float shelf=floor(6.*p.y/.69);
    float column=floor(p.x*47.);
    float stock=roomDice(column*21.+shelf+k);
    float fill=1.-smoothstep(stock*.54+.305,stock*.54+.345,fract(6.*p.y/.69));
    vec3 spine=mix(vec3(.41,.342,.25),vec3(.072,.132,.179),roomDice(column+k));
    float gap=step(.78,roomDice(floor(column*.25)+shelf+k));
    wall=mix(wall,trim,surround);
    wall=mix(wall,mix(trim*.5,spine,fill*(1.-gap)),bay);
    return wall;
  }
  if(design>.88){
    vec2 joint=abs(fract(vec2(p.x*5.,p.y*3.))-.5);
    return wall*(.87-.18*smoothstep(.488-aa,.488+aa,max(joint.x,joint.y)));
  }
  wall=mix(wall,trim,1.-smoothstep(.027-aa,.027+aa,p.y));
  wall=mix(wall,trim,insideRect(door,vec2(.114,.372),aa));
  wall=mix(wall,trim*1.7,insideRect(door,vec2(.098,.36),aa));
  wall=mix(wall,vec3(.65,.59,.48),insideRect(door-vec2(.071,-.022),vec2(.014,.008),aa));
  if(design<.61)return wall;
  wall=mix(wall,trim*.54,insideRect(art,vec2(.139,.138),aa));
  wall=mix(wall,mix(vec3(.13,.24,.28),vec3(.46,.3,.18),step(.04,art.y+.32*art.x)),
           insideRect(art,vec2(.126,.12),aa));
  return wall;
}
vec3 roomView(vec4 pane,vec3 ray,float aa,float night,vec3 air){
  // A continuous commercial curtain wall can span many bays. Divide
  // *its* opening only, not the world lattice. Avoid wrapping the final
  // vertex to the opposite end of the strip.
  float cells=max(1.,floor(pane.z/2.35+.55));
  float section=min(floor(pane.x*cells),cells-1.);
  float side=pane.x*cells-section;
  float k=floor(pane.w+.5)-1.+section*13.;
  float style=roomDice(k+5.);
  float aspect=.83*pane.z/cells;
  float span=max(1.23,aspect+.16);
  float depth=1.+.49*roomDice(k+19.);
  vec3 extent=vec3(span,1.,depth);
  vec3 start=vec3(span*.5+aspect*(side-.5),.125+.83*pane.y,0.);
  // Distances in storey heights. A parallel ray can never win an axis.
  vec3 t=mix(start,extent-start,step(vec3(0.),ray))/max(abs(ray),vec3(.00001));
  float end=min(t.x,min(t.y,t.z));
  vec3 hit=(start+end*ray)/extent;
  float occupied=step(.39,roomDice(k+11.));
  vec3 lamp=mix(vec3(1.,.545,.24),vec3(.83,.91,1.),step(.68,style));
  vec3 ambient=mix(mix(vec3(.68,.74,.81),air,.28),vec3(.045,.066,.11),night);
  ambient+=lamp*occupied*(.16+night*.84);
  vec3 room;
  if(t.y<min(t.x,t.z)){
    if(ray.y>0.){
      float lampFace=insideRect(hit.xz-vec2(.5,.47),vec2(.145,.1),aa);
      vec2 grid=abs(fract(hit.xz*vec2(5.,6.))-.5);
      float joint=smoothstep(.487-aa,.49+aa,max(grid.x,grid.y));
      room=vec3(.63,.66,.65)*ambient*(1.-.19*joint);
      room=mix(room,vec3(.26)*ambient+lamp*(.46+1.82*night)*occupied,lampFace);
    }else{
      float rug=insideRect(hit.xz-vec2(.52,.52),vec2(.32,.29),aa);
      room=mix(vec3(.245,.184,.136),vec3(.096,.141,.154),rug)*ambient;
    }
  }else{
    bool lateral=t.x<t.z;
    vec2 wall=vec2(lateral ? hit.z : hit.x,hit.y);
    room=roomWall(wall,k+(lateral ? 9. : 0.),aa)*ambient*(lateral ? .78 : 1.);
  }
  // A desk, two supports and a monitor sit on a plane *in front*
  // of the back wall. Occlusion is computed once from its true depth.
  float deskT=depth*(.32+.29*style)/ray.z;
  if(deskT<end) {
    vec2 q=start.xy+ray.xy*deskT-vec2(span*(.36+.26*roomDice(k+36.)),0.);
    if(style<.37){
      // A low upholstered seat. Leave the top edge and separate cushions
      // readable even under a darker tint.
      vec3 textile=mix(vec3(.37,.183,.102),vec3(.096,.178,.19),roomDice(k+18.));
      float back=insideRect(q-vec2(0.,.19),vec2(.34,.105),aa);
      float base=insideRect(q-vec2(0.,.09),vec2(.351,.073),aa);
      float cushion=insideRect(vec2(abs(q.x)-.154,q.y-.21),vec2(.147,.067),aa);
      float arms=insideRect(vec2(abs(q.x)-.331,q.y-.127),vec2(.03,.104),aa);
      room=mix(room,textile*ambient*(.67+.41*cushion-.2*arms),max(max(base,back),arms));
    } else if(style<.69) {
      // Two broad leaves and a turned planter on a low credenza.
      vec3 wood=vec3(.205,.136,.094);
      float cabinet=insideRect(q-vec2(0.,.142),vec2(.338,.129),aa);
      float foot=insideRect(q-vec2(.17,.324),vec2(.057+.083*q.y,.065),aa);
      float joint=1.-smoothstep(.001,.002+aa,abs(abs(q.x)-.108));
      room=mix(room,wood*ambient*(1.-.49*joint),cabinet);
      room=mix(room,vec3(.52,.39,.218)*ambient,foot);
      vec2 leaf=q-vec2(.17,.35);
      float stalk=insideRect(leaf-vec2(0.,.087),vec2(.006,.096),aa);
      leaf.x=abs(leaf.x);
      float leaves=1.-smoothstep(.035,.035+aa,length(vec2((leaf.x-.067)*.42,leaf.y-.058-leaf.x*.62)));
      leaves=max(leaves,1.-smoothstep(.023,.023+aa,length(vec2(leaf.x-.028,(leaf.y-.168)*.29))));
      room=mix(room,vec3(.052,.123,.065)*ambient,max(stalk,leaves));
    } else {
    float top=insideRect(q-vec2(0.,.277),vec2(.342,.014),aa);
    float legs=insideRect(vec2(abs(q.x)-.294,q.y-.133),vec2(.014,.133),aa);
    float monitor=insideRect(q-vec2(.092,.424),vec2(.122,.078),aa);
    float base=insideRect(q-vec2(.092,.316),vec2(.012,.035),aa);
    room=mix(room,vec3(.09,.077,.064)*ambient,max(top,legs));
    room=mix(room,vec3(.034,.047,.061)*ambient,max(monitor,base));
    float cover=insideRect(q-vec2(-.167,.312),vec2(.083,.025),aa);
    room=mix(room,vec3(.35,.28,.23)*ambient,cover);
    }
  }
  #ifdef SCENURGY_ROOM_EXTRA
    // A second intersected layer closer to the viewer. This is entirely
    // removed from the HD shader rather than simply setting opacity to zero.
    float seatT=depth*.205/ray.z;
    if(seatT<end){
      vec2 chair=start.xy+ray.xy*seatT-vec2(span*(.29+.36*style),0.);
      float back=insideRect(chair-vec2(0.,.256),vec2(.091,.101),aa);
      float seat=insideRect(chair-vec2(0.,.15),vec2(.108,.011),aa);
      float feet=insideRect(vec2(abs(chair.x)-.079,chair.y-.072),vec2(.009,.072),aa);
      room=mix(room,vec3(.058,.077,.088)*ambient,max(feet,max(back,seat)));
    }
  #endif
  // A blind belongs to the exterior opening, not the projected side wall.
  float drop=max(0.,roomDice(k+8.)-.36);
  float screen=smoothstep(1.-drop-aa,1.-drop+aa,pane.y)*step(.015,drop);
  float slat=(.5+.5*cos(pane.y*201.062))*max(0.,1.-aa*42.);
  room=mix(room,ambient*vec3(.56,.535,.475)*(.68+.3*slat),screen);
  if(cells>1. && min(side,1.-side)<.008)room=vec3(.08,.094,.103)*ambient;
  return room;
}
#endif
`;
const composition = `
  // PBR computes real direct and environmental specular first. Replace
  // only the apparent transmission on virtual apertures, in linear HDR
  // before fog and tone mapping. Keep ordinary glazing in mixed draws.
  vec2 pixel=max(abs(dFdx(apertureChart.xy)),abs(dFdy(apertureChart.xy)));
  if(apertureChart.w<0.)discard;
  if(apertureChart.w>0.) {
    vec3 paneNormal=normalize(vNormalW);
    float facing=dot(paneNormal,viewDirectionW);
    if(facing<=.0001)discard;
    vec3 right=normalize(vec3(paneNormal.z,0.,-paneNormal.x));
    vec3 travel=vec3(-dot(viewDirectionW,right),-viewDirectionW.y,facing);
    vec3 reflected=reflect(-viewDirectionW,normalW);
    vec3 air=windowAir.rgb*windowAir.rgb;
    float night=windowAir.a;
    // Analytic horizon fallback where this viewer has no reflection probe.
    vec3 environment=mix(vec3(.083,.087,.093)*(1.-.87*night),air,
                         smoothstep(-.08,.28,reflected.y));
    float fresnel=.145+.78*pow(1.-min(1.,facing),5.);
    vec3 paneRadiance=finalColor.rgb;
    #ifdef SCENURGY_ROOMS
      float aa=clamp(max(pixel.x*apertureChart.z,pixel.y),.0007,.045);
      vec3 inside=roomView(apertureChart,travel,aa,night,air);
      // Room radiance sees the tint once; the reflection remains colourless.
      vec3 transmittance=mix(vec3(.73,.84,.93),sqrt(max(surfaceAlbedo,vec3(0.))),.28);
      paneRadiance=inside*transmittance*mix(.48,.79,night)+.25*finalColor.rgb;
    #endif
    finalColor=vec4(mix(paneRadiance,environment,fresnel),1.);
  }
`;
/** @param stage - Babylon shader stage.
 * @returns Pure GLSL extension; no scene, texture or post effect required. */
export function windowShader(stage: string): Record<string, string> | null {
  if (stage === "vertex")
    return {
      CUSTOM_VERTEX_DEFINITIONS: "attribute vec4 paneFrame;\n" + channel,
      // Quantize the seed *before* perspective interpolation. Otherwise
      // sub-pixel error at a half-integer can flicker between two rooms.
      // Keep 0 and -1 for ordinary glass and backing faces, respectively.
      CUSTOM_VERTEX_UPDATE_POSITION: `
        apertureChart=paneFrame;
        if(paneFrame.w>0.)apertureChart.w=1.+floor(paneFrame.w*4093.+.5);
      `,
    };
  if (stage !== "fragment") return null;
  return {
    CUSTOM_FRAGMENT_DEFINITIONS: channel + library,
    CUSTOM_FRAGMENT_BEFORE_FOG: composition,
  };
}
