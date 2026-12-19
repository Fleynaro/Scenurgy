import type { Level } from "@scenurgy/asset-sdk/skinned-mesh";
import { xyz } from "./anatomy";
import { basis,bytes,read,regions } from "./atlas";

type Area={id:string,type:string,parent:string};
const head=(id:string,type:string):Area=>({id,type,parent:"head"});
const sides=["UpperArm","Forearm","Hand","Thigh","Shin","Foot"];
const above=["body","UpperArm","Forearm","body","Thigh","Shin"];

/** @param a - First source ID. @param b - Second. @param c - Third.
 * Persistent anatomical labels are determined on the reference, never the
 * clothed silhouette or posed hips. Majority vote at region boundaries.
 */
function classify(a:number,b:number,c:number):Area{
  const ids=regions(),i=read(ids,a),j=read(ids,b),k=read(ids,c);
  const region=i===j||i===k?i:j;
  const [ax,ay,az]=xyz(basis(),a),[bx,by,bz]=xyz(basis(),b),[cx,cy,cz]=xyz(basis(),c);
  const x=(ax+bx+cx)/3,y=(ay+by+cy)/3,z=(az+bz+cz)/3, side=x>0?"left":"right";
  if(region===0){
    if(Math.abs(x)>0.667&&z<0.84&&y<7.61&&y>6.65)return head("ear."+side,"ear");
    if(Math.abs(x)<0.19&&z>1.43&&y>6.77&&y<7.33)return head("nose","nose");
    if(Math.abs(x)<0.245&&z>1.40&&y>6.49&&y<6.70)
      return head(y>=6.607?"upperLip":"lowerLip","lip");
    return head("face","head");
  }
  if(region===1)return {id:"neck",type:"Neck",parent:"torso"};
  if(region===2||region===3){
    if(y<0.94)return {id:"pelvis",type:"Pelvis",parent:"body"};
    if(y<2.82)return {id:"abdomen",type:"Abdomen",parent:"torso"};
    return {id:"chest",type:"Chest",parent:"torso"};
  }
  const type=read(sides,region-4),parent=read(above,region-4);
  return {id:side+type,type,parent:parent==="body"?parent:side+parent};
}

export type Island=Area&{indices:number[]};
const cache=new Map<number,ReadonlyMap<string,Island>>();

/** @param level - Simplified topology. Only region assignments depend on
 * this index; all vertices still point into the one undeformed CC0 basis. */
export function partition(level:Level){
  const hit=cache.get(level);
  if(hit)return hit;
  const source=new Uint16Array(bytes("level"+String(level)).buffer);
  const result=new Map<string,Island>();
  for(let i=0;i<source.length;i+=3){
    const a=read(source,i),b=read(source,i+1),c=read(source,i+2);
    const part=classify(a,b,c);
    let entry=result.get(part.id);
    if(!entry){entry={...part,indices:[]};result.set(part.id,entry);}
    entry.indices.push(a,b,c);
  }
  cache.set(level,result);
  return result;
}
