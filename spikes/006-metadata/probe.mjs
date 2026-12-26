import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {parseWav,measureSamples} from '../001-core/wave.mjs';
import {summarizeFileMetadata,serializeFileMetadataCsv} from './metadata.mjs';

// Deterministic software-test input, not a recording, microphone or RF
// measurement. The bundled single-tone fixture is the same one the peak table
// uses, so the metadata describes a known bounded synthetic PCM file.
const file=new URL('../../samples/spectral-compare-1000hz.wav',import.meta.url);
const parsed=parseWav(await readFile(file));
const metadata=summarizeFileMetadata(parsed,{channelIndex:0});
const csv=serializeFileMetadataCsv(metadata);
await mkdir(new URL('../../docs/evidence/',import.meta.url),{recursive:true});
const report={schema:'benchtrace.file-metadata-core.1',
 source:'Synthetic single-tone PCM16; no radio, microphone or recording evidence',
 file:'samples/spectral-compare-1000hz.wav',prototype:'benchtrace.prototype.11',
 fileBytes:parsed.fileBytes,channels:parsed.channels.length,sampleRateHz:parsed.sampleRateHz,
 bitsPerSample:parsed.bitsPerSample,channelLayout:metadata.channelLayout,
 frameCount:parsed.frameCount,durationSeconds:metadata.durationSeconds,
 selectedChannelNumber:metadata.selectedChannelNumber,
 peakSampleValue:metadata.peakSampleValue,peakSampleFrameIndex:metadata.peakSampleFrameIndex,
 peakSampleValueFromMeasureSamples:measureSamples(parsed.channels[0]).peak,
 csvHeader:csv.split('\n')[0],csvRows:csv.trimEnd().split('\n').length,
 limitations:'Container bytes, format fields, frame count and the selected channel peak are read from the accepted parsed WAV; duration is frame count divided by the file sample rate (sample-rate arithmetic, not measured time). Synthetic PCM analysis only: no RF, radio reception, calibrated voltage, microphone capture, on-air timing or hardware behavior is claimed anywhere in this feature.'};
await writeFile(new URL('../../docs/evidence/file-metadata-core.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
