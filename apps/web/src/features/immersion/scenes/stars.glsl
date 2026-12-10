// Stars: a flight through a field of stars, faster and more streaked as the song gets busier;
// each beat sends a ring of light out from the centre.
const int LAYERS = 6;

vec3 scene(vec2 p, vec2 uv, float px) {
  vec3 col = backdrop(p) * 0.6;
  float r = length(p);
  vec2 dir = p / max(r, 1e-4);
  for (int i = 0; i < LAYERS; i++) {
    float depth = fract(float(i) / float(LAYERS) + u_flow * 0.05);
    float scale = mix(16.0, 1.5, depth);
    vec2 sp = p * scale + vec2(float(i) * 17.0, float(i) * 31.0);
    vec2 cell = floor(sp);
    float h = hash(cell);
    vec2 centre = cell + 0.5 + (vec2(hash(cell + vec2(3.0, 1.0)), hash(cell + vec2(1.0, 7.0))) - 0.5) * 0.7;
    vec2 d = (sp - centre) / scale;
    float stretch = 1.0 + (1.5 + 6.0 * u_energy) * depth * depth;
    float size = mix(0.0012, 0.005, depth * depth) + px;
    float s = length(vec2(dot(d, dir) / stretch, dot(d, vec2(-dir.y, dir.x)))) / size;
    float fade = smoothstep(0.0, 0.35, depth) * smoothstep(1.0, 0.8, depth);
    col += mix(tone(h), vec3(1.0), 0.55) * exp(-s * s) * step(0.68, h) * fade * (0.6 + 0.8 * h);
  }
  float ring = 0.05 + (1.0 - u_beat) * 0.9;
  float width = 0.01 + 0.03 * (1.0 - u_beat);
  col += tone(0.8) * exp(-pow((r - ring) / width, 2.0)) * u_beat * 0.25;
  return col + tone(0.3) * exp(-r * 6.0) * (0.04 + 0.1 * u_bass);
}
