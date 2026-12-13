import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('narrow window records expose explicit labels and the long power note is normal text',async()=>{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 const css=await readFile(new URL('../../style.css',import.meta.url),'utf8');
 assert.ok(html.includes('.dataset.label'),'window cells do not expose their field labels');
 assert.ok(css.includes('#window-panel tbody{display:grid'),'missing narrow-screen card layout');
 assert.ok(html.includes('id="relative-power-note"'),'long power explanation must be an HTML text block');
 assert.ok(!html.includes("svgText(320,292,'0 dB"),'the long power note should not remain crammed into the legend');
});
