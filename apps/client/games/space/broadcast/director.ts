import { draw, utility, type Battle } from "../battle";
import type { SpacePose, Vec3 } from "../physics";
import { continues, linked, opening, passOpener, passReceipt, reaction, windowCosine, type Cue, type Pair, type PassReceipt, type Story } from "./moments";

type Pulse = NonNullable<Cue["event"]["exchange"]>;

export type Angle = "Fleet" | "Capital" | "Wing" | "Cockpit" | "Exchange";
export interface Shot {
  readonly angle: Angle;
  readonly subject: number;
  readonly other: number;
  readonly sign: number;
  readonly at: number;
  readonly duration: number;
  /** A cut in a live sequence, not a second simulation or a scripted replay. */
  readonly story?: Story;
  /** A decorative streak's birth point and either a fixed picture end
   * or the visible receiving drawing's bounds. */
  readonly streak?: {readonly start:Vec3; readonly born:number; readonly duration:number; readonly to:number; readonly end?:Vec3};
}

const length = { Fleet: 2.45, Capital: 3.2, Wing: 2.9, Cockpit: 2.1, Exchange: 2.2 };

/** A single read-only edit. The staging loop supplies the *same* visible cues
 * as the renderer. The state machine never asks a performer to make a move. */
export class Director {
  private current: Shot | undefined;
  private sequence = 0;
  private lastSide = false;
  private lastIndex = -1;
  private requested = false;
  private streakEvent: Cue["event"] | undefined;
  private finished = false;
  private wideAt = 0;
  private chapters = 0;
  private previous: Pair | undefined;
  private seen = 0;
  private heard = new WeakSet<Cue["event"]>();
  private opened = new WeakSet<Pulse>();
  /** A promoted two-shot is paid off by its own pulse, not by an older
   * receipt or another event between the same two performers. */
  private promoted: { exchange: Pulse; due: number; landed?: PassReceipt } | undefined;
  private readonly recentPasses: PassReceipt[] = [];

  /** Bounded read-only observer trace; never inputs to the fixed clock. */
  get passReceipts(): readonly PassReceipt[] { return this.recentPasses; }
  private readonly modelsShown = new Map<Angle, string>();
  constructor(
    private readonly battle: Battle,
    private readonly models: readonly string[] = [],
  ) {}

  get shot() { return this.current; }

  /** V/C/Next intentionally breaks continuity, but never changes the match. */
  next() { this.requested = true; }

  /** Restart may reuse occurrence IDs, so discard even the last pair. */
  reset() {
    this.current = this.previous = undefined;
    this.streakEvent = undefined;
    this.sequence = this.wideAt = this.chapters = this.seen = 0;
    this.modelsShown.clear();
    this.heard = new WeakSet();
    this.opened = new WeakSet();
    this.promoted = undefined;
    this.recentPasses.length = 0;
    this.lastSide = this.requested = this.finished = false;
    this.lastIndex = -1;
  }

