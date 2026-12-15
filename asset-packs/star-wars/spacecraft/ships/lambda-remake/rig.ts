import { composePoses, rotateVector, type LocalPose } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import type { Controls } from "./contract";

/** Flight frame before any deployment. The bottom of the parked foot is at the deck. */
const datum = 2.9854;
const identity: LocalPose = { position: [0,0,0], rotation: [0,0,0,1] };
const axisZ: Vec3 = [0,0,1], axisX: Vec3 = [1,0,0];
type Step = Exclude<GalleryJoint["motions"][number], {kind: "axialScale"}>;

/** @param p - Global proportions. @param xyz - Body-local reference in metres.
 * @returns Scenurgy deck frame (+Z forward, +Y up). */
export function station(p: Controls, [x,y,z]: Vec3): Vec3 {
  const k = p.scale/100;
  return [x*k, (y+datum)*k, z*k];
}

/** @param p - Editable dimensions. @returns Measured pilot and hinge landmarks. */
export function anchors(p: Controls) {
  return {
    seat: station(p, [-0.892,0.5717,8.345]),
    eye: station(p, [-0.892,1.402,8.395]),
    copilot: station(p, [0.892,0.5717,8.345]),
    left: station(p, [-5.176,0.0637,-2.0064]),
    right: station(p, [5.176,0.0637,-2.0064]),
    threshold: station(p, [0,0.1282,1.6765]),
  };
}

/** @param p - Current controls. @param group - Offline rigid owner. @param root - Semantic part.
 * @returns Ordered strokes, with nested local changes applied before their parent.
 * Angles follow the body-relative endpoints, not the global fly-in. */
function strokes(p: Controls, group: number, root: string): Step[] {
  const hinge = (point: Vec3, axis: Vec3, degrees: number, phase: readonly [number,number] = [0,1]): Step =>
    ({ root, kind:"hinge", pivot:station(p,point), axis, radians:degrees*Math.PI/180, phase });
  const shift = ([x,y,z]: Vec3, start: number, end: number): Step => ({
    root, kind:"translate", delta:[x*p.scale/100,y*p.scale/100,z*p.scale/100], phase: [start,end],
  });
  if (group === 2) return [];
  if (group === 13 || group === 14) {
    const lower = hinge([0,0.1282,1.6765],axisX,30,[0,0.77]);
    return group === 13 ? [lower] : [shift([0,0,1.4165],0.29,1), lower];
  }
  if (group === 15 || group === 16) {
    const side = group === 15 ? 1 : -1;
    return [
      hinge([side*2.0606,0.8932,-2.025],axisZ,-side*22.62,[0.42,1]),
      shift([side*1.7319,-1.4896,0],0.42,1),
    ];
  }
  const side = group < 8 ? 1 : -1;
  const foil = hinge([side*5.176,0.0637,-2.0064],axisZ,side*150);
  const drop = shift([0,-0.4542,0],0,0.29);
  switch (group) {
    case 3: case 8: return [foil];
    case 4: case 9: return [hinge([side*5.176,-2.0709,1.9779],axisX,90,[0.13,0.91]),foil];
    case 5: case 10: return [drop];
    case 6: case 11: return [hinge([side*4.128,-0.8282,-0.8177],axisX,-90,[0.12,0.51]),drop];
    case 7: case 12: return [hinge([side*4.128,-0.8282,-3.3102],axisX,90,[0.12,0.51]),drop];
    default: throw Error("Unmapped shuttle joint");
  }
}

/** @param ops - Closed-frame operations. @param travel - Normalized deployment.
 * @returns One rigid transform per group, not an animation baked into vertices. */
function pose(ops: readonly Step[], travel: number) {
  let current = identity;
  for (const step of ops) {
    const [a,b] = step.phase ?? [0,1];
    const t = Math.max(0,Math.min(1,(travel-a)/(b-a)));
    if (step.kind === "translate") {
      const [x,y,z] = step.delta;
      current = composePoses({ position:[x*t,y*t,z*t], rotation:identity.rotation },current);
    } else {
      const [u,v,w] = step.axis, half = t*step.radians/2, s = Math.sin(half);
      const rotation: LocalPose["rotation"] = [u*s,v*s,w*s,Math.cos(half)];
      const [x,y,z] = rotateVector(step.pivot, rotation);
      const [px,py,pz] = step.pivot;
      current = composePoses({position:[px-x,py-y,pz-z],rotation},current);
    }
  }
  return current;
}

/** @param p - Current recipe. @param entries - Every exact visible owner and joint.
 * @returns Gallery controls and initial transforms driven by the exact same chains. */
export function articulation(p: Controls, entries: readonly (readonly [string,number])[]) {
  const wings: Step[] = [], feet: Step[] = [], ramp: Step[] = [];
  const transforms = new Map<number,LocalPose>();
  for (const [name,group] of entries) {
    const ops = strokes(p,group,name);
    const target = [3,4,8,9].includes(group) ? wings : [13,14].includes(group) ? ramp : feet;
    target.push(...ops);
    const value = target === wings ? p.fold : target === ramp ? p.ramp : p.gearTravel;
    if (!transforms.has(group)) transforms.set(group,pose(ops,value/100));
  }
  const joints: GalleryJoint[] = [
    { id:"wing-fold",label:"Fold side wings",initial:p.fold/100,durationTicks:156,motions:wings },
    { id:"landing-gear",label:"Landing gear",initial:p.gearTravel/100,durationTicks:122,motions:feet },
    { id:"boarding-ramp",label:"Boarding ramp",initial:p.ramp/100,durationTicks:108,motions:ramp },
  ];
  function transform(group:number) {
    const value = transforms.get(group);
    if (!value) throw Error("Missing measured rigid frame");
    return value;
  }
  return { joints, transform };
}
