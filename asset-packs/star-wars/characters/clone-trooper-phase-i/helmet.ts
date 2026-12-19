import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { Atelier,contour,stations,type Row,type Paint } from "./forms";
import { sides } from "./rig";

const clamp=(x:number)=>Math.max(0,Math.min(1,x));
/** A single Phase I helmet uses a shaped cheek cavity, flared bucket, spherical
 * crown and real sagittal fin. The painted diagonal follows the curved shield;
 * it is not a flat mask facing the camera. @param s Current fitted assembly.
 * @param crest Fin height scale. Nominal appearance is 1. */
export function helmet(s:Atelier,crest:number){
  const bone="head",parent="helmet",bottom=1.521,top=1.800;
  s.group(parent,"trooper",[0,1.66,0]);
  const rows:Row[]=[
    [0,.082,.092,.008],[.018,.102,.107,.008],[.056,.110,.117,.011],
    [.105,.111,.117,.012],[.183,.103,.112,.011],[.300,.097,.109,.008],
    [.425,.100,.105,.006],[.527,.103,.105,.003],[.576,.105,.108,.002],
    [.604,.105,.106,.001],[.642,.104,.104,0],[.73,.100,.099,-.003],
    [.81,.091,.092,-.005],[.88,.079,.081,-.006],[.94,.062,.064,-.008],
    [.975,.041,.045,-.009],[.994,.022,.027,-.009],[1,.006,.010,-.010]];
  const h=contour([0,bottom,0],[0,top,0],rows,.91,(p,a,t)=>{
    // The triangular cheek recess is sculpted into the helmet; its measured
    // shadow must change with the light and not be painted into the pigment.
    const cf=Math.max(0,Math.cos(a)), sx=Math.abs(Math.sin(a));
    const sweep=Math.exp(-((sx-(.48+.92*(t-.25)))**2)/.048);
    const vertical=Math.sin(Math.PI*clamp((t-.085)/.45))**1.25;
    return [p[0],p[1],p[2]-.033*sweep*vertical*cf+.008*cf**12*vertical];
  });
  const facets=[...new Set([...stations(rows),...Array.from({length:12},(_,i)=>.12+i*.034)])].sort((a,b)=>a-b);
  s.shell("helmet-bucket","HelmetShell",parent,"shell",h,bone,facets,88);
  const band=(id:string,kind:string,paint:Paint,t0:number,t1:number,lift:number,n=50)=>
    s.patch(id,kind,parent,paint,h,bone,t0,t1,()=>[-Math.PI,Math.PI],4,n,lift);
  band("helmet-base-gasket","Gasket","seal",0,.032,.0017);
  band("helmet-brow-gasket","BrowBand","seal",.568,.596,.0015,86);
  // One uninterrupted smoked T: upper edge arcs across both eyes. The lower
  // eye margin drops into a narrow central wedge rather than a stormtrooper grille.
  const sec=(id:string,kind:string,paint:Paint,width:number,low:(u:number)=>number,high:(u:number)=>number,lift:number,n=42)=>{
    s.emit(id,kind,parent,h(0,.45,lift),paint,(m,l)=>{
      m.grid(s.count(n,l),s.count(8,l),(u,v)=>{
        const x=2*u-1,t=low(x)+(high(x)-low(x))*v;
        return m.vertex(s.pos(h(Math.asin(x*width),t,lift)),bone);
      });
    });
  };
  sec("visor-eye-slot","OpticGasket","seal",.989,
    x=>.435+.062*Math.abs(x)**.63-.041*Math.exp(-x*x/.029),x=>.554+.008*Math.cos(x*2),.0025);
  sec("t-visor","OpticalVisor","lens",.974,
    x=>.491+.014*Math.abs(x)-.182*Math.exp(-((x/.193)**2))-.041*Math.exp(-((x/.066)**2)),
    x=>.544+.008*Math.cos(x*2),.0042,62);
  for(const [side,q] of sides){
    // Crossing chevrons meet on the respirator at the chin. Leave ivory
    // triangular islands between the visor, recessed cheek and jaw flare.
    s.patch(side+"-helmet-diagonal","UnitMark",parent,"green",h,bone,.095,.504,
      t=>{const a=.06+(t-.095)*2.12,w=.185+(t-.095)*.51;return [q*Math.max(0,a-w),q*(a+w)];},22,16,.0026);
    s.patch(side+"-cheek-return","UnitMark",parent,"green",h,bone,.158,.461,
      t=>[q*(.20+(t-.158)*2.75),q*(.42+(t-.158)*2.94)],18,12,.0035);
    s.patch(side+"-respirator-seam","PanelJoint",parent,"iron",h,bone,.046,.33,
      t=>{const a=.66-(t-.046)*2.02;return [q*(a-.012),q*(a+.012)];},18,4,.0042);
    // Each temple rail is raised from the shell and vents wrap beneath it.
    const ear=contour([q*.100,1.566,-.002],[q*.102,1.690,-.005],
      [[0,.008,.029],[.08,.015,.029],[.36,.015,.025],[.90,.013,.022],[1,.009,.018]],.65);
    s.shell(side+"-temple-rail","TempleGuard",parent,"shell",ear,bone,[0,.08,.36,.90,1],24);
    s.oval(side+"-temple-rivet","Fastener",parent,"iron",[q*.115,1.668,-.005],[.0023,.0075,.0075],bone,1);
    for(let i=0;i<5;i++)s.patch(side+"-jaw-vent-"+i,"FilterVent",parent,"iron",h,bone,.094,.158,
      t=>[q*(1.13+i*.084+.29*(t-.094)),q*(1.15+i*.084+.29*(t-.094))],4,4,.0020,1);
  }
  s.patch("chin-filter","Filter","helmet","seal",h,bone,.027,.077,()=>[-.087,.087],5,6,.0033);
  // The aft fin is a genuine thin blade, not a tube. The rear tip can be seen
  // behind the crown in profile. The front foot beds down onto the forehead.
  const cTop=(y:number)=>1.755+(y-1.755)*crest;
  const yz:readonly [number,number][]=[[1.711,.093],[1.742,.088],[1.778,.053],[1.798,.018],
    [1.804,-.046],[1.804,-.119],[1.82,-.119],[1.819,-.035],[1.815,.013],[1.804,.053],[1.78,.082],[1.728,.100]];
  s.plate("dorsal-fin","HelmetFin",parent,"green",yz.map(([y,z]):V=>[.010,cTop(y),z]),[-.020,0,0],bone,.02);
  // Small asymmetric burgundy comet, constructed as one disk and three tapered
  // trails. These are unit pigments, not a baked illustration from the reference.
  const mark=(a:number,t:number,lift=.0018)=>h(a,t,lift);
  s.emit("forehead-comet","SquadInsignia",parent,mark(-.28,.678),"claret",(m,l)=>{
    const N=s.count(20,l),p=m.vertex(s.pos(mark(-.30,.68)),bone),rim:number[]=[];
    for(let i=0;i<N;i++){const a=i*2*Math.PI/N;rim.push(m.vertex(s.pos(mark(-.30+.047*Math.cos(a),.68+.021*Math.sin(a))),bone));}
    for(let i=0;i<N;i++)m.tri(p,rim[i]!,rim[(i+1)%N]!);
    for(const dy of [-.018,0,.018]){
      const points=[[0,.000],[.12,dy*.96],[.13,dy*1.5],[.046,dy*.60]] as const;
      const tris=points.map(([da,dt])=>m.vertex(s.pos(mark(-.276+da,.68+dt+(da>.1?.002:0),.0021)),bone));
      m.tri(tris[0]!,tris[1]!,tris[2]!);m.tri(tris[0]!,tris[2]!,tris[3]!);
    }
  },1);
}
