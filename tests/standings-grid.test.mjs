import test from 'node:test';
import assert from 'node:assert/strict';
import {controllerHarness} from './companion-harness.mjs';

test('split-deck standings show scores by team, side switches, ties, live games and corrections',async t=>{
  const h=await controllerHarness();t.after(h.close);
  const s=h.local(), c=s.controller;
  s.event.eventType='Paintball tournament';
  s.divisions=[{id:'d',name:'D5',teamNames:s.teams}];
  s.tournamentPlan=h.window.PbnTournamentPlanner.defaults({divisions:s.divisions},'2026-12-30','2026-12-30',['Field 1']);
  s.schedule=Array.from({length:5},(_,i)=>({...s.schedule[0],divisionId:'d',phase:'PRELIM',leftEntryId:'a',rightEntryId:'b',id:'g'+i,date:'2026-12-30',time:'0'+(i+1)+':00'}));
  const match=(i,l,r,complete=true)=>({id:'g'+i,leftScore:l,rightScore:r,complete,leftEntryId:'a',rightEntryId:'b'});
  c.completedMatches={g0:match(0,4,0),g1:{...match(1,3,2),leftEntryId:'b',rightEntryId:'a'},g2:match(2,1,1)};
  c.activeMatch=match(3,2,0,false);c.inactiveMatch=null;c.phase='POINT_LIVE';
  const doc=h.window.document;
  const row=name=>Array.from([...doc.querySelectorAll('.fm-results tbody tr')].find(r=>r.cells[0].textContent.includes(name)).cells,x=>x.textContent).slice(1,7);
  h.api.route('standings');
  assert.equal(doc.querySelector('.fm-division h2')?.textContent,'D5');
  assert.deepEqual(row('Alpha'),['1–1 1 T','4–0','2–3','1–1','2–0 LIVE','—']);
  assert.deepEqual(row('Bravo'),['1–1 1 T','0–4','3–2','1–1','0–2 LIVE','—']);
  c.inactiveMatch=match(0,2,1,false);
  h.api.route('standings');
  assert.deepEqual(row('Alpha').slice(0,2),['0–1 1 T','2–1 LIVE']);
});
test('basic events show a completed game from each perspective',async t=>{
  const h=await controllerHarness();t.after(h.close);
  const s=h.local();Object.assign(s.controller.activeMatch,{complete:true,leftScore:2,rightScore:4});
  h.api.route('standings');
  const rows=[...h.window.document.querySelectorAll('.fm-results tbody tr')];
  assert.deepEqual(rows.map(r=>[r.cells[1].textContent,r.cells[2].textContent]),[['1–0','4–2'],['0–1','2–4']]);
});
