import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseWav,measureSamples} from '../001-core/wave.mjs';
import {summarizeFileMetadata,serializeFileMetadataCsv} from './metadata.mjs';

function pcmBytes(channels,bitsPerSample,sampleRateHz){
 const frameCount=channels[0].length,count=channels.length,bytesPerSample=bitsPerSample/8;
 const bytes=Buffer.alloc(44+frameCount*bytesPerSample*count);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVE',8);
 bytes.write('fmt ',12);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(count,22);
 bytes.writeUInt32LE(sampleRateHz,24);bytes.writeUInt32LE(sampleRateHz*bytesPerSample*count,28);
 bytes.writeUInt16LE(bytesPerSample*count,32);bytes.writeUInt16LE(bitsPerSample,34);
 bytes.write('data',36);bytes.writeUInt32LE(frameCount*bytesPerSample*count,40);
 for(let frame=0;frame<frameCount;frame++)for(let channel=0;channel<count;channel++){
  const value=channels[channel][frame],at=44+(frame*count+channel)*bytesPerSample;
  if(bitsPerSample===8)bytes.writeUInt8(value,at);else bytes.writeInt16LE(value,at);
 }
 return bytes;
}
function accepted(){return parseWav(readFileSync(new URL('../../samples/spectral-compare-1000hz.wav',import.meta.url)));}

test('the accepted file reports bounded container, format and derived-duration metadata',()=>{
 const parsed=accepted(),metadata=summarizeFileMetadata(parsed,{channelIndex:0});
 assert.equal(metadata.model,'bounded-file-metadata-summary');
 assert.equal(metadata.status,'computed');
 assert.equal(metadata.containerBytes,1068,'the real RIFF container size in bytes');
 assert.equal(metadata.sampleRateHz,16000);
 assert.equal(metadata.bitsPerSample,16);
 assert.equal(metadata.channelCount,1);
 assert.equal(metadata.channelLayout,'mono');
 assert.equal(metadata.totalFrames,512);
 assert.equal(metadata.durationSeconds,512/16000,'duration is frame count divided by the sample rate');
 assert.equal(metadata.durationIsSampleRateArithmetic,true);
 assert.equal(metadata.selectedChannelIndex,0);
 assert.equal(metadata.selectedChannelNumber,1);
 // The peak value reuses measureSamples on the already-parsed channel.
 const measurements=measureSamples(parsed.channels[0]);
 assert.equal(metadata.peakSampleValue,measurements.peak);
 assert.equal(typeof metadata.peakSampleFrameIndex,'number');
 assert.ok(Number.isInteger(metadata.peakSampleFrameIndex)&&metadata.peakSampleFrameIndex>=0&&metadata.peakSampleFrameIndex<512);
 assert.equal(metadata.requiresCalibrationForElectricalUnits,true);
 assert.ok(metadata.limitations.includes('sample-rate arithmetic, not measured time'));
 assert.ok(metadata.limitations.includes('RF, radio reception, calibrated voltage, microphone capture, on-air timing or hardware behavior'));
});

test('stereo and 8-bit inputs get honest layout labels and normalized peak values',()=>{
 const left=Array.from({length:64},(_,i)=>i<32?16000:8000);
 const right=Array.from({length:64},()=>-4000);
 const stereo=summarizeFileMetadata(parseWav(pcmBytes([left,right],16,8000)),{channelIndex:1});
 assert.equal(stereo.channelCount,2);
 assert.equal(stereo.channelLayout,'stereo left-right');
 assert.equal(stereo.totalFrames,64);
 assert.equal(stereo.durationSeconds,64/8000);
 assert.equal(stereo.selectedChannelNumber,2);
 assert.equal(stereo.peakSampleValue,Math.abs(-4000/32768),'the right-channel peak magnitude is full-scale relative');
 assert.equal(stereo.peakSampleFrameIndex,0);
 const unsigned=Array.from({length:32},(_,i)=>i===4?255:128);
 const eightBit=summarizeFileMetadata(parseWav(pcmBytes([unsigned],8,4000)),{channelIndex:0});
 assert.equal(eightBit.bitsPerSample,8);
 assert.equal(eightBit.peakSampleValue,(255-128)/128,'8-bit unsigned samples normalize the same way the parser does');
 assert.equal(eightBit.peakSampleFrameIndex,4);
});

