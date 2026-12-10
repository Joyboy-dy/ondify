// Aurora: curtains of light hanging in a night sky, folding slowly. The mids ripple their hem,
// the highs make their rays shimmer, the mood lifts them higher.
const int CURTAINS = 4;

vec3 scene(vec2 p, vec2 uv, float px) {
  vec3 col = mix(u_c0 * 0.01, u_c2 * 0.03, smoothstep(-0.5, 0.6, p.y));
  col += dust(p, 0.8) * smoothstep(-0.1, 0.4, p.y);
  for (int j = 0; j < CURTAINS; j++) {
    float fj = float(j);
    float t = u_flow * (0.05 + 0.015 * fj);
    float x = p.x * (1.0 + 0.25 * fj) + fj * 3.7 + u_seed * 10.0;
    float fold = 0.1 * sin(x * 1.3 + t * 2.0) + (0.12 + 0.1 * u_mid) * (fbm(vec2(x * 0.8, t)) - 0.5);
    float h = p.y - (-0.2 + 0.08 * fj + fold);
    float hem = smoothstep(-0.004 - px * 2.0, 0.004, h);
    float rise = exp(-max(h, 0.0) * mix(9.0, 4.0, u_energy));
    float rays = mix(1.0, noise(vec2(x * 26.0, h * 1.2 + t * 3.0)) * 1.7, 0.45 + 0.35 * u_high);
    float stretch = smoothstep(0.35, 0.8, noise(vec2(x * 0.7 - t * 0.6, fj * 5.0)));
    float light = hem * rise * rays * stretch * (0.16 + 0.3 * u_energy + 0.2 * u_beat);
    light *= (1.0 - 0.18 * fj) * (1.0 + 1.6 * exp(-max(h, 0.0) * 45.0));
    col += mix(tone(0.55 + 0.12 * fj), tone(0.1 * fj), smoothstep(0.0, 0.3, h)) * light;
  }
  return col;
}
