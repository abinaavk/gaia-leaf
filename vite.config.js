import {defineConfig} from 'vite';
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Writes dist/sw.js from frontend/sw.template.js with the hashed build assets precached.
function serviceWorker() {
  return {
    name: 'gaia-leaf-sw',
    apply: 'build',
    closeBundle() {
      const out = 'dist';
      const walk = (dir) => readdirSync(join(out, dir), {withFileTypes: true}).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
      const files = walk('').map((f) => '/' + f.split('\\').join('/')).filter((f) => f !== '/sw.js');
      const version = Date.now().toString(36);
      const template = readFileSync('frontend/sw.template.js', 'utf8');
      writeFileSync(join(out, 'sw.js'), template.replace('__ASSETS__', JSON.stringify(['/', ...files])).replace('__VERSION__', version));
    },
  };
}

export default defineConfig({
  esbuild: {jsx: 'automatic'},
  plugins: [serviceWorker()],
  build: {outDir: 'dist', emptyOutDir: true},
  server: {proxy: {'/api': 'http://127.0.0.1:8003'}},
  test: {include: ['frontend/**/*.test.js'], environment: 'node'},
});
