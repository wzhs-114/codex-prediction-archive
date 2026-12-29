// The dock lives in the prediction panel's shadow tree. Measure the native
// toolbar without changing its contents or reserving space in its layout.
const dockStyles=`
  .surface[data-dock]{container-type:normal;opacity:1!important;pointer-events:none}
  .surface[data-dock] :is(.sheet,.toggle){pointer-events:auto}
  .surface[data-quiet] .toggle:not(:hover):not(:focus-visible){opacity:0}
  .surface[data-dock] .toggle{
    position:absolute;bottom:0;right:0;width:auto;height:28px;border-radius:10px 10px 0 0;
    padding:0 7px;gap:5px;border-bottom:0;box-shadow:none;color:var(--soft)
  }
  .surface[data-dock] .toggle :is(.icon-arrow,.name),.surface[data-dock] .availability::before{display:none}
  .surface[data-dock] .toggle .icon-mark{display:block;width:16px;height:16px;color:inherit}
  .surface[data-dock] .availability{margin:0}
  .surface[data-dock]:not([data-dock=label]) .availability{position:absolute;clip-path:inset(50%);width:1px;overflow:hidden}
  .surface[data-dock] .toggle:has(.ready){color:var(--accent)}
  .surface[data-dock=inside] .toggle{
    top:0;left:0;bottom:auto;right:auto;width:28px;border:0;border-radius:50%;background:transparent;padding:0
  }
  .surface[data-dock=inside] .toggle:hover{background:var(--hover)}
  .surface[data-dock=inside] .toggle[aria-expanded=true]{background:var(--wash)}
  .surface[data-inline-idle=dim] .toggle:not(:hover):not(:focus-visible):not([aria-expanded=true]){opacity:.45}
  .surface[data-inline-idle=bright] .toggle{color:var(--ink)}
  .surface[data-inline-ready] .toggle::after{
    content:'';position:absolute;top:4px;right:4px;width:5px;height:5px;background:currentColor;
    border-radius:50%;box-shadow:0 0 0 1.5px var(--dock-bg)
  }
  .surface[data-dock] .sheet{right:0;bottom:0;top:auto;left:auto;border-radius:14px 14px 8px 8px}
  .surface[data-dock] .sheet.flush{border-bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0}
  .surface[data-dock] .sheet.reader{
    display:flex;flex-direction:row;container-type:normal;align-items:center;
    width:max-content;gap:3px;padding:4px 7px 4px 8px;overflow:hidden;box-shadow:0 -3px 12px #0001
  }
  /* Full width keeps the editor's text inset and the actions on the right.
     Only the reader grows. Settings and the history list keep their own size. */
  .surface[data-dock] .sheet.reader.match-width{
    width:var(--dock-width);padding-left:calc(var(--dock-inset) - 1px)
  }
  .surface[data-dock] .sheet.reader.match-width.flush{
    background:var(--dock-bg);border-top-left-radius:var(--dock-radius);
    border-top-right-radius:var(--dock-radius);box-shadow:inset 0 -1px var(--rule),0 -3px 12px #0001
  }
  /* Paint the same inset ring past the join without moving the reader,
     expanding its hit area or touching the host's focus styling. */
  .surface[data-dock] .sheet.reader.match-width.flush.joined-frame{
    isolation:isolate;overflow:clip;overflow-clip-margin:border-box 2px;
    background:transparent;border-color:transparent;box-shadow:none
  }
  .sheet.reader.joined-frame::before{
    content:'';position:absolute;pointer-events:none;z-index:-1;
    inset:calc(-1 * var(--dock-border)) calc(-1 * var(--dock-border)) -5px;
    /* Clip only at the parent. Clipping twice dims one side on half pixels. */
    border-radius:inherit;background:var(--dock-bg);box-shadow:var(--dock-ring)
  }
  .sheet.reader.joined-frame .empty{justify-content:flex-start}
  .sheet.reader.joined-frame::after{
    content:'';position:absolute;pointer-events:none;bottom:0;height:1px;
    inset-inline:0;background:var(--rule)
  }
  .sheet.reader.match-width :is([data-content],.empty){order:-1;margin-left:0;text-align:start}
  .sheet.reader.match-width:not(.stacked) :is([data-content],.empty){flex:1 1 0}
  .sheet.reader.match-width.stacked :is([data-content],.empty){padding-inline:0}
  .sheet.reader.match-width .bar [data-action=settings]{margin-left:0}
  .sheet.reader.match-width.stacked .bar [data-action=settings]{margin-left:auto}
  .reader .bar,.reader .foot{display:contents}
  .reader .bar button,.reader .foot button{align-self:flex-end;height:28px;min-height:28px;flex:none}
  .reader [data-content],.reader .empty{order:3;flex:0 1 auto;min-width:0;min-height:0;margin-inline:6px 9px;
    padding:0;max-height:var(--reading-limit);line-height:var(--dock-line);font-size:var(--dock-size);
    font-family:var(--dock-font);font-weight:var(--dock-weight);letter-spacing:var(--dock-spacing);color:var(--dock-ink)}
  .reader .empty{display:flex;align-items:center;font-size:13px;color:var(--soft)}
  .reader .empty svg,.reader .foot>.ready{display:none}
  .reader [data-action=current]{order:0}
  .reader [data-action=history]{order:1;gap:4px;font-size:12px;color:var(--accent);padding-inline:4px}
  .reader [data-action=back]{order:2}
  .reader [data-action=expand]{order:4}
  .reader .bar [data-action=settings]{order:5;margin-left:auto;width:28px;font-size:16px;color:var(--soft);padding:0}
  .reader .foot [data-action=copy]{order:6;margin:0;width:28px;padding:0}
  .reader .foot [data-action=copy] span{position:absolute;clip-path:inset(50%);width:1px;overflow:hidden}
  .reader .foot [data-action=copy] svg{display:block}
  .reader .foot [data-action=copy][data-part=yes]{color:var(--accent)!important;background:var(--wash)!important}
  .sheet .bar [data-action=fold]{order:7;width:26px;padding:0;color:var(--soft)}
  .surface[data-dock] .reader .foot [data-action=insert]{order:8;min-width:66px;width:66px;height:28px;gap:4px;
    color:var(--dock-fg);background:var(--dock-action);border-radius:8px;font-size:13px}
  .surface[data-dock] .reader.joined-frame .foot [data-action=insert]{
    /* Scale from the 37px action row (28px control, 8px padding, 1px
       border). Neither a longer draft nor a wrapped prediction changes it. */
    border-radius:min(12px,calc(var(--dock-radius) * 28 / 37))
  }
  .surface[data-dock] .reader:lang(en) .foot [data-action=insert]{width:80px}
  .surface[data-dock] .reader.stacked:lang(en) .foot [data-action=insert]{width:68px;font-size:12px}
  .surface[data-dock] .reader.stacked:lang(en) .foot [data-action=insert] svg{display:none}
  .surface[data-dock] .reader.stacked .bar [data-action=current]{max-width:60px;text-overflow:ellipsis;overflow:hidden;display:block}
  .reader.stacked [data-action=expand]{max-width:45px}
  .surface[data-dock] .reader .foot [data-action=insert]:hover:enabled{background:var(--dock-solid)}
  .surface[data-dock] .reader .foot [data-action=insert]:disabled{background:var(--hover);color:var(--soft)}
  .surface[data-dock] .reader .foot [data-action=insert]:is([data-status=caret],[data-status=composing],[data-status=error]){
    background:var(--hover);color:var(--error)}
  .reader [data-action=insert][data-only] svg,
  .reader [data-action=insert]:not([data-status=idle]) svg{display:none}
  .reader [data-action=insert]:is([data-status=sending],[data-status=submitted],[data-status=unsent]) span{font-size:12px}
  .reader [data-action=insert][data-only] span{font-size:12px;white-space:nowrap}
  .reader [data-action=insert]:is([data-status=unknown],[data-status=unsent]) span{color:var(--error)}
  .reader [data-action=insert]:is([data-status=composing],[data-status=caret],[data-status=error]) span{font-size:12px}
  .surface[data-dock] .reader.stacked{display:flex;flex-wrap:wrap;width:var(--dock-width);row-gap:5px}
  .reader.stacked [data-content],.reader.stacked .empty{order:-1;flex:1 0 100%;margin:0;padding:2px 4px}
  .reader.stacked [data-action=history] span{display:none}
  /* If two rows would clip the actions, retain the same right edge and
     put the scrollable prediction and compact actions on a single line. */
  .surface[data-dock] .reader.stacked.shallow{flex-wrap:nowrap;row-gap:0;padding:3px;gap:1px}
  .reader.stacked.shallow :is([data-content],.empty){flex:1 1 0;padding:0 2px;min-width:0}
  .reader.stacked.shallow .bar [data-action=history]{width:24px;min-width:24px}
  .reader.stacked :is(.bar,.foot) button:not(.copy){font-size:12px;padding-inline:3px}
  .surface[data-dock] .settings .dock-note{font-size:12px;color:var(--soft);padding:2px 8px}
  .surface[data-dock] .settings .group button{font-size:13px}
  .surface[data-dock] .settings .group>span{min-width:4.5em}
  .surface[data-dock] .sheet:not(.reader) .bar{flex-wrap:wrap}
  .surface[data-dock] .sheet:not(.reader) .foot{justify-content:flex-start}
`;

