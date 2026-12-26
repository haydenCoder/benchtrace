// Bounded file metadata summary for the already-accepted parsed WAV. Every
// value is read from the existing parseWav result or is sample arithmetic on
// the parsed channels; nothing here measures RF, radio reception, calibrated
// voltage, microphone capture, on-air timing or hardware behavior, and the
// duration is always frame count divided by sample rate, never measured time.
const MIN_SAMPLE_RATE=1,MAX_SAMPLE_RATE=384000;

function asAcceptedParsed(parsed){
 if(!parsed||!Array.isArray(parsed.channels)||parsed.channels.length<1||!parsed.channels.every(channel=>channel&&Number.isInteger(channel.length)&&channel.length>0)) throw new TypeError('A parsed PCM WAV with separated nonempty channels is required.');
 if(!Number.isInteger(parsed.frameCount)||parsed.frameCount<1) throw new TypeError('The parsed WAV must report a bounded positive integer frame count.');
 if(!parsed.channels.every(channel=>channel.length===parsed.frameCount)) throw new TypeError('Separated channel frame counts must all match the reported frame count.');
 if(!Number.isInteger(parsed.fileBytes)||parsed.fileBytes<12) throw new RangeError('The parsed WAV must carry its real container bytes.');
 if(!Number.isFinite(parsed.sampleRateHz)||parsed.sampleRateHz<MIN_SAMPLE_RATE||parsed.sampleRateHz>MAX_SAMPLE_RATE) throw new RangeError('A positive sample rate within the bounded 1 Hz to 384 kHz profile is required.');
 if(parsed.bitsPerSample!==8&&parsed.bitsPerSample!==16) throw new TypeError('Only 8-bit and 16-bit integer PCM metadata is supported in this profile.');
 return parsed;
}

function asChannelIndex(parsed,value){
 if(!Number.isInteger(value)||value<0||value>=parsed.channels.length) throw new RangeError('The channel index must identify an available channel.');
 return value;
}

// The peak sample value is the existing full-scale-relative magnitude of the
// selected channel; the index is the first frame that reaches it, so ties are
// deterministic and the value never becomes a calibrated voltage.
function peakOfChannel(samples){
 let index=0,value=Math.abs(samples[0]);
 for(let frame=1;frame<samples.length;frame+=1){
  const magnitude=Math.abs(samples[frame]);
  if(magnitude>value){value=magnitude;index=frame;}
 }
 return {peakSampleValue:value,peakSampleFrameIndex:index};
}

export function summarizeFileMetadata(parsed,{channelIndex}={}){
 const accepted=asAcceptedParsed(parsed);
 const selected=asChannelIndex(accepted,channelIndex);
 const samples=accepted.channels[selected];
 const peak=peakOfChannel(samples);
 const durationSeconds=accepted.frameCount/accepted.sampleRateHz;
 return {model:'bounded-file-metadata-summary',status:'computed',
  containerBytes:accepted.fileBytes,sampleRateHz:accepted.sampleRateHz,
  bitsPerSample:accepted.bitsPerSample,channelCount:accepted.channels.length,
  channelLayout:accepted.channels.length===1?'mono':'stereo left-right',
  totalFrames:accepted.frameCount,durationSeconds,
  durationIsSampleRateArithmetic:true,selectedChannelIndex:selected,
  selectedChannelNumber:selected+1,...peak,
  requiresCalibrationForElectricalUnits:true,
  limitations:'Container bytes, format fields, frame count and the selected channel peak are read from the accepted parsed WAV; duration is frame count divided by the file sample rate (sample-rate arithmetic, not measured time). Synthetic PCM analysis only: no RF, radio reception, calibrated voltage, microphone capture, on-air timing or hardware behavior is claimed anywhere in this feature.'};
}

// Real CSV download: exactly the header plus one summary row, plain LF
// newlines like the other bounded exporters.
export function serializeFileMetadataCsv(metadata){
 if(!metadata||metadata.model!=='bounded-file-metadata-summary') throw new TypeError('A bounded calculated file metadata summary is required.');
 if(!Number.isInteger(metadata.containerBytes)||metadata.containerBytes<12) throw new RangeError('CSV metadata requires bounded container bytes.');
 if(!Number.isFinite(metadata.sampleRateHz)||metadata.sampleRateHz<=0) throw new RangeError('CSV metadata requires a positive sample rate.');
 if(metadata.bitsPerSample!==8&&metadata.bitsPerSample!==16) throw new TypeError('CSV metadata requires 8-bit or 16-bit integer PCM depth.');
 if(!Number.isInteger(metadata.channelCount)||metadata.channelCount<1||metadata.channelCount>2) throw new RangeError('CSV metadata requires a bounded channel count.');
 if(metadata.channelLayout!=='mono'&&metadata.channelLayout!=='stereo left-right') throw new TypeError('CSV metadata requires the bounded mono or stereo layout label.');
 if(!Number.isInteger(metadata.totalFrames)||metadata.totalFrames<1) throw new RangeError('CSV metadata requires a positive integer total frame count.');
 if(!Number.isFinite(metadata.durationSeconds)||metadata.durationSeconds<0) throw new RangeError('CSV metadata requires a finite nonnegative duration.');
 if(!Number.isInteger(metadata.selectedChannelNumber)||metadata.selectedChannelNumber<1) throw new RangeError('CSV metadata requires a bounded selected channel number.');
 if(!Number.isFinite(metadata.peakSampleValue)||metadata.peakSampleValue<0) throw new RangeError('CSV metadata requires a finite nonnegative peak sample value.');
 if(!Number.isInteger(metadata.peakSampleFrameIndex)||metadata.peakSampleFrameIndex<0||metadata.peakSampleFrameIndex>=metadata.totalFrames) throw new RangeError('CSV metadata requires the peak frame index inside the total frame count.');
 const fields=['model','container_bytes','sample_rate_hz','bits_per_sample','channel_count','channel_layout','total_frames','duration_seconds_from_sample_rate','selected_channel_number','peak_sample_value','peak_sample_frame_index','status'];
 const row=[metadata.model,metadata.containerBytes,metadata.sampleRateHz,metadata.bitsPerSample,metadata.channelCount,metadata.channelLayout,metadata.totalFrames,metadata.durationSeconds,metadata.selectedChannelNumber,metadata.peakSampleValue,metadata.peakSampleFrameIndex,metadata.status];
 return [fields.join(','),row.map(value=>String(value)).join(',')].join('\n')+'\n';
}
