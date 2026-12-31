import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {workspaceSlots,pushSlice,transitionSlots,ambiguousIcons,candidateWidths,suppressedApplications,revealValue}=await import(
 `data:text/javascript,${encodeURIComponent(readFileSync(new URL('../displayPolicy.js',import.meta.url),'utf8'))}`);
test('ambiguity uses rendered identity, not application grouping',()=>{
 const entries=[{id:'firefox1',icon:'firefox'},{id:'firefox2',icon:'firefox'},
  {id:'firefox3',icon:'firefox'},{id:'clock',icon:'clock'},
  {id:'appA',icon:'fallback'},{id:'appB',icon:'fallback'}];
 assert.deepEqual([...ambiguousIcons(entries)],['firefox1','firefox2','firefox3','appA','appB']);
 assert.equal(ambiguousIcons([{id:'representative',icon:'firefox'}]).size,0);
});
test('counterfactual widths share space fairly, clamp at natural widths and retain usable minima',()=>{
 const e=[{minimum:44,natural:80},{minimum:44,natural:800},{minimum:44,natural:44}];
 assert.deepEqual(candidateWidths(e,300),[80,176,44]);
 assert.deepEqual(candidateWidths(e,80),[44,44,44]);
 assert.deepEqual(candidateWidths(e,1000),[80,800,44]);
 assert.deepEqual(candidateWidths([...e].reverse(),300),[44,176,80]);
});
test('suppression is application-wide, independent across shared icons and has a restore margin',()=>{
 const e=[{app:'A',title:true,required:70},{app:'A',title:true,required:60},
  {app:'B',title:true,required:45},{app:'C',title:false,required:500}];
 const readable=(m,w)=>w>=m.required;
 assert.deepEqual([...suppressedApplications(e,[69,80,50,44],new Set(),readable,2)],['A']);
 assert.deepEqual([...suppressedApplications(e,[71,80,50,44],new Set(['A']),readable,2)],['A']);
 assert.equal(suppressedApplications(e,[72,80,50,44],new Set(['A']),readable,2).size,0);
 // Repeated evaluation never uses the freed icon-only space as its input.
 const widths=[69,80,50,44];let previous=new Set();
 for(let n=0;n<20;n++){previous=suppressedApplications(e,widths,previous,readable,2);assert.deepEqual([...previous],['A']);}
});
test('focus reveal moves only the required distance and clamps after shrinking',()=>{
 assert.equal(revealValue(100,200,140,80,800),100);
 assert.equal(revealValue(100,200,80,80,800),80);
 assert.equal(revealValue(100,200,260,80,800),140);
 assert.equal(revealValue(100,200,50,400,800),100);
 assert.equal(revealValue(0,200,250,400,800),250);
 assert.equal(revealValue(500,200,100,80,250),50);
});

test('a complete short title can restore at its natural width without spare pixels',()=>{
 const entry={app:'short',title:true,fullNatural:50,required:50};
 assert.equal(suppressedApplications([entry],[50],new Set(['short']),(m,w)=>w>=m.required,2).size,0);
});

test('departures keep their slots and reorders invert current visual offsets', () => {
 const task = (visualWidth, translation_x = 0) => ({visualWidth, translation_x, assignedWidth: 60, opacity: 180});
 const a = task(40, 4), b = task(22), c = task(80, -6), d = task(0);
 const slots = transitionSlots([a,b,c], [c,a,d], false);
 assert.deepEqual(slots.map(s => s.task), [c,b,a,d]);
 assert.deepEqual(slots.map(s => s.target), [60,0,60,60]);
 assert.deepEqual(slots.map(s => s.offset), [56,-40,-98,0]);
 assert.deepEqual(transitionSlots([a,b,c], [c,a,d], true).map(s => s.offset), [-68,40,106,0]);
 assert.deepEqual(transitionSlots([b], [], false).map(s => s.target), [0]);
 assert.equal(transitionSlots([], [d], false)[0].width, 0);
});

const button = (visualWidth, assignedWidth = visualWidth) =>
 ({visualWidth, assignedWidth, translation_x: 0, opacity: visualWidth ? 255 : 0});

test('opposite pushes share a moving boundary, including unequal groups and RTL', () => {
 const a = button(60), b = button(40), c = button(0, 30), d = button(0, 50);
 for (const rtl of [false, true]) for (const direction of [1, -1]) {
  const slots = workspaceSlots([a,b], [c,d], rtl, direction);
  const physical = rtl ? slots.reverse() : slots;
  const names = physical.map(s => s.task);
  assert.equal([a,b].includes(names[0]), direction > 0);
  for (let step = 0; step <= 100; step++) {
   const p = step / 100;
   const slices = physical.map(s => pushSlice(s, p));
   assert.equal(slices.reduce((sum, s) => sum + s.size, 0), 100 - step + 80 - Math.round(80 * (1-p)));
   slices.forEach(({size, cut}, i) => {
    assert.ok(size >= 0 && cut >= 0 && size + cut <= physical[i].full);
    if (size > 0 && cut > 0) assert.equal(size + cut, physical[i].full);
   });
  }
 }
 assert.deepEqual(workspaceSlots([a,b], [c,d], false, 1).map(s => pushSlice(s, 0.5)),
  [{size:10,cut:50},{size:40,cut:0},{size:30,cut:0},{size:10,cut:0}]);
});

test('shared anchors, interrupted slices, empty edges and reorder fallback', () => {
 const a = {...button(32,80), cut:48, fullWidth:80}, pin = button(45), b = button(0,70);
 const slots = workspaceSlots([a,pin], [b,pin], false, 1);
 assert.deepEqual(slots.map(s => s.task), [a,b,pin]);
 assert.deepEqual(pushSlice(slots[0], 0), {size:32,cut:48});
 assert.deepEqual(pushSlice(slots[0], 0.5), {size:16,cut:64});
 assert.equal(slots[2].total, undefined);
 const reversed = workspaceSlots([a,b,pin], [a,pin], false, -1);
 assert.equal(reversed[0].cut,48);
 assert.equal(reversed[0].width,32);
 assert.equal(reversed[0].target,80);
 assert.equal(workspaceSlots([a,pin], [pin,a], false, 1), null);
 assert.deepEqual(pushSlice(workspaceSlots([], [b], false, -1)[0], 0.5), {size:35,cut:35});
 assert.deepEqual(pushSlice(workspaceSlots([pin], [], false, -1)[0], 0.5), {size:22,cut:0});
});

test('vacant outer edges travel without crossing a shared button', () => {
 const pin = button(40), a = button(0,72);
 assert.equal(workspaceSlots([pin], [pin,a], false, 1)[1].offset,72);
 a.visualWidth = 72;
 assert.equal(workspaceSlots([pin,a], [pin], false,-1)[1].endOffset,72);
 a.translation_x = 32;
 const b = button(0,50);
 assert.equal(workspaceSlots([a], [b], false,1)[1].offset,32);
});
