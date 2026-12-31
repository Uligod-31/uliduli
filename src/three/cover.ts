import * as THREE from 'three';

// Mistura de texturas: areia, neve, musgo, cinza ou pó assentam por cima da matéria de base onde o fariam de verdade
// (cantos, juntas, topos, pés das paredes). A mistura segue o relevo, por isso as margens são recortadas e nunca um degradê.

/** a, b: cores da matéria que assenta; no chão `amt` manchas ao acaso e `near` junto às paredes; nas paredes `top` e `base`. */
export interface Cover { a: number; b: number; amt?: number; near?: number; top?: number; base?: number; rough: number; bump?: number; hide?: number }

const MOSS: [number, number] = [0x64803a, 0x36481e], SNOW: [number, number] = [0xe6eff7, 0xa9bfd2], SAND: [number, number] = [0xe0bf80, 0xa98248], ASH: [number, number] = [0x7c6c6e, 0x43363a];
const c = (p: [number, number], o: Omit<Cover, 'a' | 'b'>): Cover => ({ a: p[0], b: p[1], ...o });
export const FLOOR_COVER: Record<string, Cover> = {
  flag: c(MOSS, { amt: 0.26, near: 0.5, rough: 0.96, bump: 0.5 }), planet: c([0x8f8468, 0x5c5442], { amt: 0.5, near: 0.7, rough: 1, bump: 0.35 }), sand: c(SAND, { amt: 0.5, near: 0.85, rough: 1, bump: 0.3 }),
  ice: c(SNOW, { amt: 0.3, near: 0.8, rough: 0.9, bump: 0.3 }), obsidian: c(ASH, { amt: 0.45, near: 0.7, rough: 1, bump: 0.35 }), moss: c([0x5e7a36, 0x34481c], { amt: 0.3, near: 0.5, rough: 1, bump: 0.6 }),
  metal: c([0x62917a, 0x3c5a4a], { amt: 0.27, near: 0.42, rough: 0.9, bump: 0.25 }), wood: c([0xa48c6c, 0x7a6246], { amt: 0.26, near: 0.6, rough: 1, bump: 0.15 }), planks: c([0xa8b6c4, 0x6e7e8e], { amt: 0.22, near: 0.55, rough: 0.92, bump: 0.3 }),
  wet: c([0x164468, 0x0c2440], { amt: 0.5, near: 0.35, rough: 0.06, bump: 0.06, hide: 0.4 }), grid: c([0x2a1846, 0x140c26], { amt: 0.4, near: 0.3, rough: 0.06, bump: 0.05, hide: 0.35 }), deck: c([0x5a6874, 0x343e48], { amt: 0.36, near: 0.6, rough: 0.8, bump: 0.2 }),
  chart: c([0x4a5cc0, 0x222c74], { amt: 0.36, near: 0.5, rough: 0.7, bump: 0.2, hide: 0.45 }), pearl: c([0xffffff, 0xe4def4], { amt: 0.42, near: 0.6, rough: 0.8, bump: 0.25 }), savanna: c([0xccac5a, 0x8a7030], { amt: 0.42, near: 0.75, rough: 1, bump: 0.5 }),
  stage: c([0x6e5a78, 0x44364e], { amt: 0.3, near: 0.6, rough: 0.95, bump: 0.15 }), mosaic: c([0xb07a34, 0x74481c], { amt: 0.3, near: 0.6, rough: 0.95, bump: 0.25 }),
};
export const WALL_COVER: Record<string, Cover> = {
  stone: c(MOSS, { top: 0.42, base: 0.55, rough: 0.96, bump: 0.5 }), hiero: c(SAND, { top: 0.5, base: 0.85, rough: 1, bump: 0.3 }), runes: c([0xb4c0cc, 0x7a8a9a], { top: 0.47, base: 0.3, rough: 0.92, bump: 0.3 }), ice: c(SNOW, { top: 0.8, base: 0.4, rough: 0.9, bump: 0.3 }),
  obsidian: c(ASH, { top: 0.5, base: 0.62, rough: 1, bump: 0.35 }), bark: c([0x5e7a36, 0x34481c], { top: 0.46, base: 0.5, rough: 1, bump: 0.6 }), brass: c([0x5c9a80, 0x35584a], { top: 0.2, base: 0.72, rough: 0.9, bump: 0.25 }),
  shelves: c([0xb09a7a, 0x7c6648], { top: 0.5, base: 0.25, rough: 1, bump: 0.15 }), mandala: c([0xb07a34, 0x6c4018], { top: 0.3, base: 0.55, rough: 0.95, bump: 0.25 }), ink: c([0x1f6a7c, 0x0e3448], { top: 0.2, base: 0.6, rough: 0.25, bump: 0.4 }),
  hull: c([0x4a5660, 0x2a333b], { top: 0.2, base: 0.6, rough: 0.85, bump: 0.2 }), circuit: c([0x33204e, 0x180e2a], { top: 0.1, base: 0.5, rough: 0.3, bump: 0.1 }), astral: c([0x5a6cd0, 0x28348a], { top: 0.42, base: 0.35, rough: 0.7, bump: 0.2 }),
  cloud: c([0xffffff, 0xe6dff4], { top: 0.5, base: 0.5, rough: 0.9, bump: 0.3 }), jungle: c([0x8a6a34, 0x54401e], { top: 0.25, base: 0.68, rough: 1, bump: 0.5 }), amp: c([0x6e5a78, 0x44364e], { top: 0.3, base: 0.45, rough: 0.95, bump: 0.15 }),
};

