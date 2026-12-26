import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {parseWav,analyseChannel} from '../001-core/wave.mjs';
import {compareSpectra} from '../003-compare/compare.mjs';
import {compareMultipleSpectra,serializeMultiComparisonCsv} from '../004-multi/multi.mjs';

// Deterministic software-test inputs, not recordings, microphones or RF
// measurements. The four files differ only in their synthesized tone.
const frames=512,sampleRateHz=16000;
function pcm16(samples){
 const bytes=Buffer.alloc(44+frames*2);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVE',8);
 bytes.write('fmt ',12);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
 bytes.writeUInt32LE(sampleRateHz,24);bytes.writeUInt32LE(sampleRateHz*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
 bytes.write('data',36);bytes.writeUInt32LE(frames*2,40);
 samples.forEach((value,index)=>bytes.writeInt16LE(value,44+index*2));
 return bytes;
}
function tone(frequencyHz){return Array.from({length:frames},(_,i)=>Math.round(.5*32767*Math.sin(2*Math.PI*frequencyHz*i/sampleRateHz)));}
const names={1000:'spectral-compare-1000hz.wav',1500:'spectral-compare-1500hz.wav',1250:'spectral-compare-1250hz.wav',500:'spectral-compare-500hz.wav'};
await mkdir(new URL('../../docs/evidence/',import.meta.url),{recursive:true});
const parsed={};
for(const [frequencyHz,name] of Object.entries(names)){
 const file=new URL('../../samples/'+name,import.meta.url);
 await writeFile(file,pcm16(tone(Number(frequencyHz))));
 parsed[name]=parseWav(await readFile(file));
}
const spectrumOf=name=>analyseChannel(parsed[name],0).spectrum;
const accepted=spectrumOf(names[1000]);
const pairs=[names[1500],names[1250],names[500]].map(name=>compareSpectra(accepted,spectrumOf(name)));
const multi=compareMultipleSpectra(accepted,pairs);
multi.comparisons.forEach((row,index)=>{row.comparisonFileName=[names[1500],names[1250],names[500]][index];});
const report={schema:'benchtrace.multi-comparison-core.1',
 source:'Four deterministic synthetic PCM16 tones; no radio, microphone or recording evidence',
 files:Object.values(names),
 prototype:'benchtrace.prototype.10',sampleRateHz,frameCount:parsed[names[1000]].frameCount,
 acceptedPeakHz:accepted.frequencyHz,
 comparisons:multi.comparisons.map(row=>({comparisonIndex:row.comparisonIndex,comparisonFileName:row.comparisonFileName,status:row.status,comparisonPeakHz:row.pair.comparisonPeakHz,worstBin:row.worstBin,worstFrequencyHz:row.worstFrequencyHz,worstMagnitudeDb:row.worstMagnitudeDb,worstSign:row.worstSign})),
 csvBytes:Buffer.byteLength(serializeMultiComparisonCsv(multi)),
 limitations:'Per-bin relative-dB differences against each of up to four comparison files, each referenced to its own plotted maximum; not calibrated voltage, RF power, propagation, interference or on-air evidence.'};
await writeFile(new URL('../../docs/evidence/multi-comparison-core.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
