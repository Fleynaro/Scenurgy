import { decodeMechanismWrite } from "./mechanism";
import { canonicalJson,decodeStrictJson,parseDurableId,parseLocalId,parseSymbol,planarTicks } from "@scenurgy/contracts";
import type { DurableId, Vec2 } from "@scenurgy/contracts";
import { decodeAssetRecipeRecord } from "@scenurgy/asset-sdk";
import { WorldFault } from "./model";
import type { WorldEvent } from "./model";
import type { Proposal } from "../history/journal";
import type { AssetBinding } from "../history/asset-binding";
import { maxUseSources } from "./reservations";

/** @param value - Parsed JSON. @param required - Required keys. @param optional - Optional keys. @returns Exact data record. */
function record(value:unknown,required:readonly string[],optional:readonly string[]=[]):Readonly<Record<string,unknown>> {
  if(typeof value!=="object"||value===null||Array.isArray(value))throw new WorldFault("InvalidProposal","Expected proposal record");
  const raw=value as Readonly<Record<string,unknown>>;
  if(required.some(key=>!Object.hasOwn(raw,key))||Object.keys(raw).some(key=>!required.includes(key)&&!optional.includes(key)))throw new WorldFault("InvalidProposal","Unexpected proposal fields");
  return raw;
}

/** @param value - Canonical plain-data graph. @returns Recursively frozen value. */
export function freezeWorldData<T>(value:T):T {
  if(typeof value!=="object"||value===null||Object.isFrozen(value))return value;
  for(const child of Object.values(value))freezeWorldData(child);
  return Object.freeze(value);
}

/** @param value - Untrusted digest data. @returns Whether it is canonical lowercase SHA-256. */
export function digest(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && /^[0-9a-f]{64}$/u.test(value);
}

/**
 * Decode the fields owned by the World. Preserve all canonical recipe
 * fields because the pinned provider may need them to reproduce its geometry.
 * @param input - Frozen-boundary input from the bounded JSON round trip.
 * @param path - JSON pointer of this binding in the proposal.
 * @returns Exact placement, common pins and untouched provider data.
 */
function assetBinding(input: unknown, path: string): AssetBinding {
  const raw = record(input, ["schemaVersion", "owner", "frame", "pose", "recipe"]);
  if (raw.schemaVersion !== 1) throw new WorldFault("InvalidProposal", "Unknown asset binding version");
  const pose = record(raw.pose, ["position", "rotation"]);
  const { position, rotation } = pose;
  if (!Array.isArray(position) || position.length !== 3 || !Array.isArray(rotation) || rotation.length !== 4)
    throw new WorldFault("InvalidProposal", "Expected an XYZ and XYZW asset pose");
  const [x, y, z] = position as readonly unknown[];
  const [qx, qy, qz, qw] = rotation as readonly unknown[];
  if (!finiteNumber(x) || !finiteNumber(y) || !finiteNumber(z) ||
    !finiteNumber(qx) || !finiteNumber(qy) || !finiteNumber(qz) || !finiteNumber(qw))
    throw new WorldFault("InvalidProposal", "Nonfinite asset placement");
  // Use the SDK's squared unit interval tolerance. Repairing orientation
  // here would move the object after the specialist verified the placement.
  if (Math.abs(qx*qx + qy*qy + qz*qz + qw*qw - 1) > 1e-6)
    throw new WorldFault("InvalidProposal", "Asset rotation must have unit length");
  return {
    schemaVersion: raw.schemaVersion,
    owner: parseDurableId(raw.owner, path + "/owner"),
    frame: parseDurableId(raw.frame, path + "/frame"),
    pose: { position: [x, y, z], rotation: [qx, qy, qz, qw] },
    recipe: decodeAssetRecipeRecord(raw.recipe, path + "/recipe"),
  };
}

/** @param value - Untrusted coordinate. @returns Whether it is a finite scalar. */
function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** @param input - Canonical proposal coordinates. @returns Finite XZ tuple in metres. */
function xz(input: unknown): Vec2 {
  if(!Array.isArray(input)||input.length!==2)throw new WorldFault("InvalidProposal","Expected XZ reservation bounds");
  const [x,z]=input as readonly unknown[];
  if(typeof x!=="number"||!Number.isFinite(x)||typeof z!=="number"||!Number.isFinite(z))
    throw new WorldFault("InvalidProposal","Expected finite reservation coordinates");
  return [x,z];
}

