import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseSpectrum} from '../001-core/wave.mjs';
import {analyseSpectralPeaks,serializeSpectralPeaksCsv} from './peaks.mjs';

function tone(frequencyHz,amplitude=0.5){return Float64Array.from({length:512},(_,i)=>amplitude*Math.sin(2*Math.PI*frequencyHz*i/16000));}
function spectrum(samples){return analyseSpectrum(samples,{sampleRateHz:16000});}
function raw(powers,bin=1){return {powers:Float64Array.from(powers),frequencyStepHz:100,sampleRateHz:800,bin,frequencyHz:bin*100};}

test('the 1000 Hz fixture ranks bin 32 first with bounded fields and an exact frequency',()=>{
 const result=analyseSpectralPeaks(spectrum(tone(1000)),{peakCount:5});
 assert.equal(result.status,'computed');
 assert.equal(result.model,'bounded spectral peak table');
 assert.equal(result.peakCount,5);
 assert.equal(result.requestedPeakCount,5);
 assert.deepEqual(result.peaks.map(peak=>peak.rank),[1,2,3,4,5]);
 assert.equal(result.peaks[0].bin,32,'the file peak bin must be rank 1');
 assert.equal(result.peaks[0].frequencyHz,1000);
 assert.equal(result.peaks[0].normalizedPower,1);
 assert.equal(result.peaks[0].relativeDb,0);
 for(const peak of result.peaks){
  assert.equal(peak.frequencyHz,peak.bin*result.frequencyStepHz,'frequency stays bin arithmetic at the file sample rate');
  assert.ok(peak.power>0);
  assert.ok(peak.normalizedPower>0&&peak.normalizedPower<=1+1e-12);
  assert.ok(peak.relativeDb<=1e-9,'no row can exceed the file peak');
 }
 assert.ok(result.limitations.includes('not calibrated voltage'));
 assert.ok(result.limitations.includes('RF power, radio reception, microphone capture or on-air evidence'));
});

test('peaks are ordered by computed power, strongest first, with deterministic ties',()=>{
 const result=analyseSpectralPeaks(spectrum(tone(1000)),{peakCount:20});
 assert.equal(result.peakCount,20);
 const powers=result.peaks.map(peak=>peak.power);
 for(let index=1;index<powers.length;index+=1)assert.ok(powers[index]<=powers[index-1],'rows must descend by computed power');
 // Equal powers keep the smaller bin index so the table stays deterministic.
 const tied=analyseSpectralPeaks(raw([0,1,1,0.25,0.25,0.0625],1),{peakCount:5});
 assert.deepEqual(tied.peaks.map(peak=>peak.bin),[1,2,3,4,5]);
 // A silent analysis claims no peak rows at all.
 const silent=analyseSpectralPeaks(spectrum(new Float64Array(512)),{peakCount:5});
 assert.equal(silent.status,'insufficient-signal-energy');
 assert.equal(silent.peakCount,0);
 assert.deepEqual(silent.peaks,[]);
 assert.match(silent.reason,/no measurable non-DC/);
 assert.equal(silent.peakFrequencyHz,null);
});

test('the bounded count accepts 1 to 20 rows and refuses everything else',()=>{
 const analysis=spectrum(tone(1000));
 assert.equal(analyseSpectralPeaks(analysis,{peakCount:1}).peakCount,1);
 assert.equal(analyseSpectralPeaks(analysis,{peakCount:20}).peakCount,20);
 // Fewer eligible bins than the requested rows still stay honest.
 const short=analyseSpectralPeaks(raw([0,1,0.5,0.25],1),{peakCount:20});
 assert.equal(short.peakCount,3,'only three non-DC bins above the residue threshold exist here');
 assert.ok(short.peaks.every(peak=>peak.power>1e-18));
 for(const count of [0,-1,21,2.5,NaN,Infinity,'5',null])assert.throws(()=>analyseSpectralPeaks(analysis,{peakCount:count}),/Peak count must be an integer from 1 to 20/);
});

test('invalid spectrum input is rejected without inventing rows',()=>{
 const analysis=spectrum(tone(1000));
 assert.throws(()=>analyseSpectralPeaks(null),/power spectrum/);
 assert.throws(()=>analyseSpectralPeaks({powers:Float64Array.from([0,0])}),/between 3 and 1025/);
 assert.throws(()=>analyseSpectralPeaks(raw([0,1,NaN])),/finite and nonnegative/);
 assert.throws(()=>analyseSpectralPeaks(raw([0,1,-1])),/finite and nonnegative/);
 assert.throws(()=>analyseSpectralPeaks({powers:Float64Array.from([0,1,0]),frequencyStepHz:0,bin:1}),/frequency-bin width/);
 assert.throws(()=>analyseSpectralPeaks({powers:Float64Array.from([0,1,0]),frequencyStepHz:100}),/peak bin metadata/);
});

test('the peak CSV serialises the ranked rows with plain newlines and a status-only fallback',()=>{
 const csv=serializeSpectralPeaksCsv(analyseSpectralPeaks(spectrum(tone(1000)),{peakCount:5}));
 const rows=csv.trimEnd().split('\n');
 assert.equal(rows.length,6);
 assert.match(rows[0],/^rank,bin,frequency_hz,power_normalized_adc_squared,normalized_power,relative_db,peak_bin,peak_frequency_hz,status$/);
 const rank1=rows[1].split(',');
 assert.deepEqual(rank1.slice(0,2),['1','32']);
 assert.equal(Number(rank1[2]),1000);
 assert.equal(Number(rank1[4]),1);
 assert.equal(Number(rank1[5]),0);
 assert.equal(rank1[6],'32');
 assert.match(csv,/\n$/,'the CSV ends with a plain newline');
 const silent=serializeSpectralPeaksCsv(analyseSpectralPeaks(spectrum(new Float64Array(512)),{peakCount:5}));
 assert.equal(silent.trimEnd().split('\n').length,1,'a status-only result emits exactly the header');
 const broken=spectrum(tone(1000));broken.frequencyStepHz=0;
 assert.throws(()=>serializeSpectralPeaksCsv(analyseSpectralPeaks(broken)),/frequency-bin width/);
});

test('actual page exposes the peak table controls and imports the bounded modules',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 for(const id of ['peak-panel','peak-count','peak-count-setting','peak-summary','peak-plot','peak-table','peak-note','export-peak-csv'])assert.match(html,new RegExp(`id="${id}"`),id);
 assert.match(html,/005-peaks\/peaks\.mjs/);
 assert.match(html,/005-peaks\/peaks-view\.mjs/);
 assert.match(html,/spectral-peaks\.csv/);
 assert.match(html,/spectralPeakTable/);
 assert.match(html,/PROTOTYPE 0\.10/,'the page header carries the 0.10 prototype marker');
 assert.match(html,/benchtrace\.prototype\.10/,'the JSON export uses the 0.10 schema');
});
