// Bounded presentation of the spectral peak table. All values are computed
// synthetic-PCM quantities; this view claims no RF, calibration, microphone
// capture, radio reception or on-air timing of any kind.
const SVG_NS='http://www.w3.org/2000/svg';
// The compact chart keeps readable geometry by halving x coordinates, the
// same approach the 0.6 activity envelope and 0.7 comparison charts use.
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
function relativeDbText(value){return `${value>=0?'':'-'}${Math.abs(value).toFixed(3)} dB`;}

// Ordinary-HTML table rows: one <tr> per claimed peak with labelled cells, so
// narrow screens can restyle the same DOM instead of clipping a wide grid.
function tableRows(doc,table,peaks){
 const body=table.querySelector('tbody')||table;
 body.replaceChildren();
 for(const peak of peaks.peaks){
  const row=doc.createElement('tr');
  for(const [label,value] of [['Rank',peak.rank],['Bin',peak.bin],['Frequency',`${peak.frequencyHz.toFixed(3)} Hz`],['Normalized power',peak.normalizedPower.toFixed(9)],['Relative dB',relativeDbText(peak.relativeDb)]]){
   const cell=element(doc,'td',value);cell.dataset.label=label;row.appendChild(cell);
  }
  body.appendChild(row);
 }
}

// The bars show each claimed peak's normalized power against the accepted
// file's own peak, ranked strongest first. Bin 0 never enters the ranking,
// matching the existing spectrum peak choice.
export function renderSpectralPeaks(doc,peaks,options={}){
 if(!peaks||peaks.model!=='bounded spectral peak table'||!Array.isArray(peaks.peaks)) throw new TypeError('A bounded calculated spectral peak table is required.');
 const $=id=>doc.getElementById(id),compact=options.compact===true;
 const summary=$('peak-summary'),svg=$('peak-plot');
 summary.replaceChildren();svg.replaceChildren();
 const table=doc.getElementById('peak-table');
 if(table)tableRows(doc,table,peaks);
 const drawAttribute=(node,values)=>{
  for(const [key,value] of Object.entries(values)){
   const rendered=compact&&['x','x1','x2','width'].includes(key)?value*COMPACT_SCALE:value;
   node.setAttribute(key,String(rendered));
  }
  return node;
 };
 metric(doc,summary,'Requested peak rows',String(peaks.requestedPeakCount));
 metric(doc,summary,'Computed peak rows',String(peaks.peakCount));
 metric(doc,summary,'File peak bin',peaks.peakFrequencyHz===null?'No significant bin':`${peaks.peakBin}, ${peaks.peakFrequencyHz.toFixed(3)} Hz`);
 metric(doc,summary,'Per-bin compared entries',String(peaks.binCount));
 attribute(svg,{viewBox:`0 0 ${compact?400:800} 210`,'data-layout':compact?'compact':'standard',role:'img',
  'aria-label':'Computed spectral peak table bars, normalized to the accepted file peak; color and height are calculations, not a calibrated measurement'});
 const top=20,bottom=186,zeroY=176,plotHeight=140;
 // Compact drops the 0.5 tick: at 17 px CSS text the label would collide
 // with the first halved bar, and every value still stays labelled 0 to 1.
 for(const tick of compact?[1,0]:[1,0.5,0]){
  const y=zeroY-tick*plotHeight;
  svg.appendChild(drawAttribute(svgElement(doc,'line'),{x1:55,y1:y,x2:749,y2:y,class:'grid'}));
  svg.appendChild(drawAttribute(svgElement(doc,'text',tick===0?'0':String(tick)),{x:8,y:y+4,class:'small'}));
 }
 const caption=compact?'Peak rows vs file peak':'Top computed peak bins, normalized to the accepted file peak';
 svg.appendChild(drawAttribute(svgElement(doc,'text',caption),{x:compact?110:220,y:16,class:'small'}));
 if(peaks.status==='computed'){
  const count=Math.max(1,peaks.peakCount),step=694/count,barWidth=Math.max(0.15,step*0.45);
  // Under-bar bin labels only when their halved compact spacing cannot
  // collide; every 2nd bar keeps the chart readable at narrow widths.
  const labelStride=(compact?step*COMPACT_SCALE:step)>=20?1:2;
  peaks.peaks.forEach((peak,index)=>{
   const x=55+index*step,height=peak.normalizedPower*plotHeight;
   const rect=drawAttribute(svgElement(doc,'rect'),{x,y:zeroY-height,width:barWidth,height,class:'peak-bar'});
   const title=svgElement(doc,'title',`Rank ${peak.rank}, bin ${peak.bin} (${peak.frequencyHz.toFixed(3)} Hz): normalized power ${peak.normalizedPower.toFixed(6)}, ${relativeDbText(peak.relativeDb)}`);
   rect.appendChild(title);svg.appendChild(rect);
   if(index%labelStride===0){
    const label=drawAttribute(svgElement(doc,'text',String(peak.bin)),{x:x+barWidth/2,y:bottom,class:'small','text-anchor':'middle'});
    svg.appendChild(label);
   }
  });
 }else{
  svg.appendChild(drawAttribute(svgElement(doc,'text','No measurable non-DC spectrum'),{x:compact?110:200,y:96,class:'small'}));
  svg.appendChild(drawAttribute(svgElement(doc,'text','0'),{x:8,y:zeroY+4,class:'small'}));
 }
 svg.appendChild(drawAttribute(svgElement(doc,'text',compact?'Bin indices; not calibrated':'Bin indices; normalized power, not calibrated amplitude'),{x:compact?110:55,y:206,class:'small'}));
 if(peaks.status!=='computed'){
  metric(doc,summary,'Peak status',peaks.reason||'No peak rows were computed.');
  $('peak-note').textContent='The accepted spectrum has no measurable non-DC peak, so the table stays empty rather than inventing rows. This is a computed status, not physical silence or off-air state.';
 }else{
  $('peak-note').textContent=`Each row is one bin of the accepted Hann DFT, ranked by computed power. Normalized power divides by the accepted file's own peak bin, and relative dB is ${`10 log10 of that ratio`}; bin 0 is the mean-subtraction residue and is never ranked. These are sample-level computations, not calibrated volts, RF power, radio reception, microphone capture or on-air evidence.`;
 }
 $('peak-panel').hidden=false;
 $('export-peak-csv').disabled=peaks.status!=='computed'||peaks.peaks.length===0;
}

// Reuse the existing measured-column controller contract: the page re-renders
// with {compact:true|false} when the charts column crosses 550 px.
export {createActivityLayoutController} from '../002-activity/activity-view.mjs';
// The page imports the bounded CSV serializer alongside the view, mirroring
// the 0.8 multi-file panel's export shape.
export {serializeSpectralPeaksCsv} from './peaks.mjs';
