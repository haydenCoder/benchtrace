import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

test('Pages packages the comparison modules and styles with the public app',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('cp index.html style.css activity.css peaks.css metadata.css site/'),'the app styles must ship');
 assert.ok(workflow.includes('cp -R samples spikes docs site/'),'comparison modules, fixtures and evidence must remain in deployment');
 for(const name of ['spikes/003-compare/compare.mjs','spikes/003-compare/compare-view.mjs'])assert.ok(existsSync(new URL('../../'+name,import.meta.url)),name);
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.match(html,/samples\/spectral-compare-1000hz\.wav/);
 assert.match(html,/samples\/spectral-compare-1500hz\.wav/);
});
