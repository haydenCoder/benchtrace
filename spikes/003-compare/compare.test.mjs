import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseSpectrum} from '../001-core/wave.mjs';
import {compareSpectra} from './compare.mjs';

function tone(frequencyHz,amplitude=0.5){return Float64Array.from({length:512},(_,i)=>amplitude*Math.sin(2*Math.PI*frequencyHz*i/16000));}
function spectrum(samples){return analyseSpectrum(samples,{sampleRateHz:16000});}
function raw(powers){return {powers:Float64Array.from(powers),frequencyStepHz:100,sampleRateHz:800};}

test('identical spectra produce an all-zero bounded delta and claim no extremes',()=>{
 const result=compareSpectra(spectrum(tone(1000)),spectrum(tone(1000)));
 assert.equal(result.status,'computed');
 assert.equal(result.model,'bounded relative-dB spectrum difference');
 assert.equal(result.binCount,257);
 assert.ok(Array.from(result.deltas).every(delta=>delta===0),'deltas of identical spectra must be exactly zero');
 assert.equal(result.maxPositiveDelta,null);
 assert.equal(result.maxNegativeDelta,null);
 assert.equal(result.floorDb,-100);
});

test('the 1000 Hz and 1500 Hz fixtures put the excess and the deficit on the correct bins',()=>{
 const result=compareSpectra(spectrum(tone(1000)),spectrum(tone(1500)));
 assert.equal(result.status,'computed');
 assert.equal(result.maxPositiveDelta.bin,32);
 assert.equal(result.maxPositiveDelta.frequencyHz,1000);
 assert.ok(result.maxPositiveDelta.deltaDb>40,`excess ${result.maxPositiveDelta.deltaDb} dB`);
 assert.equal(result.maxNegativeDelta.bin,48);
 assert.equal(result.maxNegativeDelta.frequencyHz,1500);
 assert.ok(result.maxNegativeDelta.deltaDb<-40,`deficit ${result.maxNegativeDelta.deltaDb} dB`);
});

test('amplitude differences of the same tone stay a zero delta because each file is referenced to its own peak',()=>{
 const result=compareSpectra(spectrum(tone(1000,0.5)),spectrum(tone(1000,0.9)));
 assert.ok(Array.from(result.deltas).every(delta=>Math.abs(delta)<1e-9),'the relative reference must cancel a pure amplitude change');
 assert.equal(result.maxPositiveDelta,null);
 assert.equal(result.maxNegativeDelta,null);
});

test('a silent comparison returns an explicit status; mismatched grids and invalid powers are rejected',()=>{
 const silent=compareSpectra(spectrum(tone(1000)),spectrum(new Float64Array(512)));
 assert.equal(silent.status,'insufficient-signal-energy');
 assert.equal(silent.deltas,null);
 assert.equal(silent.maxPositiveDelta,null);
 assert.match(silent.reason,/no measurable non-DC/);
 const long=Float64Array.from({length:1024},(_,i)=>0.5*Math.sin(2*Math.PI*1000*i/16000));
 assert.throws(()=>compareSpectra(spectrum(tone(1000)),spectrum(long)),/bin counts/);
 assert.throws(()=>compareSpectra(spectrum(tone(1000)),analyseSpectrum(tone(1000),{sampleRateHz:8000})),/frequency-bin width/);
 const tampered=spectrum(tone(1000));tampered.powers[3]=NaN;
 assert.throws(()=>compareSpectra(spectrum(tone(1000)),tampered),/finite and nonnegative/);
 assert.throws(()=>compareSpectra(raw([1]),raw([1])),/between 3 and 1025/);
});

test('delta values stay bounded by the 100 dB floor and remain finite for empty bins',()=>{
 const result=compareSpectra(raw([0,1,0,0]),raw([0,1,1e-7,0]));
 assert.ok(Math.abs(result.deltas[2]-(-30))<1e-9,`bin 2 delta ${result.deltas[2]} dB`);
 assert.ok(Array.from(result.deltas).every(Number.isFinite));
 const emptySides=compareSpectra(raw([0,1,0,0]),raw([0,0.5,0,0]));
 assert.equal(emptySides.deltas[2],0,'two bins that both sit at the plotted floor have a zero difference');
 assert.equal(emptySides.deltas[3],0);
 assert.ok(Array.from(emptySides.deltas).every(delta=>Math.abs(delta)<=100+1e-9));
 const real=compareSpectra(spectrum(tone(1000)),spectrum(tone(1500)));
 assert.ok(Array.from(real.deltas).every(delta=>Number.isFinite(delta)&&Math.abs(delta)<=100+1e-9));
});
