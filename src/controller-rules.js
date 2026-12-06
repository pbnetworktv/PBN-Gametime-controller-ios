export function controllerDeckStyle(configured, hasInactiveMatch) {
  if (/^single(?:[ -]deck)?$/i.test(String(configured ?? "").trim())) return "single";
  return hasInactiveMatch ? "split" : "single";
}

export function raceToComplete(match, format, pointLimit, deckStyle) {
  const limit = Number(pointLimit);
  return String(format).toLowerCase() === "race-to" && deckStyle !== "split" && Number.isInteger(limit) && limit > 0 && limit <= 7 && Math.max(match.leftScore, match.rightScore) >= limit && match.leftScore !== match.rightScore;
}

export function applyMatchTerms(controller,terms){
 if(!terms)return controller;
 const next=structuredClone(controller),gameMs=terms.mode==='TIMED'?terms.matchMinutes*60000:43200000;
 next.matchTerms=structuredClone(terms);next.gameMs=gameMs;next.breakMs=terms.breakSeconds*1000;next.breakDefaultMs=next.breakMs;next.timeoutsUsed={};
 if(next.activeMatch)next.activeMatch.gameMs=gameMs;if(next.inactiveMatch)next.inactiveMatch.gameMs=gameMs;
 return next;
}
export function useTeamTimeout(controller,terms,side,remaining,atTap=remaining){
 if(!terms||!['READY','BREAK_RUNNING','BREAK_PAUSED'].includes(controller.phase))throw new Error('Timeouts can be called between points.');
 if (!(remaining > 0 && atTap >= 10000)) throw new Error('Timeouts close below 10 seconds on the break clock.');
    const teamId=side==='left'?controller.activeMatch.leftPhysicalTeamId:controller.activeMatch.rightPhysicalTeamId;
 const used=controller.timeoutsUsed?.[teamId]||0;if(used>=terms.timeoutsPerTeam)throw new Error('This team has no timeouts remaining.');
 const next=structuredClone(controller);next.timeoutsUsed={...next.timeoutsUsed,[teamId]:used+1};next.breakMs=remaining+terms.timeoutSeconds*1000;return next;
}

/** Mercy is an optional positive, whole-point difference (not a race-to score). */
export function parseMercyRuleLead(value){
 if(value==null||String(value).trim()==="")return null;
 const lead=Number(value);
 if(!Number.isInteger(lead)||lead<1||lead>1000)throw Error("Enter a whole-number mercy lead from 1 to 1000, or leave it blank.");
 return lead;
}
export function mercyRuleLead(event){
 if(!event||event.coinChallenge||event.agreementRevision||!(event.eventType==="Paintball tournament"||event.source==="local"))return null;
 const lead=event.matchTerms?.mercyRuleLead??(event.source==="local"&&!event.matchTerms?event.mercyRuleLead:undefined);
 return typeof lead==="number"&&Number.isInteger(lead)&&lead>=1&&lead<=1000?lead:null;
}
export function mercyRuleReached(match,event){
 const lead=mercyRuleLead(event);
 return lead!==null&&Number.isInteger(match?.leftScore)&&Number.isInteger(match?.rightScore)&&Math.abs(match.leftScore-match.rightScore)>=lead;
}
