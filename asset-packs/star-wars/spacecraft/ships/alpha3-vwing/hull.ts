import type { Vec3 } from "@scenurgy/contracts";
import { add, across, mid, mul, sub, tau, up } from "../../shared/sheet-metal";
import { box, loft, name, pitch, rod, sides, type Frame, type Put } from "./drawing";
import type { NimbusControls as P } from "./parameters";

/** @param p - Paint, beam and prow controls. @param f - Common metre frame.
 * @param put - Deferred occurrence list. The prow, solid chines, keel and
 * dorsal spine stop at four independent jambs. An exterior centre loft
 * would cross the leg well; no dark glazing is needed to camouflage it. */
export function hull(p:P,f:Frame,put:Put){
  const {at}=f;
  put("keel","keel",undefined,at(0,-.31,-1.18),"dark",m=>{
    const section=(z:number,b:number,y:number)=>[at(-b,y,z),at(-b*.72,y-.145,z),at(b*.72,y-.145,z),at(b,y,z)];
    loft(m,section(-3.41,.94,-.269),section(.27,.79,-.275));
  });
  const width=(t:number)=>(1-t)*.935+t*p.nose/2;
  const top=(t:number)=>.595-.24*t;
  const end=(t:number)=>top(t)-.895*width(t)/.935;
  const z=(t:number)=>.18+3.77*t;
  // The two facets either side of the central deck narrow together so
  // the red spear and grey lower lip remain registered on every nose.
  const cheek=(d:number,t:number,s:number,extra=0)=>at(d*width(t)*(.51+.49*s),top(t)-.49*width(t)/.935*s+extra,z(t));
  const base=(d:number,t:number,s:number)=>at(d*width(t)*(.62+.38*s),end(t)+.405*width(t)/.935*s,z(t));
  put("nose","prow","keel",at(0,.178,1.48),"shell",m=>{
    const section=(t:number)=>[cheek(-1,t,0),cheek(1,t,0),cheek(1,t,1),base(1,t,0),base(-1,t,0),cheek(-1,t,1)];
    loft(m,section(0),section(1));
  });
  for(const d of sides){
    const id=name(d), face=id+".cheek";
    const x=(w:number,y:number,z:number)=>at(d*w,y,z);
    // Both end sections meet the nose base at z=.18 m. Inner width .48
    // is dictated by the seat and canopy; outer shoulders broaden aft.
    put(face,"cheek","keel",x(.711,.111,-.93),"shell",m=>{
      const section=(z:number,w:number)=>[x(.48,.595,z),x(w,.105,z),x(.71,-.303,z),x(.48,-.301,z)];
      loft(m,section(.18,.935),section(-2.26,1.076));
    });
    put(id+".dash","panel",face,x(.74,.37,-1.01),"band",m=>{
      m.sheet([d*.6,.7,0],x(.48,.605,-2.25),x(1.077,.115,-2.25),x(1.004,.115,-1.01));
      m.sheet([d*.6,.7,0],x(.48,.605,-2.25),x(1.004,.115,-1.01),x(.48,.605,.18));
    });
    put(id+".stripe","panel","nose",cheek(d,.37,.14,.006),"band",m=>{
      const s=p.stripes/100;
      m.sheet(up,cheek(d,0,0,.007),cheek(d,0,.52*s,.007),cheek(d,.87,.42*s,.007),cheek(d,.87,0,.007));
    });
    put(id+".skirt","panel","nose",base(d,.4,.4),"panel",m=>{
      const v=(t:number,s:number)=>add(base(d,t,s),[d*.005,0,0]);
      m.sheet([d,-.3,0],v(0,.30),v(0,.88),v(1,.88),v(1,.30));
    });
    for(let i=1;i<6;i++){
      const t=i/6;
      rod(put,id+".scribe"+String(i),"line","nose","steel",cheek(d,t,.5,.004),cheek(d,t,1,.004),.004,0);
      const q=add(base(d,t,.54),[d*.007,0,0]);
      rod(put,id+".latch"+String(i),"bolt","nose","steel",q,add(q,[d*.008,0,0]),.019,0);
    }
    if(p.crest){
      // Local near-planar patch on the shoulder. Its normal follows the
      // slope rather than the camera, including on the reflected side.
      const c=x(.773,.384,-1.632),u:Vec3=[.771*d,-.637,0],v:Vec3=[0,0,1];
      put(id+".disc","badge",face,c,"shell",m=>{
        m.ring(c,mul(u,-d),v,.15,0,m.n(24,14,8));
      },1);
      put(id+".crest","badge",id+".disc",c,"black",m=>{
        const q=add(c,[d*.002,.004,0]);
        m.ring(q,mul(u,-d),v,.135,.124,24);
        m.ring(q,mul(u,-d),v,.048,0,16);
        for(let i=0;i<8;i++){
          const point=(r:number,a:number)=>add(q,add(mul(u,r*Math.cos(a)),mul(v,r*Math.sin(a))));
          const a=i*tau/8;
          m.sheet(up,point(.047,a-.15),point(.047,a+.15),point(.111,a+.08),point(.111,a-.08));
        }
      },0);
    }
  }
  // Aft radiator mount is separate from the independently moving set.
  put("tail","fairing","keel",at(0,.374,-2.67),"band",m=>{
    const section=(z:number,w:number,y:number)=>[at(-w,-.285,z),at(-w,.78,z),at(-.495,y,z),at(.495,y,z),at(w,.78,z),at(w,-.285,z)];
    loft(m,section(-1.81,.78,1.184),section(-3.55,.677,1.042));
  });
  for(const d of sides){
    const id=name(d)+".spine", wing=(x:number,y:number,z:number)=>at(d*x,y,z);
    const mount=wing(.878,1.087,-2.70);
    rod(put,id+".arm","rack","tail","steel",wing(.63,.867,-2.70),mount,.084);
    rod(put,id+".axis","axle",id+".arm","dark",add(mount,[0,0,-.52]),add(mount,[0,0,.49]),.082);
    const v=(u:number,s:number,b:number)=>wing(.108+u*1.014,1.534-.503*u+b,-3.94+.58*u+s*p.spine/100*(1.23+.065*u));
    put(id,"spine",id+".axis",v(.49,.49,0),"shell",m=>{
      const side=(b:number)=>[v(0,0,b),v(1,0,b),v(1,1,b),v(0,1,b)];
      loft(m,side(-.044),side(.044));
    });
    put(id+".inset","panel",id,v(.4,.4,.049),"panel",m=>{
      m.sheet(up,v(.07,.054,.049),v(.93,.08,.049),v(.92,.84,.049),v(.07,.42,.049));
    },1);
  }
}

