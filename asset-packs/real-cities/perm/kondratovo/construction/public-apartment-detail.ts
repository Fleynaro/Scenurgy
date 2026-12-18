import type {Ink} from "../../../construction/observed-model";
import type {ReviewedWall} from "./surveyed-house";

const lights=["skyGlass","glass","glass2","curtain","glass3","smokeGlass"] as const;

/** A window in its own exterior-wall frame; traditional door shutters are not
 * randomly added. A negative depth can be used only inside a measured recess. */
export function apartmentWindow(w:ReviewedWall,tag:string,u:number,y:number,width:number,
    height:number,lightsN:number,variant:number,depth=.015){
 if(u-width/2<=.03||u+width/2>=w.length-.03||!w.showAt(u,y))return 0;
 const {rect,lod}=w,l=u-width*.5,r=u+width*.5,lo=y-height*.5,hi=y+height*.5;
 rect(tag+".frame","windowFrame","frame",l,r,lo,hi,depth+.025);
 const panes=lod==="far"?1:lightsN;
 for(let i=0;i<panes;i++){
  const p=(r-l)/panes;
  rect(tag+".glass."+i,"windowPane",lights[(variant+i*5+lights.length)%lights.length]!,
    l+i*p+.041,l+(i+1)*p-.040,lo+.052,hi-.048,depth+.04);
 }
 if(lod==="near"){
  rect(tag+".sill","windowSill","sill",l-.045,r+.041,lo-.047,lo+.014,depth+.087);
  rect(tag+".header","windowHeader","sill",l-.033,r+.041,hi+.004,hi+.036,depth+.045);
 }
 return 1;
}

/** Exterior painted-steel guard. The two returns tie back to the source face
 * so the porous front and its side views always meet the slab. */
export function balconyGuard(w:ReviewedWall,tag:string,u:number,width:number,low:number,high:number,
    depth:number,finish:Ink,fill?:Ink){
 const l=u-width*.48,r=u+width*.48,{rect,box,lod}=w;
 if(fill!==undefined)rect(tag+".panel","balconyParapet",fill,l,r,low,high-.09,depth-.006);
 rect(tag+".head","balconyRail",finish,l-.012,r+.012,high-.046,high,depth);
 rect(tag+".foot","balconyRail",finish,l-.012,r+.012,low,low+.031,depth);
 if(depth>.12)for(const [i,x] of [l,r].entries())
  box(tag+".return."+i,"balconyRail",finish,x,high-.023,.038,.045,depth);
 const n=lod==="near"?Math.max(4,Math.round(width/.21)):lod==="mid"?4:2;
 for(let i=0;i<n;i++){
  const x=l+(r-l)*i/(n-1);
  rect(tag+".picket."+i,"balconyRail",finish,x-.013,x+.013,low,high,depth+.003);
 }
}
