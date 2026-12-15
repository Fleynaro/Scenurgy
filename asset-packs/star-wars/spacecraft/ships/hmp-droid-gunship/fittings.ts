import type { Vec3 } from "@scenurgy/contracts";
import { add, front, mul } from "../../shared/sheet-metal";
import { bearing, drum, lightAxis, orb, side, signs, skin, stay, wing, type Put } from "./drawing";
import type { HmpControls as P } from "./parameters";

/** Shared cosmetic animation addresses; neither the flight profile nor the
 * inspector invents locations off the centre of the bounding box. */
export function details(p: P) {
  const face = [0,-1.65,5.337] as const;
  return [
    { name: "chin", label: "Chin", base: "mask", root: face, axis: front, runs: [0], span: 2.248 },
    ...signs.map(d=>({
      name:side(d)+".twin", label:(d<0?"Port":"Starboard")+" cheek", base:side(d)+".boss",
      root:add(bearing(d),mul(lightAxis(d),0.831)),axis:lightAxis(d),runs:[-0.14,0.14],span:1.09,
    })),
    ...signs.map(d=>({
      name:side(d)+".outer",label:(d<0?"Port":"Starboard")+" outrigger", base:side(d)+".leaf",
      root:wing(d,p).at(0.817,-0.118,0.312),axis:front,runs:[0],span:1.236,
    })),
  ];
}
/** Surface light guides and nested moving sleeves. The tip owner is
 * intentionally a single cylindrical draw range with two clean rings:
 * SpaceSim reads those visible rings directly for its streak effect. */
function lamps(p: P,t: number,put: Put) {
  for (const {name,base,root,axis,runs,span} of details(p)) {
    const thick = name === "chin" ? 1.36:1;
    const normal: Vec3 = [axis[2],0,-axis[0]];
    put(name,"turn",base,root,"iron",(s)=>{
      orb(s,root,[0.127*thick,0.12*thick,0.129*thick],drum(s,t));
    });
    const cap = name+".cap";
    put(cap,"sleeve",name,root,"trim",(s)=>{
      const half = runs.length===1 ? 0.125 : 0.21;
      s.tube(add(root,mul(normal,-half)),add(root,mul(normal,half)),0.093,0.093,drum(s,t));
    });
    for (const [i,delta] of runs.entries()) {
      const id = name+".lamp"+String(i);
      const at = (k:number)=>add(add(root,mul(normal,delta)),mul(axis,k*span));
      put(id,"rail",cap,at(0),"iron",(s)=>{
        s.tube(at(0),at(0.292),0.063*thick,0.048*thick,s.n(10+2*t,8,6));
        s.tube(at(0.283),at(0.701),0.043*thick,0.031*thick,s.n(10+2*t,8,6));
      });
      put(id+".trim","band",id,at(0.586),"cover",(s)=>{
        s.tube(at(0.328),at(0.409),0.05*thick,0.047*thick,s.n(12+2*t,8,5));
        s.tube(at(0.653),at(0.724),0.039*thick,0.041*thick,s.n(12+2*t,8,5));
      },1);
      put(id+".tip","tip",id,at(0.719),"seam",(s)=>{
        s.tube(at(0.688),at(1),0.031*thick,0.029*thick,s.n(10+2*t,8,6));
      });
    }
  }
}
/** @param p - Pod count may be zero. @param t - Fineness of rolled edges.
 * @param put - Assembly registrar. The lower two pods have their own
 * saddle; never suspend a lower row from a sibling which can be removed. */
