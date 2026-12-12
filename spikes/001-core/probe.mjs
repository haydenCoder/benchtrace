import {mkdir,writeFile} from 'node:fs/promises';
import {parseWav,measureSamples,analyseSpectrum} from './wave.mjs';

// Deterministic software-test input, not a recording, microphone or RF measurement.
const frames=512,sampleRate=16000;
const bytes=Buffer.alloc(44+frames*2);
bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVE',8);
bytes.write('fmt ',12);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
bytes.writeUInt32LE(sampleRate,24);bytes.writeUInt32LE(sampleRate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
bytes.write('data',36);bytes.writeUInt32LE(frames*2,40);
for(let frame=0;frame<frames;frame++){
 const sample=Math.round(0.7*Math.sin(2*Math.PI*32*frame/frames)*32767);
 bytes.writeInt16LE(sample,44+frame*2);
}
const url=new URL('../../samples/synthetic-pcm16.wav',import.meta.url);
await mkdir(new URL('./',url),{recursive:true});
await writeFile(url,bytes);
const parsed=parseWav(bytes);
console.log(JSON.stringify({source:'deterministic synthetic 1000 Hz test tone, not recorded RF',fileBytes:bytes.length,...measureSamples(parsed.channels[0]),spectrum:analyseSpectrum(parsed.channels[0],{sampleRateHz:parsed.sampleRateHz}).frequencyHz,analysisBin:analyseSpectrum(parsed.channels[0],{sampleRateHz:parsed.sampleRateHz}).bin},null,2));
