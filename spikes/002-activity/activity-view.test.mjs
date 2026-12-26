import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyseWindows,parseWav} from '../001-core/wave.mjs';
import {analyseActivityWindows} from './activity.mjs';
import {renderActivity,serializeActivityRunsCsv,serializeActivityIntervalStatsCsv} from './activity-view.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this._text='';this.hidden=false;this.disabled=false;this.className='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
 set textContent(value){this._text=String(value);this.children=[];}
 appendChild(child){this.children.push(child);return child;}
 replaceChildren(...children){this._text="";this.children=[...children];}
 setAttribute(name,value){this.attributes[name]=String(value);}
}
function document(){
 const ids=['activity-panel','activity-summary','activity-ranges','activity-note','activity-envelope','activity-stats','activity-stats-note','export-activity-csv','export-activity-stats-csv'];
 const nodes=new Map(ids.map(id=>[id,new Element('div',id)]));
 return {defaultView:{innerWidth:1440},createElement:tag=>new Element(tag),createElementNS:(ns,tag)=>new Element(tag),getElementById:id=>{if(!nodes.has(id))throw new Error('missing '+id);return nodes.get(id);}};
}
function result(){const signals=Float64Array.from({length:64},(_,i)=>(i>=16&&i<32)||(i>=48)?1:0);return analyseActivityWindows(analyseWindows(signals,{sampleRateHz:16,fftSize:16,windowCount:4}),{thresholdRatio:.2});}
function bundledActivity(thresholdRatio=.2){
 const parsed=parseWav(readFileSync(new URL('../../samples/rms-intervals-silence-tone.wav',import.meta.url)));
 return analyseActivityWindows(analyseWindows(parsed.channels[0],{sampleRateHz:parsed.sampleRateHz,fftSize:512,windowCount:2}),{thresholdRatio});
}


test('the activity chart uses readable compact geometry for narrow viewports',()=>{
 const doc=document();doc.defaultView.innerWidth=390;
 renderActivity(doc,result(),{compact:true});
 const svg=doc.getElementById('activity-envelope');
 assert.equal(svg.attributes.viewBox,'0 0 400 160');
 assert.equal(svg.attributes['data-layout'],'compact');
 const bars=svg.children.filter(e=>e.attributes.class==='activity-bar'||e.attributes.class==='activity-bar active');
 assert.equal(bars.length,4);
 assert.equal(bars[0].attributes.x,'27.5');
 assert.equal(bars[1].attributes.x,String(55/2+16/64*705/2));
 assert.equal(bars[1].attributes.width,String(16/64*705/2));
 const captions=svg.children.filter(e=>e.tagName==='text').map(e=>e.textContent);
 assert.ok(captions.includes('20% of max window RMS'));
 assert.ok(captions.includes('Frames; RMS, not calibrated'));
 doc.defaultView.innerWidth=1440;renderActivity(doc,result(),{compact:false});
 assert.equal(svg.attributes.viewBox,'0 0 800 160');
 assert.equal(svg.attributes['data-layout'],'standard');
 const gated=analyseActivityWindows(analyseWindows(Float64Array.from({length:32},(_,i)=>i%16===0?1:0),{sampleRateHz:16,fftSize:16,windowCount:2}),{thresholdRatio:0.1234567});
 renderActivity(doc,gated,{compact:true});
 assert.ok(svg.children.some(e=>e.tagName==='text'&&e.textContent==='12.346% of max window RMS'));
 // The column observer can override a stale/missing window resize event.
 renderActivity(doc,result(),{compact:true});
 assert.equal(svg.attributes.viewBox,'0 0 400 160');
});

test('activity charts bound percentage precision in both layouts without changing the analysis',()=>{
 const doc=document();
 const analysis=analyseActivityWindows(analyseWindows(Float64Array.from({length:32},(_,i)=>i%16===0?1:0),{sampleRateHz:16,fftSize:16,windowCount:2}),{thresholdRatio:0.1234567});
 const svg=doc.getElementById('activity-envelope');
 renderActivity(doc,analysis,{compact:false});
 assert.ok(svg.children.some(e=>e.tagName==='text'&&e.textContent==='12.346% of maximum measured window RMS'));
 renderActivity(doc,analysis,{compact:true});
 assert.ok(svg.children.some(e=>e.tagName==='text'&&e.textContent==='12.346% of max window RMS'));
 assert.equal(analysis.thresholdRatio,0.1234567);
 assert.match(serializeActivityRunsCsv(analysis),/,0\.1234567,/);
});

