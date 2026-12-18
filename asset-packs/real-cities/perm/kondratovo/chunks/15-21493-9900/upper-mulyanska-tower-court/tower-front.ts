import {type FrontWall} from "../../../construction/observed-frontage";

/** Reviewable first-pass brick/loggia rhythm. The orientation and broad surface
 * breaks come from the public views; actual bay counts on obscured facades are not asserted. */
export function towerFront(w:FrontWall,style:0|1){
 const L=w.length,h=w.top,[dx,dz]=w.outward;
 if(L<3.0||h<6.2||dx<-.18)return;
 const levels=Math.max(2,Math.round(h/3)-1),pitch=(h-2.5)/levels;
 const sparse=w.lod==="far";
 const alignEast=dx>.63,alignSouth=dz<-.59,alignNorth=dz>.59;
 // Stair cores and unusually short returns are left as masonry.
 const stripes=alignEast||alignSouth||alignNorth;
 const loggia=(alignEast&&L>8.6)||(alignSouth&&L>12.8)||(style===1&&alignNorth&&L>11.4);
 const bays=Math.max(1,Math.min(11,Math.floor(L/(loggia?3.5:2.9))));
 if(stripes)for(let f=0;f<levels;f++){
  const y=1.32+pitch*f;
  if(!sparse||f%3===0)w.wall("masonryJoint"+f,"horizontalMasonryCourse","warmBand",.035,L-.035,y,y+.047,.009);
  if(sparse&&f%3!==0)continue;
  for(let n=0;n<bays;n++){
   if(sparse&&n%2!==0)continue;
   const k=(n+.5)*L/bays, lightLoggia=loggia&&(n%3!==1||L<9.5), half=Math.min(lightLoggia?1.31:.63,(L/bays)*.40);
   const v0=k-half,v1=k+half;
   if(lightLoggia){
    w.wall("loggiaSill"+f+"_"+n,"paleLoggiaSill","sill",v0-.06,v1+.06,y+.43,y+.61,.073);
   }
   // Adjacent, non-overlapping paint and glazing quads. A pale full backing plane
   // under glass shows through in long oblique views, especially on tall towers.
   const b=y+.67,t=y+(lightLoggia?1.80:1.55),key="towerBay"+f+"_"+n;
   const ink=lightLoggia?"frame":"sill",s=lightLoggia?.067:.041;
   w.wall(key+".glass","windowGlazing",(n*13+f*7+style*3)%11===0?"glass":"glass2",v0,v1,b,t,.087);
   if(sparse)continue;
   w.wall(key+".left","windowTrim",ink,v0-s,v0,b-s,t+s,.094);
   w.wall(key+".right","windowTrim",ink,v1,v1+s,b-s,t+s,.094);
   w.wall(key+".bottom","windowTrim",ink,v0,v1,b-s,b,.094);
   w.wall(key+".top","windowTrim",ink,v0,v1,t,t+s,.094);
   const panes=lightLoggia?(w.lod==="near"?3:w.lod==="mid"?2:1):1;
   for(let j=1;j<panes;j++){
    const u=v0+(v1-v0)*j/panes;
    w.wall(key+".mullion"+j,"windowMullion",ink,u-.027,u+.027,b,t,.106);
   }
  }
 }
}
