const SVG_NS='http://www.w3.org/2000/svg';
function element(doc,tag,text) {
 const node=doc.createElement(tag);
 if(text!==undefined)node.textContent=String(text);
 return node;
}
function svgElement(doc,tag,text) {
 const node=doc.createElementNS(SVG_NS,tag);
 if(text!==undefined)node.textContent=String(text);
 return node;
}
function attribute(node,values){for(const [key,value] of Object.entries(values))node.setAttribute(key,String(value));return node;}
function metric(doc,root,name,value){
 const group=element(doc,'div');group.className='measurement';
 group.appendChild(element(doc,'dt',name));group.appendChild(element(doc,'dd',value));root.appendChild(group);
}
export function createActivityLayoutController({window,column,render}){
 let frame=null,lastCompact=null;
 const update=force=>{
  const width=column.getBoundingClientRect().width;
  if(!Number.isFinite(width)||width<=0)return;
  const compact=width<550;
  if(!force&&compact===lastCompact)return;
  lastCompact=compact;
  render(compact);
 };
 const schedule=()=>{
  if(frame!==null)return;
  frame=window.requestAnimationFrame(()=>{frame=null;update(false);});
 };
 if(typeof window.ResizeObserver==='function'){
  const observer=new window.ResizeObserver(schedule);
  observer.observe(column);
 }else window.addEventListener('resize',schedule);
 return {refresh(){update(true);}};
}

