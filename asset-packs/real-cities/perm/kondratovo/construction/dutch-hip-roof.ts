import type {Ink,Survey,XZ,XYZ} from "../../../construction/observed-model";
import type {GableRoof} from "./gable-roof";

type Plane=(p:XZ)=>number;
const eps=1e-7;
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Clip one plan polygon to a half plane before projecting it upward.
 * Splitting the actual archived triangles prevents interpolation across a
 * four-slope roof ridge from changing the original roof outline. */
function clip(poly:readonly XZ[],inside:Plane){
  const out:XZ[]=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i]!,b=poly[(i+1)%poly.length]!,x=inside(a),y=inside(b);
    if(x>=-eps)out.push(a);
    if(x*y < -eps*eps)out.push(blend(a,b,x/(x-y)));
  }
  return out;
}

export function dutchHipProfile(profile:GableRoof,outline:readonly XZ[],id:string,draw:Survey){
  const hip=profile.dutchHip;
  if(!hip||new Set(profile.stationIds).size<2||profile.ridgeM<=profile.eaveM)throw Error("Unconfirmed hip geometry "+id);
  const n=profile.across,t=[-n[1],n[0]] as const;
  if(Math.abs(Math.hypot(...n)-1)>.001)throw Error("Invalid registered roof frame");
  const dot=(u:XZ,p:XZ)=>u[0]*p[0]+u[1]*p[1],u=(p:XZ)=>dot(n,p),v=(p:XZ)=>dot(t,p);
  const loU=Math.min(...outline.map(u)),hiU=Math.max(...outline.map(u));
  const loV=Math.min(...outline.map(v)),hiV=Math.max(...outline.map(v));
  const halfU=(hiU-loU)*.5,halfV=(hiV-loV)*.5;
  const loft=profile.loft,roofPeak=loft?.lowerRidgeM??profile.ridgeM;
  const run=Math.min(hip.runM,halfV*.94),rise=roofPeak-profile.eaveM,br=hip.upperBreakM;
  if(rise<=0||loft&&(br!==undefined||loft.eaveM<=roofPeak||loft.eaveM>=profile.ridgeM))throw Error("Invalid loft section "+id);
  const form=br===undefined?"hipRoof":"dutchHipRoof";
  if(halfU<.2||run<.2||br!==undefined&&(br<.2||br>=run))throw Error("Invalid hip roof span");
  const wallEnd=hip.at==="northward";
  const ridgeSplit=(p:XZ)=>br===undefined?-1:(wallEnd?hiV-v(p):v(p)-loV)-br;
  const left=(p:XZ)=>(u(p)-loU)/halfU, right=(p:XZ)=>(hiU-u(p))/halfU;
  const rear=(p:XZ)=>(wallEnd?v(p)-loV:hiV-v(p))/run;
  const front=(p:XZ)=>(wallEnd?hiV-v(p):v(p)-loV)/run;
  const full=[left,right,rear,front] as const, upper=[left,right,rear] as const;
  const h=(level:number)=>profile.eaveM+Math.max(0,Math.min(1,level))*rise;
  const point=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
  const cap=(p:XZ,isUpper:boolean):XYZ=>point(p,h(Math.min(...(isUpper?upper:full).map(fn=>fn(p)))));
  const facade=profile.dutchFrontage;
  if(facade&&br===undefined)throw Error("A visible upper gable needs a registered break "+id);
  const corrugation=profile.standingSeams??facade?.standingSeams;
  if(corrugation&&!(corrugation.pitchM>.24&&corrugation.halfWidthM>.006&&
       corrugation.halfWidthM<corrugation.pitchM*.11&&corrugation.riseM>.002&&corrugation.riseM<.041))
    throw Error("Invalid standing seam measurements "+id);
  function roofStock(face:readonly XZ[],plane:Plane){
    if(!corrugation||draw.lod==="far"||face.length<3)return;
    const du=Math.abs(plane(n)-plane([0,0])),dv=Math.abs(plane(t)-plane([0,0]));
    // Seam lines run downhill on each clipped plane. Their transverse
    // coordinates belong to this roof, not the current chunk or triangle.
    const cross=du>dv?v:u, origin=(du>dv?loV:loU)+corrugation.pitchM*.32;
    const range=face.map(cross),lo=Math.min(...range),hi=Math.max(...range);
    const stride=corrugation.pitchM*(draw.lod==="near"?1:2),half=corrugation.halfWidthM,rise=corrugation.riseM;
    for(let i=Math.ceil((lo-origin-half)/stride);i<=Math.floor((hi-origin+half)/stride);i++){
      const seam=origin+i*stride,inside=clip(clip(face,p=>cross(p)-seam+half),p=>seam+half-cross(p));
      // Two triangular rises have a true line of contact with the roof.
      // Lifting a rectangle above the roof plane would leave an open gap.
      for(const sign of [-1,1]){
        const sheet=clip(inside,p=>sign*(cross(p)-seam)),verts=sheet.map(p=>point(p,
          h(plane(p))+rise*Math.max(0,1-Math.abs(cross(p)-seam)/half)));
        for(let j=2;j<verts.length;j++)draw.tri(id+".standingSeam","standingMetalSeam",corrugation.metal,
            verts[0]!,verts[j-1]!,verts[j]!,[0,1,0]);
      }
    }
  }
  function section(poly:readonly XZ[],planes:readonly Plane[]){
    for(const [j,plane] of planes.entries()){
      let face=poly;
      for(const [k,other] of planes.entries())if(k!==j)face=clip(face,p=>other(p)-plane(p));
      const v=face.map(p=>point(p,h(plane(p))));
      roofStock(face,plane);
      for(let i=2;i<v.length;i++)draw.tri(id+".roof",form,profile.material,v[0]!,v[i-1]!,v[i]!,[0,1,0]);
    }
  }
  function breakpoints(a:XZ,b:XZ,planes:readonly Plane[]){
    const out=[0,1];
    for(let i=0;i<planes.length;i++)for(let j=i+1;j<planes.length;j++){
      const f=planes[i]!,g=planes[j]!,x=f(a)-g(a),y=f(b)-g(b);
      if(x*y<-eps*eps)out.push(x/(x-y));
    }
    return out.sort((x,y)=>x-y).filter((x,i,ts)=>i===0||x-ts[i-1]!>eps);
  }
  function slope(tri:readonly XZ[]){
    if(br===undefined){section(tri,full);return;}
    section(clip(tri,p=>-ridgeSplit(p)),full);
    section(clip(tri,ridgeSplit),upper);
    // The upper gable is the closure of the real step at the break line.
    // Consecutive spans are assembled from the source triangulation; we do
    // not put a free-floating triangular decorative board above the metal.
    const ends:XZ[]=[];
    for(let i=0;i<tri.length;i++){
      const a=tri[i]!,b=tri[(i+1)%tri.length]!,x=ridgeSplit(a),y=ridgeSplit(b);
      if(Math.abs(x)<eps)ends.push(a);
      else if(x*y<-eps*eps)ends.push(blend(a,b,x/(x-y)));
    }
    if(ends.length!==2)return;
    const [a,b]=ends as [XZ,XZ], sign=wallEnd?1:-1;
    const normal:XYZ=[t[0]*sign,0,t[1]*sign];
    const points=breakpoints(a,b,full).map(k=>blend(a,b,k));
    for(let i=1;i<points.length;i++){
      const x=points[i-1]!,y=points[i]!;
      draw.quad(id+".shortGable","upperRoofGable",facade?.finish??"baseGray",cap(x,false),cap(y,false),cap(y,true),cap(x,true),normal);
    }
  }
  function wall(face:string,a:XZ,b:XZ,ink:Ink,normal:XYZ){
    const x=ridgeSplit(a),y=ridgeSplit(b);
    const sub=x*y<0?[a,blend(a,b,x/(x-y)),b]:[a,b];
    for(let i=1;i<sub.length;i++){
      const p=sub[i-1]!,q=sub[i]!,active=ridgeSplit(blend(p,q,.5))>0;
      const points=breakpoints(p,q,active?upper:full).map(k=>blend(p,q,k));
      for(let j=1;j<points.length;j++){
        const r=points[j-1]!,s=points[j]!;
        draw.quad(face,"hipEaveReturn",ink,point(r,profile.eaveM),point(s,profile.eaveM),cap(s,active),cap(r,active),normal);
      }
    }
  }
  if(loft){
    const uc=(loU+hiU)/2,half=loft.depthM/2,span=hiV-loV;
    const a=loV+span*loft.from,b=loV+span*loft.to;
    if(!(loft.from>0&&loft.to<1&&b-a>.5&&half>.25&&half<halfU*.55))throw Error("Invalid loft bounds "+id);
    // The loft is wholly inside the polygon, as verified by the owner tests.
    // Its four walls begin at their true intersections with the supporting hip.
    // There is no invented volume on the ground plan and no floating fascia.
    const uv=(u:number,v:number):XZ=>[n[0]*u+t[0]*v,n[1]*u+t[1]*v];
    const loftPoint=(u:number,v:number,y:number)=>point(uv(u,v),y), e=loft.eaveM,r=profile.ridgeM;
    for(const sign of [-1,1]){
      const s=uc+sign*half,aa=uv(s,a),bb=uv(s,b),front:XYZ=[n[0]*sign,0,n[1]*sign];
      const stops=breakpoints(aa,bb,full).map(k=>blend(aa,bb,k));
      for(let k=1;k<stops.length;k++){
        const p=stops[k-1]!,q=stops[k]!;
        draw.quad(id+".loft.wall","hipLoftWall",loft.finish,cap(p,false),cap(q,false),point(q,e),point(p,e),front);
      }
      draw.quad(id+".loft.cover","loftRoof",profile.material,loftPoint(s,a,e),loftPoint(s,b,e),
        loftPoint(uc,b,r),loftPoint(uc,a,r),[0,1,0]);
      if(loft.northGlass&&front[2]>.4){
        const k=s+.029*sign,mid=(a+b)/2;
        for(const j of [-1,1]){
          const c=mid+j*.29;
          draw.quad(id+".loft.glass","loftUpperGlazing","smokeGlass",loftPoint(k,c-.24,e-.62),
            loftPoint(k,c+.24,e-.62),loftPoint(k,c+.24,e-.18),loftPoint(k,c-.24,e-.18),front);
        }
      }
    }
    for(const [j,v] of [a,b].entries()){
      const x=uv(uc-half,v),y=uv(uc+half,v),sign=j===0?-1:1,normal:XYZ=[t[0]*sign,0,t[1]*sign];
      const stops=breakpoints(x,y,full).map(k=>blend(x,y,k));
      for(let k=1;k<stops.length;k++){
        const p=stops[k-1]!,q=stops[k]!;
        draw.quad(id+".loft.end","hipLoftEnd",loft.finish,cap(p,false),cap(q,false),point(q,e),point(p,e),normal);
      }
      draw.tri(id+".loft.end","hipLoftEnd",loft.finish,point(x,e),point(y,e),loftPoint(uc,v,r),normal);
    }
  }
  if(facade&&br!==undefined){
    const row=facade.panel, center=(loU+hiU)*.5+row.acrossOffsetM,radius=row.widthM*.5,
      y0=row.centreM-row.heightM*.5,y1=row.centreM+row.heightM*.5,
      side=wallEnd?1:-1,end=wallEnd?hiV-br:loV+br;
    const at=(s:number,lift=0):XZ=>[n[0]*s+t[0]*(end+lift*side),n[1]*s+t[1]*(end+lift*side)];
    const checks=[at(center-radius),at(center+radius)].map(p=>[cap(p,false)[1],cap(p,true)[1]]);
    if(!(row.widthM>.25&&row.heightM>.14)||checks.some(([lo,hi])=>lo===undefined||hi===undefined||lo+.06>y0||hi-.08<y1))
      throw Error("Observed panel is not supported by its photographed gable "+id);
    const front:XYZ=[t[0]*side,0,t[1]*side],x=center-radius,z=center+radius;
    const p=(u:number,y:number,d:number)=>point(at(u,d),y);
    const flat=(tag:string,ink:Ink,a:number,b:number,lo:number,hi:number,d:number)=>
      draw.quad(id+".upperHipPanel."+tag,"gablePanel",ink,p(a,lo,d),p(b,lo,d),p(b,hi,d),p(a,hi,d),front);
    flat("rim",row.surround,x,z,y0,y1,.016);
    flat("blackField",row.inset,x+.054,z-.054,y0+.051,y1-.049,.022);
    if(draw.lod!=="far")for(let i=1;i<=3;i++){
      const y=y0+.08+i*(y1-y0-.164)/4;
      flat("bar."+i,row.surround,x+.063,z-.063,y-.015,y+.015,.035);
    }
  }
  const stack=profile.roofStack;
  if(stack){
    const {acrossFraction:su,alongFraction:sv,widthM:width,lengthM:length,riseAboveRidgeM:riseOver}=stack;
    if(su<.2||su>.8||sv<.2||sv>.8||width<=0||length<=0||width>(hiU-loU)*.17||length>(hiV-loV)*.17||riseOver<=0)
      throw Error("Invalid visible roof stack "+id);
    const u=loU+(hiU-loU)*su,v=loV+(hiV-loV)*sv;
    const at=(x:number,y:number):XZ=>[n[0]*x+t[0]*y,n[1]*x+t[1]*y],c=at(u,v);
    const support=[-.5,.5].flatMap(k=>[-.5,.5].map(j=>at(u+width*k,v+length*j))).map(p=>cap(p,ridgeSplit(p)>0)[1]);
    const bottom=Math.min(...support)-.075,top=profile.ridgeM+riseOver;
    dbox(bottom,top);
    function dbox(y0:number,y1:number){
      draw.box(id+".roofStack","exteriorMasonryStack",stack!.finish,[c[0],(y0+y1)*.5,c[1]],n,t,width,y1-y0,length);
      if(draw.lod!=="far")draw.box(id+".stackCap","masonryStackCap","sill",[c[0],y1-.034,c[1]],n,t,width+.095,.067,length+.095);
    }
  }
  return {slope,wall};
}
