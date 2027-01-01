// Materiais já compilados ficam prontos. O three deita fora cada programa quando o último material que o usa desaparece,
// por isso cada abertura (e cada «Reiniciar») compilava tudo outra vez, e era aí que o jogo parava antes da primeira imagem.
// Aqui cada programa ganha um dono a mais; os que não se usam há mais tempo saem quando há demasiados.
import * as THREE from 'three';

type Program = THREE.WebGLProgram & { destroy(): void };
const KINDS = 90;

export class ProgramKeeper {
  private held = new Map<Program, number>();
  private codes = new Set<string>();
  private turn = 0;

  constructor(private max = 170) {}

  /** chamar com a cena ainda montada e já desenhada, antes de a desfazer */
  hold(r: THREE.WebGLRenderer, scene: THREE.Object3D) {
    const all = r.info.programs as unknown as Program[] | null;
    if (!all) return;
    this.turn++;
    for (const p of all) {
      if (!this.held.has(p)) p.usedTimes++;
      else if (p.usedTimes < 2) continue;   // só nós o seguramos: não esteve em uso agora
      this.held.set(p, this.turn);
    }
    // os feitos à mão reconhecem-se pelo texto do programa, que o three também esquece: o primeiro de cada um não se desfaz
    scene.traverse((o) => {
      const ms = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(ms) ? ms : ms ? [ms] : []) {
        const s = m as THREE.ShaderMaterial;
        if (!s.isShaderMaterial || this.codes.size >= KINDS || !r.properties.has(s)) continue;
        const code = s.vertexShader + s.fragmentShader;
        if (this.codes.has(code)) continue;
        this.codes.add(code);
        s.dispose = () => { s.uniforms = Object.fromEntries(Object.entries(s.uniforms).map(([k, u]) => [k, u.value?.isTexture ? { value: null } : u])); };
      }
    });
    if (this.held.size <= this.max) return;
    for (const [p] of [...this.held].filter(([q, n]) => q.usedTimes < 2 && n < this.turn).sort((a, b) => a[1] - b[1]).slice(0, this.held.size - this.max)) {
      const i = all.indexOf(p);
      if (i >= 0) { all[i] = all[all.length - 1]; all.pop(); }
      p.usedTimes = 0; p.destroy(); this.held.delete(p);
    }
  }

  /** a placa gráfica foi-se embora: o que estava compilado já não existe */
  forget() { this.held.clear(); this.codes.clear(); }
}
