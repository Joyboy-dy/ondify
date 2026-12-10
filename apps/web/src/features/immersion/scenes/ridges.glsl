// Ridges: the last seconds of the spectrum as hills rolling away, the newest at the front, each
// hiding those behind it. The lows rise in the middle, the highs towards the ends.
const int RIDGES = 32;

vec3 scene(vec2 p, vec2 uv, float px) {
  vec3 col = backdrop(p) * 0.7 + dust(p, 0.6) * smoothstep(0.15, 0.45, p.y);
  float reach = min(0.8, 0.5 * u_res.x / min(u_res.x, u_res.y) * 0.82);
  // Two moments between ridges; the ridges slide back between rows, so the hills roll smoothly.
  float shift = mod(u_drift, 2.0);
  vec3 glow = vec3(0.0);
  for (int i = 0; i < RIDGES; i++) {
    float rows = float(i) * 2.0 + shift;
    float z = rows / float(RIDGES * 2);
    float ax = abs(p.x) / (reach * (1.0 - 0.3 * z));
    // The analyser speaks in decibels, a flat land: keep only what stands above it.
    float level = smoothstep(0.3, 0.95, past(ax * 0.8, rows));
    float lift = (0.05 + 0.1 * u_energy + 0.04 * u_bass) * (1.0 - 0.45 * z);
    float y = mix(-0.38, 0.2, z) + lift * smoothstep(1.0, 0.2, ax) * level * 1.5;
    float d = y - p.y;
    float ends = smoothstep(1.0, 0.9, ax);
    float fade = (1.0 - z) * (1.0 - 0.3 * z);
    vec3 tint = mix(tone(0.1 + 0.6 * z), tone(1.0), clamp(level * 1.4 - 0.3, 0.0, 1.0));
    float bright = (0.55 + 0.6 * u_energy + 0.9 * u_beat * (1.0 - z)) * fade;
    float line = smoothstep(px * 1.4, 0.0, abs(d)) * ends;
    if (d < 0.0 || ax >= 1.0) {
      glow += tint * bright * (line + exp(d / (0.01 + 0.02 * u_beat)) * 0.06 * ends);
      continue;
    }
    // Under this ridge: its line, its dark body, and the glow of the ridges in front of it.
    // The body fades out with the line at the ends, so it never shows a hard edge.
    return col * mix(1.0, 0.12, ends) + glow + tint * bright * line;
  }
  return col + glow;
}
