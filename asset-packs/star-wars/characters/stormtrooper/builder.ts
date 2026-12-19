/**
 * Local Models stock-to-Scenurgy adapter. This is not a signed World
 * provider. Authorship of the input and permission to distribute it
 * have not been established, so the developer-only cache stays ignored.
 *
 * Source shares the character coordinate convention (+X actor left, +Y up,
 * +Z front), but its original units, splayed rest pose, and skin palette
 * differ. Preserve original indices and normal splits; map known bone
 * landmarks into the canonical engine order and compile our own clip data.
 */
import type { AssetRig, GeometryBatch, RigJoint } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { defaults } from "@scenurgy/characters-pack/parameters";
import { HumanBuilder } from "@scenurgy/characters-pack";
import { previewClips } from "@scenurgy/animations-pack/clips";
import { helmetDetails } from "./helmet-detail";
import { reduceStormDraw, type StormLOD } from "./lod";

type Point = readonly [number, number, number];
type Weight = readonly [id: string, amount: number];
type StockFinish = "plate" | "lining" | "contact" | "grille";
type Finish = StockFinish | "visor" | "gasket" | "vent";

/** Output of the pinned survey. Coordinates and normal splits stay unmodified. */
export interface StockRow {
  readonly id: string;
  readonly positions: readonly Point[];
  readonly normals: readonly Point[];
  readonly joints: readonly (readonly number[])[];
  readonly weights: readonly (readonly number[])[];
  readonly sections: readonly (readonly number[])[];
}

/** No original texture, UV, clip, or material fields are admitted here. */
export interface Survey {
  readonly version: 1;
  readonly sourcePin: string;
  readonly joints: readonly string[];
  readonly binds: Readonly<Record<string, Point>>;
  readonly stock: readonly StockRow[];
}

const PIN = "047cae519ab933b875323e88a1c6da20b3e9f299a93ea7295b5c32b0c11e25f3";
const X = ["left", "right"] as const;
const starts = ["l", "r"] as const;
const add = ([x,y,z]: Point, [u,v,w]: Point): Point => [x+u,y+v,z+w];
const sub = ([x,y,z]: Point, [u,v,w]: Point): Point => [x-u,y-v,z-w];
const scale = ([x,y,z]: Point, a: number): Point => [x*a,y*a,z*a];
const mix = (a:Point,b:Point,t:number):Point => add(a,scale(sub(b,a),t));
const zero: Point = [0, 0, 0];
const local = (id: string) => parseLocalId(id, "/star-wars/stormtrooper/id");
const required = <T>(items: readonly T[], i: number): T => {
  const value = items[i];
  if (value === undefined) throw Error("A stock index escaped its pinned stream");
  return value;
};
/** @param p - Vector from the centre of rotation. @param theta - Radians about +Z.
 * @returns Right-handed XY rotation; positive theta moves +X toward +Y. */
function rz([x,y,z]: Point, theta: number): Point {
  const c=Math.cos(theta), s=Math.sin(theta);
  return [x*c-y*s, x*s+y*c, z];
}
/** @param v - Weighted blend of transformed unit normals. Reproject to unit
 * length. A zero blend would make both the renderer and optical probes lie. */
function unit(v:Point): Point {
  const n=Math.hypot(...v);
  if (!(n>1e-7)) throw Error("Collapsed source normal");
  return scale(v,1/n);
}

/** Source nodes only determine landmark positions and bone influence semantics.
 * The source's mix of two-joint and fused gloves cannot gain independent middle
 * and ring skin purely by renaming bones. Canonical unused joints still exist. */
const axis = {
  model_root:"hips", Motion:"hips", pelvis:"hips", lower_lumbar:"spine",
  upper_lumbar:"lumbar", thoracic:"chest", cervical:"cervical", cranium:"head",
  face:"head",ceyebrow:"head",jaw:"head",lblip2:"head",leye:"head",
  rblip2:"head",ltlip2:"head",rtlip2:"head",reye:"head",ltail:"hips",rtail:"hips",
} as const;
const sideAxis = {
  clavical:"Shoulder", humerus:"UpperArm", humerusX:"UpperArmRoll", radius:"Forearm",
  radiusX:"ForearmRoll", hand:"Hand", femurYZ:"Thigh", femurX:"ThighRoll",
  tibia:"Shin", talus:"Foot", _d1_j1:"Thumb1", _d1_j2:"Thumb2", _d2_j1:"Index1",
  _d2_j2:"Index2", _d4_j1:"Little1", _d4_j2:"Little2", hang_tag_bone:"Hand",
} as const;
const physical = new Set(["Thigh","ThighRoll","Shin","ShinRoll","Foot","Toes"]);
/** @param sample - Existing source face-set name and ordinal within its surveyed
 * component table. @returns Material shader role, never an imported bitmap. */
