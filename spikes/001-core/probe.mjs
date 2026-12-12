import {mkdir,writeFile} from 'node:fs/promises';
import {parseWav,analyseChannel,compareChannels} from './wave.mjs';

// Deterministic software-test inputs, not recordings, microphones or RF measurements.
const frames=512,sampleRate=16000;
function pcm16(channels){
 const count=channels.length,bytes=Buffer.alloc(44+frames*2*count);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVE',8);
 bytes.write('fmt ',12);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(count,22);
 bytes.writeUInt32LE(sampleRate,24);bytes.writeUInt32LE(sampleRate*2*count,28);bytes.writeUInt16LE(2*count,32);bytes.writeUInt16LE(16,34);
 bytes.write('data',36);bytes.writeUInt32LE(frames*2*count,40);
 for(let channel=0;channel<count;channel++)for(let frame=0;frame<frames;frame++)bytes.writeInt16LE(channels[channel][frame],44+(frame*count+channel)*2);
 return bytes;
}
const mono=pcm16([Array.from({length:frames},(_,i)=>Math.round(.7*Math.sin(2*Math.PI*32*i/frames)*32767))]);
const delayed=pcm16([
 Array.from({length:frames},(_,i)=>Math.round(.7*Math.sin(2*Math.PI*32*i/frames)*32767)),
 Array.from({length:frames},(_,i)=>Math.round(.35*Math.sin(2*Math.PI*32*(i-3)/frames)*32767))
]);
const stereo=pcm16([
 Array.from({length:frames},(_,i)=>Math.round(.7*Math.sin(2*Math.PI*32*i/frames)*32767)),
 Array.from({length:frames},(_,i)=>Math.round(.4*Math.sin(2*Math.PI*16*i/frames)*32767))
]);
for(const [name,bytes] of [['synthetic-pcm16.wav',mono],['stereo-two-tone.wav',stereo],['stereo-delayed.wav',delayed]]){
 const url=new URL('../../samples/'+name,import.meta.url);await mkdir(new URL('./',url),{recursive:true});await writeFile(url,bytes);
}
for(const [name,bytes] of [['mono',mono],['stereo',stereo]]){
 const parsed=parseWav(bytes);
 const results=parsed.channels.map((_,index)=>{const result=analyseChannel(parsed,index);return {channel:index+1,rms:result.measurements.rms,peakBinHz:result.spectrum.frequencyHz,bin:result.spectrum.bin};});
 console.log(JSON.stringify({source:`deterministic synthetic ${name}, not recorded RF`,bytes:bytes.length,channels:results},null,2));
}

const delayedParsed=parseWav(delayed),alignment=compareChannels(delayedParsed);
console.log(JSON.stringify({source:'synthetic stereo with known sample-index shift; no acoustic measurement',frameCount:delayedParsed.frameCount,sampleRateHz:delayedParsed.sampleRateHz,lagSamples:alignment.lagSamples,lagSeconds:alignment.lagSeconds,correlation:alignment.correlation,overlapCount:alignment.overlapCount,analysedSamples:alignment.analysedSamples},null,2));
