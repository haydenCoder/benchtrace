import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseSpectrum} from '../001-core/wave.mjs';
import {analyseSpectralPeaks} from './peaks.mjs';
import {renderSpectralPeaks,serializeSpectralPeaksCsv} from './peaks-view.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this._text='';this.hidden=false;this.disabled=false;this.className='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
 set textContent(value){this._text=String(value);this.children=[];}
 appendChild(child){this.children.push(child);return child;}
 replaceChildren(...children){this._text="";this.children=[...children];}
 setAttribute(name,value){this.attributes[name]=String(value);}
 get firstChild(){return this.children[0]??null;}
}
// Minimal querySelector so the bounded view can find thead/tbody inside the
// stubbed table exactly like the real DOM would.
class TableElement extends Element {
 querySelector(selector){
  if(selector==='thead')return this.children.find(child=>child.attributes['data-role']==='thead')??null;
  if(selector==='tbody')return this.children.find(child=>child.attributes['data-role']==='tbody')??null;
  return null;
 }
}
function document(){
 const ids=['peak-panel','peak-summary','peak-plot','peak-note','export-peak-csv'];
 const nodes=new Map(ids.map(id=>[id,new Element('div',id)]));
 const table=new TableElement('table');
 table.appendChild(Object.assign(new TableElement('thead'),{attributes:{'data-role':'thead'}}));
 table.appendChild(Object.assign(new TableElement('tbody'),{attributes:{'data-role':'tbody'}}));
 nodes.set('peak-table',table);
 return {defaultView:{innerWidth:1440},createElement:tag=>new Element(tag),createElementNS:(ns,tag)=>new Element(tag),getElementById:id=>{if(!nodes.has(id))throw new Error('missing '+id);return nodes.get(id);}};
}
function tone(frequencyHz,amplitude=0.5){return Float64Array.from({length:512},(_,i)=>amplitude*Math.sin(2*Math.PI*frequencyHz*i/16000));}
function peaks(count=5){return analyseSpectralPeaks(analyseSpectrum(tone(1000),{sampleRateHz:16000}),{peakCount:count});}
function silent(){return analyseSpectralPeaks(analyseSpectrum(new Float64Array(512),{sampleRateHz:16000}),{peakCount:5});}

test('the peak table renders ordinary-HTML ranked rows and bounded chart geometry',()=>{
 const doc=document(),result=peaks();
 renderSpectralPeaks(doc,result,{compact:false});
 assert.equal(doc.getElementById('peak-panel').hidden,false);
 const rows=doc.getElementById('peak-table').querySelector('tbody').children;
 assert.equal(rows.length,5);
 const first=rows[0].children.map(cell=>cell.textContent);
 assert.deepEqual(first.slice(0,3),['1','32','1000.000 Hz']);
 assert.equal(first[3],'1.000000000');
 assert.ok(first[4].includes('0.000 dB'));
 const labels=rows[0].children.map(cell=>cell.dataset.label);
 assert.deepEqual(labels,['Rank','Bin','Frequency','Normalized power','Relative dB']);
 const summary=doc.getElementById('peak-summary').children.map(e=>e.textContent).join(' ');
 assert.match(summary,/Requested peak rows/);
 assert.match(summary,/File peak bin 32, 1000\.000 Hz/);
 assert.match(summary,/Per-bin compared entries 257/);
 const svg=doc.getElementById('peak-plot');
 assert.equal(svg.attributes.viewBox,'0 0 800 210');
 assert.equal(svg.attributes['data-layout'],'standard');
 assert.match(svg.attributes['aria-label'],/not a calibrated/);
 const bars=svg.children.filter(e=>e.attributes.class==='peak-bar');
 assert.equal(bars.length,5);
 assert.equal(Number(bars[0].attributes.height),140,'rank 1 is the full-scale file peak');
 const tickZero=svg.children.find(e=>e.tagName==='text'&&e.textContent==='0'&&e.attributes.x==='8');
 assert.ok(tickZero,'the normalized-power axis must show its 0 baseline');
 const binLabels=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(binLabels.includes('32'),'bin indices stay labelled under their bars');
 assert.ok(binLabels.includes('Bin indices; normalized power, not calibrated amplitude'),'the bottom caption stays on its own line below the bin labels');
 assert.match(doc.getElementById('peak-note').textContent,/not calibrated volts, RF power, radio reception, microphone capture or on-air/);
 assert.equal(doc.getElementById('export-peak-csv').disabled,false);
});

