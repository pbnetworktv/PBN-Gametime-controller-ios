import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const api = {};
new Function('window','document',readFileSync(new URL('../src/result-cards.js',import.meta.url),'utf8'))(api,{currentScript:{src:''}});
const {cards} = api.PbnResultCards;
const state = {
  event:{name:'Practice',registrationProfile:{competitionType:'PRACTICE'}},
  tournamentPlan:{divisions:[{divisionId:'d',name:'D4'}]},
  scheduleDraft:{playoffRules:{d:{cut:3,count:4,perBracket:true}}},
  standings:[{divisionId:'d',teams:[3,5,4,1,2,6].map(i=>({teamId:'d-team-'+i,name:'T'+i}))}],
  schedule:[{id:'one',divisionId:'d',phase:'PRELIM',left:'T3',right:'T1',leftEntryId:'d-team-3',rightEntryId:'d-team-1'}]
};
const one={complete:true,leftEntryId:'d-team-1',rightEntryId:'d-team-3',leftScore:2,rightScore:5};
assert.deepEqual(cards(state,{one:{...one,complete:false}}),[]);
const [board,score]=cards(state,{one});
assert.deepEqual(score.scores,[5,2]);
assert.equal(score.practice,true);
assert.equal(board.cut,2);
assert.deepEqual(board.rows.map(t=>t.name),['T3','T1','T2','T5','T4','T6']);
assert.equal(board.rows[1].losses,1);
assert.equal(cards(state,{one:{...one,leftScore:5}})[0].rows[0].draws,1);
state.schedule.push({...state.schedule[0],id:'two',phase:'PLAYOFF',roundLabel:'Final',winnerTeamId:'d-team-3'});
const playoff=cards(state,{one,two:{...one,rightScore:2}});
assert.equal(playoff[1].overtime,0);
assert.equal(playoff[0].played,1);
assert.equal(playoff[0].rows[0].draws,0);
console.log('Result card checks passed');
