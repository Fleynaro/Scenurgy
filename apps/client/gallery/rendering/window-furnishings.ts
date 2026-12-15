// Intersect one inner furnishing plane per HD room. Its content follows the
// aperture's declared use, never the owner/preset name. Functions return
// linear reflectance for the same live illumination as the real facade.
export const windowFurnishings = `
float roomBox(vec2 p,float x,float y,float w,float h,float aa){
  return insideRect(p-vec2(x,y),vec2(w,h),aa);
}
// Displays can hold products, files or crates. The same stock rhythm is
// shared between walls and free-standing racks, with different bay counts.
vec3 roomStock(vec2 p,vec2 count,float k,float aa,vec3 frame){
  vec2 bay=p*count;
  vec2 q=fract(bay);
  float seed=k+floor(bay.x)*43.+floor(bay.y)*71.;
  float fill=roomDice(seed);
  float gap=.066;
  float item=roomBox(q,.5,.49*fill+.06,max(.25,.48-gap),.4*fill+.06,aa*count.y);
  float rail=1.-smoothstep(.055-aa*count.y,.055+aa*count.y,min(q.x,q.y));
  vec3 stock=mix(vec3(.055,.12,.16),vec3(.64,.356,.128),roomDice(seed+21.));
  return mix(mix(frame*.48,stock,item*step(.16,fill)),frame,rail);
}
vec3 roomPlant(vec3 surface,vec2 p,vec3 ceramic,float aa){
  float pot=roomBox(p,0.,.072,.068+p.y*.12,.072,aa);
  float stem=roomBox(p,0.,.235,.008,.109,aa);
  p.x=abs(p.x+.021*sin(p.y*28.));
  float leaf=1.-smoothstep(.035,.035+aa,length(vec2(.425*(p.x-.096),p.y-.19-p.x*.45)));
  leaf=max(leaf,1.-smoothstep(.04,.04+aa,length(vec2(p.x-.045,(p.y-.32)*.45))));
  return mix(mix(surface,ceramic,pot),vec3(.047,.143,.062),max(stem,leaf));
}
vec3 roomFurnish(vec3 wall,vec2 p,float k,float useId,float style,float aa){
  vec3 wood=mix(vec3(.102,.059,.037),vec3(.38,.203,.098),roomDice(k+16.));
  vec3 fabric=mix(vec3(.06,.16,.18),vec3(.49,.18,.098),roomDice(k+36.));
  vec3 pale=vec3(.65,.61,.53);
  vec3 steel=vec3(.063,.079,.09);
  // Mirror some arrangements around the room, not the divided sash.
  p.x*=mix(-1.,1.,step(.5,roomDice(k+11.)));
  float x=p.x;
  vec2 q=vec2(abs(x),p.y);
  if(useId==9.){
    // Restaurant, in floor-height units. Chairs turn into an upholstered
    // booth on wider frontages; their legs meet the seat, not the tabletop.
    float radius=.226+.063*style;
    float bench=step(.65,style);
    float plank=roomBox(q,radius+.036,.165,.116,.017,aa);
    float back=roomBox(q,radius+.139,.288,.018+.027*bench,.131,aa);
    float feet=roomBox(vec2(abs(q.x-radius-.036),p.y),.087,.075,.012,.076,aa);
    float base=roomBox(q,radius+.036,.075,.103,.076,aa);
    wall=mix(wall,wood,mix(feet,base,bench));
    wall=mix(wall,fabric,max(back,plank));
    float centre=roomBox(p,0.,.127,.017,.128,aa);
    float floorPlate=roomBox(p,0.,.012,.132,.012,aa);
    float table=roomBox(p,0.,.267,radius,.017,aa);
    wall=mix(wall,steel,max(centre,floorPlate));
    wall=mix(wall,mix(pale,wood,step(.42,style)),table);
    // Two settings and either a bud vase or a short tabletop menu.
    float plate=roomBox(q,radius*.68,.289,.052,.006,aa);
    float glass=roomBox(q,radius*.405,.309,.013,.026,aa);
    wall=mix(wall,pale,max(plate,glass));
    if(style<.49){
      float vessel=roomBox(p,0.,.324,.023,.042,aa);
      float stem=roomBox(p,0.,.387,.005,.026,aa);
      float bud=1.-smoothstep(.018-aa,.018+aa,length(p-vec2(0.,.416)));
      wall=mix(wall,pale,vessel);
      wall=mix(wall,vec3(.08,.181,.052),stem);
      return mix(wall,vec3(.64,.117,.042),bud);
    }
    return mix(wall,wood,roomBox(p,0.,.328,.042,.046,aa));
  }
  if(useId==10.){
    // Neighbourhood stores use a shared counter kit, never a clothing
    // rail below a bakery sign. Stagger a stock shelf and a small till.
    float shelf=roomBox(p,-.26,.359,.226,.359,aa);
    vec3 goods=roomStock(vec2((x+.486)/.452,p.y/.718),
                         vec2(5.+floor(4.*style),4.),k,aa,wood);
    wall=mix(wall,goods,shelf);
    float counter=roomBox(p,.157,.153,.327,.153,aa);
    float edge=roomBox(p,.157,.316,.34,.014,aa);
    wall=mix(wall,wood,counter);
    wall=mix(wall,pale,edge);
    float stand=roomBox(p,.344,.365,.015,.042,aa);
    float display=roomBox(p,.344,.429,.093,.061,aa);
    wall=mix(wall,steel,max(stand,display));
    float tray=roomBox(p,.066,.393,.161,.063,aa);
    vec3 wares=roomStock(vec2((x+.095)/.322,(p.y-.33)/.126),vec2(6.,1.),k+17.,aa,wood);
    return mix(wall,wares,tray);
  }
  if(useId==8.){
    // Landing + descending flight, staggered balusters and a handrail.
    float ramp=.36-.53*x;
    float tread=.36-.06*floor(x*8.83+.5);
    float stairs=1.-smoothstep(tread-aa,tread+aa,p.y);
    float post=1.-smoothstep(.008-aa,.008+aa,abs(fract(x*6.+.5)-.5)/6.);
    post*=1.-smoothstep(ramp+.29-aa,ramp+.29+aa,p.y);
    float rail=1.-smoothstep(.015-aa,.015+aa,abs(p.y-ramp-.29));
    return mix(mix(wall,steel,max(post,rail)),vec3(.22,.237,.242),stairs);
  }
  if(useId==6.){
    // Broad reception island with individual brass-framed counter screens.
    float counter=roomBox(p,0.,.173,.454,.168,aa);
    float desk=roomBox(p,0.,.347,.469,.025,aa);
    float piece=roomBox(q,.246,.499,.158,.162,aa);
    float pane=roomBox(q,.246,.496,.147,.149,aa);
    wall=mix(wall,wood,counter);
    wall=mix(wall,vec3(.54,.36,.117),max(desk,piece));
    wall=mix(wall,vec3(.18,.263,.281),pane*.36);
    return mix(wall,pale,roomBox(q,.246,.412,.053,.049,aa));
  }
  if(useId==7.){
    // Tall columns with projecting plinths and cap stones. Preserve the
    // open central aisle; no residential furniture in ceremonial spaces.
    float spacing=.255+.19*style;
    float shaft=roomBox(q,spacing,.465,.052,.50,aa);
    float foot=roomBox(q,spacing,.067,.086,.072,aa);
    float cap=roomBox(q,spacing,.886,.093,.037,aa);
    float flank=clamp(.63+5.3*(spacing-q.x),.28,.93);
    wall=mix(wall,pale*flank,max(shaft,max(foot,cap)));
    return wall;
  }
  if(useId==4.){
    // High-bay warehouse or service room: industrial uprights, stacked
    // crates and ducts. Leave part of the bay clear for a loading aisle.
    if(style>.53){
      float tank=roomBox(q,.213,.315,.158,.277,aa);
      float cover=roomBox(q,.213,.592,.176,.019,aa);
      float tubes=roomBox(q,.213,.67,.023,.097,aa);
      float duct=roomBox(p,0.,.762,.77,.032,aa);
      float side=clamp(.69+3.02*(q.x-.213),.20,1.);
      wall=mix(wall,vec3(.261,.324,.364)*side,tank);
      return mix(wall,steel,max(max(tubes,duct),cover));
    }
    float spacing=.41+.12*style;
    float rack=roomBox(p,0.,.33,spacing,.33,aa);
    vec3 bins=roomStock(vec2(.5+p.x/(2.*spacing),p.y/.66),vec2(4.,3.),k,aa,wood);
    wall=mix(wall,bins,rack);
    float post=roomBox(q,spacing,.42,.023,.42,aa);
    float pipe=roomBox(p,0.,.820,.94,.037,aa);
    return mix(wall,steel,max(pipe,post));
  }
  if(useId==3.){
    // A shop window alternates between stepped showcases, a clothing
    // rail and a wall of merchandise. No workstation floating at the front.
    float shop=roomDice(k+50.);
    if(shop<.38){
      float podium=roomBox(p,0.,.11,.47,.11,aa);
      wall=mix(wall,pale,podium);
      vec2 bust=vec2(q.x-.202,p.y-.218);
      float neck=roomBox(bust,0.,.357,.031,.085,aa);
      float head=1.-smoothstep(.072-aa,.072+aa,length((bust-vec2(0.,.478))*vec2(1.23,.84)));
      float coat=roomBox(bust,0.,.164,.162-.142*bust.y,.166,aa);
      wall=mix(wall,pale,max(neck,head));
      return mix(wall,mix(steel,fabric,step(0.,x)),coat);
    }
    if(shop<.74){
      float rail=roomBox(p,0.,.653,.46,.011,aa);
      float post=roomBox(q,.43,.322,.011,.322,aa);
      float lane=floor(x*8.+.5);
      float local=abs(x-lane*.125);
      float offset=roomDice(k+lane*34.);
      float hanger=roomBox(vec2(local,p.y),0.,.598,.006,.055,aa);
      float coat=roomBox(vec2(local,p.y),0.,.42,.068-.031*p.y,.134+.062*offset,aa);
      float limit=step(abs(lane),3.);
      wall=mix(wall,steel,max(max(rail,post),limit*hanger));
      return mix(wall,mix(fabric,pale,offset),limit*coat);
    }
    float podium=roomBox(p,-.18,.127,.156,.129,aa);
    float lower=roomBox(p,.139,.083,.15,.082,aa);
    wall=mix(wall,pale,max(podium,lower));
    wall=mix(wall,fabric,roomBox(p,-.18,.339,.067,.084,aa));
    return roomPlant(wall,p-vec2(.139,.16),wood,aa);
  }
  if(useId==5. || (useId==1. && style<.22)){
    // Vary headboard width, linen, runner and pillow placement while
    // keeping hotel windows recognisably different from office blinds.
    float edge=.26+.14*style;
    float head=roomBox(p,0.,.235,edge+.035,.21,aa);
    float bed=roomBox(p,0.,.124,edge,.102,aa);
    float pillows=roomBox(q,edge*.48,.254,edge*.421,.053,aa);
    float runner=roomBox(p,0.,.113,edge,.042,aa);
    wall=mix(wall,wood,head);
    wall=mix(wall,pale,max(bed,pillows));
    return mix(wall,fabric,runner);
  }
  if(useId!=2. && style<.52){
    float width=.30+.132*style;
    float sofa=roomBox(p,0.,.157,width,.14,aa);
    float cushions=roomBox(q,.5*width,.223,.45*width,.075,aa);
    float arms=roomBox(q,width,.135,.034,.113,aa);
    return mix(wall,fabric*(.68+.41*cushions-.19*arms),max(sofa,arms));
  }
  if(useId!=2. && style<.68){
    float cabinet=roomBox(p,0.,.143,.326,.14,aa);
    float joint=roomBox(q,.109,.143,.005,.14,aa);
    wall=mix(wall,wood*(1.-.45*joint),cabinet);
    return roomPlant(wall,p-vec2(.169,.279),pale,aa);
  }
  if(useId==1. && style<.855){
    // Tall floor lamp next to a pair of low side chairs.
    float stand=roomBox(p,.297,.269,.009,.27,aa);
    float shade=roomBox(p,.297,.548,.109-.31*(p.y-.548),.071,aa);
    float chair=roomBox(vec2(abs(x+.093),p.y),.143,.215,.101,.092,aa);
    wall=mix(wall,wood,stand);
    wall=mix(wall,pale,shade);
    float leg=roomBox(vec2(abs(abs(x+.093)-.143),p.y),.075,.071,.009,.071,aa);
    return mix(mix(wall,wood,leg),fabric,chair);
  }
  // Workstation with single or twin monitors, or a clear meeting table.
  float top=roomBox(p,0.,.282,.368,.016,aa);
  float legs=roomBox(q,.314,.14,.016,.14,aa);
  wall=mix(wall,wood,max(top,legs));
  if(useId==2. && style<.29)return wall;
  float offset=.085+.07*step(.58,style);
  vec2 screen=useId==2. && style>.59 ? q : p;
  float post=roomBox(screen,offset,.35,.014,.064,aa);
  float monitor=roomBox(screen,offset,.458,.126,.084,aa);
  float panel=roomBox(screen,offset,.458,.115,.072,aa);
  wall=mix(wall,steel,max(post,monitor));
  return mix(wall,vec3(.124,.197,.223),panel);
}
`;
