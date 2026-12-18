import type {Ink,LOD} from "../../../../../construction/observed-model";

/** Registered exterior edge in metres along its original archive plane.
 * Implementations are closed layers above the immutable wall; none supplies
 * new connectivity, interior space, cadastral entrances or street objects. */
export interface RedResidenceWall {
 readonly edge:number;
 readonly length:number;
 readonly height:number;
 readonly lod:LOD;
 rect(id:string,kind:string,ink:Ink,lo:number,hi:number,bottom:number,top:number,depth?:number):void;
 box(id:string,kind:string,ink:Ink,u:number,y:number,width:number,height:number,depth:number):void;
}
const floorY=[1.49,4.35,7.00,9.81,12.58,15.31,18.05] as const;
export const redResidenceStudy={
  northGlazedReturn:1,street:6,brickReturn:10,cornerStack:11,south:13,nominalHeight:21,
  stations:[
    "1408407768_649024187_23_1759225522", // central shopfront and yellowish light balconies
    "1408407542_649027354_23_1759225517", // southeast end and two street shop windows
    "1408408013_649021133_23_1759225527", // northeast street and north glass return
    "1408408413_649015093_23_1759225627", // distant north confirmation of whole outline
    "1408407297_649030778_23_1759225511", // full south elevation
    "1408409492_649031856_23_1759225505", // southeast long baseline
  ],
  storeyCentres:floorY,
  streetStacks:[.226,.518,.775],
  southernStacks:[.291,.824],
} as const;
/** @param w Bound wall. @param id Unique component. @param material Field
 * finish. @param a From metres along the wall. @param b To metres along the
 * wall. @param bottom Lower elevation. @param top Upper elevation.
 * @param d Cover depth. Keeps corner boundaries and roof profile intact. */
function strip(w:RedResidenceWall,id:string,material:Ink,a:number,b:number,bottom:number,top:number,d=.025){
  const u=Math.max(.012,a),v=Math.min(b,w.length-.012),lo=Math.max(.015,bottom),hi=Math.min(w.height-.026,top);
  if(v-u>.024&&hi-lo>.024)w.rect(id,"facadeFinish",material,u,v,lo,hi,d);
}
/** @param w Bound wall. @param id Stable semantic group. @param x Centre
 * along wall, m. @param y Centre elevation. @param W Group width. @param H
 * Glazing height. @param depth Projection in metres. @param panes Confirmed
 * coarse divisions. @param frame Windows and shopfronts have different
 * finishes; no photographic images are used. @returns Emitted window bank. */
function glazing(w:RedResidenceWall,id:string,x:number,y:number,W:number,H:number,depth:number,panes:number,frame:Ink="frame"){
  const lo=Math.max(.033,x-W/2),hi=Math.min(w.length-.033,x+W/2),base=y-H/2,top=Math.min(w.height-.18,y+H/2);
  if(hi-lo<.44||top-base<.27||base<.03)return 0;
  w.rect(id+".frame","windowFrame",frame,lo,hi,base,top,depth);
  const number=Math.min(w.lod==="far"?Math.min(3,panes):panes,Math.floor((hi-lo)/.27));
  for(let i=0;i<number;i++){
    const a=lo+(hi-lo)*i/number,b=lo+(hi-lo)*(i+1)/number;
    // The few pale panes describe visible interior blinds or infill, not
    // lighting painted on the asset or a row of perfect mirror planes.
    const ink:Ink=(i*2+Math.floor(x+y))%7===0?"curtain":i%3===0?"glass3":i%3===1?"smokeGlass":"skyGlass";
    w.rect(id+".pane."+i,"windowPane",ink,a+.027,b-.026,base+.048,top-.058,depth+.011);
  }
  return 1;
}
/** @param w Bound wall. @param id Stable panel name. @param fraction Centre
 * along the wall (0..1). @param width Total metres. @param y Bank centre.
 * @param d Plan projection. @param panes Viewed division count.
 * @param parapet Concrete below the windows, metres.
 * @returns One glazed course, with solid soffit and no floating glass. */
