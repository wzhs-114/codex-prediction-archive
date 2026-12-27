// Desktop 48034. Reuse the existing thread's local submit target and native
// policy checks. No editor transaction, clipboard, draft snapshot or restore.
const active=new WeakSet();

export function localTarget(editor,node){
  let host=editor,key;
  while(host&&!(key=Object.keys(host).find(k=>k.startsWith('__reactFiber$'))))host=host.parentElement;
  if(!key)return null;
  const chain=[];
  for(let f=host[key];f;f=f.return)chain.push(f);
  const root=chain.at(-1),current=root?.stateNode?.current;
  if(!current||current!==root&&current!==root.alternate)return null;
  // React can reuse whole subtrees across updates. Follow the committed
  // child at each level instead of flipping the entire chain to alternate.
  let parent=current;
  for(let i=chain.length-2;i>=0;i--){
    const old=chain[i];
    let child=parent.child;
    while(child&&child!==old&&child!==old.alternate)child=child.sibling;
    if(!child)return null;
    parent=chain[i]=child;
  }
  let controls,controller;
  for(const f of chain){
    const p=f?.memoizedProps;
    if(!p)continue;
    if(p.composerController?.view?.dom===editor)controller=p.composerController;
    if(p.handleSubmit&&p.composerMode&&'submitBlockReason' in p)controls=p;
    if(!p.onSubmitLocal)continue;
    if(!controller||!controls)return null;
    // Find the native independent submission descriptor by identity, never
    // by hook index. New-chat, cloud and worktree targets cannot match.
    const matches=new Set();
    for(const row of f.updateQueue?.memoCache?.data??[]){
      for(const x of row)if(x?.scope?.node===node&&x.target?.submit===p.onSubmitLocal&&
        x.submitBlockState&&x.settings)matches.add(x);
    }
    if(matches.size!==1)return null;
    return {controller,controls,composer:p,config:[...matches][0]};
  }
  return null;
}

export async function submitPredictionOnly(req,node,editor,threadId,text,stillCurrent){
  const doc=editor.ownerDocument;
  if(doc.hidden||!doc.hasFocus()||!editor.isConnected||!text.trim()||active.has(node))return 'unsent';
  const found=localTarget(editor,node);
  if(!found)return 'unsent';
  const {controller,controls,composer,config}=found;
  const {target,settings,submitBlockState:block}=config;
  const scope=config.scope,route=scope.value,follow=block.followUp;
  if(!node.token||scope.chain?.get(node.token.id)!==node||node.value?.conversationId!==threadId||
     node.value?.routeConversationId!==threadId)return 'unsent';
  if(!threadId||route.kind!=='local'||route.placement!=='main'||route.conversationId!==threadId||
     route.routeConversationId!==threadId||follow?.type!=='local'||follow.localConversationId!==threadId||
     target.type!=='local'||target.executionOptions?.hostId!=='local'||settings.remoteProjectId!=null||
     settings.cloudThreadPrototype||block.isLocalModeOnRemoteHost||block.isRemoteProjectExecution||
     config.remoteWorkspaceBlockReason!=null||controls.composerMode!=='local'||
     controls.executionTargetHostId!=='local'||!controls.interactionsEnabled||controls.isInteractionBlocked||
     controls.isResumePending||controls.isStopping||controls.historyBlocksSubmit||controls.modelChangePending||
     controls.hasThreadResumeFailed||controls.submitDisabled||controls.sendBlockReasons||
     controls.submitBlockReason!=null&&controls.submitBlockReason!=='empty-message'||
     composer.disabled||composer.submitDisabledReasons||composer.isResponseInProgress||
     composer.isThreadHistoryLoading||composer.isThreadHandoffInProgress||
     !controller.isInputActive||controller.pendingSubmit||controller.view.isDestroyed||
     !controller.view.editable||controller.view.composing)return 'unsent';

  const gate=req('YbCW'),native=req('Bzit'),signals=req('XXLg');
  if(scope.get(signals.p)||gate.a({...block,isExistingThread:true,supportsImageInputs:config.supportsImageInputs,
     comment:null})!=null||native.N(scope,target)!=null)return 'unsent';
  // Allowlist settings. Never spread a prompt, attachment, or saved message
  // from the composer into this user's separate plain-text follow-up.
  const message={
    prompt:text,turnTrigger:'composer',preserveComposerDraft:true,
    collaborationMode:settings.collaborationMode,workspaceRoots:settings.workspaceRoots,
    additionalDeveloperInstructions:settings.additionalDeveloperInstructions,
    existingWorkspaceRoot:settings.existingWorkspaceRoot,localProjectId:settings.localProjectId,
    ideContext:null,addedFiles:[],fileAttachments:[],imageAttachments:[],commentAttachments:[],
    selectedTextAttachments:[],pastedTextAttachments:[],uploadedFileAttachments:[],
    mcpAppModelContextAttachments:[],responseTextAnnotations:[],appshotContexts:[],
    pullRequestChecks:[],pullRequestMergeConflict:null
  };
  const lock=scope.resolve(signals.bD);
  if(!stillCurrent()||scope.get(signals.p)||active.has(node))return 'unsent';
  active.add(node);
  try{
    lock.set(true);
    if(!stillCurrent())return 'unsent';
    // Ask for a confirmed native result. Do not provide a restoreMessage
    // that could replace the live draft after a transport failure.
    const result=await native.h(scope,target,message,{messagePolicy:{acceptLocally:false,queueModeOverride:'send-now'}});
    return result?.threadId===threadId&&result.turnId&&!result.messageResult?.duplicate&&
      result.messageResult?.status!=='queued'&&result.messageResult?.kind!=='steer'?'submitted':'unknown';
  }catch{return 'unknown'}
  finally{
    try{lock.set(false)}finally{active.delete(node)}
  }
}
