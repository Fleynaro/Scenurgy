import type {Ink} from "../../../../../construction/observed-model";
import type {FrontWall} from "../../../construction/observed-frontage";

type FinishRow={readonly height:number;readonly paints:readonly Ink[]};
type Showcase={
 readonly id:string;readonly left:number;readonly right:number;
 readonly bottom:number;readonly top:number;readonly panes:number;
 readonly frame:Ink;readonly lights:readonly Ink[];
 /** Upper edge of the opaque display plinth, not a new wall or an interior. */
 readonly lower?:FinishRow;
 /** Lower edge of a fascia fitted inside the window frame. */
 readonly header?:FinishRow;
 readonly transom?:number;
 readonly lattice?:{readonly panes:number;readonly top:number;readonly ink:Ink};
};

/** Sheet-metal sash, independent glass panes and those opaque courses that
 * are visible in multiple street images. The original wall is never moved.
 * Near models the raised bars; Mid keeps their depth plane and full coarse
 * rhythm; Far retains the broad material courses without the small bars. */
export function photoShowcase(w:FrontWall,s:Showcase){
 const a=Math.max(.008,s.left),b=Math.min(w.length-.008,s.right);
 const bottom=Math.max(.04,s.bottom),top=Math.min(w.top-.06,s.top);
 const wide=b-a,thick=.061;
 if(wide<.25||top-bottom<.32||!s.lights.length)return;
 const lead=.102,pane=.064;
 const x=(i:number,n:number)=>a+wide*i/n;
 const depth=(tag:string,kind:string,ink:Ink,l:number,r:number,foot:number,head:number)=>{
  if(r<=l||head<=foot)return;
  if(w.lod==="near")w.solid(s.id+"."+tag,kind,ink,(l+r)/2,(foot+head)/2,r-l,head-foot,lead);
  else w.wall(s.id+"."+tag,kind,ink,l,r,foot,head,lead);
 };
 w.wall(s.id+".rebate","showcaseRebate",s.frame,a,b,bottom,top,.049);
 const count=Math.max(1,Math.min(w.lod==="far"?1:s.panes,Math.floor(wide/.20)));
 const lowerHeight=s.lower?Math.max(bottom+thick,Math.min(s.lower.height,top-.26)):bottom;
 const headerHeight=s.header?Math.min(top-thick,Math.max(s.header.height,lowerHeight+.20)):top;
 const rows=(tag:string,kind:string,paints:readonly Ink[],foot:number,head:number)=>{
  if(!paints.length||head-foot<.018)return;
  for(let i=0;i<count;i++){
   const l=x(i,count)+thick/2,r=x(i+1,count)-thick/2;
   w.wall(s.id+"."+tag+i,kind,paints[i%paints.length]!,l,r,foot,head,pane);
  }
 };
 const transom=s.transom;
 const divide=transom!==undefined&&transom>lowerHeight+.10&&transom<headerHeight-.10;
 const from=lowerHeight+thick/2,to=headerHeight-thick/2;
 if(divide&&w.lod!=="far"){
  rows("pane","showcaseGlazing",s.lights,from,transom-thick/2);
  rows("headlight","showcaseTransomGlazing",[s.lights.at(-1)!],transom+thick/2,to);
  depth("transom","showcaseTransom",s.frame,a,b,transom-thick/2,transom+thick/2);
 }else rows("pane","showcaseGlazing",s.lights,from,to);
 if(s.lower)rows("lower","showcaseOpaquePanel",s.lower.paints,bottom+thick/2,lowerHeight-thick/2);
 if(s.header)rows("header","showcaseHeader",s.header.paints,headerHeight+thick/2,top-thick/2);
 if(w.lod==="far")return;
 depth("sill","showcaseSill",s.frame,a,b,bottom,bottom+thick);
 depth("cap","showcaseHead",s.frame,a,b,top-thick,top);
 if(s.lower)depth("lowerBar","showcaseTransom",s.frame,a,b,lowerHeight-thick/2,lowerHeight+thick/2);
 if(s.header)depth("headerBar","showcaseTransom",s.frame,a,b,headerHeight-thick/2,headerHeight+thick/2);
 for(let i=0;i<=count;i++){
  const u=x(i,count);
  depth("post"+i,"showcaseMullion",s.frame,Math.max(a,u-thick/2),Math.min(b,u+thick/2),bottom+thick,top-thick);
 }
 if(s.lattice){
  const count=w.lod==="near"?s.lattice.panes:Math.ceil(s.lattice.panes/2);
  for(let i=1;i<count;i++) {
   const u=x(i,count);
   // These slim decorative bars are only a visible grid in the glass pane;
   // the stock does not model locks or other functional security details.
   w.wall(s.id+".lightBar"+i,"showcaseLightGrid",s.lattice.ink,u-.013,u+.013,
    lowerHeight+thick*.77,Math.min(s.lattice.top,headerHeight-thick*.77),lead+.007);
  }
 }
}
