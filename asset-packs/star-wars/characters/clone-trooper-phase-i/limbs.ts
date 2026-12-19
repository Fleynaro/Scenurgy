import type { V, Skin } from "@scenurgy/asset-sdk/skinned-mesh";
import { Atelier,contour,stations,type Row,type Paint } from "./forms";
import { plus,minus,interp,sides,fingers,point } from "./rig";

const profile=(...r:Row[])=>r;
/** Paired armor remains independently addressable even when it shares a
 * material draw with the opposite limb. Each hinge has a finite soft gap;
 * a greave does not stretch with the calf or borrow thigh weights. */
export function limbs(s:Atelier,data:ReadonlyMap<string,V>) {
  for(const [side,q] of sides){
    const arm=side+"-arm",leg=side+"-leg",glove=side+"-glove";
    const j=(name:string)=>point(data,side+name);
    const hand=j("Hand"),elbow=j("Forearm"),upper=j("UpperArm"),knee=j("Shin"),hip=j("Thigh"),ankle=j("Foot");
    s.group(arm,"trooper",upper);s.group(leg,"trooper",hip);s.group(glove,arm,hand);
    const axial=(id:string,kind:string,group:string,paint:Paint,
      lo:V,hi:V,rows:readonly Row[],bone:Skin,square=1,sectors=36,deform?:Parameters<typeof contour>[4])=>{
      const f=contour(lo,hi,rows,square,deform);
      s.shell(side+"-"+id,kind,group,paint,f,bone,stations(rows),sectors);
      return f;
    };
    const soft=(id:string,g:string,c:V,r:V,a:string,b:string)=>s.oval(side+"-"+id,"JointLiner",g,"fabric",c,r,[[side+a,.46],[side+b,.54]]);
    soft("underarm",arm,interp(upper,elbow,.10),[.064,.081,.070],"Shoulder","UpperArm");
    soft("elbow-seal",arm,elbow,[.047,.062,.047],"UpperArm","Forearm");
    soft("wrist-seal",arm,hand,[.039,.044,.038],"Forearm","Hand");
    soft("knee-seal",leg,knee,[.065,.070,.062],"Thigh","Shin");
    soft("ankle-seal",leg,ankle,[.046,.058,.048],"Shin","Foot");
    const shoulder= axial("shoulder-bell","ShoulderBell",arm,"shell",interp(upper,elbow,.37),plus(upper,[0,.047,0]),
      profile([0,.081,.086],[.035,.085,.090],[.12,.084,.089],[.43,.079,.086],
        [.66,.067,.077],[.87,.048,.057],[.98,.025,.030],[1,.013,.017]),side+"UpperArm",.90,44,
        (p,a,t)=>[p[0],p[1]+(1-t)**2*(-.022*q*Math.sin(a)+.004*Math.cos(a)),p[2]]);
    s.patch(side+"-bell-livery","UnitMark",arm,"green",shoulder,side+"UpperArm",.035,.27,
      t=>[q*(-.18+(t-.035)*2.1),q*(3.25-(t-.035)*1.3)],7,30,.0019);
    // The asymmetric shoulder device is deliberately absent from the other bell.
    if(side==="left"){
      for(let i=0;i<2;i++)s.patch("left-pauldron-insignia-"+i,"SquadInsignia",arm,"green",shoulder,side+"UpperArm",.53,.81,
        t=>{const a=.97+i*.54+Math.abs(t-.66)*2.7;return [a,a+.066];},8,5,.0020,1);
    }
    const bicep=axial("bicep-plate","BicepPlate",arm,"shell",interp(upper,elbow,.91),interp(upper,elbow,.30),
      profile([0,.047,.05],[.049,.057,.058],[.23,.060,.065],[.61,.062,.069],[.94,.057,.06],[1,.05,.052]),side+"UpperArm",.88);
    s.patch(side+"-bicep-rear-trim","PlateEdge",arm,"iron",bicep,side+"UpperArm",.1,.145,()=>[1.90,4.35],4,18,.0012,1);
    const fore=axial("forearm-gauntlet","ForearmGuard",arm,"shell",interp(elbow,hand,.93),interp(elbow,hand,.11),
      profile([0,.034,.036],[.04,.041,.043],[.26,.045,.048],[.64,.050,.054],[.91,.049,.054],[1,.044,.048]),side+"Forearm",.79);
    if(side==="left"){
      s.patch("left-gauntlet-field","WristInstrument",arm,"shell",fore,side+"Forearm",.37,.82,()=>[.74,2.04],8,10,.0055);
      for(let i=0;i<3;i++)s.patch("left-gauntlet-slot-"+i,"Vent",arm,"iron",fore,side+"Forearm",.48+i*.09,.503+i*.09,()=>[.98,1.79],4,7,.0067,1);
    }
    const palm=interp(hand,j("Middle1"),.52);
    s.oval(side+"-glove-palm","Glove",glove,"fabric",palm,[.032,.053,.044],side+"Hand");
    const handPlate=axial("dorsal-hand-plate","HandPlate",glove,"shell",
      plus(palm,[q*.020,-.036,0]),plus(palm,[q*.020,.042,.002]),
      profile([0,.006,.029],[.12,.014,.038],[.69,.019,.040],[.91,.015,.037],[1,.008,.03]),side+"Hand",.73,24);
    s.patch(side+"-hand-bead","PlateEdge",glove,"iron",handPlate,side+"Hand",.1,.125,()=>[q*.48,q*2.35],4,10,.0013,1);
    for(const f of fingers){
      const ids=[side+f+"1",side+f+"2",side+f+"3"];
      const pp=ids.map(id=>point(data,id)),tip=plus(pp[2]!,f==="Thumb"?[-q*.001,-.012,.003]:[-q*.008,-.011,.002]);
      for(let i=0;i<3;i++){
        const a=pp[i]!,b=i===2?tip:pp[i+1]!,rad=(f==="Thumb"?.0108:f==="Little"?.0082:.0094)*(1-.105*i);
        const fingerRows:Row[]=[[0,rad*.48,rad*.55],[.13,rad*.96,rad],[.70,rad,rad],[1,rad*.83,rad*.86]];
        const tube=contour(interp(b,a,-.04),interp(a,b,-.04),fingerRows);
        const influence=(t:number):Skin=>i===2||t>.25?ids[i]!: [[ids[i]!, .78],[ids[i+1]!, .22]];
        s.shell(side+"-"+f.toLowerCase()+"-phalanx-"+(i+1),"GloveDigit",glove,"fabric",tube,influence,stations(fingerRows),14);
      }
    }
    const thigh=axial("thigh-shell","Cuissard",leg,"shell",interp(knee,hip,.105),interp(knee,hip,.965),
      profile([0,.062,.071],[.045,.074,.078],[.26,.083,.086],[.7,.092,.103],[.94,.092,.103],[1,.086,.099]),side+"Thigh",.92,44,
      (p,a,t)=>[p[0],p[1]-.079*t**3*(1-q*Math.sin(a))*.5+.013*(1-t)**5*Math.cos(a),p[2]]);
    s.patch(side+"-thigh-livery","UnitMark",leg,"green",thigh,side+"Thigh",.40,.99,
      t=>{const a=-.64+(t-.40)*1.94;const w=.62*Math.sqrt((t-.40)/.59)+.025;return [q*(a-w),q*(a+w)];},20,18,.0020);
    // Raised tapered back return, with a thin edge; no photographic shadow.
    s.patch(side+"-thigh-back-tab","ArmorReturn",leg,"shell",thigh,side+"Thigh",.07,.72,
      t=>[Math.PI-.60*(1-.35*t),Math.PI+.60*(1-.35*t)],10,11,.003,1);
    const shin=axial("greave","ShinGuard",leg,"shell",interp(ankle,knee,.10),interp(ankle,knee,.922),
      profile([0,.043,.047],[.035,.049,.052],[.24,.050,.060],[.52,.059,.072],[.78,.066,.077],[.94,.067,.072],[1,.061,.067]),side+"Shin",.87,40,
      (p,a,t)=>[p[0],p[1]+.017*Math.cos(a)*(t**5-(1-t)**4),p[2]+.006*Math.max(0,Math.cos(a))**10]);
    s.patch(side+"-shin-ridge","MoldedRidge",leg,"shell",shin,side+"Shin",.11,.88,t=>[-.12*(1-.6*t),.12*(1-.6*t)],12,5,.0018,1);
    const kneeRows:Row[]=[[0,.060,.057],[.12,.066,.060],[.84,.067,.062],[1,.061,.057]];
    const strap=axial("patella-strap","KneeBand",leg,"green",plus(knee,[0,-.041,-.001]),plus(knee,[0,.035,-.001]),kneeRows,side+"Shin",1,34);
    s.patch(side+"-knee-band-seam","PanelJoint",leg,"seal",strap,side+"Shin",.16,.22,()=>[1.65,4.65],3,16,.0015,1);
    const pat=(x:number,y:number,z:number):V=>[knee[0]+x,knee[1]+y,knee[2]+z];
    const shield=[pat(-.039,.030,.055),pat(-.045,-.012,.056),pat(-.027,-.062,.056),
      pat(-.005,-.078,.064),pat(.026,-.058,.064),pat(.043,-.004,.058),pat(.036,.036,.056),pat(.004,.075,.061)];
    // The patella rides the shin, not the thigh; flexion moves the lower point
    // with its greave and leaves the back of the knee open.
    s.plate(side+"-angular-kneecap","KneePlate",leg,"green",shield,[0,0,-.010],side+"Shin",.22);
    s.plate(side+"-patella-spine","MoldedRidge",leg,"green",
      [pat(-.007,-.047,.071),pat(.006,-.047,.071),pat(.009,.042,.068),pat(0,.066,.066),pat(-.009,.030,.070)],[0,0,-.007],side+"Shin",.24);
    const footRows:Row[]=[[0,.058,.121,.054],[.07,.062,.130,.053],[.34,.061,.127,.053],[.58,.058,.116,.045],
      [.76,.054,.078,.018],[.91,.047,.050,.002],[1,.042,.046,0]];
    const low:V=[ankle[0],.003,ankle[2]],high:V=[ankle[0],.150,ankle[2]];
    const boot=axial("armoured-boot","Boot",leg,"shell",low,high,footRows,side+"Foot",.73,38,
      (p,a,t)=>[p[0],p[1]-.021*Math.max(0,Math.cos(a))*Math.sin(Math.PI*t)**2,p[2]]);
    s.patch(side+"-outsole","RubberSole",leg,"sole",boot,side+"Foot",0,.125,()=>[-Math.PI,Math.PI],4,38,.0017);
    s.patch(side+"-instep-return","BootPlate",leg,"shell",boot,side+"Foot",.45,.64,()=>[-1.28,1.28],6,16,.0036,1);
  }
}
