import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

type Run={edge:number;right:number;left:number;bay:number;notch:number;returnM:number;depth:number;palette:number};
const runs:readonly Run[]=[
  {edge:3, right:.14,left:20.13,bay:10.72,notch:4.34,returnM:.66,depth:.91,palette:0},
  {edge:11,right:.18,left:20.09,bay:10.34,notch:4.80,returnM:.60,depth:.85,palette:1},
  {edge:19,right:.19,left:19.90,bay:10.02,notch:4.52,returnM:.64,depth:.86,palette:2},
  {edge:27,right:.13,left:20.17,bay:10.71,notch:4.42,returnM:.62,depth:.81,palette:3},
];
// Source edge direction is east->west. The long panels terminate against the original
// staggered connectors; neither the loggias nor their crop-derived heights move the footprint.
const joints:Readonly<Partial<Record<number,readonly [number,number]>>>={
  7:[1.28,3.55],15:[1.36,3.79],23:[1.30,3.88],
};
const whiteEnds=new Set([0,1,2,28,29,30,31,83]);
const reddishReturns=new Set([4,5,6,8,9,10,12,13,14,16,17,18,20,21,22,24,25,26]);
const baseCourses=[3.04,5.78,8.52,11.27] as const;
const glazingTones:readonly (readonly Ink[])[]=[
  ["smokeGlass","glass2","curtain","glass","glass3","curtain","glass"],
  ["glass3","curtain","glass","glass","smokeGlass","glass2","curtain"],
  ["glass","glass2","curtain","glass3","curtain","skyGlass","glass2"],
  ["glass2","curtain","glass","glass3","curtain","glass","smokeGlass"],
];

/** The third-storey aprons and glazing frame a genuine peach recess. On the lower
 * gallery, the opening is just wide enough to clear the attached high white bay. */
function intervals(s:Run,floor:number):readonly (readonly [number,number])[]{
  const open=floor===0?1.13:floor===1?s.notch/2:0;
  if(!open)return [[s.right,s.left]];
  return [[s.right,s.bay-open],[s.bay+open,s.left]];
}
function paint(w:ReviewedWall,kind:"end"|"centre"){
  field(w,"southCourtPigment",kind==="centre"?"kondratovoFivePeach":"chalk",0,w.length,3.22,w.h-.045,.030);
  // Lower warm plaster is a vertical paint line, not a row of exposed dark bricks.
  w.rect("southTerracottaSock","paintedPlinth","salmonPanel",.010,w.length-.010,.043,3.22,.034);
  if(kind==="end")
    field(w,"southWarmReturnCrown","kondratovoFivePeach",0,w.length,w.h-1.42,w.h-.045,.036);
}

/** Only the visible south wall faces; returning undefined leaves previously reviewed
 * north and west walls to their existing treatments. No threshold is registered here. */
export function eastOneSouthWall(w:ReviewedWall):number|undefined{
  const s=runs.find(s=>s.edge===w.edgeIndex),p=joints[w.edgeIndex],end=whiteEnds.has(w.edgeIndex);
  if(!s&&!p&&!end&&!reddishReturns.has(w.edgeIndex))return;
  paint(w,end?"end":"centre");
  if(w.edgeIndex===31||w.edgeIndex===83){
    let n=0;
    for(const [i,y] of [2.28,4.96,7.69,10.43,13.03].entries())
      n+=bank(w,{id:"southEndLight."+i,centre:w.length*.52,centreY:y,width:1.04,height:1.28,panes:2});
    return n;
  }
  if(p){
    let n=0;
    for(const [i,y] of [2.32,5.02,7.75,10.49,13.14].entries()){
      for(const [j,u] of p.entries())n+=bank(w,{id:"southJointLight."+i+"."+j,centre:u,centreY:y,width:.96,height:1.11,panes:2});
      if(w.lod!=="far")w.rect("southPanelBed."+i,"panelJoint","sill",.015,w.length-.015,y-.89,y-.86,.036);
    }
    return n;
  }
  if(!s)return 0;
  const h=w.h;
  w.rect("southCoping","galleryFlashing","chalk",.02,w.length-.02,h-.115,h-.045,.142);
  let count=0;
  // Ground rooms and rust-colored central recesses remain recessed behind the glazed
  // gallery plane; nearer LODs show their two-light frames and different offsets.
  const roomCentres=[2.6,6.9,s.bay-2.70,s.bay+2.72,w.length-2.36]
    .filter((u,i,a)=>u>1.3&&u<w.length-1.3&&a.slice(0,i).every(v=>Math.abs(u-v)>1.77));
  for(const [i,u] of roomCentres.entries()){
    if(w.lod==="far"&&i%2===1)continue;
    count+=bank(w,{id:"southGroundLight."+i,centre:u,centreY:2.27,width:1.42,height:1.16,panes:2});
  }
  for(const side of [-1,1])count+=bank(w,{id:"southRecessLight."+side,centre:s.bay+side*1.03,centreY:7.02,width:1.20,height:1.17,panes:2});
  if(w.lod==="far"){
    for(const [i,y] of baseCourses.entries())for(const [j,[lo,hi]] of intervals(s,i).entries()){
      const id="southGalleryFar."+i+"."+j;
      w.rect(id+".apron","loggiaApron","chalk",lo,hi,y,y+.78,.077);
      w.rect(id+".ribbon","glazedLoggia","skyGlass",lo,hi,y+.78,y+2.18,.080);
      w.rect(id+".top","windowFrame","chalk",lo,hi,y+2.18,y+2.29,.082);
      count++;
    }
    w.rect("southBayFar","attachedOriel","chalk",s.bay-.64,s.bay+.64,.03,6.22,.106);
    w.rect("southBayFarLight","windowPane","smokeGlass",s.bay-.37,s.bay+.37,4.50,5.62,.111);
  }else count+=baseCourses.reduce((n,_,i)=>n+intervals(s,i).length,0);
  return count;
}

