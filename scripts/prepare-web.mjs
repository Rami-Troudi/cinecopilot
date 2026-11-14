import {copyFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const target=resolve(root,'apps/web/public/assets');
mkdirSync(target,{recursive:true});
copyFileSync(require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'),resolve(target,'maplibre-gl-worker.mjs'));