function appearance(sample: string, component: number): StockFinish {
  if (sample === "helmet") return component === 0 ? "plate" : component === 1 ? "grille" : "contact";
  if (sample.endsWith("-knee-lining") || sample.endsWith("-fabric") ||
      sample.endsWith("-glove") || sample.endsWith("-lining")) return "lining";
  return "plate";
}

/** Original segmented article names derived from component bounds audit.
 * Map the bulk chest/hip panels and paired parts distinctly even when a
 * single source surface used one atlas. These names drive inspection only. */
const labels: Readonly<Record<string, readonly string[]>> = {
  helmet:["shell","mouth-grille","right-cheek-inset","left-cheek-inset"],
  "waist-plates":["belt","rear-canister","cod-plate","right-canister-tab","left-canister-tab",
    "right-hip-plate","left-hip-plate","right-utility-loop","right-side-pocket",
    "right-front-pocket","left-front-pocket","left-side-pocket","left-utility-loop"],
  "torso-plates":["chest-back-shell","shoulder-middle-strap","abdominal-plate","right-inner-strap","right-outer-strap"],
  "left-leg":["shin-shell","thigh-shell","boot","knee-edge","shin-tab"],
  "right-leg":["shin-shell","boot","thigh-shell","knee-edge","shin-return",
    "knee-tab-1","knee-tab-2","knee-tab-3","knee-tab-4","knee-tab-5"],
};
/** @param key - Draw source group. @param i - Rank by size and source bounds.
 * @returns Stable local occurrence identity, including distinct small tabs. */
const feature = (key: string, i: number) => key+"."+(labels[key]?.[i] ?? "segment-"+(i+1));

/**
 * Read the same declaration hook as the native humanoid adapter. The base
 * builder's layout allocates only descriptors; never prepare or render the
 * original character or treat its body as a mesh fallback.
 */
class HumanoidOrder extends HumanBuilder {
  constructor(){super("preview-only-canonical-joints");}
  palette(){return this.layout(defaults).joints}
}

/** Local Gallery builder using the exact installed humanoid joint ID order. */
export class StormtrooperBuilder {
  /** @param survey - Private checked-source survey output. */
  constructor(private readonly survey: Survey) {
    if (survey.version!==1 || survey.sourcePin!==PIN || survey.stock.length!==21 ||
        survey.stock.some(s=>s.id.includes("cap"))) throw Error("Wrong private survey");
  }

