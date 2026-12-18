import type {Ink,LOD} from "../../../../../../construction/observed-model";

/** Existing wall in edge-local metres. Negative depth would place a surface
 * inside the house; observed sashes therefore use a dark front reveal
 * rather than an entry or a hypothetical hole in the archived shell. */
export interface StreetFace{
 readonly edge:number;
 readonly length:number;
 readonly lod:LOD;
 rect(id:string,kind:string,ink:Ink,x:number,y:number,width:number,height:number,offset?:number):void;
 box(id:string,kind:string,ink:Ink,x:number,y:number,width:number,height:number,offset:number,depth:number):void;
}

/** Colour fields observed from public roads. Unobserved returns keep the
 * existing restrained wall treatment; they do not get cloned brick bands.
 * @param edge Exact source outline index (not a compass-facing guess).
 * @param fallback Default comparative envelope material.
 * @returns Representative wall stock for the photographed mode. */
export function sevenStreetMaterial(edge:number,fallback:Ink):Ink{
 if(edge===5)return "rust";
 if(edge===1||edge===4||edge===6)return "pale";
 return fallback;
}

/** Draw a single sash in the measured row, with depth and framing that LOD
 * can simplify without changing the observation's centre or outer width. */
function light(w:StreetFace,id:string,x:number,y:number,wide:number,high:number,ink:Ink,panes=2){
 w.rect(id+".reveal","windowReveal","deepBrick",x,y,wide+.16,high+.11,.026);
 if(w.lod==="far"){w.rect(id+".pane","windowPane",ink,x,y,wide,high,.045);return;}
 w.rect(id+".frame","windowFrame","frame",x,y,wide,high,.045);
 for(let i=0;i<panes;i++)
  w.rect(id+".pane."+i,"windowPane",ink,x+((i+.5)/panes-.5)*wide,y,wide/panes-.071,high-.108,.061);
 if(w.lod==="near")w.box(id+".sill","windowSill","sill",x,y-high/2-.022,wide+.13,.066,.059,.11);
}

/** Refined public wall output and compact semantic counts. Undefined keeps
 * the independent old presentation on an unseen side. A zero count means
 * no panes were visible in the reviewed footprint segment.
 * @param w One actual edge, preserving its original direction and entry.
 * @returns Width/height-calibrated window and corner gallery counts. */
export function drawSevenStreetFace(w:StreetFace):{windows:number;balconies:number}|undefined{
 const L=w.length;
 if(w.edge===5){
  // Read straight off the south 2025 frame. Additional bays to its east
  // are not resolved behind the tree; no speculative doubled row.
  const ys=[4.70,7.16,9.65,12.29,14.96] as const;
  const u=[.728,.719,.705,.699,.692] as const;
  for(const [i,y] of ys.entries())
   light(w,"observedSouthSash."+i,L*u[i]!,y,i===4?1.40:1.55,1.27,
     i===0?"smokeGlass":i===4?"curtain":"glass3",i===0?2:3);
  w.rect("observedSouthBaseGrille","brickPlinthGrille","shopCharcoal",L*.742,.88,.86,.54,.033);
  return {windows:5,balconies:0};
 }
 if(w.edge===4){
  // Pale east masonry cheek, with a remote, visibly receding second part
  // obscured by the one-storey frontage. The attic sash fits the real gable.
  for(const [i,y] of [5.82,8.89,11.67,14.2,16.91].entries())
   light(w,"observedEastCheek."+i,L*(.257+i*.003),y,1.30,1.29,i===4?"glass2":"smokeGlass");
  return {windows:5,balconies:0};
 }
 if(w.edge===6){
  const u=L*.102, depth=.87,width=1.69;
  // The southwest corner stack is supported by each real slab. Glazing
  // changes by floor, while the visible outside edge stays exactly engaged.
  for(const [i,y] of [5.02,7.72,10.56,13.43].entries()){
   const id="observedWestCorner."+i;
   w.rect(id+".reveal","balconyDoor","smokeGlass",u,y+.09,.95,1.99,.031);
   w.box(id+".floor","balconySlab","sill",u,y-.66,width+.064,.14,depth/2,depth);
   w.box(id+".apron","balconyCladding",i===1?"pavement":"baseGray",u,y-.254,width,.69,depth/2,depth);
   w.box(id+".sash","balconyFrame",i===3?"umber":"sill",u,y+.638,width,.966,depth/2,depth);
   const p=w.lod==="far"?1:3;
   for(let j=0;j<p;j++)
    w.rect(id+".glass."+j,"balconyPane",i===3?"glass2":i===1?"smokeGlass":"glass3",u+((j+.5)/p-.5)*width,
      y+.638,width/p-.054,.87,depth+.019);
  }
  return {windows:0,balconies:4};
 }
 if(w.edge===1){
  // The positive exposed streak in the northeast 2023 frame follows the
  // eastern side of the centre facade, not a row repeated across the end.
  w.rect("brickPanel.north","brickField","deepBrick",L*.813,8.47,L*.295,15.1,.020);
  for(const [i,y] of [6.8,9.53,12.27].entries()){
   const id="observedNorthGallery."+i;
   w.box(id+".back","recessedLoggia","baseGray",L*.789,y,1.82,2.13,.150,.300);
   w.rect(id+".apron","galvanizedLoggiaApron",i===0?"sill":"baseGray",L*.789,y-.72,1.69,.55,.311);
   w.rect(id+".sash","loggiaFrame","frame",L*.789,y+.306,1.69,1.43,.310);
   // Front panes are layered above the frame on the shallow projection.
   const panes=w.lod==="far"?1:3;
   for(let k=0;k<panes;k++)
    w.rect(id+".front."+k,"loggiaPane","glass3",L*.789+((k+.5)/panes-.5)*1.61,y+.313,1.61/panes-.063,1.28,.315);
  }
  return {windows:3,balconies:0};
 }
 return undefined;
}