  /** @param now - Session seconds, not performance.now().
   * @param poses - The visible frame in occurrence order.
   * @param cues - The very same transient exchanges as the beam renderer.
   * @param cabin - True only with a live, mounted Near station.
   * @param final - A neutral closing view follows the last capital loss.
   * @param twoShot - The native rig confirms both mounted occurrences fit
   * a readable exterior separation. No native rig means no Clear cut.
   * @returns A stable cut until an edit or a safety fallback. */
  frame(
    now: number,
    poses: readonly SpacePose[],
    cues: readonly Cue[],
    cabin: (i: number, pose?:SpacePose, partner?:SpacePose, hold?:boolean) => boolean,
    final = false,
    twoShot?: (from: number, to: number, a: SpacePose, b: SpacePose) => boolean,
  ): Shot {
    for(const cue of cues) {
      if(this.heard.has(cue.event)) continue;
      const pass=passReceipt(cue,now,poses);
      if(!pass) continue;
      this.heard.add(cue.event);
      if(this.recentPasses.length>=12) this.recentPasses.shift();
      this.recentPasses.push(pass);
      if(this.promoted && this.promoted.exchange===cue.event.exchange &&
         Math.abs(pass.at-this.promoted.due)<0.05) this.promoted.landed=pass;
    }
    const alive = (i: number) => !!poses[i]?.integrity && !poses[i]?.disabled;
    const current=this.current;
    // Keep an active stroke within the aperture while both actors move.
    // Replacing metadata is not a cut; the lens and elapsed hold continue.
    const stroke = (story:Story) => {
      let first: { event: Cue["event"]; view: NonNullable<Shot["streak"]> } | undefined;
      for(const {event,age} of cues) {
        const e=event.exchange;
        if(this.promoted && e!==this.promoted.exchange) continue;
        if(e && event.kind==="launch" && event.position && linked(e,story)
           && age>=0 && age<e.duration) {
          // Signals retains this actual event object for its lifetime.
          // Reuse its first observed address/clock exactly across lens edits;
          // a new pulse has its own identity even on the same display socket.
          const view=(this.streakEvent===event && this.current?.streak) || {
            start:event.position,born:now-age,duration:e.duration,to:e.to,
            ...(e.pass && event.end && {end:event.end}),
          };
          const shown={event,view};
          if(e.pass && event.end) return shown;
          first??=shown;
        }
      }
      return first;
    };
    const recent = current?.story && stroke(current.story);
    if(current && recent && recent.event!==this.streakEvent) {
      this.streakEvent=recent.event;
      this.current={...current,streak:recent.view};
    }
    const old = this.current;
    const manual = this.requested;
    const closing = final && !this.finished;
    this.requested = false;
    this.finished = final;
    const { parts, seed } = this.battle;
    const compose = (angle: Angle, subject = -1, other = -1, story?: Story,
      duration?: number, promotion?: { exchange: Pulse; remaining: number }) => {
      this.promoted=promotion ? {exchange:promotion.exchange,due:now+promotion.remaining} : undefined;
      const n = this.sequence++;
      const streak=story && stroke(story);
      this.streakEvent=streak?.event;
      this.current = {
        angle, subject, other, at: now,
        sign: story && story.started===old?.story?.started ? old.sign : draw(seed, n, -43) < 0.5 ? -1 : 1,
        duration: duration ?? length[angle] + draw(seed, n, -44) * 0.44,
        ...(story && {story}),
        ...(streak && {streak:streak.view}),
      };
      if(angle==="Fleet"){this.wideAt=now; this.chapters=0;}
      const model = this.models[subject];
      if (model) this.modelsShown.set(angle, model);
      const part = parts[subject];
      if (part) {
        this.lastSide = part.ally;
        this.lastIndex = subject;
      }
      return this.current;
    };
    if (!old || closing) return compose("Fleet");
    if(final && !manual) return old;
    const age=now-old.at;
    const scene=old.story;
    const valid = (old.subject<0 || alive(old.subject)) && (old.other<0 || alive(old.other))
      && (old.angle!=="Cockpit" || cabin(old.subject));
    // Do not wait out a wide shot while the only readable pass expires.
    // No ongoing chapter, manual choice or final shot may be displaced.
    if(!manual && !final && !scene && old.angle==="Fleet" && age>=1.9 && twoShot) {
      const offer=passOpener(this.battle,poses,cues,twoShot,this.opened);
      if(offer) {
        const {from,to}=offer.exchange;
        this.opened.add(offer.exchange);
        this.previous={from,to};
        this.seen=0; this.chapters++;
        return compose("Wing",from,to,{from,to,started:now,beat:offer.beat},offer.remaining,offer);
      }
    }
    if(scene && !manual) {
      const {from,to,started,beat}=scene;
      if(beat==="Loss") return age<old.duration ? old : compose("Fleet");
      if(!alive(from) || !alive(to)) {
        // Keep a real dispersal in the frame rather than cutting away at
        // exactly the useful instant. Never remain inside a retired cockpit.
        for(const {event,age:fade} of cues) {
          if(event.kind!=="disabled" || !event.position || fade>=1.2) continue;
          const lost=[from,to].find(i=>!alive(i) && poses[i]?.id===event.id);
          if(lost===undefined) continue;
          const survivor=lost===from ? to : from;
          if(alive(survivor))
            return compose("Exchange",survivor,-1,{...scene,beat:"Loss",burst:event.position},1.42-fade);
        }
        return compose("Fleet");
      }
      if(beat==="Clear") {
        // A closing view of the original pair keeps the result readable;
        // do not immediately jump to another actor after the flourish.
        return age<old.duration ? old : compose("Exchange",to,from,{from,to,started,beat:"Release"},1.2);
      }
      if(beat==="Release" || beat==="Breakaway") {
        if(age<old.duration) return old;
        if(this.chapters>=2 || now-this.wideAt>=10) return compose("Fleet");
      } else {
        const a=poses[from], b=poses[to];
        if(!a || !b) return compose("Fleet");
        const left=windowCosine(a,b), right=windowCosine(b,a);
        const canShow=twoShot?.(from,to,a,b)===true;
        if(this.promoted) {
          const {landed,due}=this.promoted;
          if(!canShow || now>due+0.18) return compose("Fleet");
          if(!landed || age<0.31 || now<landed.at) return old;
          return compose("Exchange",to,from,{from,to,started,beat:"Clear",cleared:landed},1.42);
        }
        // A matched result may arrive during a cosmetic insert or subjective
        // turn. Let the brief shot register, then retain the same axis; don't
        // wait a full normal cockpit hold and miss the real settlement.
        const floor=beat==="Flash"?0.22:old.angle==="Cockpit"?0.32:0.33;
        let pass: PassReceipt | undefined;
        if(canShow && age>=floor && now-started<5.70) {
          for(let i=this.recentPasses.length-1;i>=0;i--) {
            const p=this.recentPasses[i];
            if(p && linked(scene,p) && p.at>=started && p.at>=old.at-0.10 &&
              now-p.at>=0 && now-p.at<0.40) {pass=p; break;}
          }
        }
        if(pass) return compose("Exchange",pass.to,pass.from,{
          from,to,started,beat:"Clear",cleared:pass,
        },1.42);
        // Keep a readable existing exterior when the same pair has a real
        // live no-score streak. Do not label it Clear before it resolves, or
        // interrupt this useful view for a competing ordinary hit/insert.
        if(canShow && valid && old.angle!=="Cockpit" && beat!=="Flash" &&
           now-started<5.70 && age<old.duration+0.51 &&
           cues.some(({event,age:time})=>event.kind==="launch" && event.exchange?.pass &&
              linked(scene,event.exchange) && time>=0 && time<event.exchange.duration &&
              now-time>=started-0.30)) return old;
        const first=old.subject===from;
        const seat=old.angle==="Cockpit";
        const obscured=seat && !scene.reaction && ((first ? left : right)<0.45
           || !cabin(old.subject,poses[old.subject],poses[old.other],true));
        // A very short insert is allowed only on a new live flare with
        // a real Near presentation marker. It is not a reason to interrupt
        // an opening or stay on an empty detail for the rest of the beat.
        if(beat==="Flash" && age<old.duration && valid) return old;
        // Enter through a tighter cone than the exit threshold. Holding an
        // empty canopy while the action moves astern is worse than cutting.
        const newBeat=continues(scene,now,cues,old.at);
        if(valid && !obscured && age<old.duration && now-started<5.2) {
          if(age<0.72 || !newBeat) return old;
          for(const [index,other,side,value] of [[from,to,1,left],[to,from,2,right]] as const) {
            if((this.seen&side) || !cabin(index,poses[index],poses[other]) || value<0.62) continue;
            this.seen|=side;
            return compose("Cockpit",index,other,{from,to,started,beat:"On board"},1.65);
          }
          // A pilot can react to an actual hit from behind. This angle
          // belongs to the affected ship and ends promptly, even if the
          // other actor never crosses in front of this canopy.
          const reply=reaction(scene,poses,cues,now,old.at,this.seen,cabin);
          if(reply) {
            this.seen|=reply.bit;
            return compose("Cockpit",reply.subject,reply.other,
              {from,to,started,beat:"On board",reaction:reply.point},1.26);
          }
          if(!(this.seen&8) && !seat && age>1.02) {
            for(const {event,age:flashAge} of cues) {
              const e=event.exchange;
              if(!e || !event.position || event.kind!=="launch" || flashAge<0 || flashAge>0.065
                || !linked(scene,e) || !cabin(e.from)) continue;
              const light=parts[e.from]?.light;
              if(!light || Math.hypot(light.x,light.y,light.z)<0.05) continue;
              this.seen|=8;
              return compose("Exchange",e.from,e.to,{...scene,beat:"Flash",light},0.52);
            }
          }
          // No native window on this side: look back along the same action
          // from near the other hull, without crossing the screen axis.
          if(!(this.seen&4) && age>=0.97) {
            this.seen|=4;
            return compose("Exchange",to,from,{from,to,started,beat:"Reverse"},1.6);
          }
          return old;
        }
        const worn = (a.integrity < 0.36 || b.integrity < 0.36);
        const openingOut = (a.position.x-b.position.x)*(a.velocity.x-b.velocity.x)
          +(a.position.y-b.position.y)*(a.velocity.y-b.velocity.y)
          +(a.position.z-b.position.z)*(a.velocity.z-b.velocity.z)>0;
        const beatOut = worn && openingOut ? "Breakaway":"Release";
        return compose("Exchange",from,to,{from,to,started,beat:beatOut},beatOut==="Breakaway"?1.65:1.2);
      }
    }

    // Give each establishing image time to register, then sample the event
    // stream every presented frame, not once per old five-shot rotation.
    const holding = valid && !manual && age<old.duration;
    if(holding && (old.angle==="Fleet" || age<1.20 || old.angle==="Cockpit")) return old;
    if(!manual && !final && old.angle!=="Fleet") {
      const pair=opening(this.battle,poses,cues,cabin,this.previous, holding && age<2.1, twoShot);
      if(pair) {
        const {from,to,pursuit}=pair;
        this.previous={from,to};
        this.seen=0; this.chapters++;
        const wing=!parts[from]?.capital && !parts[to]?.capital;
        return compose(wing?"Wing":"Exchange",from,to,
          {from,to,started:now,beat:pursuit?"Pursuit":wing?"Crossing":"Flyby"},2.15);
      }
    }
    if(holding) return old;
    if(!manual && (old.angle==="Exchange" || now-this.wideAt>=10)) return compose("Fleet");
    if(manual && old.angle==="Wing" && alive(old.subject) && cabin(old.subject)) {
      if(scene && alive(old.other)) {
        this.seen|=1;
        return compose("Cockpit",old.subject,old.other,{...scene,beat:"On board"});
      }
      return compose("Cockpit",old.subject);
    }

    // Between real events return to context. A manual cut still has a useful
    // wing/seat choice when a battle is quiet. Do not invent a pair or a hit.
    const heat = new Float32Array(parts.length);
    for(const {event,age} of cues) {
      const e=event.exchange;
      if(!e) continue;
      const live=Math.max(0,1-age);
      heat[e.from]=Math.max(heat[e.from]??0,live);
      heat[e.to]=Math.max(heat[e.to]??0,live+(event.field?0.6:0.2));
    }
    const kind = old.angle==="Fleet" || old.angle==="Cockpit" ? "Capital":"Wing";
    let best=-Infinity, index=-1;
    for(const [i,part] of parts.entries()) {
      if(!alive(i) || (kind==="Capital")!==part.capital) continue;
      const rating=(heat[i]??0)+draw(seed,i,this.sequence+1001)*0.45
        -(this.models[i] && this.models[i]===this.modelsShown.get(kind)?1.2:0)
        +(part.ally!==this.lastSide?0.7:0)-(i===this.lastIndex?1:0)
        +(kind==="Wing" && cabin(i)?(manual?6:1.2):0)
        -(utility(part.duty)?1.8:0);
      if(rating>best){best=rating; index=i;}
    }
    return index<0 ? compose("Fleet"):compose(kind,index);
  }
}
