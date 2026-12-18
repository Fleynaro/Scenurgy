import type {FrontWall} from "../../../construction/observed-frontage";
import type {Ink,XZ} from "../../../../../construction/observed-model";

/** Courtyard fronts share an observed panel language, not an owner or footprint.
 * Detail measured from the obvious near facade; hidden entries are never drawn. */
export function courtyardTowerFront(w:FrontWall,coreEdge:number,shade:"a"|"b"){
 const length=w.length,[dx,dz]=w.outward,levels=Math.round(w.top/3)-1,spacing=(w.top-2.9)/levels;
 if(length<3.6||w.top<10)return;
 if(w.edge===coreEdge){
  const u=length*.50,wide=Math.min(3.38,length*.40),left=u-wide,right=u+wide;
  w.wall("coreLintelBand","precastConcreteFrame","chalk",left-.09,right+.09,2.1,2.87,.047);
  w.wall("coreDarkBacking","latticeShadow","shopCharcoal",left,right,2.88,w.top-.32,.031);
  const midHalf=.78;
  w.wall("latticeCenter","precastConcreteCore","civicCream",u-midHalf,u+midHalf,2.9,w.top-.34,.074);
  for(let f=0;f<levels;f++){
   const y=3.0+f*spacing,ey=y+Math.min(2.57,spacing-.06);
   if(w.lod==="far"){
    if(f%2===0)w.wall("farCore"+f,"simplifiedConcreteLattice","pale",left,right,y+.12,y+.29,.072);
    continue;
   }
   for(const [j,side] of [-1,1].entries()){
    const s=side<0?left:u+midHalf+.10,t=side<0?u-midHalf-.10:right;
    const posts=w.lod==="near"?7:4;
    for(let n=0;n<posts;n++){
     const x=s+(t-s)*(n+.5)/posts,sz=w.lod==="near"?.073:.11;
     w.wall("latticePost"+f+"_"+j+"_"+n,"precastConcreteLattice","civicCream",x-sz,x+sz,y+.16,ey,.105);
    }
   }
   w.wall("latticeSeparator"+f,"precastConcreteLintel","pale",left,right,y+.03,y+.19,.116);
   const spokes=w.lod==="near"?12:8,r=.35;
   const disk=Array.from({length:spokes},(_,i)=>[u+Math.cos(i*Math.PI*2/spokes)*r,y+1.23+Math.sin(i*Math.PI*2/spokes)*r] as XZ);
   w.plaque("circularShade"+f,"roundShadowInTheFacade","black",disk,.085,.013);
  }
  return;
 }
 if(dz<-.65||Math.abs(dx)>.88&&length>10.9)return;
 const count=Math.max(1,Math.floor(length/2.63));
 const southWhite=dz>.62&&[7,11,3].includes(w.edge);
 const baysLight:Ink=shade==="a"?"chalk":"shutterBuff";
 for(let f=0;f<levels;f++){
  if(w.lod==="far"&&f%2!==0)continue;
  const y=1.84+f*spacing;
  w.wall("panelSeam"+f,"paintedPanelJoint","warmBand",.013,length-.013,y,y+.04,.011);
  for(let j=0;j<count;j++){
   const x=(j+.5)*length/count,balcony=southWhite&&(j===0||j===count-1),half=Math.min(balcony?1.14:.58,(length/count)*.41),a=x-half,b=x+half,t=y+(balcony?1.68:1.55),lo=y+.53,key="bay"+f+"_"+j;
   if(balcony)w.wall(key+".slab","paleGlazedBalconyApron",baysLight,a,b,y+.06,y+.49,.084);
   w.wall(key+".glass","windowGlazing","glass2",a,b,lo,t,.071);
   const edge=.041;
   w.wall(key+".outerLeft","windowTrim","frame",a-edge,a,lo-edge,t+edge,.082);
   w.wall(key+".outerRight","windowTrim","frame",b,b+edge,lo-edge,t+edge,.082);
   w.wall(key+".head","windowTrim","frame",a,b,t,t+edge,.082);
   w.wall(key+".sill","windowTrim","frame",a,b,lo-edge,lo,.082);
   if(w.lod!=="far"&&balcony)w.wall(key+".divider","windowMullion","frame",x-.025,x+.025,lo,t,.092);
  }
 }
}
