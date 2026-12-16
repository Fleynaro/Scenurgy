import {araBinding} from "@scenurgy/characters-pack/ara-binding";
import type {WearableFitContext} from "@scenurgy/asset-sdk";

type Point=readonly [number,number,number];
type Weight={j:number;w:number};
const x01=(x:number)=>Math.min(1,Math.max(0,x));
function taper(x:number){
  const v=x01(x);
  return v*v*(3-2*v);
}

/** @param ctx - Actual morphed actor at equipment-build time.
 * @param points - Original fitted garment positions before UV seam splitting.
 * @param weights - The same 61-joint skin rows later emitted by fit().
 * @param mask - The original, immutable interior exclusion set from Ara.
 *
 * A loose sleeve can be authored to a chest cage triangle near the armpit,
 * even where its closest exposed support is the moving inner arm. Borrow
 * only the missing upper-arm share from nearby real skin. Never move the
 * rest shape, swap the garment, edit underlying skin or add a hidden mask.
 */
export function coupleShortSleeves(ctx:WearableFitContext,points:Point[],weights:Weight[][],mask:Uint16Array){
  const stock=araBinding(ctx.body);
  const excluded=new Set(mask),scale=ctx.body.target.stature/1.74;
  const joint=(id:string)=>{
    const n=ctx.body.model.rig.joints.findIndex(row=>row.id===id);
    if(n<0)throw Error("Unknown Ara sleeve landmark "+id);
    return n;
  };
  const chest=joint("chest"),low=joint("lumbar");
  for(const side of ["left","right"]){
    const arm=joint(side+"UpperArm"),roll=joint(side+"UpperArmRoll");
    const candidates:{at:Point;a:number;r:number}[]=[];
    const indices=stock.triangles(side+"UpperArm",0);
    const unique=new Set<number>();
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j],b=indices[j+1],c=indices[j+2];
      if(a===undefined||b===undefined||c===undefined)throw Error("Incomplete upper arm");
      if(excluded.has(a)||excluded.has(b)||excluded.has(c))continue;
      unique.add(a);unique.add(b);unique.add(c);
    }
    for(const id of unique){
      const skin=stock.skin(id);
      const a=skin.find(([j])=>j===side+"UpperArm")?.[1]??0;
      const r=skin.find(([j])=>j===side+"UpperArmRoll")?.[1]??0;
      if(a+r>.5)candidates.push({at:stock.point(id),a,r});
    }
    for(const [i,position] of points.entries()){
      if((position[0]>0)!==(side==="left"))continue;
      const row=weights[i];
      if(!row)throw Error("Missing Ara sleeve weights");
      const trunk=row.reduce((s,w)=>s+(w.j===chest||w.j===low?w.w:0),0);
      if(trunk<=0)continue;
      const present=row.reduce((s,w)=>s+(w.j===arm||w.j===roll?w.w:0),0);
      // The chest-only rows are not part of the rotating sleeve. Keeping the
      // original influence set also guarantees the four-weight budget and
      // prevents a discarded fifth entry from increasing the transfer cap.
      if(present<=0)continue;
      let a=0,r=0,sum=0,max=0;
      for(const p of candidates){
        const distance=Math.hypot(position[0]-p.at[0],position[1]-p.at[1],position[2]-p.at[2]);
        const influence=1-taper((distance/scale-.020)/.021);
        if(influence<=0)continue;
        a+=p.a*influence;r+=p.r*influence;sum+=influence;
        max=Math.max(max,influence);
      }
      if(!sum||a+r<=0)continue;
      const room=Math.max(0,(a+r)/sum-present);
      const borrow=Math.min(.48,.70*max*Math.min(trunk,room));
      if(borrow<=1e-6)continue;
      const useA=row.some(w=>w.j===arm)?a:0,useR=row.some(w=>w.j===roll)?r:0;
      const total=useA+useR;
      if(total<=0)continue;
      weights[i]=row.map(({j,w})=>{
        if(j===chest||j===low)return {j,w:w*(1-borrow/trunk)};
        const extra=j===arm?useA:j===roll?useR:0;
        return {j,w:w+borrow*extra/total};
      }).sort((u,v)=>v.w-u.w||u.j-v.j);
    }
  }
}
