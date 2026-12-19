import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { add, mul } from "../../shared/sheet-metal";
import { block, pipe, type Frame, type Put } from "./frame";

/** Aethersprite has a three-cell instrument casting and two-handed cutaway
 * yoke. Keep the centre cell for a navigation instrument, with only two
 * small side readouts; under the bubble there's no separate HUD pedestal.
 * Positive d is out of the panel toward the pilot's seat. */
export function aetherspriteDisplay(put:Put, n:number, panel:(x:number,y:number,z:number)=>Vec3,pitch:number,quality:GalleryGeometryQuality){
  const x=(n-1)*.235,id="console.display"+n,role=["target","radar","energy"][n]!;
  const at=(u:number,v:number,d:number)=>panel(x+u,.029+v,-.085-d);
  const c=Math.cos(pitch),s=Math.sin(pitch),out:Vec3=[0,s,-c],v:Vec3=[0,c,s];
  const w=n===1?.146:n===0?.178:.159,h=n===1?.146:n===0?.112:.098;
  // Unlike the stock fixed pointer/bar meshes, only the front glass is an
  // emissive render recipient; no brass trim receives a scanline texture.
  put("aethersprite.live.screen."+role,"instrument",id,at(0,0,.001),"dark",m=>{
    const ax=w/2-(n===1?.01:.0045),ay=h/2-(n===1?.01:.0045);
    m.sheet(out,at(-ax,-ay,.009),at(ax,-ay,.009),at(ax,ay,.009),at(-ax,ay,.009));
  },1);
  put("aethersprite."+role+".retainer","fixture",id,at(0,0,0),n===1?"brass":"steel",m=>{
    const radial=m.n(quality==="ultra"?42:quality==="high"?30:16,14,6);
    // Four disjoint quarter arcs, never a disc across a display. Side
    // lenses use drawn-in folded ears instead of the central milled ring.
    if(n===1)for(let k=0;k<4;k++)m.ring(at(0,0,.003),v,[1,0,0],.099,.095,Math.max(3,Math.floor(radial/4)),k*Math.PI/2+.065,Math.PI/2-.13);
    for(const a of [-1,1])for(const b of [-1,1]){
      const head=at(a*.097,b*.077,.004);
      m.tube(head,add(head,mul(out,.007)),.0043,.0036,Math.max(5,Math.round(radial/4)));
      if(n!==1){m.tube(at(a*(w/2+.003),b*h*.27,.003),at(a*(w/2+.003),b*(h/2+.004),.003),.0033,.0033,7);
      m.tube(at(a*(w/2+.004),b*(h/2+.004),.003),at(a*w*.29,b*(h/2+.004),.003),.0033,.0033,7);}
    }
  },1);
  const name=["damage","threat","boost"][n]!,lamp=at(0,.108,.006);
  put("aethersprite."+name+".socket","fixture",id,lamp,"cast",m=>m.tube(lamp,add(lamp,mul(out,.008)),.013,.011,m.n(18,9,5)),1);
  put("aethersprite.live.lamp."+name,"lamp",id,lamp,n===0?"red":n===1?"amber":"display",m=>m.tube(add(lamp,mul(out,.008)),add(lamp,mul(out,.012)),.008,.007,m.n(18,9,5)),1);
}

/** Broad left/right hand horns are welded to one concave lower hoop: rigid
 * pitch/roll motion only about the deck foot, never two unrelated sticks.
 * Port mixture lever travels on a second curved throw with its own pivot. */
export function aetherspriteControls(f:Frame,put:Put,quality:GalleryGeometryQuality){
  const {at}=f,root=at(0,-.196,-2.015);
  block(put,"aethersprite.gaiter","gasket","tub","graphite",add(root,[0,-.01,0]),[.123,.042,.154],1);
  // The lower shaft is fixed to the tub. Banking rotates the hoop on its
  // upper trunnion, not on the bottom of a half-metre floor riser.
  const trunnion=at(0,.136,-1.99);
  pipe(put,"aethersprite.yoke.pedestal","brace","tub","cast",root,trunnion,.026,1,.022);
  put("aethersprite.live.stick","control","tub",trunnion,"steel",m=>{
    m.tube(at(0,.136,-1.99),at(0,.157,-2.057),.019,.025,m.n(22,9,5));
  },1);
  const hoop=(t:number):Vec3=>at(.218*Math.sin(t),.254-.096*Math.cos(t),-2.058-.033*(1-Math.cos(t)));
  put("aethersprite.live.stick.hoop","control","aethersprite.live.stick",hoop(0),"graphite",m=>{
    const steps=m.n(quality==="ultra"?28:quality==="high"?22:14,12,6);
    for(let i=0;i<steps;i++)m.tube(hoop(-1.68+3.36*i/steps),hoop(-1.68+3.36*(i+1)/steps),.017,.017,m.n(18,9,5),false);
  },1);
  for(const d of [-1,1]){
    const id=d<0?"left":"right",a=hoop(1.68*d), b=add(a,[-.012*d,.059,-.012]);
    pipe(put,"aethersprite.live.stick."+id,"control","aethersprite.live.stick","pad",a,b,.024,1,.027);
    put("aethersprite.live.stick."+id+".wrap","restraint","aethersprite.live.stick",a,"graphite",m=>{
      for(let j=1;j<=4;j++){const point=(k:number)=>add(a,[-d*.012*k,.059*k,-.012*k]);m.tube(point(j/5),point(j/5+.035),.0255,.026,m.n(18,9,5));}
    },0);
    block(put,"aethersprite.live.stick."+id+".cap","button","aethersprite.live.stick","brass",b,[.031,.013,.024],1,-.28);
  }
  const base=at(-.327,.246,-2.001);
  put("aethersprite.quadrant","panel","left.bank",base,"cast",m=>{
    for(const x of [-.034,.034])for(let i=0;i<9;i++){
      const point=(k:number)=>add(base,[x,.036+.024*Math.cos((k/9-.5)*2),.081*Math.sin((k/9-.5)*2)]);
      m.tube(point(i),point(i+1),.0053,.0053,m.n(9,6,4));
    }
  },1);
  pipe(put,"aethersprite.live.throttle","control","left.bank","copper",base,add(base,[0,.131,-.033]),.009,1,.012);
  pipe(put,"aethersprite.live.throttle.cap","control","aethersprite.live.throttle","dark",add(base,[-.031,.134,-.033]),add(base,[.034,.134,-.033]),.018,1,.015);
}
