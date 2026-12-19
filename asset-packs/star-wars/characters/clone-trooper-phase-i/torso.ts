import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { Atelier,contour,stations,type Row,type Surface } from "./forms";
import { sides } from "./rig";

const v=(x:number,y:number,z:number):V=>[x,y,z];
/** Procedural cuirass, corselet, utility belt and the two pelvic plates.
 * Front (+Z) armour is a pair of angular breasts over an arched lower rim,
 * not a spherical torso decorated with a V. */
export function torso(s:Atelier){
  s.group("torso","trooper",[0,1.27,0]);s.group("waist","trooper",[0,1,0]);
  const stock=(id:string,parent:string,rows:readonly Row[],lo:number,hi:number,paint:"shell"|"seal"|"fabric"|"green"|"iron",
    bone:string,p=.93,adjust?:Parameters<typeof contour>[4])=>{
    const f=contour([0,lo,-.006],[0,hi,-.006],rows,p,adjust);
    s.shell(id,paint==="fabric"?"Undersuit":"ArmorPlate",parent,paint,f,bone,stations(rows),48);
    return f;
  };
  s.oval("hip-liner","Undersuit","waist","fabric",[0,.919,-.012],[.153,.117,.103],"hips");
  const core:Row[]=[[0,.111,.075],[.18,.137,.101],[.65,.147,.097],[1,.126,.083]];
  stock("waist-flex","waist",core,1.012,1.226,"fabric","spine");
  const corset:Row[]=[[0,.136,.092],[.04,.148,.096],[.42,.155,.101],[.86,.163,.105],[1,.159,.103]];
  const ab=stock("abdominal-corselet","torso",corset,1.014,1.237,"shell","lumbar",.85);
  for(const [side,sign] of sides){
    s.patch(side+"-abdomen-green","UnitMark","torso","green",ab,"lumbar",.06,.83,t=>[sign*(.21+.33*t),sign*(.40+.40*t)],8,9,.0015);
    s.patch(side+"-abdomen-channel","PanelJoint","torso","seal",ab,"lumbar",.08,.76,t=>[sign*(.45+.40*t),sign*(.474+.40*t)],8,5,.0015,1);
  }
  s.oval("neck-stock","NeckSeal","torso","fabric",[0,1.491,-.002],[.078,.062,.066],[[ "neck",.65],["cervical",.35]]);
  for(let i=0;i<4;i++){const y=1.48+i*.009;
    const ring=contour([0,y,0],[0,y+.004,0],[[0,.079,.066],[.5,.081,.068],[1,.079,.066]]);
    s.shell("neck-rib-"+(i+1),"FlexRib","torso","seal",ring,"neck",[0,.5,1],36,1);}
  // Shoulder/neck opening and hollow side panel read from front and rear.
  const breast:Row[]=[[0,.158,.110],[.055,.165,.116],[.32,.174,.12],[.47,.183,.127],
    [.505,.183,.139],[.56,.183,.135],[.78,.169,.119],[.955,.148,.093],[1,.138,.087]];
  const chest=stock("pectoral-shell","torso",breast,1.11,1.502,"shell","chest",.84,(p,a,t)=>{
    const front=Math.max(0,Math.cos(a)),back=Math.max(0,-Math.cos(a));
    const arch=.09*front**4+.034*back**3;
    const notch=.028*Math.abs(Math.cos(a))**4;
    return [p[0],p[1]+arch*(1-t)**3-notch*t**6,
      p[2]+.012*front**2*Math.exp(-((t-.53)**2)/.023)*Math.sin(a)**2];
  });
  for(const [side,sign] of sides){
    // Wide unit chevrons converge on the abdominal notch. The annular chart
    // follows the raised lower pectoral line and returns under the arm.
    s.patch(side+"-chest-chevron","UnitMark","torso","green",chest,"chest",.015,.70,t=>[
      sign*(.17+.93*t),sign*(.54+1.23*t)],17,14,.0019);
    s.patch(side+"-back-chevron","UnitMark","torso","green",chest,"chest",.42,.72,t=>[
      Math.PI+sign*(.38+(t-.42)*2.1),Math.PI+sign*(.68+(t-.42)*2.4)],8,9,.0018);
    const seam=(angle:number,t:number,lift=0):V=>chest(angle,t,lift);
    s.patch(side+"-pectoral-lip","PlateEdge","torso","iron",seam,"chest",.462,.475,t=>[sign*.09,sign*1.12],4,15,.0015,1);
  }
  s.patch("sternum-seam","PanelJoint","torso","iron",chest,"chest",.49,.995,()=>[-.010,.010],16,4,.0015);
  for(let i=0;i<2;i++)s.patch("right-chest-vent-"+i,"Vent","torso","seal",chest,"chest",.548+.026*i,.560+.026*i,()=>[-.98,-.78],4,8,.0028,1);
  const waist:Row[]=[[0,.152,.106],[.06,.167,.112],[.88,.168,.113],[1,.156,.108]];
  const belt=stock("utility-belt","waist",waist,.982,1.063,"shell","hips",.79);
  s.patch("rear-belt-ribs","BeltRibbing","waist","iron",belt,"hips",.11,.87,()=>[1.66,4.62],6,30,.0016);
  for(let i=1;i<=5;i++){const lo=.11+i*.116;s.patch("rear-belt-rib-"+i,"BeltRib","waist","shell",belt,"hips",lo,lo+.045,()=>[1.68,4.60],4,27,.003,1);}
  // Each buckle is an independently pickable bevelled box, radially oriented.
  for(const [i,a] of [-1.52,-1.05,-.63,-.20,.20,.63,1.05,1.52].entries()){
    const pp=belt(a,.47,.008),u=v(Math.cos(a),0,-Math.sin(a)),n=v(Math.sin(a),0,Math.cos(a));
    const panel=(name:string,width:number,height:number,off:number,paint:"shell"|"iron",last:0|1|2=2)=>{
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y]):V=>[pp[0]+u[0]*x!*width+n[0]*off,pp[1]+y!*height,pp[2]+u[2]*x!*width+n[2]*off]);
      s.plate("belt-"+name+"-"+i,"BeltHardware","waist",paint,corners,[-n[0]*.012,0,-n[2]*.012],"hips",.13,last);
    };
    const large=i===2||i===5;panel("pouch",large?.030:.021,large?.051:.029,.014,"shell");
    if(large||i===3||i===4){panel("recess",.010,large?.022:.014,.015,"iron",1);panel("fastener",.006,.010,.018,"shell",1);}
  }
  // Rear panel is raised and beveled; glyphs are relief, not a copied atlas.
  const rear=(id:string,x:number,y:number,w:number,h:number,z:number,mat:"shell"|"iron")=>
    s.plate(id,"BackPanel","torso",mat,[v(x+w,y-h,z),v(x-w,y-h,z),v(x-w,y+h,z),v(x+w,y+h,z)],[0,0,.012],"chest",.08);
  rear("back-instrument-case",0,1.36,.083,.061,-.133,"shell");
  for(let i=0;i<4;i++)rear("back-key-"+i,-.046+i*.030,1.379,.009,.010,-.139,"iron");
  rear("back-status-slot",-.032,1.337,.028,.009,-.139,"iron");rear("back-register",.038,1.337,.014,.014,-.139,"iron");
  const cod:Row[]=[[0,.041,.046,.023],[.16,.057,.068,.017],[.76,.144,.103],[1,.148,.106]];
  const pelvic=stock("pelvic-front-cup","waist",cod,.842,.987,"shell","hips",.82,
    (p,a,t)=>[p[0],p[1]+.09*(1-t)*Math.sin(a)**2,p[2]]);
  s.patch("cod-edge","PlateEdge","waist","iron",pelvic,"hips",.03,.095,()=>[-.90,.90],4,18,.0013,1);
  // Horizontal canister aligned across the lower back.
  const canRows:Row[]=[[0,.030,.030],[.045,.036,.036],[.12,.036,.036],[.14,.033,.033],[.85,.033,.033],[.87,.036,.036],[.96,.036,.036],[1,.030,.030]];
  const can=contour([-.092,1.022,-.122],[.092,1.022,-.122],canRows);
  s.shell("rear-belt-canister","UtilityCanister","waist","shell",can,"hips",stations(canRows),26);
}
