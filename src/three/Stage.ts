import * as THREE from 'three';
import { ProgramKeeper } from './programs';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Maze } from '../core/maze';
import { WorldDef } from '../worlds';
import { buildIsland, Island } from './island';
import { Scenery, sunFor, themeFor } from './scenery';
import { makeFlame, makePortal, Trail } from './actors';
import { rotCell } from '../core/mech';
import { LOW } from '../core/viva';
import { makeUli, makeGuard, animateFlame } from './nightmare';
import { makeAnimal, Animal, Beast } from './animals';
import { makeTitleGiant, TitleGiant } from './titlegiant';
import { OrbitTitle } from './orbit';
import { Concert } from './concert';
import type { DuelFx } from './duelfx';
import { Weather, Mist } from './weather';
import type { Weather as WeatherMode } from '../worlds';
import { sfx } from '../core/audio';
import { mix, brandAt } from '../core/theme';
import { glowSprite, hdr, disposeTree } from './common';
import { setFire, clearFires, FIRES } from './firelight';
import { H, ST, SB } from '../core/theme';
import { flameTime, flamePx } from './flame';
import { Sparks, sprayOn, sprayPx } from './spray';

export type ViewMode = 'follow' | 'overview';

const DPR_MAX = 2.25;

export class Stage {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 4000);
  el: HTMLCanvasElement;

  hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 1.05);
  sun = new THREE.DirectionalLight(0xffe2b0, 2.4);
  rim = new THREE.DirectionalLight(0xffa060, 1.4);
  lamp = new THREE.PointLight(0xffe8c0, 0.5, 6, 1.6);

  island?: Island;
  scenery?: Scenery;
  maze?: Maze;
  uli = makeUli();
  portal = makePortal();
  trail = new Trail();
  private ringTrails: Trail[] = [];
  private targets: THREE.Group[] = [];
  private baseZoom = 1;
  sliding = 0;            // 1 enquanto o Uli desliza
  uliScale = 1;           // encolhe ao entrar num buraco de verme
  private slideCur = 0;
  private spin?: { l: number; from: number; player?: { x: number; y: number; dir: number }; guards: { G: Stage['guards'][number]; x: number; y: number }[]; roses: { c: number; g: THREE.Group }[] };
  private spinLift = 0;
  roses = new Map<number, THREE.Group>();
  orbs: { m: THREE.Group; life: number; delay: number; base: THREE.Vector3 }[] = [];
  private sparks = new Sparks();
  // Chama Viva: o Uli encolhe e a escuridão fecha-se à medida que a luz se gasta
  private life = 1;
  private lifeCur = 1;
  private flashT = 0;
  private dying = 0;
  // Vaga 3: tamanho (Jardim), montaria (Animal) e eco (Relógio)
  private sizeK = 1;
  private sizeCur = 1;
  private zoomK = 1;
  private mount?: { kind: Beast; a: Animal };
  private rideCur = 0;
  private ghost?: THREE.Group;
  private ghostAt?: THREE.Vector3;
  private warpT = 0;

  guards: { g: THREE.Group; x: number; y: number; tx: number; ty: number; dir: number; walk: number; stun?: boolean }[] = [];
  /** posição do jogador em unidades de grelha (células, fracionário), salto e direção */
  player = { x: 0, y: 0, h: 0, dir: 0 };
  view: ViewMode = 'follow';
  mode: 'off' | 'game' | 'title' = 'off';
  introT = 1;
  celebrate = 0;
  private dark = 0;
  private darkTarget = 0;
  private darkR = 4;
  private t = 0;
  private shakeT = 0;
  private last = 0;
  private w = 0;
  private h = 0;
  private camPos = new THREE.Vector3(0, 12, 10);
  /** vista do jogador: rodar, inclinar, aproximar e arrastar o mapa (alvo e valor suavizado) */
  private vw = { yaw: 0, pitch: 0, zoom: 1, px: 0, pz: 0 };
  private vc = { yaw: 0, pitch: 0, zoom: 1, px: 0, pz: 0 };
  private vVel = { yaw: 0 };
  private camLook = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private raf = 0;
  private titleAng = 0;
  private fx: ShaderPass;
  private dangerCur = 0;
  private pulseCur = 0;
  private fogBase = new THREE.Color();
  frames = 0;
  private ema = 1 / 60;
  private slow = 0;
  quality = 0;
  private spot = sunFor();
  private planet = false;
  private giant?: TitleGiant;
  orbit?: OrbitTitle;
  private orbitCache?: OrbitTitle;
  concert?: Concert;
  private duel?: DuelFx;
  /** 0..1: clarão do mergulho num planeta (para o ecrã inicial desenhar por cima) */
  onOrbitFlash?: (a: number) => void;
  private weather = new Weather();
  private mist = new Mist();
  private guardsArmed = false;
  private th: ReturnType<typeof themeFor> = { top: 0, mid: 0, horizon: 0, ground: 0, ground2: 0, sun: 0 };
  private fogNear = 90;
  private fogFar = 900;
  private prevP = new THREE.Vector3();
  private speed = 0;
  private walkT = 0;

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_MAX));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;   // redesenha-se imagem sim, imagem não (render)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.4;
    this.el = this.renderer.domElement;
    Object.assign(this.el.style, { position: 'fixed', left: '0', top: '0', zIndex: '0', display: 'none' });
    document.body.insertBefore(this.el, document.body.firstChild);
    this.guardContext();

    const ext = this.renderer.extensions;
    const msaa = this.renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa ? 4 : 0 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.5, 1.5);
    // buffers de 8 bits no bloom: compatíveis com todas as GPUs/browsers móveis
    const b = this.bloom;
    for (const t of [b.renderTargetBright, ...b.renderTargetsHorizontal, ...b.renderTargetsVertical]) { t.texture.type = THREE.UnsignedByteType; t.dispose(); }
    this.composer.addPass(this.bloom);
    // grão, vinheta e aberração cromática: ar de filme sujo / punk
    this.fx = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, pulse: { value: 0 }, danger: { value: 0 }, grade: { value: 0 }, lift: { value: 0 }, res: { value: new THREE.Vector2(1 / 400, 1 / 700) }, candle: { value: new THREE.Vector2(0.5, 0.5) }, cr: { value: 1 }, dim: { value: 0 }, low: { value: 0 }, flash: { value: 0 }, warp: { value: 0 }, punch: { value: 0 }, expo: { value: 1 }, shade: { value: new THREE.Color(0, 0, 0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform float pulse; uniform float danger; uniform float grade; uniform float punch; uniform float expo; uniform vec3 shade; uniform float lift; uniform vec2 res; uniform vec2 candle; uniform float cr; uniform float dim; uniform float low; uniform float flash; uniform float warp; varying vec2 vUv;
        float h1(float x){ return fract(sin(x * 91.7) * 43758.5453); }
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        float lum1(vec3 v){ float l = dot(v, vec3(0.299, 0.587, 0.114)); return l / (0.35 + l); }
        vec3 aces(vec3 v){
          v = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777) * v;
          vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602) * (a / b), 0.0, 1.0);
        }
        void main(){
          vec2 c = vUv - 0.5; float d = dot(c,c);
          // falha de ecrã (Neon): fatias que saltam de lado e cores que se separam
          float slice = step(0.62, h1(floor(vUv.y * 34.0) + floor(time * 3.0))) * warp;
          vec2 uvG = vUv + vec2(slice * (h1(floor(vUv.y * 34.0) * 3.1 + time) - 0.5) * 0.16, 0.0);
          // no jogo as cores quase não se separam: as franjas vermelhas e verdes tiravam nitidez às paredes
          vec2 off = c * mix(d * 0.005 + pulse * 0.01, d * 0.0012 + pulse * 0.0025, punch) + vec2(warp * 0.018, 0.0);
          vec3 col = texture2D(tDiffuse, uvG).rgb;
          if (punch < 0.5 || warp > 0.004) { col.r = texture2D(tDiffuse, uvG + off).r; col.b = texture2D(tDiffuse, uvG - off).b; }
          vec3 pE = texture2D(tDiffuse, vUv + vec2(res.x, 0.0)).rgb, pW = texture2D(tDiffuse, vUv - vec2(res.x, 0.0)).rgb, pN = texture2D(tDiffuse, vUv + vec2(0.0, res.y)).rgb, pS = texture2D(tDiffuse, vUv - vec2(0.0, res.y)).rgb;
          vec3 nb = (pE + pW + pN + pS) * 0.25;
          if (punch < 0.5) col = max(col + clamp(col - nb, -0.3, 0.3) * 0.7, 0.0);
          else {
            // nitidez sem auréola: nunca passa do mais claro nem do mais escuro à volta (antes as arestas ganhavam um risco de outra cor)
            col = clamp(col + (col - nb) * 0.45, min(col, min(min(pE, pW), min(pN, pS))), max(col, max(max(pE, pW), max(pN, pS))));
            // arestas: onde há um degrau, a cor corre ao longo dele e a escada desaparece
            vec4 L = vec4(lum1(pE), lum1(pW), lum1(pN), lum1(pS)); vec2 gr = vec2(L.x - L.y, L.z - L.w); float ed = length(gr);
            if (ed > 0.07 && warp < 0.004) {
              vec2 tg = vec2(-gr.y, gr.x) / ed * res;
              vec3 a = texture2D(tDiffuse, vUv + tg * 0.75).rgb, b = texture2D(tDiffuse, vUv - tg * 0.75).rgb, c2 = texture2D(tDiffuse, vUv + tg * 1.75).rgb, d2 = texture2D(tDiffuse, vUv - tg * 1.75).rgb;
              float wa = 1.0 / (1.0 + dot(a, vec3(0.333))), wb = 1.0 / (1.0 + dot(b, vec3(0.333))), wc = 0.6 / (1.0 + dot(c2, vec3(0.333))), wd = 0.6 / (1.0 + dot(d2, vec3(0.333))), wm = 0.8 / (1.0 + dot(col, vec3(0.333)));
              col = mix(col, (a * wa + b * wb + c2 * wc + d2 * wd + col * wm) / (wa + wb + wc + wd + wm), smoothstep(0.07, 0.2, ed) * 0.9);
            }
          }
          col = mix(col, max((col - 0.32) * 1.14 + 0.32, 0.0), smoothstep(0.05, 0.5, dot(col, vec3(0.333))) * (1.0 - punch));
          col += lift * (1.0 - smoothstep(0.0, 0.32, dot(col, vec3(0.333)))) * (col * 1.2 + 0.012);
          col *= 1.0 - smoothstep(0.2, 0.7, d) * (0.38 + 0.2 * grade);
          col += vec3(0.42, 0.0, 0.04) * danger * smoothstep(0.24, 0.52, d) * (0.32 + 0.14 * sin(time * 0.6));
          // Chama Viva: longe do Uli escurece; o que brilha por si (chamas, portal, arestas de néon) continua a ver-se
          float away = length((vUv - candle) * vec2(res.y / res.x, 1.0));
          float keep = smoothstep(0.7, 1.5, dot(col, vec3(0.299, 0.587, 0.114)));
          col *= 1.0 - dim * smoothstep(cr, cr + 0.26, away) * (1.0 - 0.7 * keep);
          col += vec3(0.42, 0.13, 0.0) * low * smoothstep(0.1, 0.5, d) * (0.6 + 0.4 * sin(time * 0.9));
          col += vec3(1.0, 0.55, 0.22) * flash * (1.0 - smoothstep(0.0, 0.12 + 0.5 * (1.0 - flash), away)) * 0.5;
          // revelação: curva de filme que guarda o tom das cores fortes (só por canal, laranjas e néons ficavam pastel)
          col *= expo / 0.6;
          vec3 film = aces(col); float pk = max(col.r, max(col.g, col.b));
          vec3 pure = col / max(pk, 1e-4) * aces(vec3(pk));
          col = mix(film, pure, 0.6 * punch);
          col = mix(col * 12.92, 1.055 * pow(max(col, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
          // cor e contraste no espaço do ecrã, com as sombras a puxar ao tom do mundo (nunca negro morto)
          float lu = dot(col, vec3(0.299, 0.587, 0.114));
          vec3 g2 = mix(vec3(lu), col, 1.16 - 0.14 * grade);
          g2 = mix(g2, g2 * g2 * (3.0 - 2.0 * g2), 0.42);
          g2 += shade * (1.0 - smoothstep(0.0, 0.38, lu));
          col = mix(col, g2, punch);
          gl_FragColor = vec4(clamp(col, 0.0, 1.0) + (h(vUv * 900.0 + time) - 0.5) * mix(0.02, 0.013, punch), 1.0);
        }`,
    });
    this.composer.addPass(this.fx);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sparks.mesh, this.hemi, this.sun, this.sun.target, this.rim, this.lamp);
    this.scene.add(this.uli, this.portal, this.trail.mesh, this.trail.dots, this.weather.group, this.mist.group);
  }

  // ───────────────────────── carregar um nível ─────────────────────────
  load(m: Maze, wd: WorldDef, seed: number, opts: { intro?: boolean } = {}) {
    this.clear();
    this.shadeTick = 0;
    this.maze = m;
    const pal = wd.pal;
    const theme = themeFor(wd.id, pal);
    this.planet = !!wd.planet;
    this.island = buildIsland(m, pal, seed, this.planet, wd.look);
    this.scenery = new Scenery(theme, this.island.radius, pal.accent, m.cols / 2, m.rows / 2);
    this.scene.add(this.island.group, this.scenery.group);
    this.fogBase.set(theme.horizon);
    this.mist.setColor(new THREE.Color(theme.horizon).lerp(new THREE.Color(0xffffff), 0.3).multiplyScalar(0.8));
    this.fogNear = Math.max(36, (theme.fogNear ?? 90) * 2.4); this.fogFar = Math.max(180, (theme.fogFar ?? 900) * 1.5);
    this.scene.fog = new THREE.Fog(theme.horizon, this.fogNear, this.fogFar);
    this.th = theme;
    this.fx.uniforms.grade.value = theme.grade ?? 0;
    this.fx.uniforms.lift.value = 0;
    // tom das sombras: o céu do mundo, muito escuro (o labirinto lê-se sem ficar leitoso)
    { const sh = this.fx.uniforms.shade.value as THREE.Color; sh.set(theme.mid).convertLinearToSRGB(); sh.multiplyScalar(0.055 / Math.max(0.05, sh.r, sh.g, sh.b)); }
    this.renderer.toneMappingExposure = theme.expo ?? 1.4;

    // luzes: sol-chave próprio de cada mundo, contra-luz no horizonte
    this.hemi.color.set(mix(theme.mid, 0xffffff, 0.55)); this.hemi.groundColor.set(mix(theme.horizon, 0x553322, 0.4));
    this.sun.color.set(theme.sunC ?? 0xffe2b0);
    const R = this.island.radius + 3;
    this.spot = sunFor(theme.kind);
    { const D = R * 2.15, S = this.spot; this.sun.position.set(S.x * Math.cos(S.h) * D, Math.sin(S.h) * D, S.z * Math.cos(S.h) * D); }
    this.sun.target.position.set(0, 0, 0);
    const cam = this.sun.shadow.camera;
    cam.left = -R * 1.15; cam.right = R * 1.15; cam.top = R * 1.15; cam.bottom = -R * 1.15; cam.near = 1; cam.far = R * 6;
    cam.updateProjectionMatrix();
    this.rim.color.set(theme.horizon);
    this.rim.position.set(this.scenery.sunDir.x * 80, 22, this.scenery.sunDir.z * 80);

    // pré-filtrar o céu como mapa de ambiente (reflexos no chão e no orbe)
    this.bakeSky();

    // atores
    this.trail.reset();
    this.ringTrails = [];
    this.spin = undefined; this.spinLift = 0;
    if (m.rings) for (let l = 1; l <= m.rings.n; l++) { const tr = new Trail(); this.ringTrails[l] = tr; this.island.layers![l].add(tr.mesh, tr.dots); }
    this.island.lava?.set(0, true);
    this.island.fx?.set?.(0, true);
    this.uliScale = 1;
    this.life = this.lifeCur = 1; this.flashT = 0; this.dying = 0;
    this.sizeK = this.sizeCur = 1; this.zoomK = 1; this.rideCur = 0; this.warpT = 0;
    this.setMount(undefined); this.setEcho(undefined);
    const portalPos = this.island.cellPos(m.exit);
    this.portal.position.copy(portalPos);
    this.tintPortal(this.planet);
    const accent = pal.accent;
    for (const ri of m.rosas) {
      const r = makeFlame(accent);
      r.position.copy(this.island.cellPos(ri));
      this.scene.add(r); this.roses.set(ri, r);
    }
    this.player.x = (m.start % m.cols) + 0.5; this.player.y = ((m.start / m.cols) | 0) + 0.5;
    this.player.h = 0; this.player.dir = 0;
    this.view = 'follow';
    // no gelo a câmara afasta-se um pouco, para se ver onde o deslize acaba
    this.baseZoom = m.mech === 'ice' ? 1.32 : 1; this.sliding = 0;
    this.vw = { yaw: 0, pitch: 0, zoom: this.baseZoom, px: 0, pz: 0 }; this.vc = { ...this.vw };
    this.setTargets([]);
    this.introT = opts.intro === false ? 1 : 0;
    this.celebrate = 0;
    this.darkTarget = this.dark = 0;
    this.scenery.setDark(0);
    this.setPhase(0, false);
    // câmara inicial
    this.placeCamera(0, true);
  }

  /** Ecrã inicial: o Sistema Uli (planetas-labirinto em órbita; sem labirinto de jogo). */
  loadOrbit(ids: string[], onSelect: (i: number) => void) {
    this.clear();
    this.maze = undefined;
    if (!this.orbitCache) this.orbitCache = new OrbitTitle(ids);
    this.orbit = this.orbitCache;
    this.orbit.onSelect = onSelect; this.orbit.reset();
    this.applyDpr();
    this.orbit.onFlash = (a) => this.onOrbitFlash?.(a);
    this.scene.add(this.orbit.group);
    this.scene.environment = null; this.scene.fog = null; this.scene.background = this.orbit.background;
    this.uli.visible = false; this.portal.visible = false; this.trail.mesh.visible = false; this.trail.dots.visible = false;
    this.hemi.intensity = 0; this.sun.intensity = 0; this.rim.intensity = 0; this.lamp.intensity = 0;
    this.fx.uniforms.grade.value = 0; this.fx.uniforms.lift.value = 0; this.fx.uniforms.danger.value = 0; this.fx.uniforms.dim.value = 0; this.fx.uniforms.low.value = 0; this.fx.uniforms.flash.value = 0; this.fx.uniforms.warp.value = 0; this.renderer.toneMappingExposure = 1.15;
    this.view = 'follow';
  }
  /** A banda em palco ocupa o cenário inteiro (o labirinto sai; volta no próximo `load`). */
  loadConcert(c: Concert) {
    this.clear();
    this.maze = undefined;
    this.concert = c; clearFires();
    this.scene.add(c.group);
    const night = new THREE.Color(0x0a0b12);
    this.scene.background = night; this.scene.fog = new THREE.Fog(night, 20, 40);
    this.showActors(false);
    const u = this.fx.uniforms;
    u.grade.value = 0; u.lift.value = 0.12; u.danger.value = 0; u.dim.value = 0; u.low.value = 0; u.flash.value = 0; u.warp.value = 0;
    this.renderer.toneMappingExposure = 1.25;
    this.camera.fov = 52; this.camera.updateProjectionMatrix();
    this.weather.visible = false; this.mist.group.visible = false;
  }
  private dropConcert() {
    if (!this.concert) return;
    this.scene.remove(this.concert.group); disposeTree(this.concert.group); this.concert = undefined;
    this.scene.background = null;
    this.showActors(true);
    this.camera.fov = 58; this.camera.updateProjectionMatrix();
  }
  private showActors(on: boolean) {
    this.uli.visible = on; this.portal.visible = on; this.trail.mesh.visible = on; this.trail.dots.visible = on;
    if (!on) { this.hemi.intensity = 0; this.sun.intensity = 0; this.rim.intensity = 0; this.lamp.intensity = 0; }
  }

  /** Concerto do Guardião: junta ao nível o guardião gigante, os focos e as muralhas de som. */
  setDuel(d: DuelFx) { this.dropDuel(); this.duel = d; this.scene.add(d.group); }
  private dropDuel() {
    if (!this.duel) return;
    this.scene.remove(this.duel.group); this.duel.dispose(); this.duel = undefined;
  }

  private dropOrbit() {
    if (!this.orbit) return;
    this.scene.remove(this.orbit.group); this.orbit.onFlash = undefined; this.orbit.onSelect = undefined; this.orbit = undefined; // fica em cache
    this.scene.background = null;
    this.uli.visible = true; this.portal.visible = true; this.trail.mesh.visible = true; this.trail.dots.visible = true;
    this.camera.fov = 58; this.camera.updateProjectionMatrix();
  }
  orbitTap(nx: number, ny: number) { this.orbit?.tap(nx, ny, this.camera); }
  /** Mergulho no planeta: baixa a resolução para o voo ser fluido, mesmo em telemóveis modestos. */
  orbitDive(cb: () => void) {
    if (!this.orbit) { cb(); return; }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25)); this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.sync(true);
    this.orbit.dive(cb);
  }

  /** Degraus de qualidade: resolução máxima de cada um. Do 3 em diante saem brilhos, sombras e salpicos; no 4 também o clima. */
  private static readonly STEPS = [DPR_MAX, 1.75, 1.5, 1.25, 1];
  private applyDpr() {
    // num ecrã comprido há mais área: baixa-se um pouco a resolução para a placa gráfica desenhar os mesmos pontos de sempre
    this.renderer.setPixelRatio(Math.max(1, Math.min(window.devicePixelRatio || 1, Stage.STEPS[this.quality] * Math.sqrt(1280 / H))));
    this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.sync(true);
  }

  /** Saída: no asteroide é uma porta de luz quente; nos outros mundos, o gradiente de assinatura. */
  private tintPortal(warm: boolean) {
    const ch = this.portal.children as THREE.Mesh[];
    const cols = warm ? [0xfff0c8, 0xffc968, 0xffe6a8, 0xffd27a, 0xffb347] : [brandAt(0), brandAt(0.5), brandAt(1), 0xa46bff, 0xe02bc0];
    const ks = warm ? [2.2, 2.2, 2.2, 1.2, 1.6] : [2.4, 2.4, 2.4, 1.2, 1.6];
    for (let i = 0; i < 5; i++) { const mat = ch[i].material as THREE.MeshBasicMaterial; mat.color.copy(hdr(cols[i], ks[i])); }
  }

  private envRT?: THREE.WebGLRenderTarget;
  private bakeSky() {
    if (!this.scenery) return;
    this.envRT?.dispose();
    const pm = new THREE.PMREMGenerator(this.renderer), envScene = new THREE.Scene();
    envScene.add(this.scenery.sky.clone());
    this.envRT = pm.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.9;
    pm.dispose();
  }
  /** O telemóvel pode tirar a placa gráfica ao jogo enquanto está noutra app. Ao devolvê-la, o three volta a enviar formas e
   *  texturas; o que foi pintado na própria placa (os reflexos do céu) refaz-se aqui. Se não a devolver, só recarregar resolve. */
  private guardContext() {
    let wait = 0;
    const stuck = () => { if (document.hidden) { wait = window.setTimeout(stuck, 1000); return; } if (this.renderer.getContext().isContextLost()) location.reload(); };
    this.el.addEventListener('webglcontextlost', () => { clearTimeout(wait); wait = window.setTimeout(stuck, 5000); });
    this.el.addEventListener('webglcontextrestored', () => { clearTimeout(wait); this.keeper.forget(); this.shadeTick = 0; this.bakeSky(); this.sync(true); });
  }
  private keeper = new ProgramKeeper();
  private clear() {
    this.keeper.hold(this.renderer, this.scene);
    this.lift = 0; this.camera.clearViewOffset();
    this.dropOrbit();
    this.dropConcert();
    this.dropDuel();
    for (const g of this.targets) this.scene.remove(g), disposeTree(g);
    this.targets = [];
    for (const r of this.roses.values()) this.scene.remove(r), disposeTree(r);
    this.roses.clear();
    for (const o of this.orbs) this.scene.remove(o.m), disposeTree(o.m);
    this.orbs = [];
    this.sparks.clear();
    for (const G of this.guards) this.scene.remove(G.g), disposeTree(G.g);
    this.guards = [];
    this.setMount(undefined); this.setEcho(undefined);
    if (this.island) { this.scene.remove(this.island.group); this.island.dispose(); this.island = undefined; }
    if (this.scenery) { this.scene.remove(this.scenery.group); this.scenery.dispose(); this.scenery = undefined; }
    // liberta-se o alvo inteiro: só com `texture.dispose()` ficavam 6 MB presos na placa gráfica por cada nível aberto
    this.envRT?.dispose(); this.envRT = undefined; this.scene.environment = null;
  }

  // ───────────────────────── API do jogo ─────────────────────────
  setPhase(phase: number, animate: boolean) {
    if (!this.island || !this.maze) return;
    this.maze.dyn.forEach((e, k) => {
      const d = this.island!.dyn[k];
      d.closed = e.group === phase;
      d.target = d.closed ? 1 : 0;
      if (!animate) { d.cur = d.target; d.vel = 0; }
    });
  }

  addTrail(a: number, b: number, k: number) {
    const m = this.maze!, I = this.island!;
    // nos anéis, o trilho pinta-se em coordenadas do anel de chegada, para rodar com ele
    const l = m.rings ? m.rings.layer[b] : 0;
    if (m.rings && l) { a = rotCell(m, a, -m.rings.rot[l]); b = rotCell(m, b, -m.rings.rot[l]); }
    const pa = I.cellPos(a), pb = I.cellPos(b);
    if (Math.abs(pa.x - pb.x) + Math.abs(pa.z - pb.z) > 1.5) return;   // saltos (arcos e buracos) não deixam trilho
    (this.ringTrails[l] ?? this.trail).add(pa.x, pa.z, pb.x, pb.z, k);
  }

  // ───────────────────────── mecânicas ─────────────────────────
  /** Lava: acende o que chegou ao seu passo e solta faíscas (poucas, para não pesar). */
  setLava(moves: number) {
    const fresh = this.island?.lava?.set(moves) ?? [];
    fresh.slice(0, 6).forEach((c) => { const p = this.island!.cellPos(c); this.burst(p.x, p.z, [0xff5a14, 0xffb040, 0xffe9a0], 7, 0.15); });
    if (fresh.length) this.shake(0.12);
  }
  /** Gelo: a Brasa derrete a célula numa poça que trava. */
  melt(cell: number) {
    this.island?.ice?.melt(cell);
    const p = this.island!.cellPos(cell);
    this.burst(p.x, p.z, [0xffffff, 0xcfeaff, 0xffa040], 26, 0.2);
  }
  frost(cell: number) { const p = this.island!.cellPos(cell); this.burst(p.x, p.z, [0xdff4ff, 0x9bd8ff], 3, 0.08); }
  setRingTarget(l: number) { this.island?.setRingTarget?.(l); }
  /** Maré e batida: acompanha o passo em que se está. */
  setHazard(moves: number) { this.island?.fx?.set?.(moves); }
  dropCloud(cell: number) { this.island?.fx?.drop?.(cell); const p = this.island!.cellPos(cell); this.burst(p.x, p.z, [0xffffff, 0xcfd8ff, 0x9ab8ff], 14, 0.1); }
  /** Salto entre arcos ou buracos: faíscas e a câmara vai direta ao destino. */
  warpBurst(cell: number, color: number) { const p = this.island!.cellPos(cell); this.burst(p.x, p.z, [color, 0xffffff, color], 18, 0.4); }
  // ───────────────────────── Chama Viva ─────────────────────────
  /** Fração de luz que resta (0..1). */
  setLife(f: number) { this.life = Math.max(0, Math.min(1, f)); }
  /** Uma chama (ou um Vagalume) reacende o Uli. */
  relight() {
    this.flashT = 1;
    const p = this.uli.position;
    this.burst(p.x, p.z, [0xffb040, 0xffe9a0, 0xff6a1a], 20, 0.55);
  }
  /** A chama apaga-se: encolhe até nada e deixa fumo. */
  snuff() {
    this.dying = 0.0001; this.life = 0;
    const p = this.uli.position;
    for (let i = 0; i < 26; i++) this.spark(p.x, 0.3 + Math.random() * 0.3, p.z, new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 0.5), [0x5a5c66, 0x8a8d99, 0x3a3c44][i % 3], 0.7, -0.4, 0.7);
  }
  /** O sopro: um jato de fogo da boca do Uli na direção da barreira. */
  breath(dx: number, dz: number, color: number) {
    const p = this.uli.position;
    for (let i = 0; i < 34; i++) {
      const sp = 1.2 + Math.random() * 1.6, side = (Math.random() - 0.5) * 0.8;
      const v = new THREE.Vector3(dx * sp + dz * side, (Math.random() - 0.4) * 0.7, dz * sp - dx * side);
      this.spark(p.x + dx * 0.18, 0.4, p.z + dz * 0.18, v, i % 4 === 0 ? color : [0xff7a1a, 0xffc457, 0xffe9a0][i % 3], 2, 0, 2.6);
    }
  }
  private spark(x: number, y: number, z: number, v: THREE.Vector3, color: number, k: number, g: number, fade: number) {
    this.sparks.emit(x, y, z, v, color, k * 1.2, k < 1 ? 0.3 + Math.random() * 0.3 : 0.12 + Math.random() * 0.14, g, fade, k < 1);
  }
  nearBarrier(k: number) { this.island?.barriers?.near(k); }
  burnBarrier(k: number, color: number) {
    this.island?.barriers?.burn(k);
    const b = this.maze!.barriers![k], a = this.island!.cellPos(b.a), c = this.island!.cellPos(b.b);
    const x = (a.x + c.x) / 2, z = (a.z + c.z) / 2;
    this.burst(x, z, [color, 0xffffff, 0xff8a2a], b.kind === 'gas' ? 56 : 30, 0.35);
    this.shake(b.kind === 'gas' ? 0.9 : 0.25);
  }
  puddle(cell: number) { this.island?.barriers?.puddle(cell); }

  // ───────────────────────── Vaga 3 ─────────────────────────
  /** Leva o cenário ao estado da regra e solta faíscas onde algo acabou de mudar. */
  setRule(w: number, cell: number, instant = false) {
    for (const e of this.island?.rule?.set(w, cell, instant) ?? []) this.burst(e.x, e.z, [e.color, 0xffffff, e.color], e.n, e.y ?? 0.4);
  }
  /** Jardim: o Uli encolhe ou agiganta-se e a câmara acompanha. */
  setSize(k: number, zoom: number) {
    if (k !== this.sizeK) { const p = this.uli.position; this.burst(p.x, p.z, k > this.sizeK ? [0x4a8cff, 0x9ff4ff, 0xffffff] : [0xff4050, 0xff9ae0, 0xffffff], 28, 0.4); this.shake(k > 1.2 ? 0.5 : 0.15); }
    const old = this.zoomK; this.sizeK = k; this.zoomK = zoom;
    this.vw.zoom = Math.max(0.35, this.vw.zoom * (zoom / old));
  }
  /** Animal: o Uli monta (ou troca de) montaria. */
  setMount(kind: Beast | undefined) {
    if (kind === this.mount?.kind) return;
    if (this.mount) { this.scene.remove(this.mount.a.group); disposeTree(this.mount.a.group); this.mount = undefined; }
    if (!kind) return;
    const a = makeAnimal(kind);
    this.mount = { kind, a };
    this.scene.add(a.group);
    const p = this.uli.position; this.burst(p.x, p.z, [0xffe27a, 0xffffff, 0x7be08f], 24, 0.5);
  }
  /** Relógio: onde está o eco do Uli (nada = não há). */
  setEcho(cell: number | undefined) {
    if (cell === undefined || !this.island) { this.ghostAt = undefined; if (this.ghost) this.ghost.visible = false; return; }
    if (!this.ghost) {
      this.ghost = makeUli();
      // um Uli de vidro azul: vê-se que é um eco e não o próprio
      const glass = new THREE.MeshBasicMaterial({ color: hdr(0x6fd8ff, 1.15), transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
      this.ghost.traverse((n: any) => { if (n.isMesh) n.material = glass; if (n.isSprite || n.isPoints) n.visible = false; });
      this.scene.add(this.ghost);
    }
    const at = this.island.cellPos(cell);
    if (!this.ghostAt || !this.ghost.visible) this.ghost.position.copy(at);
    this.ghostAt = at; this.ghost.visible = true;
  }
  /** Neon: a imagem falha por um instante. */
  glitch(power = 1) { this.warpT = power; }
  /** Um guarda apanhado por um raio de sol. */
  zap(i: number) { const G = this.guards[i]; if (G) this.burst(G.g.position.x, G.g.position.z, [0xffe9a0, 0xffd45a, 0xffffff], 22, 0.7); }

  /** Gelo: aros no chão que mostram onde vais parar em cada direção. */
  setTargets(cells: number[]) {
    while (this.targets.length < cells.length) {
      const g = new THREE.Group();
      // cores cheias (sem brilho HDR, que no gelo fica branco) e sem teste de profundidade: vê-se mesmo atrás de uma parede
      const mk = (a: number, b: number, color: number, op: number) => { const r = new THREE.Mesh(new THREE.RingGeometry(a, b, 36), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, depthTest: false, toneMapped: false })); r.rotation.x = -Math.PI / 2; r.renderOrder = 3; return r; };
      g.add(mk(0, 0.34, 0x2a5fe0, 0.34), mk(0.28, 0.39, 0xc8179f, 0.95), mk(0.07, 0.14, 0xc8179f, 0.95));
      this.targets.push(g); this.scene.add(g);
    }
    this.targets.forEach((g, i) => { g.visible = i < cells.length; if (g.visible) { this.island!.cellPos(cells[i], g.position); g.position.y = 0.12; } });
  }

  /** Anéis: começa a rodar a camada l; tudo o que está em cima dela viaja junto. */
  beginSpin(l: number) {
    const m = this.maze!, R = m.rings!;
    const inL = (gx: number, gy: number) => R.layer[Math.floor(gy) * m.cols + Math.floor(gx)] === l;
    this.spin = {
      l, from: R.rot[l],
      player: inL(this.player.x, this.player.y) ? { x: this.player.x, y: this.player.y, dir: this.player.dir } : undefined,
      guards: this.guards.filter((G) => inL(G.tx, G.ty)).map((G) => ({ G, x: G.tx, y: G.ty })),
      roses: [...this.roses].filter(([c]) => R.layer[c] === l).map(([c, g]) => ({ c, g })),
    };
  }
  /** a: 0..1 de um quarto de volta (sentido dos ponteiros). */
  spinStep(a: number) {
    const S = this.spin; if (!S) return;
    const m = this.maze!, half = m.cols / 2, th = (a * Math.PI) / 2, c = Math.cos(th), s = Math.sin(th);
    const rot = (x: number, y: number) => ({ x: half + (x - half) * c - (y - half) * s, y: half + (x - half) * s + (y - half) * c });
    const lift = Math.max(0, Math.sin(a * Math.PI)) * 0.16;
    const layer = this.island!.layers![S.l];
    layer.rotation.y = -(S.from + a) * (Math.PI / 2); layer.position.y = lift;
    if (S.player) { const p = rot(S.player.x, S.player.y); this.player.x = p.x; this.player.y = p.y; this.player.dir = S.player.dir - th; }
    this.spinLift = S.player ? lift : 0;
    for (const g of S.guards) { const p = rot(g.x, g.y); g.G.x = g.G.tx = p.x; g.G.y = g.G.ty = p.y; }
    for (const r of S.roses) { const p = rot((r.c % m.cols) + 0.5, ((r.c / m.cols) | 0) + 0.5); this.island!.gridPos(p.x, p.y, r.g.position); r.g.position.y = lift; }
  }
  endSpin(map: (c: number) => number) {
    const S = this.spin; if (!S) return;
    this.spinStep(1);
    for (const r of S.roses) this.roses.delete(r.c);
    for (const r of S.roses) { const to = map(r.c); this.roses.set(to, r.g); this.island!.cellPos(to, r.g.position); }
    const snapC = (v: number) => Math.floor(v) + 0.5;
    this.player.x = snapC(this.player.x); this.player.y = snapC(this.player.y);
    for (const g of S.guards) { g.G.x = g.G.tx = snapC(g.G.x); g.G.y = g.G.ty = snapC(g.G.y); }
    this.island!.layers![S.l].position.y = 0; this.spinLift = 0; this.spin = undefined;
  }

  setGuards(cells: number[], style = 0) {
    for (const G of this.guards) this.scene.remove(G.g), disposeTree(G.g);
    this.guards = cells.map((c, gi) => {
      const g = makeGuard(gi, style);
      const x = (c % this.maze!.cols) + 0.5, y = ((c / this.maze!.cols) | 0) + 0.5;
      this.scene.add(g);
      return { g, x, y, tx: x, ty: y, dir: 0, walk: Math.random() * 6 };
    });
  }
  /** Guarda ofuscado pela luz do Vagalume: pára, baixa a cabeça e brilha em dourado. */
  setGuardStun(i: number, on: boolean) {
    const G = this.guards[i]; if (!G) return;
    G.stun = on;
    const sp = G.g.userData.glow as THREE.Sprite | undefined;
    if (sp) {
      const mat = sp.material as THREE.SpriteMaterial;
      if (G.g.userData.glowHex === undefined) G.g.userData.glowHex = mat.color.getHex();
      mat.color.setHex(on ? 0xffe9a0 : (G.g.userData.glowHex as number));
    }
  }
  moveGuard(i: number, cell: number) {
    const G = this.guards[i];
    G.tx = (cell % this.maze!.cols) + 0.5; G.ty = ((cell / this.maze!.cols) | 0) + 0.5;
    if (Math.hypot(G.tx - G.x, G.ty - G.y) > 1.6) { this.warpBurst(cell, 0xff3040); G.x = G.tx; G.y = G.ty; }   // passou por um arco
  }

  removeRose(idx: number) {
    const r = this.roses.get(idx);
    if (!r) return;
    this.roses.delete(idx);
    this.burst(r.position.x, r.position.z, [0xff8a2a, 0xffc457, 0xffffff]);
    this.scene.remove(r); disposeTree(r);
  }

  private tmpV = new THREE.Vector3();
  burst(wx: number, wz: number, colors: number[], n = 22, y = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 1.2 + Math.random() * 2.6;
      this.sparks.emit(wx, y, wz, this.tmpV.set(Math.cos(a) * s, 2 + Math.random() * 3, Math.sin(a) * s), colors[i % colors.length], 2.2, 0.1 + Math.pow(Math.random(), 2) * 0.2);
    }
  }

  hint(cells: number[]) {
    cells.forEach((ci, k) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), new THREE.MeshBasicMaterial({ color: hdr(0xffe9a0, 2.6), toneMapped: false })));
      g.add(glowSprite(0xffd45a, 0.7, 0.9));
      const base = this.island!.cellPos(ci); base.y = 0.45;
      g.position.copy(base); g.scale.setScalar(0.001);
      this.scene.add(g);
      this.orbs.push({ m: g, life: 2.6, delay: k * 0.11, base });
    });
  }

  setWeather(mode: WeatherMode) { this.weather.set(mode); }
  setGuardsArmed(a: boolean) { this.guardsArmed = a; }
  setDark(radiusCells: number) { this.darkTarget = radiusCells > 0 ? 1 : 0; if (radiusCells > 0) this.darkR = radiusCells; }
  shake(s = 0.35) { this.shakeT = s; }
  setView(v: ViewMode) { this.view = v; }
  /** Gesto no mapa: dyaw/dpitch em radianos, zoom multiplicativo, pan em unidades do ecrã (frações). */
  camGesture(g: { yaw?: number; pitch?: number; zoom?: number; panX?: number; panY?: number }) {
    const w = this.vw;
    if (g.yaw) { const y = Math.max(-0.3, Math.min(0.3, g.yaw)); w.yaw += y; this.vVel.yaw = this.vVel.yaw * 0.6 + y * 0.4; }
    if (g.pitch) w.pitch = Math.max(-0.5, Math.min(0.75, w.pitch + g.pitch));
    if (g.zoom) w.zoom = Math.max(0.55, Math.min(1.9, w.zoom * g.zoom));
    if (g.panX || g.panY) {
      const R = (this.island?.radius ?? 8) + 1;
      const k = 10 * w.zoom;   // unidades do mundo por ecrã inteiro
      const c = Math.cos(this.vc.yaw), s = Math.sin(this.vc.yaw);
      // pan em coordenadas do ecrã → mundo (acompanha a rotação)
      const dx = -(g.panX ?? 0) * k, dz = -(g.panY ?? 0) * k;
      w.px = Math.max(-R, Math.min(R, w.px + dx * c + dz * s)); w.pz = Math.max(-R, Math.min(R, w.pz - dx * s + dz * c));
    }
  }
  /** Ao largar o dedo, o giro continua um pouco e assenta num múltiplo de 90° se estiver perto. */
  camRelease() {
    const w = this.vw; w.yaw += Math.max(-0.5, Math.min(0.5, this.vVel.yaw * 5)); this.vVel.yaw = 0;
    const q = Math.round(w.yaw / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(w.yaw - q) < 0.42) w.yaw = q;
  }
  /** Volta a centrar na personagem, com a vista normal. */
  camRecenter() { this.vw = { yaw: 0, pitch: 0, zoom: this.baseZoom * this.zoomK, px: 0, pz: 0 }; this.vVel.yaw = 0; }
  /** 0 = vista normal; maior = mais afastada do normal (para mostrar a dica de recentrar). */
  get camOffset() { const w = this.vw; return Math.abs(w.yaw) + Math.abs(w.pitch) * 2 + Math.abs(w.zoom - this.baseZoom) * 2 + Math.hypot(w.px, w.pz) * 0.3; }
  get camYaw() { return this.vc.yaw; }
  /** Quarto de volta (0..3) em que está a vista: o joystick roda com ela. */
  get camQuarter() { return (((-Math.round(this.vw.yaw / (Math.PI / 2))) % 4) + 4) % 4; }
  win() { this.celebrate = 1; this.view = 'overview'; this.setDark(0); }

  start(mode: 'game' | 'title') {
    this.mode = mode;
    if (mode === 'title' && !this.giant && this.island) {
      // um Crescido colossal debruçado sobre o planeta, de olhos acesos e mãos a agarrar o rebordo
      this.giant = makeTitleGiant(this.island.radius + 1.2);
      this.scene.add(this.giant.group);
    }
    if (mode !== 'title' && this.giant) this.dropGiant();
    this.el.style.display = 'block';
    this.applyDpr();   // o voo do menu baixa a resolução; aqui volta sempre à que o telemóvel merece
    if (mode === 'title') this.placeCamera(0, true);
    this.sun.castShadow = mode !== 'title' && this.quality < 3;
    this.weather.visible = mode !== 'title' && this.quality < 4 && !this.concert;
    this.mist.group.visible = mode !== 'title' && !this.concert;
    if (!this.raf) { this.last = performance.now(); this.loop(); }
  }
  private dropGiant() {
    if (!this.giant) return;
    this.scene.remove(this.giant.group); disposeTree(this.giant.group); this.giant = undefined;
  }
  stop() {
    this.mode = 'off';
    if (this.giant) this.dropGiant();
    this.el.style.display = 'none';
    cancelAnimationFrame(this.raf); this.raf = 0;
  }

  // ───────────────────────── ciclo ─────────────────────────
  private sync(force = false) {
    const pc = document.querySelector('#game canvas') as HTMLCanvasElement | null;
    if (!pc) return;
    const r = pc.getBoundingClientRect();
    if (!force && Math.abs(r.width - this.w) < 0.5 && Math.abs(r.height - this.h) < 0.5) return;
    this.w = r.width; this.h = r.height;
    const s = this.el.style;
    s.left = `${r.left}px`; s.top = `${r.top}px`; s.width = `${r.width}px`; s.height = `${r.height}px`;
    this.renderer.setSize(r.width, r.height, false);
    this.composer.setSize(r.width, r.height);
    this.fx.uniforms.res.value.set(1 / (r.width * this.renderer.getPixelRatio()), 1 / (r.height * this.renderer.getPixelRatio()));
    this.weather.setPx(this.renderer.getPixelRatio());
    this.camera.aspect = r.width / Math.max(1, r.height);
    this.camera.updateProjectionMatrix();
  }

  /** Qualidade adaptativa: desce um degrau se o telemóvel não aguenta; volta a subir se depois andar folgado (duas tentativas, para não oscilar). */
  private easy = 0; private climbs = 2;
  /** ritmo no melhor degrau, antes de descer; e o teto de imagens do próprio telemóvel, se o houver */
  private paceTop = 0; private cap = 0; private capTries = 2;
  private adapt(dt: number) {
    if (this.frames < 90) return;
    this.ema += (dt - this.ema) * 0.06;
    // com a poupança de bateria alguns telemóveis só dão 30 imagens por segundo: descer a qualidade não traz nenhuma a mais,
    // só estraga a imagem. Se no último degrau o ritmo é o mesmo que no primeiro, volta tudo ao máximo.
    if (this.quality === 4 && this.paceTop && ++this.settled > 120) {
      const same = this.capTries > 0 && this.ema < 1 / 27 && Math.abs(this.ema / this.paceTop - 1) < 0.07; this.settled = 0;
      if (same) { this.capTries--; this.cap = this.ema; this.quality = 0; this.slow = 0; this.look(); }
      this.paceTop = 0; if (same) return;
    }
    if (this.cap && this.ema < 1 / 45) this.cap = 0;
    this.slow = this.ema > Math.max(1 / 34, this.cap * 1.12) ? this.slow + 1 : 0;
    this.easy = this.ema < 1 / 52 ? this.easy + 1 : 0;
    const down = this.slow >= 100 && this.quality < 4, up = this.easy >= 600 && this.quality > 0 && this.climbs > 0;
    if (!down && !up) return;
    if (up) this.climbs--;
    if (down && !this.quality) this.paceTop = this.ema;
    this.slow = this.easy = this.settled = 0; this.quality += down ? 1 : -1;
    this.look();
  }
  private settled = 0;
  /** aplica o degrau de qualidade atual */
  private look() {
    this.bloom.enabled = this.quality < 3; this.sun.castShadow = this.mode !== 'title' && this.quality < 3;
    this.weather.visible = this.mode !== 'title' && this.quality < 4 && !this.concert;
    this.applyDpr();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.frames++;
    this.adapt(dt);
    this.fx.uniforms.time.value = (this.t * 37) % 100;
    this.sync();
    this.step(dt);
    this.render();
  };
  /** Desenha uma imagem (o último passo faz a revelação: exposição, tom, cor e contraste). */
  private shadeTick = 0;
  render() { this.renderer.shadowMap.needsUpdate = this.shadeTick++ % 2 === 0; flameTime.value = this.t % 600; flamePx.value = sprayPx.value = this.renderer.domElement.height; sprayOn.value = this.quality < 3; this.fx.uniforms.expo.value = this.renderer.toneMappingExposure; this.fx.uniforms.punch.value = this.maze ? 1 : 0; this.composer.render(); }

  private worldPlayer(out: THREE.Vector3) {
    return this.island!.gridPos(this.player.x, this.player.y, out);
  }

  private lift = 0;
  /** Quem arrastou a vista e depois anda não perde o Uli: se ele ficar tapado pelos botões ou sair do ecrã, a vista desliza até o mostrar. */
  private keepUli(dt: number) {
    const w = this.vw;
    if (this.mode !== 'game' || this.view !== 'follow' || this.introT < 1 || this.speed < 0.05 || Math.abs(w.px) + Math.abs(w.pz) < 0.02) return;
    this.camera.updateMatrixWorld();
    const s = this.worldPlayer(this.tmp).setY(0.35).project(this.camera), x = s.x * 0.5 + 0.5, y = 0.5 - s.y * 0.5;
    if (x > 0.12 && x < 0.88 && y > (ST + 300) / H && y < (H - SB - 510) / H) return;
    const k = Math.exp(-dt * 3.2); w.px *= k; w.pz *= k;
  }

  private placeCamera(dt: number, snap = false) {
    if (!this.island) return;
    const R = this.island.radius + 2.5;
    const want = new THREE.Vector3(), look = new THREE.Vector3();
    const asp = this.camera.aspect;
    if (this.mode === 'title') {
      this.titleAng += dt * 0.11;
      const d = R * (asp < 1 ? 4.1 : 2.8);
      want.set(Math.sin(this.titleAng * 0.8) * d * 0.2, R * 1.0, d);
      look.set(0, R * 0.74, 0);
    } else if (this.view === 'overview') {
      const d = R * (asp < 1 ? 2.3 : 1.75);
      want.set(0, d * 0.82, d * 0.72);
      look.set(0, 0, 0);
      if (this.celebrate > 0) { this.titleAng += dt * 0.35; want.set(Math.sin(this.titleAng) * d * 0.5, d * 0.78, Math.cos(this.titleAng) * d * 0.72); }
    } else {
      const p = this.worldPlayer(this.tmp);
      const k = asp < 0.8 ? 0.74 : 0.62;
      const dist = (this.darkTarget ? 0.8 : 1) * k;
      const e = this.introT;
      const ease = e * e * (3 - 2 * e);
      const follow = new THREE.Vector3(p.x, 7.0 * dist, p.z + 7.6 * dist);
      const ovD = R * (asp < 1 ? 2.3 : 1.75);
      const ov = new THREE.Vector3(Math.sin((1 - ease) * 1.3) * ovD * 0.6, ovD * 0.82, Math.cos((1 - ease) * 1.3) * ovD * 0.72);
      want.copy(ov).lerp(follow, ease);
      look.set(0, 0, 0).lerp(this.tmp.set(p.x, 0.2, p.z + 1.2), ease);
    }
    if (this.mode === 'game') {
      const v = this.vc, w = this.vw, a = snap ? 1 : 1 - Math.exp(-dt * 11);
      v.yaw += (w.yaw - v.yaw) * a; v.pitch += (w.pitch - v.pitch) * a; v.zoom += (w.zoom - v.zoom) * a; v.px += (w.px - v.px) * a; v.pz += (w.pz - v.pz) * a;
      const off = this.tmp.copy(want).sub(look), r = off.length() * v.zoom;
      let az = Math.atan2(off.x, off.z) + v.yaw, el = Math.asin(Math.min(1, Math.max(-1, off.y / Math.max(0.001, off.length())))) + v.pitch;
      el = Math.max(0.3, Math.min(1.5, el));
      look.x += v.px; look.z += v.pz;
      want.set(look.x + r * Math.cos(el) * Math.sin(az), look.y + r * Math.sin(el), look.z + r * Math.cos(el) * Math.cos(az));
    }
    if (snap) { this.camPos.copy(want); this.camLook.copy(look); }
    else {
      const f = 1 - Math.exp(-dt * (this.view === 'follow' && this.mode === 'game' ? 5 : 2.4));
      this.camPos.lerp(want, f); this.camLook.lerp(look, f);
    }
    this.camera.position.copy(this.camPos);
    this.camera.position.x += Math.sin(this.t * 0.45) * 0.1;
    this.camera.position.y += Math.sin(this.t * 0.37) * 0.06;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const s = this.shakeT * 0.5;
      this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(this.camLook);
    // vista geral: o labirinto sobe para o espaço livre entre o cabeçalho e o joystick
    const ease2 = this.introT * this.introT * (3 - 2 * this.introT);
    const free = (277 - ST + SB) / 2 / H;
    const goal = this.mode !== 'game' || this.celebrate > 0 || this.camera.aspect > 0.8 ? 0 : this.view === 'overview' ? free : free * (1 - ease2);
    this.lift = snap ? goal : this.lift + (goal - this.lift) * (1 - Math.exp(-dt * 4));
    if (this.lift > 0.001) this.camera.setViewOffset(this.w, this.h, 0, this.lift * this.h, this.w, this.h); else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    this.keepUli(dt);
  }

  private stepOrbit(dt: number) {
    const pulse = sfx.pulse();
    this.pulseCur += (pulse - this.pulseCur) * 0.6;
    this.fx.uniforms.pulse.value = this.pulseCur;
    this.fx.uniforms.time.value += dt;
    this.bloom.strength = 0.55 + 0.4 * this.pulseCur;
    this.orbit!.update(dt, this.camera, this.pulseCur);
  }

  private step(dt: number) {
    if (this.orbit) { this.stepOrbit(dt); return; }
    if (this.concert) {
      this.fx.uniforms.time.value += dt;
      this.concert.update(dt, this.camera);
      this.pulseCur += (this.concert.pulse - this.pulseCur) * 0.6;
      this.fx.uniforms.pulse.value = this.pulseCur * 0.6;
      this.bloom.strength = 0.5 + 0.35 * this.pulseCur;
      return;
    }
    if (!this.island || !this.scenery) return;
    const I = this.island;
    if (this.introT < 1) this.introT = Math.min(1, this.introT + dt / 2.6);
    I.update(dt, this.t);
    if (this.giant) this.giant.update(this.t, this.worldPlayer(new THREE.Vector3()).setY(0.4));
    this.placeCamera(dt);
    this.scenery.update(this.t, this.camera.position);
    this.weather.update(this.t, this.camLook);
    this.mist.update(this.t, this.camLook, 0.25 + 0.75 * this.dark);
    this.duel?.update(dt, this.t);

    // jogador
    const wp = this.worldPlayer(this.tmp);
    this.uli.position.set(wp.x, this.spinLift, wp.z);
    this.lifeCur += (this.life - this.lifeCur) * (1 - Math.exp(-dt * 5));
    if (this.dying) this.dying += dt;
    const alive = this.dying ? Math.max(0.001, 1 - this.dying * 1.6) : 1;
    const vigor = this.celebrate > 0 ? 1 : 0.68 + 0.32 * this.lifeCur;
    this.sizeCur += (this.sizeK - this.sizeCur) * (1 - Math.exp(-dt * 8));
    this.uli.scale.setScalar(this.uliScale * vigor * alive * this.sizeCur);
    this.rideCur += ((this.mount ? this.mount.a.ride : 0) - this.rideCur) * (1 - Math.exp(-dt * 10));
    if (this.mount) {
      const A = this.mount.a;
      A.group.position.set(wp.x, this.spinLift + Math.min(1, this.player.h) * 0.12, wp.z);
      A.group.rotation.y = this.uli.rotation.y;
      A.group.scale.setScalar(alive);
      A.animate(this.t, this.speed);
      this.uli.position.y = this.spinLift + this.rideCur;
    }
    if (this.ghost?.visible && this.ghostAt) {
      const g = this.ghost, dx = this.ghostAt.x - g.position.x, dz = this.ghostAt.z - g.position.z;
      const f = 1 - Math.exp(-dt * 9);
      if (Math.hypot(dx, dz) > 0.05) g.rotation.y = Math.atan2(dx, dz);
      g.position.x += dx * f; g.position.z += dz * f; g.position.y = 0.04 + Math.sin(this.t * 4) * 0.035;
      animateFlame(g.userData.head as THREE.Object3D, this.t + 2, 0.3, 0, 0);
    }
    this.warpT = Math.max(0, this.warpT - dt * 2.6);
    this.fx.uniforms.warp.value = this.warpT;
    const body = this.uli.userData.body as THREE.Group;
    // marcha: velocidade a partir do deslocamento
    const spd = dt > 0 ? Math.hypot(wp.x - this.prevP.x, wp.z - this.prevP.z) / dt : 0;
    this.prevP.set(wp.x, 0, wp.z);
    this.speed += (Math.min(1, spd / 6) - this.speed) * (1 - Math.exp(-dt * 12));
    this.walkT += dt * (6 + this.speed * 10);
    const sw = Math.sin(this.walkT) * 0.85 * this.speed;
    const U = this.uli.userData;
    body.position.y = Math.abs(Math.sin(this.walkT)) * 0.05 * this.speed + Math.sin(this.t * 2.4) * 0.008 * (1 - this.speed);
    (U.legL as THREE.Object3D).rotation.x = sw;
    (U.legR as THREE.Object3D).rotation.x = -sw;
    (U.armL as THREE.Object3D).rotation.x = -sw * 0.9 + Math.sin(this.t * 1.7) * 0.05;
    (U.armR as THREE.Object3D).rotation.x = sw * 0.9 - Math.sin(this.t * 1.7) * 0.05;
    (U.armL as THREE.Object3D).rotation.z = 0.08; (U.armR as THREE.Object3D).rotation.z = -0.08;
    const celeb = this.celebrate > 0;
    if (celeb) { (U.armL as THREE.Object3D).rotation.z = 2.6 + Math.sin(this.t * 9) * 0.3; (U.armR as THREE.Object3D).rotation.z = -2.6 - Math.sin(this.t * 9) * 0.3; (U.armL as THREE.Object3D).rotation.x = 0; (U.armR as THREE.Object3D).rotation.x = 0; body.position.y = Math.abs(Math.sin(this.t * 6)) * 0.12; }
    (U.head as THREE.Object3D).rotation.z = Math.sin(this.t * 1.3) * 0.04;
    // a deslizar: inclina-se para a frente, de braços abertos
    this.slideCur += (this.sliding - this.slideCur) * (1 - Math.exp(-dt * 14));
    body.rotation.x = this.slideCur * 0.34;
    if (this.slideCur > 0.02 && !celeb) { (U.armL as THREE.Object3D).rotation.z = 0.08 - this.slideCur * 1.35; (U.armR as THREE.Object3D).rotation.z = -0.08 + this.slideCur * 1.35; }
    this.targets.forEach((g, i) => { if (g.visible) { g.scale.setScalar(1 + 0.12 * Math.sin(this.t * 5 + i)); g.rotation.y += dt; } });
    animateFlame(U.head as THREE.Object3D, this.t, this.speed, Math.sin(this.walkT * 0.5) * 0.15 * this.speed, celeb ? 1 : Math.min(1, this.player.h));
    // cachecol neon a flutuar atrás
    (U.scarf as THREE.Mesh[]).forEach((s, i) => {
      const lift = this.speed * 0.05 * i;
      s.position.set(Math.sin(this.t * 5 - i * 0.9) * 0.03 * (0.4 + this.speed), 0.5 + lift + Math.sin(this.t * 6.5 - i * 0.7) * 0.03, -0.1 - i * 0.085);
      s.rotation.z = Math.sin(this.t * 5 - i * 0.9) * 0.3; s.rotation.x = -0.15 * this.speed;
    });
    let da = this.player.dir - this.uli.rotation.y;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    this.uli.rotation.y += da * (1 - Math.exp(-dt * 14));
    (this.uli.userData.shadow as THREE.Mesh).scale.setScalar(1 - Math.min(1, this.player.h) * 0.25);
    // montado, o aro e a sombra ficam no chão (à volta do animal) e o aro alarga
    const down = (this.spinLift - this.uli.position.y) / Math.max(0.001, this.uli.scale.y), riding = this.mount ? 1 : 0;
    (this.uli.userData.shadow as THREE.Mesh).position.y = 0.012 + down * riding;
    const mark = this.uli.userData.mark as THREE.Mesh;
    mark.position.y = 0.02 + down * riding; mark.scale.setScalar(1 + 0.4 * riding);
    this.lamp.position.set(wp.x, 1.4 + 0.5 * this.dark, wp.z);

    // Espadas: deslizam até à nova casa, viram-se para onde vão
    let danger = 0;
    for (const G of this.guards) {
      const f = 1 - Math.exp(-dt * 9);
      const dx = G.tx - G.x, dy = G.ty - G.y;
      G.x += dx * f; G.y += dy * f;
      const moving = Math.hypot(dx, dy) > 0.05;
      if (moving) { const a = Math.atan2(dx, dy); let da = a - G.dir; da = Math.atan2(Math.sin(da), Math.cos(da)); G.dir += da * (1 - Math.exp(-dt * 14)); G.walk += dt * 11; }
      const gp = I.gridPos(G.x, G.y, new THREE.Vector3());
      G.g.position.set(gp.x, 0, gp.z); G.g.rotation.y = G.dir;
      const U = G.g.userData, sw = moving ? Math.sin(G.walk) * 0.7 : 0;
      (U.body as THREE.Object3D).position.y = moving ? Math.abs(Math.sin(G.walk)) * 0.04 : Math.sin(this.t * 2 + G.walk) * 0.01;
      (U.legL as THREE.Object3D).rotation.x = sw; (U.legR as THREE.Object3D).rotation.x = -sw;
      (U.armL as THREE.Object3D).rotation.x = -sw * 0.8; (U.armR as THREE.Object3D).rotation.x = sw * 0.8;
      (U.head as THREE.Object3D).rotation.y = Math.sin(this.t * 1.2 + G.walk) * 0.4;
      if (U.glow) (U.glow as THREE.Sprite).material.opacity = G.stun ? 0.95 : this.guardsArmed ? 0.55 + 0.2 * Math.sin(this.t * 14) : 0.3;
      const hd = U.head as THREE.Object3D; hd.rotation.x += ((G.stun ? 0.55 : 0) - hd.rotation.x) * (1 - Math.exp(-dt * 8));
      if (G.stun) hd.rotation.y = 0;
      const dist = Math.hypot(G.x - this.player.x, G.y - this.player.y);
      if (!G.stun) danger = Math.max(danger, Math.max(0, 1 - dist / 4.5));
    }
    this.dangerCur += (danger - this.dangerCur) * (1 - Math.exp(-dt * 6));
    this.fx.uniforms.danger.value = this.dangerCur;
    // ritmo: o bumbo faz a imagem, o neon e a câmara pulsarem
    const pulse = sfx.pulse();
    this.pulseCur += (pulse - this.pulseCur) * 0.6;
    this.bloom.strength = 0.4 + 0.5 * this.pulseCur + this.dangerCur * 0.3;
    this.fx.uniforms.pulse.value = this.pulseCur;
    // num ecrã comprido vê-se mais em altura e o mesmo em largura: o labirinto não encolhe
    const tall = Math.max(1, 0.5625 / this.camera.aspect), fov = tall > 1.001 && this.mode === 'game' ? (Math.atan(Math.tan(((58 - 1.6 * this.pulseCur) * Math.PI) / 360) * tall) * 360) / Math.PI : 58 - 1.6 * this.pulseCur;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    I.pulse(this.pulseCur);

    // luz viva: o Uli, a saída e as chamas mais próximas iluminam chão e paredes
    this.lightFires(wp);

    // roses e portal
    for (const [i, r] of this.roses) {
      const b = r.userData.body as THREE.Group;
      // viradas para quem as vê, com os olhos postos no Uli; pulam de alegria quando ele se aproxima
      const near = Math.max(0, 1 - Math.hypot(wp.x - r.position.x, wp.z - r.position.z) / 2.4);
      b.rotation.y = Math.atan2(this.camera.position.x - r.position.x, this.camera.position.z - r.position.z);
      b.position.y = 0.45 + Math.sin(this.t * 2 + i) * 0.07 + Math.abs(Math.sin(this.t * 7 + i)) * 0.12 * near;
      const eyes = r.userData.eyes as THREE.Group | undefined;
      if (eyes) {
        const c = Math.cos(b.rotation.y), s = Math.sin(b.rotation.y), dx = wp.x - r.position.x, dz = wp.z - r.position.z, dl = Math.max(0.6, Math.hypot(dx, dz));
        eyes.position.x = ((dx * c - dz * s) / dl) * 0.024; eyes.position.y = -((dx * s + dz * c) / dl) * 0.012;
        const blink = ((this.t + i * 1.37) % 3.1) > 2.95 ? 0.12 : 1;
        for (const l of r.userData.lids as THREE.Group[]) l.scale.y = blink * (1 + 0.18 * near);
      }
      const fl = r.userData.flame as THREE.Group | undefined;
      if (fl) fl.scale.set(1 + 0.07 * Math.sin(this.t * 11 + i * 2), 1 + 0.12 * Math.sin(this.t * 8.3 + i) + 0.05 * Math.sin(this.t * 17 + i), 1 + 0.07 * Math.cos(this.t * 9 + i));
    }
    const rings = this.portal.userData.rings as THREE.Mesh[];
    rings.forEach((r, k) => { r.rotation.x += dt * (0.9 + k * 0.5); r.rotation.y += dt * (1.3 - k * 0.4); });
    this.portal.position.y = Math.sin(this.t * 1.6) * 0.04;
    this.portal.scale.setScalar(1 + (this.celebrate > 0 ? 0.35 * Math.sin(this.t * 6) * 0.3 + 0.35 : 0));

    // escuridão com lanterna (níveis de nevoeiro)
    this.dark += (this.darkTarget - this.dark) * (1 - Math.exp(-dt * 3));
    const d = this.dark;
    const T = this.th;
    this.sun.intensity = (T.sunI ?? 2.4) * 1.45 * this.spot.gain * (1 - 0.55 * d); this.rim.intensity = (T.rimI ?? 1.4) * (1 - 0.45 * d); this.hemi.intensity = (T.hemiI ?? 1.05) * 0.78 * this.spot.fill * (1 - 0.35 * d) + 0.18 * d;
    this.scene.environmentIntensity = 0.62 * (1 - 0.5 * d) + 0.15 * d;
    this.scenery.setDark(d);
    this.lamp.intensity = ((T.lampI ?? 0.5) * (1 - 0.35 * d) + d * (T.kind === 'angelico' ? 1.6 : 3.1)) * (0.45 + 0.55 * this.lifeCur);
    this.lamp.color.setRGB(1, 0.8 - 0.14 * d, 0.55 - 0.25 * d); this.lamp.decay = 1.25;
    this.lamp.distance = (T.lampD ?? 3) + (this.darkR * 2.6) * d + 2 * (1 - d);
    this.scenery.skyMat.uniforms.dark.value = 1 - 0.5 * d;
    (this.scene.fog as THREE.Fog).near = this.fogNear * (1 - d) + 12 * d;
    (this.scene.fog as THREE.Fog).far = this.fogFar * (1 - d) + 80 * d;
    (this.scene.fog as THREE.Fog).color.copy(this.fogBase).multiplyScalar(1 - (T.kind === 'angelico' ? 0.6 : 0.87) * d);

    // Chama Viva: o halo segue o Uli no ecrã
    this.camera.updateMatrixWorld();
    const s = this.tmp.set(wp.x, 0.35, wp.z).project(this.camera);
    const u = this.fx.uniforms;
    u.candle.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
    const spent = Math.max(0, Math.min(1, (0.65 - this.lifeCur) / 0.65));
    const on = this.celebrate > 0 ? 0 : this.introT;
    u.dim.value = 0.8 * Math.pow(spent, 0.85) * on * (1 - 0.5 * this.dark);
    u.cr.value = 0.1 + 0.4 * this.lifeCur;
    u.low.value = on * Math.max(0, (LOW - this.lifeCur) / LOW);
    this.flashT = Math.max(0, this.flashT - dt * 1.7);
    u.flash.value = this.flashT;

    // orbes de pista
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      if (o.delay > 0) { o.delay -= dt; continue; }
      o.life -= dt;
      const a = Math.min(1, (2.6 - o.life) * 4) * Math.min(1, o.life * 2);
      o.m.scale.setScalar(Math.max(0.001, a));
      o.m.position.y = o.base.y + Math.sin(this.t * 3 + i) * 0.08;
      if (o.life <= 0) { this.scene.remove(o.m); disposeTree(o.m); this.orbs.splice(i, 1); }
    }
    // partículas
    this.sparks.update(dt);
  }

  private fireC = { uli: new THREE.Color(1, 0.42, 0.12), rose: new THREE.Color(1, 0.38, 0.1), exit: new THREE.Color(0.62, 0.22, 1), warm: new THREE.Color(1, 0.7, 0.32) };
  private lightFires(wp: THREE.Vector3) {
    const t = this.t, fl = (k: number) => 0.9 + 0.07 * Math.sin(t * 9.1 + k * 2.3) + 0.05 * Math.sin(t * 15.7 + k);
    setFire(0, wp.x, 0.75, wp.z, this.uli.visible && !this.dying ? (0.75 + 1.05 * this.lifeCur) * fl(0) : 0, this.fireC.uli);
    setFire(1, this.portal.position.x, 0.8, this.portal.position.z, 1.7 + 0.15 * Math.sin(t * 1.6), this.planet ? this.fireC.warm : this.fireC.exit);
    let near = [...this.roses.values()];
    if (near.length > FIRES - 2) near = near.sort((a, b) => a.position.distanceToSquared(wp) - b.position.distanceToSquared(wp)).slice(0, FIRES - 2);
    near.forEach((r, i) => setFire(i + 2, r.position.x, 0.8 + r.position.y, r.position.z, 1.6 * fl(i + 3), this.fireC.rose));
    clearFires(near.length + 2);
  }

  /** Mostra o mapa para um nível de título (sem lógica de jogo). */
  worldPos(i: number, out = new THREE.Vector3()) { return this.island!.cellPos(i, out); }
}

export const stage = new Stage();

if ((import.meta as any).env?.DEV) (window as any).__stage = stage;
