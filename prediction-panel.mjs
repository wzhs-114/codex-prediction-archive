const controlWidth = 162;
const controlHeight = 34;
const panelWidth = 396;
const panelHeight = 252;
const compactHeight = 36;
const gap = 8;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const timings = {always:'一直常驻',smart:'智能隐藏',hidden:'始终默认隐藏'};
export const layouts = {minimal:'极简',standard:'标准',wide:'同宽'};
export function preferences(storage) {
  function read(key,choices,fallback) {
    try {
      const value=storage?.getItem('cpa.'+key);
      if(Object.hasOwn(choices,value))return value;
    } catch {}
    return fallback;
  }
  return {timing:read('timing',timings,'always'),layout:read('layout',layouts,'standard')};
}
export function concealed(timing,running,open) {
  return !open && (timing==='hidden'||(timing==='smart'&&running));
}

// Both rectangles use layout viewport coordinates, including when zoomed.
export function getPlacement(anchor, { width, height, left = 0, top = 0 }, layout='standard', full=false, page='current') {
  const inset = Math.min(10, width / 10);
  const right = left + width - inset;
  const available = width - 2 * inset;
  const wide=layout==='wide';
  const w = Math.min(layout==='minimal'?76:controlWidth, available);
  const pw = Math.min(wide?anchor.width:panelWidth, available);
  const x = clamp(anchor.right - w, left + inset, right - w);
  // Clamping the sheet separately keeps the button still near the left edge.
  const px = clamp(wide?anchor.left:x + w - pw, left + inset, right - pw);

  const bottom = top + height;
  const above = clamp(anchor.top - top, 0, height);
  const below = clamp(bottom - anchor.bottom, 0, height);
  // Mirror only if there isn't room above for the header and a line of text.
  const down = above < controlHeight + 2 * gap + 10 + 82 && below > above;
  const room = down ? below : above;
  // In very short windows, give up margins before clipping the copy button.
  const spare = Math.max(0, room - controlHeight - compactHeight);
  const offset = Math.min(gap, spare / 2);
  const margin = Math.min(10, spare - 2 * offset);
  const y = down ? bottom - room + offset : top + room - offset - controlHeight;
  // The settings and history views never inherit a reader's expanded height.
  const limit = page==='settings' ? 360 : page==='history' ? 320 :
    wide ? (full ? height : 202) : panelHeight;
  const ph = clamp(room - 2 * offset - controlHeight - margin, 0, limit);
  return {
    toggle: { x, y, width: w, height: controlHeight },
    panel: { x: px, y: down ? y + controlHeight + offset : y - offset - ph, width: pw, height: ph },
    visible: ph >= compactHeight,
    down,
  };
}

export function reducePanel(state, event) {
  switch (event.type) {
    case 'reset':
      return { open: false, text: '', status: 'idle' };
    case 'update': {
      const text = typeof event.value?.text === 'string' ? event.value.text : '';
      return state.text === text ? state : { ...state, text, status: 'idle' };
    }
    case 'toggle':
      return { ...state, open: !state.open, status: 'idle' };
    case 'copy':
      if (!state.open || !state.text || state.status === 'busy') return state;
      return { ...state, status: 'busy' };
    case 'result':
      // Even identical text in a new conversation belongs to a different request.
      if (state !== event.request || state.status !== 'busy') return state;
      return { ...state, status: event.ok ? 'success' : 'error' };
    case 'clear':
      return { ...state, status: 'idle' };
    default:
      return state;
  }
}

