import { nimbusLive } from "./live";
import { add, front, mul, sub, up } from "../../shared/sheet-metal";
import { dial, panelFrame } from "../../shared/instrument-face";
import { box, name, rod, sides, type Frame, type Put } from "./drawing";
import type { NimbusControls as P } from "./parameters";

/** @param f - Flight deck frame. @param n - Near tessellation per arch.
 * The supplied exterior has a curved crown over the pilot and a steep
 * windscreen. An elliptical cylinder of variable rise fits two straight
 * sills; no centre post crosses the pilot's forward sightline. */
function canopy(p:P,f:Frame,put:Put,n:number){
  const a=-1.81,b=.18, shoulder=-1.28,rim=.020*p.frame/100;
  const rise=(z:number)=>p.rise-(z<shoulder?.11*((z-shoulder)/.53)**2:(p.rise-.021)*((z-shoulder)/1.46)**2);
  const point=(z:number,t:number)=>f.open(f.at(.48*Math.sin(t),.595+rise(z)*Math.cos(t),z));
  const normal=(z:number,t:number)=>{
    // Gradient of the arch, multiplied by cos(t) to remain finite at
    // both ends. Use the same handed transform as the moving panel.
    const c=Math.cos(t),s=Math.sin(t),slope=(rise(z+.0001)-rise(z-.0001))/.0002;
    return f.roll([s*rise(z)/.48,c,-slope*c*c]);
  };
  put("canopy","pane","keel",point(shoulder,0),"glass",m=>{
    const arc=m.n(n,12,8), k=m.n(n-2,12,5);
    for(let i=0;i<k;i++){
      const z=a+(b-a)*i/k,w=a+(b-a)*(i+1)/k;
      for(let j=0;j<arc;j++){
        const t=Math.PI*(j/arc-.5),v=Math.PI*((j+1)/arc-.5);
        const p=point(z,t),q=point(z,v),r=point(w,v),s=point(w,t);
        m.sheet(normal((w+z)/2,(t+v)/2),p,q,r,s,(corner)=>normal(corner===p||corner===q?z:w,corner===p||corner===s?t:v));
      }
    }
  });
  for(const [id,z] of [["aft",a],["brow",-.37],["nose",b]] as const){
    put(id+".arch","frame","canopy",point(z,0),"steel",m=>{
      const k=m.n(n,12,8);
      for(let i=0;i<k;i++){
        const edge=(j:number)=>point(z,Math.PI*(j/k-.5));
        m.tube(edge(i),edge(i+1),rim,rim,m.n(8,5,4),false);
      }
    });
    if(id!=="brow") put(id+".pane","pane","canopy",point(z,.15),"glass",m=>{
      const k=m.n(n,12,8);
      for(let i=0;i<k;i++)m.sheet(mul(front,id==="aft"?-1:1),f.open(f.at(0,.595,z)),point(z,Math.PI*(i/k-.5)),point(z,Math.PI*((i+1)/k-.5)));
    });
  }
  for(const d of sides){
    const id=name(d);
    rod(put,id+".rail","sill","canopy","steel",point(a,d*Math.PI/2),point(b,d*Math.PI/2),rim*1.25);
    // Dividing bars meet the transverse brow, then diverge toward the
    // lower windscreen. They outline distinct panes without a black shell.
    put(id+".frame","frame","canopy",point(-.80,d*.60),"steel",m=>{
      const k=m.n(22,11,6);
      const run=(i:number)=>{
        const z=a+(b-a)*i/k,offset=z<-.37?.35+.36*(z-a)/1.44:.71+.41*(z+.37)/.55;
        return point(z,d*offset);
      };
      for(let i=0;i<k;i++)m.tube(run(i),run(i+1),rim,rim,m.n(8,5,4),false);
    });
    // Cylinders are fixed to the starboard sill, not to its moving pane.
    rod(put,id+".joint","hinge","starboard.cheek","trim",f.at(.48,.595,-.93+d*.55),f.at(.48,.595,-.75+d*.55),.047);
  }
}

/** The optical station is an authored interpretation, not a purported
 * view of a film prop. Keep all display details below the sight line.
 * Every emitting range has its own label and explicit non-emitting bezel.
 * @param n - Curve budget applied to physical gauges, not texture resolution. */
