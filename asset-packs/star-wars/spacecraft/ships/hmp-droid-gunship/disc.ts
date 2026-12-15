import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, tau, up } from "../../shared/sheet-metal";
import { drum, grain, orb, signs, side, stay, type Pen, type Put } from "./drawing";
import type { HmpControls as P } from "./parameters";

type Station = readonly [radius: number, height: number];
const polar = (a: number, r: number, h: number): Vec3 => [Math.sin(a)*r,h,Math.cos(a)*r];
const gap = 0.18, hinge = Math.PI/2, opening = 0.226, root = 2.48, rim = 4.875;
const top = (p: P, r: number) =>
  0.12 + p.dome*0.0074 * (1 - ((r-root)/(rim-root))**2);
const base = (r: number) => -0.08 - 0.24*(rim-r)/(rim-root);

/** Annular armour course, with a physical return at each cut, not a
 * disc hidden below opaque paint. Angles are measured from the bow. */
function belt(w: Pen, profile: readonly Station[], from: number, to: number, count: number,
  cut = false, ramp = false) {
  for (let i=0;i<count;i++) {
    const a = from + (to-from)*i/count, b = from + (to-from)*(i+1)/count;
    for (let j=1;j<profile.length;j++) {
      const lo = profile[j-1], hi = profile[j];
      if (!lo || !hi) throw Error("Missing HMP annular section");
      const [r,y] = lo, [s,h] = hi;
      const out = polar((a+b)/2, y-h, s-r);
      // Traversing outwards on top and inwards underneath preserves the
      // orientation even for the steep inward-facing grille shoulder.
      const normal = (v: Vec3) => {
        const k = w.params.dome*0.0148*(Math.hypot(v[0],v[2])-root)/(rim-root)**2;
        const l = Math.hypot(v[0],v[2]);
        return [k*v[0]/l,1,k*v[2]/l] as Vec3;
      };
      const smooth = ramp && s>r && r>=root ? normal : undefined;
      if (r===0) w.sheet(out,[0,y,0],polar(a,s,h),polar(b,s,h));
      else if (s===0) w.sheet(out,polar(a,r,y),polar(b,r,y),[0,h,0]);
      else w.sheet(out,polar(a,r,y),polar(b,r,y),polar(b,s,h),polar(a,s,h),smooth);
    }
  }
  if (cut) for (const a of [from,to]) {
    const sign = (a===from ? -1:1)*Math.sign(to-from);
    const out = polar(a+Math.PI/2,sign,0);
    // Triangulate each end around an interior point on the radial section.
    const inner = profile[0], outer = profile.at(-3);
    if (!inner || !outer) throw Error("Open HMP end profile");
    const v = polar(a,(inner[0]+outer[0])/2, 0);
    for (let j=1;j<profile.length;j++) {
      const lo = profile[j-1], hi = profile[j];
      if (!lo || !hi) throw Error("Missing HMP annular section");
      const [r,y] = lo, [s,h] = hi;
      w.sheet(out,v,polar(a,r,y),polar(a,s,h));
    }
  }
}
function skinArc(s: Pen, p: P, t: number, start: number, end: number, limit: number) {
  const depth = s.n(5+t,3,2);
  const line: Station[] = Array.from({ length: depth+1 },(_,i) => {
    const r = root + (limit-root)*i/depth;
    return [r, top(p,r)];
  });
  line.push([limit,base(limit)],[root,base(root)],[root,top(p,root)]);
  belt(s,line,start,end,Math.ceil(Math.abs(end-start)*s.n(12+4*t,8,5)),true,true);
}
function colour(s: Pen,p: P,t: number,a: number,b: number,lo: number,hi: number,offset = 0.015) {
  const n = s.n(5+t,3,2);
  const profile: Station[] = Array.from({length:n+1},(_,i) => {
    const r = lo + (hi-lo)*i/n;
    // Keep the inlay on its parent polyline at coarse LOD.
    const step = (rim-root)/n, f = (r-root)/step, r0 = root+Math.floor(f)*step;
    return [r,top(p,r0)+(top(p,r0+step)-top(p,r0))*(f-Math.floor(f))+offset];
  });
  belt(s,profile,a,b,Math.max(1,Math.ceil(Math.abs(b-a)*s.n(12+4*t,8,5))),false,true);
}

