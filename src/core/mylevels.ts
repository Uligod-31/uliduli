// Os labirintos da Oficina guardados no aparelho: o rascunho, a lista e os melhores resultados.
import { Design, encode, decode } from './workshop';

const DRAFT = 'uliduli.oficina.rascunho', LIST = 'uliduli.oficina.lista', BEST = 'uliduli.oficina.melhores';
const MAX = 40;

const read = <T>(key: string, fallback: T): T => { try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export const library = {
  draft(): Design | null { const c = read<string>(DRAFT, ''); return c ? decode(c) : null; },
  keepDraft(d: Design) { write(DRAFT, encode(d)); },
  all(): { code: string; design: Design }[] {
    return read<string[]>(LIST, []).map((code) => ({ code, design: decode(code)! })).filter((x) => x.design);
  },
  /** Guarda no topo da lista (um com o mesmo nome e mundo é substituído). */
  add(d: Design): boolean {
    const code = encode(d);
    const rest = this.all().filter((x) => x.code !== code && !(x.design.name === d.name && x.design.world === d.world)).map((x) => x.code);
    return write(LIST, [code, ...rest].slice(0, MAX));
  },
  remove(code: string) { write(LIST, read<string[]>(LIST, []).filter((c) => c !== code)); },
  best(code: string): { stars: number; moves: number } | undefined { return read<Record<string, { stars: number; moves: number }>>(BEST, {})[code]; },
  record(code: string, stars: number, moves: number) {
    const all = read<Record<string, { stars: number; moves: number }>>(BEST, {}), old = all[code];
    if (!old || stars > old.stars || (stars === old.stars && moves < old.moves)) { all[code] = { stars, moves }; write(BEST, all); }
  },
};
