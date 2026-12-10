#version 300 es
// What every scene shares: what is heard, the cover's colours, noise, the spectrum's last
// seconds, and the finish (vignette, tone, grain). A scene only writes `scene()`.
precision highp float;
precision highp int;

uniform vec2 u_res;
uniform float u_time, u_flow, u_seed;
uniform float u_bass, u_mid, u_high, u_beat, u_energy, u_bright;
uniform vec3 u_c0, u_c1, u_c2;
// The last seconds of the spectrum: bands across, one row per moment, written round and round.
uniform sampler2D u_spectrum;
uniform float u_head, u_phase, u_drift;
// Random values, smooth noise in one read.
uniform sampler2D u_noise;

out vec4 colour;

// PCG hash (Jarzynski and Olano, 2020): random from integers, the same on every graphics card.
uint pcg(uint v) {
  uint state = v * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

float hash(vec2 cell) {
  uvec2 q = uvec2(ivec2(cell) + 32768);
  return float(pcg(q.x ^ pcg(q.y))) / 4294967295.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return texture(u_noise, (i + f + 0.5) / 256.0).r;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = turn * p * 2.02 + 3.1;
    a *= 0.5;
  }
  return v;
}

// The spectrum at x (0 the lowest band, 1 the highest), `rows` moments ago, from 0 to 1.
float past(float x, float rows) {
  float row = u_head + 0.5 - max(rows - u_phase, 0.0);
  return texture(u_spectrum, vec2((clamp(x, 0.0, 1.0) * 63.0 + 0.5) / 64.0, row / 64.0)).r;
}

// The cover's colours along t: the first, then the second, then the third.
vec3 tone(float t) {
  t = clamp(t, 0.0, 1.0) * 2.0;
  return t < 1.0 ? mix(u_c0, u_c1, smoothstep(0.0, 1.0, t)) : mix(u_c1, u_c2, smoothstep(1.0, 2.0, t));
}

// Ink folding in water, the cover's colours far in the dark: the ground most scenes stand on.
vec3 backdrop(vec2 p) {
  vec2 q = p * 1.1;
  vec2 w = vec2(fbm(q + vec2(0.0, u_flow * 0.04)), fbm(q + vec2(5.2, 1.3) - u_flow * 0.03));
  float m = fbm(q + 1.7 * w + u_seed * 4.0);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.35, 0.75, m));
  col = mix(col, u_c2, smoothstep(0.6, 0.9, w.y) * 0.35);
  return col * (0.018 + 0.022 * u_energy + 0.035 * u_beat + 0.015 * u_bass) * (0.4 + m);
}

// Fine dust of light drifting by, twinkling with the highs.
vec3 dust(vec2 p, float amount) {
  vec2 sp = p * 9.0 + vec2(u_flow * 0.35, u_flow * 0.12);
  vec2 cell = floor(sp);
  float h = hash(cell);
  vec2 off = vec2(hash(cell + vec2(3.0, 1.0)), hash(cell + vec2(1.0, 7.0))) - 0.5;
  float star = smoothstep(0.05, 0.0, length(fract(sp) - 0.5 - off * 0.6)) * step(0.86, h);
  float twinkle = 0.5 + 0.5 * sin(u_time * (1.2 + 2.5 * h) + h * 40.0);
  return mix(u_c2, vec3(1.0), 0.5) * star * twinkle * (0.06 + 0.8 * u_high) * 0.5 * amount;
}

vec3 scene(vec2 p, vec2 uv, float px);

void main() {
  // Measured on the shorter side: a phone held upright sees the whole scene, not a slice of it.
  float side = min(u_res.x, u_res.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / side;
  vec2 uv = gl_FragCoord.xy / u_res;
  vec3 col = scene(p, uv, 1.0 / side);
  vec2 v = (uv - 0.5) * vec2(0.8, 1.0);
  col *= 1.0 - 1.2 * dot(v, v);
  // The sides sink into the dark, like a stage.
  col *= 1.0 - 0.6 * smoothstep(0.55, 1.0, abs(uv.x * 2.0 - 1.0));
  col = pow(1.0 - exp(-max(col, 0.0) * 1.4), vec3(0.4545));
  col += (hash(floor(gl_FragCoord.xy) + floor(u_time * 24.0) * vec2(7.0, 13.0)) - 0.5) * 0.015;
  colour = vec4(col, 1.0);
}
