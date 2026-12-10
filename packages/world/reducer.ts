import { canonicalJson } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { PersistentIndex } from "./index-tree";
import { WorldFault } from "./model";
import type { EntityRecord, SubjectKey, WorldEvent } from "./model";

/** @param key - Scoped identity. @returns Unambiguous composite key. */
export function subjectKey(key:SubjectKey):string { return canonicalJson([key.continuity,key.subject]); }

/** Immutable logical projection. Internal indexes are not exposed to callers. */
export class WorldView {
  /** @param entities - Persistent entity index. @param subjects - Persistent subject binding index. @param types - Exact type membership index. */
  private constructor(private readonly entities:PersistentIndex<EntityRecord>,private readonly subjects:PersistentIndex<DurableId>,
    private readonly types:PersistentIndex<DurableId>) { Object.freeze(this); }
  /** @returns Empty logical projection. */
  public static empty():WorldView { return new WorldView(PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty()); }
  /** @param id - Stable entity ID. @returns Committed record, including tombstone, or unknown. */
  public entity(id:DurableId):EntityRecord|undefined { return this.entities.get(id); }
  /** @param key - Continuity/subject pair. @returns Persistent identity or unknown. */
  public subject(key:SubjectKey):DurableId|undefined { return this.subjects.get(subjectKey(key)); }
  /**
   * Exact registered type membership; later catalog adapters add subtype expansion.
   * An exhausted page does not imply spatial or generation completeness.
   * @param type - Exact type ID. @param after - Exclusive entity cursor. @param limit - Bounded row count.
   * @returns Read-only page; includes destroyed records for historical identity.
   */
  public byType(type:string,after:DurableId|undefined,limit:number):readonly EntityRecord[] {
    if(!Number.isSafeInteger(limit)||limit<1||limit>100) throw new WorldFault("BudgetExceeded","Invalid query page size");
    const prefix=type+"\0";
    return Object.freeze(this.types.page(prefix,after===undefined?undefined:prefix+after,limit).map(([,id])=>{
      const entity=this.entities.get(id);
      if(entity===undefined) throw new Error("Invalid type index");
      return entity;
    }));
  }
  /**
   * Pure event reducer; creates only the touched paths in immutable indexes.
   * Unknown is never treated as absence permission. Genesis permission is
   * enforced by the transaction boundary, not inferred from a failed lookup.
   * @param events - Validated immutable event data. @returns New logical view.
   */
  public reduce(events:readonly WorldEvent[]):WorldView {
    let entities=this.entities,subjects=this.subjects,types=this.types;
    for(const event of events) {
      if(event.kind==="Entity.Genesis") {
        const value=event.entity;
        if(entities.get(value.id)!==undefined) throw new WorldFault("InvalidProposal","Entity ID already reserved");
        if(value.subject!==undefined) {
          const key=subjectKey(value.subject);
          if(subjects.get(key)!==undefined) throw new WorldFault("SubjectBound","Named subject is already bound");
          subjects=subjects.set(key,value.id);
        }
        const entity:EntityRecord=Object.freeze({...value,types:Object.freeze([...value.types]),...(value.subject===undefined?{}:{subject:Object.freeze({...value.subject})}),status:"live"});
        entities=entities.set(value.id,entity);
        for(const type of entity.types) types=types.set(type+"\0"+entity.id,entity.id);
      } else {
        const previous=entities.get(event.entity);
        if(previous===undefined||previous.status==="destroyed") throw new WorldFault("InvalidProposal","Destroy requires a live entity");
        // Subject and type bindings remain, preserving historical identity.
        entities=entities.set(event.entity,Object.freeze({...previous,status:"destroyed"}));
      }
    }
    return new WorldView(entities,subjects,types);
  }
}
