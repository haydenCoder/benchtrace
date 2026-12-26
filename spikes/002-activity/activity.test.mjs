import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseWindows,parseWav} from '../001-core/wave.mjs';
import {analyseActivityWindows} from './activity.mjs';

function bundledWindows(){
 const parsed=parseWav(readFileSync(new URL('../../samples/rms-intervals-silence-tone.wav',import.meta.url)));
 return analyseWindows(parsed.channels[0],{sampleRateHz:parsed.sampleRateHz,fftSize:512,windowCount:2});
}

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

test('interval statistics summarize merged count, frames, durations and the used threshold',()=>{
 const samples=Float64Array.from({length:64},(_,i)=>(i>=16&&i<32)||(i>=48)?1:0);
 const result=analyseActivityWindows(analyseWindows(samples,{sampleRateHz:16,fftSize:16,windowCount:4}),{thresholdRatio:0.2});
 const stats=result.intervalStatistics;
 assert.ok(stats,'intervalStatistics must be present in the bounded result');
 assert.equal(stats.model,'bounded-interval-statistics');
 assert.equal(stats.intervalCount,2);
 assert.equal(stats.activeSourceFrameCount,32);
 assert.equal(stats.activeDurationSeconds,2);
 assert.deepEqual(stats.intervalLengthsSourceFrames,[16,16]);
 assert.equal(stats.shortestIntervalSourceFrames,16);
 assert.equal(stats.longestIntervalSourceFrames,16);
 assert.equal(stats.meanIntervalSourceFrames,16);
 assert.equal(stats.shortestIntervalSeconds,1,'every length is source-frame arithmetic at the file sample rate');
 assert.equal(stats.longestIntervalSeconds,1);
 assert.equal(stats.meanIntervalSeconds,1);
 assert.equal(stats.sampleRateHz,16);
 assert.equal(stats.thresholdRatio,0.2);
 assert.ok(stats.limitations.includes('sample-rate arithmetic'),'durations must stay derived, not wall-clock');
 assert.ok(stats.limitations.includes('not wall-clock'));
 const silent=analyseActivityWindows(analyseWindows(new Float64Array(16),{sampleRateHz:16,fftSize:16,windowCount:1}));
 assert.equal(silent.intervalStatistics.intervalCount,0);
 assert.equal(silent.intervalStatistics.shortestIntervalSourceFrames,0);
 assert.equal(silent.intervalStatistics.meanIntervalSeconds,0);
});

test('overlapped statistics stay equal to the merged union, not summed windows',()=>{
 const samples=Float64Array.from({length:52},(_,i)=>i>=12&&i<40?1:0);
 const result=analyseActivityWindows(analyseWindows(samples,{sampleRateHz:24,fftSize:16,windowCount:5}),{thresholdRatio:1});
 const stats=result.intervalStatistics;
 assert.equal(stats.intervalCount,1);
 assert.equal(stats.activeSourceFrameCount,28,'the union of frames [12,40) has 28 distinct source frames');
 assert.equal(stats.longestIntervalSourceFrames,28);
 assert.equal(stats.meanIntervalSourceFrames,28);
 assert.ok(Math.abs(stats.meanIntervalSeconds-28/24)<1e-12);
});

test('the bundled silence/tone fixture produces the documented interval statistics',()=>{
 const result=analyseActivityWindows(bundledWindows(),{thresholdRatio:0.2});
 assert.equal(result.status,'computed');
 const stats=result.intervalStatistics;
 assert.equal(stats.intervalCount,1);
 assert.equal(stats.activeSourceFrameCount,512);
 assert.equal(stats.shortestIntervalSourceFrames,512);
 assert.equal(stats.longestIntervalSourceFrames,512);
 assert.equal(stats.meanIntervalSourceFrames,512);
 assert.ok(Math.abs(stats.activeDurationSeconds-0.032)<1e-12);
 assert.equal(stats.thresholdRatio,0.2);
 assert.equal(stats.sampleRateHz,16000);
});

test('invalid activity input never changes the previously accepted statistics',()=>{
 const first=analyseActivityWindows(bundledWindows(),{thresholdRatio:0.2});
 const quiet=bundledWindows();const patched=analyseActivityWindows(quiet,{thresholdRatio:0.2});
 for(const ratio of [-0.5,1.5,NaN,Infinity,'0.2',null])assert.throws(()=>analyseActivityWindows(quiet,{thresholdRatio:ratio}));
 assert.equal(analyseActivityWindows(quiet,{thresholdRatio:0.3}).intervalStatistics.intervalCount,patched.intervalStatistics.intervalCount,'a fresh call with a valid threshold computes again; the browser layer retains the accepted object');
});
