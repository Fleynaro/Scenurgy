import { advanceWorldMechanism, mechanismKey } from "./mechanism";
import type { WorldMechanismAddress, WorldMechanismTrack } from "./mechanism";
import { canonicalJson, planarTicks } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { PersistentIndex } from "../access/index-tree";
import { WorldFault } from "./model";
import type { EntityRecord, SubjectKey, WorldEvent, RelationRecord, RelationScope, ScopeCompleteness, ScopeEvidence, ConstraintWitness } from "./model";
import { coveredByExclusiveClaims, maxUseSources, ReservationIndex } from "./reservations";
import type { PlanarReservation, PlanarReservationUse } from "./reservations";
import { occupiedAssetBounds } from "../history/asset-binding";
import type { AssetBinding } from "../history/asset-binding";

/** @param key - Scoped identity. @returns Unambiguous composite key. */
export function subjectKey(key:SubjectKey):string { return canonicalJson([key.continuity,key.subject]); }

/** @param scope - Exact logical selector. @returns Collision-free canonical key. */
function scopeKey(scope:RelationScope):string { return canonicalJson([scope.owner,scope.relation,scope.direction]); }

/** Immutable logical projection. Internal indexes are not exposed to callers. */
export class WorldView {
  /**
   * @param entities - Persistent entity index. @param subjects - Persistent subject binding index.
   * @param types - Exact type membership index. @param outgoing - Forward relation edges.
   * @param incoming - Reverse relation edges. @param closed - Logical membership witnesses.
   * @param reservations - Immutable planar resources promised in this projection.
   * @param reservationUses - Disjoint built subareas of the promises, indexed by actual asset owner.
   * @param assets - Exact original construction bound by logical owner.
   * @param constraints - Last witness per owner and language. Earlier entries stay in the journal.
   * @param mechanisms - Sparse latest tracks for exact logical child occurrences.
   * @param latestMechanismTick - Highest accepted actor tick in this lineage, not a running clock.
   * @param placed - Live bindings indexed by frame and owner for bounded construction surveys.
   */
  private constructor(private readonly entities:PersistentIndex<EntityRecord>,private readonly subjects:PersistentIndex<DurableId>,
    private readonly types:PersistentIndex<DurableId>,private readonly outgoing:PersistentIndex<RelationRecord>,private readonly incoming:PersistentIndex<RelationRecord>,private readonly closed:PersistentIndex<ScopeEvidence>,
    private readonly reservations:ReservationIndex<PlanarReservation>,private readonly reservationUses:ReservationIndex<PlanarReservationUse>,private readonly assets:PersistentIndex<AssetBinding>,private readonly placed:PersistentIndex<AssetBinding>,
    private readonly constraints:PersistentIndex<ConstraintWitness>,
    private readonly mechanisms:PersistentIndex<WorldMechanismTrack>,
    public readonly latestMechanismTick = 0) { Object.freeze(this); }
  /** @returns Empty logical projection. */
  public static empty():WorldView { return new WorldView(PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty(),ReservationIndex.empty(),ReservationIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty(),PersistentIndex.empty()); }
  /** @param id - Stable entity ID. @returns Committed record, including tombstone, or unknown. */
  public entity(id:DurableId):EntityRecord|undefined { return this.entities.get(id); }
  /** @param id - Exact authorized claim identity. @returns Immutable historical witness and protected footprint, or undefined. */
  public reservation(id:DurableId):PlanarReservation|undefined { return this.reservations.get(id); }
  /** @param owner - Bound asset owner. @returns Its immutable fulfilled claim subarea, if any. */
  public reservationUse(owner: DurableId): PlanarReservationUse | undefined { return this.reservationUses.get(owner); }
  /** @param owner - Exact subject. @param type - Installed constraint language.
   * @returns The last immutable appendix. Other events can add facts independently,
   * so callers still need the relevant history to verify a complete scope. */
  public lastConstraint(owner:DurableId,type:string):ConstraintWitness|undefined {
    return this.constraints.get(canonicalJson([owner,type]));
  }
  /** @param owner - Logical entity identity. @returns Historical initial asset binding if assigned, including for tombstones. */
  public asset(owner:DurableId):AssetBinding|undefined { return this.assets.get(owner); }
  /** @param address - Exact mechanism occurrence. @returns Latest track for a live owner, if commanded. */
  public mechanism(address: WorldMechanismAddress): WorldMechanismTrack | undefined {
    return this.entity(address.owner)?.status === "live" ? this.mechanisms.get(mechanismKey(address)) : undefined;
  }
  /** @param frame - Coordinate frame granted to the calling specialist. @param limit - Maximum
   * combined number of retained constructions and claims. @returns A complete immutable survey
   * of this frame at this revision. Logical-only owners occupy no documented volume. Destruction
   * removes the body's initial placement from the live survey while preserving its historical asset
   * and any independent exclusive reservation. No public query authority is inferred from this read. */
  public occupancy(frame:DurableId,limit:number) {
    if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw new WorldFault("BudgetExceeded","Invalid occupancy budget");
    const rows=this.placed.page(frame+"\0",undefined,limit+1);
    if(rows.length>limit)throw new WorldFault("BudgetExceeded","Asset survey exceeds budget");
    return Object.freeze({
      assets:Object.freeze(rows.map(([,binding])=>binding)),
      reservations:this.reservations.inFrame(frame,limit-rows.length),
    });
  }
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
   * Bounded direct relation lookup in either direction. Historical entity
   * tombstones remain addressable; caller can inspect the endpoint lifecycle.
   * @param owner - Exact owner endpoint. @param relation - Registered relation ID.
   * @param direction - Outgoing or incoming edge index. @param after - Exclusive other-endpoint cursor.
   * @param limit - Page size. @returns Existing logical edges, not a completeness assertion.
   */
  public relations(owner:DurableId,relation:string,direction:"out"|"in",after:DurableId|undefined,limit:number):readonly RelationRecord[] {
    if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw new WorldFault("BudgetExceeded","Invalid query page size");
    const prefix=owner+"\0"+relation+"\0";
    const index=direction==="out"?this.outgoing:this.incoming;
    return Object.freeze(index.page(prefix,after===undefined?undefined:prefix+after,limit).map(([,edge])=>edge));
  }

