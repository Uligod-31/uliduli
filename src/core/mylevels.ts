// Os labirintos da Oficina guardados no aparelho: o rascunho, a lista e os melhores resultados.
import { Design, encode, decode, NAME_MAX } from './workshop';

const DRAFT = 'uliduli.oficina.rascunho', LIST = 'uliduli.oficina.lista', BEST = 'uliduli.oficina.melhores', ORIGIN = 'uliduli.oficina.origem';
const MAX = 40;

const read = <T>(key: string, fallback: T): T => { try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

export const library = {
  draft(): Design | null { const c = read<string>(DRAFT, ''); return c ? decode(c) : null; },
  keepDraft(d: Design) { write(DRAFT, encode(d)); },
  all(): { code: string; design: Design }[] {
    return read<string[]>(LIST, []).map((code) => ({ code, design: decode(code)! })).filter((x) => x.design);
  },
  /** O labirinto da lista de que o rascunho é a continuação ('' = é um novo). */
  get origin(): string { return read<string>(ORIGIN, ''); },
  set origin(code: string) { write(ORIGIN, code); },
  /**
   * Guarda no topo da lista e devolve o código com que ficou (null se não houve espaço). Só substitui `replace`;
   * a outro com o mesmo nome no mesmo mundo não se toca: este passa a chamar-se «nome 2», «nome 3»…
   */
  add(d: Design, replace = ''): string | null {
    const rest = this.all().filter((x) => x.code !== encode(d) && x.code !== replace);
    const taken = new Set(rest.filter((x) => x.design.world === d.world).map((x) => x.design.name));
    const base = d.name;
    for (let n = 2; taken.has(d.name); n++) { const end = ` ${n}`; d.name = [...base].slice(0, NAME_MAX - end.length).join('') + end; }
    const code = encode(d);
    if (rest.length >= MAX) return null;
    return write(LIST, [code, ...rest.map((x) => x.code)]) ? code : null;
  },
  remove(code: string) { write(LIST, read<string[]>(LIST, []).filter((c) => c !== code)); },
  best(code: string): { stars: number; moves: number } | undefined { return read<Record<string, { stars: number; moves: number }>>(BEST, {})[code]; },
  record(code: string, stars: number, moves: number) {
    const all = read<Record<string, { stars: number; moves: number }>>(BEST, {}), old = all[code];
    if (!old || stars > old.stars || (stars === old.stars && moves < old.moves)) { all[code] = { stars, moves }; write(BEST, all); }
  },
};
