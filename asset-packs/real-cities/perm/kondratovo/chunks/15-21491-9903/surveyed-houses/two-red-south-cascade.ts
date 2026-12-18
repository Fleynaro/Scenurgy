import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall} from "../../../construction/surveyed-house";

type Stack={u:number;w:number;depth:number;round:number;opened:readonly number[]};
type Face={red:number;rooms:readonly number[];redPiers:readonly (readonly [number,number,number])[];stacks:readonly Stack[]};
const facade:Readonly<Partial<Record<number,Face>>>={
  107:{red:5.63,rooms:[1.67,4.24,7.28,9.79],redPiers:[[1.03,4.57,7.87],[8.65,11.25,8.17]],
    stacks:[{u:12.45,w:3.26,depth:.54,round:.42,opened:[0,2]}]},
  109:{red:5.52,rooms:[2.50],redPiers:[],stacks:[]},
  111:{red:5.82,rooms:[5.62,8.54,11.69,14.82],redPiers:[[4.55,7.04,8.57],[13.74,16.76,8.59]],
    stacks:[{u:2.17,w:4.03,depth:.57,round:.46,opened:[1]},
      {u:18.78,w:4.13,depth:.72,round:.59,opened:[0,2]}]},
  113:{red:5.45,rooms:[1.93],redPiers:[],stacks:[]},
  115:{red:5.36,rooms:[1.78,7.53,9.81],redPiers:[[6.45,8.36,8.05]],
    stacks:[{u:4.51,w:3.44,depth:.32,round:.20,opened:[]}]},
  116:{red:5.42,rooms:[],redPiers:[[.10,4.07,13.50]],stacks:[]},
};
const yRows=[2.09,4.86,7.53,10.36,13.00] as const;
const floorBase=[3.04,5.82,8.57,11.34] as const;
/** Multiple visible west/south walls of nº2, all keyed to fixed source edges.
 * The painted boundary follows the observed wall and panel rhythm instead of
 * creating a material/pigment transition at arbitrary fractions of the owner. */