let _grain: THREE.DataTexture | undefined;
/** Grão repetível: r altura fina, g/b inclinação (relevo), a manchas grandes. Um só para o jogo todo. */
export function grain(): THREE.DataTexture {
  if (_grain) return _grain;
  const N = 256, H = new Float32Array(N * N), A = new Float32Array(N * N);
  const h = (x: number, y: number, s: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const noise = (x: number, y: number, p: number, s: number) => {   // ruído de valor com período p
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = i % p, b = (i + 1) % p, q = j % p, w = (j + 1) % p;
    return (h(a, q, s) * (1 - u) + h(b, q, s) * u) * (1 - v) + (h(a, w, s) * (1 - u) + h(b, w, s) * u) * v;
  };
  const sum = (x: number, y: number, p: number, oct: number, s: number) => { let v = 0, k = 0.5, t = 0; for (let o = 0; o < oct; o++) { v += k * noise((x / N) * p, (y / N) * p, p, s + o); t += k; k *= 0.55; p *= 2; } return v / t; };
  let lo = 1, hi = 0, la = 1, ha = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; H[i] = sum(x, y, 8, 5, 3); A[i] = sum(x, y, 4, 4, 40); lo = Math.min(lo, H[i]); hi = Math.max(hi, H[i]); la = Math.min(la, A[i]); ha = Math.max(ha, A[i]); }
  const d = new Uint8Array(N * N * 4), at = (x: number, y: number) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, o = i * 4;
    d[o] = ((H[i] - lo) / (hi - lo)) * 255; d[o + 1] = Math.max(0, Math.min(255, 128 - (at(x + 1, y) - at(x - 1, y)) * 1400)); d[o + 2] = Math.max(0, Math.min(255, 128 - (at(x, y + 1) - at(x, y - 1)) * 1400)); d[o + 3] = ((A[i] - la) / (ha - la)) * 255;
  }
  _grain = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); _grain.wrapS = _grain.wrapT = THREE.RepeatWrapping; _grain.magFilter = THREE.LinearFilter; _grain.minFilter = THREE.LinearMipmapLinearFilter; _grain.generateMipmaps = true; _grain.anisotropy = 4; _grain.needsUpdate = true;
  return _grain;
}

