function validateAnalysis(analysis) {
 if(!analysis||!Array.isArray(analysis.windows)||analysis.windows.length<1||analysis.windows.length>64)throw new TypeError('A nonempty bounded temporal-window analysis is required.');
 if(analysis.windows.length!==analysis.windowCount)throw new RangeError('Temporal window-count metadata is inconsistent.');
 if(!Number.isFinite(analysis.sampleRateHz)||analysis.sampleRateHz<=0)throw new RangeError('A positive source sample rate is required.');
 if(!Number.isInteger(analysis.fftSize)||analysis.fftSize<16||analysis.fftSize>2048||(analysis.fftSize&(analysis.fftSize-1))!==0)throw new RangeError('FFT size must be a supported power of two.');
 if(!Number.isInteger(analysis.totalFrameCount)||analysis.totalFrameCount<1||typeof analysis.completeInputCoverage!=='boolean')throw new TypeError('Actual source-frame count and coverage are required.');
 return analysis.windows.map((window,index)=>{
  if(!window||!Number.isInteger(window.index)||window.index!==index)throw new RangeError('Window indices must be source ordered.');
  if(!Number.isInteger(window.startFrame)||window.startFrame<0||!Number.isInteger(window.actualSampleCount)||window.actualSampleCount<1||window.actualSampleCount>analysis.fftSize)throw new RangeError('Every window requires valid actual PCM frame bounds.');
  if(!Number.isInteger(window.endFrameExclusive)||window.endFrameExclusive-window.startFrame!==window.actualSampleCount||window.endFrameExclusive>analysis.totalFrameCount)throw new RangeError('Window boundaries must match real source samples.');
  if(window.paddedSampleCount!==analysis.fftSize-window.actualSampleCount||!window.measurements||!Number.isFinite(window.measurements.rms)||window.measurements.rms<0)throw new RangeError('Measured RMS and zero-padding metadata must be valid.');
  return {index,startFrame:window.startFrame,endFrameExclusive:window.endFrameExclusive,startTimeSeconds:window.startFrame/analysis.sampleRateHz,endTimeSeconds:window.endFrameExclusive/analysis.sampleRateHz,actualSampleCount:window.actualSampleCount,paddedSampleCount:window.paddedSampleCount,measuredRms:window.measurements.rms};
 });
}

export function analyseActivityWindows(analysis,{thresholdRatio=0.2}={}) {
 if(!Number.isFinite(thresholdRatio)||thresholdRatio<=0||thresholdRatio>1)throw new RangeError('Relative RMS threshold must be a finite ratio greater than 0 and at most 1.');
 const records=validateAnalysis(analysis).sort((a,b)=>a.startFrame-b.startFrame);
 const maximumRms=Math.max(...records.map(row=>row.measuredRms));
 if(!Number.isFinite(maximumRms))throw new RangeError('Maximum measured RMS must remain finite.');
 const thresholdRms=maximumRms*thresholdRatio;
 const rows=records.map(row=>({...row,thresholdRms,active:maximumRms>0&&row.measuredRms>=thresholdRms,paddedWindow:row.paddedSampleCount>0}));
 const ranges=[];
 for(const row of rows.filter(row=>row.active)){
  const previous=ranges.at(-1);
  if(previous&&row.startFrame<=previous.endFrameExclusive){
   previous.endFrameExclusive=Math.max(previous.endFrameExclusive,row.endFrameExclusive);
   previous.windowIndices.push(row.index);
   previous.paddedWindowCount+=Number(row.paddedWindow);
   previous.containsPaddedWindow=previous.paddedWindowCount>0;
   previous.actualSampleCount=previous.endFrameExclusive-previous.startFrame;
   previous.endTimeSeconds=previous.endFrameExclusive/analysis.sampleRateHz;
   previous.durationSeconds=previous.actualSampleCount/analysis.sampleRateHz;
  }else{
   const samples=row.actualSampleCount;
   ranges.push({rangeIndex:ranges.length,startFrame:row.startFrame,endFrameExclusive:row.endFrameExclusive,startTimeSeconds:row.startTimeSeconds,endTimeSeconds:row.endTimeSeconds,actualSampleCount:samples,durationSeconds:samples/analysis.sampleRateHz,windowIndices:[row.index],paddedWindowCount:Number(row.paddedWindow),containsPaddedWindow:row.paddedWindow});
  }
 }
 const activeSourceFrameCount=ranges.reduce((sum,range)=>sum+range.actualSampleCount,0);
 const activeWindowSampleCount=rows.filter(row=>row.active).reduce((sum,row)=>sum+row.actualSampleCount,0);
 const intervalLengthsSourceFrames=ranges.map(range=>range.actualSampleCount);
 const shortestIntervalSourceFrames=intervalLengthsSourceFrames.length?Math.min(...intervalLengthsSourceFrames):0;
 const longestIntervalSourceFrames=intervalLengthsSourceFrames.length?Math.max(...intervalLengthsSourceFrames):0;
 const meanIntervalSourceFrames=intervalLengthsSourceFrames.length?activeSourceFrameCount/ranges.length:0;
 const intervalStatistics={model:'bounded-interval-statistics',status:maximumRms===0?'zero-energy-input':'computed',
  intervalCount:ranges.length,activeSourceFrameCount,activeDurationSeconds:activeSourceFrameCount/analysis.sampleRateHz,
  intervalLengthsSourceFrames,shortestIntervalSourceFrames,longestIntervalSourceFrames,meanIntervalSourceFrames,
  shortestIntervalSeconds:shortestIntervalSourceFrames/analysis.sampleRateHz,
  longestIntervalSeconds:longestIntervalSourceFrames/analysis.sampleRateHz,
  meanIntervalSeconds:meanIntervalSourceFrames/analysis.sampleRateHz,
  sampleRateHz:analysis.sampleRateHz,thresholdRatio,
  limitations:'Interval count, distinct source frames and length summaries are computed from the merged active ranges; every duration is source-frame count divided by the file sample rate (sample-rate arithmetic, not wall-clock timing) and is not a calibrated, microphone, keying or on-air measurement.'};
 return {model:'relative-rms-activity-ranges',status:maximumRms===0?'zero-energy-input':'computed',
  sampleRateHz:analysis.sampleRateHz,fftSize:analysis.fftSize,totalFrameCount:analysis.totalFrameCount,completeInputCoverage:analysis.completeInputCoverage,
  thresholdRatio,thresholdRms,maximumRms,windowCount:rows.length,
  activeWindowCount:rows.filter(row=>row.active).length,activeSourceFrameCount,activeDurationSeconds:activeSourceFrameCount/analysis.sampleRateHz,activeWindowSampleCount,
  intervalStatistics,intervalsSampleRateArithmetic:true,
  ranges,rows,comparison:'measured actual-sample RMS >= thresholdRatio × maximum actual-sample RMS; durations are source-frame intervals divided by source sample rate',
  requiresCalibrationForElectricalUnits:true,
  limitations:'Window-level RMS above a sample-derived relative threshold. It is not a calibrated keying event, absolute signal-level, exact slope transition, device-timestamp, on-air, RF or timing measurement. Overlapping active-window intervals are merged to avoid double-counting source frames; zero-padded samples are not RMS inputs.'
 };
}
