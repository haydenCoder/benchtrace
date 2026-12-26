// Bounded presentation of per-file spectral comparisons. All values are
// computed synthetic-PCM quantities; this view claims no RF, calibration,
// microphone timing, interference measurement or radio reception.
const SVG_NS='http://www.w3.org/2000/svg';
// The compact charts keep readable geometry by halving x coordinates, the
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
function worstText(row){
 if(row.status!=='computed')return 'Not computed; no worst bin is claimed.';
 if(row.worstBin===null)return 'No extreme claimed.';
 return `Worst |delta| bin ${row.worstBin}, ${row.worstFrequencyHz.toFixed(3)} Hz, |${row.worstMagnitudeDb.toFixed(3)}| dB (${row.worstSign})`;
}

function renderComparisonChart(doc,svg,row,options){
 const compact=options.compact===true;
 const drawAttribute=(node,values)=>{
  for(const [key,value] of Object.entries(values)){
   const rendered=compact&&['x','x1','x2','width'].includes(key)?value*COMPACT_SCALE:value;
   node.setAttribute(key,String(rendered));
  }
  return node;
 };
 const top=14,bottom=186,mid=100,plotHeight=86;
 attribute(svg,{viewBox:`0 0 ${compact?400:800} 200`,'data-layout':compact?'compact':'standard',role:'img',
  'aria-label':`Computed relative-dB difference against comparison file ${row.comparisonIndex+1}; color and height are calculations, not a calibrated measurement`});
 for(const db of [-100,0,100]){
  const y=mid-db/100*plotHeight;
  svg.appendChild(drawAttribute(svgElement(doc,'line'),{x1:55,y1:y,x2:749,y2:y,class:'grid'}));
  svg.appendChild(drawAttribute(svgElement(doc,'text',(db>0?'+':'')+String(db)),{x:8,y:y+4,class:'small'}));
 }
 svg.appendChild(drawAttribute(svgElement(doc,'line'),{x1:55,y1:mid,x2:749,y2:mid,class:'compare-zero'}));
 const label=row.comparisonFileName?`#${row.comparisonIndex+1} ${row.comparisonFileName}`:`#${row.comparisonIndex+1}: relative dB, ±100 dB`;
 // Standard-width charts can afford the fuller caption with the scale.
 const fullLabel=compact?label:`${row.comparisonFileName?`#${row.comparisonIndex+1} ${row.comparisonFileName}`:`#${row.comparisonIndex+1}`}: relative dB, ±100 dB`;
 svg.appendChild(drawAttribute(svgElement(doc,'text',fullLabel),{x:compact?150:220,y:10,class:'small'}));
 if(row.status==='computed'){
  const deltas=row.pair.deltas,step=694/Math.max(1,deltas.length-1),barWidth=Math.max(0.15,step*0.45);
  for(let bin=0;bin<deltas.length;bin+=1){
   const db=deltas[bin],height=Math.abs(db)/100*plotHeight;
   const rect=drawAttribute(svgElement(doc,'rect'),{x:55+bin*step,width:barWidth,y:db>=0?mid-height:mid,height,class:'compare-bar'});
   const title=svgElement(doc,'title',`Bin ${bin} (${(bin*row.pair.frequencyStepHz).toFixed(3)} Hz): ${signedDb(db)} difference`);
   rect.appendChild(title);svg.appendChild(rect);
  }
  const worstBar=row.worstSign==='positive'?row.pair.maxPositiveDelta:row.pair.maxNegativeDelta;
  if(worstBar){
   const db=worstBar.deltaDb,x=55+worstBar.bin*step;
   const marker=drawAttribute(svgElement(doc,'circle'),{cx:x+barWidth/2,cy:db>=0?mid-Math.abs(db)/100*plotHeight:mid+Math.abs(db)/100*plotHeight,r:3.5,class:row.worstSign==='positive'?'compare-extreme positive':'compare-extreme negative'});
   svg.appendChild(marker);
  }
 }else{
  svg.appendChild(drawAttribute(svgElement(doc,'text','No measurable non-DC spectrum in both files'),{x:compact?150:200,y:mid,class:'small'}));
 }
 return svg;
}

// One labelled chart plus one ordinary-HTML summary row per comparison file.
// The k-th rejected file never disturbs the already-accepted k-1 results.
export function renderMultiComparison(doc,multi,options={}){
 if(!multi||multi.model!=='bounded per-file relative-dB spectrum differences'||!Array.isArray(multi.comparisons)) throw new TypeError('A bounded combined multi-file comparison is required.');
 const $=id=>doc.getElementById(id),compact=options.compact===true;
 const summary=$('multi-summary'),plots=$('multi-plots'),rows=$('multi-rows');
 summary.replaceChildren();plots.replaceChildren();rows.replaceChildren();
 metric(doc,summary,'Accepted file peak bin',multi.acceptedPeakHz===null?'No significant bin':`${multi.acceptedPeakHz.toFixed(3)} Hz`);
 metric(doc,summary,'Comparison files',String(multi.comparisons.length));
 metric(doc,summary,'Per-bin compared entries',String(multi.binCount));
 for(const row of multi.comparisons){
  const chart=doc.createElementNS(SVG_NS,'svg');
  renderComparisonChart(doc,chart,row,{compact});
  plots.appendChild(chart);
  const item=doc.createElement('li');
  item.className='multi-row';
  const name=row.comparisonFileName?`File ${row.comparisonIndex+1}: ${row.comparisonFileName}`:`File ${row.comparisonIndex+1}`;
  item.appendChild(element(doc,'strong',name));
  item.appendChild(element(doc,'span',row.status==='computed'
    ?`Peak ${row.pair.comparisonPeakHz===null?'not claimed':`${row.pair.comparisonPeakHz.toFixed(3)} Hz`}; ${worstText(row)}`
    :`${row.pair.reason&&row.pair.reason!=='null'?row.pair.reason.replace(/^null$/,'At least one file has no measurable non-DC spectrum, so no per-bin difference is claimed.'):'At least one file has no measurable non-DC spectrum, so no per-bin difference is claimed.'} ${worstText(row)}`));
  item.appendChild(element(doc,'span','Bounded sample-level comparison of synthetic PCM spectra; not calibrated volts, RF power, propagation, interference or on-air evidence.'));
  rows.appendChild(item);
 }
 $('multi-note').textContent=`Each accepted comparison file keeps its own bounded relative-dB difference against the accepted source, each referenced to its own plotted maximum. Up to four comparison files are supported; a rejected k-th file retains the earlier k-1 results. Bin 0 is the mean-subtraction residue and never becomes a claimed extreme. These are sample-level computations, not calibrated electrical or RF quantities.`;
 $('multi-panel').hidden=false;
 $('export-multi-csv').disabled=multi.comparisons.length===0;
}

// Combined CSV with a comparison_file column; mirrors the bounded per-pair
// exporter's plain newline endings and finite-value checks.
export {serializeMultiComparisonCsv} from './multi.mjs';
