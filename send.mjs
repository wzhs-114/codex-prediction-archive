// Called only after the user's trusted click and the editor's own insert
// transaction. No simulated Enter, deferred host submission, queue or retry.
const sendNames=new Set(['发送','发送消息','傳送','傳送訊息','Send','Send message']);
const selector='[data-composer-footer-responsive] button.bg-composer-primary';
function nativeSend(box,doc,win){
  const candidates=[...box.querySelectorAll(selector)].filter(b=>{
    if(!sendNames.has(b.getAttribute('aria-label')?.trim())||
        b.matches(':disabled,[aria-disabled=true]')||b.closest('[hidden],[inert],[aria-hidden=true]'))return false;
    const rect=b.getBoundingClientRect(),style=win.getComputedStyle(b);
    return rect.width>0&&rect.height>0&&style.visibility==='visible'&&Number(style.opacity)>0&&
      b.contains(doc.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2));
  });
  return candidates.length===1?candidates[0]:null;
}

export function submitInserted(editor,controller,expected,stillCurrent,isCopy){
  const doc=editor.ownerDocument,win=doc.defaultView,view=controller.view;
  const box=editor.closest('[class*="ComposerLayoutRoot-"]');
  if(!box)return 'unsent';
  return new Promise(resolve=>{
    let frame,timer,done=false,invoked=false;
    const start=win.performance.now();
    const events=['pointerdown','keydown','beforeinput','compositionstart','pagehide'];
    function finish(status){
      if(done)return;
      done=true;
      win.cancelAnimationFrame(frame);
      win.clearTimeout(timer);
      for(const name of events)win.removeEventListener(name,cancel,true);
      win.removeEventListener('blur',cancel);
      resolve(status);
    }
    function cancel(event){
      if(invoked||event&&isCopy?.(event))return;
      // A second press on the already locked action cannot start another
      // send and should not cancel the first one before its next frame.
      if(event?.type==='pointerdown'&&event.composedPath().some(node=>
        node.matches?.('button[data-action="insert"][data-status="sending"]:disabled')))return;
      finish('unsent');
    }
    function ready(){
      if(done)return;
      try{
        if(win.performance.now()-start>350||doc.hidden||!doc.hasFocus()||
           !box.isConnected||!box.contains(editor)||!controller.isInputActive||
           controller.pendingSubmit||view!==controller.view||view.dom!==editor||
           view.isDestroyed||!view.editable||view.composing||!view.hasFocus()||
           !view.state.doc.eq(expected)||!stillCurrent())return cancel();
        const button=nativeSend(box,doc,win);
        if(!button){
          // The empty composer may still show the voice button for one paint.
          frame=win.requestAnimationFrame(ready);
          return;
        }
        // One native click is the end of our responsibility. Delivery and any
        // host confirmation flow remain with the app.
        // Native confirmation UI can synchronously move focus. Once the
        // click begins, reporting "not sent" would invite a duplicate.
        invoked=true;
        try{button.click();finish('submitted')}
        catch{finish('unknown')}
      }catch{cancel()}
    }
    for(const name of events)win.addEventListener(name,cancel,true);
    win.addEventListener('blur',cancel);
    timer=win.setTimeout(cancel,350);
    frame=win.requestAnimationFrame(ready);
  });
}
