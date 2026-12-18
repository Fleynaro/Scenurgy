import type {Ink} from "../../../construction/observed-model";
import type {ReviewedWall} from "./surveyed-house";

type LightBank = {
  id:string; centre:number; centreY:number; width:number; height:number;
  panes:number; depth?:number|undefined; apron?:Ink|undefined; lowerPanelH?:number; surround?:Ink;
  glass?:readonly Ink[];
};
const neutralLights=["glass","curtain","glass2","glass3","smokeGlass"] as const;

/** Actual openings in an identified wall plane. Depth is kept in Near/Mid;
 * Far preserves the same spatial rhythms and opaque bands with fewer panes.
 * Cropped wall ends and archival doorway locations cannot be painted over. */
export function bank(w:ReviewedWall,s:LightBank):number{
  const a=Math.max(.035,s.centre-s.width/2),b=Math.min(w.length-.035,s.centre+s.width/2),depth=s.depth??0;
  const width=b-a,mid=(a+b)/2,foot=Math.max(w.plinth+.02,s.centreY-s.height/2),top=Math.min(w.h-.16,s.centreY+s.height/2);
  if(width<.41||top-foot<.34||!w.showAt(mid,(foot+top)/2))return 0;
  const inset=depth>.13,projection=w.lod!=="far"&&inset?depth:.058;
  const frame=s.surround??"frame",kind=inset?"glazedLoggia":"windowFrame";
  if(inset&&w.lod!=="far"){
    w.box(s.id+".casing",kind,frame,mid,(foot+top)/2,width,top-foot,projection);
    if(w.lod==="near")w.box(s.id+".drip","windowSill","sill",mid,foot-.030,width+.034,.055,projection+.063);
  }else w.rect(s.id+".casing",kind,frame,a,b,foot,top,projection);
  const apr=s.lowerPanelH??.43;
  if(s.apron&&foot-apr>=w.plinth){
    if(w.lod==="far")w.rect(s.id+".apron","loggiaApron",s.apron,a,b,foot-apr,foot,projection);
    else w.box(s.id+".apron","loggiaApron",s.apron,mid,foot-apr/2,width,apr,projection+.012);
  }
  const count=Math.max(1,Math.min(w.lod==="far"?Math.min(2,s.panes):s.panes,Math.floor(width/.235)));
  const glass=s.glass?.length?s.glass:neutralLights,seed=Math.round(3*mid+4*top);
  for(let k=0;k<count;k++){
    const l=a+k*width/count,r=a+(k+1)*width/count;
    w.rect(s.id+".pane."+k,"windowPane",glass[(seed+k*2)%glass.length]!,
      l+.035,r-.037,foot+.071,top-.062,projection+.012);
  }
  return 1;
}

/** A coarser photo matched pigment boundary; no claim that each brick was
 * measured. Side/range is chosen by the individual house recipe. */
export function field(w:ReviewedWall,id:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,z=.027){
  w.rect(id,"observedFinishField",ink,Math.max(.008,u0),Math.min(u1,w.length-.008),Math.max(w.plinth,y0),Math.min(w.h-.045,y1),z);
}
