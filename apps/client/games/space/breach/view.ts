import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { plumeNoise, plumeStream } from "../../../gallery/rendering/plume-stream";
import type { SpacePose, Vec3 } from "../physics";
import { apertureBasis } from "./aperture";
import { BreachTimeline, maxBreaches } from "./timeline";
import { BreachSmoke } from "./smoke";

const slots = maxBreaches;

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view, projection;
uniform vec4 centres[${String(slots)}], axes[${String(slots)}], rises[${String(slots)}];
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
  pulse=vec3(a.w,r.w,uv.y);
}`;

const fragmentSource = `
precision highp float;
uniform sampler2D eddies;
varying vec2 q;
varying vec3 pulse;
void main(){
  float rr=dot(q,q);
  if(rr>=1.)discard;
  float t=pulse.x, seed=abs(pulse.y);
  vec2 p=vec2(seed,seed*.61)+q*.054;
  float n=.63*texture2D(eddies,p+vec2(.008,-.071)*t).r+
          .37*texture2D(eddies,p*2.67+vec2(-.017,-.115)*t).g;
  // Keep a hot bed even between flares. Turbulence changes the outline
  // and colour, not whether the entire fire turns off for several seconds.
  float phase=fract(t*.77+seed);
  float flare=smoothstep(.04,.31,phase)*(1.-smoothstep(.43,.92,phase));
  float contour=(.60+.40*smoothstep(.07,.68,n-.47*rr+.21))*pow(1.-rr,.74);
  vec3 rgb=mix(vec3(1.43,.17,.012),vec3(1.85,.94,.33),smoothstep(.18,.85,n+.23*flare-.33*rr));
  float clock=fract(t*.58+seed*4.8);
  float spark=0.;
  for (int i=0;i<4;i++){
    float k=float(i)+1.;
    float a=k*2.396+seed*11.2+t*.12;
    vec2 dir=vec2(cos(a),sin(a));
    float u=clock-k*.023;
    if (u>=0. && u<.155) {
      float d=length(q-dir*(.061+u*4.2));
      spark+=exp2(-d*d*16500.)*(1.-u/.155);
    }
  }
  float alpha=contour*(.83+.17*flare);
  gl_FragColor=vec4(min(rgb*alpha+vec3(1.86,1.15,.44)*spark,vec3(1.88)),alpha);
}`;

type Point = readonly [number, number, number];
type Site = { readonly point: Point; readonly normal: Point };

/** Render attached cavity effects in the same body-local frame as the
 * optical mount, not a flash stuck to the hit-time position. Ash inherits
 * body motion at emission; the inset glow remains attached to the hull. */
export class BreachView {
  readonly clock = new BreachTimeline();
  private readonly smoke: BreachSmoke;
  private readonly centres = new Array<number>(slots * 4).fill(0);
  private readonly axes = new Array<number>(slots * 4).fill(0);
  private readonly rises = new Array<number>(slots * 4).fill(0);
  private mesh?: ReturnType<typeof plumeStream>;
  private shown = 0;
  private readonly q = Quaternion.Identity();
  private readonly position = Vector3.Zero();
  private readonly outward = Vector3.Zero();
  private readonly side = Vector3.Zero();
  private readonly rise = Vector3.Zero();

  constructor(private readonly scene: Scene) {
    this.smoke = new BreachSmoke(scene);
  }

  get clouds() { return this.smoke.active; }

  private open() {
    if (this.mesh) return this.mesh;
    const mesh = plumeStream(this.scene, 0, slots, [1], "Hull cavity fire");
    const shader = new ShaderMaterial("Hull cavity fire", this.scene,
      { vertexSource, fragmentSource }, {
        attributes: ["position", "uv"],
        uniforms: ["view", "projection", "centres", "axes", "rises"],
        samplers: ["eddies"], needAlphaBlending: true,
      });
    shader.backFaceCulling = false;
    shader.disableDepthWrite = true;
    shader.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
    shader.setTexture("eddies", plumeNoise(this.scene));
    shader.setArray4("centres", this.centres);
    shader.setArray4("axes", this.axes);
    shader.setArray4("rises", this.rises);
    mesh.material = shader;
    return (this.mesh = mesh);
  }

  /** We never age attached stock through a paused frame, but its camera
   * still moves when reviewing the model. All rebasing happens in doubles. */
  frame(poses: readonly SpacePose[], fleet: readonly { readonly center: Point }[],
    origin: Vec3, dt: number) {
    if (!this.clock.active && !this.shown && !this.clouds) return;
    this.shown = 0;
    for (let i = 3; i < this.centres.length; i += 4) this.centres[i] = 0;
    const alive = (index: number) => !!poses[index] && !poses[index]?.disabled && !!fleet[index];
    const transform = (site: Site, i: number) => {
      const pose = poses[i], centre = fleet[i]?.center;
      if (!pose || !centre) return;
      const { rotation: r } = pose;
      const q = this.q.set(r.x, r.y, r.z, r.w);
      this.position.set(site.point[0] - centre[0], site.point[1] - centre[1], site.point[2] - centre[2])
        .applyRotationQuaternionInPlace(q);
      this.outward.set(...site.normal).applyRotationQuaternionInPlace(q);
      return pose;
    };
    const patch = (site: Site, world: Vec3, offset: number, width: number, age: number, seed: number) => {
      const i = 4 * this.shown++;
      this.centres[i] = world.x - origin.x + this.position.x + this.outward.x * offset;
      this.centres[i + 1] = world.y - origin.y + this.position.y + this.outward.y * offset;
      this.centres[i + 2] = world.z - origin.z + this.position.z + this.outward.z * offset;
      this.centres[i + 3] = width;
      const basis = apertureBasis(site.normal);
      const a = this.side.set(...basis.side).applyRotationQuaternionInPlace(this.q);
      const b = this.rise.set(...basis.rise).applyRotationQuaternionInPlace(this.q);
      this.axes[i] = a.x;
      this.axes[i + 1] = a.y;
      this.axes[i + 2] = a.z;
      this.axes[i + 3] = age;
      this.rises[i] = b.x;
      this.rises[i + 1] = b.y;
      this.rises[i + 2] = b.z;
      this.rises[i + 3] = seed;
    };
    this.clock.frame(dt, alive, ({ index, mouth, age, seed }, puff) => {
      const pose = transform(mouth, index);
      if (!pose) return;
      const { position: p, velocity } = pose;
      if (puff) {
        const offset = -.13 * mouth.radius;
        const n = this.outward;
        this.smoke.emit({
          x:p.x+this.position.x+n.x*offset,
          y:p.y+this.position.y+n.y*offset,
          z:p.z+this.position.z+n.z*offset,
        }, { x:n.x,y:n.y,z:n.z }, { ...velocity }, mouth.radius * 1.85);
      }
      if (mouth.hearth)
        patch(mouth, p, -mouth.hearth.inset, mouth.hearth.halfWidth, age % 740, seed);
    }, (index) => {
      const camera = this.scene.activeCamera?.position;
      const p = poses[index]?.position;
      return p ? Math.hypot(p.x - origin.x - (camera?.x ?? 0), p.y - origin.y - (camera?.y ?? 0),
        p.z - origin.z - (camera?.z ?? 0)) : Infinity;
    });
    this.smoke.frame(origin, dt);
    if (this.shown) this.open().setEnabled(true);
    else this.mesh?.setEnabled(false);
  }

  reset() {
    this.clock.reset();
    this.smoke.reset();
    this.shown = 0;
    this.mesh?.setEnabled(false);
  }

  dispose() {
    this.reset();
    this.smoke.dispose();
    this.mesh?.dispose(false, true);
    delete this.mesh;
  }
}