function balcony(w:RedResidenceWall,id:string,fraction:number,width:number,y:number,d:number,panes:number,parapet=.63){
  const u=w.length*fraction,W=Math.min(width,2*Math.min(u,w.length-u)-.09),height=1.44;
  const depth=w.lod==="far"?.069:w.lod==="mid"?d*.82:d;
  const under=y-height/2,solidTop=y+height/2+.088,solidBottom=under-parapet;
  if(W<.95||solidBottom<.06||solidTop>w.height-.05)return 0;
  if(w.lod!=="far"&&depth>.19){
    w.box(id+".case","loggiaBody","chalk",u,(solidBottom+solidTop)/2,W,solidTop-solidBottom,depth);
    w.box(id+".soffit","loggiaSlab","sill",u,solidBottom+.085,W+.018,.17,depth+.032);
  }else{
    strip(w,id+".apron","chalk",u-W/2,u+W/2,solidBottom,under+.008,depth);
  }
  return glazing(w,id+".lights",u,y,W-.071,height,depth+.017,panes);
}
/** @param w Long observed external wall. @param from Start (fraction).
 * @param to End fraction. @param matte Whether the top turn has the observed
 * dark old cladding. @returns Glazed runs; the white fascia does not continue
 * over the genuinely brick return or onto the flat courtyard roof. */
function topRibbon(w:RedResidenceWall,from:number,to:number,matte=false){
  const a=from*w.length,b=to*w.length,u=(a+b)/2,W=b-a;
  const depth=w.lod==="near"?.59:w.lod==="mid"?.41:.082;
  const y=w.height-1.24,lo=y-1.15,hi=w.height-.13;
  if(w.lod!=="far"){
    w.box("topRibbonFascia","roofGalleryBody",matte?"darkBrick":"chalk",u,(lo+hi)/2,W,hi-lo,depth);
    w.box("topRibbonSoffit","loggiaSlab","sill",u,lo+.079,W,.158,depth+.044);
  }else strip(w,"topRibbonFascia",matte?"darkBrick":"chalk",a,b,lo,hi,depth);
  const groups=Math.max(2,Math.round(W/5.24)),span=W/groups;
  let n=0;
  for(let i=0;i<groups;i++)n+=glazing(w,"roofBand."+i,a+(i+.5)*span,y,span-.075,1.26,
    depth+.014,Math.max(3,Math.floor(span/.75)),matte?"shopCharcoal":"chalk");
  return n;
}
/** @param w Existing wall at the street-level address. @param owner Short
 * semantic panel. @param f Centre fraction. @param span Face width in metres.
 * @param sign Pigment of the blank fascia. Only the shell is pictured: no
 * business names, new door IDs, fitted locksets, or passable entrances. */
function stallFace(w:RedResidenceWall,owner:string,f:number,span:number,sign:Ink){
  const x=w.length*f,a=x-span/2,b=x+span/2;
  strip(w,owner+".reveal","seamConcrete",a,b,.19,3.54,.034);
  const vf=w.lod==="far"?.064:.117;
  glazing(w,owner+".display",x,1.49,span-.24,2.18,vf,Math.max(2,Math.floor(span/.69)));
  strip(w,owner+".fascia",sign,a-.025,b+.024,2.67,3.13,vf+.013);
  strip(w,owner+".threshold","sill",a,b,.235,.358,vf+.005);
  if(w.lod==="near"){
    // The plinth sits directly against the original wall rather than
    // drawing across the pavement or erasing an upstream lane segment.
    w.box(owner+".stoneSill","storefrontSill","panelConcrete",x,.165,span,.17,.22);
  }
}
/** @param w Exterior brick wall. @param columns Fractions along its archived
 * edge. @param upperCells Visible large windows, excluding the roof ribbon
 * tier when another component owns it. @param plinth Omit ordinary ground
 * windows in only the specific known commercial areas. @returns Opening count. */
function brickSashes(w:RedResidenceWall,columns:readonly number[],upperCells=7,plinth=false){
  let n=0;
  for(const [col,f] of columns.entries())for(const [row,y] of floorY.slice(0,upperCells).entries()){
    if(plinth&&row===0&&f>.15&&f<.83)continue;
    const W=(w.length<5?1.32:(col%3===2?1.50:1.75))*(row===0?.95:1);
    n+=glazing(w,"brickSash."+col+"."+row,w.length*f,y,W,row===0?1.18:1.29,.047,2,"chalk");
  }
  return n;
}
/** @param w Real street-facing east edge. @returns Number of individually
 * visible loggia/roof courses. Between the projecting upper stages the lower
 * plain street frames are mostly flush, and the shop windows are independent. */