export function fittings(p: P,t: number,put: Put) {
  for(const d of signs) {
    const id = side(d), {at,pivot,v} = wing(d,p);
    const arm = id+".bearing";
    put(arm,"bearing",id+".step",[d*4.158,0.08,0],"iron",(s)=>{
      s.box([d*4.143,0.082,0],[1.264,0.372,1.837]);
      s.tube([d*4.844,0.058,-0.649],[d*4.844,0.058,0.649],0.168,0.168,drum(s,t));
    });
    put(arm+".cover","boss",arm,[d*4.249,0.241,0],"trim",(s)=>{
      orb(s,[d*4.249,0.224,0],[0.448,0.394,0.859],drum(s,t)+s.n(4,0,0));
    });
    put(arm+".gills","vane",arm,[d*4.283,0.329,0],"seam",(s)=>{
      for(const j of [-2,-1,0,1,2]) {
        const z = j*0.11, k = Math.sqrt(1-(z/0.859)**2);
        s.tube([d*4.249,0.223,z-0.021],[d*4.249,0.223,z+0.021],0.419*k,0.419*k,drum(s,t));
      }
      for (const j of [-1,1]) for(let i=0;i<3;i++)
        s.box([d*(3.754+0.331*i),0.296,j*0.853],[0.176,0.232,0.061]);
    },1);
    const leaf = id+".leaf";
    const blade = (x:number):Vec3[]=>[
      at(0,x,-0.651),at(0,x,0.651),at(1.013,x,0.604),
      at(1.013,x,-0.075),at(0.777,x,-0.591),
    ];
    put(leaf,"leaf",arm,pivot,"accent",(s)=>{ skin(s,blade(-0.063),blade(0.063)); });
    put(leaf+".panel","crownPlate",leaf,at(0.433,0.071,0.011),"stripe",(s)=>{
      const loop = (h:number):Vec3[]=>[at(0.188,h,-0.477),at(0.188,h,0.498),
        at(0.777,h,0.241),at(0.818,h,-0.021),at(0.571,h,-0.324)];
      skin(s,loop(0.062),loop(0.103));
    },1);
    put(leaf+".clamps","strut",leaf,at(0.119,0,0),"trim",(s)=>{
      for(const z of [-0.476,0.476]) stay(s,at(-0.043,0.093,z),at(0.258,0.093,z),[0.041,0.052],0.032,v);
    },1);
    if (!p.pods) continue;
    const saddle = id+".saddle";
    put(saddle,"carrier",id+".keel",[d*3.063,-0.335,0.989],"iron",(s)=>{
      s.box([d*3.063,-0.304,1.035],[1.965,0.242,1.89]);
      for (let i=0;i<2;i++) s.box([d*3.063,-0.426,0.685+i*0.979],[2.175,0.13,0.122]);
      if (p.pods>5) s.box([d*3.063,-0.761,0.923],[0.118,0.724,1.525]);
    });
    // The two rows are staggered both laterally and longitudinally.
    for(let i=0;i<p.pods;i++) {
      const x = d*(3.063+([0,-1,1,-2,2,-0.5,0.5][i]??0)*0.468),
        y = i<5 ? -0.625 : -1.051,
        z = 1.038 + (i<5 ? 0.376 : -0.031) - Math.abs(x)*0.094;
      const id = saddle+".pod"+String(i);
      const atZ = (f:number):Vec3 => [x,y,z+f];
      put(id,"pod",saddle,atZ(0),"seam",(s)=>{
        const n = s.n(12+2*t,9,6);
        s.tube(atZ(-1.31),atZ(1.031),0.18,0.206,n);
        s.tube(atZ(1.02),atZ(1.723),0.208,0.037,n);
      });
      put(id+".sleeve","fairing",id,atZ(-0.289),"trim",(s)=>{
        const n = s.n(12+2*t,9,6);
        s.tube(atZ(-0.928),atZ(0.279),0.202,0.212,n);
        s.tube(atZ(0.93),atZ(1.028),0.219,0.213,n);
      },1);
      put(id+".nose","fairing",id,atZ(1.393),"accent",(s)=>{
        s.tube(atZ(1.132),atZ(1.531),0.182,0.094,s.n(10+2*t,8,5));
      },0);
    }
  }
  lamps(p,t,put);
}