/** @param p - Disc projection. @param t - Near sampling tier.
 * @param put - Assign a distinct selectable owner for each fixture. */
export function disc(p: P,t: number,put: Put) {
  const height = top(p,root), floor = height-0.0035*p.inset;
  const origin: Vec3 = [0,0,0];
  put("hull","shell",undefined,origin,"accent",(s)=>{
    const n = s.n(72+24*t,48,32);
    belt(s,[[0,floor],[1.24,floor],[1.48,floor+0.08],[2.32,height-0.024],
      [root,height],[root,base(root)],[1.2,-0.38],[0,-0.38]],0,tau,n);
  });
  put("grille","recess","hull",[0,floor,0],"seam",(s)=>{
    s.tube([0,floor-0.01,0],[0,floor+0.016,0],1.18,1.18,s.n(48+16*t,28,16));
  });
  put("hub","hub","grille",[0,floor+0.05,0],"accent",(s)=>{
    s.tube([0,floor+0.012,0],[0,floor+0.087,0],0.5,0.39,drum(s,t));
    s.tube([0,floor+0.085,0],[0,floor+0.142,0],0.35,0.29,drum(s,t));
    for (let i=0;i<4;i++) {
      const a = i*tau/4;
      stay(s,polar(a,0.36,floor+0.051),polar(a,1.2,floor+0.051),[0.15,0.105],0.036);
    }
  });
  put("lip","ring","hull",[0,floor+0.04,0],"trim",(s)=>{
    s.ring([0,floor+0.048,0],front,across,1.294,1.16,s.n(64+16*t,32,18));
    s.ring([0,floor+0.144,0],front,across,0.275,0.23,drum(s,t));
    s.ring([0,height+0.006,0],front,across,root-0.013,2.415,s.n(80+20*t,42,24));
  });
  put("mesh","vane","grille",[0,floor+0.025,0],"iron",(s)=>{
    const count = s.n(p.fins,12,8);
    for (let i=0;i<count;i++) {
      const a = tau*(i+0.5)/count;
      stay(s,polar(a,0.43,floor+0.025),polar(a+0.16,1.166,floor+0.025),[0.019,0.031],0.009);
    }
    if (!s.level && t>0)
      for (const r of [0.57,0.7,0.83,0.96,1.09])
        s.ring([0,floor+0.035,0],front,across,r,r-0.012,36+12*t);
  },1);
  put("ticks","marking","hub",[0,floor+0.09,0],"logo",(s)=>{
    for (let i=0;i<4;i++){
      const a = i*tau/4;
      s.sheet(up,polar(a,0.85,floor+0.09),polar(a-0.049,0.995,floor+0.09),polar(a+0.049,0.995,floor+0.09));
    }
  },1);
  for (const d of signs) {
    const id = side(d), deck = id+".deck";
    put(deck,"shell","hull",[d*2.74,0,0],"hull",(s)=>{
      skinArc(s,p,t,d*gap,d*(hinge-opening),rim);
      skinArc(s,p,t,d*(hinge+opening),d*Math.PI,rim);
    });
    put(id+".step","corner","hull",[d*3.08,0,0],"accent",(s)=>{
      skinArc(s,p,t,d*(hinge-opening),d*(hinge+opening),3.62);
    });
    put(id+".field","crown","hull",polar(d*hinge,1.8,height),"iron",(s)=>{
      belt(s,[[1.55,floor+0.113],[2.25,height-0.02]],d*0.65,d*2.49,s.n(26+8*t,16,10));
    });
    put(id+".aft","band",deck,polar(d*2.3,3.2,0.6),"accent",(s)=>{
      colour(s,p,t,d*(hinge+opening),d*Math.PI,root,4.295,0.02);
    });
    put(id+".plating","patch",id+".aft",polar(d*2.45,3.5,0.6),"trim",(s)=>{
      colour(s,p,t,d*1.978,d*2.91,2.97,4.13,0.043);
    });
    if (p.bands) put(id+".sweep","marking",deck,polar(d*1.25,3.98,0.56),"stripe",(s)=>{
      colour(s,p,t,d*1.213,d*(hinge-opening),root,4.765,0.02);
      colour(s,p,t,d*0.797,d*1.225,4.22,4.345,0.018);
      colour(s,p,t,d*1.805,d*2.96,4.255,4.37,0.025);
    });
    // Split the two grilles and their inboard projecting wedges. These
    // follow the disc curve rather than a straight row floating in air.
    put(id+".comb","grille",deck,polar(d*0.33,4.84,0),"iron",(s)=>{
      for (let i=0;i<p.comb;i++) {
        const a = d*(gap+(i+0.5)*(0.444-gap)/p.comb);
        stay(s,polar(a,4.79,0.056),polar(a,4.967,-0.081),[0.028,0.028],0.035);
      }
    },1);
    const spike = polar(d*0.466,4.65,0.14);
    put(id+".spur","rail",deck,spike,"accent",(s)=>{
      s.tube([d*2.11,top(p,4.05),3.37],[d*2.19,0.107,4.47],0.042,0.153,drum(s,t));
      orb(s,[d*2.19,0.107,4.47],[0.152,0.153,0.17],drum(s,t));
    });
    // The insignia is projected onto the tangent plane, never inserted
    // as a textured transparent quad through the curved hull.
    const loc = 3.37, angle = d*0.691, stamp = polar(angle,loc,top(p,loc)+0.018);
    if (p.marks) put(id+".badge","marking",deck,stamp,"logo",(s)=>{
      const u = polar(angle,1,-p.dome*0.0148*(loc-root)/(rim-root)**2),
        v = polar(angle+Math.PI/2,1,0);
      s.ring(stamp,u,v,0.211,0.181,s.n(28+8*t,18,12));
      for (let i=0;i<3;i++) {
        const a = i*tau/3;
        s.ring(add(stamp,add(mul(u,0.111*Math.cos(a)),mul(v,0.111*Math.sin(a)))),u,v,0.079,0.042,s.n(14+4*t,8,6));
      }
    },1);
    put(id+".seams","seam",deck,polar(d*0.615,4.3,0.4),"iron",(s)=>{
      colour(s,p,t,d*gap,d*1.196,4.112,4.127,0.011);
      colour(s,p,t,d*0.461,d*0.466,root+0.035,4.07,0.013);
      colour(s,p,t,d*1.03,d*1.035,root+0.035,4.08,0.011);
      colour(s,p,t,d*2.56,d*2.568,root,4.812,0.057);
    },1);
    for (let i=0;i<12;i++) {
      if (100*grain(p,d*73+i)>p.complexity) continue;
      const a = d*(0.222 + 0.08*i), r = 2.673+grain(p,i+d*32)*1.41;
      put(id+".plate"+String(i),"patch",deck,polar(a,r,top(p,r)),"trim",(s)=>{
        colour(s,p,t,a,a+d*0.049,r,r+0.092,0.014);
      },0);
    }
    const lamp = id+".drive", z = -4.872;
    put(lamp,"drive",deck,[d*0.56,0,-4.68],"seam",(s)=>{
      stay(s,[d*0.046,0.052,-4.789],[d*1.16,0.052,-4.647],[0.084,0.084],0.129);
    });
    put(lamp+".light","lamp",lamp,[d*0.564,0.051,z],"glow",(s)=>{
      for(let i=0;i<8;i++) {
        const a = Math.PI-d*(0.012+0.028*i);
        const b = a-0.023*d;
        s.sheet(polar(a,1,0),polar(a,4.883,-0.003),polar(a,4.883,0.101),
          polar(b,4.883,0.101),polar(b,4.883,-0.003));
      }
    });
    put(id+".keel","strut",deck,[d*2.02,-0.32,0.04],"iron",(s)=>{
      s.tube([d*0.72,-0.353,0.74],[d*3.64,-0.23,0.72],0.116,0.093,drum(s,t));
    });
  }
  put("aft","shutter","hull",[0,0.59,-3.4],"seam",(s)=>{
    for (let i=0;i<6;i++){
      const r = 2.83+i*0.196;
      colour(s,p,t,Math.PI-0.42/r,Math.PI+0.42/r,r,r+0.108,0.047);
    }
  },1);
}
