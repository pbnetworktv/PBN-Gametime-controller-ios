import {adjustPointScore,beginPointDraft,commitPointDraft,selectPointType,previewPointScore} from './point-flow.js';
import {useTeamTimeout} from './controller-rules.js';
export const fieldPointKey=c=>[c?.activeMatch?.id,c?.activeAnchor?.startedAt??'stopped',c?.pointHistory?.length??0].join(':');
export function towelPoint(controller,teamId,remainingMs,metadata={}){
  const match=controller?.activeMatch;
  if(controller?.phase!=='POINT_LIVE'||!match||![match.leftTeamId,match.rightTeamId].includes(teamId))throw Error('Towel is available for an assigned team during live play.');
  const next=beginPointDraft(controller,remainingMs,metadata);
  next.breakMs=next.nextBreakMs??next.breakDefaultMs;
  next.lastTowel={id:metadata.id??next.pointDraft.id,pointId:next.pointDraft.id,matchId:match.id,teamId,teamName:teamId===match.leftTeamId?match.leftTeam:match.rightTeam,at:metadata.at??new Date().toISOString(),source:metadata.source??'OPERATOR'};
  const side=teamId===match.leftPhysicalTeamId?'right':'left';
  const before=previewPointScore(next,side);
  const staged=adjustPointScore(selectPointType(next,'approve'),side,1);
  if(previewPointScore(staged,side)!==before+1)throw Error('The opponent has reached the score limit.');
  return commitPointDraft(staged,{at:next.lastTowel.at}).controller;
}
export function captainTimeout(controller,terms,teamId,remainingMs,metadata={}){
  const match=controller?.activeMatch;
  if(!match||![match.leftTeamId,match.rightTeamId].includes(teamId))throw Error('Choose a team in the active match.');
  const side=teamId===match.leftPhysicalTeamId?'left':teamId===match.rightPhysicalTeamId?'right':null;
  if(!side)throw Error('The team is not assigned to a pit.');
  const anchor = controller.activeAnchor;
  const atTap = Number.isFinite(metadata.timeoutAt) && anchor?.kind === "break"
    ? anchor.startingMs - Math.max(0, metadata.timeoutAt - anchor.startedAt) : remainingMs;
  const next = useTeamTimeout(controller, terms, side, remainingMs, atTap);
  if(next.phase==='BREAK_RUNNING')next.activeAnchor={kind:'break',startedAt:metadata.nowMs??Date.now(),startingMs:next.breakMs};
  next.lastTeamTimeout={id:metadata.id,matchId:match.id,teamId,teamName:teamId===match.leftTeamId?match.leftTeam:match.rightTeam,at:metadata.at??new Date().toISOString(),source:metadata.source??'OPERATOR'};
  return next;
}
