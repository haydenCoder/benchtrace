import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

test('Pages packages the file metadata modules and styles with the public app',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('cp index.html style.css activity.css peaks.css metadata.css site/'),'the metadata styles must ship with the public app');
 assert.ok(workflow.includes('cp -R samples spikes docs site/'),'metadata modules, fixtures and evidence must remain in deployment');
 for(const name of ['metadata.css','spikes/006-metadata/metadata.mjs','spikes/006-metadata/metadata-view.mjs'])assert.ok(existsSync(new URL('../../'+name,import.meta.url)),name);
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.match(html,/href="\.\/metadata\.css"/);
 assert.match(html,/spikes\/006-metadata\/metadata\.mjs/);
});