function eastStreet(w:RedResidenceWall){
  strip(w,"streetBrick","russet",0,w.length,0,w.height);
  strip(w,"streetFoundation","panelConcrete",0,w.length,0,.39,.031);
  let rows=topRibbon(w,.049,.958);
  for(const [bay,u] of redResidenceStudy.streetStacks.entries()){
    const width=[5.35,5.17,4.82][bay]!,depth=[.72,1.034,.88][bay]!;
    for(const [i,y] of [4.39,7.14,9.69,12.57,15.40].entries()){
      // The 2025 front and oblique views agree on different solid soffits
      // between the two larger stacked units. Preserve the observed relief.
      const relief=i>=3?depth:i===2&&bay===0?.56:.13;
      rows+=balcony(w,"streetLoggia."+bay+"."+i,u,width*(i===0?.93:1),y,relief,5+((bay+i)%3===0?1:0),i===4?.76:.59);
    }
  }
  brickSashes(w,[.079,.368,.651,.910],7,true);
  stallFace(w,"streetShop.centralNorth",.480,2.83,"shutterBuff");
  stallFace(w,"streetShop.centralSouth",.555,2.20,"chalk");
  stallFace(w,"streetShop.northernGroup",.230,4.68,"umber");
  // Visible larger stair recess, deliberately no unverified roof canopy or extra door token.
  const door=w.length*.776;
  strip(w,"westwardRecess","seamConcrete",door-2.40,door+2.42,.21,3.55,.046);
  strip(w,"westwardOuterLeaf","faceGreen",door-1.31,door+.08,.28,2.60,.077);
  return rows;
}
/** @param w Long southern outside wall. @returns Two loggia columns with
 * different lower infill and an upper sidewalk-visible roof gallery. */
function southStreet(w:RedResidenceWall){
  let rows=topRibbon(w,.043,.982);
  for(const [k,f] of redResidenceStudy.southernStacks.entries()){
    const width=k===0?4.56:5.10;
    for(const [i,y] of [4.41,7.08,9.86,12.74,15.51].entries()){
      if(k===1&&i===0)continue; // Lower far section is screened in both photos.
      rows+=balcony(w,"southLoggia."+k+"."+i,f,width,y,i>=3?.78:.19,5,i===4?.75:.59);
    }
  }
  brickSashes(w,[.089,.172,.398,.485,.570,.666,.939],6);
  return rows;
}
/** @param w Recognised wall of this address.
 * @returns Directly observed glazed rows, or undefined to retain the earlier
 * provisional treatment of unreviewed and interior geometry. */
export function drawRedResidenceObservedWall(w:RedResidenceWall):number|undefined{
  const e=redResidenceStudy;
  if(w.edge===e.street)return eastStreet(w);
  if(w.edge===e.south)return southStreet(w);
  if(w.edge===e.brickReturn){
    // Wide terra-cotta return with four photographed columns and no white balconies.
    strip(w,"southeastLowCourse","balconyBrick",0,w.length,0,4.12,.026);
    strip(w,"southeastBand","warmBand",0,w.length,3.94,4.16,.037);
    brickSashes(w,[.214,.403,.593,.779],7);
    return 0;
  }
  if(w.edge===4){brickSashes(w,[.463],7);return 0;}
  if(w.edge===e.northGlazedReturn||w.edge===e.cornerStack){
    const W=w.length*(w.edge===e.northGlazedReturn?.865:.92),centre=w.edge===e.northGlazedReturn?.530:.570;
    let n=topRibbon(w,.059,.951,w.edge===e.cornerStack);
    for(const [i,y] of [4.25,7.03,9.82,12.53,15.15,17.90].entries())
      n+=balcony(w,"cornerWhiteLoggia."+i,centre,W,y,i>2?.38:.235,6,i>2?.72:.58);
    return n;
  }
  return undefined;
}
