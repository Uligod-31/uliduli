import { defineConfig } from 'vite';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

/** Cada publicação leva `version.json` (é por ele que o jogo instalado descobre que há novidades) e um cache novo. */
let files: string[] = [];
const release = () => ({
  name: 'uliduli-versao',
  apply: 'build' as const,
  generateBundle(this: { emitFile(f: { type: 'asset'; fileName: string; source: string }): void }, _: unknown, bundle: Record<string, unknown>) {
    files = Object.keys(bundle).filter((f) => f.startsWith('assets/') && !f.endsWith('.map'));
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version }) });
  },
  closeBundle() {
    const sw = readFileSync('dist/sw.js', 'utf-8');
    if (!sw.includes('__VERSAO__')) throw new Error('sw.js sem __VERSAO__');
    if (!sw.includes('__FICHEIROS__')) throw new Error('sw.js sem __FICHEIROS__');
    const list = ['./', 'manifest.webmanifest', 'manifest-en.webmanifest', 'icon.svg', 'icons/icon-192.png', ...new Set([...files, ...readdirSync('dist/assets').map((f) => 'assets/' + f)])];
    writeFileSync('dist/sw.js', sw.replace('__VERSAO__', pkg.version).replace('__FICHEIROS__', list.join('|')));
  },
});

export default defineConfig({
  plugins: [release()],
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
  server: { port: 5173 },
});