/**
 * Worker/host proposal decoding is separate from director request decoding.
 * Never accept extra event payload fields as arbitrary authoritative state.
 * The exact supported event schema is normalized before pure reduction.
 * @param input - Unknown proposal data. @returns Detached immutable typed proposal.
 */
export function decodeProposal(input:unknown):Proposal {
  const value=record(decodeStrictJson(canonicalJson(input)),["events","bindings"]);
  // A verified existing-only success can change the command log without
  // emitting a domain event. The writer decides whether to append a batch.
  if(!Array.isArray(value.events))throw new WorldFault("InvalidProposal","Expected proposal event list");
  const events:WorldEvent[]=value.events.map((raw:unknown,index:number):WorldEvent=>{
    const path="/events/"+String(index);
    const tag=record(raw,["kind"],["entity","edge","evidence","transition","reservation","use","binding","constraint","mechanism"]);
    if(tag.kind==="Mechanism.Command") {
      const event=record(raw,["kind","mechanism"]);
      return {kind:tag.kind,mechanism:decodeMechanismWrite(event.mechanism)};
    }
    if(tag.kind==="Constraint.Append") {
      const event=record(raw,["kind","constraint"]);
      const value=record(event.constraint,["schemaVersion","owner","type","catalog","revision","intent","digest","data"]);
      const {catalog,revision,intent,data}=value;
      // Outer extension fields would bypass both the digest and the installed decoder.
      // The bounded strict-JSON round trip above has already detached the entire body.
      if(value.schemaVersion!==1||typeof revision!=="number"||!Number.isSafeInteger(revision)||revision<1||
         !digest(catalog)||!digest(intent)||!digest(value.digest)||data===null||typeof data!=="object"||Array.isArray(data))
        throw new WorldFault("InvalidProposal","Invalid constraint witness");
      return {kind:tag.kind,constraint:{
        schemaVersion:1,owner:parseDurableId(value.owner,path+"/constraint/owner"),
        type:parseSymbol(value.type,path+"/constraint/type"),catalog,revision,intent,
        digest:value.digest,data:data as Readonly<Record<string,unknown>>,
      }};
    }
    if(tag.kind==="Asset.Bind") {
      const event=record(raw,["kind","binding"]);
      return {kind:tag.kind,binding:assetBinding(event.binding,path+"/binding")};
    }
    if (tag.kind === "Reservation.Use") {
      const event = record(raw, ["kind", "use"]);
      const use = record(event.use, ["id", "obligation", "frame", "bounds", "claims", "witness", "recipe", "catalog", "verifiedRevision"]);
      const footprint = record(use.bounds, ["min", "max"]);
      const bounds = { min: xz(footprint.min), max: xz(footprint.max) };
      planarTicks(bounds, path + "/use/bounds");
      const { catalog, claims, recipe, witness, verifiedRevision } = use;
      if (
        !Array.isArray(claims) || claims.length < 1 || claims.length > maxUseSources ||
        typeof verifiedRevision !== "number" || !Number.isSafeInteger(verifiedRevision) || verifiedRevision < 1 ||
        !digest(recipe) || !digest(witness) || !digest(catalog)
      )
        throw new WorldFault("InvalidProposal", "Invalid reservation use");
      const sources = claims.map((claim: unknown, index: number) => parseDurableId(claim, path + "/use/claims/" + String(index)));
      if (sources.some((id, i) => i > 0 && id <= (sources[i - 1] ?? "")))
        throw new WorldFault("InvalidProposal", "Reservation use claims must be unique and ordered");
      return { kind: tag.kind, use: {
        id: parseDurableId(use.id, path + "/use/id"),
        obligation: parseDurableId(use.obligation, path + "/use/obligation"),
        frame: parseDurableId(use.frame, path + "/use/frame"),
        claims: sources, bounds, catalog, verifiedRevision, witness, recipe,
      } };
    }
    if(tag.kind==="Reservation.Claim") {
      const event=record(raw,["kind","reservation"]);
      const reservation=record(event.reservation,["id","owner","obligation","frame","bounds","verifiedRevision","catalog","witness"]);
      const footprint=record(reservation.bounds,["min","max"]);
      const bounds={min:xz(footprint.min),max:xz(footprint.max)};
      planarTicks(bounds,path+"/reservation/bounds");
      const {verifiedRevision,catalog,witness}=reservation;
      if(typeof verifiedRevision!=="number"||!Number.isSafeInteger(verifiedRevision)||verifiedRevision<1||!digest(catalog)||!digest(witness))
        throw new WorldFault("InvalidProposal","Invalid reservation evidence stamp");
      return {kind:tag.kind,reservation:{
        id:parseDurableId(reservation.id,path+"/reservation/id"),owner:parseDurableId(reservation.owner,path+"/reservation/owner"),
        obligation:parseDurableId(reservation.obligation,path+"/reservation/obligation"),frame:parseDurableId(reservation.frame,path+"/reservation/frame"),
        bounds,verifiedRevision,catalog,witness,
      }};
    }
    if(tag.kind==="Catalog.Update") {
      const event=record(raw,["kind","transition"]);
      const {previous,next}=record(event.transition,["previous","next"]);
      if(!digest(previous)||!digest(next)||previous===next)
        throw new WorldFault("InvalidProposal","Invalid catalog transition pins");
      return {kind:tag.kind,transition:{previous,next}};
    }
    if(tag.kind==="Scope.Close") {
      const event=record(raw,["kind","evidence"]);
      const evidence=record(event.evidence,["scope","witness"]);
      const scope=record(evidence.scope,["owner","relation","direction"]);
      if(scope.direction!=="out"&&scope.direction!=="in")throw new WorldFault("InvalidProposal","Unknown relation scope direction");
      if(!digest(evidence.witness))throw new WorldFault("InvalidProposal","Invalid scope witness digest");
      return {kind:tag.kind,evidence:{scope:{owner:parseDurableId(scope.owner,path+"/evidence/scope/owner"),relation:parseSymbol(scope.relation,path+"/evidence/scope/relation"),direction:scope.direction},witness:evidence.witness}};
    }
    if(tag.kind==="Relation.Add"||tag.kind==="Relation.Remove") {
      const event=record(raw,["kind","edge"]);
      const edge=record(event.edge,["from","relation","to"]);
      return {kind:tag.kind,edge:{from:parseDurableId(edge.from,path+"/edge/from"),relation:parseSymbol(edge.relation,path+"/edge/relation"),to:parseDurableId(edge.to,path+"/edge/to")}};
    }
    const event=record(raw,["kind","entity"]);
    if(event.kind==="Entity.Destroy")return {kind:event.kind,entity:parseDurableId(event.entity,path+"/entity")};
    if(event.kind!=="Entity.Genesis")throw new WorldFault("InvalidProposal","Unsupported event kind");
    const entity=record(event.entity,["id","types"],["design","subject"]);
    if(!Array.isArray(entity.types)||entity.types.length===0)throw new WorldFault("InvalidProposal","Expected nonempty entity type set");
    const types=entity.types.map((type:unknown,i:number)=>parseSymbol(type,path+"/entity/types/"+String(i))).sort();
    if(new Set(types).size!==types.length)throw new WorldFault("InvalidProposal","Duplicate entity type");
    const subject=entity.subject===undefined?undefined:record(entity.subject,["continuity","subject"]);
    return {kind:event.kind,entity:{
      id:parseDurableId(entity.id,path+"/entity/id"),types,
      ...(entity.design===undefined?{}:{design:parseSymbol(entity.design,path+"/entity/design")}),
      ...(subject===undefined?{}:{subject:{continuity:parseDurableId(subject.continuity,path+"/entity/subject/continuity"),subject:parseSymbol(subject.subject,path+"/entity/subject/subject")}}),
    }};
  });
  if(typeof value.bindings!=="object"||value.bindings===null||Array.isArray(value.bindings))throw new WorldFault("InvalidProposal","Expected role binding record");
  const bindings:Record<string,DurableId>=Object.fromEntries(Object.entries(value.bindings as Readonly<Record<string,unknown>>).map(([key,id])=>[parseLocalId(key,"/bindings"),parseDurableId(id,"/bindings/"+key)]));
  return freezeWorldData({events,bindings});
}