test('activity gate geometry uses threshold RMS on the same scale as the bars',()=>{
 const doc=document(),svg=doc.getElementById('activity-envelope');
 const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
 const original=bundledActivity();
 assert.equal(original.thresholdRms,0.07070819175661516);
 renderActivity(doc,original,{compact:false});
 let activeBar=svg.children.find(e=>e.attributes.class==='activity-bar active');
 let gate=svg.children.find(e=>e.attributes.class==='activity-threshold');
 close(Number(activeBar.attributes.y),92.64590412169242);
 close(Number(gate.attributes.y1),120.92918082433849);
 assert.ok(Number(gate.attributes.y1)>Number(activeBar.attributes.y),'the 20% gate is below the active bar in SVG screen coordinates');
 renderActivity(doc,bundledActivity(1),{compact:false});
 activeBar=svg.children.find(e=>e.attributes.class==='activity-bar active');
 gate=svg.children.find(e=>e.attributes.class==='activity-threshold');
 close(Number(activeBar.attributes.y),92.64590412169242);
 close(Number(gate.attributes.y1),Number(activeBar.attributes.y));
 const silent=analyseActivityWindows(analyseWindows(new Float64Array(32),{sampleRateHz:16,fftSize:16,windowCount:2}));
 renderActivity(doc,silent,{compact:false});
 gate=svg.children.find(e=>e.attributes.class==='activity-threshold');
 assert.equal(gate.attributes.y1,'128');
 assert.equal(gate.attributes.y2,'128');
});

test('the activity view presents actual active ranges and their measured threshold',()=>{
 const doc=document(),analysis=result();
 assert.doesNotThrow(()=>renderActivity(doc,analysis));
 assert.equal(doc.getElementById('activity-panel').hidden,false);
 assert.equal(doc.getElementById('activity-ranges').children.length,2);
 const text=doc.getElementById('activity-summary').children.map(e=>e.textContent).join(' ');
 assert.match(text,/20%/);
 assert.match(text,/maximum/);
 assert.equal(doc.getElementById('export-activity-csv').disabled,false);
 assert.match(doc.getElementById('activity-note').textContent,/not precise keying|not.*exact.*keying/i);
 const bars=doc.getElementById('activity-envelope').children.filter(e=>e.attributes.class==='activity-bar active');
 assert.equal(bars.length,2);
 assert.match(doc.getElementById('activity-ranges').children[0].textContent,/16.*32/);
 const labels=doc.getElementById('activity-envelope').children.filter(e=>e.tagName==='text');
 const frameLabel=labels.find(e=>e.textContent.startsWith('Frame indices;'));
 assert.ok(frameLabel.textContent.length<=49,'Frame caption must fit the chart instead of running outside its viewBox');
});

test('the statistics block renders ordinary HTML rows below the interval list',()=>{
 const doc=document(),analysis=result();
 renderActivity(doc,analysis,{compact:false});
 const rows=doc.getElementById('activity-stats').children;
 assert.equal(rows.length,6,'count, frames, duration, shortest, longest, mean');
 const labels=rows.map(row=>row.children[0].textContent);
 const values=rows.map(row=>row.children[1].textContent);
 assert.match(labels[0],/Merged intervals/);
 assert.equal(values[0],'2');
 assert.match(labels[1],/Distinct active source frames/);
 assert.equal(values[1],'32');
 assert.match(labels[2],/Derived duration/);
 assert.match(values[2],/2000(\.0+)? ms from 16 Hz/);
 assert.match(labels[3],/Shortest interval/);
 assert.equal(values[3],'16 frames / 1000.0000 ms from sample rate');
 assert.match(labels[4],/Longest interval/);
 assert.equal(values[4],'16 frames / 1000.0000 ms from sample rate');
 assert.match(labels[5],/Mean interval/);
 assert.equal(values[5],'16 frames / 1000.0000 ms from sample rate');
 const note=doc.getElementById('activity-stats-note').textContent;
 assert.match(note,/sample rate/);
 assert.match(note,/not wall-clock/);
 assert.match(note,/not.*keying|on-air/i);
 assert.equal(doc.getElementById('export-activity-stats-csv').disabled,false,'the accepted statistics enable the separate stats CSV download');
 // Compact layout: the labelled-row structure is unchanged, still HTML, no overflow vector.
 doc.replaceChildren===undefined; // no-op guard; view must not depend on layout mode for these rows
 renderActivity(doc,analysis,{compact:true});
 const compactRows=doc.getElementById('activity-stats').children;
 assert.equal(compactRows.length,6);
 assert.equal(compactRows[1].children[1].textContent,'32');
 const silent=analyseActivityWindows(analyseWindows(new Float64Array(32),{sampleRateHz:16,fftSize:16,windowCount:2}));
 renderActivity(doc,silent,{compact:false});
 assert.equal(doc.getElementById('activity-stats').children.length,6,'even the silent input keeps the labelled rows');
 assert.equal(doc.getElementById('activity-stats').children[0].children[1].textContent,'0');
 assert.equal(doc.getElementById('activity-stats').children[3].children[1].textContent,'0 frames / 0.0000 ms from sample rate');
 assert.match(doc.getElementById('activity-stats-note').textContent,/No active interval/);
});

