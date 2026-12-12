import test from 'node:test';
import assert from 'node:assert/strict';
import * as wave from './wave.mjs';

test('window analysis identifies tone transitions and actual frame coverage', () => {
 const samples=Float64Array.from({length:1024},(_,i)=>
  0.5*Math.sin(2*Math.PI*(i<512?1000:1500)*i/16000)
 );
 const result=wave.analyseWindows(samples,{sampleRateHz:16000,fftSize:512,windowCount:2});
 assert.equal(result.windowCount,2);
 assert.equal(result.completeInputCoverage,true);
 assert.deepEqual(result.windows.map(w=>w.startFrame),[0,512]);
 assert.deepEqual(result.windows.map(w=>w.endFrameExclusive),[512,1024]);
 assert.deepEqual(result.windows.map(w=>w.dominantFrequencyHz),[1000,1500]);
 assert.deepEqual(result.windows.map(w=>w.actualSampleCount),[512,512]);
 assert.deepEqual(result.windows.map(w=>w.paddedSampleCount),[0,0]);
 for(const window of result.windows){
  assert.ok(Math.abs(window.measurements.rms-0.5*Math.SQRT1_2)<1e-9);
  assert.deepEqual([window.startTimeSeconds,window.endTimeSeconds],[window.startFrame/16000,window.endFrameExclusive/16000]);
  assert.ok(Array.from(window.powers).every(Number.isFinite));
 }
});

test('radix-2 window powers agree with the directly computed Hann DFT', () => {
 const weighted=Float64Array.from({length:64},(_,i)=>{
  const signal=Math.sin(2*Math.PI*5*i/64)+0.35*Math.sin(2*Math.PI*7*i/64)+0.08;
  return signal*(0.5-0.5*Math.cos(2*Math.PI*i/63));
 });
 const actual=wave.windowPowerRadix2(weighted);
 assert.equal(actual.length,33);
 for(let bin=0;bin<=32;bin+=1){
  let real=0,imaginary=0;
  for(let i=0;i<weighted.length;i+=1){
   const theta=2*Math.PI*bin*i/weighted.length;
   real+=weighted[i]*Math.cos(theta);
   imaginary-=weighted[i]*Math.sin(theta);
  }
  const expected=real*real+imaginary*imaginary;
  assert.ok(Math.abs(actual[bin]-expected)<=1e-9*Math.max(1,expected),`bin ${bin}: ${actual[bin]} != ${expected}`);
 }
});

test('constant partial windows display no fabricated spectral peak', () => {
 const result=wave.analyseWindows(Float64Array.from({length:48},()=>0.4),{sampleRateHz:16000,fftSize:64,windowCount:2});
 assert.equal(result.windowCount,1);
 assert.equal(result.windows[0].actualSampleCount,48);
 assert.equal(result.windows[0].paddedSampleCount,16);
 assert.equal(result.windows[0].dominantFrequencyHz,null);
 assert.equal(result.windows[0].dominantBin,null);
 assert.ok(result.completeInputCoverage);
});