  /** @param stature - Adult standing height in metres; uniform scale of source
   * proportions, not a claim of universal armor fit.
   * @param armAngle - Shoulder abduction to remove from the source A stance, in
   * degrees. Limit probes to a 35-degree change pending armpit visual review.
   * @param lod - Optical representation; never affects the rig coordinates.
   * @returns Original intact surfaces with revised weight IDs, canonical
   * clips, independent procedural finish parameters and a semantic part list.
   */
  build(stature=1.82, armAngle=29, lod:StormLOD="near") {
    const {survey}=this;
    if (!Number.isFinite(stature) || stature<1.55 || stature>2.2 ||
        !Number.isFinite(armAngle) || armAngle<0 || armAngle>35)
      throw Error("Unsupported prototype stature or neutral pose");
    const template=new HumanoidOrder().palette();
    const palette = new Map(template.map(({id},i)=>[id,i]));
    const targets = new Map<string,string>(Object.entries(axis));
    const original = new Map<string, string>([
      ["hips","pelvis"],["spine","lower_lumbar"],["lumbar","upper_lumbar"],
      ["chest","thoracic"],["cervical","cervical"],["head","cranium"],
    ]);
    for(let i=0;i<2;i++){
      const [side,prefix]=[required(X,i),required(starts,i)];
      for(const [tail,tag] of Object.entries(sideAxis)){
        const from=prefix+tail, to=side+tag;
        targets.set(from,to);
        if(tail!=="hang_tag_bone") original.set(to,from);
      }
    }
    const binding=(k:string):Point=>{
      const p=survey.binds[k];
      if(!p) throw Error("Missing source rest landmark "+k);
      return p;
    };

    /** @param p - Raw source XYZ. @param key - Canonical influence ID.
     * @param normal - Only turn the direction; centres do not enter normals.
     * @returns Bind XYZ after adducting shoulders. Fabric seams blend the
     * same transforms; plates are transformed by one owner in rest space.
     * Legs keep their original stance until a floor cycle can be inspected.
     */
    const repose = (p:Point,key:string,normal=false): Point=>{
      const i=key.startsWith("left")?0:key.startsWith("right")?1:-1;
      if(i<0) return p;
      const tag=key.slice(required(X,i).length);
      if(tag==="Shoulder" || physical.has(tag) || tag.endsWith("ShinRoll")) return p;
      const a=(i===0?-1:1)*armAngle*Math.PI/180;
      const at=normal?zero:binding(required(starts,i)+"humerus");
      return add(at,rz(sub(p,at),a));
    };

    /** @param row - Source component and per-vertex stock influences.
     * @param i - Original vertex index. @returns Source node/weight pairs
     * admitted with no zero entries, independently of rigidity choices. */
    const sourceWeights=(row:StockRow,i:number):readonly Weight[]=>
      required(row.joints,i).flatMap((j,k)=>{
        const w=required(required(row.weights,i),k);
        const name=targets.get(required(survey.joints,j));
        if(w===0) return [];
        if(!name) throw Error("Undeclared positive weight "+required(survey.joints,j));
        return [[name,w] as const];
      });

    const raw = survey.stock.map(row=>{
      // Stock group overlaps cannot be made into arbitrary detachable caps.
      // Preserve all thick leg and torso contour pieces; broad rigid components
      // below choose individual live bone ownership only after reposing.
      const weights=row.positions.map((_,i)=>sourceWeights(row,i));
      const blend=(inValue:Point, w:readonly Weight[], normal:boolean)=>
        w.reduce((total,[k,n])=>add(total,scale(repose(inValue,k,normal),n)),zero);
      return { row, weights,
        points:row.positions.map((p,i)=>blend(p,required(weights,i),false)),
        normals:row.normals.map((p,i)=>unit(blend(p,required(weights,i),true))) };
    });
    const floor=Math.min(...raw.flatMap(s=>s.points.map(([,y])=>y)));
    const top=Math.max(...raw.flatMap(s=>s.points.map(([,y])=>y)));
    const metre=stature/(top-floor);
    const coord=([x,y,z]:Point):Point=>[x*metre,(y-floor)*metre,z*metre];
    const reference = new Map<string,Point>();
    for(const [to,from] of original) reference.set(to,coord(repose(binding(from),to)));
    const center=(k:string):Point=>{
      const p=reference.get(k); if(!p) throw Error("No canonical centre "+k); return p;
    };
    reference.set("neck",mix(center("chest"),center("cervical"),0.74));
    for (const side of X) {
      const ang=side==="left"?1:-1;
      reference.set(side+"Toes",add(center(side+"Foot"),[0.007*ang,-0.075,0.128]));
      for(const [id,start,end] of [
        ["ShinRoll","Shin","Foot"],["UpperArmRoll","UpperArm","Forearm"],
        ["ThighRoll","Thigh","Shin"],["ForearmRoll","Forearm","Hand"],
      ]) reference.set(side+id,mix(center(side+start),center(side+end),0.5));
    }
    // Use the exact current hierarchy. The unweighted canonical-only finger
    // pivots (third segment and middle/ring) keep plausible hand-relative
    // offsets for shared clip binding, but do not invent extra stock fingers.
    const joints: RigJoint[] = template.map(({id,parent,at})=>{
      let point=reference.get(id);
      if(!point){
        const side = id.startsWith("left") ? "left" : "right";
        if(!id.match(/^(left|right)(Thumb|Index|Middle|Ring|Little)[123]$/))
          throw Error("Unsupported missing canonical joint "+id);
        const base=required(template,palette.get(side+"Hand") ?? -1).at;
        point=add(center(side+"Hand"),scale(sub(at,base),stature/defaults.height));
      }
      return { id, parent, at:point };
    });
    const head=palette.get("head");
    if(head===undefined) throw Error("Canonical skeleton omitted its head");
    const rig: AssetRig = {
      stature,joints,clips:previewClips(joints),channels:[],expressions:[],
      focus:{joint:head,at:[0,stature-0.13,0],radius:0.20},
    };
    const hero = {
      plate:{rgb:0xdbdad3,roughness:0.31,metalness:0.04},
      lining:{rgb:0x24252b,roughness:0.91,detail:{kind:"weave",strength:0.44}},
      contact:{rgb:0x23252b,roughness:0.52},
      grille:{rgb:0x11141b,roughness:0.58},
      visor:{rgb:0x12171b,roughness:0.17,metalness:0.06},
      gasket:{rgb:0x17181b,roughness:0.71},
      vent:{rgb:0x16181e,roughness:0.58},
    } as const satisfies Record<Finish,object>;
    const out = new Map<Finish,{p:number[];n:number[];ix:number[];j:number[];w:number[];
      ranges:GeometryBatch["surfaces"][number][]}>();
    const parts:{id:string;owner:string;finish:Finish}[]=[];
    const soft=(id:string)=> id.endsWith("-knee-lining") || id.endsWith("-fabric") ||
                              id.endsWith("-lining") || id.endsWith("-glove");
    /** @param row - Procedural anatomy role; contrast a rigid shin/plate with
     * soft gait joints and glove web. @param i - Connected component index.
     * @returns One rigid owner, or undefined where real source skin is retained.
     */
    function owner(row:StockRow,i:number){
      const k=row.id;
      if(soft(k)) return undefined;
      if(k==="helmet") return "head";
      if(k==="waist-plates") return "hips";
      if(k==="torso-plates") return i===2?"lumbar":"chest";
      if(k==="collar-trim") return "chest";
      const side=k.startsWith("left")?"left":"right";
      if(k.endsWith("-shoulder")) return side+"UpperArm";
      if(k.endsWith("-hand-plate")) return side+"Hand";
      if(k.endsWith("-arm-plates")) return side+(i===0?"Forearm":"UpperArm");
      if(k.endsWith("-leg")){
        // Equal triangle counts made rank alone ambiguous: the source boot
        // and thigh exchange rank between mirrored sides. Anchor ownership
        // to the actual sole turn and pelvic overlap in original source Y.
        const ys=required(row.sections,i).map(k=>required(row.positions,k)[1]);
        const bottom=Math.min(...ys),top=Math.max(...ys);
        const role=top<1.0&&bottom<0.45?"Foot":top>3.5&&bottom>2.0?"Thigh":"Shin";
        return side+role;
      }
      throw Error("Unsupported part "+k);
    }
    for(const {row,weights,points,normals} of raw){
      for(const [component,indices] of row.sections.entries()){
        const finish=appearance(row.id,component), id=feature(row.id,component);
        const ownerId=owner(row,component);
        parts.push({id,owner:row.id,finish});
        let batch=out.get(finish);
        if(!batch){batch={p:[],n:[],ix:[],j:[],w:[],ranges:[]};out.set(finish,batch)}
        const firstIndex=batch.ix.length;
        const localVerts = new Map<number,number>();
        for(const i of indices){
          let localIndex=localVerts.get(i);
          if(localIndex===undefined){
            localIndex=batch.p.length/3;
            localVerts.set(i,localIndex);
            batch.p.push(...coord(required(points,i)));
            batch.n.push(...required(normals,i));
            const inf = new Map<string,number>();
            for(const [k,w] of (ownerId?[[ownerId,1] as const]:required(weights,i)))
              inf.set(k,(inf.get(k)??0)+w);
            const normalizer=[...inf.values()].reduce((a,b)=>a+b,0);
            let count=0;
            for(const [k,w] of inf){
              const target=palette.get(k);
              if(target===undefined) throw Error("Unbound palette ID "+k);
              batch.j.push(target);batch.w.push(w/normalizer);count++;
            }
            for(;count<4;count++){batch.j.push(0);batch.w.push(0)}
          }
          batch.ix.push(localIndex);
        }
        batch.ranges.push({firstIndex,indexCount:indices.length,slot:local(id)});
      }
    }
    const geometry: GeometryBatch[] = [...out].map(([finish,m])=>({
      id:local(finish),positions:new Float32Array(m.p),normals:new Float32Array(m.n),
      indices:new Uint16Array(m.ix),mapping:{kind:"triplanar",metresPerUnit:0.15},
      surfaces:m.ranges,skin:{indices:new Float32Array(m.j),weights:new Float32Array(m.w),morphs:[]},
    }));
    const stock=survey.stock.find(s=>s.id==="helmet");
    if(!stock) throw Error("The front detail requires original shell and head joint");
    const patches=helmetDetails(stock,coord,head);
    for(const draw of patches){
      // A render ID is a branded SDK string. Translate the three known
      // material lanes explicitly instead of casting arbitrary surface IDs.
      const finish = draw.id === "visor" ? "visor" : draw.id === "gasket" ? "gasket" :
        draw.id === "vent" ? "vent" : undefined;
      if(!finish) throw Error("Unknown procedural detail finish");
      for(const surface of draw.surfaces) parts.push({id:surface.slot,owner:"helmet",finish});
    }
    const streams=[...geometry,...patches].map(draw=>reduceStormDraw(draw,lod));
    return {rig,geometry:streams.map(s=>s.draw).filter(d=>d.indices.length>0),parts,finishes:hero,
      deviation:Math.max(0,...streams.map(s=>s.deviation))};

  }
}
