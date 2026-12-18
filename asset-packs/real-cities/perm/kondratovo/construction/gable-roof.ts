import type {Ink,Survey,XZ,XYZ} from "../../../construction/observed-model";

/** Local architectural reading, not a datum correction. same archive footing,
 * shallow eaves at its real boundary and a visible ridge above them. */
export interface GableRoof {
  readonly sourceHeightM:number;
  readonly eaveM:number;
  readonly ridgeM:number;
  readonly approximateRangeM:readonly [number,number];
  readonly across:XZ;
  readonly material:Ink;
  /** Four roof planes; an observed Dutch end is optional. */
  readonly dutchHip?:{readonly runM:number;readonly upperBreakM?:number;readonly at:"northward"|"southward"};
  /** Existing recipes default to their usual attic detail, but exterior
   * roof studies can explicitly keep the screened gable completely blank. */
  readonly atticLights?:boolean;
  /** One monotonic, pitched roof driven by the same measured across axis. */
  readonly oneSlope?:{readonly facing:Ink;readonly vergeM:number;readonly fascia:Ink};
  /** Optional physically attached roof sheet runs, including regular hips. */
  readonly standingSeams?:{readonly pitchM:number;readonly halfWidthM:number;readonly riseM:number;readonly metal:Ink};
  /** Photographed exterior feature set for the short raised gable only.
   * Values are local metres; no vent or decorative panel is inferred by default. */
  readonly dutchFrontage?:{
    readonly finish:Ink;
    readonly panel:{readonly widthM:number;readonly heightM:number;readonly centreM:number;
      readonly acrossOffsetM:number;readonly surround:Ink;readonly inset:Ink};
    readonly standingSeams?:{readonly pitchM:number;readonly halfWidthM:number;readonly riseM:number;readonly metal:Ink};
  };

