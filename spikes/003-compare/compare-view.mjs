// Bounded presentation of the per-bin spectral comparison. All values are
// computed synthetic-PCM quantities; the view claims no RF, calibration,
// microphone timing or radio reception of any kind.
const SVG_NS='http://www.w3.org/2000/svg';
const FLOOR_DB=-100;
// The compact chart keeps readable geometry by halving x coordinates, the
// same approach the 0.6 activity envelope uses at narrow widths.
const COMPACT_SCALE=0.5;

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
function signedDb(value){return `${value>=0?'+':''}${value.toFixed(3)} dB`;}
function formatPeak(peak){return peak===null?'not claimed':`${peak.bin}, ${peak.frequencyHz.toFixed(3)} Hz, ${signedDb(peak.deltaDb)}`;}

export function renderSpectrumComparison(doc,comparison,options={}){
 if(!comparison||typeof comparison.status!=='string'||(comparison.deltas!==null&&!Number.isInteger(comparison.binCount))) throw new TypeError('A calculated bounded spectral comparison is required.');
 const $=id=>doc.getElementById(id),compact=options.compact===true;
 const summary=$('compare-summary'),svg=$('compare-plot');
 summary.replaceChildren();svg.replaceChildren();
 $('compare-status').textContent='Comparison result: bounded relative dB differences between the two accepted files.';
 const drawAttribute=(node,values)=>{
  for(const [key,value] of Object.entries(values)){
   const rendered=compact&&['x','x1','x2','width'].includes(key)?value*COMPACT_SCALE:value;
   node.setAttribute(key,String(rendered));
  }
  return node;
 };
 metric(doc,summary,'Accepted file peak bin',comparison.acceptedPeakHz===null?'No significant bin':`${comparison.acceptedPeakHz.toFixed(3)} Hz`);
 metric(doc,summary,'Comparison file peak bin',comparison.comparisonPeakHz===null?'No significant bin':`${comparison.comparisonPeakHz.toFixed(3)} Hz`);
 metric(doc,summary,'Largest positive difference',comparison.maxPositiveDelta===null?'No extreme claimed':formatPeak(comparison.maxPositiveDelta));
 metric(doc,summary,'Largest negative difference',comparison.maxNegativeDelta===null?'No extreme claimed':formatPeak(comparison.maxNegativeDelta));
 metric(doc,summary,'Per-bin compared entries',String(comparison.binCount));
 attribute(svg,{viewBox:`0 0 ${compact?400:800} 260`,'data-layout':compact?'compact':'standard',role:'img','aria-label':'Computed relative-dB difference between two synthetic PCM spectra; color and height are calculations, not a calibrated measurement'});
 const top=20,bottom=246,mid=133,plotHeight=113;
 const binCount=comparison.binCount,step=694/Math.max(1,binCount-1);
 for(const db of [-100,0,100]){
  const y=mid-db/100*plotHeight;
  svg.appendChild(drawAttribute(svgElement(doc,'line'),{x1:55,y1:y,x2:749,y2:y,class:'grid'}));
  const label=drawAttribute(svgElement(doc,'text',(db>0?'+':'')+String(db)),{x:8,y:y+4,class:'small','text-anchor':'start'});
  svg.appendChild(label);
 }
 const zeroLine=drawAttribute(svgElement(doc,'line'),{x1:55,y1:mid,x2:749,y2:mid,class:'compare-zero'});
 svg.appendChild(zeroLine);
 const caption=compact?'Relative-dB differences, ±100 dB':'Two synthetic PCM files; differences in relative dB, ±100 dB';
 // Compact captions sit right of the y-tick labels (drawAttribute halves
 // compact x values, so 110 renders at 55 units) and cannot run past the
 // 400-unit viewBox.
 svg.appendChild(drawAttribute(svgElement(doc,'text',caption),{x:compact?110:220,y:16,class:'small'}));
 const peakText=compact
  ?`File peak bins ${comparison.acceptedPeakHz===null?'—':comparison.acceptedPeakHz.toFixed(0)} / ${comparison.comparisonPeakHz===null?'—':comparison.comparisonPeakHz.toFixed(0)} Hz`
  :`File peak bins: accepted ${comparison.acceptedPeakHz===null?'not claimed':comparison.acceptedPeakHz.toFixed(3)} Hz, comparison ${comparison.comparisonPeakHz===null?'not claimed':comparison.comparisonPeakHz.toFixed(3)} Hz`;
 svg.appendChild(drawAttribute(svgElement(doc,'text',peakText),{x:compact?110:220,y:254,class:'small'}));
 if(comparison.status==='computed'){
  const deltas=Array.from(comparison.deltas),barWidth=Math.max(0.15,step*0.45);
  for(let bin=0;bin<deltas.length;bin+=1){
   const x=55+bin*step,width=barWidth;
   const db=deltas[bin],height=Math.abs(db)/100*plotHeight;
   const rect=drawAttribute(svgElement(doc,'rect'),{x,y:db>=0?mid-height:mid,width,height,class:'compare-bar'});
   const title=svgElement(doc,'title',`Bin ${bin} (${(bin*comparison.frequencyStepHz).toFixed(3)} Hz): ${signedDb(db)} difference`);
   rect.appendChild(title);svg.appendChild(rect);
  }
  for(const [peak,className] of [[comparison.maxPositiveDelta,'compare-extreme positive'],[comparison.maxNegativeDelta,'compare-extreme negative']]){
   if(!peak)continue;
   const db=peak.deltaDb,x=55+peak.bin*step;
   const marker=drawAttribute(svgElement(doc,'circle'),{cx:x+barWidth/2,cy:db>=0?mid-Math.abs(db)/100*plotHeight:mid+Math.abs(db)/100*plotHeight,r:3.5,class:className});
   svg.appendChild(marker);
 }
 }
 if(comparison.status!=='computed'){
  metric(doc,summary,'Difference status',comparison.reason||'No per-bin difference was computed.');
  svg.appendChild(drawAttribute(svgElement(doc,'text','No measurable non-DC spectrum in both files'),{x:200,y:mid,class:'small'}));
 }
 $('compare-note').textContent=`Both files are analysed with the existing bounded Hann DFT and each difference is referenced to its own plotted maximum. Bars are sample-level computations, not calibrated volts, RF power, propagation, interference or on-air evidence. Bin 0 is the mean-subtraction residue and never becomes a claimed extreme.${comparison.reason?` ${comparison.reason}`:''}`;
 $('compare-panel').hidden=false;
 $('export-compare-csv').disabled=comparison.status!=='computed';
}