const styles = `
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .surface {
    --paper: #fff;
    --ink: #263333;
    --soft: #667470;
    --line: #dce3e1;
    --rule: #e9eeed;
    --accent: #08776d;
    --wash: #eaf6f3;
    --hover: #f5f9f8;
    --error: #aa4336;
    --shadow: 0 8px 30px #192e2c14, 0 2px 6px #192e2c0a;
    color-scheme: light dark;
    color: var(--ink);
    font: 13px/1.5 system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
    user-select: none;
    -webkit-user-select: none;
    container-type: inline-size;
  }
  @media (prefers-color-scheme: dark) {
    .surface {
      --paper: #222827;
      --ink: #e5ecea;
      --soft: #a3b1ae;
      --line: #424c49;
      --rule: #353e3b;
      --accent: #79d8c6;
      --wash: #203f39;
      --hover: #2b3432;
      --error: #ffa699;
      --shadow: 0 8px 32px #0004, 0 2px 6px #0002;
    }
  }
  button {
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
  }
  button:focus-visible, [data-content]:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -3px;
  }
  svg { display: block; flex: none; }
  .toggle {
    width: 100%;
    height: ${controlHeight}px;
    gap: 6px;
    padding-inline: 6px;
    background: var(--paper);
    border-color: var(--line);
    border-radius: 10px;
    box-shadow: 0 2px 6px #1423210d, 0 1px 2px #14232108;
    overflow: hidden;
  }
  .toggle:hover, .toggle[aria-expanded=true] { background: var(--hover); }
  .toggle[aria-expanded=true] { border-color: var(--accent); }
  .icon-mark { color: var(--accent); }
  .availability {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    margin-left: 2px;
    font-size: 12px;
    color: var(--soft);
  }
  .availability::before {
    content: "";
    width: 5px;
    height: 5px;
    border: 1px solid currentColor;
    border-radius: 50%;
  }
  .ready { color: var(--accent); }
  .ready::before { background: currentColor; }
  .icon-arrow { color: var(--soft); }
  .reverse { transform: rotate(180deg); }
  .sheet {
    position: absolute;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 14px;
    box-shadow: var(--shadow);
    container-type: inline-size;
  }
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px 10px 17px;
    border-bottom: 1px solid var(--rule);
  }
  .title { font-weight: 600; font-size: 14px; }
  .copy {
    gap: 6px;
    width: 88px;
    height: 30px;
    color: var(--accent);
    background: var(--wash);
  }
  .copy:hover:enabled { border-color: currentColor; }
  .copy:disabled { background: var(--hover); color: var(--soft); cursor: default; }
  .copy[data-status=error] { background: var(--hover); color: var(--error); }
  .copy[data-status=busy] { cursor: progress; }
  button:active:enabled { background: var(--wash); }
  [data-content], .empty { flex: 1; min-height: 0; }
  [data-content] {
    padding: 13px 17px 16px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    unicode-bidi: plaintext;
    tab-size: 4;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--line) transparent;
    font-size: 15px;
    line-height: 1.7;
  }
  .empty {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 10px;
    color: var(--soft);
  }
  .empty svg { color: var(--accent); opacity: .65; }
  .live {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  @container (max-width: 154px) {
    .toggle .icon-mark { display: none; }
  }
  @container (max-width: 128px) {
    .toggle .icon-arrow { display: none; }
  }
  @container (max-width: 104px) {
    .toggle .name { display: none; }
  }
  @container (max-width: 204px) {
    .title { display: none; }
    .bar { padding: 5px; justify-content: center; }
    [data-content] { padding: 8px; }
  }
  .short .bar { padding-block: 4px; }
  .short [data-content] { padding-block: 4px; }
  .short .empty svg { display: none; }
  .surface.concealed:not(:hover):not(:focus-within) {opacity:0}
  .minimal .toggle :is(svg,.name), .minimal .availability::before {display:none}
  .surface { -webkit-app-region:no-drag; }
  .bar,.foot,.group {display:flex;gap:4px;align-items:center;padding:4px 8px}
  .bar {justify-content:flex-start}
  .foot {flex:none;border-top:1px solid var(--rule)}
  .foot .copy,.bar [data-action=settings] {margin-left:auto}
  button:not(.copy,.toggle) {min-height:28px;padding:2px 7px}
  button:hover:enabled,button[aria-pressed=true] {background:var(--wash);color:var(--accent)}
  .settings,.records {min-height:0;overflow:auto;overscroll-behavior:contain;padding:5px}
  .records {flex:1}
  .group {flex-wrap:wrap}
  .records button {width:100%;display:block;text-align:left;text-overflow:ellipsis;overflow:hidden}
  .wide [data-content] {padding:9px 14px;line-height:25px}
  [data-content] {cursor:text;touch-action:pan-y}
  ::highlight(cpa-selection) {background:#68a6e980;color:inherit}
  .note {color:var(--soft);padding:4px 8px}
  .gear {font-size:17px}
  .sheet {overflow:auto;overscroll-behavior:contain}
  .short :is(.settings,.records,[data-content],.empty) {flex:none;min-height:60px;max-height:120px}
  @container (max-width: 200px) {
    .bar,.foot {padding:3px;gap:1px;flex-wrap:wrap}
    button:not(.copy,.toggle) {padding:1px 3px}
    .copy svg {display:none}
    .copy {width:62px}
  }
`;

