import { Constants } from "@babylonjs/core/Engines/constants";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import type { Scene } from "@babylonjs/core/scene";
import { plumeNoise, plumeStream } from "../../../gallery/rendering/plume-stream";
import type { Vec3 } from "../physics";
import { maxBreaches } from "./timeline";

// Four overlapping clouds per visible mouth. A 2.95 s cloud ends before
// the fifth 0.77 s beat, even on a hull with the shortest cadence.
const slots = 4 * maxBreaches;
const span = 2.95;
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 view, projection;
uniform vec4 centres[${String(slots)}], flows[${String(slots)}];
varying vec2 q;
varying vec4 state;
void main() {
  int i=int(uv.x);
  vec4 c=centres[i], f=flows[i];
  gl_Position=vec4(2.,2.,2.,1.);
  if (c.w<=0.) return;
  float k=uv.y, seed=fract(sin(floor(f.w)*41.17+k*17.52)*43758.54);
  float t=max(0.,f.w-floor(f.w))-k*0.052;
  if (t<0. || t>=1.) return;
  vec3 side=normalize(cross(f.xyz,abs(f.y)<.84?vec3(0,1,0):vec3(0,0,1)));
  // A small mouth in a broadside is only a couple of pixels wide.
  // Let the jet leave along the normal, then entrain a coherent lateral
  // eddy. An end-on view must not stack every puff over the hot centre.
  vec3 rise=cross(side,f.xyz);
  vec3 wander=side*sin(seed*6.28)+rise*cos(seed*6.28);
  vec3 curl=(rise*8.6+side*2.7)*t*smoothstep(0.,.32,t);
  vec3 p=c.xyz+c.w*(f.xyz*(.19+(8.8+.51*k)*t)+curl+wander*(.16+1.68*t));
  vec4 eye=view*vec4(p,1.);
  float radius=c.w*(.89+(3.76+.88*seed)*t)*(1.-.13*k);
  float projected=abs(projection[1][1])*radius/max(.001,abs(eye.z));
  eye.xy+=position.xy*radius*min(1.,.065/max(projected,.001));
  gl_Position=projection*eye;
  q=position.xy;
  state=vec4(seed,t,k,1.-smoothstep(.15,.34,projected));
}
`;
const fragmentSource = `
precision highp float;
uniform sampler2D eddies;
varying vec2 q;
varying vec4 state;
void main() {
  float rr=dot(q,q);
  if (rr>=1.) discard;
  vec2 p=q*(.060+.040*state.y)+vec2(state.x,state.x*.37);
  float n=.56*texture2D(eddies,p+vec2(.020,-.045)*state.y).r+
          .31*texture2D(eddies,2.17*p+vec2(-.018,.069)*state.y).g+
          .13*texture2D(eddies,4.81*p).b;
  float body=smoothstep(.18,.80,.54*(1.-rr)+.99*n-.21)*pow(1.-rr,.65);
  float alpha=body*state.w*(.82-.105*state.z)*
      smoothstep(0.,.055,state.y)*(1.-smoothstep(.44,.95,state.y));
  // Hot gas rolls into cool ash. Keep the warm end at the actual vent;
  // no additive flash, screen-space glow or different depth group.
  float heat=1.-smoothstep(.06,.29,state.y+(.46-n)*.19+rr*.17);
  vec3 hot=mix(vec3(1.,.12,.011),vec3(1.47,.60,.075),smoothstep(.30,.87,n-.27*rr));
  vec3 ash=mix(vec3(.074,.068,.084),vec3(.61,.62,.68),smoothstep(.23,.77,n));
  gl_FragColor=vec4(mix(ash,hot,heat)*alpha,alpha);
}
`;

interface Particle {
  readonly position: Vec3;
  readonly flow: Vec3;
  readonly velocity: Vec3;
  readonly size: number;
  readonly ink: number;
  age: number;
}

/** Single existing scene stream, with 96 layered stages maximum. Depth
 * occlusion is real; projected fill area stays small during close flight. */
export class BreachSmoke {
  private stream?: ReturnType<typeof plumeStream>;
  private readonly centres = new Array<number>(4 * slots).fill(0);
  private readonly flows = new Array<number>(4 * slots).fill(0);
  private readonly particles: (Particle | undefined)[] = Array.from({ length: slots }, () => undefined);
  private serial = 0;
  private count = 0;

  constructor(private readonly scene: Scene) {}

  get active() { return this.count; }

  emit(position: Vec3, flow: Vec3, velocity: Vec3, size: number) {
    const free = this.particles.indexOf(undefined);
    // Keep already-visible clouds when the pool is saturated.
    if (free < 0) return;
    this.particles[free] = { position, flow, velocity, size, ink: 1 + this.serial++ % 997, age: 0 };
  }

  private open() {
    if (this.stream) return this.stream;
    const stream = plumeStream(this.scene, 0, slots, [3], "Capital breach ash");
    const material = new ShaderMaterial("Capital breach ash", this.scene,
      { vertexSource, fragmentSource }, {
        attributes: ["position", "uv"], uniforms: ["view", "projection", "centres", "flows"],
        samplers: ["eddies"], needAlphaBlending: true,
      });
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
    material.setTexture("eddies", plumeNoise(this.scene));
    stream.material = material;
    material.setArray4("centres", this.centres);
    material.setArray4("flows", this.flows);
    return (this.stream = stream);
  }

  frame(origin: Vec3, dt: number) {
    this.count = 0;
    for (const [k, p] of this.particles.entries()) {
      const i = k * 4;
      this.centres[i + 3] = 0;
      if (!p) continue;
      p.age += dt > 0 && Number.isFinite(dt) ? dt : 0;
      if (p.age >= span) { this.particles[k] = undefined; continue; }
      this.centres[i] = p.position.x - origin.x + p.velocity.x * p.age;
      this.centres[i + 1] = p.position.y - origin.y + p.velocity.y * p.age;
      this.centres[i + 2] = p.position.z - origin.z + p.velocity.z * p.age;
      this.centres[i + 3] = p.size;
      this.flows[i] = p.flow.x;
      this.flows[i + 1] = p.flow.y;
      this.flows[i + 2] = p.flow.z;
      this.flows[i + 3] = p.ink + p.age / span;
      this.count++;
    }
    if (this.count) this.open().setEnabled(true);
    else this.stream?.setEnabled(false);
  }

  reset() {
    this.particles.fill(undefined);
    this.count = this.serial = 0;
    this.stream?.setEnabled(false);
  }

  dispose() {
    this.reset();
    this.stream?.dispose(false, true);
    delete this.stream;
  }
}
