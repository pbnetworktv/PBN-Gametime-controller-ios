import test from 'node:test';
import assert from 'node:assert/strict';
import {createTowelHold} from '../src/towel-hold.js';
import {towelPoint,captainTimeout,fieldPointKey} from '../src/towel-flow.js';
function harness(){
  let time=0,index=0;const timers=new Map(),calls=[],changes=[],errors=[];
  const hold=createTowelHold({begin:async()=>({holdId:'hold-'+(++index)}),commit:async id=>{calls.push(['commit',id]);return {requestId:id};},cancel:async id=>calls.push(['cancel',id]),onChange:value=>changes.push(value),onError:error=>errors.push(error),now:()=>time,setTimer:fn=>{timers.set(++index,fn);return index;},clearTimer:id=>timers.delete(id)});
  const advance=async ms=>{time+=ms;const jobs=[...timers.values()];timers.clear();jobs.forEach(fn=>fn());await Promise.resolve();};
  return {hold,calls,changes,errors,advance};
}
test('a continuous hold displays 4,3,2,1 and sends exactly once after four seconds',async()=>{
  const h=harness();await h.hold.start();
  for(let i=0;i<3;i++)await h.advance(1000);
  assert.deepEqual(h.changes.filter(c=>c.holding&&!c.connecting).map(c=>c.remaining),[4,3,2,1]);assert.equal(h.calls.length,0);
  await h.advance(999);assert.equal(h.calls.length,0);await h.advance(1);assert.equal(h.calls.filter(c=>c[0]==='commit').length,1);
  await h.advance(5000);assert.equal(h.calls.filter(c=>c[0]==='commit').length,1);
});
test('releasing after three seconds resets the entire duration',async()=>{
  const h=harness();await h.hold.start();await h.advance(3000);h.hold.release();await h.advance(2000);assert.equal(h.calls.filter(c=>c[0]==='commit').length,0);
  await h.hold.start();await h.advance(3999);assert.equal(h.calls.filter(c=>c[0]==='commit').length,0);await h.advance(1);assert.equal(h.calls.filter(c=>c[0]==='commit').length,1);
  assert.equal(h.calls.filter(c=>c[0]==='cancel').length,1);
});
test('releasing while the server is starting a hold cancels its late response',async()=>{
  let resolve,commits=0;const canceled=[];
  const hold=createTowelHold({begin:()=>new Promise(done=>resolve=done),commit:()=>commits++,cancel:id=>canceled.push(id)});
  const pending=hold.start();hold.release();resolve({holdId:'late'});await pending;assert.deepEqual(canceled,['late']);assert.equal(commits,0);
});
test('a second finger cannot restart or shorten the hold',async()=>{
  const h=harness();await h.hold.start();await h.advance(2500);await h.hold.start();await h.advance(1499);assert.equal(h.calls.length,0);await h.advance(1);assert.equal(h.calls[0][0],'commit');
});
const controller=()=>({phase:'POINT_LIVE',gameMs:60000,breakDefaultMs:120000,activeAnchor:{kind:'game',startedAt:100,startingMs:60000},pointHistory:[],activeMatch:{id:'m1',leftTeamId:'a',rightTeamId:'b',leftTeam:'Alpha',rightTeam:'Bravo',leftPhysicalTeamId:'b',rightPhysicalTeamId:'a',leftScore:2,rightScore:1}});
test('toweling follows the team after swapping pits and freezes without awarding a point',()=>{
  const c=controller(),before=structuredClone(c),next=towelPoint(c,'b',55000,{id:'request',source:'PHONE'});
  assert.deepEqual(c,before);assert.equal(next.lastTowel.teamName,'Bravo');assert.equal(next.lastTowel.teamId,'b');assert.equal(next.phase,'POINT_STOPPED_WAITING_DECISION');assert.equal(next.activeAnchor,null);assert.equal(next.gameMs,55000);assert.equal(next.activeMatch.leftScore,2);assert.equal(next.activeMatch.rightScore,1);assert.equal(next.pointDraft.kind,null);assert.equal(next.pointDraft.id,'request');
  assert.throws(()=>towelPoint(next,'b',54000),/live play/);
});
test('unknown teams and stopped games cannot towel; new points have distinct keys',()=>{
  const c=controller();assert.throws(()=>towelPoint(c,'outsider',50000));assert.throws(()=>towelPoint({...c,phase:'GAME_PAUSED'},'a',50000));
  assert.notEqual(fieldPointKey(c),fieldPointKey({...c,activeAnchor:{...c.activeAnchor,startedAt:101}}));
});
test('captain timeout extends the running break and consumes only its assigned team allowance',()=>{
  const c={...controller(),phase:'BREAK_RUNNING',breakMs:15000,timeoutsUsed:{a:0,b:0},activeAnchor:{kind:'break',startedAt:100,startingMs:30000}};
  const terms={timeoutsPerTeam:1,timeoutSeconds:60};
  const next=captainTimeout(c,terms,'b',12000,{id:'timeout-1',nowMs:200});
  assert.deepEqual(next.timeoutsUsed,{a:0,b:1});assert.equal(next.breakMs,72000);assert.equal(next.activeAnchor.startingMs,72000);assert.equal(next.activeAnchor.startedAt,200);assert.equal(next.lastTeamTimeout.teamId,'b');assert.equal(next.activeMatch.rightScore,1);
  assert.throws(()=>captainTimeout(next,terms,'b',72000),/no timeouts/);assert.throws(()=>captainTimeout(controller(),terms,'a',15000),/between points/);
  assert.throws(()=>captainTimeout(c,terms,'unknown',15000));assert.throws(()=>captainTimeout(c,{timeoutsPerTeam:0,timeoutSeconds:60},'a',15000));
});

test('a dashboard towel awards the opposite team once after pits have swapped',()=>{
 const c=controller(),next=towelPoint(c,'b',55000,{id:'dashboard-call',awardPoint:true});
 assert.equal(next.phase,'POINT_CONFIRMED');assert.equal(next.activeMatch.leftScore,3);
 assert.equal(next.activeMatch.rightScore,1);assert.equal(next.pointHistory.length,1);
 assert.equal(next.lastTowel.id,'dashboard-call');assert.equal(next.pointConfirmation.scoringTeamId,'a');
 assert.throws(()=>towelPoint(next,'b',55000,{id:'dashboard-call',awardPoint:true}),/live play/);
});
test('field timeout cutoff is inclusive at ten seconds',()=>{
 const c=controller();c.phase='BREAK_RUNNING';const terms={timeoutsPerTeam:1,timeoutSeconds:45};
 assert.equal(captainTimeout(c,terms,'a',10000).breakMs,55000);
 assert.throws(()=>captainTimeout(c,terms,'a',9999),/10 seconds/);
 c.activeAnchor={kind:'break',startedAt:1000,startingMs:11000};
 const delivered=captainTimeout(c,terms,'a',9150,{timeoutAt:2000,nowMs:2850});
 assert.equal(delivered.breakMs,54150);assert.equal(delivered.timeoutsUsed.a,1);
});
