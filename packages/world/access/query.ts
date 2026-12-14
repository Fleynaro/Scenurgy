import { canonicalHash, canonicalJson, decodeStrictJson, parseDurableId } from "@scenurgy/contracts";
import type { Catalog, DurableId } from "@scenurgy/contracts";
import { WorldFault } from "../state/model";
import type { EntityRecord, RelationScope, ScopeCompleteness, WorldHead } from "../state/model";
import type { WorldJournal } from "../history/journal";
import { freezeWorldData } from "../state/proposal";

/** A host-supplied exact logical visibility grant; no spatial visibility is inferred. */
export interface ReadGrant {
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly setting: string;
  readonly continuity: DurableId;
  readonly entities: readonly DurableId[];
  readonly subjects: readonly string[];
  /** These scopes authorize reading every member and its identity. */
  readonly relations: readonly RelationScope[];
}

/** Current-revision query wire subset. History and spatial selectors are not implemented. */
export interface QueryDraft {
  readonly schemaVersion: 1;
  readonly op: "World.Query";
  readonly world: string;
  readonly timeline: string;
  readonly catalog: string;
  readonly revision: number;
  readonly selector:
    | { readonly kind: "entity"; readonly id: string }
    | { readonly kind: "subject"; readonly subject: string }
    | { readonly kind: "members"; readonly owner: string; readonly relation: string; readonly direction: "out" | "in" };
  readonly limit?: number;
  readonly cursor?: string;
}

/** Missing identity is unknown; a tombstone is a known historical identity. */
export type QueryResult = {
  readonly kind: "Query";
  readonly head: WorldHead;
  readonly entities: readonly EntityRecord[];
  readonly completeness: ScopeCompleteness;
  readonly next?: string;
};

/** @param input - Parsed value. @param required - Required fields. @param optional - Allowed optional fields. @returns Strict record. */
function fields(input: unknown, required: readonly string[], optional: readonly string[] = []): Readonly<Record<string, unknown>> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new WorldFault("InvalidProposal", "Expected query record");
  const raw = input as Readonly<Record<string, unknown>>;
  if (required.some(key => !Object.hasOwn(raw,key)) || Object.keys(raw).some(key => !required.includes(key) && !optional.includes(key))) throw new WorldFault("InvalidProposal","Unexpected query fields");
  return raw;
}

/** @param value - Raw string. @returns String or classified error. */
function string(value:unknown):string {
  if(typeof value!=="string")throw new WorldFault("InvalidProposal","Expected query string");
  return value;
}

/**
 * Read-only gateway over one captured immutable World revision. It has no
 * mutation callback and cannot infer genesis permission from missing records.
 */
export class WorldQuery {
  private readonly grant: ReadGrant;
  /** @param journal - Authoritative journal. @param catalog - Exact catalog. @param grant - Trusted visibility grant. */
  public constructor(private readonly journal:WorldJournal,private readonly catalog:Catalog,grant:ReadGrant) {
    this.grant=freezeWorldData(structuredClone(grant));
  }

  /** @param input - Raw JSON or authoring draft. @returns Bounded result at one captured revision. */
  public async query(input:unknown):Promise<QueryResult> {
    const raw=fields(typeof input==="string"?decodeStrictJson(input):decodeStrictJson(canonicalJson(input)),
      ["schemaVersion","op","world","timeline","catalog","revision","selector"],["limit","cursor"]);
    if(raw.schemaVersion!==1||raw.op!=="World.Query")throw new WorldFault("InvalidProposal","Unsupported query version or operation");
    const {head,view}=this.journal.snapshot();
    const grant=this.grant;
    if(raw.world!==head.world||raw.timeline!==head.timeline||grant.world!==head.world||grant.timeline!==head.timeline)throw new WorldFault("Unauthorized","Query scope outside authority");
    if(raw.catalog!==head.catalog||this.catalog.lock!==head.catalog)throw new WorldFault("InvalidProposal","Query catalog pin mismatch");
    if(raw.revision!==head.revision)throw new WorldFault("StaleRevision","Query revision mismatch");
    const selector=fields(raw.selector,["kind"],["id","subject","owner","relation","direction"]);
    const unknown={kind:"unknown"} as const;
    const one=(id:DurableId|undefined):QueryResult=>{
      const entity=id===undefined?undefined:view.entity(id);
      return freezeWorldData({kind:"Query",head,entities:entity===undefined?[]:[entity],completeness:unknown});
    };
    if(selector.kind==="entity"||selector.kind==="subject") {
      if(raw.limit!==undefined||raw.cursor!==undefined)throw new WorldFault("InvalidProposal","Identity query has no pagination");
      if(selector.kind==="entity") {
        const id=parseDurableId(fields(raw.selector,["kind","id"]).id,"/selector/id");
        if(!grant.entities.includes(id))throw new WorldFault("Unauthorized","Entity read outside authority");
        return one(id);
      }
      const symbol=this.catalog.resolve(string(fields(raw.selector,["kind","subject"]).subject),"subject",grant,"/selector/subject");
      if(!grant.subjects.includes(symbol.id))throw new WorldFault("Unauthorized","Subject read outside authority");
      return one(view.subject({continuity:grant.continuity,subject:symbol.id}));
    }
    if(selector.kind!=="members")throw new WorldFault("InvalidProposal","Unknown query selector");
    const item=fields(raw.selector,["kind","owner","relation","direction"]);
    const owner=parseDurableId(item.owner,"/selector/owner");
    const relation=this.catalog.resolve(string(item.relation),"operation",grant,"/selector/relation");
    if(relation.signature?.relation?.traversal!=="direct")throw new WorldFault("InvalidProposal","Not a direct relation");
    if(item.direction!=="out"&&item.direction!=="in")throw new WorldFault("InvalidProposal","Invalid relation direction");
    const scope:RelationScope={owner,relation:relation.id,direction:item.direction};
    if(!grant.relations.some(s=>s.owner===owner&&s.relation===scope.relation&&s.direction===scope.direction))throw new WorldFault("Unauthorized","Membership read outside authority");
    const limit=raw.limit??20;
    // One lookahead row detects continuation without scanning the full index.
    if(typeof limit!=="number"||!Number.isSafeInteger(limit)||limit<1||limit>99)throw new WorldFault("BudgetExceeded","Invalid query page size");
    const cursorKey=await canonicalHash([head.world,head.timeline,head.revision,head.catalog,scope,limit]);
    let after:DurableId|undefined;
    if(raw.cursor!==undefined) {
      const cursor=string(raw.cursor);
      if(!cursor.startsWith(cursorKey+":"))throw new WorldFault("InvalidProposal","Cursor scope or revision mismatch");
      after=parseDurableId(cursor.slice(cursorKey.length+1),"/cursor");
    }
    const edges=view.relations(owner,scope.relation,scope.direction,after,limit+1);
    const ids=edges.slice(0,limit).map(edge=>scope.direction==="out"?edge.to:edge.from);
    const entities=ids.map(id=>{
      const entity=view.entity(id);
      if(entity===undefined)throw new Error("Broken relation index");
      return entity;
    });
    const last=ids.at(-1);
    return freezeWorldData({kind:"Query",head,entities,completeness:view.completeness(scope),
      ...(edges.length>limit&&last!==undefined?{next:cursorKey+":"+last}:{})});
  }
}
