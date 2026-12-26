import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseWav,measureSamples} from '../001-core/wave.mjs';
import {summarizeFileMetadata} from './metadata.mjs';
import {renderFileMetadata,serializeFileMetadataCsv} from './metadata-view.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.dataset={};this._text='';this.hidden=false;this.disabled=false;this.className='';}
 get textContent(){return this._text+this.children.map(child=>child.textContent).join(' ');}
 set textContent(value){this._text=String(value);this.children=[];}
 appendChild(child){this.children.push(child);return child;}
 replaceChildren(...children){this._text='';this.children=[...children];}
 setAttribute(name,value){this.attributes[name]=String(value);}
}
function document(){
 const ids=['metadata-panel','metadata-summary','metadata-note','export-metadata-csv'];
 const nodes=new Map(ids.map(id=>[id,new Element('div',id)]));
 return {createElement:tag=>new Element(tag),getElementById:id=>{if(!nodes.has(id))throw new Error('missing '+id);return nodes.get(id);}};
}
function accepted(){return parseWav(readFileSync(new URL('../../samples/spectral-compare-1000hz.wav',import.meta.url)));}
function metadata(options={}){return summarizeFileMetadata(accepted(),{channelIndex:0,...options});}

test('the metadata panel renders ordinary HTML labelled rows for every bounded field',()=>{
 const doc=document(),result=metadata();
 renderFileMetadata(doc,result,{compact:false});
 assert.equal(doc.getElementById('metadata-panel').hidden,false);
 const summary=doc.getElementById('metadata-summary').children.map(entry=>entry.textContent).join(' ');
 for(const label of ['Container size','Sample rate','Bit depth','Channel count','Channel layout','Total frames','Derived duration','Selected channel','Peak sample value','Peak sample frame index'])assert.ok(summary.includes(label),`the summary must label ${label}`);
 assert.match(summary,/1,068 bytes/);
 assert.match(summary,/16,000 Hz/);
 assert.match(summary,/16-bit integer PCM/);
 assert.match(summary,/Channel count 1 /);
 assert.match(summary,/mono/);
 assert.match(summary,/512 frames/);
 assert.match(summary,/32\.0000 ms from the 16000 Hz sample rate/);
 assert.match(summary,/Peak sample value/);
 assert.match(summary,/Frame \d+ \(zero-based/);
 assert.match(doc.getElementById('metadata-note').textContent,/not measured time/);
 assert.match(doc.getElementById('metadata-note').textContent,/RF, radio reception, calibrated voltage, microphone capture, on-air timing or hardware behavior/);
 assert.equal(doc.getElementById('export-metadata-csv').disabled,false);
});

test('stereo input labels channel 2 and a bounded second channel instead of inventing a layout',()=>{
 const left=Array.from({length:64},()=>12000),right=Array.from({length:64},()=>-6000);
 const bytes=Buffer.alloc(44+64*4);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVE',8);
 bytes.write('fmt ',12);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);
 bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(8000*4,28);bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);
 bytes.write('data',36);bytes.writeUInt32LE(64*4,40);
 for(let frame=0;frame<64;frame++){bytes.writeInt16LE(left[frame],44+frame*4);bytes.writeInt16LE(right[frame],44+frame*4+2);}
 const parsed=parseWav(bytes);
 const doc=document();
 renderFileMetadata(doc,summarizeFileMetadata(parsed,{channelIndex:1}),{compact:false});
 const summary=doc.getElementById('metadata-summary').children.map(entry=>entry.textContent).join(' ');
 assert.match(summary,/stereo left-right/);
 assert.match(summary,/Channel 2 \(right\)/);
 assert.equal(doc.getElementById('metadata-note').textContent.length>0,true);
 assert.equal(doc.getElementById('export-metadata-csv').disabled,false);
});

test('invalid render input throws without touching the previously drawn rows',()=>{
 const doc=document(),result=metadata();
 renderFileMetadata(doc,result,{compact:false});
 const before=doc.getElementById('metadata-summary').children.map(entry=>entry.textContent);
 assert.throws(()=>renderFileMetadata(doc,null,{compact:false}));
 assert.throws(()=>renderFileMetadata(doc,{model:'wrong',status:'computed'},{}),/bounded calculated file metadata/);
 assert.throws(()=>renderFileMetadata(doc,{...result,model:'bounded-file-metadata-summary',containerBytes:'many'},{}),/container bytes/);
 const after=doc.getElementById('metadata-summary').children.map(entry=>entry.textContent);
 assert.deepEqual(after,before,'a rejected render leaves the accepted metadata rows unchanged');
 const csv=serializeFileMetadataCsv(result);
 assert.equal(csv.trimEnd().split('\n').length,2);
});

test('the rendered values match the accepted summary numbers exactly',()=>{
 const doc=document(),result=metadata();
 renderFileMetadata(doc,result,{compact:false});
 const summary=doc.getElementById('metadata-summary').children.map(entry=>entry.textContent).join(' ');
 assert.ok(summary.includes(result.containerBytes.toLocaleString()));
 assert.ok(summary.includes(`${result.totalFrames} frames`));
 assert.ok(summary.includes(`Peak sample value ${result.peakSampleValue.toFixed(8)}`));
 assert.ok(summary.includes(`Peak sample frame index Frame ${result.peakSampleFrameIndex}`));
 assert.ok(summary.includes(result.channelLayout));
});

test('actual page wires the file metadata panel into the accepted-source flow',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 const view=readFileSync(new URL('./metadata-view.mjs',import.meta.url),'utf8');
 for(const id of ['metadata-panel','metadata-summary','metadata-note','export-metadata-csv'])assert.match(html,new RegExp(`id="${id}"`),id);
 assert.match(html,/href="\.\/metadata\.css"/);
 assert.match(html,/006-metadata\/metadata\.mjs/);
 assert.match(html,/006-metadata\/metadata-view\.mjs/);
 assert.match(html,/summarizeFileMetadata/);
 assert.match(html,/benchtrace-file-metadata\.csv/);
 assert.match(html,/fileMetadata/,'the accepted JSON carries the bounded fileMetadata key');
 assert.match(html,/PROTOTYPE 0\.11/,'the page header carries the 0.11 prototype marker');
 assert.match(html,/benchtrace\.prototype\.11/,'the JSON export uses the 0.11 schema');
 assert.match(view,/not measured time/);
});
