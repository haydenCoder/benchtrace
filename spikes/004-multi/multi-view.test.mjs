import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseSpectrum} from '../001-core/wave.mjs';
import {compareSpectra} from '../003-compare/compare.mjs';
import {compareMultipleSpectra,serializeMultiComparisonCsv} from './multi.mjs';
import {renderMultiComparison} from './multi-view.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this._text='';this.hidden=false;this.disabled=false;this.className='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
 set textContent(value){this._text=String(value);this.children=[];}
 appendChild(child){this.children.push(child);return child;}
 replaceChildren(...children){this._text="";this.children=[...children];}
 setAttribute(name,value){this.attributes[name]=String(value);}
}
function document(){
 const ids=['multi-panel','multi-summary','multi-rows','multi-plots','multi-note','export-multi-csv'];
 const nodes=new Map(ids.map(id=>[id,new Element('div',id)]));
 return {defaultView:{innerWidth:1440},createElement:tag=>new Element(tag),createElementNS:(ns,tag)=>new Element(tag),getElementById:id=>{if(!nodes.has(id))throw new Error('missing '+id);return nodes.get(id);}};
}
function tone(frequencyHz,amplitude=0.5){return Float64Array.from({length:512},(_,i)=>amplitude*Math.sin(2*Math.PI*frequencyHz*i/16000));}
function spectrum(samples){return analyseSpectrum(samples,{sampleRateHz:16000});}
function pair(frequencyHz){return compareSpectra(spectrum(tone(1000)),spectrum(tone(frequencyHz)));}
function silentPair(){return {...pair(1500),status:'insufficient-signal-energy',deltas:null,maxPositiveDelta:null,maxNegativeDelta:null};}
function threeFiles(){
 const multi=compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),pair(1250),pair(500)]);
 multi.comparisons[0].comparisonFileName='spectral-compare-1500hz.wav';
 multi.comparisons[1].comparisonFileName='spectral-compare-1250hz.wav';
 multi.comparisons[2].comparisonFileName='spectral-compare-500hz.wav';
 return multi;
}

test('the multi panel renders one labelled section and metric row per comparison file',()=>{
 const doc=document(),multi=threeFiles();
 renderMultiComparison(doc,multi,{compact:false});
 assert.equal(doc.getElementById('multi-panel').hidden,false);
 const plots=doc.getElementById('multi-plots').children.filter(e=>e.tagName==='svg');
 assert.equal(plots.length,3);
 for(const [svg,negativeBin] of plots.map((svg,index)=>[svg,[48,40,16][index]])){
  assert.equal(svg.attributes.viewBox,'0 0 800 200');
  assert.equal(svg.attributes['data-layout'],'standard');
  const bars=svg.children.filter(e=>e.attributes.class==='compare-bar');
  assert.equal(bars.length,257);
  const accepted=bars[32],comparison=bars[negativeBin];
  assert.equal(Number(accepted.attributes.x),55+32*694/256);
  assert.equal(Number(comparison.attributes.x),55+negativeBin*694/256);
  assert.ok(Number(accepted.attributes.y)<90,'the accepted bar must rise above the midline');
 }
 const captions=plots[0].children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(captions.includes('#1 spectral-compare-1500hz.wav: relative dB, ±100 dB'),'the standard caption names the file and scale');
 const rows=doc.getElementById('multi-rows').children;
 assert.equal(rows.length,3);
 const firstRow=rows[0].textContent;
 assert.match(firstRow,/File 1: spectral-compare-1500hz\.wav/);
 assert.match(firstRow,/Worst \|delta\| bin 32, 1000\.000 Hz, \|100\.000\| dB \(positive\)/);
 assert.match(firstRow,/not calibrated volts, RF power, propagation, interference or on-air/);
 assert.match(doc.getElementById('multi-note').textContent,/Up to four/);
 assert.equal(doc.getElementById('export-multi-csv').disabled,false);
});

