import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {parseWav,analyseChannel} from '../001-core/wave.mjs';
import {analyseSpectralPeaks,serializeSpectralPeaksCsv} from './peaks.mjs';

// Deterministic software-test input, not a recording, microphone or RF
// measurement. The tone matches the bundled two-tone comparison fixture.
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
const tone=Array.from({length:frames},(_,i)=>Math.round(.5*32767*Math.sin(2*Math.PI*1000*i/sampleRateHz)));
await mkdir(new URL('../../docs/evidence/',import.meta.url),{recursive:true});
const file=new URL('../../samples/spectral-compare-1000hz.wav',import.meta.url);
await writeFile(file,pcm16(tone));
const parsed=parseWav(await readFile(file));
const spectrum=analyseChannel(parsed,0).spectrum;
const peaks=analyseSpectralPeaks(spectrum,{peakCount:5});
const csv=serializeSpectralPeaksCsv(peaks);
const report={schema:'benchtrace.spectral-peaks-core.1',
 source:'Synthetic single-tone PCM16; no radio, microphone or recording evidence',
 file:'samples/spectral-compare-1000hz.wav',prototype:'benchtrace.prototype.10',
 fileBytes:parsed.fileBytes,channels:parsed.channels.length,sampleRateHz,frameCount:parsed.frameCount,
 peakBin:spectrum.bin,peakFrequencyHz:spectrum.frequencyHz,
 requestedPeakCount:peaks.requestedPeakCount,peakCount:peaks.peakCount,
 peaks:peaks.peaks.map(peak=>({rank:peak.rank,bin:peak.bin,frequencyHz:peak.frequencyHz,power:peak.power,normalizedPower:peak.normalizedPower,relativeDb:peak.relativeDb})),
 csvHeader:csv.split('\n')[0],csvRows:csv.trimEnd().split('\n').length,
 limitations:'Per-bin normalized power and relative dB from the accepted synthetic PCM spectrum; not calibrated voltage, RF power, radio reception, microphone capture or on-air evidence.'};
await writeFile(new URL('../../docs/evidence/spectral-peaks-core.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
