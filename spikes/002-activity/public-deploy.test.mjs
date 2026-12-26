import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

test('Pages packages activity CSS, helper modules and the real PCM fixture it advertises',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/deploy.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('cp index.html style.css activity.css peaks.css metadata.css site/'),'activity CSS must be included with the public app');
 assert.ok(workflow.includes('cp -R samples spikes docs site/'),'activity modules, fixture and proof must remain in deployment');
 for(const name of ['activity.css','spikes/002-activity/activity.mjs','spikes/002-activity/activity-view.mjs','samples/rms-intervals-silence-tone.wav'])assert.ok(existsSync(new URL('../../'+name,import.meta.url)),name);
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.match(html,/href="\.\/activity\.css"/);
 assert.match(html,/samples\/rms-intervals-silence-tone\.wav/);
});