test('compact geometry halves x coordinates and bounds captions inside the 400-unit viewBox',()=>{
 const doc=document(),multi=threeFiles();
 renderMultiComparison(doc,multi,{compact:true});
 const plots=doc.getElementById('multi-plots').children.filter(e=>e.tagName==='svg');
 assert.equal(plots[0].attributes.viewBox,'0 0 400 200');
 assert.equal(plots[0].attributes['data-layout'],'compact');
 const bars=plots[0].children.filter(e=>e.attributes.class==='compare-bar');
 assert.equal(Number(bars[32].attributes.x),(55+32*694/256)/2);
 const captions=plots[0].children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(captions.includes('#1 spectral-compare-1500hz.wav'),'compact chart captions carry the file index and name');
 assert.ok(captions.every(text=>text.length<=44),'compact captions must fit the 400-unit chart');
 for(const text of plots[0].children.filter(e=>e.tagName==='text'))assert.ok(Number(text.attributes.x)<110,'compact captions render left of the plot right edge after halving');
 renderMultiComparison(doc,multi,{compact:false});
 const standardPlots=doc.getElementById('multi-plots').children.filter(e=>e.tagName==='svg');
 assert.equal(standardPlots[0].attributes.viewBox,'0 0 800 200','the standard layout must remain reachable after a compact render');
});

test('uncomputed comparison entries keep an explicit status row and no bars',()=>{
 const doc=document();
 const multi=compareMultipleSpectra(spectrum(tone(1000)),[pair(1500),silentPair()]);
 multi.comparisons[0].comparisonFileName='ok.wav';
 multi.comparisons[1].comparisonFileName='silent.wav';
 renderMultiComparison(doc,multi,{compact:false});
 const plots=doc.getElementById('multi-plots').children.filter(e=>e.tagName==='svg');
 assert.equal(plots.length,2);
 const computedBars=plots[0].children.filter(e=>e.attributes.class==='compare-bar').length;
 const silentBars=plots[1].children.filter(e=>e.attributes.class==='compare-bar').length;
 assert.equal(computedBars,257);
 assert.equal(silentBars,0);
 assert.match(plots[1].textContent,/No measurable non-DC spectrum/);
 const rows=doc.getElementById('multi-rows').children;
 assert.match(rows[1].textContent,/File 2: silent\.wav/);
 assert.match(rows[1].textContent,/no measurable non-DC spectrum/);
});

test('the combined CSV serialises a comparison_file column with worst-bin fields and newlines',()=>{
 const csv=serializeMultiComparisonCsv(threeFiles());
 const rows=csv.trimEnd().split('\n');
 assert.equal(rows.length,1+3*257);
 assert.match(rows[0],/^comparison_index,comparison_file,bin,frequency_hz,delta_db,abs_delta_db,worst_bin,worst_frequency_hz,worst_magnitude_db,accepted_peak_hz,comparison_peak_hz,status$/);
 const row2=rows[2].split(',');
 assert.deepEqual(row2.slice(0,3),['0','spectral-compare-1500hz.wav','1']);
 assert.equal(row2[6],'32');
 assert.equal(row2[7],'1000.000000');
 assert.equal(row2[8],'100.000000');
 assert.equal(rows.at(-1).split(',')[0],'2');
 assert.match(serializeMultiComparisonCsv(threeFiles()),/\n$/,'the CSV ends with a plain newline');
 const empty=compareMultipleSpectra(spectrum(tone(1000)),[silentPair()]);
 const silentCsv=serializeMultiComparisonCsv(empty);
 assert.equal(silentCsv.trimEnd().split('\n').length,2,'a status-only file emits exactly one CSV row');
 assert.match(silentCsv,/insufficient-signal-energy/);
});

test('the actual page exposes the multi-file controls and imports the bounded modules',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 for(const id of ['multi-panel','multi-files','multi-files-0','multi-summary','multi-rows','multi-plots','multi-note','export-multi-csv'])assert.match(html,new RegExp(`id="${id}"`),id);
 assert.match(html,/004-multi\/multi\.mjs/);
 assert.match(html,/004-multi\/multi-view\.mjs/);
 assert.match(html,/benchtrace\.prototype\.([89]|1[01])/);
 assert.match(html,/multi-comparison\.csv/);
});
