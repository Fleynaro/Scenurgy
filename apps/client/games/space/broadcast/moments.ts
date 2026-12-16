import { utility, type Battle } from "../battle";
import type { SpaceEvent, SpacePose, Vec3 } from "../physics";

/** Only rendered cue fields are observed. Nothing here contacts the clock or solver. */
export interface Cue {
  readonly event: Pick<SpaceEvent, "kind" | "exchange" | "field"> & Partial<Pick<SpaceEvent,"position" | "id">>;
  readonly age: number;
}

/** Occurrence IDs persist even across a reverse angle: multiple hulls can
 * have exactly the same model. Do not equate picture direction with faction. */
export interface Pair {
  readonly from: number;
  readonly to: number;
}
export interface Story extends Pair {
  readonly beat: "Crossing" | "Pursuit" | "On board" | "Reverse" | "Release" | "Loss" | "Flyby" | "Breakaway" | "Flash";
  readonly started: number;
  /** A brief subjective reaction is distinct from seeing the other ship.
   * Keep the original contact point; it is not attached to the actor. */
  readonly reaction?: Vec3;
  /** A real, stationary presentation flash, retained for its visible lifetime. */
  readonly burst?: Vec3;
  /** A cosmetic display socket, relative to the centered model only. */
  readonly light?: Vec3;
}

/** @param p - Mounted ship centre and attitude.
 * @param partner - The other subject of an already-rendered event.
 * @returns Cosine about the native cockpit's +Z axis. A partner outside
 * the central window cannot motivate a cut to the forward-facing seat. */
export function windowCosine(p: SpacePose, partner: SpacePose) {
  const {x,y,z,w} = p.rotation;
  const dx = partner.position.x - p.position.x;
  const dy = partner.position.y - p.position.y;
  const dz = partner.position.z - p.position.z;
  return (2*(x*z+w*y)*dx + 2*(y*z-w*x)*dy + (1-2*(x*x+y*y))*dz)
    / Math.max(0.001,Math.hypot(dx,dy,dz));
}

/** @param pair - Occurrences already on air. @param other - New public cue.
 * @returns True for either direction of the same exchange, never another
 * occurrence of the same two classes or just one shared performer. */
export function linked(pair: Pair, other: Pair) {
  return (pair.from===other.from && pair.to===other.to)
    || (pair.from===other.to && pair.to===other.from);
}

/** @param battle - Static cast. @param poses - Current presentation sample.
 * @param cues - The transient effects already on screen. @param cabin - Mounted seats.
 * @param previous - Last pair shown, discouraged when another story is available.
 * @param patient - During the first part of a hold, wait for a readable wing
 * exchange instead of spending every opening on widely separated capitals.
 * @returns A fresh live exchange only. Never infer events from pose alone. */
export function opening(
  battle: Battle, poses: readonly SpacePose[], cues: readonly Cue[],
  cabin:(i:number)=>boolean, previous: Pair | undefined, patient:boolean
) {
  let best: { from: number; to: number; pursuit: boolean } | undefined;
  let rank = -Infinity;
  for (const {event,age} of cues) {
    const e=event.exchange;
    if (event.kind!=="launch" || !e || age<0 || age>Math.min(0.29,e.duration*0.42)) continue;
    const a=poses[e.from], b=poses[e.to];
    const left=battle.parts[e.from], right=battle.parts[e.to];
    if(!a?.integrity || !b?.integrity || a.disabled || b.disabled ||
       !left || !right || left.ally===right.ally || utility(left.duty) || utility(right.duty)) continue;
    const wing = !left.capital && !right.capital;
    const first = windowCosine(a,b), second = windowCosine(b,a);
    const pursuit = wing && first>0.85 && second < -0.5;
    const both = cabin(e.from) && cabin(e.to);
    const distance = Math.hypot(
      a.position.x-b.position.x,a.position.y-b.position.y,a.position.z-b.position.z
    );
    // Prefer a legible two-shot where we can stay with this pair, not
    // the most dramatic score change on another ship halfway through a cut.
    const short = distance < 180*battle.scale;
    if(patient && (!wing || (!pursuit && !both && (!short || first<0.44)))) continue;
    const score = (wing ? 6 : left.capital && right.capital ? 2 : 0)
      + (pursuit ? 3 : 0) + (short ? 1 : 0)
      + (both ? 1.8 : 0) + (cabin(e.from) && first>0.88 ? 1.4 : 0)
      + (cabin(e.to) && second>0.88 ? 1.2 : 0)
      - (previous && linked(previous,e) ? 3 : 0) - 2*age/e.duration;
    if(score>rank) {rank=score; best={from:e.from,to:e.to,pursuit};}
  }
  return best;
}

/** @param pair - Current scene. @param now - Match seconds.
 * @param cues - Active presentations. @param after - Previous cut in match seconds.
 * @returns True only for new evidence on this axis (a new pass or visible
 * arrival). An old launch cannot pay for every angle of a sequence. */
export function continues(pair: Pair, now: number,cues:readonly Cue[],after:number) {
  return cues.some(({event,age})=>event.exchange && linked(pair,event.exchange)
    && now-age>after+0.001 && age>=0 && age<0.36
    && ((event.kind==="launch" && age<event.exchange.duration) || event.kind==="hit"));
}


/** @param pair - Two already established subjects.
 * @param poses - Occurrences in the mounted scene.
 * @param cues - The live effects, including actual settled arrivals.
 * @param now - Match seconds. @param after - Time of the previous cut.
 * @param seen - Bitset of seats already covered in this story.
 * @param cabin - Presence of the Near station, not a visibility shortcut.
 * @returns The receiving crew's perspective only if a real, recent flash
 * is on that same ship. An effect on its far side can motivate a reaction,
 * never a claim that the other ship is visible through a forward window. */
export function reaction(
  pair: Pair, poses: readonly SpacePose[], cues: readonly Cue[],
  now: number, after: number, seen: number, cabin: (index: number) => boolean,
) {
  for (let i=cues.length - 1; i>=0; i--) {
    const cue=cues[i];
    if (!cue || cue.age<0 || cue.age>0.24 || now-cue.age<=after+0.001) continue;
    const {event}=cue;
    const e=event.exchange;
    if (event.kind!=="hit" || event.field || !e || !event.position || !linked(pair,e)) continue;
    const bit=e.to===pair.from ? 1 : 2;
    if ((seen&bit) || !event.id || event.id!==poses[e.to]?.id || !cabin(e.to)) continue;
    return {subject:e.to, other:e.from, bit, point:event.position};
  }
  return undefined;
}