test('invalid statistics input throws without touching the rendered accepted result',()=>{
 const doc=document(),analysis=result();
 renderActivity(doc,analysis,{compact:false});
 const before=doc.getElementById('activity-stats').children.map(row=>row.textContent);
 assert.throws(()=>renderActivity(doc,null,{compact:false}));
 assert.throws(()=>renderActivity(doc,{rows:analysis.rows,ranges:'broken',sampleRateHz:analysis.sampleRateHz},{compact:false}));
 const after=doc.getElementById('activity-stats').children.map(row=>row.textContent);
 assert.deepEqual(after,before,'a rejected render leaves the accepted statistics block unchanged');
});

test('activity CSV exports only computed runs plus real frame unions and newlines',()=>{
 const csv=serializeActivityRunsCsv(result());
 const rows=csv.trimEnd().split('\n');
 assert.equal(rows.length,3);
 assert.match(rows[0],/^run_index,start_frame,end_frame_exclusive,start_time_seconds/);
 assert.ok(rows[1].startsWith('0,16,32,1,2,16,1,'));
 assert.ok(rows[2].startsWith('1,48,64,3,4,16,1,'));
 assert.match(csv,/threshold_ratio/);
 const quiet=analyseActivityWindows(analyseWindows(new Float64Array(16),{sampleRateHz:16,fftSize:16,windowCount:1}));
 assert.equal(serializeActivityRunsCsv(quiet).trimEnd().split('\n').length,1);
});

