import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseSpectrum} from '../001-core/wave.mjs';
import {compareSpectra} from './compare.mjs';
import {renderSpectrumComparison,serializeComparisonCsv} from './compare-view.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this._text='';this.hidden=false;this.disabled=false;this.className='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
 set textContent(value){this._text=String(value);this.children=[];}
 appendChild(child){this.children.push(child);return child;}
 replaceChildren(...children){this._text="";this.children=[...children];}
 setAttribute(name,value){this.attributes[name]=String(value);}
}
function document(){
 const ids=['compare-panel','compare-summary','compare-plot','compare-note','compare-status','export-compare-csv'];
 const nodes=new Map(ids.map(id=>[id,new Element('div',id)]));
 return {defaultView:{innerWidth:1440},createElement:tag=>new Element(tag),createElementNS:(ns,tag)=>new Element(tag),getElementById:id=>{if(!nodes.has(id))throw new Error('missing '+id);return nodes.get(id);}};
}
function tone(frequencyHz,amplitude=0.5){return Float64Array.from({length:512},(_,i)=>amplitude*Math.sin(2*Math.PI*frequencyHz*i/16000));}
function spectrum(samples){return analyseSpectrum(samples,{sampleRateHz:16000});}
function twoTone(){return compareSpectra(spectrum(tone(1000)),spectrum(tone(1500)));}
function silent(){return compareSpectra(spectrum(tone(1000)),spectrum(new Float64Array(512)));}

test('the comparison panel draws bounded standard geometry and honest captions',()=>{
 const doc=document(),result=twoTone();
 renderSpectrumComparison(doc,result,{compact:false});
 assert.equal(doc.getElementById('compare-panel').hidden,false);
 const svg=doc.getElementById('compare-plot');
 assert.equal(svg.attributes.viewBox,'0 0 800 260');
 assert.equal(svg.attributes['data-layout'],'standard');
 assert.match(svg.attributes['aria-label'],/not a calibrated/);
 const bars=svg.children.filter(e=>e.attributes.class==='compare-bar');
 assert.equal(bars.length,257);
 const accepted=bars[32],comparison=bars[48];
 assert.equal(Number(accepted.attributes.x),55+32*694/256);
 assert.equal(Number(comparison.attributes.x),55+48*694/256);
 assert.ok(Number(accepted.attributes.y)<80,'the accepted bar must clear the midline upward for a positive difference');
 const zeroLine=svg.children.find(e=>e.attributes.class==='compare-zero');
 assert.equal(zeroLine.attributes.y1,'133');
 assert.equal(zeroLine.attributes.x1,'55');
 assert.equal(zeroLine.attributes.x2,'749');
 const captions=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(captions.includes('Two synthetic PCM files; differences in relative dB, ±100 dB'));
 assert.ok(captions.includes('File peak bins: accepted 1000.000 Hz, comparison 1500.000 Hz'));
 const scale=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(scale.includes('-100')&&scale.includes('0')&&scale.includes('+100'));
 assert.match(doc.getElementById('compare-note').textContent,/not calibrated volts/);
 assert.equal(doc.getElementById('export-compare-csv').disabled,false);
});

test('compact geometry halves x coordinates and shortens captions without changing values',()=>{
 const doc=document(),result=twoTone(),svg=doc.getElementById('compare-plot');
 renderSpectrumComparison(doc,result,{compact:true});
 assert.equal(svg.attributes.viewBox,'0 0 400 260');
 assert.equal(svg.attributes['data-layout'],'compact');
 const bars=svg.children.filter(e=>e.attributes.class==='compare-bar');
 assert.equal(bars.length,257);
 assert.equal(Number(bars[32].attributes.x),(55+32*694/256)/2);
 assert.equal(Number(bars[32].attributes.width),694/256*0.45/2);
 const zeroLine=svg.children.find(e=>e.attributes.class==='compare-zero');
 assert.equal(Number(zeroLine.attributes.x1),27.5);
 assert.equal(Number(zeroLine.attributes.x2),374.5);
 const captions=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(captions.includes('Relative-dB differences, ±100 dB'));
 assert.ok(captions.includes('File peak bins 1000 / 1500 Hz'));
 for(const text of svg.children.filter(e=>e.tagName==='text'))assert.ok(Number(text.attributes.x)<200,'compact captions start near the left edge so they cannot run past the 400-unit viewBox'); assert.ok(captions.every(text=>text.length<=48),'compact captions must fit the 400-unit chart');
 renderSpectrumComparison(doc,result,{compact:false});
 assert.equal(svg.attributes.viewBox,'0 0 800 260','the standard layout must remain reachable after a compact render');
});

test('extreme metrics and panel summary present the bounded deltas and disclaim calibration',()=>{
 const doc=document(),result=twoTone();
 renderSpectrumComparison(doc,result,{compact:true});
 const summary=doc.getElementById('compare-summary').children.map(e=>e.textContent).join(' ');
 assert.match(summary,/1000\.000 Hz/);
 assert.match(summary,/1500\.000 Hz/);
 assert.match(summary,/32, 1000\.000 Hz, \+100\.000 dB/);
 assert.match(summary,/48, 1500\.000 Hz, -100\.000 dB/);
 assert.match(summary,/Per-bin compared entries/);
 assert.match(doc.getElementById('compare-note').textContent,/not calibrated volts, RF power, propagation, interference or on-air/);
 const status=doc.getElementById('compare-status');
 assert.match(status.textContent,/relative dB differences/);
});

test('the CSV export serialises per-bin relative-dB differences with plain newlines',()=>{
 const csv=serializeComparisonCsv(twoTone());
 const rows=csv.trimEnd().split('\n');
 assert.equal(rows.length,258);
 assert.match(rows[0],/^bin,frequency_hz,delta_db,abs_delta_db,accepted_peak_hz,comparison_peak_hz,status$/);
 assert.equal(rows[1],'0,0.000000,0.000000,0.000000,1000.000000,1500.000000,computed');
 assert.equal(rows[33],'32,1000.000000,100.000000,100.000000,1000.000000,1500.000000,computed');
 assert.match(serializeComparisonCsv(twoTone()),/\n$/,'the CSV ends with a plain newline');
});

test('silent comparisons render an explicit no-difference state and disable the CSV',()=>{
 const doc=document(),comparison=silent();
 renderSpectrumComparison(doc,comparison,{compact:true});
 assert.equal(doc.getElementById('compare-panel').hidden,false);
 const svg=doc.getElementById('compare-plot');
 assert.equal(svg.children.filter(e=>e.attributes.class==='compare-bar').length,0);
 const labels=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(labels.includes('-100'));
 assert.match(doc.getElementById('compare-note').textContent,/no measurable non-DC/);
 assert.match(doc.getElementById('compare-summary').textContent,/no measurable non-DC spectrum/);
 assert.equal(doc.getElementById('export-compare-csv').disabled,true);
});

test('actual page exposes comparison controls and imports the bounded modules',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 for(const id of ['compare-panel','compare-setting','compare-setting-text','compare-file','compare-summary','compare-plot','compare-note','compare-status','export-compare-csv'])assert.match(html,new RegExp(`id="${id}"`),id);
 assert.match(html,/003-compare\/compare\.mjs/);
 assert.match(html,/003-compare\/compare-view\.mjs/);
 assert.match(html,/PROTOTYPE 0\.(7|8|9|10|11)/);
 assert.match(html,/benchtrace\.prototype\.(7|8|9|10|11)/);
 assert.match(html,/spectrum-comparison\.csv/);
});