const paths = {
  mark: 'M5 3.5h10A2.5 2.5 0 0 1 17.5 6v7a2.5 2.5 0 0 1-2.5 2.5H9l-4 2.4v-2.4A2.5 2.5 0 0 1 2.5 13V6A2.5 2.5 0 0 1 5 3.5Z M6 8h8M6 11.5h4m3 0h.7',
  arrow: 'm5 12 5-5 5 5',
  copy: 'M8.5 7h7A1.5 1.5 0 0 1 17 8.5v8a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 16.5v-8A1.5 1.5 0 0 1 8.5 7ZM4 13H3.5A1.5 1.5 0 0 1 2 11.5v-8A1.5 1.5 0 0 1 3.5 2h7A1.5 1.5 0 0 1 12 3.5V4',
  success: 'm3.5 10 4.2 4.2L16.5 5.5',
  error: 'M10 2a8 8 0 1 0 0 16 8 8 0 1 0 0-16ZM10 6v5m0 3v.1',
  lines: 'M2 5h12M2 10h16M2 15h7m3 0h1',
};
const labels = { idle: '复制', busy: '复制中', success: '已复制', error: '复制失败' };

export function mountPanel(options) {
  const {anchor,widthAnchor}=options;
  const doc = anchor.ownerDocument;
  const win = doc.defaultView;
  const host = doc.createElement('div');
  host.style.cssText = 'all:initial!important;position:fixed!important;display:block!important;direction:ltr!important;z-index:2147483647!important;';
  const root = host.attachShadow({ mode: 'open' });

  function element(parent, tag, attrs = {}, text = '') {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.textContent = text;
    parent.append(node);
    return node;
  }

  function icon(parent, name, size) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    const path = doc.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon-' + name);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    parent.append(svg);
    return svg;
  }

  element(root, 'style', {}, styles);
  const surface = element(root, 'div', { class: 'surface', lang: 'zh-CN' });
  const toggle = element(surface, 'button', {
    type: 'button', class: 'toggle', 'data-action': 'toggle',
    'aria-controls': 'prediction', 'aria-describedby': 'availability', 'aria-label': '本轮预测',
  });
  icon(toggle, 'mark', 18);
  const name=element(toggle, 'span', { class: 'name' }, '本轮预测');
  const availability = element(toggle, 'span', { class: 'availability', id: 'availability' });
  const arrow = icon(toggle, 'arrow', 14);
  const sheet = element(surface, 'section', {
    id: 'prediction', class: 'sheet', 'aria-label': '本轮预测',
  });
  const bar = element(sheet, 'div', { class: 'bar' });
  function action(parent,id,label,fn) {
    const button=element(parent,'button',{type:'button','data-action':id},label);
    button.addEventListener('click',()=>{if(!destroyed)fn()});
    return button;
  }
  const current=action(bar,'current','本轮',()=>show('current'));
  const historyButton=action(bar,'history','历史',()=>show('history'));
  const gear=action(bar,'settings','⚙',()=>show('settings'));
  gear.className='gear';
  gear.setAttribute('aria-label','设置');
  const settings=element(sheet,'div',{class:'settings'});
  const records=element(sheet,'div',{class:'records'});
  const content=element(sheet,'div',{'data-content':'',tabindex:'0',dir:'auto',role:'region','aria-label':'预测内容'});
  const empty=element(sheet,'div',{class:'empty'});
  icon(empty,'lines',26);
  const message=element(empty,'span');
  const foot=element(sheet,'div',{class:'foot'});
  const back=action(foot,'back','返回',()=>show(page==='detail'?'history':returnTo));
  const previousLabel=element(foot,'span',{class:'ready'},'上轮');
  const expand=action(foot,'expand','展开全文',()=>{full=!full;position()});
  const copyButton=action(foot,'copy','',onCopy);
  copyButton.className='copy';
  const copyIcon=icon(copyButton,'copy',15);
  const copyLabel=element(copyButton,'span');
  const live=element(surface,'span',{class:'live',role:'status','aria-atomic':'true'});

  let storage;
  try{storage=win.localStorage}catch{}
  const prefs=preferences(storage);
  const choices=[];
  function group(label){
    const row=element(settings,'div',{class:'group',role:'group','aria-label':label});
    element(row,'span',{},label);
    return row;
  }
  function choice(row,key,value,label,fn){
    const button=action(row,key+'-'+value,label,fn);
    choices.push({button,key,value});
  }
  for(const [key,label,values] of [['timing','显示时机',timings],['layout','展示样式',layouts]]){
    const row=group(label);
    for(const [value,title] of Object.entries(values)){
      choice(row,key,value,title,()=>{
        prefs[key]=value;
        try{storage?.setItem('cpa.'+key,value)}catch{}
        render();
      });
    }
  }
  const historyPrefs=group('本地历史');
  const enabled=action(historyPrefs,'enabled','',()=>configure('enabled',!config.enabled));
  const retention=group('保留');
  for(const days of [1,7,30,90])choice(retention,'days',days,days+' 天',()=>configure('days',days));
  const clear=action(historyPrefs,'clear','清空本线程',()=>{
    if(!confirmClear){confirmClear=true;render();return}
    configure('clear');
  });
  const note=element(settings,'div',{class:'note',role:'status'});

  let state=reducePanel(null,{type:'reset'});
  let page='current', returnTo='current', original=null, detail=null, pinned=null;
  let older=false, suppressClick=false, readerScroll=null;
  let config=null, confirmClear=false, pendingAction=null, notice='', revision=0;
  let timer, destroyed=false, watching=false, full=false, drag, selection;
  let strip, previewing=false, waitForExit=false, leaveTimer;
  const viewport=win.visualViewport;
  const unavailable='一次性预览未连接历史库';
  const failure='历史不可用，请检查本地连接';
  function syncWatch(){
    if(destroyed)return;
    const active=state.open&&!options.running&&!original&&!doc.hidden&&host.style.display!=='none';
    if(watching===active)return;
    watching=active;
    options.watch?.(active);
  }

  function position(){
    if(destroyed)return;
    const stack=anchor.getBoundingClientRect();
    // Keep the native status banner clear while matching the composer horizontally.
    const editor=prefs.layout==='wide'&&widthAnchor?.getBoundingClientRect();
    const bounds=editor?.width?{top:stack.top,bottom:stack.bottom,left:editor.left,
      right:editor.right,width:editor.width}:stack;
    const {toggle:button,panel,down,visible}=getPlacement(bounds,{
      width:viewport?.width??win.innerWidth,height:viewport?.height??win.innerHeight,
      left:viewport?.offsetLeft,top:viewport?.offsetTop
    },prefs.layout,full,page);
    strip=visible&&prefs.layout==='wide' ? {
      left: panel.x, right: panel.x+panel.width,
      top: down ? bounds.bottom : button.y-gap,
      bottom: down ? button.y+button.height+gap : bounds.top
    } : null;
    const set=(key,value)=>host.style.setProperty(key,value,'important');
    set('display',visible?'block':'none');
    set('left',button.x+'px');
    set('top',button.y+'px');
    set('width',button.width+'px');
    set('height',button.height+'px');
    sheet.style.left=panel.x-button.x+'px';
    // Size settings to their contents, anchored to the same edge even if
    // loading finishes, labels wrap or the composer grows an attachment.
    sheet.style.top=down ? panel.y-button.y+'px' : 'auto';
    sheet.style.bottom=down ? 'auto' : button.y+button.height-panel.y-panel.height+'px';
    sheet.style.width=panel.width+'px';
    sheet.style.maxHeight=panel.height+'px';
    sheet.style.height=page==='settings'?'auto':panel.height+'px';
    sheet.classList.toggle('short',panel.height<146);
    arrow.classList.toggle('reverse',state.open!==down);
    expand.hidden=prefs.layout!=='wide'||!state.text||(!full&&content.scrollHeight<=content.clientHeight+1);
    expand.textContent=full?'收起全文':'展开全文';
    syncWatch();
  }

  function awaitingRetention(){
    return pendingAction==='days'&&(page==='detail'||(pinned??original)?.archived===true);
  }

  function render(){
    if(destroyed)return;
    const {open,status,text}=state;
    const saving=pendingAction!==null;
    const prior=options.running||!!pinned;
    const reading=page==='current'||page==='detail';
    surface.className='surface '+prefs.layout+(concealed(prefs.timing,options.running,open)?' concealed':'');
    toggle.setAttribute('aria-expanded',String(open));
    const sourceLabel=pinned&&older?'较早':prior?'上轮':'本轮';
    name.textContent=sourceLabel+'预测';
    previousLabel.textContent=sourceLabel;
    toggle.setAttribute('aria-label',name.textContent);
    const prefix=prior&&prefs.layout==='minimal'?sourceLabel:'';
    availability.textContent=prefix+((original||pinned)?'就绪':'暂无');
    availability.classList.toggle('ready',!!(original||pinned));
    current.textContent=(pinned?'切到':'')+(options.running?'上轮':'本轮');
    current.setAttribute('aria-pressed',String(page==='current'&&!pinned));
    historyButton.setAttribute('aria-pressed',String(page==='history'||page==='detail'));
    gear.setAttribute('aria-pressed',String(page==='settings'));
    sheet.hidden=!open;
    settings.hidden=page!=='settings';
    records.hidden=page!=='history';
    foot.hidden=page==='history';
    previousLabel.hidden=page!=='current'||!prior;
    back.hidden=reading&&page!=='detail';
    empty.hidden=!reading||!!text;
    message.textContent=prior?'暂无上轮预测':'暂未收到本轮预测';
    content.hidden=!reading||!text;
    // Settings hide the reader. Keep the same text node and scroll offset
    // unless the underlying snapshot changes or its permission is revoked.
    const next=open?(page==='settings'?textFor(returnTo):text):'';
    if(content.textContent!==next){
      clearSelection();
      readerScroll=null;
      full=false;
      content.textContent=next;
      content.scrollTop=0;
    }
    copyButton.hidden=!reading;
    copyButton.disabled=!text||awaitingRetention();
    copyButton.setAttribute('aria-disabled',String(copyButton.disabled||status==='busy'));
    copyButton.dataset.status=status;
    copyIcon.firstChild.setAttribute('d',paths[status]??paths.copy);
    copyLabel.textContent=awaitingRetention()?'同步中…':labels[status];
    live.textContent=status==='success'||status==='error'?labels[status]:'';
    for(const {button,key,value} of choices){
      button.setAttribute('aria-pressed',String((config?.[key]??prefs[key])===value));
      if(key==='days')button.disabled=saving||!config;
    }
    retention.hidden=historyPrefs.hidden=!options.archive;
    enabled.textContent=saving?'同步中…':config?(config.enabled?'已开启 · 关闭':'已关闭 · 开启'):'状态未知';
    enabled.disabled=clear.disabled=saving||!config;
    clear.textContent=confirmClear?'确认清空':'清空本线程';
    note.textContent=options.archive?notice:unavailable;
    position();
    if(reading&&readerScroll!==null){
      content.scrollTop=readerScroll;
      readerScroll=null;
    }
  }

  function dispatch(event){
    if(destroyed)return false;
    const next=reducePanel(state,event);
    if(next===state)return false;
    state=next;
    win.clearTimeout(timer);
    render();
    return true;
  }
  function textFor(view){
    if(view==='detail')return detail?.text??'';
    return view==='current'?(pinned??original)?.text??'':'';
  }
  function refreshText(){
    state={...state,text:textFor(page),status:'idle'};
    win.clearTimeout(timer);
    render();
  }
  async function configure(action,value){
    if(!options.archive||pendingAction)return;
    pendingAction=action;confirmClear=false;notice='';
    render();
    try{
      // Same-thread transitions reuse this panel. The bridge validates the
      // owner on reply; keep the control pending until SQLite confirms it.
      const result=await options.archive(action,value);
      if(destroyed)return;
      config=result;
      if(action==='clear')notice='本线程历史已清空';
    }catch{
      config=null;
      notice=failure;
    }finally{pendingAction=null;render()}
  }
  async function list(cursor=0){
    const id=++revision;
    records.replaceChildren();
    const info=element(records,'div',{class:'note'},options.archive?'读取中…':unavailable);
    if(!options.archive)return;
    try{
      const {rows,more}=await options.archive('list',cursor);
      if(destroyed||id!==revision)return;
      info.textContent=rows.length?'本线程 · 点击查看原文':'暂无历史或记录已关闭';
      if(cursor)action(records,'newest','最新记录',()=>list());
      for(const row of rows){
        action(records,'record',new Date(row.received).toLocaleString()+' · '+row.text.slice(0,90),
          ()=>{detail=row;show('detail')});
      }
      if(more)action(records,'older','更早记录',()=>list(rows.at(-1).id));
    }catch{if(id===revision)info.textContent=failure}
  }
  function show(next){
    if(next==='settings'&&page!=='settings'){
      returnTo=page;
      readerScroll=content.hidden?null:content.scrollTop;
    }
    if(next==='current'&&page==='current'||next==='history')pinned=null;
    page=next;revision++;confirmClear=false;
    clearSelection();
    refreshText();
    if(page==='history')list();
    else records.replaceChildren();
    if(page==='settings'&&!config)configure('settings');
  }
  async function onCopy(){
    if(awaitingRetention()||!dispatch({type:'copy'}))return;
    const request=state;
    let ok=false;
    try{await options.copy(request.text,page==='detail'?'history':pinned?'pinned':'current');ok=true}catch{}
    if(dispatch({type:'result',request,ok})){
      timer=win.setTimeout(()=>dispatch({type:'clear'}),2400);
    }
  }
  function pinPreview(){
    if(!previewing)return;
    win.clearTimeout(leaveTimer);
    leaveTimer=undefined;
    previewing=false;
  }
  function closePreviewSoon(){
    if(!previewing||leaveTimer!==undefined)return;
    leaveTimer=win.setTimeout(()=>{
      leaveTimer=undefined;
      if(previewing&&!destroyed&&state.open)onToggle();
      waitForExit=false;
    },300);
  }
  // Use the cached geometry and a passive listener. A transparent overlay
  // here would intercept clicks on the final lines of the conversation.
  function trackPointer(e){
    if(!strip||e.pointerType==='touch'||e.buttons)return;
    const inside=e.clientX>=strip.left&&e.clientX<strip.right&&
      e.clientY>=strip.top&&e.clientY<strip.bottom;
    if(!inside)waitForExit=false;
    if(previewing){
      if(!inside&&e.target!==host)return closePreviewSoon();
      win.clearTimeout(leaveTimer);
      leaveTimer=undefined;
    }else if(inside&&!state.open&&!waitForExit&&concealed(prefs.timing,options.running,false)){
      previewing=true;
      dispatch({type:'toggle'});
    }
  }
  function onToggle(){
    pinPreview();
    if(!dispatch({type:'toggle'}))return;
    if(!state.open){
      waitForExit=!!strip;
      detail=null;pinned=null;show('current');
    }
  }
  function activateToggle(){
    if(previewing)pinPreview();
    else onToggle();
  }

  // The document selection belongs to ProseMirror, including during IME.
  // Highlight a separate Range on drag without touching focus or Selection.
  function clearSelection(){
    if(drag)suppressClick=true;
    if(selection)win.CSS.highlights.delete('cpa-selection');
    drag=selection=null;
  }
  function offset(e){
    const point=doc.caretPositionFromPoint?.(e.clientX,e.clientY,{shadowRoots:[root]});
    return point&&point.offsetNode===content.firstChild?point.offset:null;
  }
  content.addEventListener('pointerdown',e=>{
    clearSelection();
    if(e.button!==0)return;
    suppressClick=false;
    drag={x:e.clientX,y:e.clientY,from:offset(e),moved:false};
    if(e.isTrusted)content.setPointerCapture(e.pointerId);
  });
  content.addEventListener('pointermove',e=>{
    if(!drag||!e.buttons)return;
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>3)drag.moved=true;
    const to=offset(e);
    if(to==null||drag.from==null||!win.Highlight)return;
    if(to!==drag.from)drag.moved=true;
    if(!drag.moved)return;
    selection=doc.createRange();
    selection.setStart(content.firstChild,Math.min(to,drag.from));
    selection.setEnd(content.firstChild,Math.max(to,drag.from));
    win.CSS.highlights.set('cpa-selection',new win.Highlight(selection));
  });
  content.addEventListener('pointercancel',clearSelection);
  content.addEventListener('click',e=>{
    const selected=root.getSelection?.();
    if(!suppressClick&&!drag?.moved&&e.detail<=1&&!(selected&&!selected.isCollapsed&&content.contains(selected.anchorNode)))onCopy();
    suppressClick=false;
    drag=null;
  });
  function keepSelection(event){
    if(!event.composedPath().includes(toggle))pinPreview();
    if(event.cancelable)event.preventDefault();
    event.stopPropagation();
  }
  root.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'&&state.open){
      e.preventDefault();onToggle();toggle.focus({preventScroll:true});
    }else if(e.target===content&&e.key==='Enter'){
      e.preventDefault();onCopy();
    }
  });
  root.addEventListener('pointerdown',keepSelection);
  root.addEventListener('mousedown',keepSelection);
  for(const key of ['click','pointerup','mouseup'])root.addEventListener(key,e=>e.stopPropagation());
  toggle.addEventListener('click',activateToggle);
  root.addEventListener('focusin',pinPreview);
  doc.addEventListener('pointermove',trackPointer,{capture:true,passive:true});
  doc.addEventListener('pointerleave',closePreviewSoon);
  win.addEventListener('blur',closePreviewSoon);
  doc.addEventListener('visibilitychange',syncWatch);
  win.addEventListener('resize',position);
  win.addEventListener('scroll',position,true);
  viewport?.addEventListener('resize',position);
  viewport?.addEventListener('scroll',position);
  const observer=win.ResizeObserver&&new win.ResizeObserver(position);
  observer?.observe(anchor);
  if(widthAnchor&&widthAnchor!==anchor)observer?.observe(widthAnchor);
  doc.body.append(host);
  render();

  return {
    host,
    update(value){
      if(destroyed)return;
      original=value?.text?value:null;
      if(page==='current'&&!pinned)dispatch({type:'update',value});
      else render();
    },
    pinned(){return pinned},
    revokeHistory(keep=()=>false){
      revision++;
      if(original?.archived&&!keep(original))original=null;
      if(pinned?.archived&&!keep(pinned))pinned=null;
      if(detail&&!keep(detail)){
        detail=null;
        if(returnTo==='detail')returnTo='history';
        if(page==='detail')page='history';
      }
      records.replaceChildren();
      refreshText();
      if(page==='history')list();
    },
    transition(next){
      // The reader owns its snapshot until an explicit switch. A second
      // running turn makes that snapshot older than the immediate predecessor.
      if(pinned){
        if(next.running||options.turnId!==next.turnId)older=true;
      }else if(page==='current'&&state.open&&original){
        const finishing=options.running&&!next.running&&options.turnId===next.turnId;
        if(finishing||((drag||selection)&&original!==next.previous)){
          pinned=original;
          older=!finishing&&original.sourceTurnId!==next.previous?.sourceTurnId;
        }
      }
      options=next;
      original=next.previous??null;
      watching=false;
      revision++;
      refreshText();
      if(page==='history'&&!records.querySelector('button'))list();
      if(page==='settings')configure('settings');
    },
    archiveError(){notice=failure;render()},
    reset(){
      pinPreview();waitForExit=false;
      original=pinned=detail=null;
      page='current';revision++;
      records.replaceChildren();
      dispatch({type:'reset'});
    },
    destroy(){
      if(destroyed)return;
      destroyed=true;
      pinPreview();
      doc.removeEventListener('pointermove',trackPointer,true);
      doc.removeEventListener('pointerleave',closePreviewSoon);
      win.removeEventListener('blur',closePreviewSoon);
      clearSelection();
      doc.removeEventListener('visibilitychange',syncWatch);
      if(watching)options.watch?.(false);
      win.clearTimeout(timer);
      observer?.disconnect();
      win.removeEventListener('resize',position);
      win.removeEventListener('scroll',position,true);
      viewport?.removeEventListener('resize',position);
      viewport?.removeEventListener('scroll',position);
      host.remove();
      content.textContent='';
      records.replaceChildren();
      original=pinned=detail=null;
      state=null;
    }
  };
}
