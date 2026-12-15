import { add, across, front, mul, sub, tau, up } from "../../shared/sheet-metal";
import { box, loft, name, rod, sides, type Frame, type Put } from "./drawing";
import type { NimbusControls as P } from "./parameters";

/** @param d - Port/starboard sign. @param e - Lower/upper sign. The outer
 * stations are taken as proportions of the supplied side view: nearly
 * straight forward edge, strongly cut-back trailing edge, chamfered tip.
 * Both paint layers use the same oblique chord as the structural slab. */
function radiator(p:P,f:Frame,put:Put,d:number,e:number){
  const {id,pivot,point,normal,axis}=f.blade(d,e), owner=name(d);
  const fixed=id+".rack";
  rod(put,fixed,"rack",owner+".hub","steel",f.hub(d),pivot,.122,2,.087);
  rod(put,fixed+".bear","hinge",fixed,"trim",add(pivot,[-.123,0,0]),add(pivot,[.123,0,0]),.115);
  rod(put,fixed+".pin","bolt",fixed,"dark",add(pivot,[d*.119,0,0]),add(pivot,[d*.139,0,0]),.064,1);
  // Two straight longitudinal edges with a slightly shorter aft tip.
  // Keeping the aft edge less than 50 cm behind the pin leaves a visible
  // vent between the leaves even at full fold and maximum chord.
  const aft=(s:number)=>-.49+.82*s, fore=(s:number)=>.52+.48*s;
  const outline=(x:number)=>[
    point(0,-.49,x),point(0,.52,x),point(2.45,1,x),
    point(2.52,.94,x),point(2.37,.33,x),
  ];
  put(id,"foil",fixed,point(1.18,.39),"shell",m=>{ loft(m,outline(-.041),outline(.041)); });
  // Inner dark collector follows the asymmetric end cut. The outer field
  // is narrower, exposing a painted stripe and asymmetric toe chevron.
  for(const side of sides){
    const inset=side<0?.092:.155;
    const field=(s:number,u:number,x=.044)=>point(.10+s*2.22,aft(s)+inset+(fore(s)-aft(s)-2*inset)*u,x*side);
    const surface=id+(side<0?".inside":".outer");
    put(surface,"cell",id,field(.5,.5),side<0?"panel":"trim",m=>{
      m.sheet(mul(normal,side),field(0,0),field(0,1),field(1,1),field(1,0));
    });
    for(let i=1;i<p.bands;i++){
      const t=i/p.bands;
      put(surface+".line"+String(i),"line",surface,field(t,.5),side<0?"black":"steel",m=>{
        const v=(k:number,u:number)=>field(t+k*.0024,u,.047);
        m.sheet(mul(normal,side),v(-1,0),v(-1,1),v(1,1),v(1,0));
      },0);
    }
  }
  put(id+".corner","panel",id,point(.21,-.10,.049),"steel",m=>{
    m.sheet(normal,point(.02,-.47,.049),point(.02,.45,.049),point(.24,.37,.049),point(.61,-.24,.049));
  },1);
  if(p.tips) put(id+".arrow","panel",id,point(2.20,.65,.05),"marker",m=>{
    m.sheet(normal,point(2.08,.57,.05),point(2.08,.70,.05),point(2.24,.65,.05));
  },1);
  rod(put,id+".trim","lip",id,"steel",point(.02,.52),point(2.45,1),.023,1,.012);
  rod(put,id+".toe","brace",id,"steel",point(.015,-.46),point(.015,.50),.075);
  for(const s of sides){
    const a=point(.02,s*.31,.069);
    rod(put,id+".rivet"+name(s),"bolt",id+".toe","dark",a,add(a,mul(normal,.016)),.023,0);
  }
  const end=point(.08,-.2,.050);
  rod(put,id+".latch","brace",id,"trim",end,add(end,mul(axis,.18)),.027,0);
}

