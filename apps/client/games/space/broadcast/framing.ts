import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Hull } from "../fleet";
import type { SpacePose, Vec3 } from "../physics";
import type { FlightMount } from "../mount";
import type { Shot } from "./director";

/** The camera draws in exactly the same floating origin as the mounts.
 * Every actor is photographed, never repositioned. Wide and two-ship
 * shots fit oriented bounds rather than a fixed distance or model names. */
export class CameraRig {
  private readonly eye = Vector3.Zero();
  private readonly body = Quaternion.Identity();
  private readonly lens = Quaternion.Identity();
  private readonly inverse = Quaternion.Identity();
  private readonly p = Vector3.Zero();
  private readonly lo = Vector3.Zero();
  private readonly hi = Vector3.Zero();
  private glass: FlightMount["cabin"];
  private lastCut: number | undefined;
  private shown = 0;
  private yaw = 0;
  private pitch = 0;
  private boom = 0;
  private glanceX = 0;
  private glanceY = 0;
  private readonly reduced =
    typeof matchMedia!=="undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(
    private readonly camera: TargetCamera,
    private readonly ships: readonly Pick<Hull, "half" | "center">[],
    private readonly mounts: readonly Pick<FlightMount, "cabin" | "lod">[],
  ) {
    camera.rotationQuaternion = this.lens;
    camera.updateUpVectorFromRotation = true;
    camera.maxZ = Math.max(50000, camera.maxZ);
  }
  /** @param i - Proposed seat. @param pose - Presented occurrence.
   * @param partner - Other performer at the cut. @param hold - Looser
   * exit than entry, so a moving ship crossing the edge won't cause chatter.
   * @returns A real station, and when supplied, a partner inside the central
   * window at the actual aspect ratio, not just anywhere ahead of the hull. */
  readonly cabin = (i: number, pose?: SpacePose, partner?: SpacePose, hold=false) => {
    const mount=this.mounts[i], ship=this.ships[i];
    if(mount?.lod!=="near" || !mount.cabin || !ship) return false;
    if(!pose || !partner) return true;
    const q=pose.rotation;
    this.inverse.set(-q.x,-q.y,-q.z,q.w);
    const a=pose.position, b=partner.position;
    const [x,y,z]=mount.cabin.eye;
    const p=this.p.set(b.x-a.x,b.y-a.y,b.z-a.z);
    p.rotateByQuaternionToRef(this.inverse,p);
    p.addInPlaceFromFloats(ship.center[0]-x,ship.center[1]-y,ship.center[2]-z);
    // Compose in the actual 72° vertical lens. A 16:9 windscreen admits
    // useful lateral motion well beyond a small circular nose cone.
    const margin=p.z*Math.tan(1.26/2)*(hold?0.83:0.63);
    return p.z>0 && Math.abs(p.y)<margin
      && Math.abs(p.x)<margin*this.camera.getEngine().getAspectRatio(this.camera);
  };
  /** True only when the two already-mounted live drawings have a readable
   * exterior axis. A tiny distant silhouette or a degenerate vertical
   * bearing must not be advertised as a clear on-screen near miss. */
  readonly twoShot=(from:number,to:number,a:SpacePose,b:SpacePose)=>{
    if(from===to || a.disabled || b.disabled || !a.integrity || !b.integrity ||
      !this.mounts[from]?.lod || !this.mounts[to]?.lod) return false;
    const lead=this.ships[from], reply=this.ships[to];
    if(!lead || !reply) return false;
    const size=Math.min(Math.max(...lead.half),Math.max(...reply.half));
    const dx=b.position.x-a.position.x,dy=b.position.y-a.position.y,dz=b.position.z-a.position.z;
    const distance=Math.hypot(dx,dy,dz);
    const screenHeight=this.camera.getEngine().getRenderHeight();
    // Conservative exterior separation expressed in existing drawing radii
    // plus a lower screen-space bound on the smaller hull.
    return Number.isFinite(distance) && Number.isFinite(size) && size>0 &&
      distance>Math.max(2,size*0.42) && Math.hypot(dx,dz)>distance*0.12 &&
      distance/size<Math.min(58,screenHeight/14);
  };
  clear() {
    this.glass?.inside(false);
    this.glass = undefined;
    this.lastCut=undefined;
  }

  /** @param offset - A world-space view direction, not a world point.
   * @param yaw - Signed angle off the two-shot axis. Both forward and
   * reverse shots keep its sine on the same side of the edit line.
   * @param lift - Small horizon tilt. @param roll - Lens bank in radians.
   * @param dt - Simulated seconds; a negative interval initializes a cut.
   * Preserve bearing across near-vertical passes. Heading changes are
   * bounded even if two actors cross in a single presented frame. */
  private track(offset:Vector3,yaw:number,lift:number,roll:number,dt:number) {
    const horizontal=Math.hypot(offset.x,offset.z);
    const heading=horizontal<0.5 && dt>=0 ? this.yaw : Math.atan2(offset.x,offset.z)+yaw;
    const tilt=Math.max(-1.13,Math.min(1.13,lift-Math.cos(yaw)*Math.atan2(offset.y,horizontal)));
    if(dt<0) {this.yaw=heading; this.pitch=tilt;}
    else {
      const rate=this.reduced?0.48:1.04;
      const ease=-Math.expm1(-dt*5);
      const turn=heading-this.yaw;
      this.yaw+=Math.max(-rate*dt,Math.min(rate*dt,ease*Math.atan2(Math.sin(turn),Math.cos(turn))));
      this.pitch+=Math.max(-rate*dt,Math.min(rate*dt,ease*(tilt-this.pitch)));
    }
    Quaternion.RotationYawPitchRollToRef(this.yaw,this.pitch,roll,this.lens);
  }

  /** @param shot - One continuous cut.
   * @param now - Fixed match time. @param poses - Display poses for this frame.
   * @param origin - Rebase after computing world-space framing. */
  frame(shot: Shot, now: number, poses: readonly SpacePose[], origin: Vec3) {
    const { subject, other, angle, sign } = shot;
    const { camera, lens, body, eye, p, lo, hi } = this;
    const t = Math.min(1, Math.max(0, (now - shot.at) / shot.duration));
    const ease=this.reduced ? 0.5:t*t*(3-2*t);
    const drift=(ease-0.5)*sign;
    const dt=this.lastCut!==shot.at ? -1:Math.max(0,now-this.shown);
    const main = poses[subject],
      ship = this.ships[subject];
    const glass = angle === "Cockpit" && this.cabin(subject) ? this.mounts[subject]?.cabin : undefined;
    if (glass !== this.glass) {
      this.clear();
      glass?.inside(true);
      this.glass = glass;
    }
    this.lastCut=shot.at; this.shown=now;
    if (main && ship) {
      const { x, y, z, w } = main.rotation;
      body.set(x, y, z, w);
      if (glass) {
        camera.fov = 1.26;
        camera.minZ = 0.032;
        lens.copyFrom(body);
        const [x, y, z] = glass.eye;
        eye.set(x - ship.center[0], y - ship.center[1], z - ship.center[2]);
        eye.rotateByQuaternionToRef(body, camera.position);
        camera.position.addInPlaceFromFloats(
          main.position.x - origin.x,
          main.position.y - origin.y,
          main.position.z - origin.z,
        );
        // Use the real mounted eye. A small head turn may follow a subject
        // through the windscreen, but never turn the entire station around.
        // On a reaction, glance towards the side of the real contact, then
        // settle back to neutral. Never follow a stale world-space marker.
        const partner=poses[other];
        if (!this.reduced && partner && shot.story) {
          const reaction=shot.story.reaction;
          if (!reaction || dt<0) {
            const focus=reaction ?? partner.position;
            p.set(focus.x-origin.x-camera.position.x,focus.y-origin.y-camera.position.y,
              focus.z-origin.z-camera.position.z);
            body.conjugateToRef(this.inverse);
            p.rotateByQuaternionToRef(this.inverse,p);
            const reach=Math.max(p.z,0.5);
            const turn=Math.max(-0.25,Math.min(0.25,Math.atan2(p.x,reach)*0.45));
            const tilt=Math.max(-0.14,Math.min(0.14,-Math.atan2(p.y,reach)*0.4));
            const follow=dt<0?1:-Math.expm1(-dt*5);
            this.glanceX+=(turn-this.glanceX)*follow;
            this.glanceY+=(tilt-this.glanceY)*follow;
          }
          const weight=reaction ? 0.62*Math.sin(Math.PI*t) : 0.55+0.45*ease;
          Quaternion.RotationYawPitchRollToRef(
            this.glanceX*weight,this.glanceY*weight,0,lens);
          body.multiplyToRef(lens,lens);
        }
        return;
      }
    }
    const light=shot.story?.light;
    if(shot.story?.beat==="Flash" && main && ship && light) {
      // Only a short lens insert of visible surface light. Use hull-space
      // bounds, not model IDs or a point placed by the camera. A recessed
      // marker may be hidden, so retain exterior coverage in that case.
      const [x,y,z]=ship.half;
      const edge=Math.max(Math.abs(light.x/x),Math.abs(light.y/y),Math.abs(light.z/z));
      if(edge>0.83) {
        const size=Math.hypot(x,y,z);
        const yaw=Math.atan2(-light.x,-light.z)+sign*0.18;
        const tilt=Math.atan2(light.y,Math.hypot(light.x,light.z))-0.11;
        Quaternion.RotationYawPitchRollToRef(yaw,tilt,0,lens);
        eye.set(0,0,-size*(0.78+0.18*ease)).rotateByQuaternionToRef(lens,eye);
        eye.addInPlaceFromFloats(light.x*0.9,light.y*0.9,light.z*0.9);
        eye.rotateByQuaternionToRef(body,camera.position);
        camera.position.addInPlaceFromFloats(main.position.x-origin.x,
          main.position.y-origin.y,main.position.z-origin.z);
        body.multiplyToRef(lens,lens);
        camera.fov=0.82;
        camera.minZ=0.036;
        return;
      }
    }
    const wide = angle === "Fleet";
    const story=shot.story;
    const pair = angle === "Exchange" || !!story;
    const pulling=story?.beat==="Release" || story?.beat==="Breakaway";
    const first = poses[story?.from??subject]?.position;
    const second = poses[story?.to??other]?.position;
    if(pair && first && second) {
      const a = story?.burst && story.from!==subject ? story.burst:first;
      const b = story?.burst && story.to!==subject ? story.burst:second;
      p.set(b.x-a.x,b.y-a.y,b.z-a.z);
      // The near ship fills the foreground; separation in depth enlarges
      // the streak. A reverse keeps both actors in the same screen order.
      const offset=story?.beat==="Reverse" ? Math.PI-0.81
        : pulling ? 0.87+0.38*ease
        : story?.beat==="Clear" ? 1.04+0.10*ease
        : story?.beat==="Pursuit" ? 0.76+0.09*ease : 0.89+0.14*ease;
      this.track(p,sign*offset,0.12+0.05*drift,this.reduced?0:0.045*sign,dt);
    } else if(wide) {
      Quaternion.RotationYawPitchRollToRef(0.31*sign+0.22*drift,
        0.39+0.06*drift,this.reduced?0:0.024*sign,lens);
    } else {
      // A quiet capital flyby looks over the hull toward the next real
      // capital for parallax, instead of orbiting an isolated model.
      let backdrop=-1;
      let scale=0;
      if(main && angle==="Capital") for(const [i,v] of poses.entries()) {
        const hull=this.ships[i];
        if(!hull || i===subject || v.shield===undefined || v.disabled) continue;
        const span=Math.hypot(...hull.half)/Math.max(1,Math.hypot(
          v.position.x-main.position.x,v.position.y-main.position.y,v.position.z-main.position.z));
        if(span>scale){scale=span; backdrop=i;}
      }
      const back=poses[backdrop]?.position;
      if(main && back) {
        p.set(back.x-main.position.x,back.y-main.position.y,back.z-main.position.z);
        this.track(p,sign*(0.49-ease*0.22),0.15-0.09*ease,0,dt);
      } else {
        Quaternion.RotationYawPitchRollToRef(sign*0.31+drift*0.19,0.17,0,lens);
        body.multiplyToRef(lens,lens);
      }
    }
    const aspect = Math.max(0.1, camera.getEngine().getAspectRatio(camera));
    camera.fov = wide ? 0.76 : pair ? (pulling?0.78:1.01) : angle === "Capital" ? 0.76 : 0.97;
    // The scoreboard occupies the top band. Fit the remaining aperture,
    // including portrait displays, rather than the entire canvas.
    const tangent = Math.tan(camera.fov * 0.5);
    const horizontal = tangent * aspect * 0.84,
      vertical = tangent * 0.67;
    lens.conjugateToRef(this.inverse);
    lo.setAll(Infinity);
    hi.setAll(-Infinity);
    const include=()=>{
        // A point at depth z permits eye x in [x-t(z-ez),x+t(z-ez)].
        // Intersect all such intervals in lens coordinates; using the
        // nearest z for every hull would make the rear fleet tiny.
        lo.x = Math.min(lo.x, p.x + horizontal * p.z);
        hi.x = Math.max(hi.x, p.x - horizontal * p.z);
        lo.y = Math.min(lo.y, p.y + vertical * p.z);
        hi.y = Math.max(hi.y, p.y - vertical * p.z);
        lo.z = Math.min(lo.z, p.z);
        hi.z = Math.max(hi.z, p.z);
    };
    // A streak starts at a fixed launch point, not at the moving actor.
    // The effect's moving endpoint is inside the receiver box. Interpolate
    // all eight corners from its birth point so the real stroke stays in
    // frame without holding the camera back on a stale point.
    const stroke=shot.streak;
    const fraction=stroke ? (now-stroke.born)/stroke.duration : 1;
    if(stroke?.end && fraction>=0 && fraction<1) {
      const {start,end}=stroke;
      const u=Math.max(0,fraction-0.055);
      p.set(start.x+(end.x-start.x)*u-origin.x,start.y+(end.y-start.y)*u-origin.y,start.z+(end.z-start.z)*u-origin.z);
      p.rotateByQuaternionToRef(this.inverse,p);
      include();
    }
    if(story?.burst) {
      p.set(story.burst.x-origin.x,story.burst.y-origin.y,story.burst.z-origin.z);
      p.rotateByQuaternionToRef(this.inverse,p);
      include();
    }
    for (const [i, pose] of poses.entries()) {
      if (!wide && i !== subject && i !== other) continue;
      const hull = this.ships[i];
      if (!hull || pose.disabled) continue;
      const q = pose.rotation;
      body.set(q.x, q.y, q.z, q.w);
      const [x, y, z] = hull.half;
      for (let corner = 0; corner < 8; corner++) {
        p.set(corner & 1 ? x : -x, corner & 2 ? y : -y, corner & 4 ? z : -z);
        p.rotateByQuaternionToRef(body, p);
        p.addInPlaceFromFloats(
          pose.position.x - origin.x,
          pose.position.y - origin.y,
          pose.position.z - origin.z,
        );
        if(stroke && !stroke.end && stroke.to===i && fraction>=0 && fraction<1) {
          const start=stroke.start;
          eye.set(start.x-origin.x,start.y-origin.y,start.z-origin.z);
          Vector3.LerpToRef(eye,p,Math.max(0,fraction-0.055),eye);
          const worldX=p.x,worldY=p.y,worldZ=p.z;
          eye.rotateByQuaternionToRef(this.inverse,p);
          include();
          p.set(worldX,worldY,worldZ);
        }
        p.rotateByQuaternionToRef(this.inverse, p);
        include();
      }
    }
    if (!Number.isFinite(lo.x)) {
      lo.setAll(-80);
      hi.setAll(80);
    }
    const fit = Math.max(
      1,
      (hi.z - lo.z) * 0.09,
      lo.z - (lo.x - hi.x) / (2 * horizontal),
      lo.z - (lo.y - hi.y) / (2 * vertical),
    );
    // Ease pushes but pull out immediately to protect the viewport.
    // Hold a little extra air at the end of the sequence before going wide.
    const goal=fit*(pulling?1.05+0.52*ease:1.025);
    this.boom=dt<0?goal:Math.max(fit,this.boom+(goal-this.boom)*-Math.expm1(-6*dt));
    const distance=this.boom;
    camera.minZ = Math.max(0.05, Math.min(4, distance * 0.002));
    eye.set((lo.x + hi.x) / 2, (lo.y + hi.y) / 2 + 0.035 * distance * tangent, lo.z - distance);
    eye.rotateByQuaternionToRef(lens, camera.position);
  }
}
