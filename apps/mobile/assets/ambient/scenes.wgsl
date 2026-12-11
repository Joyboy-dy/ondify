// The five ambient scenes in one shader: changing scene changes a uniform, so the picture never restarts.
// Waves: two ribbons of fine lines strung between two waves; each song bends them its own way.
const LINES = 18;
fn waves(p: vec2f, px: f32) -> vec3f {
    var col = backdrop(p);
    let en = energy();
    let ba = bass();
    let env = 0.35 + 0.65 * exp(-p.x * p.x * 1.1);
    let width = max(px * 1.1, 0.0016);
    for (var r = 0; r < 2; r++) {
        let fr = f32(r);
        let k = mix(1.6, 2.8, fract(u.seed * 1.7 + fr * 0.37));
        let phase = u.seed * 6.2832 + fr * 2.1;
        let centre = mix(0.1, -0.08, fr);
        let amp = (0.08 + 0.1 * en + 0.14 * ba) * mix(1.3, 1.0, fr) * env;
        if (abs(p.y - centre) > abs(amp) * 2.2 + 0.25) { continue; }
        let a = centre + amp * sin(k * p.x + u.time * 0.8 + phase);
        let b = centre + amp * sin(k * 1.17 * p.x - u.time * 0.55 + phase + 2.4 * sin(0.7 * p.x + u.time * 0.3));
        let wig = (0.01 + 0.02 * en) * env * sin(k * 3.3 * p.x - u.time * 1.6 + phase);
        let share = clamp(abs(b - a) / (f32(LINES) * width * 3.0), 0.12, 1.0);
        let light = mix(0.4, 1.0, fr) * (0.7 + 0.5 * en) * env;
        for (var i = 0; i < LINES; i++) {
            let t = f32(i) / f32(LINES - 1);
            let d = abs(p.y - mix(a, b, t) - wig * (t - 0.5) * 2.0);
            let line = exp(-(d * d) / (width * width)) * 0.6 * share * (0.45 + 0.55 * abs(2.0 * t - 1.0));
            let halo = exp(-d / (px * 10.0 + 0.004)) * 0.03;
            let tint = mix(mix(c1(), c2(), t), c0(), 0.5 + 0.5 * sin(p.x * 0.9 + u.time * 0.25 + fr * 1.7));
            col += tint * (line + halo) * light;
        }
    }
    return col;
}

// Liquid metal: the track's colours as molten chrome under a polished skin mirroring studio lights.
fn swell(p0: vec2f) -> f32 {
    var p = p0;
    var v = 0.0;
    var a = 0.5;
    for (var i = 0; i < 3; i++) {
        v += a * noise(p);
        p = TURN * p * 2.02 + 3.1;
        a *= 0.5;
    }
    return v / 0.875;
}
fn studio(lean: vec2f) -> vec3f {
    var walls = mix(c0(), c1(), smoothstep(-0.9, 0.9, lean.y));
    walls = mix(walls, c2(), smoothstep(0.1, 0.9, lean.x) * 0.6);
    let k = (lean.y - 0.45 - 0.2 * lean.x * lean.x) * 6.0;
    let key = exp(-k * k);
    let s = (lean.x + 0.6) * 4.5;
    let side = exp(-s * s) * smoothstep(-0.7, 0.4, lean.y);
    return walls * 0.3 + vec3f(1.0) * (key * (0.8 + 0.3 * energy()) + side * 0.3);
}
fn metal(p: vec2f, px: f32) -> vec3f {
    let q = p * 0.9 + u.seed * 7.0;
    let t = u.time * 0.03;
    let a = vec2f(fbm(q + vec2f(0.0, t)), fbm(q + vec2f(5.2, 1.3) - t));
    let stir = 1.4 + 1.2 * bass();
    let b = vec2f(fbm(q + stir * a + vec2f(1.7, 9.2) + t * 0.7), fbm(q + stir * a + vec2f(8.3, 2.8) - t * 0.5));
    let at = q + 1.8 * b;
    let e = 0.02;
    let h = swell(at);
    let slope = vec2f(swell(at + vec2f(e, 0.0)) - h, swell(at + vec2f(0.0, e)) - h) / e;
    let n = normalize(vec3f(-slope * 0.85, 1.0));
    var col = studio(n.xy * 2.0) * mix(tone(h), vec3f(1.0), 0.3);
    col *= 0.4 + 0.8 * smoothstep(0.15, 0.85, h);
    col += tone(0.9) * pow(1.0 - n.z, 2.0) * 0.7;
    return col;
}

