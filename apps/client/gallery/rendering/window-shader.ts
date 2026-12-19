import { windowCoverings } from "./window-coverings";
import { windowFurnishings } from "./window-furnishings";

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
${windowFurnishings}
${windowCoverings}
// Coordinates of walls include their lower trim and door. In particular,
// side walls also have a design: a raking view need not hit the far wall.
vec3 roomWall(vec2 p,float k,float useId,float aa){
  float tone=roomDice(k+20.);
  vec3 wall=mix(vec3(.39,.50,.55),vec3(.79,.61,.39),tone);
  vec3 trim=mix(vec3(.158,.090,.048),vec3(.095,.145,.176),roomDice(k+30.));
  float design=roomDice(k+42.);
  if(useId==8.){
    float lower=1.-smoothstep(.43-aa,.43+aa,p.y);
    wall=mix(vec3(.81,.77,.65),mix(vec3(.23,.43,.354),vec3(.273,.347,.467),tone),lower);
  }
  if(useId==6.){
    // A foyer with paired tall doors, side galleries and a ticket sign.
    vec2 q=vec2(abs(p.x-.5),p.y);
    float door=roomBox(q,.129,.382,.128,.382,aa);
    float inset=roomBox(q,.129,.506,.111,.223,aa);
    float pull=roomBox(q,.032,.312,.009,.062,aa);
    float panel=roomBox(q,.364,.493,.069,.215,aa);
    wall=mix(wall,trim,door);
    wall=mix(wall,vec3(.166,.215,.235),inset);
    wall=mix(wall,mix(vec3(.48,.189,.052),vec3(.10,.25,.27),tone),panel);
    return mix(wall,vec3(.63,.41,.153),pull);
  }
  if(useId==7.){
    // Recessed arches in paneled halls; the camera can see these on
    // lateral walls, not only head-on. The palette is room-specific.
    vec2 bay=vec2(fract(p.x*(design<.48 ? 3. : 2.))-.5,p.y);
    float curve=length(vec2(bay.x,max(0.,bay.y-.58)*2.65));
    float arch=1.-smoothstep(.393-aa,.393+aa,curve);
    float reveal=1.-smoothstep(.332-aa,.332+aa,curve);
    wall=mix(wall,trim,arch);
    vec2 inset=vec2(bay.x,(bay.y-.508)*2.65);
    float rose=1.-smoothstep(.212-aa,.212+aa,length(inset));
    vec3 glass=mix(vec3(.077,.166,.294),vec3(.512,.141,.043),tone);
    wall=mix(wall,mix(vec3(.11,.096,.072),glass,rose),reveal);
    float line=roomBox(bay,0.,.524,.016,.176,aa);
    line=max(line,roomBox(bay,0.,.515,.201,.007,aa));
    return mix(wall,vec3(.54,.352,.123),line);
  }
  if(useId==4.||((useId<=2.) && design<.27)){
    vec2 count=useId==4. ? vec2(5.,4.) : vec2(22.,5.);
    vec2 panel=(p-vec2(.097,.024))/vec2(.806,.739);
    float shelf=roomBox(panel,.5,.5,.5,.5,aa);
    return mix(wall,roomStock(panel,count,k,aa,trim),shelf);
  }
  if(useId==1. && design>.81){
    // Kitchen wall: counter, backsplash and upper cupboards.
    float doors=1.-smoothstep(.022,.034+aa,abs(fract(p.x*5.)-.5));
    float cabinets=step(.624,p.y)*(1.-step(.923,p.y))+1.-step(.31,p.y);
    wall=mix(wall,mix(trim,vec3(.55,.48,.352),tone)*(1.-.26*doors),cabinets);
    return mix(wall,trim,roomBox(p,.5,.31,.5,.025,aa));
  }
  if(useId==2.){
    vec2 joint=abs(fract(p*vec2(5.,3.))-.5);
    wall=mix(vec3(.382,.469,.53),vec3(.72,.72,.678),tone);
    wall*=1.-.28*smoothstep(.483-aa,.494+aa,max(joint.x,joint.y));
    if(design<.76){
      float frame=roomBox(p,.51,.55,.288,.14,aa);
      float board=roomBox(p,.51,.55,.276,.127,aa);
      wall=mix(wall,trim,frame);
      return mix(wall,vec3(.719,.776,.748),board);
    }
  }
  float gate=mix(.18,.8,step(.5,roomDice(k+4.)));
  vec2 door=p-vec2(gate,.36);
  wall=mix(wall,trim,1.-smoothstep(.027-aa,.027+aa,p.y));
  wall=mix(wall,trim,insideRect(door,vec2(.114,.372),aa));
  wall=mix(wall,trim*1.7,insideRect(door,vec2(.098,.36),aa));
  wall=mix(wall,vec3(.65,.59,.48),insideRect(door-vec2(.071,-.022),vec2(.014,.008),aa));
  if(useId==8.||design<.43)return wall;
  vec2 art=p-vec2(mix(.46,1.-gate,roomDice(k+27.)),.588);
  wall=mix(wall,trim*.54,insideRect(art,vec2(.139,.138),aa));
  return mix(wall,mix(vec3(.13,.24,.28),vec3(.46,.3,.18),step(.04,art.y+.32*art.x)),
             insideRect(art,vec2(.126,.12),aa));
}
vec3 roomView(vec4 pane,vec3 ray,float aa,float night,vec3 air){
  // A continuous commercial curtain wall can span many bays. Divide
  // *its* opening only, retaining a single style across a divided sash.
  float cells=max(1.,floor(pane.z/2.35+.55));
  float section=min(floor(pane.x*cells),cells-1.);
  float side=pane.x*cells-section;
  float bucket=floor(pane.w+.5)-1.;
  float encodedUse=floor(bucket/4096.);
  float k=bucket-encodedUse*4096.+section*13.;
  // Programme 11 uses the ordinary residential room and its existing seed;
  // only the covering drawn at the sealed opening differs.
  bool privacy=encodedUse==11.;
  float useId=privacy ? 1. : encodedUse;
  float style=roomDice(k+5.);
  float aspect=.83*pane.z/cells;
  float span=max(1.23,aspect+.16);
  float depth=.96+.54*roomDice(k+19.);
  vec3 extent=vec3(span,1.,depth);
  vec3 start=vec3(span*.5+aspect*(side-.5),.125+.83*pane.y,0.);
  // Distances in storey heights. A parallel ray can never win an axis.
  vec3 t=mix(start,extent-start,step(vec3(0.),ray))/max(abs(ray),vec3(.00001));
  float end=min(t.x,min(t.y,t.z));
  vec3 hit=(start+end*ray)/extent;
  bool work=useId>=2. && useId<=4.;
  float occupied=step(work ? .57 : .363,roomDice(k+11.));
  float cool=smoothstep(.28,.92,roomDice(k+6.)+(work ? .235 : -.22));
  vec3 lamp=mix(vec3(1.,.51,.199),vec3(.774,.887,1.),cool);
  vec3 ambient=mix(mix(vec3(.68,.74,.81),air,.28),vec3(.034,.049,.093),night);
  ambient+=lamp*occupied*(.17+night*.87);
  vec3 room;
  // Attenuate the contribution of the opening toward the far corners.
  // When the room is lit, a point below the fixture picks up more of its
  // live warm/cool colour. No illumination is baked into the glass map.
  vec2 toLamp=hit.xz-.5;
  vec3 wash=ambient*(.66+.28*hit.y+.14*(1.-hit.z))
            +lamp*occupied*(.14+.38*night)*max(0.,1.-2.*dot(toLamp,toLamp));
  if(t.y<min(t.x,t.z)){
    if(ray.y>0.){
      // Upper storeys show mostly ceiling from street level. Vary the
      // fixture layout there too: domestic pendant, can lights, strips.
      vec2 panel=hit.xz;
      vec2 count=work ? vec2(2.,3.) : vec2(1.);
      vec2 tile=fract(panel*count)-.5;
      float lampFace=work ? insideRect(tile,vec2(.32,.083),aa*2.) :
                     1.-smoothstep(.073-aa,.073+aa,length(tile));
      float zone=roomDice(k+33.);
      if(zone>.52){
        vec2 bulb=abs(tile)-vec2(.282,.275);
        lampFace=1.-smoothstep(.04-aa,.04+aa,length(bulb));
      }
      float joint=work ? smoothstep(.482-aa,.49+aa,max(abs(tile.x),abs(tile.y))) : 0.;
      room=vec3(.63,.65,.659)*wash*(1.-.28*joint);
      room=mix(room,vec3(.34)*ambient+lamp*(.56+1.69*night)*occupied,lampFace);
    }else{
      float rug=roomBox(hit.xz,.52,.53,.30,.28,aa);
      vec2 joint=abs(fract(hit.xz*vec2(5.,6.))-.5);
      room=work ? vec3(.302,.32,.34)*(1.-.25*smoothstep(.468,.499,max(joint.x,joint.y))) :
                 mix(vec3(.245,.184,.136),vec3(.096,.141,.154),rug);
      room*=wash;
    }
  }else{
    bool lateral=t.x<t.z;
    vec2 wall=vec2(lateral ? hit.z : hit.x,hit.y);
    room=roomWall(wall,k+(lateral ? 9. : 0.),useId,aa)*wash*(lateral ? .77 : 1.);
  }
  // Project onto a distinct interior plane, clipped to the same room.
  float travel=depth*(.25+.31*roomDice(k+54.))/ray.z;
  // A suspended light remains visible on upper storeys, where a
  // street-level ray frequently misses the furniture and hits the ceiling.
  if(!work && useId!=8. && roomDice(k+72.)<.61){
    float suspension=depth*.41/ray.z;
    if(suspension<end){
      vec2 p=start.xy+ray.xy*suspension-vec2(span*(.397+.215*style),.755+.08*style);
      float cable=roomBox(p,0.,.134,.004,.12,aa);
      float shade=roomBox(p,0.,0.,.076-.47*p.y,.049,aa);
      room=mix(room,ambient*vec3(.069),cable);
      room=mix(room,ambient*vec3(.35,.28,.216)+lamp*occupied*(.29+1.65*night),shade);
    }
  }
  if(travel<end) {
    float shift=(useId==7. || useId==8.) ? .5 : .38+.24*roomDice(k+36.);
    vec2 p=start.xy+ray.xy*travel-vec2(span*shift,0.);
    room=roomFurnish(room/ambient,p,k,useId,style,aa)*ambient;
  }
  #ifdef SCENURGY_ROOM_EXTRA
    // Ultra adds a closer, independently occluded chair or potted plant.
    // Do not furnish landings, factories or sanctuaries with office chairs.
    float front=depth*.165/ray.z;
    if(front<end && useId!=7. && useId!=8. && useId!=4.){
      vec2 chair=start.xy+ray.xy*front-vec2(span*(.22+.56*roomDice(k+32.)),0.);
      if(useId==2. || (useId<=1. && style>.73)){
        float back=roomBox(chair,0.,.256,.091,.101,aa);
        float seat=roomBox(chair,0.,.15,.108,.011,aa);
        float feet=roomBox(vec2(abs(chair.x),chair.y),.079,.072,.009,.072,aa);
        room=mix(room,vec3(.058,.077,.088)*ambient,max(feet,max(back,seat)));
      }else if(style<.55){
        room=roomPlant(room/ambient,chair,vec3(.34,.169,.095),aa)*ambient;
      }else{
        float foot=roomBox(chair,0.,.129,.011,.129,aa);
        float shade=roomBox(chair,0.,.303,.08-.26*(chair.y-.303),.069,aa);
        room=mix(room,vec3(.111,.075,.054)*ambient,foot);
        room=mix(room,vec3(.43,.37,.3)*ambient+lamp*occupied*(.22+.53*night),shade);
      }
    }
  #endif
  room=roomShade(room,vec2(side,pane.y),ambient,k,useId,aa,privacy);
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
      paneRadiance=inside*transmittance*mix(.61,.83,night)+.215*finalColor.rgb;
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
      // One vec4: encode the SDK windowRoom and 4094 seed bins as
      // a single exactly representable integer. No per-room varyings.
      CUSTOM_VERTEX_UPDATE_POSITION: `
        apertureChart=paneFrame;
        if(paneFrame.w>0.){
          float useId=floor(paneFrame.w*.5);
          float seed=clamp(paneFrame.w-useId*2.,0.,1.);
          apertureChart.w=1.+useId*4096.+floor(seed*4093.+.5);
        }
      `,
    };
  if (stage !== "fragment") return null;
  return {
    CUSTOM_FRAGMENT_DEFINITIONS: channel + library,
    CUSTOM_FRAGMENT_BEFORE_FOG: composition,
  };
}