test('compact geometry halves x coordinates and keeps captions inside the 400-unit viewBox',()=>{
 const doc=document(),svg=doc.getElementById('peak-plot');
 renderSpectralPeaks(doc,peaks(),{compact:true});
 assert.equal(svg.attributes.viewBox,'0 0 400 210');
 assert.equal(svg.attributes['data-layout'],'compact');
 const bars=svg.children.filter(e=>e.attributes.class==='peak-bar');
 assert.equal(bars.length,5);
 assert.equal(Number(bars[0].attributes.width),694/5*0.45/2);
 assert.ok(Number(bars[0].attributes.x)<(55+694)/2,'compact bars stay inside the halved plot');
 const captions=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(captions.includes('Peak rows vs file peak'),'the compact caption must fit the 400-unit chart');
 assert.ok(!captions.includes('0.5'),'compact drops the 0.5 tick so the label cannot collide with the first bar');
 assert.ok(captions.includes('Bin indices; not calibrated'));
 assert.ok(captions.every(text=>text.length<=46),'compact captions must fit the 400-unit chart');
 for(const text of svg.children.filter(e=>e.tagName==='text'))assert.ok(Number(text.attributes.x)<390,'compact text renders inside the 400-unit viewBox');
 renderSpectralPeaks(doc,peaks(),{compact:false});
 assert.equal(svg.attributes.viewBox,'0 0 800 210','the standard layout must remain reachable after a compact render');
});

test('a status-only result keeps labelled structure and disables the CSV without inventing rows',()=>{
 const doc=document(),result=silent();
 renderSpectralPeaks(doc,result,{compact:false});
 assert.equal(doc.getElementById('peak-panel').hidden,false);
 const rows=doc.getElementById('peak-table').querySelector('tbody').children;
 assert.equal(rows.length,0,'no peak row is claimed for a silent analysis');
 const summary=doc.getElementById('peak-summary').children.map(e=>e.textContent).join(' ');
 assert.match(summary,/Computed peak rows 0/);
 assert.match(summary,/no measurable non-DC peak/);
 const svg=doc.getElementById('peak-plot');
 assert.equal(svg.children.filter(e=>e.attributes.class==='peak-bar').length,0);
 const labels=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(labels.includes('No measurable non-DC spectrum'));
 assert.match(doc.getElementById('peak-note').textContent,/stays empty rather than inventing rows/);
 assert.equal(doc.getElementById('export-peak-csv').disabled,true);
 assert.equal(serializeSpectralPeaksCsv(result).trimEnd().split('\n').length,1);
});

test('invalid render input throws without touching the previously drawn table',()=>{
 const doc=document(),result=peaks();
 renderSpectralPeaks(doc,result,{compact:false});
 const table=doc.getElementById('peak-table').querySelector('tbody');
 const before=table.children.map(row=>row.textContent);
 assert.throws(()=>renderSpectralPeaks(doc,null,{compact:false}));
 assert.throws(()=>renderSpectralPeaks(doc,{model:'bounded spectral peak table',status:'computed',peaks:'broken',requestedPeakCount:5,binCount:257,frequencyStepHz:62.5},{compact:false}));
 const after=table.children.map(row=>row.textContent);
 assert.deepEqual(after,before,'a rejected render leaves the accepted peak table unchanged');
 const csv=serializeSpectralPeaksCsv(result);
 assert.equal(csv.trimEnd().split('\n').length,6);
});

test('actual page wires the peak panel into the accepted-source flow',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 const view=readFileSync(new URL('./peaks-view.mjs',import.meta.url),'utf8');
 for(const id of ['peak-panel','peak-count','peak-count-setting','peak-summary','peak-plot','peak-table','peak-note','export-peak-csv'])assert.match(html,new RegExp(`id="${id}"`),id);
 assert.match(html,/peak-count-setting/);
 assert.match(html,/analyseSpectralPeaks/);
 assert.match(view,/COMPACT_SCALE/);
 assert.match(html,/PROTOTYPE 0\.11/,'the page header carries the 0.11 prototype marker');
 assert.match(html,/benchtrace\.prototype\.11/,'the JSON export uses the 0.11 schema');
});
