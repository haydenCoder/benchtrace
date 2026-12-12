import test from 'node:test';
import assert from 'node:assert/strict';
import * as wave from './wave.mjs';

function pcm16(samples,sampleRate=256,extraChunk=false){
 const blocks=[];
 const fmt=Buffer.alloc(24);fmt.write('fmt ',0);fmt.writeUInt32LE(16,4);fmt.writeUInt16LE(1,8);fmt.writeUInt16LE(1,10);fmt.writeUInt32LE(sampleRate,12);fmt.writeUInt32LE(sampleRate*2,16);fmt.writeUInt16LE(2,20);fmt.writeUInt16LE(16,22);blocks.push(fmt);
 if(extraChunk){blocks.push(Buffer.from([74,85,78,75,3,0,0,0,9,8,7,0]));}
 const sampleBytes=Buffer.alloc(samples.length*2);samples.forEach((v,i)=>sampleBytes.writeInt16LE(v,i*2));const data=Buffer.alloc(8+sampleBytes.length);data.write('data',0);data.writeUInt32LE(sampleBytes.length,4);sampleBytes.copy(data,8);blocks.push(data);
 const result=Buffer.concat([Buffer.from('RIFFxxxxWAVE'),...blocks]);result.writeUInt32LE(result.length-8,4);return result;
}

test('RIFF parsing handles extra chunks and preserves PCM16 values',()=>{
 const samples=[-32768,-1,0,32767];
 const out=wave.parseWav(pcm16(samples,8000,true));
 assert.equal(out.sampleRateHz,8000);assert.equal(out.frameCount,4);assert.equal(out.bitsPerSample,16);
 assert.deepEqual(Array.from(out.channels[0]),[-1,-1/32768,0,32767/32768]);
});

test('PCM8 converts the documented offset-binary representation',()=>{
 const b=pcm16([0]);b.writeUInt16LE(8,34);b.writeUInt16LE(1,32);b.writeUInt32LE(256,28);b.writeUInt16LE(1,20);b.writeUInt32LE(2,40);b[44]=0;b[45]=128;
 const out=wave.parseWav(b);assert.equal(out.frameCount,2);assert.deepEqual(Array.from(out.channels[0]),[-1,0]);
});

test('truncated chunks and non-PCM data are rejected clearly',()=>{
 assert.throws(()=>wave.parseWav(Uint8Array.of(1,2,3)),/RIFF|short|too small/i);
 const bad=pcm16([0]);bad.writeUInt16LE(3,20);assert.throws(()=>wave.parseWav(bad),/PCM|unsupported/i);
 const truncated=pcm16([0]);truncated.writeUInt32LE(200,truncated.length-4);assert.throws(()=>wave.parseWav(truncated),/truncated|outside|data chunk/i);
});

test('multiple channels remain separate rather than becoming fake mono',()=>{
 const b=pcm16([0,0,32767,-32768]);b.writeUInt16LE(2,22);b.writeUInt16LE(4,32);b.writeUInt32LE(256*4,28);
 const out=wave.parseWav(b);assert.equal(out.channels.length,2);assert.equal(out.frameCount,2);assert.equal(out.channels[0][1],32767/32768);assert.equal(out.channels[1][1],-1);
});

test('signal metrics are normalized RMS, mean and peak',()=>{
 const samples=Float64Array.from({length:256},(_,i)=>Math.sin(2*Math.PI*32*i/256));
 const m=wave.measureSamples(samples);assert.ok(Math.abs(m.mean)<1e-12);assert.ok(Math.abs(m.rms-Math.SQRT1_2)<1e-12);assert.ok(Math.abs(m.peak-1)<1e-12);
});

test('a known periodic signal lands in the correct Hann DFT frequency bin',()=>{
 const samples=Float64Array.from({length:512},(_,i)=>Math.sin(2*Math.PI*32*i/512));
 const result=wave.analyseSpectrum(samples,{sampleRateHz:512});
 assert.equal(result.bin,32);assert.equal(result.frequencyHz,32);assert.equal(result.analyzedCount,512);assert.equal(result.totalCount,512);assert.equal(result.powers.length,257);
});

test('spectrum rejects one-sample input rather than returning a false frequency bin',()=>{
 assert.throws(()=>wave.analyseSpectrum(Float64Array.of(1),{sampleRateHz:256}),/at least two|samples/i);
});

test('channel analysis keeps stereo measurements separate and validates channel choice',()=>{
 const bytes=pcm16([0,10000,0,-20000],512);bytes.writeUInt16LE(2,22);bytes.writeUInt16LE(4,32);bytes.writeUInt32LE(512*4,28);
 const parsed=wave.parseWav(bytes),left=wave.analyseChannel(parsed,0),right=wave.analyseChannel(parsed,1);
 assert.equal(left.channelIndex,0);assert.equal(right.channelIndex,1);
 assert.equal(left.measurements.peak,0);assert.ok(right.measurements.peak>0);
 assert.equal(left.sampleRateHz,512);assert.equal(right.sampleRateHz,512);
 assert.throws(()=>wave.analyseChannel(parsed,2),/channel index|available/i);
});
