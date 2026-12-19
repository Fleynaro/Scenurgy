import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Paint } from "./modules";

/** A wall-fitted, permanently mounted display sconce. Origin is on the
 * finished backing plane, at the lower silhouette datum. Shape recipes
 * emit reusable convex profiles, never the flattened reference triangles. */
export type WallSconce = Readonly<{
  id: string;
  at: Vec3;
  yaw: number;
  span: number;
  rise: number;
  depth: number;
  lensRatio: number;
  body: Paint;
  bracket: Paint;
  lens: Paint;
}>;
type Section = readonly (readonly [depth: number, height: number])[];

export function wallSconcePoint(o: WallSconce,[u,h,v]:Vec3):Vec3 {
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+h,o.at[2]-s*u+c*v];
}

const clip:Section=[[0,.03],[.26,.02],[.79,.27],[.8,.68],[.25,.93],[0,.92]];
const tie:Section=[[.30,.35],[.64,.35],[.64,.67],[.30,.67]];
const near:Section=[[.46,0],[.73,.01],[1,.38],[.83,.74],[.57,1],[.15,.73],[.17,.35]];
const mid:Section=[[.46,0],[.73,.01],[1,.38],[.57,1],[.15,.73]];
const far:Section=[[0,.16],[.53,0],[1,.38],[.57,1],[0,.89]];

/** Far folds both stamped mounting clips into an economical wall-seated
 * silhouette. At other distances two real brackets support a canted shade.
 * The diffuser replaces its own signed patch: no overlapping luminous decal
 * or point light, and no silhouette, halo, or contact topology copied. */
export function wallSconceModule(w:Structure,o:WallSconce,lod:Detail) {
  const {at,yaw,span,rise,depth,lensRatio}=o;
  if(![...at,yaw,span,rise,depth,lensRatio].every(Number.isFinite)||
    !(span>0&&rise>0&&depth>0&&lensRatio>0&&lensRatio<.6375))
    throw new RangeError("Invalid wall sconce recipe");
  const q=(x:number,[v,h]:Section[number])=>wallSconcePoint(o,[x*span,h*rise,v*depth]);
  const sweep=(suffix:string,r:Section,a:number,b:number,mat:Paint,optical?:number)=>{
    const id=o.id+"."+suffix;
    // Section coordinates are (depth,height); CCW there is clockwise in
    // (height,depth) as seen from the positive axial end.
    const area=r.reduce((s,[v,h],i)=>{const [p,k]=r[(i+1)%r.length]!;return s+v*k-p*h;},0);
    const back=(x:number)=>q(x,r[0]!);
    for(const [i,start] of r.entries()){
      const next=r[(i+1)%r.length]!;
      if(start[0]===0&&next[0]===0)continue;
      const face=(tag:string,paint:Paint,u:number,v:number)=>{
        const p=q(u,start),m=q(v,start),n=q(v,next),s=q(u,next);
        if(area>0)w.panel(tag,paint,p,m,n,s);
        else w.panel(tag,paint,p,s,n,m);
      };
      if(i===optical){
        const end=lensRatio/2;
        face(id,mat,a,-end);
        face(o.id+".lens",o.lens,-end,end);
        face(id,mat,end,b);
      }else face(id,mat,a,b);
    }
    for(let i=1;i<r.length-1;i++){
      const l=q(a,r[i]!),m=q(a,r[i+1]!),n=q(b,r[i]!),p=q(b,r[i+1]!);
      if(area>0){w.facet(id,mat,back(a),l,m);w.facet(id,mat,back(b),p,n);}
      else {w.facet(id,mat,back(a),m,l);w.facet(id,mat,back(b),n,p);}
    }
  };
  if(lod===2){sweep("shade",far,-.5,.5,o.body,1);return;}
  const half=.319;
  sweep("mount-left",clip,-.5,-.371,o.bracket);
  sweep("mount-right",clip,.371,.5,o.bracket);
  sweep("tie-left",tie,-.379,-.313,o.bracket);
  sweep("tie-right",tie,.313,.379,o.bracket);
  sweep("shade",lod===0?near:mid,-half,half,o.body,1);
}

/** Six occurrences, read from the real room. The two handed stations
 * retain their measured, sub-centimetre axial offsets independently of
 * the light shape. Heights are authored, not snapped to the nearest floor. */
export function measuredWallSconces(scale:number, origin:Vec3):readonly WallSconce[] {
  const m=(n:number)=>n*scale;
  const sides=[["west",1856,Math.PI/2,-.46875],["east",4672,-Math.PI/2,.46875]] as const;
  return sides.flatMap(([side,x,yaw,offset])=>[1968,2352,2736].map((z):WallSconce=>({
    id:"structure.wall-sconce."+side+".z"+z,
    at:[m(x-origin[0]),m(830.28125-origin[1]),m(z+offset-origin[2])],
    yaw, span:m(101.40625),rise:m(38.71875),depth:m(46.640625),lensRatio:.5558,
    body:"bulkhead",bracket:"frame",lens:"light",
  })));
}
