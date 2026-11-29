// Impressão digital de todos os níveis: tem de ser igual no Node e em qualquer navegador (os níveis, os trilhos
// guardados e os labirintos partilhados dependem disso).
// Correr: npx esbuild tools/impressao.ts --bundle --platform=node --format=esm --outfile=%TEMP%\imp.mjs && node %TEMP%\imp.mjs
import { WORLDS } from '../src/worlds/index';
import { fingerprint } from '../src/core/fingerprint';
console.log(JSON.stringify(fingerprint(WORLDS)));
