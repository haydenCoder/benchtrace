import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('bounded alignment labels do not present a weak correlation peak as physical delay',async()=>{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 assert.ok(html.includes("alignmentMetric('Best bounded lag'"),'the peak should be labelled as a bounded numerical result');
 assert.ok(!html.includes("alignmentMetric('Detected lag'"),'a peak alone must not imply verified physical delay');
 assert.ok(html.includes('not a detected physical delay or RF phase measurement'));
});

test('the visible weak-correlation interpretation includes the actual overlap-frame count',async()=>{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 assert.ok(html.includes("alignmentMetric('Overlap frame pairs at the peak',comparison.overlapCount.toLocaleString())"),'the interface must expose the actual matched overlap count, not just refer to it in prose');
});