  /**
   * Return closure evidence only for the exact selector, independent of
   * renderer residency and page size. A missing witness is unknown, not false.
   * @param scope - Exact direct logical membership selector.
   * @returns Existing closure witness or explicit unknown.
   */
  public completeness(scope:RelationScope):ScopeCompleteness {
    if(this.entity(scope.owner)?.status!=="live")return {kind:"unknown"};
    const evidence=this.closed.get(scopeKey(scope));
    return evidence===undefined?{kind:"unknown"}:{kind:"closed",witness:evidence.witness};
  }

  /**
   * Pure event reducer; creates only the touched paths in immutable indexes.
   * Unknown is never treated as absence permission. Genesis permission is
   * enforced by the transaction boundary, not inferred from a failed lookup.
   * @param events - Validated immutable event data. @returns New logical view.
   */
  public reduce(events:readonly WorldEvent[]):WorldView {
    let entities=this.entities,subjects=this.subjects,types=this.types,outgoing=this.outgoing,incoming=this.incoming,closed=this.closed,assets=this.assets,placed=this.placed;
    let constraints=this.constraints;
    let mechanisms=this.mechanisms, latestMechanismTick=this.latestMechanismTick;
    const supplements:ConstraintWitness[]=[];
    const claims:PlanarReservation[]=[];
    const uses:PlanarReservationUse[]=[];
    const bindings:AssetBinding[]=[];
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
      } else if(event.kind==="Entity.Destroy") {
        const previous=entities.get(event.entity);
        if(previous===undefined||previous.status==="destroyed") throw new WorldFault("InvalidProposal","Destroy requires a live entity");
        // Subject and type bindings remain, preserving historical identity.
        entities=entities.set(event.entity,Object.freeze({...previous,status:"destroyed"}));
        const binding=assets.get(event.entity);
        if(binding)placed=placed.delete(binding.frame+"\0"+binding.owner);
      } else if (event.kind === "Mechanism.Command") {
        const write = event.mechanism;
        // Only a previously published binding establishes the address namespace.
        if (events.length !== 1 || this.entity(write.address.owner)?.status !== "live" ||
            this.asset(write.address.owner)?.recipe.digest !== write.recipe)
          throw new WorldFault("InvalidProposal", "Mechanism command requires an isolated write to the exact live asset binding");
        // Fold a watermark, not a clock. Retain older independently accepted
        // tracks as recorded; new commands must not precede ANY sibling.
        latestMechanismTick = Math.max(latestMechanismTick, write.acceptedTick);
        const key = mechanismKey(write.address);
        mechanisms = mechanisms.set(key, advanceWorldMechanism(write, mechanisms.get(key)));
      } else if(event.kind==="Constraint.Append") {
        // A planner may record evidence about a retained subject. The operation cannot
        // grant itself a subject via a genesis or silently replace a sibling witness.
        const c=event.constraint, key=canonicalJson([c.owner,c.type]);
        if(this.entity(c.owner)?.status!=="live"||(constraints.get(key)?.revision??0)>=c.revision)
          throw new WorldFault("InvalidProposal","Expected live prior subject and one advancing constraint");
        constraints=constraints.set(key,c);
        supplements.push(c);
      } else if(event.kind==="Scope.Close") {
        if(entities.get(event.evidence.scope.owner)?.status!=="live")throw new WorldFault("InvalidProposal","Closure requires live scope owner");
        const evidence=Object.freeze({...event.evidence,scope:Object.freeze({...event.evidence.scope})});
        closed=closed.set(scopeKey(evidence.scope),evidence);
      } else if(event.kind==="Reservation.Claim") {
        claims.push(event.reservation);
      } else if (event.kind === "Reservation.Use") {
        uses.push(event.use);
      } else if(event.kind==="Asset.Bind") {
        bindings.push(event.binding);
      } else if(event.kind!=="Catalog.Update") {
        // Catalog maintenance belongs to the journal head. This projection
        // only derives entity, relationship and logical scope state.
        const edge=event.edge;
        const out=edge.from+"\0"+edge.relation+"\0"+edge.to;
        const inc=edge.to+"\0"+edge.relation+"\0"+edge.from;
        // A changed edge invalidates precisely the affected direct membership
        // witnesses. Earlier read views preserve their historical certificates.
        closed=closed.delete(scopeKey({owner:edge.from,relation:edge.relation,direction:"out"}));
        closed=closed.delete(scopeKey({owner:edge.to,relation:edge.relation,direction:"in"}));
        if(event.kind==="Relation.Add") {
          if(entities.get(edge.from)?.status!=="live"||entities.get(edge.to)?.status!=="live")throw new WorldFault("InvalidProposal","Relation requires live endpoints");
          if(outgoing.get(out)!==undefined)throw new WorldFault("InvalidProposal","Relation already exists");
          const value=Object.freeze({...edge});
          outgoing=outgoing.set(out,value);incoming=incoming.set(inc,value);
        } else {
          if(outgoing.get(out)===undefined)throw new WorldFault("InvalidProposal","Relation does not exist");
          outgoing=outgoing.delete(out);incoming=incoming.delete(inc);
        }
      }
    }
    // Validate ownership against the entire post-state so a newly generated
    // facade can own reservations in its own atomic creation batch.
    for(const c of supplements) {
      if(entities.get(c.owner)?.status!=="live")throw new WorldFault("InvalidProposal","Constraint owner retired in same transaction");
    }
    for(const claim of claims) {
      if(entities.get(claim.owner)?.status!=="live")throw new WorldFault("InvalidProposal","Reservation requires live owner in accepted post-state");
    }
    // Bind against the complete post-state so genesis and its construction
    // publish together. A second initial binding would rewrite old facts.
    for(const binding of bindings) {
      if(entities.get(binding.owner)?.status!=="live"||assets.get(binding.owner)!==undefined)
        throw new WorldFault("InvalidProposal","Initial asset binding requires an unbound live owner");
      assets=assets.set(binding.owner,binding);
      placed=placed.set(binding.frame+"\0"+binding.owner,binding);
    }
    let used = this.reservationUses;
    if (uses.length > 0) {
      if (uses.length > 32) throw new WorldFault("BudgetExceeded", "Reservation uses exceed batch budget");
      const added = new Map(bindings.map((binding) => [binding.owner, binding]));
      for (const use of uses) {
        const binding = added.get(use.id);
        if (!binding || binding.frame !== use.frame || binding.recipe.digest !== use.recipe ||
            binding.recipe.catalog !== use.catalog || this.assets.get(use.id) !== undefined)
          throw new WorldFault("InvalidProposal", "Reservation use requires a matching initial asset in the same batch");
        const sources = [];
        if (use.claims.length < 1 || use.claims.length > maxUseSources || new Set(use.claims).size !== use.claims.length)
          throw new WorldFault("InvalidProposal", "Invalid reservation use sources");
        for (const id of use.claims) {
          // Same-batch or retired source claims cannot authorize a historical use.
          const source = this.reservations.get(id);
          if (!source || source.obligation !== use.obligation || source.witness !== use.witness ||
              source.catalog !== use.catalog || source.frame !== use.frame ||
              this.entity(source.owner)?.status !== "live" || entities.get(source.owner)?.status !== "live")
            throw new WorldFault("ReservationConflict", "Reservation use does not match a live prior claim");
          sources.push(source);
        }
        if (!coveredByExclusiveClaims(planarTicks(use.bounds, "/reservation/use/bounds"), sources))
          throw new WorldFault("ReservationConflict", "Claim union does not cover the entire offered use");
        const { min, max } = occupiedAssetBounds(binding);
        if (min[0] < use.bounds.min[0] || max[0] > use.bounds.max[0] || min[2] < use.bounds.min[1] || max[2] > use.bounds.max[1])
          throw new WorldFault("ReservationConflict", "Bound asset extends outside the authorized use");
      }
      // Claim coverage is not permission to realize a used interior again.
      // Frozen values are stored separately; every old enclosure stays intact.
      used = used.add(uses.map((use) => ({ ...use, claims: Object.freeze([...use.claims]) })));
    }
    return new WorldView(entities,subjects,types,outgoing,incoming,closed,this.reservations.add(claims),used,assets,placed,constraints,mechanisms,latestMechanismTick);
  }
}
