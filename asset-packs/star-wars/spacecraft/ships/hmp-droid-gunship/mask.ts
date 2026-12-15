import type { Vec3 } from "@scenurgy/contracts";
import { add, mid, mul, tau, up } from "../../shared/sheet-metal";
import { bearing, drum, lightAxis, orb, side, signs, skin, stay, type Put } from "./drawing";
import type { HmpControls as P } from "./parameters";

/** Octagonal bulkhead, including chamfered lower corners. Coordinates
 * belong to the same right-handed station chart as the exterior plates. */
function section(z: number, hi: number, lo: number, width: number): Vec3[] {
  const bevel = (hi-lo)*0.21;
  return [
    [-0.71*width,hi,z],[0.71*width,hi,z],[width,hi-bevel,z],[width,lo+bevel,z],
    [0.66*width,lo,z],[-0.66*width,lo,z],[-width,lo+bevel,z],[-width,hi-bevel,z],
  ];
}
/** Upper cheek armour follows a stepped longitudinal profile instead
 * of widening a sphere into a cockpit. There is no interior or canopy.
 * @param p - Full droid options. @param t - Sampling tier. @param put - Owner writer. */
export function mask(p: P,t: number,put: Put) {
  const crown = 0.12+0.0074*p.dome, brow = 0.0015*p.crest;
  const at = (x: number,z: number,h = 0): Vec3 =>
    [x,0.1-(z-4.35)*0.495 + h,z];
  put("neck","neck","hull",[0,0,3.31],"trim",(s)=>{
    skin(s,section(2.29,crown-0.108,-0.36,0.393),section(4.42,0.049,-1.71,0.745));
  });
  put("mask","mask","neck",[0,-0.8,5.12],"accent",(s)=>{
    skin(s,section(4.04,0.148,-1.59,0.706),section(5.05,-0.307,-1.804,1.044));
    skin(s,section(5.05,-0.307,-1.804,1.044),section(6.17,-0.932,-1.262,0.45));
  });
  put("shield","brow","mask",[0,-0.3,5.21],"hull",(s)=>{
    const loop = (h: number) => [
      at(-0.83,4.376,h),at(0.83,4.376,h),at(0.989,5.136,h),at(0.669,5.759,h),
      at(0.177,6.011,h),at(-0.177,6.011,h),at(-0.669,5.759,h),at(-0.989,5.136,h),
    ];
    skin(s,loop(-0.185),loop(0.027));
  });
  put("ridge","crest","neck",[0,0.21,4.22],"cover",(s)=>{
    stay(s,[0,crown-0.036,2.403],[0,crown-0.182,3.50],[brow*1.33,brow*1.2],0.084);
    stay(s,[0,crown-0.182,3.48],at(0,4.466,0.155),[brow*1.2,brow],0.101);
    stay(s,at(0,4.436,0.155),at(0,5.992,0.155),[brow,brow*0.807],0.101);
    stay(s,at(0,5.958,0.155),[0,-1.263,6.228],[brow*0.807,brow*0.637],0.096);
  });
  put("bridge","seam","ridge",at(0,5.1,0.26),"trim",(s)=>{
    for (const z of [4.48,4.64,5.26,5.862]) s.box(at(0,z,0.269),[brow*1.6,0.024,0.048],0.46);
  },1);
  for(const d of signs) {
    const id = side(d), axis = lightAxis(d), centre = bearing(d);
    const face = (r: number) => add(centre,mul(axis,r)), r = 0.0062*p.cheek;
    put(id+".cheek","cheek","mask",centre,"hull",(s)=>{
      orb(s,centre,[r*1.014,r,0.7],drum(s,t)+s.n(6,2,0));
    });
    put(id+".seal","collar",id+".cheek",face(0.322),"seam",(s)=>{
      s.tube(face(0.227),face(0.427),r*0.963,r*0.891,drum(s,t));
    });
    put(id+".collar","ring",id+".seal",face(0.46),"trim",(s)=>{
      s.tube(face(0.411),face(0.538),r*0.848,r*0.788,drum(s,t));
    });
    put(id+".boss","boss",id+".collar",face(0.54),"cover",(s)=>{
      orb(s,face(0.47),[r*0.707,r*0.755,r*0.659],drum(s,t));
    });
    put(id+".pips","patch",id+".boss",face(0.73),"trim",(s)=>{
      const transverse: Vec3 = [axis[2],0,-axis[0]];
      for(let i=0; i<6;i++){
        const a = i*tau/6;
        const v = add(mul(transverse,Math.sin(a)),mul(up,Math.cos(a)));
        stay(s,add(face(0.47+r*0.571),mul(v,r*0.329)),
          add(face(0.47+r*0.413),mul(v,r*0.582)),[0.042,0.051],0.015,axis);
      }
    },0);
    put(id+".plate","crownPlate","shield",at(d*0.5,4.756,0.05),"trim",(s)=>{
      const loop = (h: number) => [at(d*0.239,4.525,h),at(d*0.726,4.55,h),
        at(d*0.728,4.997,h),at(d*0.229,4.959,h)];
      skin(s,loop(0.027),loop(0.079));
    },1);
    put(id+".rim","seam","shield",at(d*0.604,5.2,0.035),"iron",(s)=>{
      for (const z of [5.266,5.423]) {
        stay(s,at(d*0.251,z,0.05),at(d*(z<5.4?0.73:0.599),z,0.05),[0.026,0.026],0.019);
      }
      stay(s,at(d*0.796,4.43,0.041),at(d*0.927,5.077,0.041),[0.017,0.017],0.017);
      stay(s,at(d*0.927,5.077,0.041),at(d*0.624,5.723,0.041),[0.017,0.017],0.017);
    },1);
    const a = at(d*0.206,6.013,-0.063), b = at(d*0.651,5.791,-0.061);
    put(id+".socket","recess","shield",mid(a,b),"seam",(s)=>{
      stay(s,a,b,[0.032,0.032],0.067);
    });
    put(id+".eye","eye",id+".socket",mid(a,b),"eye",(s)=>{
      const outward: Vec3 = [d*0.016,0,0.038], half = p.eyes*0.000271;
      stay(s,add(a,outward),add(b,outward),[0.013,0.013],half);
    });
    // Two swept lower cheek fins provide the silhouette beneath the eyes.
    put(id+".fang","jaw","mask",[d*0.56,-1.717,5.419],"cover",(s)=>{
      const loop = (x: number): Vec3[] => [[d*x,-1.537,5.123],[d*x,-1.786,5.124],
        [d*x,-1.914,5.926],[d*x,-1.748,5.471]];
      skin(s,loop(0.446),loop(0.529));
    });
    put(id+".edge","rail","neck",[d*0.454,0.062,3.813],"accent",(s)=>{
      stay(s,[d*0.348,crown-0.298,2.657],[d*0.649,-0.118,4.178],[0.037,0.051],0.044);
    },1);
    put(id+".chevrons","patch","neck",[d*0.599,-0.3,3.65],"iron",(s)=>{
      for(let j=0;j<4;j++){
        const z = 3.46 + j*0.087, x = d*(0.407+0.163*(z-2.29));
        s.box([x,-0.237,z],[0.039,0.396,0.035],-0.09);
      }
    },0);
  }
}