// Snow: soft flakes falling through the track's colours, nearer ones bigger, faster and blurrier.
fn snow(p: vec2f, px: f32) -> vec3f {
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

// Fur: a soft furry cloth seen from above, rolling in slow swells while gusts lay the fur down in
// travelling bands of sheen, as on the web. Each pixel looks down through twelve layers of strands.
const SHELLS = 12;
const FUR_LENGTH = 0.42;
const FUR_DENSITY = 10.0;
const FUR_TURN = mat2x2f(0.8, 0.6, -0.6, 0.8);
// The cloth's height, then its slope across and along; the bass deepens the swells.
fn furSwell(q: vec2f, drift: f32) -> vec3f {
    let t = drift * 0.15;
    let s = u.seed * 6.283;
    let a = q.x * 0.33 + t + s;
    let b = q.y * 0.47 - t * 0.8 + q.x * 0.18 + s * 0.5;
    let c = (q.x + q.y) * 0.9 + t * 1.4;
    return (0.45 + 0.3 * bass()) * vec3f(
        0.5 * sin(a) + 0.4 * sin(b) + 0.15 * sin(c),
        0.165 * cos(a) + 0.072 * cos(b) + 0.135 * cos(c),
        0.188 * cos(b) + 0.135 * cos(c));
}
// How much of a strand covers this point of a layer, and how light it is: one per cell, off centre,
// of its own length, thinning to its tip.
fn strand(grid: vec2f, layer: f32, edge: f32) -> vec2f {
    let cell = floor(grid);
    let tall = hash(cell + vec2f(3.0, 0.0));
    let top = 0.55 + 0.45 * tall;
    let centre = (vec2f(hash(cell), hash(cell + vec2f(17.0, 5.0))) - 0.5) * 0.4;
    let radius = 0.5 * (1.0 - pow(min(layer / top, 1.0), 1.6));
    let cover = smoothstep(radius + edge, radius - edge, length(fract(grid) - 0.5 - centre));
    return vec2f(cover * step(layer, top), 0.85 + 0.25 * tall);
}
fn fur(p: vec2f, px: f32) -> vec3f {
    let drift = u.time * 0.55;
    // The top of the screen is farther away: more cloth, smaller strands.
    let k = 1.0 / (1.2 - 0.32 * p.y);
    let q = vec2f(p.x * k, p.y * k * 1.3) * 5.0;
    let sh = furSwell(q, drift);
    let n = normalize(vec3f(-sh.y, -sh.z, 1.0));

    // Gusts roll across the fur in long bands, like wind over a field, and lay it down as they pass.
    let d1 = vec2f(0.6, 0.8);
    let d2 = vec2f(-0.45, 0.89);
    let along = 0.65 + 0.35 * sin(dot(q, vec2f(d1.y, -d1.x)) * 0.28 + drift * 0.2);
    let g1 = pow(0.5 + 0.5 * sin(dot(q, d1) * 0.5 - drift * 1.1 + u.seed * 9.0), 3.0) * along;
    let g2 = pow(0.5 + 0.5 * sin(dot(q, d2) * 0.8 - drift * 1.5 + 2.0), 4.0);
    let push = 0.3 + 0.6 * energy();
    let lean = (d1 * g1 + d2 * g2 * 0.6) * push;
    let laid = min(1.0, (g1 + 0.6 * g2) * push);

    // Every few seconds of music a soft ring runs out through the fur and combs it outward.
    var comb = vec2f(0.0);
    var stir = 0.0;
    for (var r = 0; r < 2; r++) {
        let beat = floor(u.time / 3.2) - f32(r);
        let age = u.time - beat * 3.2;
        let centre = vec2f(hash(vec2f(beat, 7.0)) - 0.5, hash(vec2f(beat, 11.0))) * vec2f(8.0, 8.0) - vec2f(0.0, 2.0);
        let d = q - centre;
        let dist = length(d) + 0.001;
        let off = (dist - age * 3.2) / 1.4;
        let ring = 0.5 * u.playing * smoothstep(0.0, 0.4, age) * exp(-age * 1.1 - off * off);
        comb += d / dist * ring;
        stir += ring;
    }
    let bend = vec2f(0.03 * sin(drift * 0.6), 0.12) + lean + comb * 0.8;
    let lift = (sh.x + 0.15 * stir) * 0.6;

    let base = mix(c0(), c1(), smoothstep(0.25, 0.75, noise(q * 0.18 + u.seed * 13.0)));
    let lit = 0.2 + 0.8 * smoothstep(-0.2, 1.0, dot(n, normalize(vec3f(-0.5, 0.6, 0.6))));
    let sheen = pow(1.0 - max(dot(n, normalize(vec3f(-p.x * 0.3, -0.6, 0.8))), 0.0), 3.0);
    let glow = 1.0 + 0.25 * bass() + 0.5 * stir;
    let edge = max(0.03, 0.6 * px * 5.0 * k * 1.15 * FUR_DENSITY);

    // From the tips down to the cloth, each layer covers what is left of the pixel.
    var col = vec3f(0.0);
    var cover = 0.0;
    for (var i = SHELLS - 1; i >= 0; i--) {
        let layer = f32(i) / f32(SHELLS - 1);
        var a = vec2f(1.0, 1.0);
        if (i > 0) {
            let shift = n.xy * layer * FUR_LENGTH * (1.0 - 0.3 * laid) + bend * layer * layer * FUR_LENGTH
                + vec2f(0.0, n.z * layer * FUR_LENGTH * 0.6 + lift);
            let grid = (q - shift) * FUR_DENSITY;
            let s1 = strand(grid, layer, edge);
            let s2 = strand(FUR_TURN * grid * 0.93 + 0.37, layer, edge);
            a = select(s2, s1, s1.x >= s2.x);
        }
        if (a.x > 0.001) {
            // Frosted tips, dark roots where the light does not reach.
            let hair = mix(base, mix(c2(), vec3f(1.0), 0.35), layer * layer * 0.55);
            let shade = mix(0.12, 1.0, pow(layer, 0.8));
            let c = hair * shade * lit * glow * a.y + c2() * layer * (0.6 * sheen + 0.4 * laid * (0.5 + 0.7 * energy()));
            col += (1.0 - cover) * a.x * c;
            cover += (1.0 - cover) * a.x;
            if (cover > 0.98) { break; }
        }
    }
    return col * 0.55 * mix(1.0, 0.3, smoothstep(0.2, 1.1, p.y));
}

// Shapes: glossy rings, capsules, rounded cubes and spheres rising through a dark room, turning
// slowly. They never pass through each other: touching ones push apart, the lighter pushed further,
// and turn a little from the knock.
const SHAPES = 7;
fn shapeSd(kind: i32, q: vec2f, tilt: f32) -> f32 {
    if (kind == 0) {
        let squash = 0.35 + 0.65 * abs(cos(tilt));
        let dd = length(vec2f(q.x, q.y / squash)) - 0.66;
        return (abs(dd) - 0.24) * mix(squash, 1.0, 0.5);
    }
    if (kind == 1) {
        let reach = 0.5 * (0.4 + 0.6 * abs(cos(tilt)));
        let c = vec2f(0.0, clamp(q.y, -reach, reach));
        return length(q - c) - 0.4;
    }
    if (kind == 2) {
        let w = abs(q) - vec2f(0.38);
        return length(max(w, vec2f(0.0))) + min(max(w.x, w.y), 0.0) - 0.24;
    }
    return length(q) - 0.85;
}
// How far in from the edge the surface reaches the top: a tube's or ball's half thickness, a box's bevel.
fn shapeDepth(kind: i32) -> f32 {
    if (kind == 0) { return 0.24; }
    if (kind == 1) { return 0.4; }
    if (kind == 2) { return 0.22; }
    return 0.85;
}
// Where a shape would be without the others, its size and its weight: its own lane, rising at its
// own pace, swaying, and coming back from below.
fn shapeAt(i: i32, grow: f32) -> vec4f {
    let fi = f32(i);
    let h1 = hash(vec2f(fi, u.seed * 97.0));
    let h2 = hash(vec2f(fi + 31.0, u.seed * 53.0));
    let lane = f32((i * 3) % SHAPES);
    let speed = mix(0.06, 0.12, h2);
    let y = fract(h1 + u.time * speed / 3.4) * 3.4 - 1.7;
    let x = ((lane + 0.5) / f32(SHAPES) - 0.5) * 0.9 + 0.025 * sin(u.time * 0.3 * (0.6 + h2) + fi * 1.7);
    let r = mix(0.075, 0.13, hash(vec2f(fi + 7.0, u.seed * 13.0))) * grow;
    return vec4f(x, y, r, r * r * select(1.0, 0.45, i % 4 == 0));
}
// Two touching shapes pushed apart, the lighter one further, each turned a little by the knock.
fn part(a: ptr<function, vec4f>, ka: ptr<function, f32>, b: ptr<function, vec4f>, kb: ptr<function, f32>) {
    let d = (*b).xy - (*a).xy;
    let dist = length(d);
    let over = (*a).z + (*b).z + 0.01 - dist;
    if (over <= 0.0 || dist < 0.0001) { return; }
    let wa = (*b).w / ((*a).w + (*b).w);
    let dir = d / dist;
    *a = vec4f((*a).xy - dir * over * wa, (*a).zw);
    *b = vec4f((*b).xy + dir * over * (1.0 - wa), (*b).zw);
    *ka += over * wa;
    *kb -= over * (1.0 - wa);
}
fn drawShape(col: vec3f, p: vec2f, px: f32, s: vec4f, knock: f32, i: i32) -> vec3f {
    let r = s.z;
    let rel = p - s.xy;
    if (dot(rel, rel) > (r + 4.0 * px) * (r + 4.0 * px)) { return col; }
    let fi = f32(i);
    let kind = i % 4;
    let spin = mix(-0.5, 0.5, hash(vec2f(fi + 3.0, u.seed * 29.0)));
    let angle = u.time * spin + fi * 1.9 + knock * 14.0;
    let tilt = u.time * 0.4 * (0.5 + abs(spin)) + fi;
    let cs = cos(angle);
    let sn = sin(angle);
    let q = mat2x2f(cs, -sn, sn, cs) * rel / r;
    let d = shapeSd(kind, q, tilt);
    let aa = px / r;
    let cover = smoothstep(aa, -aa, d);
    if (cover <= 0.0) { return col; }
    let e = 0.01;
    let g = vec2f(shapeSd(kind, q + vec2f(e, 0.0), tilt) - shapeSd(kind, q - vec2f(e, 0.0), tilt),
        shapeSd(kind, q + vec2f(0.0, e), tilt) - shapeSd(kind, q - vec2f(0.0, e), tilt));
    let outward = g / max(length(g), 0.0001);
    let t = 1.0 - clamp(-d / shapeDepth(kind), 0.0, 1.0);
    let local = normalize(vec3f(outward * t, sqrt(max(1.0 - t * t, 0.0)) + 0.001));
    // Back from the shape's own turn to the room's.
    let n = vec3f(cs * local.x + sn * local.y, -sn * local.x + cs * local.y, local.z);
    var paint = c0();
    if (kind == 1) { paint = c1(); } else if (kind == 2) { paint = c2(); } else if (kind == 3) { paint = mix(vec3f(1.0), c2(), 0.4); }
    let key = normalize(vec3f(0.45, 0.6, 0.66));
    let diffuse = max(dot(n, key), 0.0);
    let spec = pow(max(dot(n, normalize(key + vec3f(0.0, 0.0, 1.0))), 0.0), 70.0);
    let fresnel = pow(1.0 - n.z, 3.0);
    let room = mix(c0() * 0.2, c1(), 0.5 + 0.5 * n.y);
    var lit = paint * (0.16 + 0.84 * diffuse) * 0.8 + vec3f(spec * 1.4) + fresnel * (room * 0.6 + c2() * 0.3);
    // Smaller ones sit farther back, in the dark.
    lit *= mix(0.45, 1.0, smoothstep(0.075, 0.13, r));
    return mix(col, lit, cover);
}
fn shapes(p: vec2f, px: f32) -> vec3f {
    var col = backdrop(p) * 2.0 + c0() * 0.04 * smoothstep(-1.2, 1.2, p.y);
    let grow = 1.0 + 0.05 * bass();
    // One variable per lane, left to right (shape (lane * 5) % 7 runs in each, as shapeAt deals them):
    // phone graphics chips are slow with lists indexed in a loop.
    var s0 = shapeAt(0, grow);
    var s1 = shapeAt(5, grow);
    var s2 = shapeAt(3, grow);
    var s3 = shapeAt(1, grow);
    var s4 = shapeAt(6, grow);
    var s5 = shapeAt(4, grow);
    var s6 = shapeAt(2, grow);
    var k0 = 0.0;
    var k1 = 0.0;
    var k2 = 0.0;
    var k3 = 0.0;
    var k4 = 0.0;
    var k5 = 0.0;
    var k6 = 0.0;
    // Neighbours apart, right then back left, then shapes two lanes apart, then once more: as few
    // overlaps left as pushing every pair twice, for half the work.
    part(&s0, &k0, &s1, &k1);
    part(&s1, &k1, &s2, &k2);
    part(&s2, &k2, &s3, &k3);
    part(&s3, &k3, &s4, &k4);
    part(&s4, &k4, &s5, &k5);
    part(&s5, &k5, &s6, &k6);
    part(&s4, &k4, &s5, &k5);
    part(&s3, &k3, &s4, &k4);
    part(&s2, &k2, &s3, &k3);
    part(&s1, &k1, &s2, &k2);
    part(&s0, &k0, &s1, &k1);
    part(&s0, &k0, &s2, &k2);
    part(&s1, &k1, &s3, &k3);
    part(&s2, &k2, &s4, &k4);
    part(&s3, &k3, &s5, &k5);
    part(&s4, &k4, &s6, &k6);
    part(&s0, &k0, &s1, &k1);
    part(&s1, &k1, &s2, &k2);
    part(&s2, &k2, &s3, &k3);
    part(&s3, &k3, &s4, &k4);
    part(&s4, &k4, &s5, &k5);
    part(&s5, &k5, &s6, &k6);
    col = drawShape(col, p, px, s0, k0, 0);
    col = drawShape(col, p, px, s1, k1, 5);
    col = drawShape(col, p, px, s2, k2, 3);
    col = drawShape(col, p, px, s3, k3, 1);
    col = drawShape(col, p, px, s4, k4, 6);
    col = drawShape(col, p, px, s5, k5, 4);
    col = drawShape(col, p, px, s6, k6, 2);
    return col;
}

// Shared by the five scenes.
struct Uniforms {
    time: f32,
    resolution: vec2f,
    tone: vec4f,
    seed: f32,
    playing: f32,
    scene: f32,
}
@group(0) @binding(0) var<uniform> u: Uniforms;

// Hash without Sine (Dave Hoskins, MIT): float maths only, since phone graphics chips are slow at
// integer maths, and steady for the small coordinates the scenes give it.
fn hash(p: vec2f) -> f32 {
    var p3 = fract(vec3f(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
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
    col += (hash(floor(pixel) + (floor(u.time * 24.0) % 61.0) * vec2f(7.0, 13.0)) - 0.5) * 0.015;
    return vec4f(col, 1.0);
}

@fragment
fn main(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
    let frag = vec2f(pixel.x, u.resolution.y - pixel.y);
    let side = min(u.resolution.x, u.resolution.y);
    let p = (frag - 0.5 * u.resolution) / side;
    let uv = frag / u.resolution;
    var col: vec3f;
    let px = 1.0 / side;
    if (u.scene < 0.5) { col = waves(p, px); }
    else if (u.scene < 1.5) { col = metal(p, px); }
    else if (u.scene < 2.5) { col = snow(p, px); }
    else if (u.scene < 3.5) { col = fur(p, px); }
    else { col = shapes(p, px); }
    return finish(col, uv, pixel.xy);
}
