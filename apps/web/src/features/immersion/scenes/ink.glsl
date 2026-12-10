// Ink: the cover's colours poured into water, folding over themselves. The bass stirs deeper,
// a beat brightens the folds, the highs light fine veins where the ink turns.
vec3 scene(vec2 p, vec2 uv, float px) {
  vec2 q = p * 0.85 + u_seed * 7.0;
  float t = u_flow * 0.035;
  vec2 a = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
  float stir = 1.8 + 1.4 * u_bass;
  vec2 b = vec2(fbm(q + stir * a + vec2(1.7, 9.2) + t * 0.7), fbm(q + stir * a + vec2(8.3, 2.8) - t * 0.5));
  float m = fbm(q + 2.2 * b);
  vec3 col = mix(u_c0, u_c1, smoothstep(0.25, 0.75, m));
  col = mix(col, u_c2, smoothstep(0.5, 0.95, length(b) * 0.75) * 0.75);
  col *= (0.08 + 0.2 * u_energy + 0.14 * u_beat) * smoothstep(0.2, 0.85, m) * (0.6 + 0.8 * a.x);
  float vein = smoothstep(0.015, 0.0, abs(m - 0.56)) * (0.03 + 0.15 * u_high);
  return col + tone(1.0) * vein;
}