export function renderActivity(document,analysis,options={}){
 if(!analysis||!Array.isArray(analysis.rows)||!Array.isArray(analysis.ranges)||!Number.isFinite(analysis.sampleRateHz)||analysis.sampleRateHz<=0)throw new TypeError('A calculated bounded RMS activity analysis is required.');
 const stats=analysis.intervalStatistics;
 if(!stats||stats.model!=='bounded-interval-statistics'||!Array.isArray(stats.intervalLengthsSourceFrames))throw new TypeError('A bounded interval-statistics summary is required with the activity analysis.');
 const $=id=>document.getElementById(id),summary=$('activity-summary'),ranges=$('activity-ranges'),svg=$('activity-envelope'),statsList=$('activity-stats'),statsNote=$('activity-stats-note');
 const compact=options.compact===true;
 const percentText=(analysis.thresholdRatio*100).toFixed(3).replace(/\.?0+$/,'');
 const drawAttribute=(node,values)=>{
  for(const [key,value] of Object.entries(values)){
   const rendered=compact&&['x','x1','x2','width'].includes(key)?value/2:value;
   node.setAttribute(key,String(rendered));
  }
  return node;
 };
 summary.replaceChildren();ranges.replaceChildren();svg.replaceChildren();statsList.replaceChildren();statsNote.replaceChildren();
 metric(document,summary,'Maximum actual-window RMS',analysis.maximumRms.toFixed(9));
 metric(document,summary,'Selected threshold',`${percentText}% of maximum (${analysis.thresholdRms.toFixed(9)} RMS)`);
 metric(document,summary,'Active windows',`${analysis.activeWindowCount} / ${analysis.windowCount}`);
 metric(document,summary,'Merged active ranges',analysis.ranges.length);
 metric(document,summary,'Distinct active source frames',analysis.activeSourceFrameCount.toLocaleString());
 metric(document,summary,'Duration from source sample rate',`${(analysis.activeDurationSeconds*1000).toFixed(4)} ms`);
 for(const range of analysis.ranges){
  const padded=range.containsPaddedWindow?`; includes ${range.paddedWindowCount} padded analysis window${range.paddedWindowCount===1?'':'s'}`:'';
  ranges.appendChild(element(document,'li',`Frames ${range.startFrame}–${range.endFrameExclusive} (end exclusive): ${range.actualSampleCount} source frames, ${range.durationSeconds*1000} ms from ${analysis.sampleRateHz} Hz; merged windows ${range.windowIndices.join(', ')}${padded}.`));
 }
 // Bounded statistics block: ordinary HTML labelled rows below the interval
 // list, readable at 390 px with no page overflow. All lengths and durations
 // are source-frame arithmetic at the file sample rate, never wall-clock.
 const lengthText=frames=>`${frames} frames / ${(frames/analysis.sampleRateHz*1000).toFixed(4)} ms from sample rate`;
 const statRows=[
  ['Merged intervals',String(stats.intervalCount)],
  ['Distinct active source frames',stats.activeSourceFrameCount.toLocaleString()],
  ['Derived duration from source sample rate',`${(stats.activeDurationSeconds*1000).toFixed(4)} ms from ${stats.sampleRateHz} Hz`],
  ['Shortest interval',lengthText(stats.shortestIntervalSourceFrames)],
  ['Longest interval',lengthText(stats.longestIntervalSourceFrames)],
  ['Mean interval',lengthText(stats.meanIntervalSourceFrames)],
 ];
 for(const [label,value] of statRows)metric(document,statsList,label,value);
 statsNote.appendChild(element(document,'p',stats.status==='zero-energy-input'
  ?'No active interval is claimed for this input, so interval lengths are reported as zero; these are computed PCM windows, not physical silence or off-air state.'
  :`Interval lengths are derived from merged source-frame ranges divided by the ${stats.sampleRateHz} Hz file sample rate (sample-rate arithmetic, not wall-clock timing). They are not keying durations, on-air events, microphone timing or calibrated measurements.`));
 attribute(svg,{viewBox:`0 0 ${compact?400:800} 160`,'data-layout':compact?'compact':'standard',role:'img','aria-label':'Computed actual-sample RMS by temporal window with the selected relative threshold'});
 for(const value of [0,1]){
  const y=128-value*100;
  svg.appendChild(drawAttribute(svgElement(document,'line'),{x1:45,y1:y,x2:770,y2:y,class:'grid'}));
  svg.appendChild(drawAttribute(svgElement(document,'text',String(value.toFixed(1))),{x:8,y:y+4,class:'small'}));
 }
 for(const value of [0,analysis.totalFrameCount])svg.appendChild(drawAttribute(svgElement(document,'text',String(value)),{x:value===0?45:770,y:151,class:'small','text-anchor':value===0?'start':'end'}));
 for(const row of analysis.rows){
  const x=55+row.startFrame/analysis.totalFrameCount*705,width=Math.max(0.15,row.actualSampleCount/analysis.totalFrameCount*705),height=Math.max(0,Math.min(100,row.measuredRms*100));
  const rect=drawAttribute(svgElement(document,'rect'),{x,y:128-height,width,height,class:row.active?'activity-bar active':'activity-bar'});
  const title=svgElement(document,'title',`Window ${row.index}, actual frames ${row.startFrame}–${row.endFrameExclusive}, measured RMS ${row.measuredRms}, ${row.active?'above':'below'} relative threshold`);
  rect.appendChild(title);svg.appendChild(rect);
 }
 const thresholdY=128-analysis.thresholdRms*100;
 svg.appendChild(drawAttribute(svgElement(document,'line'),{x1:45,y1:thresholdY,x2:770,y2:thresholdY,class:'activity-threshold'}));
 svg.appendChild(drawAttribute(svgElement(document,'text',compact?`${percentText}% of max window RMS`:`${percentText}% of maximum measured window RMS`),{x:220,y:Math.max(16,thresholdY-5),class:'small'}));
 svg.appendChild(drawAttribute(svgElement(document,'text',compact?'Frames; RMS, not calibrated':'Frame indices; RMS bars, not calibrated amplitude'),{x:220,y:141,class:'small'}));
 document.getElementById('activity-panel').hidden=false;
 $('export-activity-csv').disabled=analysis.ranges.length===0;
 $('export-activity-stats-csv').disabled=analysis.ranges.length===0;
 if(analysis.status==='zero-energy-input')$('activity-note').textContent='Every measured window RMS is zero, so no active range is claimed. These are source samples, not physical silence or off-air state.';
 else $('activity-note').textContent=`These threshold-selected PCM intervals are not precise keying or on/off transition times, Morse timing, microphone timing or on-air events. Overlapping active intervals are merged before source-frame duration is reported; zero-padded samples never enter RMS. Color distinguishes the computed relative RMS threshold, not calibrated electrical or RF power.${analysis.completeInputCoverage?'':' This selected-window analysis does not cover the entire recording.'}`;
}

