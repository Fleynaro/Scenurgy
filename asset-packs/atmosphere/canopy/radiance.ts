import { cloudLayers } from "../sky/layers";

/** The screen geometry has already been tessellated by the provider.
 * Matrices are column-major; multiplying a row vector by the view rotation
 * applies its inverse, without its translation. No far-plane or floating-origin
 * rescale can clip the sky, and orthographic rays are parallel by construction. */
export const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 view, projection;
uniform vec3 molecular;
uniform vec4 sidereal; // North bearing, local pole Y/Z, hour angle (radians)
varying vec3 ray, scatter, starsRay;
void main() {
  // Right-handed Babylon cameras look down local -Z. The perspective
  // W coefficient is -1, while an orthographic matrix has it set to 0.
  vec2 plane = abs(projection[2][3]) * position.xy / vec2(projection[0][0], projection[1][1]);
  ray = vec3(plane, -1.0) * mat3(view);
  vec3 unitRay = normalize(ray);

  // Stable air-mass root for an 8 km column above radius 6371 km.
  // Saturate the lower horizon by the separate multiple-scattering term.
  float h = max(0.0, unitRay.y);
  float column = 2.001256 / (sqrt(h*h + 0.002513) + h);
  scatter = vec3(1.0) - exp(-molecular * column);

  // North is a change of coordinates, not a new stellar catalogue.
  // Undo the horizontal bearing first: moving the pole alone would
  // rotate every star relative to a co-rotated Moon. Keep the ordinary
  // zero-bearing path free of extra trigonometry or rounding.
  vec3 localRay = ray;
  if (sidereal.x != 0.0) {
    float sn = sin(sidereal.x), cn = cos(sidereal.x);
    localRay.xz = vec2(cn*ray.x + sn*ray.z, cn*ray.z - sn*ray.x);
  }
  // Rodrigues' inverse Earth rotation about the local, not World, pole.
  // Rotate unnormalised rays to preserve linear interpolation across facets.
  float s = sin(sidereal.w), c = cos(sidereal.w);
  vec3 pole = vec3(0.0,sidereal.yz);
  starsRay = c*localRay + s*cross(pole,localRay) + (1.0-c)*dot(pole,localRay)*pole;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

/**
 * @param octaves - One of the provider's compile-time quality budgets.
 * @returns Trusted GLSL from internal quality and layer constants only.
 * The coefficients below are exposure and cloud-art-direction choices, not an
 * attempt to model spectral multi-bounce transport. Work is independent of map size.
 */
export function fragmentSource(octaves: number): string {
  return (
    "#define BANDS " +
    String(octaves) +
    "\n" +
    `
precision highp float;
varying vec3 ray, scatter, starsRay;
uniform sampler2D lattice;
uniform vec3 sunDir, moonDir, lunarPole, beam, horizon;
// Local light: daylight, twilight, exposure, aerosol extinction.
uniform vec4 light;
// Disks use chord radii, then lunar illuminated area and star brightness.
uniform vec4 bodies;
// Motion and camera position are reduced modulo a lattice period on CPU.
uniform vec4 lowDeck, highDeck; // XY origin, relative height, horizontal scale
uniform vec4 weather; // sky cover, low fraction, high fraction, storm amount
uniform vec4 detail; // stratus blend, fog visibility, pixel cone angle, seed offset
uniform vec3 streak; // XY wind axis. Z active octaves, at most BANDS.

// The integer octave matrix rotates by atan(1/2) while increasing spatial
// frequency by sqrt(5). An integer shift remains an integer under every
// octave, including across the negative-world modulo boundary.
float field(vec2 p) {
  float sum = 0.0, weight = ${String(cloudLayers.amplitude)};
  for (int i = 0; i < BANDS; ++i) {
    // The budget is uniform across fragments. Never force divergent
    // derivatives inside a texture lookup and never shift the base lattice.
    float contribution = clamp(streak.z - float(i), 0.0, 1.0);
    if (contribution <= 0.0) break;
    vec2 cell = p*64.0;
    vec2 f = fract(cell);
    // Cubic interpolation remaps the hardware bilinear sample inside a
    // single cell. Mipmaps remove unresolved high frequencies at grazing angles.
    vec2 uv = (floor(cell) + f*f*(3.0-2.0*f) + 0.5)/64.0;
    sum += contribution * weight * (texture2D(lattice,uv).r - 0.5);
    weight *= ${String(cloudLayers.persistence)};
    p = mat2(2.0,1.0,-1.0,2.0) * p + vec2(${String(cloudLayers.stepU)},${String(cloudLayers.stepV)});
  }
  return sum;
}

// Stellar points are sampled in a rotating 3D lattice around the unit
// sphere. Their kernels vanish before cell edges, including at zenith.
// No equirectangular seam or polar density spike is introduced.
float stars(vec3 rd) {
  vec3 p = rd * 136.0 + detail.w;
  vec3 h = fract(floor(p) * vec3(0.1031,0.11369,0.13787));
  h += dot(h,h.yzx + 19.19);
  vec3 value = fract((h.xxy+h.yzz)*h.zyx);
  // Keep the existing seeded centres and ±0.115 cell jitter.
  vec3 shift = (value - 0.5) * 0.23;
  vec3 local = fract(p) - 0.5;
  vec3 offset = local - shift;
  // Zoom changes a star's sampling aperture, not whether its seed exists.
  // Measure its shell distance from the cell centre independently of the
  // viewing ray. Never clip this third dimension using the pixel cone.
  vec3 emitter = floor(p) - detail.w + 0.5 + shift;
  float shell = 1.0 - smoothstep(0.0, 0.25, abs(length(emitter) - 136.0));
  // Remove the axial component before measuring the projected kernel.
  // A subtraction near the peak can round slightly below zero.
  float axial = dot(offset,rd);
  float angular2 = max(0.0,dot(offset,offset) - axial*axial);
  // Radius in lattice units. At 1 radian FOV the true centre pitch
  // is 2*tan(0.5) = 1.093 times the mean pitch. A 1.18 footprint
  // shares light across the four corners without a second bright core.
  // Floor the denominator at 1/100 cell for extreme magnification and
  // limit the coarse-filter reach to less than one cell on tiny buffers.
  float radius = clamp(1.18*136.0*detail.z, 0.01, 0.84);
  float weight = max(0.0, 1.0 - angular2/(radius*radius));
  // Even at maximum jitter the true centre is at most 0.115+0.25
  // from this cell's middle. Preserve the core; fade to zero with zero
  // derivative before changing cells, including coarse phone footprints.
  vec3 c = abs(local);
  float inside = 1.0 - smoothstep(0.375,0.5,max(c.x,max(c.y,c.z)));
  return shell * weight*weight * inside * smoothstep(0.89,1.0,value.z) * (0.4+1.6*value.x);
}

// One potential hollow per seeded cell; skip neighbours because
// jitter (<=0.13) + rim extent (<=1.25*0.28) < half a cell. The inner
// wall faces back toward the centre, so illumination at quadrature
// highlights one side while the smaller outer lip catches the other.
float impact(vec2 position, float pixels, float incidence) {
  vec4 key = texture2D(lattice,(floor(position)+0.5)/64.0);
  vec2 delta = fract(position)-0.5-0.26*(key.xy-0.5);
  float radius = 0.08 + 0.20*key.z*key.z;
  float amount = smoothstep(0.43,0.82,key.w) * smoothstep(1.0,3.6,radius*pixels);
  vec2 p = delta / radius;
  float r = length(p);
  float bowl = 1.0-smoothstep(0.46,0.87,r);
  float wall = 1.0-smoothstep(0.04,0.36,abs(r-0.68));
  float rim = 1.0-smoothstep(0.03,0.27,abs(r-0.97));
  return amount * (0.045*rim - 0.092*bowl + p.x*incidence*(0.095*rim-0.26*wall));
}

// Take the intersection with an advected layer above or below the camera.
// Fade grazing rays and an observer inside the layer rather than dividing by zero.
float coverage(vec3 rd, vec4 deck, bool wisps, out float sunEdge, out float contrast) {
  float altitude = sign(deck.z) * rd.y;
  float range = abs(deck.z) / max(0.025, altitude);
  vec2 projected = rd.xz * range / (64.0 * deck.w);
  vec2 uv = deck.xy + projected;
  // Cirrus filaments are stretched along the wind. deck.xy was similarly
  // transformed before wrapping so camera translations preserve continuity.
  if (wisps) {
    vec2 side = vec2(-streak.y,streak.x);
    uv = deck.xy + vec2(dot(projected,streak.xy)*${String(cloudLayers.along)}, dot(projected,side)*${String(cloudLayers.across)});
  }
  // Vector warping breaks up regular lattice alignment without disturbing
  // repeatability. Keep the offset below one base cell to avoid folded stripes.
  vec2 warp = texture2D(lattice,uv).gb - 0.5;
  uv += warp * (wisps ? ${String(cloudLayers.iceWarp)} / 64.0 : ${String(cloudLayers.waterWarp)} / 64.0);
  float cloud = field(uv);
  // A second, short sample toward the light gives the side of a billow
  // facing the sun a silver lining and leaves a darker self-shadow on the lee side.
  float ahead = texture2D(lattice,uv + (0.5 + sunDir.xz*0.34)/64.0).r - 0.5;
  sunEdge = clamp(0.47 + 1.85*(cloud - 0.55*ahead) - 0.95*max(0.0,cloud), 0.0, 1.0);
  float cover = weather.x;
  float spread = wisps ? 0.13 : mix(0.078,0.21,detail.x);
  float cutoff = mix(0.34,-0.39,cover) + (wisps ? 0.045 : -0.075*detail.x);
  float amount = smoothstep(cutoff-spread,cutoff+spread,cloud);
  #if BANDS >= 4
  // A second, tapered sample above the base approximates the cap of a
  // rising bank. Suppress this extra traversal on flat layers and mobile.
  if (!wisps && detail.x < 0.5 && streak.z > 3.0) {
    float cap = field(uv + 0.105*projected);
    float rim = smoothstep(cutoff+0.015,cutoff+0.19,cap) * min(1.0,streak.z-3.0);
    sunEdge += 0.4*rim*(1.0-amount);
    amount = max(amount,0.96*rim);
  }
  #endif
  // For coverage approaching either endpoint, remove rare isolated remnants.
  amount = mix(amount,1.0,smoothstep(0.92,1.0,cover))*smoothstep(0.0,0.08,cover);
  // Below about ten degrees, many kilometres of cloud project to a pixel.
  // Fade the resolved density toward the deck's area-average loading, NOT
  // zero. Otherwise even a solid storm has an open slot around the horizon.
  // Fade the cloud's own radiance to the common haze colour independently.
  // The far side falls away just outside the solar disk's soft limb mask.
  // On crossing a sheet the projected ray reverses. Ease to the same
  // local mist on both sides, not a hole at exactly zero displacement.
  float outside = smoothstep(0.0,${cloudLayers.feather.toFixed(1)},abs(deck.z));
  contrast = smoothstep(0.038,0.18,altitude) * outside;
  float path = mix(1.0,smoothstep(-0.02,-0.012,altitude),outside);
  return mix(cover*cover,amount,contrast) * path;
}

void main() {
  vec3 rd = normalize(ray);
  float mu = clamp(dot(rd,sunDir),-1.0,1.0);
  float above = smoothstep(-0.012,0.008,rd.y);
  float night = 1.0 - light.x;
  float fade = smoothstep(0.0,0.44,rd.y);
  // Rayleigh has equal forward/backward lobes. Neutral Mie is concentrated
  // around the solar direction; g=0.76 keeps the forward peak finite.
  float rayleighPhase = 0.75*(1.0+mu*mu);
  float miePhase = 0.4224 / pow(1.5776 - 1.52*mu,1.5);
  vec3 zenith = vec3(0.0014,0.0031,0.011) * night;
  // Compress multiple-scattering highlights smoothly instead of clipping
  // green/blue to cyan whenever a long grazing column becomes optically thick.
  vec3 scattering = vec3(1.0) - exp(-vec3(1.33,2.38,3.9) * rayleighPhase * scatter);
  zenith += scattering * light.x * (1.0-0.83*light.y);
  // Haze lowers contrast in the upper sky and saturates to the measured
  // horizon at grazing angles. The low sun warms only the sunward band.
  zenith = mix(zenith,vec3(0.64,0.72,0.78)*light.x,0.92*light.w);
  vec3 color = mix(horizon,light.z*zenith,fade);
  // Fade directional scattering into the common PBR extinction colour in
  // the lowest four degrees (sin(4 degrees) ~= 0.07). Applying twilight
  // to both sides of the tangent leaks a second orange horizon through
  // the end of finite ground. Keep the direct disks on their own limb mask.
  float clearRay = smoothstep(0.0,0.07,rd.y);
  color += light.z * clearRay * light.y * exp(-6.0*max(rd.y,0.0)) * pow(max(mu,0.0),4.0)
         * vec3(1.1,0.26,0.025);
  color += light.z * clearRay * light.x * light.w * 0.49 * miePhase * beam;
  // Stars and lunar disk are behind all cloud layers. The surface normal
  // of the visible hemisphere points back at the observer at disk centre.
  float moonDistance = length(rd-moonDir);
  float softness = max(0.00018,0.65*detail.z);
  // This is a uniform gate at the exact zero of the twilight curve.
  // No stellar work at dusk or with stars off; lunar glow is independent.
  if (night > 0.64 && bodies.w > 0.0) {
    float star = stars(normalize(starsRay)) * bodies.w * fade * smoothstep(0.64,0.99,night);
    color += star * vec3(0.80,0.88,1.0) * light.z;
  }
  if (night > 0.01) {
    color += vec3(0.014,0.024,0.048) * bodies.z * night * clearRay
           / (1.0 + 320.0*moonDistance*moonDistance);
  }
  float lunarMask = 1.0-smoothstep(bodies.y-softness,bodies.y+softness,moonDistance);
  if (lunarMask > 0.0) {
    vec3 offset = (rd - moonDir) / bodies.y;
    vec3 normal = normalize(offset - moonDir*sqrt(max(0.0,1.0-dot(offset,offset))));
    float shade = max(0.0,dot(normal,sunDir));
    // A synchronous satellite turns with the observer's compass. Mapping
    // the normal's world X/Y made the markings slide, and collapsed a
    // dimension whenever the observer looked along the horizon to the west.
    // Resolve dark plains and brighter highlands only when large enough.
    float radius = bodies.y/detail.z;
    float resolved = smoothstep(2.0,10.0,radius);
    float albedo = 0.84;
    if (resolved > 0.0) {
      vec3 east = cross(lunarPole,moonDir);
      vec2 face = vec2(dot(normal,east),dot(normal,lunarPole));
      // Stereographic coordinates compress radial surface features at
      // the limb. The fixed offset of one prevents a polar singularity.
      face *= 1.65 / (1.0 + max(0.0,-dot(normal,moonDir)));
      float basin = texture2D(lattice,face*0.049 + vec2(0.61,0.27)).a;
      vec2 rock = texture2D(lattice,face*0.284 + vec2(0.065,0.16)).gb;
      float highlands = smoothstep(0.36,0.67,0.74*basin + 0.26*rock.x);
      albedo = mix(albedo,0.50 + 0.34*highlands + 0.13*rock.y,resolved);
      // No impact sampling for an ordinary small moon. Density fades
      // with pixel size, not camera distance or an abrupt tier change.
      if (radius > 10.0) {
        float incidence = dot(east,sunDir);
        // Slightly irregular rims share the same grain as the plateaus.
        face += 0.014 * (rock-0.5);
        albedo += impact(face*3.3 + vec2(0.1,0.5),radius/3.3,incidence);
        if (radius > 27.0)
          albedo += impact(face*8.2 + vec2(7.3,3.2),radius/8.2,incidence);
        albedo = clamp(albedo,0.24,0.98);
      }
    }
    // The previous 1.9 gain clipped nearly the entire illuminated face to
    // white. Keep the unit-exposure peak within range even directly opposite
    // the sun, warming a low disk through the longer atmospheric column.
    vec3 tint = mix(vec3(1.0,0.765,0.503),vec3(1.0,0.976,0.946),smoothstep(0.0,0.26,moonDir.y));
    vec3 moon = light.z * (vec3(0.007,0.01,0.016) + tint*sqrt(shade)*albedo);
    color = mix(color,moon,lunarMask*above*(0.32+0.68*night)*smoothstep(0.0,0.025,bodies.z));
  }
  float disk = 1.0 - smoothstep(bodies.x-softness,bodies.x+softness,length(rd-sunDir));
  color += above * disk * light.z * (beam*8.0 + vec3(1.7,0.6,0.07));

  if (weather.x > 0.0) {
    // Optical shading in linear space. Weighted cloud radiance, rather
    // than whitening an already gamma-encoded sky, keeps nighttime clouds dark.
    vec3 glow = vec3(0.009,0.014,0.027)*night + light.x*vec3(0.76,0.82,0.91);
    glow += light.y * vec3(0.61,0.17,0.015);
    glow *= light.z;
    if (weather.z > 0.0) {
      float edge, contrast;
      float ice = coverage(rd,highDeck,true,edge,contrast);
      vec3 veil = mix(horizon,glow*(1.02+0.24*edge),contrast);
      color = mix(color,veil,ice*weather.z*${String(cloudLayers.iceOpacity)});
    }
    if (weather.y > 0.0) {
      float edge, contrast;
      float water = coverage(rd,lowDeck,false,edge,contrast);
      float fullness = (0.46+0.58*edge+0.32*(1.0-water)) * (1.0-0.64*weather.w);
      vec3 bank = glow * fullness + 0.21*beam*light.x*max(mu,0.0)*edge*(1.0-weather.w);
      color = mix(color,mix(horizon,bank,contrast),water*weather.y);
    }
  }
  // Low visibility also hides overhead detail; the horizon remains exactly
  // the same linear colour as the distance fog received by physical objects.
  color = mix(horizon,color,smoothstep(15.0,850.0,detail.y));
  gl_FragColor = vec4(pow(clamp(color,0.0,1.0),vec3(1.0/2.2)),1.0);
}
`
  );
}
