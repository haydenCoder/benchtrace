import test from 'node:test';
import assert from 'node:assert/strict';
import {analyseSpectrum} from '../001-core/wave.mjs';
import {compareSpectra} from '../003-compare/compare.mjs';
import {compareMultipleSpectra} from './multi.mjs';

function tone(frequencyHz,amplitude=0.5){return Float64Array.from({length:512},(_,i)=>amplitude*Math.sin(2*Math.PI*frequencyHz*i/16000));}
function spectrum(samples){return analyseSpectrum(samples,{sampleRateHz:16000});}
function pair(frequencyHz){return compareSpectra(spectrum(tone(1000)),spectrum(tone(frequencyHz)));}

test('up to four accepted comparison files produce per-file rows without changing single-pair math',()=>{
 const multi=compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),pair(1250),pair(500)]);
 assert.equal(multi.status,'computed');
 assert.equal(multi.model,'bounded per-file relative-dB spectrum differences');
 assert.equal(multi.comparisons.length,3);
 assert.deepEqual(multi.comparisons.map(row=>row.comparisonIndex),[0,1,2]);
 for(const [row,negativeBin] of multi.comparisons.map((row,index)=>[row,[48,40,16][index]])){
  assert.equal(row.pair.maxPositiveDelta.bin,32,'every comparison against the 1000 Hz accepted file peaks positively at bin 32');
  assert.equal(row.pair.maxNegativeDelta.bin,negativeBin);
  assert.ok(row.pair.limitations.includes('not calibrated voltage'));
 }
 const four=compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),pair(1250),pair(500),pair(1000)]);
 assert.equal(four.comparisons.length,4);
});

test('empty comparison lists and oversized sets are rejected with bounded messages',()=>{
 assert.throws(()=>compareMultipleSpectra(spectrum(tone(1000)),[]),/1 and 4/);
 assert.throws(()=>compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),pair(1250),pair(500),pair(1000),pair(750)]),/1 and 4/);
 assert.throws(()=>compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),null]),/pair comparison/);
});

test('a rejected or uncomputed entry keeps its explicit status inside the combined result',()=>{
 const silent={...pair(1500),status:'insufficient-signal-energy',deltas:null,maxPositiveDelta:null,maxNegativeDelta:null};
 const multi=compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),silent]);
 assert.equal(multi.status,'computed');
 assert.equal(multi.comparisons[0].status,'computed');
 assert.equal(multi.comparisons[1].status,'insufficient-signal-energy');
 assert.equal(multi.comparisons[1].pair.maxPositiveDelta,null);
 assert.equal(multi.comparisons[1].pair.deltas,null);
 assert.throws(()=>compareMultipleSpectra(spectrum(tone(1000)),[null]),/pair comparison/);
 assert.throws(()=>compareMultipleSpectra(spectrum(tone(1000)),[{status:'computed'}]),/pair comparison/);
});

test('the combined model carries the accepted peak and bounded disclaimers only',()=>{
 const multi=compareMultipleSpectra(spectrum(tone(1000)),[pair(1500)]);
 assert.equal(multi.acceptedPeakHz,1000);
 assert.ok(multi.limitations.includes('not calibrated voltage'));
 assert.ok(multi.limitations.includes('RF power, propagation, interference or on-air'));
 assert.equal(multi.binCount,257);
});