/** @param d - Outboard sign. @param n - Near curve quality. Each hub has a
 * fixed inner drum and an exposed bearing face. The red upper cowl is an
 * actual arc with thickness, not a second disk concealing all the spokes. */
export function bearing(p:P,f:Frame,put:Put,d:number,n:number){
  const root=name(d), id=root+".hub", centre=f.hub(d);
  const at=(x:number,y=0,z=0)=>add(centre,[d*x,y,z]);
  const around=(x:number,r:number,t:number)=>at(x,r*Math.sin(t),r*Math.cos(t));
  const out=mul(across,d);
  rod(put,root+".spar","web",root+".cheek","steel",f.at(.832*d,.05,-1.92),at(-.32),.31,2,.42);
  put(id,"wheel",root+".spar",at(-.385),"dark",m=>{
    m.tube(at(-.665),at(-.117),.55,.66,m.n(n*2,20,12));
  });
  put(id+".rim","rim",id,at(-.107),"trim",m=>{
    const k=m.n(n*2,20,12);
    m.ring(at(-.109),front,mul(up,-d),.66,.56,k);
    m.tube(at(-.47),at(-.109),.674,.66,k,false);
  });
  put(id+".cowl","fairing",id,at(-.335,.69),"band",m=>{
    const k=m.n(n,14,7);
    for(let i=0;i<k;i++){
      const t=.10+3.01*i/k,u=.10+3.01*(i+1)/k;
      const outer=around(0,.7,(t+u)/2);
      m.sheet(sub(outer,centre),around(-.58,.69,t),around(-.11,.708,t),around(-.11,.708,u),around(-.58,.69,u));
      m.sheet(out,around(-.11,.708,u),around(-.11,.708,t),around(-.11,.643,t),around(-.11,.643,u));
    }
  });
  for(let i=0;i<p.spokes;i++){
    const t=tau*(i+.33)/p.spokes;
    const start=around(-.101,.19,t),end=around(-.101,.598,t+.14);
    rod(put,id+".ray"+String(i),"spoke",id,"steel",start,end,.072,1,.039);
    const cap=around(-.056,.524,t+.12);
    rod(put,id+".bolt"+String(i),"bolt",id,"dark",cap,add(cap,mul(out,.016)),.026,0);
  }
  put(id+".shaft","axle",id,at(-.015),"steel",m=>{ m.tube(at(-.125),at(.123),.285,.292,m.n(n,16,10)); });
  put(id+".cap","cap",id+".shaft",at(.145),"band",m=>{
    const k=m.n(n*2,18,10);
    m.tube(at(.105),at(.141),.323,.315,k,false);
    m.tube(at(.141),at(.20),.315,.223,k,false);
    m.tube(at(.20),at(.221),.223,.086,k);
  });
  // The two rear trusses bracket a clear triangular opening in side view.
  for(const e of sides){
    const a=at(-.31,e*.545,-.245), b=at(-.455,.13,-1.88);
    rod(put,id+(e<0?".bottom":".top"),"brace",id,"band",a,b,.128,2,.085);
    const v=add(a,[0,0,-.075]), w=add(b,[0,0,.20]);
    rod(put,id+(e<0?".ribB":".ribT"),"brace",id,"trim",v,w,.042,1);
    radiator(p,f,put,d,e);
    // Fictional paired cap lights anchored on the fixed drum, not on the
    // moving blade. The same four optical tips survive the distant drawing.
    const pin=root+(e<0?".pinB":".pinT"), y=.119+e*.106;
    rod(put,pin,"pin",id,"steel",at(-.312,y,.54),at(-.312,y,1.60),.047,2,.026);
    rod(put,pin+".tip","optic",pin,"band",at(-.312,y,1.59),at(-.312,y,1.774),.044,2,.016);
  }
  box(put,id+".web","web",id,"dark",at(-.38,.13,-1.76),[.18,.17,.22],1);
}
