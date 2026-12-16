import { buffers } from "./generated";

/** @param key - A baked native stream name. Decoding never requires fetch,
 * the source archive, a sidecar URL, a WebGL context or the authoring app. */
export function bytes(key:string): Uint8Array<ArrayBuffer>{
  const field=buffers[key];
  if(!field)throw Error("Missing Ara stream: "+key);
  const raw=atob(field), out=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
  return out;
}

/** @param data - Dense array. @param index - Source vertex or tuple component.
 * Reject missing indices, including high LOD retirement references. */
export function read<T>(data:ArrayLike<T>, index:number):T {
  const item=data[index];
  if(item===undefined)throw new RangeError("Invalid native sample: "+String(index));
  return item;
}

let physical:Float32Array|undefined;
let labels:Uint8Array|undefined;
const sparse=new Map<string,Int32Array>();

/** Return immutable-by-contract references in decimetres. Body and helper
 * vertices occupy the same namespace, including for every bind landmark. */
export const basis=()=>physical??=new Float32Array(bytes("basis").buffer);
export const regions=()=>labels??=bytes("region");

/** @param key - Scale/shape/side pair previously admitted by the importer.
 * @returns Unrounded integer rows [source vertex, dx,dy,dz] in 0.1 mm.
 * Cache only streams actually reached by a preset in this worker. */
export function deltas(key:string):Int32Array{
  const saved=sparse.get(key);
  if(saved)return saved;
  const raw=bytes(key);
  let cursor=0;
  const next=()=>{
    let v=0,shift=0;
    for(;;){
      const byte=read(raw,cursor++);
      if(shift>21)throw Error("Invalid Ara integer");
      v|=(byte&127)<<shift;
      if(byte<128)return v;
      shift+=7;
    }
  };
  const rows:number[]=[];
  let id=0;
  while(cursor<raw.length){
    const step=next();
    if((step===0&&rows.length>0)||id+step>=basis().length/3)throw Error("Invalid Ara morph index");
    id+=step;
    rows.push(id);
    for(let k=0;k<3;k++){
      const encoded=next();
      rows.push((encoded>>>1)^-(encoded&1));
    }
  }
  const result=Int32Array.from(rows);
  sparse.set(key,result);
  return result;
}
