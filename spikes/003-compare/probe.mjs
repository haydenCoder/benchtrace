import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {parseWav,analyseChannel} from '../001-core/wave.mjs';
import {compareSpectra} from './compare.mjs';

// Deterministic software-test inputs, not recordings, microphones or RF
// measurements. The two files differ only in their synthesized tone.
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
const file1000=pcm16(Array.from({length:frames},(_,i)=>Math.round(.5*32767*Math.sin(2*Math.PI*1000*i/sampleRateHz))));
const file1500=pcm16(Array.from({length:frames},(_,i)=>Math.round(.5*32767*Math.sin(2*Math.PI*1500*i/sampleRateHz))));
const one=new URL('../../samples/spectral-compare-1000hz.wav',import.meta.url);
const two=new URL('../../samples/spectral-compare-1500hz.wav',import.meta.url);
await mkdir(new URL('../../docs/evidence/',import.meta.url),{recursive:true});
await writeFile(one,file1000);await writeFile(two,file1500);
const parsedOne=parseWav(await readFile(one)),parsedTwo=parseWav(await readFile(two));
const spectrumOne=analyseChannel(parsedOne,0).spectrum,spectrumTwo=analyseChannel(parsedTwo,0).spectrum;
const comparison=compareSpectra(spectrumOne,spectrumTwo);
const report={schema:'benchtrace.spectral-comparison-core.1',
 source:'Two deterministic synthetic PCM16 tones; no radio, microphone or recording evidence',
 files:['samples/spectral-compare-1000hz.wav','samples/spectral-compare-1500hz.wav'],
 prototype:'benchtrace.prototype.7',fileBytes:[parsedOne.fileBytes,parsedTwo.fileBytes],
 sampleRateHz,frameCount:parsedOne.frameCount,
 acceptedPeakHz:spectrumOne.frequencyHz,comparisonPeakHz:spectrumTwo.frequencyHz,
 maxPositiveDelta:comparison.maxPositiveDelta,maxNegativeDelta:comparison.maxNegativeDelta,
 binCount:comparison.binCount,status:comparison.status,
 limitations:'Per-bin relative-dB differences between two synthetic PCM spectra, each referenced to its own plotted maximum; not calibrated voltage, RF power, propagation or on-air evidence.'};
await writeFile(new URL('../../docs/evidence/spectral-comparison-core.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
