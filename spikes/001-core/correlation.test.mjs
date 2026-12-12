import test from 'node:test';
import assert from 'node:assert/strict';
import * as wave from './wave.mjs';

test('bounded stereo correlation identifies right-channel sample delay',()=>{
 assert.equal(typeof wave.compareChannels,'function');
 const length=512;
 const left=Float64Array.from({length},(_,i)=>Math.sin(2*Math.PI*i/16)+0.08);
 const right=Float64Array.from({length},(_,i)=>0.35*Math.sin(2*Math.PI*(i-3)/16)-0.025);
 const result=wave.compareChannels({channels:[left,right],sampleRateHz:16000},{maxLag:16,maxSamples:512});
 assert.equal(result.status,'computed');
 assert.equal(result.lagSamples,3);
 assert.equal(result.lagSeconds,3/16000);
 assert.equal(result.overlapCount,length-3);
 assert.ok(Math.abs(result.correlation-1)<1e-12);
 assert.equal(result.scores.length,33);
 assert.equal(result.analysedSamples,length);
 assert.equal(result.inputOffset,0);
});

test('constant or mono input does not produce a fictitious stereo delay',()=>{
 assert.equal(typeof wave.compareChannels,'function');
 const constant=Float64Array.from({length:128},()=>0.4);
 const result=wave.compareChannels({channels:[constant,constant],sampleRateHz:16000});
 assert.equal(result.status,'insufficient-signal-energy');
 assert.equal(result.lagSamples,null);
 assert.equal(result.lagSeconds,null);
 assert.equal(result.correlation,null);
 assert.throws(()=>wave.compareChannels({channels:[constant]}),/stereo/i);
});