export function cockpit(p:P,f:Frame,put:Put,n:number){
  const {at,seat}=f;
  box(put,"tub","tub","keel","black",at(0,-.26,-.84),[.96,.06,2.02]);
  box(put,"bulkhead","wall","tub","dark",at(0,.34,-1.779),[.96,1.16,.062]);
  box(put,"plinth","rail","tub","panel",add(seat,[0,-.217,0]),[.504,.211,.52]);
  box(put,"pilot.pad","seat","plinth","fabric",add(seat,[0,-.056,0]),[.516,.112,.479]);
  box(put,"pilot.back","back","pilot.pad","fabric",add(seat,[0,.294,-.257]),[.5,.68,.094],2,-.12);
  box(put,"pilot.head","rest","pilot.back","fabric",add(seat,[0,.699,-.311]),[.306,.219,.126],2,-.12);
  for(let i=0;i<p.ribs;i++){
    const y=.042+i*.49/(p.ribs-1);
    const c=add(seat,[0,y,-.208-(y-.294)*.12]);
    rod(put,"pilot.rib"+String(i),"seam","pilot.back","fabric",add(c,[-.208,0,0]),add(c,[.208,0,0]),.016,0);
  }
  for(const d of sides){
    const id=name(d);
    box(put,id+".wall","wall","tub","panel",at(d*.468,.182,-.814),[.024,.826,1.985]);
    box(put,id+".pad","belt","pilot.back","dark",add(seat,[d*.244,.38,-.236]),[.058,.5,.123],1,-.12);
    box(put,id+".pedal","pedal","tub","steel",at(d*.141,-.149,-.253),[.112,.165,.043],2,.39);
    const rail=id+".console";
    box(put,rail,"rail","tub","dark",at(d*.37,.015,-.998),[.166,.48,1.203]);
    box(put,rail+".cap","panelBox",rail,"steel",at(d*.37,.266,-.984),[.167,.024,1.01],1);
    const tilt=d*.001*p.grips/2;
    const root=at(d*.338,.269,-.745), neck=at(tilt,.334,-.767), handle=at(tilt,.465,-.732);
    if(!p.detailedCockpit){
    rod(put,id+".lever","lever",rail,"steel",root,neck,.023);
    rod(put,id+".grip","grip",id+".lever","black",neck,handle,.036,2,.029);
    rod(put,id+".thumb","switch",id+".grip","marker",handle,add(handle,[0,.013,.004]),.018,1);
    }
    for(let i=0;i<6;i++){
      const key=rail+".switch"+String(i), z=-1.222+i*.063;
      box(put,key,"switch",rail,"black",at(d*.351,.295,z),[.049,.034,.041],0,(p.detailSeed+i)%3===0?-.22:.17);
      box(put,key+".tag","gauge",key,"trim",at(d*.403,.279,z),[.027,.004,.010],0);
    }
    for(let i=0;i<5;i++){
      box(put,rail+".slot"+String(i),"vent",rail,"black",at(d*.374,.28,-.534-i*.032),[.095,.008,.014],0);
    }
  }
  box(put,"console","panelBox","tub","dark",at(0,.366,-.265),[.91,.362,.426]);
  box(put,"visor","panelBox","console","black",at(0,.562,-.333),[.91,.044,.39],1);
  const station=(x:number,y:number)=>at(x,y,-.478);
  if(!p.detailedCockpit)for(const [i,x] of [-.301,-.105,.105,.301].entries()){
    const base=station(x,.415), end=add(base,[0,.011,-.032]);
    const id="instrument"+String(i);
    const gauge=dial(base,end,.086,((p.detailSeed+29*i)%89+5)/100,n,i===1?"ladder":i===2?"levels":"needle");
    put(id,"bezel","console",base,"steel",m=>{(m.level?dial(base,end,.086,.57,12,"needle"):gauge).casing(m);},1);
    put(id+".face","dial",id,end,"black",m=>{gauge.plate(m);},1);
    put(id+".ticks","gauge",id,end,"trim",m=>{gauge.scale(m);},0);
    put(id+".readout","led",id,end,i%2?"amber":"cyan",m=>{gauge.light(m);},1);
  }
  if(!p.detailedCockpit && p.displays)for(const d of sides){
    const id=name(d)+".display",origin=station(.176*d,.268);
    const plane=panelFrame(origin,sub(origin,front),up);
    box(put,id,"screen","console","black",origin,[.254,.084,.022],1);
    for(let i=0;i<8;i++){
      const span=.009+.048*((p.detailSeed+i*7+d*3+17)%11)/10;
      put(id+".bar"+String(i),"led",id,plane.at(.028*(i-3.5),0,.013),"cyan",m=>{
        plane.strip(m,.028*(i-3.5),-.030+span/2,.013,.016,span);
      },0);
    }
  }
  if(p.detailedCockpit)nimbusLive(p,f,put,n);
  canopy(p,f,put,n);
}
