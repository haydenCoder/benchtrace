// Bounded presentation of the file metadata summary. Every value is a parsed
// PCM field or sample-rate arithmetic; this view claims no RF, calibration,
// microphone capture, radio reception, on-air timing or hardware behavior,
// and the duration is always labelled as derived, never measured.
function element(doc,tag,text) {
 const node=doc.createElement(tag);
 if(text!==undefined)node.textContent=String(text);
 return node;
}
function metric(doc,root,name,value){
 const group=element(doc,'div');group.className='measurement';
 group.appendChild(element(doc,'dt',name));group.appendChild(element(doc,'dd',value));root.appendChild(group);
}

// Ordinary-HTML labelled rows, one .measurement card per bounded field, so the
// same DOM stays readable at 390 px without clipping a wide grid.
export function renderFileMetadata(doc,metadata,options={}){
 if(!metadata||metadata.model!=='bounded-file-metadata-summary') throw new TypeError('A bounded calculated file metadata summary is required.');
 if(!Number.isInteger(metadata.containerBytes)||metadata.containerBytes<12) throw new RangeError('The metadata summary must carry bounded container bytes.');
 if(!Number.isFinite(metadata.sampleRateHz)||metadata.sampleRateHz<=0) throw new RangeError('The metadata summary must carry a positive sample rate.');
 if(metadata.bitsPerSample!==8&&metadata.bitsPerSample!==16) throw new TypeError('The metadata summary must carry 8-bit or 16-bit integer PCM depth.');
 if(metadata.channelLayout!=='mono'&&metadata.channelLayout!=='stereo left-right') throw new TypeError('The metadata summary must carry the bounded mono or stereo layout label.');
 if(!Number.isFinite(metadata.durationSeconds)||metadata.durationSeconds<0) throw new RangeError('The metadata summary must carry a finite nonnegative derived duration.');
 const $=id=>doc.getElementById(id),summary=$('metadata-summary');
 summary.replaceChildren();
 const milliseconds=metadata.durationSeconds*1000;
 const peakValue=Number.isInteger(metadata.peakSampleValue)?String(metadata.peakSampleValue):metadata.peakSampleValue.toFixed(8);
 const rows=[
  ['Container size',`${metadata.containerBytes.toLocaleString()} bytes`],
  ['Sample rate',`${metadata.sampleRateHz.toLocaleString()} Hz`],
  ['Bit depth',`${metadata.bitsPerSample}-bit integer PCM`],
  ['Channel count',String(metadata.channelCount)],
  ['Channel layout',metadata.channelLayout],
  ['Total frames',`${metadata.totalFrames.toLocaleString()} frames`],
  ['Derived duration from sample rate',`${milliseconds.toFixed(4)} ms from the ${metadata.sampleRateHz} Hz sample rate`],
  ['Selected channel',`Channel ${metadata.selectedChannelNumber} (${metadata.selectedChannelNumber===1?'left':'right'})`],
  ['Peak sample value',peakValue],
  ['Peak sample frame index',`Frame ${metadata.peakSampleFrameIndex} (zero-based, first frame at the peak)`],
 ];
 for(const [label,value] of rows)metric(doc,summary,label,value);
 $('metadata-note').textContent=`Container bytes, format fields, frame count and the selected-channel peak are read from the accepted parsed WAV; the duration is frame count divided by the file sample rate (sample-rate arithmetic, not measured time). Synthetic PCM analysis only: no RF, radio reception, calibrated voltage, microphone capture, on-air timing or hardware behavior is claimed anywhere in this feature.`;
 $('export-metadata-csv').disabled=false;
 $('metadata-panel').hidden=false;
}

// The page imports the bounded CSV serializer alongside the view, mirroring
// the 0.5/0.8/0.10 exporter shape.
export {serializeFileMetadataCsv} from './metadata.mjs';