const f = (v: number) => v.toFixed(3), rgb = (hex: number) => { const k = new THREE.Color(hex); return `vec3(${f(k.r)}, ${f(k.g)}, ${f(k.b)})`; };
/** GLSL dentro de `main`, depois da cor da matéria: calcula `cw` (0 base, 1 coberto) e mistura a cor. */
export const coverColor = (C: Cover, floor: boolean) => `
        vec2 cp = vFl.xz + vFl.y * vec2(0.71, 0.63);                       // corre sem costura do topo para os lados
        vec4 cg = texture2D(uGrain, cp * 0.62), cm = texture2D(uGrain, cp * 0.117 + 0.31);
        float cdeep = min(1.0, dot(diffuseColor.rgb, vec3(0.7)));            // zonas claras são altas: enchem-se por último
        ${floor
    ? `float cdrive = vFl.y > -0.04 ? ${f(C.amt ?? 0)} * (cm.a * 2.0 - 0.45) + ${f(C.near ?? 0)} * (1.0 - cao) * 1.25 : 0.0;`
    : `float cup = smoothstep(0.35, 0.92, inverseTransformDirection(normalize(vNormal), viewMatrix).y), clow = 1.0 - smoothstep(0.0, 0.34, vFl.y);
        float cdrive = ${f(C.top ?? 0)} * cup * (0.35 + cm.a * 1.1) + ${f(C.base ?? 0)} * clow * (0.4 + cm.a);`}
        float cw = smoothstep(0.4, 0.56, cdrive + (cg.r - 0.5) * 0.42 - (cdeep - 0.3) * 0.16);
        diffuseColor.rgb *= 0.86 + 0.28 * cm.a;                             // manchas largas: nenhuma casa fica igual à do lado
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(${rgb(C.b)}, ${rgb(C.a)}, cg.r) * (0.82 + 0.36 * cm.a), cw * 0.92);`;
export const coverNormal = (C: Cover) => `
        normal = normalize(mix(normal, normalize(vNormal), cw * 0.7) + (viewMatrix * vec4(cg.g - 0.5, 0.0, cg.b - 0.5, 0.0)).xyz * (cw * ${f(C.bump ?? 0.3)} * 1.6));`;
export const coverRough = (C: Cover) => `roughnessFactor = mix(roughnessFactor, ${f(C.rough)}, cw);`;
export const coverGlow = (C: Cover) => `totalEmissiveRadiance *= 1.0 - cw * ${f(C.hide ?? 0.8)};`;

/** Como cada chão pode ser virado para as casas não saírem iguais: oito posições, meia volta, ou tábuas desencontradas. */
export const TURN: Record<string, 'eight' | 'half' | number> = { wood: 4, planks: 5, stage: 'half', grid: 'half', deck: 'half' };
export const turnUv = (t: 'eight' | 'half' | number) => {
  const go = (v: string) => `${v} = turn(${v}, th);`;
  return {
    fn: `vec2 turn(vec2 u, vec3 h){ ${typeof t === 'number' ? `u = h.x > 0.5 ? 1.0 - u : u; return u + vec2(h.y, floor(h.z * ${t}.0) / ${t}.0);`
      : t === 'half' ? 'return h.x > 0.5 ? 1.0 - u : u;' : 'u = h.x > 0.5 ? u.yx : u; u.x = h.y > 0.5 ? 1.0 - u.x : u.x; u.y = h.z > 0.5 ? 1.0 - u.y : u.y; return u;'} }`,
    run: `{ vec2 tp = floor(instanceMatrix[3].xz * 2.0 + 0.5); vec3 th = fract(sin(vec3(dot(tp, vec2(12.9898, 78.233)), dot(tp, vec2(39.346, 11.135)), dot(tp, vec2(73.156, 52.235)))) * 43758.5453);
          #ifdef USE_MAP
            ${go('vMapUv')}
          #endif
          #ifdef USE_NORMALMAP
            ${go('vNormalMapUv')}
          #endif
          #ifdef USE_EMISSIVEMAP
            ${go('vEmissiveMapUv')}
          #endif
        }`,
  };
};
