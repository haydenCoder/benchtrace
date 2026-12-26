import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

test('Pages packages the peak table modules and styles with the public app',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('cp index.html style.css activity.css peaks.css metadata.css site/'),'the peak styles must ship with the public app');
 assert.ok(workflow.includes('cp -R samples spikes docs site/'),'peak modules, fixture and evidence must remain in deployment');
 for(const name of ['spikes/005-peaks/peaks.mjs','spikes/005-peaks/peaks-view.mjs'])assert.ok(existsSync(new URL('../../'+name,import.meta.url)),name);
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.match(html,/href="\.\/peaks\.css"/);
 assert.match(html,/samples\/spectral-compare-1000hz\.wav/);
});