// Per-bin CSV of relative-dB differences, mirroring the existing bounded CSV
// exporters. Values are computed quantities, not calibrated volts or RF power.
export function serializeComparisonCsv(comparison){
 if(!comparison||comparison.model!=='bounded relative-dB spectrum difference'||(comparison.deltas!==null&&!ArrayBuffer.isView(comparison.deltas))) throw new TypeError('A bounded calculated spectral comparison is required.');
 const fields=['bin','frequency_hz','delta_db','abs_delta_db','accepted_peak_hz','comparison_peak_hz','status'];
 const lines=[fields.join(',')];
 if(comparison.status!=='computed')return lines.join('\n')+'\n';
 const acceptedPeak=comparison.acceptedPeakHz===null?'':comparison.acceptedPeakHz.toFixed(6),comparisonPeak=comparison.comparisonPeakHz===null?'':comparison.comparisonPeakHz.toFixed(6);
 let bin=0;
 for(const delta of Array.from(comparison.deltas)){
  if(!Number.isFinite(delta)) throw new RangeError('CSV comparison deltas must remain finite.');
  lines.push([bin,(bin*comparison.frequencyStepHz).toFixed(6),delta.toFixed(6),Math.abs(delta).toFixed(6),acceptedPeak,comparisonPeak,comparison.status].join(','));
  bin+=1;
 }
 return lines.join('\n')+'\n';
}
