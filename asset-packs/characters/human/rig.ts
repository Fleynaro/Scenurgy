import type { Draft,Skin,V } from "@scenurgy/asset-sdk/skinned-mesh";
import { bytes,read } from "./atlas";
import { joints } from "./generated";
import type { Anatomy } from "./anatomy";

/** @param d - Destination draft. @param shape - Neutral post-morph mesh.
 * This layer alone chooses the 61-joint playback ABI. Preserve names, order
 * and non-chain twist children even if another source skeleton is tested. */
export function bind(d:Draft,shape:Anatomy){
  const byName=new Map<string,V>();
  for(const [name,parent,loop] of joints){
    const at=shape.mean(loop);
    byName.set(name,at);
    d.joint(name,parent,at);
  }
  return (name:string)=>{
    const value=byName.get(name);
    if(!value)throw Error("Missing bind datum: "+name);
    return value;
  };
}
let weights:DataView|undefined;
const loaded=new Map<number,Skin>();
/** @param id - Persistent source vertex, not a LOD-local index.
 * @returns Four largest collapsed influences with exact integer sum. */
export function skin(id:number):Skin{
  const found=loaded.get(id);
  if(found)return found;
  const data=weights??=new DataView(bytes("skin").buffer);
  const result:[string,number][]=[];
  for(let i=id*12;i<id*12+12;i+=3){
    const amount=data.getUint16(i+1,true);
    if(amount)result.push([read(joints,data.getUint8(i))[0],amount/65535]);
  }
  loaded.set(id,result);
  return result;
}
