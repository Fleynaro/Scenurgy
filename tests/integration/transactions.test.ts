import { expect,it } from "vitest";
import { canonicalHash,parseDurableId,parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { Attempt,CommandIntent,MutationGrant,Proposal,WorldHead } from "@scenurgy/world";

const id=(value:string)=>parseDurableId(value,"");
const head:WorldHead={world:id("test:world"),timeline:id("test:timeline"),catalog:"a".repeat(64),seed:parseWorldSeed(41017),revision:0,nextSequence:1,writerEpoch:1};
const grant:MutationGrant={world:head.world,timeline:head.timeline,continuity:id("test:story"),genesisTypes:["atlas:Courier"],destroyIds:[],roles:["ship"]};
const intent=async (key:string,revision=0):Promise<CommandIntent>=>({world:head.world,timeline:head.timeline,catalog:head.catalog,commandId:id(key),hash:await canonicalHash({key,revision}),expectedRevision:revision});
const proposal=(key:string):Proposal=>({events:[{kind:"Entity.Genesis",entity:{id:id(key),types:["atlas:Courier"],subject:{continuity:grant.continuity,subject:"atlas:ship"}}}],bindings:{ship:id(key)}});

/** @param journal - Journal under test. @param command - Command identity. @param scope - Trusted grant. @returns Fresh attempt. */
function begin(journal:WorldJournal,command:CommandIntent,scope=grant):Attempt {
  const result=journal.begin(command,scope);
  if(result.kind!=="Attempt")throw new Error("Expected fresh attempt");
  return result.attempt;
}

it("publishes exactly one of two same-revision named-subject candidates and deduplicates lost replies",async()=>{
  const journal=new WorldJournal(head);
  const a=await intent("cmd:a"),b=await intent("cmd:b");
  const first=begin(journal,a),second=begin(journal,b);
  const old=journal.read();
  const [p,q]=await Promise.all([
    journal.prepare(first,proposal("ship:a"),candidate=>candidate.after.entity(id("ship:a"))?.status==="live"),
    journal.prepare(second,proposal("ship:b"),candidate=>candidate.after.entity(id("ship:b"))?.status==="live"),
  ]);
  expect(journal.head().revision).toBe(0);
  const result=journal.commit(p);
  expect(result.revision).toBe(1);
  expect(old.entity(id("ship:a"))).toBeUndefined();
  expect(journal.commit(p)).toBe(result);
  expect(journal.begin(a,grant)).toEqual({kind:"Duplicate",outcome:result});
  expect(()=>journal.commit(q)).toThrow("Exact revision changed");
  expect(()=>journal.begin({...a,hash:"b".repeat(64)},grant)).toThrow("Command ID reused");
  expect(()=>journal.begin(b,grant)).toThrow("Explicit revision mismatch");
  expect(journal.batches(undefined,10)).toHaveLength(1);
  expect(journal.head().nextSequence).toBe(2);
  expect(journal.read().subject({continuity:grant.continuity,subject:"atlas:ship"})).toBe("ship:a");
  expect(journal.read().entity(id("ship:b"))).toBeUndefined();
  const retry=begin(journal,await intent("cmd:c",1));
  await expect(journal.prepare(retry,proposal("ship:b"),()=>true)).rejects.toMatchObject({code:"SubjectBound"});
});

it("fences writer changes and cancellation before/after the synchronous commit barrier",async()=>{
  const journal=new WorldJournal(head);
  const first=begin(journal,await intent("cmd:a"));
  const checked=await journal.prepare(first,proposal("ship:a"),()=>true);
  expect(journal.acquireWriter()).toBe(2);
  expect(()=>journal.commit(checked)).toThrow("Writer fence changed");
  const second=begin(journal,await intent("cmd:b"));
  const p=await journal.prepare(second,proposal("ship:b"),()=>true);
  expect(journal.cancel(second)).toBe(true);
  expect(()=>journal.commit(p)).toThrow("Attempt cancelled");
  const third=begin(journal,await intent("cmd:c"));
  const q=await journal.prepare(third,proposal("ship:c"),()=>true);
  journal.commit(q);
  expect(journal.cancel(third)).toBe(false);
  expect(journal.commit(q).revision).toBe(1);
  expect(journal.batches(undefined,10)).toHaveLength(1);
});

it("rejects unverified, unauthorized or forged work and keeps previous head intact",async()=>{
  const journal=new WorldJournal(head);
  const a=begin(journal,await intent("cmd:a"));
  await expect(journal.prepare(a,proposal("ship:a"),()=>false)).rejects.toMatchObject({code:"InvalidProposal"});
  await expect(journal.prepare(a,{events:[{kind:"Entity.Genesis",entity:{id:id("bad:house"),types:["urban:House"]}}],bindings:{ship:id("bad:house")}},()=>true)).rejects.toMatchObject({code:"Unauthorized"});
  expect(()=>journal.commit({fingerprint:"fake"})).toThrow("Unknown prepared handle");
  expect(()=>journal.begin({...a.intent,timeline:id("other:timeline")},grant)).toThrow("World or timeline mismatch");
  expect(journal.head()).toEqual(head);
  expect(journal.batches(undefined,10)).toEqual([]);
  expect(journal.outcome(a.intent.commandId)).toBeUndefined();
});
