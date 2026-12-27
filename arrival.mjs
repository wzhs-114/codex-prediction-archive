// A cache hit when entering an idle conversation is a restore, not delivery.
// Keep only turn identity and observation flags for the bound local editor.
// No text, persistent markers, or extra reads.
export function arrivalTracker(){
  let seen, eligible=false, delivered=false;
  function sameOwner(a,b){
    return a&&b&&a.accountId===b.accountId&&a.userId===b.userId&&
      a.threadId===b.threadId&&a.hostId===b.hostId;
  }
  function matches(scope){
    return sameOwner(scope,seen)&&seen.latestTurnId===scope.latestTurnId;
  }
  function observe(scope,boundary=false){
    if(boundary||!sameOwner(scope,seen)){
      seen=null;
      eligible=false;
      delivered=false;
    }
    if(!scope)return;
    if(!matches(scope)){
      // A running notification may arrive before the new turn is appended.
      eligible=!!seen?.running;
      delivered=false;
    }
    if(scope.running&&scope.previousTurnId!==scope.latestTurnId)eligible=true;
    seen=scope;
  }
  return {
    observe,
    empty(scope){if(matches(scope)&&!delivered)eligible=true},
    accept(scope){
      if(!matches(scope)||scope.running||scope.waiting||delivered)return false;
      delivered=true;
      return eligible;
    }
  };
}
