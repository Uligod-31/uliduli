import * as THREE from 'three';

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const h1 = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
/** Ruído de valor 1D suave (0..1). */
export function vnoise(x: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return h1(i) * (1 - u) + h1(i + 1) * u;
}

function canvas(w: number, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

let _hedge: THREE.CanvasTexture | undefined;
/** Textura de folhagem em tons de cinzento (a cor vem do material). */
export function hedgeTexture(): THREE.CanvasTexture {
  if (_hedge) return _hedge;
  const c = canvas(256), g = c.getContext('2d')!;
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 256, 256);
  let s = 12345;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const v = 90 + Math.floor(r() * 150);
    g.fillStyle = `rgba(${v},${v},${v},0.55)`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 3 + r() * 9, 2 + r() * 5, r() * 3.14, 0, 6.28);
    g.fill();
  }
  _hedge = new THREE.CanvasTexture(c);
  _hedge.wrapS = _hedge.wrapT = THREE.RepeatWrapping;
  _hedge.repeat.set(2, 1);
  _hedge.colorSpace = THREE.SRGBColorSpace;
  return _hedge;
}

let _glow: THREE.CanvasTexture | undefined;
export function glowTexture(): THREE.CanvasTexture {
  if (_glow) return _glow;
  const c = canvas(256), g = c.getContext('2d')!;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  // queda como a de uma luz verdadeira: núcleo vivo e cauda longa (em linha reta parecia um disco)
  for (let i = 0; i <= 24; i++) { const r = i / 24, a = Math.max(0, (1 / (1 + 11 * r * r) - 1 / 12) / (1 - 1 / 12)) * (1 - r * r * 0.5); gr.addColorStop(r, `rgba(255,255,255,${a.toFixed(4)})`); }
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}

export function glowSprite(color: number, size: number, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  m.toneMapped = false;
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

/** Foco de palco: denso ao centro, desfeito nas bordas e no fundo; some perto da câmara para nunca lavar a imagem. */
export class SpotMaterial extends THREE.ShaderMaterial {
  readonly tint: THREE.Color;
  constructor(color: THREE.ColorRepresentation, k = 1) {
    const tint = new THREE.Color(color).multiplyScalar(k);
    super({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
      uniforms: { tint: { value: tint }, a: { value: 0.1 } },
      vertexShader: 'varying vec3 vN; varying vec3 vP; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vP = mv.xyz; vY = uv.y; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 tint; uniform float a; varying vec3 vN; varying vec3 vP; varying float vY; void main(){ float f = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(tint, a * 1.9 * f * f * smoothstep(0.0, 0.55, vY) * smoothstep(1.5, 7.0, -vP.z)); }',
    });
    this.tint = tint;
  }
  set strength(v: number) { this.uniforms.a.value = v; }
}

let _beam: THREE.CanvasTexture | undefined;
/** Feixe de luz que se desfaz para cima (sem isto acabava num corte de cilindro). */
export function beamTexture(): THREE.CanvasTexture {
  if (_beam) return _beam;
  const c = canvas(4, 128), g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.45, '#3a3a3a'); gr.addColorStop(1, '#fff');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  return (_beam = new THREE.CanvasTexture(c));
}

/** Cor "HDR" para o bloom (valores > 1 brilham). */
export function hdr(color: number, k = 2): THREE.Color {
  return new THREE.Color(color).multiplyScalar(k);
}

/** Marca uma textura feita só para um objeto: sai da memória com ele (as outras são partilhadas e ficam). */
export const own = <T extends THREE.Texture>(t: T): T => { t.userData.own = true; return t; };

export function disposeTree(o: THREE.Object3D) {
  o.traverse((n: any) => {
    if (n.isInstancedMesh) n.dispose(); // as matrizes e as cores de cada cópia também ocupam a placa gráfica
    if (n.geometry) n.geometry.dispose();
    if (n.material) {
      const ms = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of ms) { for (const x of [m.map, m.normalMap]) if (x?.userData.own) x.dispose(); m.dispose(); }
    }
  });
}

export function makeClockTexture(): THREE.CanvasTexture {
  const S = 512, c = canvas(S), g = c.getContext('2d')!;
  const gr = g.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, S / 2);
  gr.addColorStop(0, '#fff6dc'); gr.addColorStop(0.8, '#e8c98a'); gr.addColorStop(1, '#b98a3a');
  g.fillStyle = gr; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 6, 0, 6.283); g.fill();
  g.lineWidth = 14; g.strokeStyle = '#6a4a18'; g.stroke();
  g.fillStyle = '#3a2a10'; g.font = 'bold 54px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const rom = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  rom.forEach((t, i) => {
    const a = (i / 12) * 6.283 - 1.5708;
    g.fillText(t, S / 2 + Math.cos(a) * 190, S / 2 + Math.sin(a) * 190);
  });
  g.strokeStyle = '#2a1a08'; g.lineCap = 'round';
  g.lineWidth = 16; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + 90, S / 2 - 70); g.stroke();
  g.lineWidth = 10; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 - 40, S / 2 - 140); g.stroke();
  g.fillStyle = '#2a1a08'; g.beginPath(); g.arc(S / 2, S / 2, 16, 0, 6.283); g.fill();
  const t = own(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeCheckerTexture(a: string, b: string, n = 8): THREE.CanvasTexture {
  const S = 256, c = canvas(S), g = c.getContext('2d')!;
  const s = S / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * s, y * s, s, s); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

let _grime: THREE.CanvasTexture | undefined;
/** Chão sujo: manchas, riscos e fendas em tons de cinzento (a cor vem do material). */
export function grimeTexture(): THREE.CanvasTexture {
  if (_grime) return _grime;
  const c = canvas(256), g = c.getContext('2d')!;
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, 256, 256);
  let s = 777;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) {
    const v = 120 + Math.floor(r() * 100);
    g.fillStyle = `rgba(${v},${v},${v},${0.1 + r() * 0.22})`;
    g.beginPath(); g.ellipse(r() * 256, r() * 256, 6 + r() * 30, 4 + r() * 20, r() * 3, 0, 6.28); g.fill();
  }
  g.strokeStyle = 'rgba(40,40,40,.55)'; g.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    let x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(0, 0, 256, 256);   // juntas entre lajes
  _grime = new THREE.CanvasTexture(c); _grime.colorSpace = THREE.SRGBColorSpace;
  return _grime;
}