test('the peak sample frame index is the first maximum frame and survives ties',()=>{
 const samples=Array.from({length:32},()=>100);
 samples[10]=32000;
 const single=summarizeFileMetadata(parseWav(pcmBytes([samples],16,16000)),{channelIndex:0});
 assert.equal(single.peakSampleFrameIndex,10);
 const tied=Array.from({length:32},()=>100);tied[3]=32000;tied[17]=32000;
 const both=summarizeFileMetadata(parseWav(pcmBytes([tied],16,16000)),{channelIndex:0});
 assert.equal(both.peakSampleFrameIndex,3,'equal peaks keep the first frame index so the result is deterministic');
 const silent=summarizeFileMetadata(parseWav(pcmBytes([Array.from({length:32},()=>0)],16,16000)),{channelIndex:0});
 assert.equal(silent.peakSampleValue,0);
 assert.equal(silent.peakSampleFrameIndex,0,'a zero-peak file reports frame 0 rather than an invented index');
});

test('invalid parsed input is rejected without disturbing the previously accepted summary',()=>{
 const parsed=accepted(),metadata=summarizeFileMetadata(parsed,{channelIndex:0});
 assert.throws(()=>summarizeFileMetadata(null),/parsed PCM WAV/);
 assert.throws(()=>summarizeFileMetadata({}),/parsed PCM WAV/);
 assert.throws(()=>summarizeFileMetadata({...parsed,fileBytes:0}),/container bytes/);
 assert.throws(()=>summarizeFileMetadata({...parsed,sampleRateHz:0}),/positive sample rate/);
 assert.throws(()=>summarizeFileMetadata({...parsed,bitsPerSample:24}),/8-bit and 16-bit/);
 assert.throws(()=>summarizeFileMetadata({...parsed,frameCount:511}),/frame counts/);
 assert.throws(()=>summarizeFileMetadata(parsed,{channelIndex:5}),/available channel/);
 assert.throws(()=>summarizeFileMetadata(parsed,{}),/available channel/);
 // A fresh valid call recomputes; the browser layer retains the accepted object.
 assert.equal(summarizeFileMetadata(parsed,{channelIndex:0}).containerBytes,metadata.containerBytes);
});

test('the metadata CSV serialises one summary row with plain newlines and validated fields',()=>{
 const csv=serializeFileMetadataCsv(summarizeFileMetadata(accepted(),{channelIndex:0}));
 const rows=csv.trimEnd().split('\n');
 assert.equal(rows.length,2,'exactly the header plus one summary row');
 assert.match(rows[0],/^model,container_bytes,sample_rate_hz,bits_per_sample,channel_count,channel_layout,total_frames,duration_seconds_from_sample_rate,selected_channel_number,peak_sample_value,peak_sample_frame_index,status$/);
 const values=rows[1].split(',');
 assert.equal(values[0],'bounded-file-metadata-summary');
 assert.equal(Number(values[1]),1068);
 assert.equal(Number(values[2]),16000);
 assert.equal(Number(values[3]),16);
 assert.equal(Number(values[4]),1);
 assert.equal(values[5],'mono');
 assert.equal(Number(values[6]),512);
 assert.equal(Number(values[7]),512/16000);
 assert.equal(Number(values[9]),measureSamples(accepted().channels[0]).peak);
 assert.match(csv,/\n$/,'the CSV ends with a plain newline');
 assert.throws(()=>serializeFileMetadataCsv(null),/bounded calculated file metadata/);
 assert.throws(()=>serializeFileMetadataCsv({...summarizeFileMetadata(accepted(),{channelIndex:0}),model:'wrong'}),/bounded calculated file metadata/);
 assert.throws(()=>serializeFileMetadataCsv({...summarizeFileMetadata(accepted(),{channelIndex:0}),durationSeconds:-1}),/nonnegative/);
});
