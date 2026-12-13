import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('the temporal UI exposes the actual centroid summary and bounded summary download controls',async()=>{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 for(const id of ['spectral-summary','export-window-summary-csv'])assert.ok(html.includes(`id="${id}"`),`missing ${id}`);
 assert.ok(html.includes('summarizeSpectralWindows'),'the real accepted analysis is not wired to the UI');
});