/** @param n - Near ring sample count. The stacked aft apertures are actual
 * dark recesses bounded by rolled, ribbed metal lips, not glowing decals. */
export function engines(p:P,f:Frame,put:Put,n:number){
  for(const e of sides){
    const id=e<0?"bottom":"top", r=p.bore;
    const at=(z:number)=>f.at(0,e<0?.017:.974,z);
    const centre=at(-3.7);
    put(id,"engine","tail",centre,"steel",m=>{m.tube(at(-3.76),at(-2.94),r,r*1.096,m.n(n*2,18,10));});
    put(id+".liner","well",id,at(-3.86),"dark",m=>{
      const k=m.n(n*2,20,10);
      m.tube(at(-3.95),at(-3.719),r,r,k,false);
      const point=(i:number,z:number)=>add(at(z),[.675*r*Math.sin(i*tau/k),.675*r*Math.cos(i*tau/k),0]);
      for(let i=0;i<k;i++){
        m.sheet(sub(at(-3.85),point(i,-3.85)),point(i,-3.95),point(i+1,-3.95),point(i+1,-3.756),point(i,-3.756));
      }
    });
    put(id+".lip","rim",id,at(-3.95),"trim",m=>{
      m.ring(at(-3.95),across,mul(up,-1),r,.675*r,m.n(n*2,20,10));
    });
    put(id+".light","light",id,at(-3.777),"glow",m=>{
      m.ring(at(-3.777),across,mul(up,-1),r*.675,0,m.n(n,18,10));
    });
    for(let i=0;i<p.ribsAft;i++){
      const t=tau*i/p.ribsAft,v:Vec3=[Math.sin(t),Math.cos(t),0];
      const a=add(at(-3.92),mul(v,r)),b=add(at(-3.24),mul(v,r+.017));
      rod(put,id+".rib"+String(i),"louvre",id,"panel",a,b,.020,1,.014);
    }
  }
}

/** The front pivot inclines forward and the two rear ones aft. A rotated
 * shoe remains attached to the same end, even during partial deployment. */
export function undercarriage(p:P,f:Frame,put:Put){
  for(const {id,top,toe,a} of f.legs){
    const base=id+".leg",centre=mid(top,toe);
    rod(put,base,"leg","keel","steel",top,toe,.077,2,.062);
    rod(put,base+".sleeve","piston",base,"band",top,add(centre,mul(sub(toe,centre),.28)),.103);
    rod(put,base+".trunnion","hinge","keel","steel",add(top,[-.142,0,0]),add(top,[.142,0,0]),.096,1);
    box(put,base+".shoe","pad",base,"panel",toe,[.22,.09,p.foot],2,a);
    const pin=add(toe,pitch([0,.04,0],a));
    rod(put,base+".axle","axle",base,"trim",add(pin,[-.12,0,0]),add(pin,[.12,0,0]),.037,1);
  }
}
