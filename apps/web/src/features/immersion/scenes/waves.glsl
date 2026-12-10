// Waves: two ribbons of fine lines strung between two waves. The bass swells the waves, the mids
// ripple them, a beat flares the lines; the seed bends each song's waves its own way.
const int LINES = 18;

vec3 scene(vec2 p, vec2 uv, float px) {
  vec3 col = backdrop(p);
  float env = 0.35 + 0.65 * exp(-p.x * p.x * 1.1);
  float width = max(px * 1.1, 0.0012) * (1.0 + 0.6 * u_beat);
  for (int r = 0; r < 2; r++) {
    float fr = float(r);
    float k = mix(1.6, 2.8, fract(u_seed * 1.7 + fr * 0.37));
    float phase = u_seed * 6.2832 + fr * 2.1;
    float centre = mix(0.08, -0.05, fr);
    float amp = (0.06 + 0.08 * u_energy + 0.12 * u_bass) * mix(1.3, 1.0, fr) * env;
    float a = centre + amp * sin(k * p.x + u_flow * 0.8 + phase);
    float b = centre + amp * sin(k * 1.17 * p.x - u_flow * 0.55 + phase + 2.4 * sin(0.7 * p.x + u_flow * 0.3));
    float wig = (0.01 + 0.035 * u_mid) * env * sin(k * 3.3 * p.x - u_flow * 1.6 + phase);
    // Packed lines (where the ribbon turns edge-on) share their light instead of burning white.
    float share = clamp(abs(b - a) / (float(LINES) * width * 3.0), 0.12, 1.0);
    float light = mix(0.4, 1.0, fr) * (0.7 + 0.5 * u_energy) * env;
    if (abs(p.y - centre) > abs(amp) * 2.2 + 0.25) continue;
    for (int i = 0; i < LINES; i++) {
      float t = float(i) / float(LINES - 1);
      float d = abs(p.y - mix(a, b, t) - wig * (t - 0.5) * 2.0);
      float line = exp(-(d * d) / (width * width)) * 0.6 * share * (0.45 + 0.55 * abs(2.0 * t - 1.0));
      float halo = exp(-d / (px * 10.0 + 0.004)) * (0.03 + 0.1 * u_beat);
      vec3 tint = mix(
        mix(u_c1, u_c2, clamp(t + (u_bright - 0.5) * 0.6, 0.0, 1.0)),
        u_c0,
        0.5 + 0.5 * sin(p.x * 0.9 + u_flow * 0.25 + fr * 1.7)
      );
      col += tint * (line + halo) * light;
    }
  }
  col += u_c1 * u_beat * 0.05 * exp(-abs(p.y) * 6.0) * env;
  return col + dust(p, 1.0);
}
