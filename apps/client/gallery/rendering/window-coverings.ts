// Window-facing cutouts are layered *at* the opening, not put on a back
// wall. A pitched camera can look at the ceiling of a room and still see
// the same folds, privacy shade and head rail. All dimensions are fractions
// of the effective bay so a continuous shopfront is not one giant curtain.
export const windowCoverings = `
vec3 roomShade(vec3 behind,vec2 uv,vec3 light,float k,float useId,float aa,bool privacy){
  float treatment=roomDice(k+26.);
  float closure=roomDice(k+43.);
  float variety=roomDice(k+16.);
  float tone=roomDice(k+74.);
  // Offices overwhelmingly use alternating roll, vertical and horizontal
  // blinds; avoid dressing factories or stairwells as living rooms.
  bool home=useId==1.||useId==5.;
  bool office=useId==2.;
  bool drape=privacy ? treatment<.81 : (home && treatment<.74)
                ||(useId==6. && treatment<.26)||(useId==0. && treatment<.19);
  // A light backing voile keeps HD suggestion and night occupancy visible,
  // but attenuates recognisable furniture even between partially open curtains.
  // The tint and transmission come from this opening's existing stable seed.
  if(privacy){
    vec3 veil=mix(vec3(.53,.58,.61),vec3(.70,.65,.53),tone);
    behind=mix(behind,veil*light,.78+.12*variety);
  }
  if(drape){
    // Select a continuous opening fraction between recognisable states.
    // Both halves meet or overlap for a fully drawn curtain. Do not pinch
    // them in that case, as it would open an unintended hole in the centre.
    // The pedestrian-side programme still has several opening widths; its
    // broader gap is roughly one quarter of the pane, not a bare sash.
    float gap=privacy ? .24*closure*variety :
              (closure<.22 ? 0. : (closure>.68 ? .69+.17*variety : .05+.53*variety));
    float offset=(roomDice(k+14.)-.5)*.26*(1.-gap);
    float u=uv.x-.5-offset;
    float width=.5+sign(u)*(-offset);
    float tie=1.-smoothstep(.015,.51,abs(uv.y-.39));
    float tied=step(.53,roomDice(k+59.))*step(.001,gap);
    float edge=gap*(.5+.175*(1.-gap)*tie*tied);
    float roll=abs(u)-edge;
    // Filter subpixel pleats rather than leaving a shimmering dark fence.
    float folds=(5.+floor(5.*variety))/max(.24,width);
    float phase=(roll+.009*uv.y*sign(u))*folds;
    float wave=cos(6.283185*phase);
    float band=1.-smoothstep(.12,.57,aa*folds);
    float rib=.81+band*(.18*wave-.06*wave*wave);
    float hem=1.-smoothstep(.018-aa,.018+aa,uv.y+.005*wave*band);
    float seam=1.-smoothstep(.003,.014+aa,abs(roll));
    float braid=tied*(1.-smoothstep(.014-aa,.014+aa,abs(uv.y-.39)));
    // The backing voile can be present without heavy drapes across the
    // whole opening. White sheers transmit more of the room than velvet.
    vec3 linen=mix(vec3(.67,.56,.40),vec3(.81,.83,.77),tone);
    vec3 velvet=mix(vec3(.08,.19,.24),vec3(.42,.086,.059),tone);
    float sheer=step(.68,variety);
    vec3 textile=mix(velvet,linen,max(sheer,step(.48,roomDice(k+31.))));
    vec3 cloth=mix(textile*rib*(1.-.19*hem-.26*seam),vec3(.46,.31,.145),braid);
    float visible=gap==0. ? 1. : smoothstep(-aa,aa,roll);
    if(tone>.58)behind=mix(behind,linen*light,.24*rib);
    behind=mix(behind,cloth*light,visible*mix(.99,.56,sheer));
  } else {
    bool blinds=privacy||(office && treatment<.92)||(home && treatment>.84)
                ||(useId==3. && treatment<.21)||(useId==4. && treatment<.37)
                ||(useId==0. && treatment<.6);
    if(!blinds)return behind;
    bool vertical=office && variety<.4;
    bool roller=privacy || variety>.74 || useId==3.;
    // Nearly lowered roller shade keeps a small, variable strip at the sill.
    float drop=privacy ? .87+.13*closure : (closure>.84 ? 1. : .045+.91*closure);
    float openSide=step(.5,roomDice(k+32.));
    float pos=vertical ? mix(uv.x,1.-uv.x,openSide) : 1.-uv.y;
    float rate=vertical ? 12. : 21.;
    float x=pos*rate;
    float band=1.-smoothstep(.18,.55,aa*rate);
    float slat=roller ? .90 : .74+.23*cos(6.283185*x)*band;
    vec3 weave=mix(vec3(.24,.29,.335),vec3(.80,.745,.616),tone);
    float cover=drop==1. ? 1. : 1.-smoothstep(drop-aa,drop+aa,pos);
    float border=1.-smoothstep(.008-aa,.008+aa,abs(pos-drop));
    float opacity=roller ? .95 : .83+.14*band*sin(6.283185*x);
    behind=mix(behind,weave*light*slat*(1.-.39*border),cover*opacity);
  }
  float rail=smoothstep(.969-aa,.969+aa,uv.y);
  return mix(behind,vec3(.16,.15,.132)*light,rail);
}
`;
