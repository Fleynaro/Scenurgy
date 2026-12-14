import { expect,it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { WorldView } from "@scenurgy/world";
import { PersistentIndex } from "../../packages/world/access/index-tree";

const id=(value:string)=>parseDurableId(value,"");

it("keeps old revisions immutable while inserting and replacing balanced index entries",()=>{
  const empty=PersistentIndex.empty<number>();
  let tree=empty;
  const keys=Array.from({length:300},(_,i)=>"e"+String(i).padStart(4,"0"));
  for(const [i,key] of keys.entries()) tree=tree.set(key,i);
  const old=tree;
  for(const key of [...keys].reverse()) tree=tree.set(key,-1);
  expect(empty.get("e0000")).toBeUndefined();
  expect(old.get("e0123")).toBe(123);
  expect(tree.get("e0123")).toBe(-1);
  expect(old.page("e01","e0102",3)).toEqual([["e0103",103],["e0104",104],["e0105",105]]);
  expect(old.page("missing",undefined,3)).toEqual([]);
  expect(old.page("e029",undefined,100).length).toBe(10);
  for(const order of [["c","a","b"],["a","c","b"],["c","b","a"],["a","b","c"]]) {
    let index=empty;
    for(const key of order) index=index.set(key,1);
    expect(index.page("",undefined,3).map(([key])=>key)).toEqual(["a","b","c"]);
  }
});

it("keeps named subject and type identity after destruction without creating facts on reads",()=>{
  const initial=WorldView.empty();
  const subject={continuity:id("story:one"),subject:"fixture:ship"};
  const created=initial.reduce([{kind:"Entity.Genesis",entity:{id:id("ship:1"),types:["fixture:Courier"],subject}}]);
  expect(initial.subject(subject)).toBeUndefined();
  expect(created.subject(subject)).toBe("ship:1");
  expect(created.byType("fixture:Courier",undefined,10).map(e=>e.id)).toEqual(["ship:1"]);
  const destroyed=created.reduce([{kind:"Entity.Destroy",entity:id("ship:1")}]);
  expect(created.entity(id("ship:1"))?.status).toBe("live");
  expect(destroyed.entity(id("ship:1"))?.status).toBe("destroyed");
  expect(destroyed.subject(subject)).toBe("ship:1");
  expect(()=>destroyed.reduce([{kind:"Entity.Genesis",entity:{id:id("ship:2"),types:["fixture:Courier"],subject}}])).toThrow("Named subject is already bound");
  expect(()=>destroyed.reduce([{kind:"Entity.Genesis",entity:{id:id("ship:1"),types:["fixture:Courier"]}}])).toThrow("Entity ID already reserved");
  expect(()=>destroyed.reduce([{kind:"Entity.Destroy",entity:id("ship:1")}])).toThrow();
  expect(()=>destroyed.byType("fixture:Courier",undefined,101)).toThrow();
  expect(destroyed.byType("fixture:Courier",id("ship:1"),10)).toEqual([]);
});


it("deletes persistent index entries without damaging earlier trees or sorted queries",()=>{
  let tree=PersistentIndex.empty<number>();
  const keys=Array.from({length:150},(_,i)=>"n"+String(i).padStart(3,"0"));
  for(const [i,key] of keys.entries())tree=tree.set(key,i);
  const old=tree;
  for(const key of keys.filter((_,i)=>i%2===0))tree=tree.delete(key);
  expect(tree.page("n",undefined,200).map(([key])=>key)).toEqual(keys.filter((_,i)=>i%2===1));
  expect(old.page("n",undefined,200).map(([key])=>key)).toEqual(keys);
  for(const key of keys)tree=tree.delete(key);
  expect(tree.page("",undefined,200)).toEqual([]);
  expect(old.get("n010")).toBe(10);
});
