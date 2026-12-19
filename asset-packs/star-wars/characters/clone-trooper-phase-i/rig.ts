import type { RigJoint } from "@scenurgy/asset-sdk";
import { bindHumanoidSkeleton } from "@scenurgy/characters-pack/skeleton";
import type { V } from "@scenurgy/asset-sdk/skinned-mesh";

/** Nominal Draa stands 1.82 m to his fin; +X is anatomical left, +Z is forward.
 * Pivot coordinates below are the designer's proportions, not source-model joints. */
export const nominalHeight = 1.82;
export const sides = [["left", 1], ["right", -1]] as const;
export const fingers = ["Thumb", "Index", "Middle", "Ring", "Little"] as const;
export const plus = (a: V, b: V): V => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
export const minus = (a: V, b: V): V => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
export const times = (a: V, n: number): V => [a[0]*n,a[1]*n,a[2]*n];
export const interp = (a: V, b: V, n: number): V => plus(a,times(minus(b,a),n));
export const cross = (a: V, b: V): V => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const norm = (a: V): V => { const n=Math.hypot(...a); if(n<1e-8) throw Error("Collapsed shell axis"); return times(a,1/n); };

/** @param m Map of rest landmarks. @param key Stable native channel. */
export function point(m: ReadonlyMap<string, V>, key: string): V {
  const p = m.get(key); if (!p) throw Error("Missing trooper datum "+key); return p;
}

/** All construction is in one nominal, fitted frame. The final uniform height
 * scale is applied to both the rig and surface points, so an elbow cannot leave
 * its housing at a different stature. @returns Parent-independent absolute pivots. */
export function landmarks(): ReadonlyMap<string,V> {
  const m = new Map<string,V>([
    ["hips",[0,.91,-.007]],["spine",[0,1.055,-.008]],["lumbar",[0,1.185,-.013]],
    ["chest",[0,1.32,-.016]],["neck",[0,1.485,-.014]],["cervical",[0,1.521,-.01]],["head",[0,1.569,-.005]]
  ]);
  for(const [side,s] of sides) {
    const put=(key:string, x:number,y:number,z:number)=>m.set(side+key,[s*x,y,z]);
    put("Shoulder",.053,1.45,-.016); put("UpperArm",.201,1.426,-.005);
    put("Forearm",.270,1.159,.006); put("Hand",.31,.930,.031);
    put("Thigh",.089,.913,-.004);put("Shin",.117,.503,.013);put("Foot",.125,.093,-.012);put("Toes",.13,.036,.114);
    for(const [joint,end] of [["UpperArm","Forearm"],["Forearm","Hand"],["Thigh","Shin"],["Shin","Foot"]] as const)
      m.set(side+joint+"Roll",interp(point(m,side+joint),point(m,side+end),.5));
    // Relaxed, gently flexed fingers hang below the palm, spreading along the
    // sagittal axis. The thumb opposes forward, rather than becoming a fifth finger.
    for(const [i,digit] of fingers.entries()) {
      if(digit==="Thumb") {
        put("Thumb1",.297,.913,.062);put("Thumb2",.291,.895,.078);put("Thumb3",.291,.877,.084);
      } else {
        const z=.059-(i-1)*.0185, shift=[0,0,.002,.006,.014][i]??0;
        put(digit+"1",.315,.867+shift,z);put(digit+"2",.309,.840+shift,z+.002);
        put(digit+"3",.298,.822+shift,z+.006);
      }
    }
  }
  return m;
}

/** @param m Nominal rest landmarks. @param size Scale relative to nominal height.
 * @returns The real common palette, not a second skeletal ABI. */
export function fittedSkeleton(m:ReadonlyMap<string,V>,size:number):RigJoint[] {
  return bindHumanoidSkeleton(id=>times(point(m,id),size));
}
