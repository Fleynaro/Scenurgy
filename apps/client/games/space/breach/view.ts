import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { plumeNoise, plumeStream } from "../../../gallery/rendering/plume-stream";
import type { impactResidue } from "../../impact-residue";
import type { SpacePose, Vec3 } from "../physics";
import { apertureBasis } from "./aperture";
import { BreachTimeline, maxBreaches } from "./timeline";

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view, projection;
uniform vec4 centres[${String(maxBreaches)}], axes[${String(maxBreaches)}], rises[${String(maxBreaches)}];
varying vec2 q;
varying vec3 pulse;
void main(){
  int slot=int(uv.x);
  vec4 c=centres[slot], a=axes[slot], r=rises[slot];
  gl_Position=vec4(2.,2.,2.,1.);
  if(c.w<=0.) return;
  // One anchored patch in the cavity, not a screen-space light or flare.
  // From the side or behind the hull, the rim and partitions occlude it.
  q=position.xy;
  gl_Position=projection*view*vec4(c.xyz+c.w*(q.x*a.xyz+q.y*r.xyz),1.);
  pulse=vec3(a.w,r.w,c.w);
}`;

const fragmentSource = `
precision highp float;
uniform sampler2D eddies;
varying vec2 q;
varying vec3 pulse;
void main(){
  float rr=dot(q,q);
  if(rr>=1.)discard;
  // Counter-moving noise gives a small intermittent amber flame behind
  // the dark edge. The phase seed varies across holes without frame RNG.
  float t=pulse.x, seed=pulse.y;
  vec2 p=vec2(seed,seed*.61)+q*.054;
  float n=.63*texture2D(eddies,p+vec2(.008,-.071)*t).r+
          .37*texture2D(eddies,p*2.67+vec2(-.017,-.115)*t).g;
  float phase=sin(3.6*t+seed*13.)+.33*sin(8.*t+seed*4.);
  float f=smoothstep(.07,.65,phase)*smoothstep(0.,.35,t)*(1.-smoothstep(7.5,12.,t));
  float contour=smoothstep(.10,.74,n-.53*rr+.22)*pow(1.-rr,1.7);
  vec3 rgb=mix(vec3(1.,.19,.028),vec3(1.,.74,.29),smoothstep(.37,.82,n));
  gl_FragColor=vec4(rgb,contour*f*.93);
}`;

type Point = readonly [number, number, number];
type Emit = ReturnType<typeof impactResidue>["emit"];

/** Parent transforms are already sampled once by flight. Compute the
 * attached source in doubles, sending only rebased coordinates to Babylon.
 * Detached puffs inherit that moment's velocity and never get moved again
 * by subsequent turns of the hull. */
export class BreachView {
  readonly clock = new BreachTimeline();
  private readonly centres = new Array<number>(maxBreaches * 4).fill(0);
  private readonly axes = new Array<number>(maxBreaches * 4).fill(0);
  private readonly rises = new Array<number>(maxBreaches * 4).fill(0);
  private mesh?: ReturnType<typeof plumeStream>;
  private slots = 0;
  private readonly q = Quaternion.Identity();
  private readonly position = Vector3.Zero();
  private readonly outward = Vector3.Zero();
  private readonly side = Vector3.Zero();
  private readonly rise = Vector3.Zero();

  /** @param scene - Short-lived flight viewport's existing depth. */
  constructor(private readonly scene: Scene) {}

  /** Allocate only after an actual glowing aperture reaches the page. */
  private open() {
    if (this.mesh) return this.mesh;
    const mesh = plumeStream(this.scene, 0, maxBreaches, [1], "Recessed hull glow");
    const shader = new ShaderMaterial(
      "Interior of edited hull only",
      this.scene,
      { vertexSource, fragmentSource },
      {
        attributes: ["position", "uv"],
        uniforms: ["view", "projection", "centres", "axes", "rises"],
        samplers: ["eddies"],
        needAlphaBlending: true,
      },
    );
    shader.backFaceCulling = false;
    shader.disableDepthWrite = true;
    shader.alphaMode = Constants.ALPHA_ADD;
    shader.setTexture("eddies", plumeNoise(this.scene));
    shader.setArray4("centres", this.centres);
    shader.setArray4("axes", this.axes);
    shader.setArray4("rises", this.rises);
    mesh.material = shader;
    return (this.mesh = mesh);
  }

  get flamePatches() {
    return this.slots;
  }

  /** @param poses - Interpolated live bodies. @param fleet - Builder pivots;
   * use the identical authoring frame as the mounted replacement.
   * @param origin - Current floating origin. @param dt - Presented simulation time.
   * @param emit - Same bounded plume stream as other visual residue. */
  frame(
    poses: readonly SpacePose[],
    fleet: readonly { readonly center: Point }[],
    origin: Vec3,
    dt: number,
    emit: Emit | undefined,
  ) {
    if (!this.clock.active && !this.slots) return;
    this.slots = 0;
    for (let i = 3; i < this.centres.length; i += 4) this.centres[i] = 0;
    this.clock.frame(
      dt,
      (index) => !!poses[index] && !poses[index]?.disabled && !!fleet[index],
      ({ index, mouth, age, flameSeed }, puff) => {
        const p = poses[index],
          centre = fleet[index]?.center;
        if (!p || !centre) return;
        const { rotation: r, position: world } = p;
        const q = this.q.set(r.x, r.y, r.z, r.w);
        const position = this.position
          .set(
            mouth.point[0] - centre[0],
            mouth.point[1] - centre[1],
            mouth.point[2] - centre[2],
          )
          .applyRotationQuaternionInPlace(q);
        const n = this.outward.set(...mouth.normal).applyRotationQuaternionInPlace(q);
        if (puff)
          emit?.({
            position: { x: world.x + position.x, y: world.y + position.y, z: world.z + position.z },
            direction: n,
            velocity: p.velocity,
            size: mouth.radius * 0.63,
            quiet: true,
          });
        if (!mouth.hearth || flameSeed === undefined) return;
        const i = 4 * this.slots++;
        // Subtract the origin before adding the rotated local offset; do
        // not store a single-precision world transform across drift.
        const inset = mouth.hearth.inset;
        this.centres[i] = world.x - origin.x + position.x - n.x * inset;
        this.centres[i + 1] = world.y - origin.y + position.y - n.y * inset;
        this.centres[i + 2] = world.z - origin.z + position.z - n.z * inset;
        this.centres[i + 3] = mouth.hearth.halfWidth;
        const basis = apertureBasis(mouth.normal);
        const a = this.side.set(...basis.side).applyRotationQuaternionInPlace(q),
          b = this.rise.set(...basis.rise).applyRotationQuaternionInPlace(q);
        this.axes[i] = a.x;
        this.axes[i + 1] = a.y;
        this.axes[i + 2] = a.z;
        this.axes[i + 3] = age;
        this.rises[i] = b.x;
        this.rises[i + 1] = b.y;
        this.rises[i + 2] = b.z;
        this.rises[i + 3] = flameSeed;
      },
    );
    if (this.slots) this.open().setEnabled(true);
    else this.mesh?.setEnabled(false);
  }

  reset() {
    this.clock.reset();
    this.slots = 0;
    this.mesh?.setEnabled(false);
  }

  dispose() {
    this.reset();
    this.mesh?.dispose(false, true);
    delete this.mesh;
  }
}
