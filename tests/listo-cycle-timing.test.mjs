import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const js=ts.transpileModule(fs.readFileSync('src/lib/listoCycleTiming.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {averageDirtyVacancyMinutes,listoCycleTiming,minutesUntilCleaning,isBedForTerminalCounts}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const nowMs=Date.parse('2026-12-11T16:00:00Z');
const input={answerId:'21',availableRaw:'2026-12-11T09:00:00',startedRaw:'2026-12-11T09:45:00',nowMs};
const timing=listoCycleTiming(input);
assert.deepEqual(timing,{source_available_at:'2026-12-11T12:00:00.000Z',cleaning_started_at:'2026-12-11T12:45:00.000Z'});
assert.equal(minutesUntilCleaning(timing.source_available_at,timing.cleaning_started_at),45);
assert.equal(minutesUntilCleaning('2026-12-11T23:50:00-03:00','2026-12-12T00:20:00-03:00'),30);
assert.equal(minutesUntilCleaning(null,timing.cleaning_started_at),null);
assert.equal(minutesUntilCleaning('invalid',timing.cleaning_started_at),null);
assert.equal(minutesUntilCleaning(timing.cleaning_started_at,timing.source_available_at),null);
for(const raw of ['2026-12-11','2026-12-11T00:00:00','2026-12-12T12:00:00','invalid']) assert.equal(listoCycleTiming({...input,availableRaw:raw}).source_available_at,null);
const previous={last_answer_id:'21',...timing};
assert.deepEqual(listoCycleTiming({...input,availableRaw:null,startedRaw:null,previous}),timing);
assert.deepEqual(listoCycleTiming({...input,answerId:'22',availableRaw:null,startedRaw:null,previous}),{source_available_at:null,cleaning_started_at:null});
assert.equal(listoCycleTiming({...input,availableRaw:'2026-12-11T10:00:00'}).source_available_at,null);
assert.equal(isBedForTerminalCounts({bed_number:'Leito 701',external_id:'listo:answer:bed:701'}),true);
assert.equal(isBedForTerminalCounts({bed_number:'Box 71',external_id:'listo:box:bed:71'}),false);
assert.equal(isBedForTerminalCounts({bed_number:'Leito 71',external_id:'listo:box:bed:71'}),false);
console.log('Listo source timing, cycle isolation, overnight delay and bed-only metrics passed');

const bed = { bed_number: "Leito 1114", external_id: "listo:answer:1", ...timing };
const shift = Date.parse(timing.cleaning_started_at);
const mean = (rows) => averageDirtyVacancyMinutes(rows, shift, nowMs);
const ineligible = [
  { ...bed, external_id: "listo:box:bed:1" },
  { ...bed, bed_number: "Box 69" },
  { ...bed, external_id: "snapshot:last-completed:1" },
  { ...bed, external_id: "listo:desmont:1" },
  { ...bed, source_available_at: null },
  { ...bed, source_available_at: "2026-12-11" },
  { ...bed, cleaning_started_at: null },
  { ...bed, cleaning_started_at: "invalid" },
  { ...bed, cleaning_started_at: new Date(shift - 1).toISOString() },
  { ...bed, cleaning_started_at: new Date(nowMs + 1).toISOString() },
  { ...bed, source_available_at: new Date(shift + 1).toISOString() },
];
assert.equal(mean([]), null);
assert.equal(mean(ineligible), null);
assert.equal(mean([...ineligible, bed]), 45);
assert.equal(mean([{ ...bed, source_available_at: timing.cleaning_started_at }]), 0);
assert.equal(mean([bed, { ...bed, external_id: "listo:answer:2", bed_number: "Leito 1418",
  source_available_at: "2026-12-11T12:30:00Z" }]), 30);
