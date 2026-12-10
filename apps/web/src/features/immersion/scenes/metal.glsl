// Liquid metal: the cover's colours as molten chrome, folding slowly under a polished skin that
// mirrors a studio's lights. It shines on its own; the bass stirs it deeper, a beat flashes the
// lights, the highs sharpen the glints on the rims.

const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);

// The skin's broad swell: three octaves only, so it reflects like a liquid, not like sand.
float swell(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = TURN * p * 2.02 + 3.1;
    a *= 0.5;
  }
  return v / 0.875;
}

// What the metal mirrors, by the way its skin leans: walls in the cover's colours, a long soft
// light above and a dimmer one on the side.
vec3 studio(vec2 lean) {
  vec3 walls = mix(u_c0, u_c1, smoothstep(-0.9, 0.9, lean.y));
  walls = mix(walls, u_c2, smoothstep(0.1, 0.9, lean.x) * 0.6);
  float key = exp(-pow((lean.y - 0.45 - 0.2 * lean.x * lean.x) * 6.0, 2.0));
  float side = exp(-pow((lean.x + 0.6) * 4.5, 2.0)) * smoothstep(-0.7, 0.4, lean.y);
  return walls * 0.3 + vec3(1.0) * (key * (0.8 + 0.3 * u_energy + 0.9 * u_beat) + side * 0.3);
}

vec3 scene(vec2 p, vec2 uv, float px) {
  vec2 q = p * 0.9 + u_seed * 7.0;
  float t = u_flow * 0.03;
  vec2 a = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
  float stir = 1.4 + 1.2 * u_bass;
  vec2 b = vec2(
    fbm(q + stir * a + vec2(1.7, 9.2) + t * 0.7),
    fbm(q + stir * a + vec2(8.3, 2.8) - t * 0.5)
  );
  vec2 at = q + 1.8 * b;
  // The skin's slope, measured a small step away: how it leans decides what it mirrors.
  float e = 0.02;
  float h = swell(at);
  vec2 slope = vec2(swell(at + vec2(e, 0.0)) - h, swell(at + vec2(0.0, e)) - h) / e;
  vec3 n = normalize(vec3(-slope * (0.75 + 0.3 * u_bass), 1.0));
  // Seen from above, the reflection leans twice as far as the skin.
  vec3 col = studio(n.xy * 2.0) * mix(tone(h), vec3(1.0), 0.3);
  // Hollows hold less light; rims turned away catch a glint, sharper with the highs.
  col *= 0.4 + 0.8 * smoothstep(0.15, 0.85, h);
  col += tone(0.9) * pow(1.0 - n.z, 2.0) * (0.5 + 1.5 * u_high);
  return col;
}