  /** Two joined slopes divided by a pair of existing ring vertices.
   * The lower and upper peaks are visual, never a source datum edit. */
  readonly steppedGable?:{readonly divide:readonly [number,number];readonly tallSide:"north"|"south";
   readonly lowerRidgeM:number;readonly upperEaveM:number;readonly riserFinish:Ink};
  /** Photo-visible shallow lower pitch, inside the original outline. */
  readonly shoulder?:{readonly fraction:number;readonly heightM:number};
  /** A narrow observed roof lantern, not a whole extra building storey.
   * It rests on a lower hip and lies entirely within the source footprint. */
  readonly crossWing?:{readonly center:number;readonly halfWidthM:number;readonly mainHipRunM:number;
    readonly peakM:number;readonly roundedLight?:boolean};
  readonly loft?:{readonly lowerRidgeM:number;readonly eaveM:number;readonly depthM:number;
    readonly from:number;readonly to:number;readonly finish:Ink;readonly northGlass?:boolean};
  /** Visible plain rooftop silhouette. No internal flue or equipment. */
  readonly roofStack?:{readonly acrossFraction:number;readonly alongFraction:number;readonly widthM:number;
    readonly lengthM:number;readonly riseAboveRidgeM:number;readonly finish:Ink};
  readonly stationIds:readonly string[];
}
const mix=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function gableProfile(profile:GableRoof,shape:readonly XZ[],id:string,draw:Survey){
  if(new Set(profile.stationIds).size<2||profile.ridgeM<=profile.eaveM)throw Error("Unconfirmed roof geometry "+id);
  const direction=profile.across,magnitude=Math.hypot(...direction);
  if(magnitude<.999||magnitude>1.001)throw Error("Roof ridge normal must use unit metres");
  const axis=(p:XZ)=>p[0]*direction[0]+p[1]*direction[1];
  const vals=shape.map(axis),lo=Math.min(...vals),hi=Math.max(...vals),peak=(lo+hi)/2;
  const offset=(p:XZ)=>axis(p)-peak, half=(hi-lo)/2;
  if(half<.2)throw Error("Missing roof span "+id);
  const step=profile.shoulder;
  if(step&&(!(step.fraction>.03&&step.fraction<.56)||!(step.heightM>profile.eaveM&&step.heightM<profile.ridgeM)))
    throw Error("Invalid lower roof step "+id);
  const limit=step?half*(1-step.fraction):0;
  const raise=(p:XZ):XYZ=>{
    const d=Math.abs(offset(p));
    if(!step)return [p[0],profile.ridgeM-d/half*(profile.ridgeM-profile.eaveM),p[1]];
    const h=d>limit?profile.eaveM+(half-d)/(half-limit)*(step.heightM-profile.eaveM):
      profile.ridgeM-d/limit*(profile.ridgeM-step.heightM);
    return [p[0],h,p[1]];
  };
  const rise=(p:XZ):XYZ=>profile.oneSlope?[p[0],profile.eaveM+(axis(p)-lo)/(hi-lo)*(profile.ridgeM-profile.eaveM),p[1]]:raise(p);
  function split(poly:readonly XZ[],side:number,cut=0){
    const out:XZ[]=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i]!,b=poly[(i+1)%poly.length]!,x=offset(a)*side-cut,y=offset(b)*side-cut;
      if(x>=-.0001)out.push(a);
      if(x*y<0)out.push(mix(a,b,x/(x-y)));
    }return out;
  }
  /** The old triangulation covers the exact source boundary incl. any recess.
   * Split its triangles on the ridge before setting Y; straight interpolation
   * across the peak would otherwise remove whole areas of the gable roof. */
  function slope(points:readonly XZ[]){
    if(profile.oneSlope){
      const p=points.map(rise);
      for(let j=2;j<p.length;j++)draw.tri(id+".roof","monoShedRoof",profile.material,p[0]!,p[j-1]!,p[j]!,[0,1,0]);
      return;
    }
    for(const side of [-1,1]){
      const halves=split(points,side);
      const strips=step?[split(halves,side,limit),split(halves,-side,-limit)]:[halves];
      for(const strip of strips){
        const v=strip.map(raise);
        for(let i=2;i<v.length;i++)
          draw.tri(id+".roof","gableRoof",profile.material,v[0]!,v[i-1]!,v[i]!,[0,1,0]);
      }
    }
  }
  function wall(name:string,a:XZ,b:XZ,ink:Ink,normal:XYZ){
    if(profile.oneSlope){
      const shape=profile.oneSlope,r=shape.vergeM;
      if(r<0||r>.55)throw Error("Invalid measured mono roof edge "+id);
      draw.quad(name,"monoRoofClosure",shape.facing,[a[0],profile.eaveM,a[1]],[b[0],profile.eaveM,b[1]],rise(b),rise(a),normal);
      if(r>.025){
        const lift=(p:XZ,offset:number,dy:number)=>{
          const moved: XZ=[p[0]+normal[0]*offset,p[1]+normal[2]*offset],y=rise(moved)[1]+dy;
          return [moved[0],y,moved[1]] as const;
        };
        // Open sighted roof stock only, not a plan extrusion. Slight inner
        // overlap embeds the eave rather than leaving a visible detached strip.
        draw.quad(name+".shedVerge","shedMetalVerge",profile.material,lift(a,-.009,.013),lift(b,-.009,.013),
          lift(b,r,.013),lift(a,r,.013),[0,1,0]);
        draw.quad(name+".shedFascia","shedMetalFascia",shape.fascia,lift(a,r,-.08),lift(b,r,-.08),lift(b,r,.013),lift(a,r,.013),normal);
      }
      return;
    }

    const u=offset(a),v=offset(b),splitAt=u*v<0?u/(u-v):undefined;
    const cuts=step?[-limit,0,limit].flatMap(c=>(u-c)*(v-c)<0?[(u-c)/(u-v)]:[]):
      splitAt===undefined?[]:[splitAt];
    const points=[a,...cuts.sort((x,y)=>x-y).map(f=>mix(a,b,f)),b];
    for(let i=1;i<points.length;i++){
      const q=points[i-1]!,r=points[i]!;
      draw.quad(name,"gableWall",ink,[q[0],profile.eaveM,q[1]],[r[0],profile.eaveM,r[1]],
        raise(r),raise(q),normal);
    }
    // The two plain attic lights on the photographed gable are part of its
    // silhouette reading. Do not copy the adjacent fence or any identifying items.
    const edgeLen=Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(profile.atticLights!==false&&splitAt!==undefined&&edgeLen>5.5&&Math.abs(normal[2])>.7){
      for(const [i,t] of [.35,.64].entries()){
        const f=mix(a,b,t),y=Math.min(profile.eaveM+1.45,raise(f)[1]-.57);
        if(y<profile.eaveM+.45)continue;
        const dx=(b[0]-a[0])*.24/edgeLen,dz=(b[1]-a[1])*.24/edgeLen,x=f[0]+normal[0]*.041,z=f[1]+normal[2]*.041;
        draw.quad(name+".light."+i,"atticWindow","glass3",[x-dx,y-.41,z-dz],[x+dx,y-.41,z+dz],
          [x+dx,y+.41,z+dz],[x-dx,y+.41,z-dz],normal);
      }
    }
  }
  return {slope,wall};
}
