// O tema do menu, escrito nota a nota (original). Os temas dos níveis são escritos pelo compositor.
// Notação: 16 passos por compasso. Guitarra «0m» abafada, «0o» acorde aberto, «0n» nota; «-» prolonga; «.» pausa.
// Os números são meios-tons acima da corda mais grave (`root`).
import type { Section, Song } from './render';

const blank = '................';
const eighths = ['x.x.x.x.x.x.x.x.'];
const first = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? 'X...............' : blank));

/** o gancho: quatro compassos que sobem e voltam a casa */
const HOOK = ['31 - - 31 - - 34 - 36 - - - 34 - 31 -', '32 - - 32 - - 34 - 31 - - - - - . .', '31 - - 31 - - 34 - 39 - - - 36 - 34 -', '34 - 32 - 31 - 27 - 24 - - - - - . .'];
const CHORUS_G = ['0o - - 0o - - 0o - - - 0o - - - 0o -', '8o - - 8o - - 8o - - - 8o - - - 8o -', '3o - - 3o - - 3o - - - 3o - - - 3o -', '10o - - 10o - - 10o - - - 10o - 10o - 10o -'];

const chorus = (lead: 'gtr' | 'twin'): Section => ({
  n: 8, tone: 'metal', g: CHORUS_G, lead, l: HOOK, fx: ['boom'], pad: 'men', ch: ['0m', '8M', '3M', '10M'],
  sh: ['x...............', blank],
  d: { k: ['x.....x.x.x...x.', 'x.....x.x.x.x...'], s: ['....X.......X...'], o: eighths, c: ['X.......x.......', blank] },
});

export const MENU_SONG: Song = {
  id: 'menu', world: 'menu', band: 'Faísca Solta', title: 'Acende!', style: 'Rock alternativo a abrir', story: 'A banda do próprio Uli: rápida, luminosa, com refrão para cantar.',
  bpm: 168, root: 40, scale: [0, 2, 3, 5, 7, 8, 10],
  form: [
    // introdução: o gancho sobre a guitarra abafada
    { n: 4, tone: 'crunch', g: ['0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m', '8m 8m 8m 8m 8m 8m 8m 8m 8m 8m 8m 8m 8m 8m 8m 8m', '3m 3m 3m 3m 3m 3m 3m 3m 3m 3m 3m 3m 3m 3m 3m 3m', '10m 10m 10m 10m 10m 10m 10m 10m 10o - - . 10o - - .'], lead: 'gtr', l: HOOK, fx: ['rise'],
      d: { k: ['x...x...x...x...', 'x...x...x...x...', 'x...x...x...x...', 'x...x...x.x.....'], s: [blank, blank, '....x.......x...', '....x...x.xxxxxx'], h: eighths } },
    // estrofe: riff aos saltos
    { n: 8, tone: 'crunch', fx: ['boom'], g: ['0m 0m 12o - 0m 0m 10o - 0m 0m 7o - 8o - 7o -', '0m 0m 12o - 0m 0m 10o - 3o - - - 5o - - -'],
      d: { k: ['x.....x.x.x.....', 'x.....x.x...x.x.'], s: ['....x.......x...', '....x.......x...', '....x.......x...', '....x.......x...', '....x.......x...', '....x.......x...', '....x.......x...', '....x...x.x.xxxx'], h: eighths, c: first(8) } },
    // subida e paragem
    { n: 4, tone: 'metal', fx: ['rise'], g: ['8o - - - - - - - 10o - - - - - - -', '8o - - - - - - - 10o - - - - - - -', '8m 8m 8m 8m 8m 8m 8m 8m 10m 10m 10m 10m 10m 10m 10m 10m', '12m 12m 12m 12m 12o - - - . . . . . . . .'],
      d: { k: ['x...x...x...x...', 'x...x...x...x...', 'x...x...x...x...', 'x...x...........'], s: ['....x.......x...', '....x...x...x...', 'x.x.x.x.x.x.x.x.', 'x.x.xxxx....x.xX'], c: first(4) } },
    chorus('gtr'),
    // solo
    { n: 4, tone: 'metal', fx: ['boom'], g: ['0m 0m 0m 0m 0o - 0m 0m 0m 0m 0m 0m 0o - 0m 0m', '8m 8m 8m 8m 8o - 8m 8m 8m 8m 8m 8m 8o - 8m 8m', '3m 3m 3m 3m 3o - 3m 3m 3m 3m 3m 3m 3o - 3m 3m', '10m 10m 10m 10m 10o - 10m 10m 10o - - - 10o - - .'], lead: 'gtr',
      l: ['24 27 29 31 29 31 34 36 34 31 29 31 34 - 36 -', '36 34 32 31 32 34 36 39 36 34 32 34 36 - 39 -', '39 36 34 31 36 34 31 29 34 31 29 27 31 29 27 24', '34 - - - 36 - - - 38 - - - - - . .'],
      d: { k: ['x.x.x.x.x.x.x.x.'], s: ['....x.......x...', '....x.......x...', '....x.......x...', '....x...x.xxXXXX'], r: eighths, c: first(4) } },
    chorus('twin'),
  ],
};
