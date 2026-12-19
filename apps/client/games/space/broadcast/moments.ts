import { utility, type Battle } from "../battle";
import type { SpaceEvent, SpacePose, Vec3 } from "../physics";

/** Only rendered cue fields are observed. Nothing here contacts the clock or solver. */
export interface Cue {
  readonly event: Pick<SpaceEvent, "kind" | "exchange" | "field"> & Partial<Pick<SpaceEvent,"position" | "end" | "id">>;
  readonly age: number;
}

/** Occurrence IDs persist even across a reverse angle: multiple hulls can
 * have exactly the same model. Do not equate picture direction with faction. */
export interface Pair {
  readonly from: number;
  readonly to: number;
}
export interface PassReceipt extends Pair {
  /** Position in the native presentation clock, never wall time. */
  readonly at: number;
}
export interface Story extends Pair {
  readonly beat: "Crossing" | "Pursuit" | "On board" | "Reverse" | "Release" | "Loss" | "Flyby" | "Breakaway" | "Flash" | "Clear";
  readonly started: number;
  /** The actual actor pair and time that let the director name Clear. */
  readonly cleared?: PassReceipt;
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
 * @param twoShot - Existing native exterior fit check for ordinary wing cuts.
 * @returns A fresh live exchange only. Never infer events from pose alone. */
export function opening(
  battle: Battle, poses: readonly SpacePose[], cues: readonly Cue[],
  cabin:(i:number)=>boolean, previous: Pair | undefined, patient:boolean,
  twoShot?: (from:number,to:number,a:SpacePose,b:SpacePose)=>boolean,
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
    // Keep unfilmable ordinary openings out of the ranking; another native
    // scene can still use this cut without altering any producer state.
    if (wing && twoShot && !twoShot(e.from,e.to,a,b)) continue;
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
      + (pursuit ? 3 : 0) + (short ? 1 : 0) + (e.pass && wing ? 0.7 : 0)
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


/** Only an actual no-score resolution from the current pair can close a
 * chapter as Clear. A bank, ordinary launch or another pair never qualifies. */
export function cleared(pair: Pair, now:number, cues:readonly Cue[], after:number) {
  return cues.find(({event,age})=>event.kind==="pass" && event.exchange?.pass
    && linked(pair,event.exchange) && Number.isFinite(age) && age>=0 && age<0.35
    && now-age>after+0.001);
}

/** @returns Only a recent real no-score event on a native game occurrence.
 * Reject missing or mismatched IDs even if both captions use the same hull. */
export function passReceipt(cue: Cue, now: number, poses: readonly SpacePose[]): PassReceipt | undefined {
  const { event, age } = cue, e = event.exchange;
  const at = now-age;
  if(event.kind!=="pass" || event.field || !e?.pass || e.from===e.to ||
    !Number.isFinite(at) || at<0 || age<0 || age>=0.40 ||
    !event.id || poses[e.to]?.id!==event.id || !poses[e.from] ||
    !event.position || ![event.position.x,event.position.y,event.position.z].every(Number.isFinite))
    return undefined;
  return {from:e.from,to:e.to,at};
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

/** Camera-only editorial opportunity during a neutral wide view. Prefer
 * a pulse that will leave the frame soonest, without consulting the game
 * clock about future events. An actual settlement is still required. */
export function passOpener(
  battle: Battle, poses: readonly SpacePose[], cues: readonly Cue[],
  twoShot: (from:number,to:number,a:SpacePose,b:SpacePose)=>boolean,
  opened: WeakSet<NonNullable<Cue["event"]["exchange"]>>,
) {
  let best: { exchange: NonNullable<Cue["event"]["exchange"]>; remaining: number;
    beat: "Crossing" | "Pursuit" } | undefined;
  for (const {event,age} of cues) {
    const e=event.exchange;
    if(event.kind!=="launch" || !e?.pass || event.field || opened.has(e) ||
       !event.position || !event.end || !event.id ||
       !Number.isFinite(age) || age<0 || age>0.26 || !Number.isFinite(e.duration)) continue;
    const remaining=e.duration-age;
    if(remaining<0.31) continue;
    if(best) {
      const order=remaining-best.remaining || e.from-best.exchange.from || e.to-best.exchange.to;
      if(order>=0) continue;
    }
    const a=poses[e.from], b=poses[e.to];
    const left=battle.parts[e.from], right=battle.parts[e.to];
    if(!a?.integrity || !b?.integrity || a.disabled || b.disabled ||
       event.id!==a.id || a.id===b.id || !left || !right || left.ally===right.ally ||
       left.capital || right.capital || utility(left.duty) || utility(right.duty) ||
       ![event.position.x,event.position.y,event.position.z,event.end.x,event.end.y,event.end.z]
        .every(Number.isFinite) || !twoShot(e.from,e.to,a,b)) continue;
    const pursuit=windowCosine(a,b)>0.85 && windowCosine(b,a)<-0.5;
    best={ exchange:e, remaining, beat:pursuit?"Pursuit":"Crossing" };
  }
  return best;
}