/** The courtyard capture sequence (1408446095, 1408447640, 1408448839, 1408452078
 * and 1408453736) shows actual bowed white return panels, a cabin-like central
 * windowed bay and exposed masonry in the open wings. A single flat rectangle
 * would erase their depth. Emit grounded precast floors, chamfered returns and
 * window strips at their own plane. */
export function drawEastOneSouthStock(d:Survey,ring:readonly XZ[],offset:XZ){
  if(d.lod==="far")return; // Preserve four silhouettes using the wall ribbons; no thin facings.
  const projection=(edge:number)=>{
    const a=ring[edge]!,b=ring[(edge+1)%ring.length]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const t:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[-t[1],t[0]];
    const at=(u:number,y:number,v:number):XYZ=>[a[0]-offset[0]+t[0]*u+n[0]*v,y,a[1]-offset[1]+t[1]*u+n[1]*v];
    return {t,n,at,len};
  };
  for(const s of runs){
    const pre="kondratovo.105867642.105867642.southGallery."+s.edge+".";
    const {at,t,n,len}=projection(s.edge),out:XYZ=[n[0],0,n[1]];
    const frontal=(id:string,part:string,ink:Ink,l:number,r:number,y0:number,y1:number,z:number)=>
      d.quad(pre+id,part,ink,at(l,y0,z),at(r,y0,z),at(r,y1,z),at(l,y1,z),out);
    const solid=(id:string,part:string,ink:Ink,u:number,y:number,sx:number,sy:number,dep:number)=>
      d.box(pre+id,part,ink,at(u,y,dep/2),t,n,sx,sy,dep);
    for(const [floor,y] of baseCourses.entries())for(const [side,[a,b]] of intervals(s,floor).entries()){
      const id="course."+floor+"."+side,turn=s.returnM,depth=s.depth+(floor===3?-.034:0);
      // The centre splits at floor 3 have a smaller chamfer than the two exterior ends.
      const leftTurn=a===s.right?turn:.24,rightTurn=b===s.left?turn:.24;
      const trace:readonly (readonly [u:number,z:number])[]=d.lod==="near"?[
        [a,.006],[a+leftTurn*.20,depth*.49],[a+leftTurn*.58,depth*.86],[a+leftTurn,depth],
        [b-rightTurn,depth],[b-rightTurn*.58,depth*.86],[b-rightTurn*.20,depth*.49],[b,.006],
      ]:[[a,.006],[a+leftTurn,depth],[b-rightTurn,depth],[b,.006]];
      const facet=(j:number,tag:string,part:string,ink:Ink,q0:number,q1:number,low:number,high:number,extra=0)=>{
        const [l,lz]=trace[j]!,[r,rz]=trace[j+1]!;
        const p=(u:number,h:number)=>at(l+(r-l)*u,h,lz+(rz-lz)*u+extra);
        d.quad(pre+id+"."+tag,part,ink,p(q0,low),p(q1,low),p(q1,high),p(q0,high),out);
      };
      for(let j=0;j<trace.length-1;j++){
        facet(j,"apron."+j,"loggiaApron","chalk",0,1,y,y+.74);
        facet(j,"bar."+j,"windowFrame","frame",0,1,y+.74,y+2.16);
        facet(j,"upper."+j,"galleryBeam","chalk",0,1,y+2.16,y+2.28);
        const length=trace[j+1]![0]-trace[j]![0];
        const panes=Math.max(1,Math.round(length/(d.lod==="near"?.80:1.45)));
        const inset=(d.lod==="near"?.020:.022)/Math.max(.13,length/panes);
        const palette=glazingTones[s.palette]!;
        for(let kth=0;kth<panes;kth++){
          // Glazing was changed unit by unit, not pane by pane. Give neighboring
          // panes one tint; the two photographed white infill groups stay opaque.
          const cluster=Math.floor(kth/(d.lod==="near"?4:2));
          const index=(3*floor+side+j+cluster)%palette.length;
          const centreFacet=j===Math.floor((trace.length-1)/2);
          const infill=centreFacet&&s.edge===3&&floor===2&&cluster===2;
          const upperPaint=centreFacet&&s.edge===19&&floor===2&&cluster===1;
          const filled=infill||upperPaint;
          facet(j,"glass."+j+"."+kth,filled?"opaqueGalleryInfill":"windowPane",filled?"chalk":palette[index]!,
            (kth+inset)/panes,(kth+1-inset)/panes,y+.797,y+2.113,.011);
        }
      }
      // The source wall itself closes the back. The lower and upper caps cover the
      // prism from the wall to its curved glazed edge, and do not enter the courtyard.
      for(let j=1;j<trace.length-1;j++){
        const [o,oz]=trace[0]!, [l,lz]=trace[j]!,[r,rz]=trace[j+1]!;
        d.tri(pre+id+".soffit","galleryFloor","sill",at(o,y,oz),at(l,y,lz),at(r,y,rz),[0,-1,0]);
        d.tri(pre+id+".coping","galleryCoping","chalk",at(o,y+2.28,oz),at(l,y+2.28,lz),at(r,y+2.28,rz),[0,1,0]);
      }
    }
    const u=s.bay,front=1.02,w=.66,cap=6.01,peak=6.31;
    // The white vertical bay is visible from outside. This is a fixed architectural
    // recess and ground-connected piers, not an assertion of a second entry system.
    for(const [i,sign] of [-1,1].entries()){
      solid("centrePier."+i,"orielPier","chalk",u+sign*(w-.094),cap/2,.188,cap,front);
      solid("lowerSideWing."+i,"orielSidePanel","chalk",u+sign*.94,2.88,.64,3.04,.67);
      frontal("wingLight."+i,"orielVent","smokeGlass",u+sign*.94-.205,u+sign*.94+.205,3.67,4.19,.686);
      if(d.lod==="near")for(const [rank,y] of [3.06,3.26,3.46].entries())
        frontal("shadowJoint."+i+"."+rank,"panelJoint","sill",u+sign*.94-.235,u+sign*.94+.235,y,y+.05,.69);
    }
    frontal("baseFill","orielPlinth","chalk",u-w,u+w,.0,.61,front);
    frontal("lowerLight","orielWindow","smokeGlass",u-w+.188,u+w-.188,1.14,2.96,front+.011);
    solid("centreSpandrel","orielSpandrel","chalk",u,3.69,1.29,1.43,front);
    frontal("upperLight","orielWindow","glass2",u-w+.17,u+w-.17,4.52,5.81,front+.011);
    d.tri(pre+"centreGable","orielCap","chalk",at(u-w,cap,front),at(u+w,cap,front),at(u,peak,front),out);
    for(const [i,sign] of [-1,1].entries())d.quad(pre+"centreCap."+i,"orielRoof","sill",at(u+sign*w,cap,0),at(u+sign*w,cap,front+.05),at(u,peak,front+.05),at(u,peak,0),[0,1,0]);
    if(d.lod==="near"){
      // Shallow prefabricated lintels above the highest loggia. Vary the exposed
      // profile, not the plan or load-bearing parapet; the offset yields real shadows.
      for(let k=0;k<8;k++){
        const u=.88+k*(len-1.76)/8 + (k%3===0?.14:0), y=14.44+(.06*(k%2));
        solid("crownLip."+k,"parapetRelief","kondratovoFivePeach",u+.52,y-.052,1.04,.105,.139);
        d.quad(pre+"crownAngled."+k,"parapetRelief","salmonPanel",
          at(u+1.03,y,.074),at(u+1.13,y,.074),at(u+1.39,y-.71,.074),at(u+1.29,y-.71,.074),out);
      }
    }
  }
}
