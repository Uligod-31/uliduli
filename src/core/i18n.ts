// Línguas. O jogo escreve-se em português e o próprio texto português é a chave da tradução: o que faltar no
// dicionário aparece em português em vez de desaparecer. `tools/linguas-verificar.ts` confirma que nada falta.
import { UI_EN } from '../i18n/en-ui';
import { STORY_EN } from '../i18n/en-story';

export type Lang = 'pt' | 'en';
const KEY = 'uliduli.lingua';

function pick(): Lang {
  if (typeof window === 'undefined') return 'pt'; // ferramentas e o cálculo da música
  try { const v = localStorage.getItem(KEY); if (v === 'pt' || v === 'en') return v; } catch { /* sem armazenamento */ }
  // quem tem o telemóvel em português joga em português; os outros, em inglês
  return (navigator.languages?.[0] ?? navigator.language ?? 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export const LANG: Lang = pick();

export const DICTIONARY: Record<string, string> = { ...STORY_EN, ...UI_EN };

/** O texto na língua de quem joga; {0}, {1}… são substituídos pelos valores. */
export function t(pt: string, ...values: (string | number)[]): string {
  const s = LANG === 'en' ? DICTIONARY[pt] ?? pt : pt;
  return values.length ? s.replace(/\{(\d)\}/g, (all, i) => String(values[Number(i)] ?? all)) : s;
}

/** Muda de língua e recomeça o jogo nela (o progresso fica no aparelho). */
export function setLang(lang: Lang) {
  try { localStorage.setItem(KEY, lang); } catch { /* fica só até recarregar */ }
  location.reload();
}

if (typeof document !== 'undefined') document.documentElement.lang = LANG === 'en' ? 'en' : 'pt-PT';