function freeDockSlot(box,host,win,footer){
  if(!footer)return null;
  const rect=box.getBoundingClientRect();
  const permissions=footer.querySelector('[data-composer-navigation-target="permissions"]');
  const model=footer.querySelector('[data-composer-navigation-target="reasoning"]');
  const left=permissions?.getBoundingClientRect(),right=model?.getBoundingClientRect();
  if(!left?.width||!right?.width||left.height<24||Math.abs(left.bottom-right.bottom)>5)return null;
  const x=left.right+3,y=left.top+left.height/2-14;
  if(x<rect.left||x+32>right.left||y<rect.top||y+28>rect.bottom)return null;
  const visible=n=>{
    const b=n.getBoundingClientRect();
    if(!b.width||!b.height||b.top>=y+28||b.bottom<=y)return null;
    const s=win.getComputedStyle(n);
    return s.visibility==='visible'&&s.opacity!=='0'?b:null;
  };
  for(const child of footer.querySelectorAll('button,[role=button],[role=img],svg,canvas,input,select,a,[tabindex],span')){
    const b=visible(child);
    if(!b||b.right<=left.right+.5||b.left>=x+32||child.contains(permissions))continue;
    if(child.matches('span')&&child.childElementCount)continue;
    return null;
  }
  for(const dx of [1,14,27])for(const dy of [2,14,26]){
    const node=win.document.elementsFromPoint(x+dx,y+dy).find(el=>el!==host);
    // The app shell above the footer can carry tabindex=-1. Only the actual
    // hit target and its ancestors inside the toolbar consume this space.
    if(!node||!footer.contains(node)||footer.contains(node.closest('button,[tabindex],[role=button],a,input,select'))||
       node.shadowRoot||node.childElementCount===0&&node.childNodes.length)return null;
  }
  return {x,y};
}

