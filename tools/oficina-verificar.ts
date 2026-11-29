// Verifica a Oficina e o Concerto sem gráficos: códigos que vão e voltam, códigos estragados que não rebentam
// nada, labirintos mudados de forma e muralhas de som que nunca prendem ninguém.
// Correr: npx esbuild tools/oficina-verificar.ts --bundle --platform=node --format=esm --outfile=%TEMP%\of.mjs && node %TEMP%\of.mjs
import { CODE_WORLDS, SHAPES, SIZES, blank, randomize, reshape, encode, decode, check, build, solidOf, setWall, Design } from '../src/core/workshop';
import { soundWalls } from '../src/core/concerto';
import { distFrom, DIRS, OPP, neighbor } from '../src/core/maze';
import { solve, ringPass } from '../src/core/mech';
import { mulberry32 } from '../src/core/rng';
import { WORLDS, levelOpts } from '../src/worlds/index';
import { buildLevel } from '../src/core/mech';
import { living } from '../src/core/viva';

let failures = 0;
const must = (ok: boolean, what: string) => { if (!ok) { failures++; if (failures < 30) console.log('FALHOU:', what); } };
const rnd = mulberry32(20261129);
const int = (n: number) => (rnd() * n) | 0;

for (const w of WORLDS) if (w.ready) must(CODE_WORLDS.includes(w.id), `mundo ${w.id} sem número no código`);

// ida e volta, com todas as formas, tamanhos e opções
let playable = 0, tries = 0, longest = 0;
for (const shape of SHAPES) for (const [cols, rows] of SIZES) for (let k = 0; k < 20; k++) {
  const d = blank(CODE_WORLDS[int(CODE_WORLDS.length)]);
  d.guards = new Array(int(4)).fill(0);
  reshape(d, shape, cols, rows);
  randomize(d, 1 + int(1e9));
  d.theme = int(8); d.concert = rnd() < 0.5; d.dark = rnd() < 0.5;
  d.name = ['Ün labirinto «bom» 🔥', 'x', 'A'.repeat(24), 'ção e ã', '<b>não</b>'][int(5)];
  const code = encode(d), back = decode(code);
  tries++; longest = Math.max(longest, code.length);
  must(!!back && JSON.stringify(back) === JSON.stringify(d), `ida e volta ${shape} ${cols}x${rows}: ${code}`);
  must(!!decode(`vê isto https://x.y/#m=${code} !`), 'código dentro de uma ligação');
  const res = check(d);
  if (res.ok) {
    playable++;
    const m = build(d);
    must(m.par === res.par && (m.light ?? 0) > 0, 'par e luz');
    must(!!solve(m, { cell: m.start, flames: m.rosas, t: 0 }), 'tem solução');
    const walls = soundWalls(m, d.start * 7 + 1);
    const shut = { ...m, pass: m.pass.slice() };
    for (const wl of walls) { shut.pass[wl.a] &= ~DIRS[wl.dir].b; shut.pass[wl.b] &= ~DIRS[OPP[wl.dir]].b; }
    const a = distFrom(m, m.start), b = distFrom(shut, m.start);
    must(a.every((v, i) => (v < 0) === (b[i] < 0)), 'muralhas de som isolam casas (oficina)');
  }
  // estragar o código nunca rebenta; um carácter trocado é apanhado pela soma
  for (let j = 0; j < 12; j++) {
    const i = 5 + int(code.length - 5), c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[int(64)];
    const bad = decode(code.slice(0, i) + c + code.slice(i + 1));
    if (bad) must(bad.cols >= 5 && bad.cols <= 13 && bad.flames.length <= 3 && bad.pass.length === bad.cols * bad.rows, 'código trocado deu um desenho inválido');
    decode(code.slice(0, i));
  }
  // paredes: abrir e fechar mantém as passagens iguais dos dois lados
  const solid = solidOf(d);
  for (let j = 0; j < 60; j++) setWall(d, int(cols * rows), int(4), rnd() < 0.5);
  for (let i = 0; i < cols * rows; i++) for (let dir = 0; dir < 4; dir++) if (d.pass[i] & DIRS[dir].b) {
    const n = neighbor({ cols, rows } as never, i, dir);
    must(n >= 0 && !solid[i] && !solid[n] && !!(d.pass[n] & DIRS[OPP[dir]].b), 'passagem coxa');
  }
}
for (let j = 0; j < 20000; j++) {
  const junk = 'ULI1-' + Array.from({ length: int(220) }, () => 'ABCDEFGHabcdefgh0123-_ .%<'[int(26)]).join('');
  const x = decode(junk);
  must(!x || x.pass.length === x.cols * x.rows, 'lixo aceite');
}
must(decode('') === null && decode('ULI1-') === null && decode('olá') === null, 'vazios');
console.log(`oficina: ${tries} desenhos, ${playable} jogáveis, código até ${longest} letras`);

// muralhas de som em todos os concertos
let total = 0, none: string[] = [];
for (const w of WORLDS) {
  if (!w.ready) continue;
  const d = w.levels[6], m = living(buildLevel(d, levelOpts(d)), d), walls = soundWalls(m, d.seed);
  must(!!d.concert, `${w.id} sem concerto`);
  total += walls.length;
  if (!walls.length) none.push(w.id);
  const phase = m.mech === 'page' || m.mech === 'glitch' ? 0 : -1;
  // com anéis, confirma-se em todas as rotações possíveis
  const maps = m.rings ? Array.from({ length: 4 ** m.rings.n }, (_, c) => ringPass(m, [0, c & 3, (c >> 2) & 3])) : [m.pass];
  for (const pass of maps) {
    const open = { ...m, pass: pass.slice() }, shut = { ...m, pass: pass.slice() };
    for (const wl of walls) { shut.pass[wl.a] &= ~DIRS[wl.dir].b; shut.pass[wl.b] &= ~DIRS[OPP[wl.dir]].b; }
    const a = distFrom(open, m.start, phase), b = distFrom(shut, m.start, phase);
    must(a.every((v, i) => (v < 0) === (b[i] < 0)), `muralhas de som isolam casas em ${w.id}`);
  }
  console.log(`  concerto ${w.id}: ${walls.length} muralhas`);
}
console.log(`concertos: ${total} muralhas; sem muralhas: ${none.join(', ') || 'nenhum'}`);
console.log(failures ? `${failures} FALHAS` : 'TUDO CERTO');
if (failures) process.exit(1);