export function twoSouthWall(w:ReviewedWall):number|undefined{
  const face=facade[w.edgeIndex];if(!face)return;
  const L=w.length,h=w.h;
  field(w,"upperWhiteMasonry","chalk",0,L,w.plinth,h,.027);
  field(w,"warmRedLowerField","salmonPanel",0,L,w.plinth,face.red,.042);
  for(const [i,[a,b,y]] of face.redPiers.entries())
    field(w,"higherRedPiers."+i,"salmonPanel",a,b,face.red-.014,y,.045);
  w.rect("southPaintedPlinth","plinth","salmonPanel",0,L,.035,w.plinth+.025,.043);
  w.rect("southBasementReveal","basementTrim","darkBrick",0,L,.022,.253,.057);
  field(w,"concreteRoofSeam","frame",0,L,h-.18,h-.044,.09);
  if(w.lod!=="far"){
    w.rect("southLowerPanelCap","precastSill","salmonPanel",0,L,w.plinth-.105,w.plinth+.015,.131);
    for(const [j,y] of [2.91,5.67,8.39,11.19].entries())
      w.rect("southHorizontalJoint."+j,"precastJoint","sill",.01,L-.01,y,y+.026,.051);
    if(w.edgeIndex===116)
      w.rect("southGableJoint","precastJoint","sill",4.06,4.10,.305,14.25,.049);
  }
  let n=0;
  for(const [i,u] of face.rooms.entries())for(const [r,y] of yRows.entries())
    n+=bank(w,{id:"southSetRoom."+i+"."+r,centre:u,centreY:y,width:r===4&&w.edgeIndex===109?1.12:1.28,height:1.18,panes:w.lod==="far"?1:2});
  for(const [i,stack] of face.stacks.entries()){
    n+=bank(w,{id:"southUnderBank."+i,centre:stack.u,centreY:2.12,width:1.60,height:1.21,panes:2});
    for(const [j,y] of floorBase.entries()){
      const a=stack.u-stack.w/2,b=stack.u+stack.w/2,open=stack.opened.includes(j),id="southBank."+i+"."+j;
      if(w.lod==="far"){
        w.rect(id+".cap","loggiaApron","chalk",a,b,y,y+.73,.072);
        w.rect(id+".pane",open?"openLoggiaRecess":"glassPane",open?"shopCharcoal":"skyGlass",a+.04,b-.04,y+.73,y+2.10,.077);
        w.rect(id+".top","loggiaBelt","chalk",a,b,y+2.10,y+2.23,.083);
      }else if(open){
        // Unlike the closed bays this back wall is not at the projecting
        // fascia. The dark lintel and two recessed lights can be read in oblique view.
        w.rect(id+".recess","openLoggiaRecess","seamConcrete",a+.04,b-.04,y+.72,y+2.11,.064);
        w.rect(id+".head","recessedLoggiaLintel","shopCharcoal",a+.08,b-.08,y+1.89,y+2.107,.073);
        const mid=(a+b)*.5;
        w.rect(id+".interiorSash.0","recessedLoggiaWindow","glass2",a+.47,mid-.08,y+1.03,y+1.89,.075);
        w.rect(id+".interiorSash.1","recessedLoggiaWindow","smokeGlass",mid+.08,b-.54,y+1.03,y+1.89,.075);
      }
      n++;
    }
  }
  return n;
}
type Wall = ReturnType<typeof wall>;
function wall(plan:readonly XZ[],e:number,origin:XZ){
 const p=plan[e]!,q=plan[(e+1)%plan.length]!,l=Math.hypot(q[0]-p[0],q[1]-p[1]),tx=(q[0]-p[0])/l,tz=(q[1]-p[1])/l;
 return {l,normal:[-tz,0,tx] as XYZ,at:(u:number,h:number,n:number):XYZ=>[p[0]-origin[0]+u*tx-n*tz,h,p[1]-origin[1]+u*tz+n*tx]};
}
function casing(d:Survey,w:Wall,s:Stack,key:string,index:number){
  const u=s.u-s.w/2,v=s.u+s.w/2,c=s.round,z=s.depth,near=d.lod==="near";
  // Stagger the corner offsets to follow the rounded returns without changing
  // any of the geodata walls behind them.
  const path:readonly (readonly [number,number])[]=near?[[u,-.01],[u+c*.23,z*.52],[u+c*.63,z*.85],[u+c,z],
    [v-c,z],[v-c*.65,z*.84],[v-c*.22,z*.45],[v,-.01]]:
    [[u,-.01],[u+c,z],[v-c,z],[v,-.01]];
  const normal=w.normal;
  for(const [j,base] of floorBase.entries()){
    const top=base+2.22,open=s.opened.includes(j),id=key+"."+j+".";
    for(let i=0;i<path.length-1;i++){
      const [a,ad]=path[i]!,[b,bd]=path[i+1]!;
      const p=(t:number,y:number,d=0)=>w.at(a+t*(b-a),y,ad+t*(bd-ad)+d);
      const quad=(tag:string,part:string,ink:Ink,f:number,t:number,y:number,h:number,z=0)=>
        d.quad(id+tag,part,ink,p(f,y,z),p(t,y,z),p(t,h,z),p(f,h,z),normal);
      quad("apron."+i,"roundedLoggiaApron","chalk",0,1,base,base+.69);
      quad("cap."+i,"roundedLoggiaCap","chalk",0,1,top-.12,top);
      if(!open){
        quad("frame."+i,"roundedLoggiaFrame","frame",0,1,base+.69,top-.12);
        const pieces=Math.max(1,Math.round((b-a)/(near?.61:.93)));
        const shades:readonly Ink[]=["smokeGlass","glass","glass3","curtain","glass2"];
        for(let k=0;k<pieces;k++)
          quad("glass."+i+"."+k,"loggiaWindow",shades[(k+i+j+index)%shades.length]!,
            (k+.047)/pieces,(k+.953)/pieces,base+.76,top-.182,.010);
      }else if(near){
        quad("openLip."+i,"openLoggiaGuardCap","sill",0,1,base+.685,base+.725,.016);
      }
    }
    // Close the projecting fascia at its genuine building plane, including
    // the underside of an open loggia. This is not a floating front sheet.
    for(let i=1;i<path.length-1;i++){
      const points=[path[0]!,path[i]!,path[i+1]!] as const;
      const vert=(k:0|1|2,y:number)=>w.at(points[k][0],y,points[k][1]);
      d.tri(id+"underside","loggiaSoffit","sill",vert(0,base),vert(1,base),vert(2,base),[0,-1,0]);
      d.tri(id+"upperSlab","loggiaCoping","chalk",vert(0,top),vert(1,top),vert(2,top),[0,1,0]);
      if(open)d.tri(id+"openFloor","openLoggiaFloor","sill",vert(0,base+.684),vert(1,base+.684),vert(2,base+.684),[0,1,0]);
    }
  }
}
const roofRail:ReadonlyArray<readonly [number,number,number]>=[[107,.28,13.06],[111,.72,20.34],[115,.20,10.15],[116,.26,6.12]];
export function drawTwoSouthStock(d:Survey,plan:readonly XZ[],origin:XZ){
 if(d.lod==="far")return;
 for(const [edge,face] of Object.entries(facade)){
  if(!face)continue;
  const w=wall(plan,Number(edge),origin);
  for(const [i,stack] of face.stacks.entries())casing(d,w,stack,"kondratovo.105885168.southCascade."+edge+".stack."+i,i);
 }
 for(const [edge,a,b] of roofRail){
  const w=wall(plan,edge,origin),stem="kondratovo.105885168.southRoofRail."+edge+".",p=(u:number,y:number)=>w.at(u,y,-.28);
  const N=Math.ceil((b-a)/(d.lod==="near"?1.83:2.76)),railSides=d.lod==="near"?6:4;
  for(const [i,h] of (d.lod==="near"?[15.33,15.64]:[15.64]).entries())
    d.rod(stem+"tube."+i,"roofSafetyRail","zinc",p(a,h),p(b,h),.017,.017,railSides);
  for(let i=0;i<=N;i++){
    const u=a+(b-a)*i/N;
    d.rod(stem+"post."+i,"roofSafetyRailPost","zinc",p(u,14.978),p(u,15.66),.022,.022,railSides);
  }
 }
}
