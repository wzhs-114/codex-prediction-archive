import test from 'node:test';
import assert from 'node:assert/strict';
import {attach} from './desktop.mjs';

// The real desktop insert path with an immutable editor document and a
// synthetic footer. No clipboard, app process, DOM globals or network.
async function fixture(t){
  let ui,frame,timeout,clicks=0;
  const win=Object.assign(new EventTarget(),{
    performance:{now:()=>0},
    requestAnimationFrame(fn){frame=fn;return 1},cancelAnimationFrame(){frame=null},
    setTimeout(fn){timeout=fn;return 2},clearTimeout(){timeout=null},
    getComputedStyle:()=>({visibility:'visible',opacity:'1'})
  });
  const button={getAttribute:()=>'Send',matches:()=>false,closest:()=>null,
    getBoundingClientRect:()=>({width:20,height:20,left:0,top:0}),contains:n=>n===button,
    click(){clicks++;win.dispatchEvent(new Event('blur'))}};
  const box={isConnected:true,contains:()=>true,querySelectorAll:()=>[button]};
  const doc={defaultView:win,hasFocus:()=>true,querySelectorAll:()=>[editor],elementFromPoint:()=>button};
  const editor={ownerDocument:doc,isConnected:true,getClientRects:()=>[1],matches:()=>true,
    closest:s=>s.includes('ComposerLayoutRoot-')?box:null};
  const content=text=>({text,eq(other){return this.text===other.text}});
  const transaction=doc=>({doc,docChanged:true,setMeta(){return this},scrollIntoView(){return this}});
  const view={dom:editor,editable:true,focus(){},hasFocus:()=>true,
    state:{doc:content('draft '),selection:{$cursor:{}},get tr(){return transaction(this.doc)}},
    dispatch(tr){this.state.doc=tr.doc}};
  const composerController={isInputActive:true,view,
    createTextInsertionTransaction:(state,text)=>transaction(content(state.doc.text+text))};
  editor.__reactFiber$fixture={memoizedProps:{composerController}};
  const scope={accountId:'a',userId:'u',hostId:'local',enabled:true,threadId:'t',latestTurnId:'r'};
  const reader=attach(editor,{scope:()=>scope,subscribe:()=>()=>{},
    read:async()=>({sourceTurnId:'r',text:'prediction'})},{
    mount:options=>{ui=options;return {update(){},destroy(){}}}
  });
  t.after(reader.close);
  await new Promise(setImmediate);
  return {button,view,win,frame:()=>frame(),timeout:()=>timeout(),clicks:()=>clicks,
    submit:copy=>ui.insert('prediction','current',()=>true,false,copy)};
}

test('timeout after insertion reports a draft and checks immutable identity, not cursor changes',async t=>{
  const f=await fixture(t);
  f.button.matches=()=>true;
  const result=f.submit();
  f.frame();f.timeout();
  const saved=await result;
  assert.equal(saved.status,'inDraft');
  assert.equal(f.view.state.doc.text,'draft prediction');
  f.view.state.selection={};
  assert.equal(saved.unchanged(),true);
  f.view.state.doc={};
  assert.equal(saved.unchanged(),false);
  assert.equal(f.clicks(),0);
});

test('a native click that moves focus is still one request, while editing cancels before the click',async t=>{
  const f=await fixture(t);
  const result=f.submit(e=>e.type==='pointerdown');
  f.win.dispatchEvent(new Event('pointerdown'));
  f.frame();
  assert.equal(await result,'submitted');
  assert.equal(f.clicks(),1);
  const pending=f.submit();
  f.win.dispatchEvent(new Event('beforeinput'));
  assert.equal((await pending).status,'inDraft');
  assert.equal(f.clicks(),1);
});

test('a native exception after the click starts requires checking the conversation',async t=>{
  const f=await fixture(t);
  f.button.click=()=>{throw Error('offline')};
  const result=f.submit();
  f.frame();
  assert.equal((await result).status,'checkDraft');
  assert.equal(f.view.state.doc.text,'draft prediction');
});
