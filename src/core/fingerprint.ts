import { WorldDef, levelOpts } from '../worlds';
import { buildLevel } from './mech';
import { living } from './viva';
import { Maze } from './maze';

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const shape = (m: Maze) => hash(JSON.stringify([Array.from(m.pass), m.rosas, m.start, m.exit, m.par, m.light, m.gates, m.items, m.barriers, m.water, m.w0, m.beams, m.dyn,
  m.grip && Array.from(m.grip), m.clouds, m.warp && [...m.warp], m.holes && [...m.holes]]));

/** Um resumo curto de cada nível, para comparar motores de JavaScript. */
export function fingerprint(worlds: WorldDef[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const w of worlds) if (w.ready) out[w.id] = w.levels.map((d) => shape(living(buildLevel(d, levelOpts(d)), d)));
  return out;
}
