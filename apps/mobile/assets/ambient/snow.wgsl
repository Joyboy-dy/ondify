// Snow: soft flakes falling through the track's colours, nearer ones bigger, faster and blurrier.
fn scene(p: vec2f, px: f32) -> vec3f {
    var col = backdrop(p) * 2.0 + c0() * 0.05 * smoothstep(0.6, -0.6, p.y);
    let en = energy();
    for (var l = 0; l < 4; l++) {
        let fl = f32(l);
        let scale = 3.0 + fl * 2.5;
        let fall = (0.05 + 0.035 * fl) * (1.0 + 0.3 * en);
        var sp = p * scale + vec2f(sin(u.time * 0.25 + fl * 1.3) * 0.6, u.time * fall * scale);
        sp.x += 0.25 * sin(sp.y * 0.7 + fl);
        let cell = floor(sp);
        let h = hash(cell + fl * 17.0);
        if (h < 0.55) { continue; }
        let off = vec2f(hash(cell + vec2f(3.0, 1.0) + fl), hash(cell + vec2f(1.0, 7.0) + fl)) - 0.5;
        let d = length(fract(sp) - 0.5 - off * 0.6);
        let size = mix(0.04, 0.11, hash(cell + 5.0)) * (1.0 - fl * 0.12);
        let blur = 0.02 + 0.04 * fl / 3.0;
        let flake = smoothstep(size + blur, size - blur, d);
        let light = mix(0.35, 0.9, fl / 3.0) * (0.8 + 0.3 * en);
        col += mix(c1(), vec3f(1.0), 0.6) * flake * light;
    }
    return col;
}
// Shared by the three scenes (each file carries its own copy: a shader has no includes).
struct Uniforms {
    time: f32,
    resolution: vec2f,
    tone: vec4f,
    seed: f32,
    playing: f32,
}
@group(0) @binding(0) var<uniform> u: Uniforms;

// PCG hash (Jarzynski and Olano, 2020): the same random on every graphics card.
fn pcg(v: u32) -> u32 {
    let state = v * 747796405u + 2891336453u;
    let word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
    return (word >> 22u) ^ word;
}
fn hash(cell: vec2f) -> f32 {
    let q = vec2u(vec2i(cell) + vec2i(32768));
    return f32(pcg(q.x ^ pcg(q.y))) / 4294967295.0;
}
fn noise(p: vec2f) -> f32 {
    let i = floor(p);
    var f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    let a = hash(i);
    let b = hash(i + vec2f(1.0, 0.0));
    let c = hash(i + vec2f(0.0, 1.0));
    let d = hash(i + vec2f(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
const TURN = mat2x2f(0.8, 0.6, -0.6, 0.8);
fn fbm(p0: vec2f) -> f32 {
    var p = p0;
    var v = 0.0;
    var a = 0.5;
    for (var i = 0; i < 4; i++) {
        v += a * noise(p);
        p = TURN * p * 2.02 + 3.1;
        a *= 0.5;
    }
    return v / 0.9375;
}

// The phone can't hear what it plays, so the music's pulse is a slow breath while it plays.
fn energy() -> f32 { return u.playing * (0.45 + 0.2 * sin(u.time * 0.7) + 0.15 * sin(u.time * 1.9 + 1.0)); }
fn bass() -> f32 { return u.playing * (0.25 + 0.35 * noise(vec2f(u.time * 0.6, u.seed * 9.0))); }

// The track's colour, a light version of it and a turned one toward the brand's sand.
fn c0() -> vec3f { return u.tone.rgb; }
fn c1() -> vec3f { return mix(u.tone.rgb, vec3f(0.93, 0.92, 0.9), 0.45); }
fn c2() -> vec3f { return mix(u.tone.gbr, vec3f(0.83, 0.71, 0.55), 0.5); }
fn tone(t0: f32) -> vec3f {
    let t = clamp(t0, 0.0, 1.0) * 2.0;
    if (t < 1.0) { return mix(c0(), c1(), smoothstep(0.0, 1.0, t)); }
    return mix(c1(), c2(), smoothstep(1.0, 2.0, t));
}
fn backdrop(p: vec2f) -> vec3f {
    let q = p * 1.1;
    let w = vec2f(fbm(q + vec2f(0.0, u.time * 0.04)), fbm(q + vec2f(5.2, 1.3) - u.time * 0.03));
    let m = fbm(q + 1.7 * w + u.seed * 4.0);
    var col = mix(c0(), c1(), smoothstep(0.35, 0.75, m));
    col = mix(col, c2(), smoothstep(0.6, 0.9, w.y) * 0.35);
    return col * (0.03 + 0.03 * energy() + 0.02 * bass()) * (0.4 + m);
}

// Vignette, soft tone curve, a whisper of grain.
fn finish(c: vec3f, uv: vec2f, pixel: vec2f) -> vec4f {
    var col = c;
    let v = (uv - 0.5) * vec2f(0.8, 1.0);
    col *= 1.0 - 1.2 * dot(v, v);
    col = pow(1.0 - exp(-max(col, vec3f(0.0)) * 1.4), vec3f(0.4545));
    col += (hash(floor(pixel) + floor(u.time * 24.0) * vec2f(7.0, 13.0)) - 0.5) * 0.015;
    return vec4f(col, 1.0);
}

@fragment
fn main(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
    let frag = vec2f(pixel.x, u.resolution.y - pixel.y);
    let side = min(u.resolution.x, u.resolution.y);
    let p = (frag - 0.5 * u.resolution) / side;
    let uv = frag / u.resolution;
    return finish(scene(p, 1.0 / side), uv, pixel.xy);
}