test('the interval statistics use a separate stats CSV that keeps the interval CSV untouched',()=>{
 const csv=serializeActivityRunsCsv(result());
 const rows=csv.trimEnd().split('\n');
 assert.equal(rows.length,3,'the original interval CSV keeps exactly its two computed runs and header');
 assert.match(rows[0],/^run_index,start_frame/);
 assert.doesNotMatch(csv,/^#/,'the interval CSV gains no comment header block');
 const statsCsv=serializeActivityIntervalStatsCsv(result());
 const statRows=statsCsv.trimEnd().split('\n');
 assert.equal(statRows.length,2,'a stats header plus one bounded summary row');
 assert.match(statRows[0],/^model,interval_count,active_source_frames,active_duration_seconds,shortest_interval_source_frames,longest_interval_source_frames,mean_interval_source_frames,shortest_interval_seconds,longest_interval_seconds,mean_interval_seconds,sample_rate_hz,threshold_ratio$/);
 const values=statRows[1].split(',');
 assert.deepEqual(values.slice(0,3),['bounded-interval-statistics','2','32']);
 assert.ok(Math.abs(Number(values[3])-2)<1e-9);
 assert.deepEqual(values.slice(4,7),['16','16','16']);
 assert.ok(Math.abs(Number(values[9])-1)<1e-9,'mean interval seconds is derived from the sample rate');
 assert.equal(values[10],'16');
 assert.equal(values[11],'0.2');
 assert.match(statsCsv,/\n$/,'the stats CSV ends with a plain newline');
 const quiet=analyseActivityWindows(analyseWindows(new Float64Array(16),{sampleRateHz:16,fftSize:16,windowCount:1}));
 const quietRows=serializeActivityIntervalStatsCsv(quiet).trimEnd().split('\n');
 assert.equal(quietRows.length,2);
 assert.deepEqual(quietRows[1].split(',').slice(1,4),['0','0','0']);
});

test('responsive layout controller queues observer work and shares measured column layout',async()=>{
 const {createActivityLayoutController}=await import('./activity-view.mjs');
 assert.equal(typeof createActivityLayoutController,'function');
 function harness(withObserver){
  let width=560,observerCallback=null,resizeCallback=null,reads=0,nextFrame=0;
  const frames=new Map(),renders=[];
  const column={getBoundingClientRect(){reads+=1;return {width};}};
  const window={
   requestAnimationFrame(callback){nextFrame+=1;frames.set(nextFrame,callback);return nextFrame;},
   addEventListener(type,callback){assert.equal(type,'resize');resizeCallback=callback;}
  };
  if(withObserver)window.ResizeObserver=class{
   constructor(callback){observerCallback=callback;}
   observe(target){assert.equal(target,column);}
  };
  const controller=createActivityLayoutController({window,column,render:compact=>renders.push(compact)});
  return {
   controller,renders,frames,
   get reads(){return reads;},get observerCallback(){return observerCallback;},get resizeCallback(){return resizeCallback;},
   setWidth(value){width=value;},notify(){observerCallback([]);},resize(){resizeCallback();},
   flush(){const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback();}
  };
 }
 const observed=harness(true);
 assert.ok(observed.observerCallback);
 assert.equal(observed.resizeCallback,null,'window resize is not a competing writer while ResizeObserver exists');
 assert.equal(observed.reads,0);
 observed.controller.refresh();
 observed.controller.refresh();
 assert.deepEqual(observed.renders,[false,false],'source and unchanged-width threshold updates both use a 560px standard column');
 observed.setWidth(358);
 const readsBeforeNotifications=observed.reads;
 observed.notify();observed.notify();
 assert.equal(observed.reads,readsBeforeNotifications,'observer notifications do not synchronously measure or draw');
 assert.equal(observed.frames.size,1,'multiple notifications queue only one animation frame');
 assert.deepEqual(observed.renders,[false,false]);
 observed.flush();
 assert.deepEqual(observed.renders,[false,false,true]);
 observed.setWidth(560);observed.notify();observed.flush();
 assert.deepEqual(observed.renders,[false,false,true,false],'390 to 600px geometry transitions back to standard');
 observed.controller.refresh();
 assert.deepEqual(observed.renders,[false,false,true,false,false],'a threshold update cannot restore compact at the unchanged 560px column');
 observed.setWidth(570);observed.notify();observed.flush();
 assert.equal(observed.renders.at(-1),false,'a 570px column stays standard');
 observed.setWidth(358);observed.notify();observed.flush();
 observed.setWidth(574.203125);observed.notify();observed.flush();
 assert.deepEqual(observed.renders,[false,false,true,false,false,true,false],'390 and 1440px geometry round-trip without stale modes');
 const fallback=harness(false);
 assert.equal(fallback.observerCallback,null);
 assert.ok(fallback.resizeCallback,'window resize is the no-ResizeObserver fallback');
 fallback.controller.refresh();
 fallback.setWidth(358);fallback.resize();
 assert.deepEqual(fallback.renders,[false],'the fallback also defers drawing');
 assert.equal(fallback.frames.size,1);
 fallback.flush();
 assert.deepEqual(fallback.renders,[false,true],'fallback measures the same actual column');
});

test('the spectrum caption baseline reserves room for its rendered glyphs',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.match(html,/svgText\(55,16,'Power, dB relative to plotted maximum; −100 dB floor'\)/);
});

test('actual page exposes activity controls and imports the bounded modules',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 const view=readFileSync(new URL('./activity-view.mjs',import.meta.url),'utf8');
 assert.match(html,/createActivityLayoutController/);
 assert.doesNotMatch(html,/innerWidth\s*<\s*640/);
 assert.doesNotMatch(view,/innerWidth/);
 for(const id of ['activity-panel','activity-ratio','activity-summary','activity-envelope','activity-ranges','activity-note','activity-stats','activity-stats-note','export-activity-csv'])assert.match(html,new RegExp(`id="${id}"`));
 assert.match(html,/activity-interval-stats\.csv/,'the page offers the separate bounded statistics CSV');
 assert.match(html,/001-core\/wave\.mjs/);
 assert.match(html,/002-activity\/activity\.mjs/);
 assert.match(html,/002-activity\/activity-view\.mjs/);
 assert.match(html,/PROTOTYPE 0\.10/,'the page header carries the 0.10 prototype marker');
 assert.match(html,/benchtrace\.prototype\.10/,'the JSON export uses the 0.10 schema');
});
