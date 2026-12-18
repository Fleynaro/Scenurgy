import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import {sourcePoint} from "../../../coords";
import source from "./east-five.json";

export const fivePart="105875239";
const ring=source.parts[0]!.rings[0]!.map(([x,z])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!));
const x=ring.map(p=>p[0]),z=ring.map(p=>p[1]);
const cardOrigin:XZ=[(Math.max(...x)+Math.min(...x))/2,(Math.max(...z)+Math.min(...z))/2];
function bounds(e:number){
  const [a,b]=[ring[e]!,ring[(e+1)%ring.length]!],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const t:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[-t[1],t[0]];
  return {a,t,n,l};
}
export const fiveDoors=new Map(source.doors.map(d=>{
  const {a,t}=bounds(d.edge),q=sourcePoint(source.anchorTile[1]!,d.point[0]!/source.units,d.point[1]!/source.units,source.anchorTile[0]!);
  return [d.edge,(q[0]-a[0])*t[0]+(q[1]-a[1])*t[1]] as const;
}));
export const fiveCourses=[2.19,4.79,7.38,9.96,12.54] as const;
export const fiveLongEdges=[52,87] as const;
/** Public sections where the repeated white crown molding is attested.
 * This is a material profile attached to a face, not another roof mesh. */
export const fiveFriezeEdges=[8,10,12,14,18,20,22,24,26,28,31,33,35,37,39,41,43,45,47,48,52,
 58,60,62,64,66,68,70,72,74,76,79,81,83,87,91,93,95,97,99,101] as const;
const stock=["glass","glass3","smokeGlass","glass","curtain","glass3"] as const;

export function drawFiveObservedRelief(d:Survey,centered=false){
  const [ox,oz]=centered?cardOrigin:[0,0],stem="kondratovo.105875239.arch";
  for(const e of fiveLongEdges){
    const {a,t,n,l}=bounds(e),normal:XYZ=[n[0],0,n[1]],curves=d.lod==="near"?4:2;
    const at=(u:number,y:number,dep:number):XYZ=>[a[0]-ox+t[0]*u+n[0]*dep,y,a[1]-oz+t[1]*u+n[1]*dep];
    for(let i=1;i<fiveCourses.length;i++){
      const y=fiveCourses[i]!,low=y-1.42,sill=y-.59,cap=y+.77,
        left=e===87&&i<=2?l*.46:.47,right=l-.34,radius=.55,dep=e===52?.78:.87;
      const mark=stem+".wall"+e+".gallery"+i;
      if(d.lod==="far"){
        d.quad(mark+".apron","loggiaApron","chalk",at(left,low,.11),at(right,low,.11),at(right,sill,.11),at(left,sill,.11),normal);
        d.quad(mark+".rail","windowPane",i===4&&e===52?"smokeGlass":"glass",at(left,sill,.11),at(right,sill,.11),at(right,cap-.045,.11),at(left,cap-.045,.11),normal);
        continue;
      }
      // The board rather than the original facade has the rounded visible
      // return. Extrude around a traced plan edge with solid horizontal caps.
      const border:XZ[]=[];
      for(let j=0;j<=curves;j++){
        const th=(Math.PI*.5)*j/curves;
        border.push([left+radius*(1-Math.cos(th)),dep-radius+radius*Math.sin(th)]);
      }
      const padded=(right-left)-2*radius,count=Math.max(2,Math.round(padded/(d.lod==="near"?.80:1.75)));
      for(let j=1;j<=count;j++)border.push([left+radius+padded*j/count,dep]);
      for(let j=1;j<=curves;j++){
        const th=(Math.PI*.5)*j/curves;
        border.push([right-radius+radius*Math.sin(th),dep-radius+radius*Math.cos(th)]);
      }
      border.unshift([left,0]);border.push([right,0]);
      const centroid:XZ=[(left+right)*.5,dep*.45];
      for(const [j,pt] of border.entries()){
        const next=border[(j+1)%border.length]!;
        d.tri(mark+".soffit","loggiaSoffit","sill",at(centroid[0],low,centroid[1]),at(pt[0],low,pt[1]),at(next[0],low,next[1]),[0,-1,0]);
        d.tri(mark+".coping","loggiaCoping","sill",at(centroid[0],cap,centroid[1]),at(pt[0],cap,pt[1]),at(next[0],cap,next[1]),[0,1,0]);
        if(j===border.length-1)continue; // Rear face is the original shell.
        const du=next[0]-pt[0],dd=next[1]-pt[1],w=Math.hypot(du,dd);
        if(w<.001)continue;
        const out:XYZ=[(du*n[0]-dd*t[0])/w,0,(du*n[1]-dd*t[1])/w];
        const p=(s:number,h:number,inset=0):XYZ=>at(pt[0]+s*du-inset*dd/w,h,pt[1]+s*dd+inset*du/w);
        const glaze=j>0&&j<border.length-2,frame=i===4&&e===52&&j>border.length*.50?"umber":"frame";
        d.quad(mark+".apron","loggiaApron","chalk",p(0,low),p(1,low),p(1,sill),p(0,sill),out);
        d.quad(mark+".sash","continuousLoggiaFrame",frame,p(0,sill),p(1,sill),p(1,cap),p(0,cap),out);
        if(glaze){
          const c=Math.min(.27,.036/w),ink=stock[(j+(i===2?3:i*2))%stock.length]!;
          d.quad(mark+".pane."+j,"windowPane",ink,p(c,sill+.065,.009),p(1-c,sill+.065,.009),p(1-c,cap-.061,.009),p(c,cap-.061,.009),out);
        }
      }
    }
  }
  if(d.lod==="far")return;
  for(const e of fiveFriezeEdges){
    const {a,t,n,l}=bounds(e);
    const normal:XYZ=[n[0],0,n[1]];
    const p=(u:number,y:number,dep:number):XYZ=>[a[0]-ox+u*t[0]+dep*n[0],y,a[1]-oz+u*t[1]+dep*n[1]];
    function joint(tag:string,from:XZ,to:XZ){
      const x=to[0]-from[0],y=to[1]-from[1],len=Math.hypot(x,y),wide=.054;
      const xx=-y*wide/len,yy=x*wide/len;
      d.quad(tag,"precastAtticRelief","baseGray",p(from[0]-xx,from[1]-yy,.036),p(to[0]-xx,to[1]-yy,.036),
        p(to[0]+xx,to[1]+yy,.036),p(from[0]+xx,from[1]+yy,.036),normal);
      if(d.lod==="near")d.quad(tag+".return","precastAtticReliefEdge","sill",
        p(from[0]+xx,from[1]+yy,.037),p(to[0]+xx,to[1]+yy,.037),
        p(to[0]+xx,to[1]+yy,.018),p(from[0]+xx,from[1]+yy,.018),[0,1,0]);
    }
    const repeats=Math.max(1,Math.round(l/3.2)),width=l/repeats;
    for(let i=0;i<repeats;i++){
      const u=i*width,mark=stem+".wall"+e+".crown"+i;
      const a:XZ=[u+.14*width,13.68],b:XZ=[u+.37*width,13.68];
      const c:XZ=[u+.55*width,14.47],q:XZ=[u+.83*width,14.47];
      joint(mark+".drop",a,b);joint(mark+".diagonal",b,c);joint(mark+".header",c,q);
      if(d.lod==="near")joint(mark+".slot",[u+.26*width,14.20],[u+.26*width,14.71]);
    }
  }
}
