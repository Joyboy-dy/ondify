// La ronde: a ring of light shaped by the spectrum all around it, the lows on top and the highs
// below, sending out echoes of the last seconds that widen and fade.
const int ECHOES = 9;
const float GAP = 6.0;

vec3 scene(vec2 p, vec2 uv, float px) {
  float turn = u_flow * 0.03 + u_seed * 6.2832;
  vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
  float r = length(q);
  // The same on both sides, so the ring has no seam.
  float around = abs(atan(q.x, q.y)) / 3.14159265;
  float x = around * 0.85;
  vec3 col = backdrop(p) * 0.8 + dust(p, 0.5);
  float base = 0.2 + 0.03 * u_energy;
  float width = px * 1.2 + 0.0015;

  float d = r - (base + past(x, 0.0) * (0.07 + 0.05 * u_energy) + 0.02 * u_bass);
  float core = exp(-d * d / (width * width)) * (0.9 + 0.6 * u_beat);
  float halo = exp(-abs(d) / (0.02 + 0.03 * u_beat)) * (0.08 + 0.12 * u_bass);
  col += tone(around) * (core + halo);
  col += tone(0.5) * smoothstep(base, 0.0, r) * (0.02 + 0.08 * u_bass);

  float shift = mod(u_drift, GAP);
  for (int k = 0; k < ECHOES; k++) {
    float rows = float(k) * GAP + shift;
    float age = rows / (float(ECHOES) * GAP);
    float level = past(x, rows);
    float radius = base + age * 0.55 + level * (0.07 - 0.04 * age);
    float e = r - radius;
    float w = width * (1.0 + age * 3.0);
    // An echo is as bright as what it carries: in a quiet passage they almost vanish.
    float fade = (1.0 - age) * (1.0 - age) * smoothstep(0.0, GAP, rows) * (0.08 + 0.5 * level);
    col += tone(around + age * 0.3) * exp(-e * e / (w * w)) * fade;
  }
  return col;
}
