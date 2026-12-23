// Verifica, sem gráficos, três coisas que já falharam: colar a mensagem inteira de um amigo, guardar um labirinto
// com o nome de outro, e o relógio do concerto quando o atraso do som oscila (Bluetooth).
// Correr: npx esbuild tools/correcoes-verificar.ts --bundle --platform=node --format=esm --outfile=%TEMP%\co.mjs && node %TEMP%\co.mjs
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
import { blank, encode, decode, randomize } from '../src/core/workshop';
import { library } from '../src/core/mylevels';
import { BeatClock } from '../src/core/beat';
import { music } from '../src/audio/player';
import { mulberry32 } from '../src/core/rng';
import { WORLDS } from '../src/worlds/index';

let failures = 0;
const must = (ok: boolean, what: string) => { if (!ok) { failures++; console.log('FALHOU:', what); } };

// ───────── colar ─────────
const d = blank('viking'), code = encode(d), link = `https://uligod-31.github.io/uliduli/#m=${code}`;
for (const [what, text] of Object.entries({
  'só o código': code, 'só a ligação': link,
  'mensagem com código e ligação': `Consegues sair do meu labirinto «${d.name}»? Código: ${code} ${link}`,
  'mensagem com quebra de linha': `Código: ${code}\n${link}`,
  'código partido em linhas': code.replace(/(.{30})/g, '$1\n'),
  'código com texto a seguir': `${code} boa sorte`,
})) must(encode(decode(text) ?? blank('egipto')) === code, `colar: ${what}`);
must(decode('ULI1-' + 'A'.repeat(200)) === null, 'código falso aceite');
must(decode('ULI1-'.repeat(900)) === null, 'texto hostil aceite');

// ───────── guardar ─────────
const a = blank('egipto'), first = library.add(a)!;
const b = blank('egipto'); randomize(b, 77);
const second = library.add(b)!;
must(library.all().length === 2 && !!first && first !== second, 'o segundo labirinto apagou o primeiro');
must(b.name !== a.name, 'dois com o mesmo nome');
randomize(b, 78);
const third = library.add(b, second)!;
must(library.all().length === 2 && library.all().some((x) => x.code === third) && !library.all().some((x) => x.code === second), 'atualizar criou uma cópia');
library.add(b, third);
must(library.all().length === 2, 'guardar duas vezes o mesmo criou uma cópia');
const long = blank('egipto'); long.name = 'N'.repeat(24); library.add(long);
const long2 = blank('egipto'); randomize(long2, 5); long2.name = 'N'.repeat(24);
must(decode(library.add(long2)!)?.name === long2.name, 'nome comprido com número não cabe no código');
for (let i = 0; i < 60; i++) { const x = blank('neon'); library.add(x); }
must(library.all().length === 40 && library.all().some((x) => x.code === first), 'a lista cheia apagou o mais antigo');

// ───────── relógio ─────────
const rnd = mulberry32(9);
for (const w of WORLDS.filter((x) => x.ready)) {
  const count = (jitter: number) => {
    const c = new BeatClock(w.id, 6, w.levels[6].title), L = c.score.length;
    let n = 0, now = 0.013;
    (music as any).position = () => ({ at: (((now - 0.1 - rnd() * jitter) % L) + L) % L, length: L });
    const frames = Math.round(L / 0.016);
    for (let i = 0; i < frames; i++) { now += 0.016; if (c.tick(0.016)) n++; }
    return { n, want: c.score.beats.length };
  };
  const calm = count(0), shaky = count(0.06);
  must(Math.abs(calm.n - calm.want) <= 1, `${w.id}: relógio certo contou ${calm.n} de ${calm.want}`);
  must(Math.abs(shaky.n - shaky.want) <= 1, `${w.id}: relógio trémulo contou ${shaky.n} de ${shaky.want}`);
}
console.log(failures ? `${failures} FALHAS` : 'TUDO CERTO');
process.exit(failures ? 1 : 0);