export function createDock({concealed,doc,win,editor,host,root,surface,toggle,sheet,bar,foot,content,settings,historyButton,
  current,gear,copyButton,insertButton,previousLabel,expand,availability,storage,action,element,icon,position,onToggle,render,get}){
  const box=editor.closest('[class*="ComposerLayoutRoot-"]')??editor.closest('[data-composer-input]');
  if(!box)return null;
  const data={
    zh:{width:'展开宽度',fit:'自适应',wide:'同宽',entry:'入口样式',inside:'内嵌图标 · Beta',icon:'右上角图标',label:'右上角就绪',opening:'展开方式',auto:'自动展开',manual:'手动展开',
      delivery:'按钮操作',draft:'只输入',send:'一键发送',only:'只发预测',
      onlyHint:'只发送面板里的预测，草稿、选区和附件留在输入框里。对话运行时不可用。',
      sendHint:'点「发送」会将预测插入光标处，连同草稿和附件一起发送。对话运行时只输入。',
      idle:'内嵌图标',bright:'常亮',dim:'无预测时淡化',hide:'无预测时隐藏',
      fallback:'底栏空位不足，暂用右上角图标。',fold:'收起预测',history:'历史预测',ready:'就绪',none:'暂无'},
    en:{width:'Width',fit:'Fit content',wide:'Full width',entry:'Entry',inside:'Inline · Beta',icon:'Top right icon',label:'Top right status',opening:'Open',auto:'Automatically',manual:'On click',
      delivery:'Action',draft:'Insert only',send:'One-click send',only:'Send prediction only',
      onlyHint:'Send only the prediction. Keep your draft, selection and attachments. Unavailable during a reply.',
      sendHint:'Send inserts the prediction and submits the entire draft with attachments. During a reply it only inserts.',
      idle:'Inline icon',bright:'Always visible',dim:'Dim when empty',hide:'Hide when empty',
      fallback:'Toolbar full. Using the top right icon for now.',fold:'Collapse',history:'History',ready:'Ready',none:'None'}
  };
  const values={entry:['inside','icon','label'],width:['fit','wide'],opening:['auto','manual'],idle:['bright','dim','hide'],delivery:['draft','send','only']};
  const prefs={entry:'label',width:'wide',opening:'auto',idle:'bright',delivery:'draft'};
  // Preserve old explicit layouts as defaults until each new choice is set.
  try{
    const layout=storage?.getItem('cpa.layout');
    if(['minimal','standard','wide'].includes(layout)){
      prefs.entry=layout==='minimal'?'icon':'label';
      prefs.width=layout==='wide'?'wide':'fit';
      prefs.opening='manual';
    }
    if(storage?.getItem('cpa.timing')==='hidden')prefs.opening='manual';
  }catch{}
  element(root,'style',{},dockStyles);
  const rows=[];
  const old=[...settings.querySelectorAll('.group')];
  old[1].hidden=true;
  for(const [key,choices] of Object.entries(values)){
    const save='cpa.'+key;
    try{const saved=storage?.getItem(save);if(choices.includes(saved))prefs[key]=saved}catch{}
    const row=element(settings,'div',{class:'group',role:'group'});
    const label=element(row,'span');
    const buttons=choices.map(value=>{
      const button=action(row,key+'-'+value,'',()=>{
        prefs[key]=value;
        try{storage?.setItem(save,value)}catch{}
        render();
      });
      return {button,value};
    });
    settings.insertBefore(row,old[0]);
    rows.push({key,label,buttons});
  }
  const warning=element(settings,'div',{class:'dock-note'});
  settings.insertBefore(warning,old[0]);
  const note=element(settings,'div',{class:'dock-note'});
  settings.insertBefore(note,rows[1].label.parentElement);
  const fold=action(bar,'fold','',onToggle);
  icon(fold,'arrow',14).classList.add('reverse');
  const clock=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value] of Object.entries({width:15,height:15,viewBox:'0 0 24 24',
    stroke:'currentColor',fill:'none','stroke-width':1.65,'stroke-linecap':'round','aria-hidden':true}))
    clock.setAttribute(key,value);
  const path=doc.createElementNS(clock.namespaceURI,'path');
  path.setAttribute('d','M3 4v5h5M3.7 8A9 9 0 1 1 3 14M12 7v5l3 2');
  clock.append(path);
  const caption=doc.createElement('span');
  const copyLabel=copyButton.querySelector('span');
  function updateCopy(){
    copyButton.title=copyLabel.textContent;
    copyButton.setAttribute('aria-label',copyLabel.textContent);
    copyButton.dataset.part=/复制选中|Copy part/.test(copyLabel.textContent)?'yes':'no';
  }
  const copyObserver=new win.MutationObserver(updateCopy);
  copyObserver.observe(copyLabel,{subtree:true,childList:true});
  let scheduled=0,disposed=false;
  function schedule(){
    if(scheduled||disposed)return;
    scheduled=win.requestAnimationFrame(()=>{scheduled=0;position()});
  }
  // Keep a hidden button hit-testable, but never use the row as its hover target.
  // Hover changes only the collapsed button's opacity. Opening belongs to
  // an explicit click or a fresh prediction delivered for the current turn.
  const hoverEvents=['pointerenter','pointerleave','focus','blur'];
  for(const event of hoverEvents)toggle.addEventListener(event,schedule);
  const toolbarChanges=new win.MutationObserver(changes=>{
    if(changes.some(c=>!editor.contains(c.target)))schedule();
  });
  toolbarChanges.observe(box,{subtree:true,childList:true,attributes:true,attributeFilter:['style','class','hidden','data-state']});
  toolbarChanges.observe(doc.documentElement,{attributes:true,attributeFilter:['data-theme','data-accent','style','class']});
  const sizes=new win.ResizeObserver(schedule);
  const watched=new Set();
  function watchToolbar(footer){
    if(!footer&&!watched.size)return;
    const next=new Set(footer?[footer,...footer.querySelectorAll('[data-composer-navigation-target], button, [role=button], [role=img], span')]:[]);
    for(const el of watched)if(!next.has(el)){sizes.unobserve(el);watched.delete(el)}
    for(const el of next)if(!watched.has(el)){sizes.observe(el);watched.add(el)}
  }
  // Square only the attached corners. This attribute has no sizing or flow
  // rules, and the official CSS owns the corners again on detach or lift.
  const corners=doc.createElement('style');
  const rules=prefix=>prefix+'[data-cpa-dock-edge]{border-top-right-radius:0!important}'+
    prefix+'[data-cpa-dock-edge=full]{border-top-left-radius:0!important}';
  corners.textContent=rules('');
  doc.head.append(corners);
  function join(edge){
    if(!edge)box.removeAttribute('data-cpa-dock-edge');
    else if(box.getAttribute('data-cpa-dock-edge')!==edge)box.setAttribute('data-cpa-dock-edge',edge);
  }
  function place(status){
    const {page,language,state,pinned,full,timing,running,latest}=get(),t=data[language];
    // A temporary move out of a crowded toolbar must not change the chosen
    // icon policy. Reading a pinned or historical item never creates a dot.
    const inline=prefs.entry==='inside';
    old[0].hidden=inline;
    surface.toggleAttribute('data-inline-ready',inline&&latest);
    if(inline&&!latest)surface.dataset.inlineIdle=prefs.idle;
    else delete surface.dataset.inlineIdle;
    const quiet=inline?prefs.idle==='hide'&&!latest&&!state.open:concealed(timing,!!running,state.open);
    surface.toggleAttribute('data-quiet',quiet);
    const r=box.getBoundingClientRect(),view=win.visualViewport;
    const set=(k,v)=>{if(host.style.getPropertyValue(k)!==v)host.style.setProperty(k,v,'important')};
    if(!r.width||!r.height){join(null);set('display','none');return}
    // Never register size observers on inline marks and pasted draft spans.
    const footer=inline?box.querySelector('[data-composer-footer-responsive]'):null;
    watchToolbar(footer);
    const left=view?.offsetLeft??0,top=view?.offsetTop??0;
    const right=Math.min(r.right,left+(view?.width??win.innerWidth)-3);
    const width=Math.max(0,right-Math.max(r.left,left+3));
    const slot=inline?freeDockSlot(box,host,win,footer):null;
    const mode=slot?'inside':prefs.entry==='inside'?'icon':prefs.entry;
    const fallback=mode!==prefs.entry;
    const reader=page==='current'||page==='detail';
    surface.dataset.dock=mode;
    surface.classList.remove('concealed','minimal','wide');
    sheet.classList.toggle('reader',reader);
    sheet.classList.toggle('match-width',reader&&prefs.width==='wide');
    sheet.classList.toggle('stacked',reader&&(width<440||page==='detail'&&width<500));
    sheet.classList.remove('short');
    toggle.hidden=state.open&&!slot;
    if(inline)availability.classList.toggle('ready',latest);
    if(availability.textContent!==(availability.classList.contains('ready')?t.ready:t.none))
      availability.textContent=availability.classList.contains('ready')?t.ready:t.none;
    toggle.title=toggle.getAttribute('aria-label')+' · '+availability.textContent;
    fold.setAttribute('aria-label',t.fold);fold.title=t.fold;
    if(reader){
      const source=page==='detail'?t.history:previousLabel.textContent;
      if(!historyButton.contains(clock))historyButton.replaceChildren(clock,caption);
      if(caption.textContent!==source)caption.textContent=source;
      historyButton.title=t.history;
      historyButton.setAttribute('aria-label',t.history);
    }else if(historyButton.contains(clock))historyButton.textContent=t.history;
    current.hidden=reader&&!pinned;
    // Avoid pushing the action row off screen on very small chat panes.
    if(reader&&page==='detail'&&width<360)historyButton.hidden=true;
    else historyButton.hidden=false;
    warning.hidden=prefs.delivery==='draft';
    const hint=prefs.delivery==='only'?t.onlyHint:t.sendHint;
    if(warning.textContent!==hint)warning.textContent=hint;
    note.hidden=!fallback;
    if(note.textContent!==t.fallback)note.textContent=t.fallback;
    for(const {key,label,buttons} of rows){
      if(key==='idle')label.parentElement.hidden=!inline;
      if(label.textContent!==t[key])label.textContent=t[key];
      label.parentElement.setAttribute('aria-label',t[key]);
      for(const {button,value} of buttons){
        if(button.textContent!==t[value])button.textContent=t[value];
        button.setAttribute('aria-pressed',String(prefs[key]===value));
      }
    }
    const css=win.getComputedStyle(editor),chrome=win.getComputedStyle(box);
    const v=(name,value)=>{if(surface.style.getPropertyValue(name)!==value)surface.style.setProperty(name,value)};
    v('--dock-font',css.fontFamily);v('--dock-size',css.fontSize);v('--dock-line',css.lineHeight);
    v('--dock-weight',css.fontWeight);v('--dock-spacing',css.letterSpacing);v('--dock-ink',css.color);
    v('--dock-bg',['transparent','rgba(0, 0, 0, 0)'].includes(chrome.backgroundColor)?'var(--paper)':chrome.backgroundColor);
    if(reader&&prefs.width==='wide'){
      const inset=editor.getBoundingClientRect().left-r.left+
        (parseFloat(css.borderLeftWidth)||0)+(parseFloat(css.paddingLeft)||0);
      v('--dock-inset',(inset>0&&inset<width/4?Math.max(1,inset):12)+'px');
      v('--dock-radius',chrome.borderBottomLeftRadius);
    }
    const native=chrome.getPropertyValue('--color-background-composer-primary').trim();
    const solid=native||'var(--brand)';
    v('--dock-solid',solid);
    v('--dock-action','color-mix(in srgb, '+solid+' 76%, var(--dock-bg))');
    v('--dock-fg',chrome.getPropertyValue('--color-text-composer-primary').trim()||'white');
    v('--dock-width',width+'px');
    set('display',width>=150?'block':'none');
    set('width','0px');set('height','0px');set('pointer-events','none');
    set('left',right+'px');set('top',r.top+'px');
    toggle.style.transform=slot?'translate('+(slot.x-right)+'px,'+(slot.y-r.top)+'px)':'';
    sheet.style.maxWidth=width+'px';
    sheet.style.width=reader?'':Math.min(width,language==='zh'?490:545)+'px';
    sheet.style.height=page==='history'?'286px':'auto';
    expand.hidden=true;
    let edge=r.top;
    const target=state.open?sheet:toggle;
    const obstacles=status?.rectangles()??[];
    v('--reading-limit',Math.max(20,Math.min(r.top-top-55,full?Infinity:100))+'px');
    if(state.open&&reader&&state.text){
      expand.hidden=!full&&content.scrollHeight<=content.clientHeight+1;
      const more=full?(language==='zh'?'收起':'Less'):(language==='zh'?'展开':'More');
      if(expand.textContent!==more)expand.textContent=more;
    }
    if(!slot||state.open){
      const size=target.getBoundingClientRect();
      for(const block of obstacles.sort((a,b)=>b.bottom-a.bottom)){
        if(block.right>right-size.width&&block.left<right&&block.top<edge&&block.bottom>edge-size.height)
          edge=block.top-4;
      }
    }
    sheet.classList.toggle('shallow',edge-top<66);
    const shift=Math.max(0,r.top-edge);
    if(!slot)toggle.style.bottom=shift+'px';else toggle.style.bottom='auto';
    sheet.style.bottom=shift+'px';
    const visible=!quiet||toggle.matches(':hover,:focus-visible');
    const attached=visible&&shift===0&&width>=150&&(state.open||!slot)&&Math.abs(right-r.right)<1;
    sheet.classList.toggle('flush',attached);
    const across=attached&&state.open&&sheet.getBoundingClientRect().width>=r.width-1;
    join(!attached?null:across?'full':'right');
    const frame=!!(across&&reader&&prefs.width==='wide'&&chrome.boxShadow.includes('inset'));
    sheet.classList.toggle('joined-frame',frame);
    if(frame){
      v('--dock-ring',chrome.boxShadow);
      v('--dock-border',win.getComputedStyle(sheet).borderTopWidth);
    }
    sheet.style.maxHeight=Math.max(0,edge-top-5)+'px';
    if(reader&&state.open){
      const headroom=Math.max(20,edge-top-(sheet.classList.contains('stacked')?55:18));
      v('--reading-limit',Math.min(headroom,full?headroom:100)+'px');
    }
  }
  // Keep the fixed overlay above the isolated conversation but below menu
  // portals, including a portal that was already open during a reconnect.
  function mount(){
    let shell=box;
    while(shell.parentElement&&shell.parentElement!==doc.body)shell=shell.parentElement;
    host.style.setProperty('z-index','auto','important');
    doc.body.insertBefore(host,shell.parentElement===doc.body?shell.nextSibling:null);
  }
  return {mount,position:place,delivery:()=>prefs.delivery,automatic:()=>prefs.opening==='auto',close(){
    disposed=true;
    for(const event of hoverEvents)toggle.removeEventListener(event,schedule);
    join(null);corners.remove();
    if(scheduled)win.cancelAnimationFrame(scheduled);
    toolbarChanges.disconnect();sizes.disconnect();copyObserver.disconnect();
  }};
}
