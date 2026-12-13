import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseWindows,summarizeSpectralWindows} from './wave.mjs';

test('temporal spectral summaries follow the actual 500 to 750 Hz transition and preserve frame boundaries',()=>{
 const samples=Float64Array.from({length:1024},(_,i)=>0.5*Math.sin(2*Math.PI*(i<512?500:750)*i/16000));
 const base=analyseWindows(samples,{sampleRateHz:16000,fftSize:512,windowCount:2});
 const result=summarizeSpectralWindows(base);
 assert.equal(result.model,'bounded-temporal-spectral-summary');
 assert.equal(result.windowCount,2);
 assert.equal(result.completeInputCoverage,true);
 assert.deepEqual(result.rows.map(row=>row.dominantFrequencyHz),[500,750]);
 assert.deepEqual(result.rows.map(row=>row.startFrame),[0,512]);
 assert.deepEqual(result.rows.map(row=>row.actualSampleCount),[512,512]);
 assert.deepEqual(result.rows.map(row=>row.paddedSampleCount),[0,0]);
 for(const [row,frequency] of result.rows.map((row,index)=>[row,index===0?500:750])){
  const spectrum=base.windows[result.rows.indexOf(row)]||base.windows.find(window=>window.index===row.index);
 const totalPower=Array.from(spectrum.powers).slice(1).reduce((a,b)=>a+b,0);
 const expected=Array.from(spectrum.powers).slice(1).reduce((sum,power,index)=>sum+(index+1)*spectrum.frequencyStepHz*power,0)/totalPower;
 assert.ok(Math.abs(row.spectralCentroidHz-expected)<1e-9,'centroid must match the accepted spectral powers');
 assert.ok(Math.abs(row.spectralCentroidHz-frequency)<0.001,`centroid: ${row.spectralCentroidHz}`);
  assert.equal(row.status,'computed');
 }
});

test('a constant partial window has no fabricated peak or centroid',()=>{
 const analysis=analyseWindows(Float64Array.from({length:48},()=>0.4),{sampleRateHz:16000,fftSize:64,windowCount:2});
 const result=summarizeSpectralWindows(analysis);
 assert.equal(result.rows.length,1);
 assert.equal(result.rows[0].dominantFrequencyHz,null);
 assert.equal(result.rows[0].spectralCentroidHz,null);
 assert.equal(result.rows[0].status,'insufficient-signal-energy');
 assert.equal(result.rows[0].actualSampleCount,48);
 assert.equal(result.rows[0].paddedSampleCount,16);
});
