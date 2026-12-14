import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseWindows} from '../001-core/wave.mjs';
import {analyseActivityWindows} from './activity.mjs';

test('RMS activity separates bounded tone and silence windows without inventing a spectral pitch',()=>{
 const samples=Float64Array.from({length:64},(_,i)=>(i>=16&&i<32)||(i>=48)?1:0);
 const analysis=analyseWindows(samples,{sampleRateHz:16,fftSize:16,windowCount:4});
 const result=analyseActivityWindows(analysis,{thresholdRatio:0.2});
 assert.equal(result.status,'computed');
 assert.equal(result.windowCount,4);
 assert.deepEqual(result.rows.map(row=>row.active),[false,true,false,true]);
 assert.equal(result.ranges.length,2);
 assert.deepEqual(result.ranges.map(range=>[range.startFrame,range.endFrameExclusive]),[[16,32],[48,64]]);
 assert.equal(result.activeSourceFrameCount,32);
 assert.equal(result.activeDurationSeconds,2);
 assert.deepEqual(result.ranges[0].windowIndices,[1]);
 assert.equal(result.thresholdRms,0.2);
});

test('overlapping active windows merge frame intervals without double-counting samples',()=>{
 const samples=Float64Array.from({length:52},(_,i)=>i>=12&&i<40?1:0);
 const analysis=analyseWindows(samples,{sampleRateHz:24,fftSize:16,windowCount:5});
 assert.equal(analysis.windowCount,4);
 assert.deepEqual(analysis.windows.map(row=>row.startFrame),[0,12,24,36]);
 const result=analyseActivityWindows(analysis,{thresholdRatio:1});
 assert.deepEqual(result.rows.map(row=>row.active),[false,true,true,false]);
 assert.equal(result.ranges.length,1);
 assert.equal(result.ranges[0].startFrame,12);
 assert.equal(result.ranges[0].endFrameExclusive,40);
 assert.equal(result.ranges[0].actualSampleCount,16+12,'window 1 contributes 16 frames, and overlapping window 2 adds only 12');
 assert.equal(result.activeSourceFrameCount,28);
 assert.equal(result.activeDurationSeconds,28/24);
 assert.equal(result.activeWindowSampleCount,16+16,'two active 16-sample windows contribute 32 included samples before overlap union, intentionally distinct from 28 unique source frames');
});

test('RMS activity can exist without a non-DC spectral peak; padding and silence stay explicit',()=>{
 const analysis=analyseWindows(Float64Array.from({length:48},()=>0.4),{sampleRateHz:16000,fftSize:64,windowCount:2});
 const result=analyseActivityWindows(analysis,{thresholdRatio:0.2});
 assert.equal(analysis.windows[0].dominantFrequencyHz,null);
 assert.equal(result.ranges.length,1);
 assert.equal(result.ranges[0].containsPaddedWindow,true);
 assert.equal(result.ranges[0].paddedWindowCount,1);
 assert.ok(Math.abs(result.thresholdRms-0.08)<1e-12);
 assert.equal(result.activeDurationSeconds,0.003);
 const quiet=analyseActivityWindows(analyseWindows(new Float64Array(16),{sampleRateHz:16,fftSize:16,windowCount:1}));
 assert.equal(quiet.status,'zero-energy-input');
 assert.equal(quiet.ranges.length,0);
 assert.equal(quiet.activeSourceFrameCount,0);
 assert.equal(quiet.activeDurationSeconds,0);
 for(const ratio of [0,-0.1,1.1,NaN,Infinity,'0.2',null])assert.throws(()=>analyseActivityWindows(analysis,{thresholdRatio:ratio}));
});
