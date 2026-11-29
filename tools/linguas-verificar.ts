// Confirma que nada fica por traduzir: todos os textos dos dados (mundos, bandas, personagens, elementos), todos
// os t('…') do código, os {0}, {1}… iguais nas duas línguas, e uma lista dos textos de ecrã que escapem ao t().
// Correr na pasta do projeto: npx esbuild tools/linguas-verificar.ts --bundle --platform=node --format=esm --outfile=%TEMP%\lg.mjs && node %TEMP%\lg.mjs
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { WORLDS } from '../src/worlds/index';
import { BANDS } from '../src/audio/bands';
import { CHAR_NAMES } from '../src/art/characters';
import { ELEMENTS } from '../src/core/viva';
import { PROBLEM_TEXT } from '../src/core/workshop';
import { UI_EN } from '../src/i18n/en-ui';
import { STORY_EN } from '../src/i18n/en-story';

const ts = createRequire(join(process.cwd(), 'package.json'))('typescript') as typeof import('typescript');
const dict: Record<string, string> = { ...STORY_EN, ...UI_EN };
let missing = 0;
const need = (s: string, where: string) => { if (s && s !== '...' && !(s in dict)) { missing++; console.log(`FALTA [${where}] ${JSON.stringify(s)}`); } };

for (const w of WORLDS) {
  need(w.name, w.id); need(w.tagline, w.id); need(w.rule, w.id);
  for (const l of w.levels) { need(l.title, w.id); for (const x of [...l.intro, ...(l.outro ?? [])]) need(x.text, `${w.id} ${x.who}`); }
}
for (const b of Object.values(BANDS)) { need(b.band, 'banda'); need(b.style, 'banda'); need(b.story, 'banda'); }
for (const n of Object.values(CHAR_NAMES)) need(n, 'personagem');
for (const e of Object.values(ELEMENTS)) { need(e.name, 'elemento'); need(e.tip, 'elemento'); need(e.text, 'elemento'); }
for (const p of Object.values(PROBLEM_TEXT)) need(p, 'oficina');

const holes = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join('');
for (const [pt, en] of Object.entries(dict)) {
  // «🌋 A lava avança de {0} em {0} passos» diz o mesmo número duas vezes; em inglês basta uma
  const a = [...new Set(holes(pt).match(/\{\d\}/g) ?? [])].join(''), b = [...new Set(holes(en).match(/\{\d\}/g) ?? [])].join('');
  if (a !== b) { missing++; console.log(`VALORES diferentes: ${JSON.stringify(pt)} → ${JSON.stringify(en)}`); }
}

const root = join(process.cwd(), 'src');
const files: string[] = [];
(function walk(d: string) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p); } })(root);
const SCREEN = /^(scenes\/|ui\/|art\/vinyl|core\/update|audio\/player)/;
const loose: string[] = [];
let calls = 0;
for (const f of files) {
  const rel = relative(root, f).split(sep).join('/');
  if (rel.startsWith('i18n/')) continue;
  const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (n: import('typescript').Node, inside: boolean) => {
    const isT = ts.isCallExpression(n) && n.expression.getText(sf) === 't';
    if (isT) {
      // todos os textos escritos dentro dos argumentos que escolhem a frase (inclui «a ? 'x' : 'y'»)
      const first = (n as import('typescript').CallExpression).arguments[0];
      const take = (a: import('typescript').Node) => {
        if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) { calls++; need(a.text, rel); }
        else if (ts.isConditionalExpression(a)) { take(a.whenTrue); take(a.whenFalse); }
      };
      if (first) take(first);
    }
    if (!inside && !isT && SCREEN.test(rel) && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n))) {
      const text = ts.isTemplateExpression(n) ? [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join('·') : n.text;
      const words = /[A-Za-zÀ-ÿ]{3,}\s+[A-Za-zÀ-ÿ]{2,}|[À-ÿ][a-zà-ÿ]{2,}|^[A-ZÀ-Ü][a-zà-ÿ]{3,}[!?.…]?$/.test(text);
      const code = /(#[0-9a-f]{3,6}\b|px|rgba?\(|^\s*\.|display|border|font|\bsans-serif\b|^[a-z]+(\.[a-z]+)+)/i.test(text);
      const p = n.parent;
      const technical = ts.isImportDeclaration(p) || (ts.isCallExpression(p) && /console\.|\.start$|getElementById|addEventListener|setAttribute/.test(p.expression.getText(sf)));
      if (words && !code && !technical) loose.push(`${rel}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} ${JSON.stringify(text)}`);
    }
    ts.forEachChild(n, (c) => visit(c, inside || isT));
  };
  visit(sf, false);
}
console.log(`\n${Object.keys(dict).length} frases no dicionário; ${calls} textos dentro de t()`);
console.log(`Textos de ecrã fora de t() para rever (${loose.length}):\n${loose.join('\n')}`);
console.log(missing ? `\n${missing} FALTAS` : '\nNADA POR TRADUZIR');
if (missing) process.exit(1);
