import type { Vec3 } from "@scenurgy/contracts";
import { add, across, mul } from "../../shared/sheet-metal";
import { box, rod, type Frame, type Put } from "./drawing";
import type { NimbusControls as P } from "./parameters";

/** The V-wing is a compact interceptor, not the Actis' bubble. Its crossbeam
 * takes a single hooded optical repeater, paired engine tape and a separate
 * reserve window. All locations are measured from the existing keel datum; a
 * deployed/shortened airframe, its optics and its seat remain one assembly. */
export function nimbusLive(p:P,f:Frame,put:Put,n:number){
  const at=f.at,plate=(x:number,y:number,d=0):Vec3=>at(x,y+.085,-.55-d+.25*(y-.38));
  const top:Vec3=[0,1,.25],aft:Vec3=[0,.25,-1],max=1 as const;
  const screen=(kind:string,x:number,y:number,w:number,h:number)=>{
    const origin=plate(x,y,.012), corner=(u:number,v:number)=>add(origin,[u,v,v*.25]);
    put("nimbus.live.screen."+kind,"screen","nimbus.cast",origin,"black",m=>{
      const ax=w/2-.003,ay=h/2-.003;
      m.sheet(aft,corner(-ax,-ay),corner(ax,-ay),corner(ax,ay),corner(-ax,ay));
    },max);
  };
  if(p.displays){
    // One die casting. Ears, coaming, gasket and lower return are physical
    // metal, not a painted rectangle behind three duplicate monitors.
    box(put,"nimbus.cast","panelBox","console","panel",plate(0,.39,-.023),[.86,.315,.044],1,.245);
    for(const [name,x,y,w,h] of [["radar",-.182,.401,.257,.206],["systems",.16,.435,.243,.118],["energy",.163,.336,.255,.051]] as const){
      const o=plate(x,y,.002);
      put("nimbus."+name+".rim","bezel","nimbus.cast",o,"steel",m=>{
        const t=.0065;
        for(const d of [-1,1]){
          m.tube(plate(x-w*.5,y+d*(h/2+t),.005),plate(x+w*.5,y+d*(h/2+t),.005),t,t,m.n(Math.floor(n/2),8,4));
          m.tube(plate(x+d*(w/2+t),y-h*.5,.005),plate(x+d*(w/2+t),y+h*.5,.005),t,t,m.n(Math.floor(n/2),8,4));
        }
      },1);
      screen(name,x,y,w,h);
    }
    // Deep asymmetric hood keeps the optical display legible under the
    // glazed nose. The rounded shoulders also carry inspection fasteners.
    box(put,"nimbus.optic.visor","lip","nimbus.cast","dark",plate(-.182,.538,.016),[.31,.016,.039],1,-.12);
    for(const d of [-1,1]){
      box(put,"nimbus.optic.ear"+String(d+1),"lip","nimbus.cast","dark",plate(-.182+d*.148,.454,.025),[.014,.146,.069],1,.245);
    }
    put("nimbus.service","bolt","nimbus.cast",plate(0,.48),"trim",m=>{
      for(const x of [-.395,-.358,.305,.394])for(const y of [.265,.495]){
        const v=plate(x,y,.006);
        m.tube(v,add(v,mul(aft,.004)),.006,.005,m.n(Math.floor(n/2),6,4));
      }
    },0);
    // Fluted encoder is not a warning lamp. Behind it is a separate
    // ceramic connector on the right, with an actual shielded cable.
    put("nimbus.encoder","switch","nimbus.cast",plate(.344,.352,.014),"dark",m=>{
      const c=plate(.344,.352,.014);
      m.tube(c,add(c,mul(aft,.032)),.03,.026,m.n(n,10,5));
      for(let j=0;j<m.n(12,6,4);j++){const a=j*Math.PI*2/m.n(12,6,4),p=add(c,add(mul(across,.027*Math.cos(a)),mul(top,.027*Math.sin(a))));m.tube(p,add(p,mul(aft,.028)),.002,.002,5);}
    },1);
    put("nimbus.loom","brace","nimbus.cast",plate(.35,.25),"black",m=>{
      const edges=[plate(.354,.278,.01),plate(.367,.237,.016),plate(.389,.221,.018),plate(.413,.237,.008),plate(.435,.266,-.006)];
      for(let i=1;i<edges.length;i++)m.tube(edges[i-1]!,edges[i]!, .006,.006,m.n(9,6,4));
    },0);
  }
  // An angular single column resembling the V-wing's swept planform: a
  // kinked central shaft, broad palm and a side thumb rest. Unlike the
  // Actis it is a *centre* stick; the throttle is a gated port quadrant.
  const sb=f.at(0,-.107,-.805),atStick=(x:number,y:number,z:number)=>add(sb,[x,y,z]);
  box(put,"nimbus.gimbal","rail","tub","dark",add(sb,[0,-.01,0]),[.123,.042,.137],1);
  // A rigid raised transmission column ends at the physical gimbal. Only
  // the upper grip pivots; rotating the entire floor column sweeps the radar.
  const knuckle=atStick(0,.237,.029);
  rod(put,"nimbus.column","rail","nimbus.gimbal","dark",sb,knuckle,.031,1,.022);
  put("nimbus.live.stick","lever","nimbus.gimbal",knuckle,"steel",m=>{
    m.tube(knuckle,atStick(0,.302,.045),.024,.018,m.n(n,10,6));
    m.tube(atStick(0,.302,.045),atStick(.015,.432,.003),.018,.021,m.n(n,10,6));
  },1);
  const palm=atStick(.015,.459,-.011);
  rod(put,"nimbus.live.stick.palm","grip","nimbus.live.stick","black",add(palm,[-.008,-.028,.012]),add(palm,[.017,.084,-.014]),.032,1,.027);
  rod(put,"nimbus.live.stick.thumb","switch","nimbus.live.stick","marker",add(palm,[.011,.052,-.007]),add(palm,[.041,.055,-.01]),.013,1,.01);
  const x=-.101-.001*p.grips/2, tc=at(x,.316,-.708);
  put("nimbus.gate","rail","port.console",tc,"steel",m=>{
    for(const d of [-1,1]){
      const a=add(tc,[d*.049,.013,-.106]),b=add(tc,[d*.049,.013,.095]);
      m.tube(a,b,.006,.006,m.n(Math.floor(n/2),8,4)); }
  },1);
  put("nimbus.live.throttle","lever","port.console",tc,"steel",m=>{
    m.tube(tc,add(tc,[0,.179,-.038]),.011,.014,m.n(n,10,5));
  },1);
  rod(put,"nimbus.live.throttle.handle","grip","nimbus.live.throttle","black",add(tc,[-.050,.180,-.038]),add(tc,[.045,.180,-.038]),.022,1,.017);
  for(const [i,name] of ["damage","threat","boost"].entries()){
    const origin=plate(.344,.409+i*.034,.005);
    put("nimbus.socket"+i,"bezel","console",origin,"trim",m=>m.tube(origin,add(origin,mul(aft,.022)),.013,.011,m.n(n,10,5)),1);
    put("nimbus.live.lamp."+name,"led","nimbus.socket"+i,origin,i===2?"cyan":"amber",m=>m.tube(add(origin,mul(aft,.022)),add(origin,mul(aft,.027)),.008,.007,m.n(n,10,5)),1);
  }
}
