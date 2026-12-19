import type { EquipmentBody, GalleryMesh, WearableProvider } from "@scenurgy/asset-sdk";
import type { CutFace, FaceWeights } from "./skin-join-patch";

type P=readonly [number,number,number];
type Face=readonly [number,number,number];
type Tri={readonly p:P;readonly e:P;readonly f:P};
const lowerTriplet:CutFace=[[1,0,0],[0,1,0],[0,0,1]];
const middle=(a:FaceWeights,b:FaceWeights):FaceWeights=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5];

function sub(a:P,b:P):P{return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function dot(a:P,b:P):number{return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function cross(a:P,b:P):P{return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function add(a:P,b:P,s:number):P{return [a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];}
function read(frame:ArrayLike<number>,id:number):P{
  const x=frame[3*id],y=frame[3*id+1],z=frame[3*id+2];
  if(x===undefined||y===undefined||z===undefined)throw Error("Unmapped skin occlusion point");
  return [x,y,z];
}

/** Narrow indexed cloth overlap tests. The body and the two closed cloth
 * shells are distinct: if coverage stops between authored pieces, the
 * original underlying body must survive. Bins bound the work to one Y
 * band. No shader/readback, no duplicated body and no per-frame refit. */
function region(
  draws:readonly GalleryMesh[],
  hip:P,
  min:number,
  max:number,
  scale:number,
){
  const pitch=0.024*scale;
  const bins:Tri[][]=Array.from({length:Math.ceil((max-min)/pitch)+1},()=>[]);
  function bin(y:number){return Math.max(0,Math.min(bins.length-1,Math.floor((y-min)/pitch)));}
  for(const draw of draws)for(let i=0;i<draw.indices.length;i+=3){
    const p=read(draw.positions,draw.indices[i]??-1),
      b=read(draw.positions,draw.indices[i+1]??-1),
      c=read(draw.positions,draw.indices[i+2]??-1);
    const low=Math.min(p[1],b[1],c[1]),high=Math.max(p[1],b[1],c[1]);
    if(low>max||high<min)continue;
    const tri={p,e:sub(b,p),f:sub(c,p)};
    for(let j=bin(low);j<=bin(high);j++)bins[j]?.push(tri);
  }
  const outside=0.16*scale, inside=0.024*scale;
  /** Returns signed radial distance from visible outermost fabric to skin.
   * A negative hit is fabric passing inside the body, not permission to
   * put skin in front of the outer visual surface at the covered corner. */
  return (p:P) => {
    const x=p[0]-hip[0],z=p[2]-hip[2],r=Math.hypot(x,z);
    if(p[1]<min||p[1]>max||r<0.025*scale)return;
    const axis:P=[x/r,0,z/r],dir:P=[-axis[0],0,-axis[2]],from=add(p,axis,outside);
    let nearest=Infinity;
    for(const t of bins[bin(p[1])]??[]){
      const k=cross(dir,t.f),det=dot(t.e,k);
      if(Math.abs(det)<1e-10)continue;
      const q=sub(from,t.p),u=dot(q,k)/det;
      if(u< -1e-7||u>1+1e-7)continue;
      const s=cross(q,t.e),v=dot(dir,s)/det,d=dot(t.f,s)/det;
      if(v>=-1e-7&&u+v<=1+1e-7&&d>=0&&d<=outside+inside&&d<nearest)nearest=d;
    }
    return nearest<Infinity?outside-nearest:undefined;
  };
}

/** Use exactly the same pair predicate for admission and surface recovery. */
export function joinsWith(owner:WearableProvider,other:WearableProvider):boolean{
  const spec=owner.occlusionJoin;
  return !!spec&&owner!==other&&other.slots.includes(spec.neighborSlot)&&
    (spec.neighborTag===undefined||other.tags.includes(spec.neighborTag));
}

/** Restore only candidate triangles from the two participating piece masks
 * which straddle an uncovered radial section, without revealing any skin
 * known to pass in front of either piece. A face wholly covered by cloth
 * or any independently masked third member retains its original mask. */
export function guardJoinOcclusion(
  body:EquipmentBody,
  current:ReadonlyMap<WearableProvider,readonly GalleryMesh[]>,
){
  const chart=body.sourceChart;
  if(!chart)return undefined;
  const points=chart.points;
  for(const [provider,draws] of current){
    const spec=provider.occlusionJoin;
    if(!spec)continue;
    const hip=body.anchors[spec.anchor]?.at;
    const partners=[...current].filter(([p,mesh])=>mesh.length&&joinsWith(provider,p));
    if(!hip||!draws.length||partners.length!==1)continue;
    const paired=partners[0];
    if(!paired)continue;
    const [partner,upper]=paired;
    const scale=body.target.stature/1.74;
    const [low,high]=spec.verticalBand,min=hip[1]+low*scale,max=hip[1]+high*scale;
    if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min||max-min>0.35*scale)
      throw Error("Invalid physical wardrobe seam range");
    const parts=new Set(spec.regions.flatMap(region=>body.regions[region]??[]));
    if(!parts.size)throw Error("Missing physical wardrobe seam owners");
    const shell=region([...draws,...upper],hip,min,max,scale);
    const cache=new Map<number,number|undefined>();
    const participants=new Set([provider,partner]);
    let patchTotal=0;
    /** @param part - actual physical anatomical skin owner.
     * @param ids - exact source chart triangle, before either cloth removes it.
     * @returns Whole original where already safe; local dyadic subfaces only
     * where a mixed source face crosses the measured cloth edge. */
    function keep(part:string,ids:Face): boolean|readonly CutFace[]{
      if(!parts.has(part))return false;
      const [a,b,c]=ids.map(i=>read(points,i));
      if(!a||!b||!c)return false;
      const low=Math.min(a[1],b[1],c[1]),high=Math.max(a[1],b[1],c[1]);
      if(high<min||low>max)return false;
      const limit=-0.0015*scale;
      const local=new Map<string,{open:boolean;inside:boolean;inBand:boolean}>();
      const point=(q:FaceWeights):P=>[
        a[0]*q[0]+b[0]*q[1]+c[0]*q[2],
        a[1]*q[0]+b[1]*q[1]+c[1]*q[2],
        a[2]*q[0]+b[2]*q[1]+c[2]*q[2],
      ];
      function sample(q:FaceWeights){
        const key=q.join("/");
        const old=local.get(key);
        if(old)return old;
        const p=point(q),inBand=p[1]>=min&&p[1]<=max;
        let at:number|undefined;
        if(inBand){
          const root=q.findIndex(w=>w===1);
          if(root!==-1){
            const original=ids[root as 0|1|2];
            if(!cache.has(original))cache.set(original,shell(p));
            at=cache.get(original);
          } else at=shell(p);
        }
        const record={open:inBand&&at===undefined,inside:at!==undefined&&at<limit,inBand};
        local.set(key,record);
        return record;
      }
      const cells:CutFace[]=[];
      function walk(face:CutFace,depth:number):boolean{
        const [p,q,r]=face;
        const ab=middle(p,q),bc=middle(q,r),ca=middle(r,p);
        const center:FaceWeights=[(p[0]+q[0]+r[0])/3,(p[1]+q[1]+r[1])/3,(p[2]+q[2]+r[2])/3];
        const evidence=[p,q,r,ab,bc,ca,center].map(sample);
        const open=evidence.some(v=>v.open), conflict=evidence.some(v=>v.inside);
        // Whole originals are safe only INSIDE the join strip. A coarse
        // body triangle may run down across the shorts' independent lower
        // hem. Clip that remainder even if the waist witnesses are safe.
        const within=evidence.every(v=>v.inBand);
        if(open&&!conflict&&within){
          if(depth===0)return true;
          cells.push(face);return false;
        }
        if(depth===4||(!open&&within)||cells.length>=192)return false;
        const yy=face.map(f=>point(f)[1]);
        if(Math.max(...yy)<min||Math.min(...yy)>max)return false;
        for(const child of [[p,ab,ca],[ab,q,bc],[ca,bc,r],[ab,bc,ca]] as const)walk(child,depth+1);
        return false;
      }
      if(walk(lowerTriplet,0))return true;
      if(!cells.length||patchTotal+cells.length>4096)return false;
      patchTotal+=cells.length;
      return cells;
    }
    return {participants,keep};
  }
  return undefined;
}
