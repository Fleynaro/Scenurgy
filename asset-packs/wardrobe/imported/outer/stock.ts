import { proxy, type Proxy } from "../fit";
import cut from "./generated/smart-jacket";

/** @param stock - One authenticated Ara male_casualsuit05 upper proxy.
 * Keep the authored connected shell and its optional sewn-in collar +
 * shirt front separate. Detach the panel without editing the shell. No cutting, guessed height or new faces.
 * Compact direct streams once, not per wearer or colour; retain one UV
 * atlas, coordinate ruler and authored mask shared by both components.
 */
function split(stock:Proxy) {
  const n=stock.refs.length/3;
  const parents=Uint16Array.from({length:n},(_,i)=>i);
  const read=(a:Uint16Array,i:number)=>{
    const x=a[i];if(x===undefined)throw Error("Unknown source jacket corner");return x;
  };
  const root=(v:number):number=>{
    while(v!==read(parents,v)){
      parents[v]=read(parents,read(parents,v));
      v=read(parents,v);
    }
    return v;
  };
  for(let j=0;j<stock.quads.length;j+=4){
    const a=root(read(stock.quads,j));
    for(let t=1;t<4;t++)parents[root(read(stock.quads,j+t))]=a;
  }
  const groups=new Map<number,number[]>();
  for(let i=0;i<stock.sourceFaces.length;i++){
    const key=root(read(stock.quads,4*i));
    const set=groups.get(key)??[];
    set.push(i);
    groups.set(key,set);
  }
  const islands=new Map([...groups.values()].map(rows=>[read(stock.sourceFaces,rows[0]??-1),rows]));
  const group=(id:number,count:number)=>{
    const rows=islands.get(id);
    if(!rows||rows.length!==count)throw Error("Unexpected jacket island "+id);
    return rows;
  };
  if(islands.size!==3)throw Error("Unexpected jacket island count");
  function extract(id:string,rows:number[]):Proxy{
    const map=new Map<number,number>();
    const old=rows.flatMap(i=>[4*i,4*i+1,4*i+2,4*i+3]);
    const quads=Uint16Array.from(old,c=>{
      const source=read(stock.quads,c);
      const index=map.get(source)??map.size;
      map.set(source,index);
      return index;
    });
    const ids=[...map.keys()].flatMap(i=>[3*i,3*i+1,3*i+2]);
    const copy=(data:Float32Array)=>Float32Array.from(ids,i=>{
      const value=data[i];
      if(value===undefined)throw Error("Missing jacket anchor");
      return value;
    });
    return {...stock,id,quads,cornerUVs:Uint16Array.from(old,i=>read(stock.cornerUVs,i)),
      sourceFaces:Uint16Array.from(rows,i=>read(stock.sourceFaces,i)),
      weights:copy(stock.weights),offsets:copy(stock.offsets),
      refs:Uint16Array.from(ids,i=>read(stock.refs,i))};
  }
  const shell=extract("smart-jacket",group(194,1600));
  const inset=extract("smart-inset",[...group(0,234),...group(1454,308)].sort((a,b)=>a-b));
  if(shell.refs.length+inset.refs.length!==stock.refs.length)throw Error("Shared garment seam");
  return {shell,inset};
}

export const smartJacket=split(proxy(cut));