export function serializeActivityRunsCsv(analysis){
 if(!analysis||analysis.model!=='relative-rms-activity-ranges'||!Array.isArray(analysis.ranges))throw new TypeError('A bounded calculated RMS activity analysis is required.');
 const fields=['run_index','start_frame','end_frame_exclusive','start_time_seconds','end_time_seconds','active_source_frames','duration_seconds_from_sample_rate','window_indices','contains_padded_window','threshold_ratio','threshold_rms','maximum_rms','status','complete_input_coverage'];
 const lines=[fields.join(',')];
 for(const range of analysis.ranges){
  if(!Number.isInteger(range.startFrame)||range.startFrame<0||!Number.isInteger(range.endFrameExclusive)||range.endFrameExclusive<=range.startFrame)throw new RangeError('CSV activity ranges require bounded integer source-frame bounds.');
  const numeric=[range.startTimeSeconds,range.endTimeSeconds,range.actualSampleCount,range.durationSeconds,analysis.thresholdRms,analysis.maximumRms,analysis.thresholdRatio];
  if(!numeric.every(Number.isFinite)||range.actualSampleCount!==range.endFrameExclusive-range.startFrame)throw new RangeError('CSV activity ranges require finite values consistent with source-frame intervals.');
  if(!Array.isArray(range.windowIndices)||!range.windowIndices.every(index=>Number.isInteger(index)&&index>=0&&index<64))throw new RangeError('CSV window indices must be bounded.');
  if(!Number.isFinite(analysis.sampleRateHz)||analysis.sampleRateHz<=0)throw new RangeError('CSV sample rate must be positive.');
  const values=[range.rangeIndex,range.startFrame,range.endFrameExclusive,range.startTimeSeconds,range.endTimeSeconds,range.actualSampleCount,range.durationSeconds,range.windowIndices.join(' '),String(range.containsPaddedWindow===true),analysis.thresholdRatio,analysis.thresholdRms,analysis.maximumRms,analysis.status,String(analysis.completeInputCoverage)];
  lines.push(values.map(value=>String(value)).join(','));
 }
 return lines.join('\n')+'\n';
}

// Separate bounded statistics CSV. The existing interval CSV above keeps its
// exact header and one row per merged run, so its parser tests stay green.
export function serializeActivityIntervalStatsCsv(analysis){
 if(!analysis||analysis.model!=='relative-rms-activity-ranges')throw new TypeError('A bounded calculated RMS activity analysis is required.');
 const stats=analysis.intervalStatistics;
 if(!stats||stats.model!=='bounded-interval-statistics'||!Number.isInteger(stats.intervalCount)||stats.intervalCount<0||!Number.isInteger(stats.activeSourceFrameCount)||stats.activeSourceFrameCount<0)throw new RangeError('The bounded interval statistics must carry nonnegative counts.');
 if(!Array.isArray(stats.intervalLengthsSourceFrames)||stats.intervalLengthsSourceFrames.length!==stats.intervalCount)throw new RangeError('The bounded interval statistics must carry one length per merged interval.');
 for(const length of stats.intervalLengthsSourceFrames)if(!Number.isInteger(length)||length<0)throw new RangeError('Interval lengths must be bounded nonnegative source-frame counts.');
 if(!Number.isFinite(analysis.sampleRateHz)||analysis.sampleRateHz<=0)throw new RangeError('CSV sample rate must be positive.');
 for(const seconds of [stats.activeDurationSeconds,stats.shortestIntervalSeconds,stats.longestIntervalSeconds,stats.meanIntervalSeconds])if(!Number.isFinite(seconds)||seconds<0)throw new RangeError('CSV interval durations must remain finite nonnegative sample-rate arithmetic.');
 const fields=['model','interval_count','active_source_frames','active_duration_seconds','shortest_interval_source_frames','longest_interval_source_frames','mean_interval_source_frames','shortest_interval_seconds','longest_interval_seconds','mean_interval_seconds','sample_rate_hz','threshold_ratio'];
 const row=[stats.model,stats.intervalCount,stats.activeSourceFrameCount,stats.activeDurationSeconds,stats.shortestIntervalSourceFrames,stats.longestIntervalSourceFrames,stats.meanIntervalSourceFrames,stats.shortestIntervalSeconds,stats.longestIntervalSeconds,stats.meanIntervalSeconds,analysis.sampleRateHz,analysis.thresholdRatio];
 return [fields.join(','),row.map(value=>String(value)).join(',')].join('\n')+'\n';
}
