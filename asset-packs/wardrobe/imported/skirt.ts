import type { WearableFitContext } from "@scenurgy/asset-sdk";

type Point = readonly [number, number, number];
type Lane = { j: number; w: number };
function ease(x:number){
  const t=Math.max(0,Math.min(1,x)); return t*t*(3-2*t);
}

/** Preserve the single connected authored skirt. Borrow the source outfit
 * behavior: suspend its transverse center from the pelvis and blend toward
 * both legs over a continuous band. A mid-calf garment may follow both
 * shins softly as they lift. Never bind the complete skirt to one thigh
 * just because an original proxy reference to a helper is near that side.
 * Does not bake a different cut or reshape any original coordinate. */
export function drapeSkirt(
  ctx:WearableFitContext,joints:ReadonlyMap<string,number>,points:readonly Point[],written:Lane[][],
){
  const hip=ctx.body.anchors.hips?.at, a=ctx.body.anchors.leftShin?.at,b=ctx.body.anchors.rightShin?.at;
  const l=ctx.body.anchors.leftUpperArm?.at,r=ctx.body.anchors.rightUpperArm?.at;
  if(!hip||!a||!b||!l||!r)throw Error("Missing native skirt anchors");
  const h=ctx.body.target.stature/1.74;
  const knee=(a[1]+b[1])/2, span=Math.max(0.19*h,hip[1]-knee);
  const across=Math.max(0.22*h,(l[0]-r[0])*0.56);
  function joint(id:string){
    const p=joints.get(id);
    if(p===undefined)throw Error("Missing native skirt joint "+id);
    return p;
  }
  const pelvis=joint("hips"),lThigh=joint("leftThigh"),rThigh=joint("rightThigh"),
    lShin=joint("leftShin"),rShin=joint("rightShin");
  for(const [i,[x,y,z]] of points.entries()){
    const drop=hip[1]-y;
    const blend=ease(drop/(0.12*h));
    const authored=written[i];
    if(!(blend>0)||!authored)continue;
    const left=ease(0.5+(x-hip[0])/across), radial=Math.hypot(x-hip[0],z-hip[2]);
    const fall=ease(drop/(0.63*span));
    const follows=fall*(1-0.74*ease((radial-0.13*h)/(0.20*h)));
    const calves=ease((knee-y)/(0.17*h))*(z<hip[2]?0.54:0.73);
    const map=new Map<number,number>();
    function put(j:number,w:number){if(w>0)map.set(j,(map.get(j)??0)+w);}
    for(const j of authored)put(j.j,j.w*(1-blend));
    const legs=blend*follows;
    put(pelvis,blend-legs);
    put(lThigh,legs*left*(1-calves));put(rThigh,legs*(1-left)*(1-calves));
    put(lShin,legs*left*calves);put(rShin,legs*(1-left)*calves);
    const largest=[...map.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,4);
    const sum=largest.reduce((a,[,b])=>a+b,0);
    written[i]=largest.map(([j,w])=>({j,w:w/sum}));
  }
}
