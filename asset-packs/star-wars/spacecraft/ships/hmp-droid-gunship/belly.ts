import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, tau } from "../../shared/sheet-metal";
import { drum, grain, signs, side, stay, type Put } from "./drawing";
import type { HmpControls as P } from "./parameters";

/** Underside behind the pod rows. The face reference is clearer than the
 * underside crop: retain a shallow circular recess and vent strips from
 * that crop, but treat the seams and the quantity of ribs as art choices.
 * @param p - Wear-pattern seed. @param t - Near sampling tier.
 * @param put - Shared registration chart. */
export function belly(p: P, t: number, put: Put) {
  const under: Vec3 = [0,-1,0];
  const centre: Vec3 = [0,-0.388,-0.284];
  const at = (r: number, a: number, y: number):Vec3 =>
    [r*Math.sin(a),y,r*Math.cos(a)+centre[2]];
  put("belly","crown","hull",centre,"iron",s=>{
    s.tube([0,-0.314,centre[2]],[0,-0.429,centre[2]],1.553,1.379,s.n(48+12*t,28,16));
  });
  put("belly.hub","ring","belly",centre,"accent",s=>{
    s.tube([0,-0.422,centre[2]],[0,-0.468,centre[2]],1.025,0.897,s.n(36+8*t,20,12));
    s.tube([0,-0.465,centre[2]],[0,-0.514,centre[2]],0.421,0.368,drum(s,t));
  });
  put("belly.lip","ring","belly",centre,"trim",s=>{
    s.ring([0,-0.431,centre[2]],across,front,1.346,1.255,s.n(48+12*t,28,16));
    s.ring([0,-0.472,centre[2]],across,front,0.713,0.683,s.n(36+8*t,20,12));
    s.ring([0,-0.516,centre[2]],across,front,0.326,0.265,drum(s,t));
  },1);
  for(const d of signs) {
    const id = side(d)+".intake", centre:Vec3 = [d*0.74,-0.398,-1.841];
    put(id,"recess","hull",centre,"seam",s=>{
      s.box(centre,[0.59,0.138,0.652]);
    });
    put(id+".fins","vane",id,centre,"trim",s=>{
      for(let j=-2;j<=2;j++) s.box(add(centre,[0,-0.079,j*0.119]),[0.516,0.033,0.046],0.219);
    },1);
  }
  const count = 12;
  for(let i=0;i<count;i++){
    const a = tau*i/count, name = "belly.cradle"+String(i);
    const v = at(1.146,a,-0.446);
    put(name,"web","belly",v,grain(p,i+56)<0.24?"trim":"accent",s=>{
      stay(s,at(0.853,a,-0.456),at(1.286,a,-0.428),[0.051,0.088],0.023,under);
      if (!s.level && t>=2)
        s.tube(at(1.132,a,-0.454),at(1.132,a,-0.477),0.032,0.028,8+t);
    },1);
  }
}
