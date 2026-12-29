import {createDock} from './dock.mjs';
const controlWidth = 162;
const controlHeight = 34;
const panelWidth = 396;
const panelHeight = 252;
const compactHeight = 36;
const gap = 8;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const messages = {
  en: {
    timing:'Visibility', layout:'Layout', language:'Language',
    timings:{always:'Always',smart:'Smart hide',hidden:'Hover only'},
    layouts:{minimal:'Compact',standard:'Standard',wide:'Full width'},
    languages:{auto:'Follow Codex',en:'English',zh:'中文'},
    current:'Current', previous:'Previous', earlier:'Earlier',
    names:{current:'Prediction',previous:'Previous',earlier:'Earlier'},
    titles:{current:'Current prediction',previous:'Previous prediction',earlier:'Earlier prediction'},
    switchCurrent:'Show current', switchPrevious:'Show previous',
    ready:'Ready',none:'None',history:'History',settings:'Settings',content:'Prediction text',
    empty:'No prediction yet',emptyPrevious:'No previous prediction',
    back:'Back',expand:'Show more',collapse:'Show less',
    copyPart:'Copy part',copy:{idle:'Copy',busy:'Copying…',success:'Copied',error:'Copy failed'},
    insert:{sending:'Sending…',submitted:'Requested',unsent:'Not sent',unknown:'Check chat\nRe-enable',
      inDraft:'Not sent\nUse draft ↑',checkDraft:'Inserted\nCheck chat',
      idle:'Insert',success:'Inserted',error:'Unavailable',composing:'Finish IME',caret:'Set cursor'},
    review:{unknown:'Check the conversation first. Click here to re-enable the button without sending.',
      inDraft:'Inserted, not sent. Click here to return to your draft. Review it and use the send button in the editor.',
      checkDraft:'Inserted. Check the conversation before sending again. Click here to return to your draft.'},
    insertHint:'Insert at the cursor without sending. Ctrl+Z to undo.',
    saved:'Local history',days:'Keep for',duration:n=>n===1?'1 day':n+' days',
    startup:'Codex at sign-in',startupOn:'On · Turn off',startupOff:'Off · Turn on',
    startupUnavailable:'Run Setup once to enable sign-in startup.',
    startupConflict:'Check the other Codex entry in Windows Startup apps.',startupFailure:'Could not change sign-in startup.',
    tray:'Tray at sign-in',trayOn:'On · Turn off',trayOff:'Off · Turn on',
    trayFailure:'Could not change the prediction tray.',
    startupSaved:'Saved for your next Windows sign-in.',startupUpgrade:'Build mismatch. Review the installed copy in Setup.',
    startupRecovery:'Recover the previous change in Setup.',startupReview:'Check other sign-in entries in Setup.',
    startupDisabled:'Windows has disabled Codex startup.',trayDisabled:'Windows has disabled tray startup.',
    blocked:'Check shortcut',repair:'Repair needed',
    startupBlocked:'Check the Codex shortcut in Windows Startup apps.',trayBlocked:'Check the tray shortcut in Windows Startup apps.',
    startupRepair:'Open Setup to repair the Codex launcher.',trayRepair:'Open Setup to repair the tray app.',
    on:'On · Turn off',off:'Off · Turn on',unknown:'Unknown',sync:'Saving…',
    clear:'Clear this chat',confirm:'Confirm clear',cleared:'History cleared for this chat',
    unavailable:'History is unavailable in preview mode.',
    failure:'History unavailable. Check the local connection.',
    loading:'Loading…',retry:'Retry',hint:'Select a prediction to view it in full.',
    noRecords:'No saved predictions or history is off.',newest:'Latest',older:'Older'
  },
  zh: {
    timing:'显示时机',layout:'展示样式',language:'界面语言',
    timings:{always:'一直常驻',smart:'智能隐藏',hidden:'始终默认隐藏'},
    layouts:{minimal:'极简',standard:'标准',wide:'同宽'},
    languages:{auto:'跟随 Codex',en:'English',zh:'中文'},
    current:'本轮',previous:'上轮',earlier:'较早',
    names:{current:'本轮预测',previous:'上轮预测',earlier:'较早预测'},
    titles:{current:'本轮预测',previous:'上轮预测',earlier:'较早预测'},
    switchCurrent:'切到本轮',switchPrevious:'切到上轮',
    ready:'就绪',none:'暂无',history:'历史',settings:'设置',content:'预测内容',
    empty:'暂未收到本轮预测',emptyPrevious:'暂无上轮预测',
    back:'返回',expand:'展开全文',collapse:'收起全文',
    copyPart:'复制选中',copy:{idle:'复制',busy:'复制中',success:'已复制',error:'复制失败'},
    insert:{sending:'提交中',submitted:'已提交',unsent:'未发送',unknown:'请核对\n点此恢复',
      inDraft:'已输入未发送\n用原发送键',checkDraft:'已输入\n请核对会话',
      idle:'输入',success:'已输入',error:'暂不可用',composing:'请先选字',caret:'先点光标'},
    review:{unknown:'请先核对会话。点击这里只恢复按钮，不会发送。',
      inDraft:'预测已输入，未发送。点击这里回到草稿，核对后请用输入框内的发送按钮。',
      checkDraft:'预测已输入，请核对会话，避免重复发送。点击这里只回到草稿。'},
    insertHint:'在光标处输入，不发送。按 Ctrl+Z 可撤销。',
    saved:'本地历史',days:'保留',duration:n=>n+' 天',
    startup:'登录后启动 Codex',startupOn:'已开启 · 关闭',startupOff:'已关闭 · 开启',
    startupUnavailable:'请先运行一次 Setup 才能开启 Codex 自启',
    startupConflict:'请在系统启动应用中核对其他 Codex 入口',startupFailure:'Codex 登录自启设置失败',
    tray:'登录后启动预测托盘',trayOn:'已开启 · 关闭',trayOff:'已关闭 · 开启',
    trayFailure:'预测托盘设置失败',
    startupSaved:'已保存，下次登录 Windows 时生效',startupUpgrade:'安装版本不同，请打开启动设置核对',
    startupRecovery:'请在启动设置中恢复上次操作',startupReview:'请在启动设置中核对其他自启入口',
    startupDisabled:'Windows 已禁用 Codex 自启',trayDisabled:'Windows 已禁用预测托盘自启',
    blocked:'核对快捷方式',repair:'需修复',
    startupBlocked:'请在 Windows 启动应用中核对 Codex 快捷方式',trayBlocked:'请在 Windows 启动应用中核对托盘快捷方式',
    startupRepair:'请打开启动设置修复 Codex 启动器',trayRepair:'请打开启动设置修复预测托盘',
    on:'已开启 · 关闭',off:'已关闭 · 开启',unknown:'状态未知',sync:'同步中…',
    clear:'清空本线程',confirm:'确认清空',cleared:'本线程历史已清空',
    unavailable:'一次性预览未连接历史库',failure:'历史不可用，请检查本地连接',
    loading:'读取中…',retry:'重试',hint:'本线程 · 点击查看原文',noRecords:'暂无历史或记录已关闭',
    newest:'最新记录',older:'更早记录'
  }
};
export const {timings,layouts,languages}=messages.en;
export function resolveLanguage(choice,tag){
  if(choice==='zh'||choice==='en')return choice;
  return /^zh(?:[-_]|$)/i.test(tag?.trim()??'')?'zh':'en';
}
// Both languages use the same compact local clock. Keep the stored instant intact.
function historyTime(received,now){
  const d=new Date(received);
  const pad=n=>String(n).padStart(2,'0');
  const clock=`${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dated=`${pad(d.getMonth()+1)}.${pad(d.getDate())} ${clock}`;
  const full=`${d.getFullYear()}.${dated}`;
  const sameYear=d.getFullYear()===now.getFullYear();
  const today=sameYear&&d.getMonth()===now.getMonth()&&d.getDate()===now.getDate();
  return {label:today?clock:sameYear?dated:full,title:`${full}:${pad(d.getSeconds())}`};
}
export function preferences(storage) {
  function read(key,choices,fallback) {
    try {
      const value=storage?.getItem('cpa.'+key);
      if(Object.hasOwn(choices,value))return value;
    } catch {}
    return fallback;
  }
  return {timing:read('timing',timings,'always'),layout:read('layout',layouts,'standard'),
    language:read('language',languages,'auto')};
}
export function concealed(timing,running,open) {
  return !open && (timing==='hidden'||(timing==='smart'&&running));
}

// Both rectangles use layout viewport coordinates, including when zoomed.
export function getPlacement(anchor, { width, height, left = 0, top = 0 }, layout='standard', full=false, page='current', language='zh', obstacles=[]) {
  const inset = Math.min(10, width / 10);
  const right = left + width - inset;
  const available = width - 2 * inset;
  const wide=layout==='wide';
  const w = Math.min(layout==='minimal'?76:language==='en'?184:controlWidth, available);
  const pw = Math.min(wide?anchor.width:panelWidth, available);
  const x = clamp(anchor.right - w, left + inset, right - w);
  // Clamping the sheet separately keeps the button still near the left edge.
  const px = clamp(wide?anchor.left:x + w - pw, left + inset, right - pw);

  const bottom = top + height;
  // Keep the button in its familiar spot unless a *painted* native item
  // shares that space. Work upwards so stacked notices are handled in one pass.
  let edge=anchor.top;
  for(const r of obstacles.filter(r=>r.right>x&&r.left<x+w).sort((a,b)=>b.bottom-a.bottom)){
    if(r.top<edge-gap&&r.bottom>edge-gap-controlHeight)edge=r.top;
  }
  const above = clamp(edge - top, 0, height);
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
  /* The menu tokens inherit through the shadow host. Use Codex's explicit
     scheme even when the OS preference is the opposite. */
  :host-context([data-theme="light"]) .surface {color-scheme:light}
  :host-context([data-theme="dark"]) .surface {color-scheme:dark}
  .surface {
    color-scheme: light dark;
    --paper: var(--color-token-dropdown-background, var(--app-color-background-elevated-secondary-opaque, light-dark(#fff,#2d2d2d)));
    --ink: var(--color-token-dropdown-foreground, var(--color-token-text-primary, light-dark(#0d0d0d,#fff)));
    --soft: var(--color-token-text-secondary, light-dark(#606060,#bababa));
    --line: var(--color-token-input-border, light-dark(#0002,#fff3));
    --rule: var(--color-token-border-default, light-dark(#00000014,#ffffff18));
    --brand: var(--codex-theme-accent-color, var(--color-text-accent, light-dark(#0169cc,#339cff)));
    --accent: color-mix(in srgb, var(--brand) 57%, var(--ink));
    --wash: color-mix(in srgb, var(--brand) 13%, var(--paper));
    --hover: var(--color-token-interactive-bg-secondary-hover, light-dark(#0000000d,#ffffff14));
    --error: var(--color-token-error-foreground, light-dark(#b42318,#ff918c));
    --shadow: var(--shadow-dropdown-overlay, 0 8px 24px -4px light-dark(#0002,#0006));
    color: var(--ink);
    font: 13px/1.5 system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
    user-select: none;
    -webkit-user-select: none;
    container-type: inline-size;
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
    box-shadow: var(--shadow-popover-overlay, 0 2px 6px #0001);
    overflow: hidden;
  }
  .toggle:hover { background: linear-gradient(var(--hover),var(--hover)),var(--paper); }
  .toggle[aria-expanded=true] { border-color: var(--accent); }
  .icon-mark { color: var(--ink); }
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
  .foot [data-action=copy]:has(+ [data-action=insert]:not([hidden])):enabled:not(:hover):not([data-status=error]) {
    background:transparent;color:var(--soft);
  }
  .copy:hover:enabled { border-color: currentColor; }
  .surface:lang(en) .copy { width: 112px; }
  .copy:disabled { background: var(--hover); color: var(--soft); cursor: default; }
  .copy:is([data-status=error],[data-status=composing],[data-status=caret]) { background: var(--hover); color: var(--error); }
  .copy[data-status=busy] { cursor: progress; }
  .surface[data-dock] .reader .foot .copy[data-review] span {color:inherit;white-space:pre;font-size:10px;line-height:12px}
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
    scrollbar-color: var(--color-token-scrollbar-slider-background,var(--line)) transparent;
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
  @container (max-width: 173px) {
    .toggle:lang(en) .icon-mark {display:none}
  }
  @container (max-width: 142px) {
    .toggle:lang(en) .name {display:none}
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
  .foot {flex:none;margin-top:auto;border-top:1px solid var(--rule)}
  .foot [data-action=copy],.bar [data-action=settings] {margin-left:auto}
  button:not(.copy,.toggle) {min-height:28px;padding:2px 7px}
  .settings button {white-space:normal}
  button:not(.toggle,.copy):hover:enabled {background:var(--hover)}
  button[aria-pressed=true],button[aria-pressed=true]:hover:enabled {background:var(--wash);color:var(--accent)}
  .settings,.records {min-height:0;overflow:auto;overscroll-behavior:contain;padding:5px}
  .records {flex:1}
  .group {flex-wrap:wrap}
  .group > span {color:var(--soft);min-width:5em}
  .surface:lang(en) .group > span {min-width:6.5em}
  .records button {width:100%;display:block;text-align:left;text-overflow:ellipsis;overflow:hidden}
  .records button:disabled{color:var(--soft);cursor:default}
  .records button[data-progress=loading]{color:var(--accent);cursor:progress}
  .records button[data-progress=retry]{color:var(--error)}
  .wide [data-content] {padding:9px 14px;line-height:25px}
  [data-content] {cursor:text;touch-action:pan-y}
  ::highlight(cpa-selection) {background:color-mix(in srgb,var(--brand) 34%, transparent);color:inherit}
  .note {color:var(--soft);padding:4px 8px}
  .gear {font-size:17px}
  .sheet {overflow:auto;overscroll-behavior:contain}
  .settings,.records {scrollbar-width:thin}
  .settings .note:empty {display:none}
  .short :is(.settings,.records,[data-content],.empty) {flex:none;min-height:60px;max-height:120px}
  @container (max-width: 368px) {
    .group {padding:3px 5px;gap:2px}
    .group > span {flex-basis:100%;padding-inline:4px;font-size:12px}
    .group button {padding-inline:5px}
    .foot {flex-wrap:wrap;justify-content:flex-end}
    .surface:lang(en) .copy {width:92px}
    .surface:lang(en) .copy svg {display:none}
  }
  @container (max-width: 335px) {
    .foot .ready {display:none}
  }
  @container (max-width: 305px) {
    .foot {padding-inline:4px;gap:2px}
    .foot .copy,.surface:lang(en) .foot .copy {width:72px;font-size:12px}
    .foot .copy svg {display:none}
    .foot [data-action=expand] {padding-inline:2px;font-size:12px}
  }
  @container (max-width: 200px) {
    .bar,.foot {padding:3px;gap:1px;flex-wrap:wrap}
    button:not(.copy,.toggle) {padding:1px 3px}
    .copy svg {display:none}
    .foot .copy,.surface:lang(en) .foot .copy {width:auto;min-width:60px}
  }
`;

const paths = {
  mark: 'M5 3.5h10A2.5 2.5 0 0 1 17.5 6v7a2.5 2.5 0 0 1-2.5 2.5H9l-4 2.4v-2.4A2.5 2.5 0 0 1 2.5 13V6A2.5 2.5 0 0 1 5 3.5Z M6 8h8M6 11.5h4m3 0h.7',
  arrow: 'm5 12 5-5 5 5',
  insert: 'M3 5V3h10v2M8 3v14M5 17h6M18 10h-7m3-3-3 3 3 3',
  copy: 'M8.5 7h7A1.5 1.5 0 0 1 17 8.5v8a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 16.5v-8A1.5 1.5 0 0 1 8.5 7ZM4 13H3.5A1.5 1.5 0 0 1 2 11.5v-8A1.5 1.5 0 0 1 3.5 2h7A1.5 1.5 0 0 1 12 3.5V4',
  success: 'm3.5 10 4.2 4.2L16.5 5.5',
  error: 'M10 2a8 8 0 1 0 0 16 8 8 0 1 0 0-16ZM10 6v5m0 3v.1',
  lines: 'M2 5h12M2 10h16M2 15h7m3 0h1',
};

// Only inspect branches beside the composer. Transparent grid/flex parents
// may span the entire footer while the visible status pill is small and offset.
// Never observe conversation tokens, editor contents or our own shadow tree.
function statusGeometry(stack,composer,place){
  if(!composer||stack===composer||!stack.contains?.(composer))return null;
  const doc=stack.ownerDocument,win=doc.defaultView;
  const resize=win.ResizeObserver&&new win.ResizeObserver(place);
  const changes=win.MutationObserver&&new win.MutationObserver(records=>{
    // Replacing a timer's text should not re-register every size observer.
    if(records.some(r=>r.type==='childList'&&
      [...r.addedNodes,...r.removedNodes].some(node=>node.nodeType===1)))bind();
    place();
  });
  const roots=[];
  function bind(){
    changes?.disconnect();
    resize?.disconnect();
    roots.length=0;
    if(!stack.contains(composer))return;
    for(let branch=composer;branch!==stack;branch=branch.parentElement){
      const parent=branch.parentElement;
      changes?.observe(parent,{childList:true});
      for(const sibling of parent.children){
        if(sibling===branch)continue;
        roots.push(sibling);
        changes?.observe(sibling,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style']});
        resize?.observe(sibling);
        // A timer can grow without the width of its grid changing.
        if(resize)for(const item of sibling.querySelectorAll('*'))resize.observe(item);
      }
    }
  }
  function rectangles(){
    const output=[];
    function visit(el){
      const css=win.getComputedStyle(el);
      if(css.display==='none'||css.visibility==='hidden'||css.opacity==='0')return;
      const r=el.getBoundingClientRect();
      if(r.width&&r.height&&(
        el.matches('button,a[href],input,select,textarea,canvas,svg,img,[role="button"],[role="timer"]')||
        css.backgroundImage!=='none'||!['transparent','rgba(0, 0, 0, 0)'].includes(css.backgroundColor)||
        css.borderTopWidth!=='0px'||css.borderBottomWidth!=='0px')){
        output.push(r);
        return;
      }
      for(const n of el.childNodes){
        if(n.nodeType===1)visit(n);
        else if(n.nodeType===3){
          // Text-only notices need only the occupied rectangle, never the text.
          const range=doc.createRange();
          range.selectNodeContents(n);
          for(const b of range.getClientRects())if(b.width&&b.height)output.push(b);
        }
      }
    }
    for(const row of roots)visit(row);
    return output;
  }
  bind();
  return {rectangles,close(){resize?.disconnect();changes?.disconnect();roots.length=0;}};
}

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
  const surface = element(root, 'div', { class: 'surface' });
  const toggle = element(surface, 'button', {
    type: 'button', class: 'toggle', 'data-action': 'toggle',
    'aria-controls': 'prediction', 'aria-describedby': 'availability',
  });
  icon(toggle, 'mark', 18);
  const name=element(toggle, 'span', { class: 'name' });
  const availability = element(toggle, 'span', { class: 'availability', id: 'availability' });
  const arrow = icon(toggle, 'arrow', 14);
  const sheet = element(surface, 'section', {
    id: 'prediction', class: 'sheet',
  });
  const bar = element(sheet, 'div', { class: 'bar' });
  function action(parent,id,label,fn) {
    const button=element(parent,'button',{type:'button','data-action':id},label);
    button.addEventListener('click',event=>{if(!destroyed)fn(event)});
    return button;
  }
  const current=action(bar,'current','',()=>show('current'));
  const historyButton=action(bar,'history','',()=>show('history'));
  const gear=action(bar,'settings','⚙',()=>show('settings'));
  gear.className='gear';
  const settings=element(sheet,'div',{class:'settings'});
  const records=element(sheet,'div',{class:'records'});
  const content=element(sheet,'div',{'data-content':'',tabindex:'0',dir:'auto',role:'region'});
  const empty=element(sheet,'div',{class:'empty'});
  icon(empty,'lines',26);
  const message=element(empty,'span');
  const foot=element(sheet,'div',{class:'foot'});
  const back=action(foot,'back','',()=>show(page==='detail'?'history':returnTo,true));
  const previousLabel=element(foot,'span',{class:'ready'});
  const expand=action(foot,'expand','',()=>{full=!full;position()});
  const copyButton=action(foot,'copy','',onCopy);
  copyButton.className='copy';
  const copyIcon=icon(copyButton,'copy',15);
  const copyLabel=element(copyButton,'span');
  const insertButton=action(foot,'insert','',onInsert);
  insertButton.className='copy';
  const insertIcon=icon(insertButton,'insert',15);
  const insertLabel=element(insertButton,'span');
  let armed,spaceRequest,receipt,insertTimer;
  const live=element(surface,'span',{class:'live',role:'status','aria-atomic':'true'});

  let storage;
  try{storage=win.localStorage}catch{}
  const prefs=preferences(storage);
  // Explicit visibility choices from the original panel take priority.
  if(options.editor?.nodeType===1)try{
    if(!storage?.getItem('cpa.timing'))prefs.timing='smart';
  }catch{}
  const choices=[],groups=[];
  function group(key){
    const row=element(settings,'div',{class:'group',role:'group'});
    groups.push({key,row,label:element(row,'span',{})});
    return row;
  }
  function choice(row,key,value,fn){
    const button=action(row,key+'-'+value,'',fn);
    choices.push({button,key,value});
  }
  for(const [key,values] of Object.entries({timing:timings,layout:layouts,language:languages})){
    const row=group(key);
    for(const value of Object.keys(values)){
      choice(row,key,value,()=>{
        prefs[key]=value;
        try{storage?.setItem('cpa.'+key,value)}catch{}
        render();
      });
    }
  }
  const historyPrefs=group('saved');
  const enabled=action(historyPrefs,'enabled','',()=>configure('enabled',!config.enabled));
  const startupPrefs=group('startup');
  const startup=action(startupPrefs,'startup','',()=>configure('startup',!(config?.startup===true)));
  const trayPrefs=group('tray');
  const tray=action(trayPrefs,'tray','',()=>configure('tray',!(config?.tray===true)));
  const retention=group('days');
  for(const days of [1,7,30,90])choice(retention,'days',days,()=>configure('days',days));
  const clear=action(historyPrefs,'clear','',()=>{
    if(!confirmClear){confirmClear=true;render();return}
    configure('clear');
  });
  const note=element(settings,'div',{class:'note',role:'status'});

  let state=reducePanel(null,{type:'reset'});
  let page='current', returnTo='current', original=null, detail=null, pinned=null;
  let older=false, readerScroll=null;
  let config=null, confirmClear=false, pendingAction=null, notice='', revision=0;
  let copyTimer, destroyed=false, watching=false, full=false, drag, selection;
  let previewing=false, leaveTimer, midnightTimer;
  const viewport=win.visualViewport;
  let language,t;
  const historyLabels=new Map();
  function localize(){
    const next=resolveLanguage(prefs.language,doc.documentElement?.lang);
    if(language===next)return;
    language=next;
    t=messages[next];
    surface.setAttribute('lang',next==='zh'?'zh-CN':'en');
    historyButton.textContent=t.history;
    gear.setAttribute('aria-label',t.settings);
    gear.setAttribute('title',t.settings);
    content.setAttribute('aria-label',t.content);
    back.textContent=t.back;
    for(const {key,row,label} of groups){
      row.setAttribute('aria-label',t[key]);
      label.textContent=t[key];
    }
    for(const {button,key,value} of choices){
      button.textContent=key==='days'?t.duration(value):t[key+'s'][value];
    }
    for(const [node,label] of historyLabels)node.textContent=label();
  }
  function syncWatch(){
    if(destroyed)return;
    const active=state.open&&!options.running&&!original&&!doc.hidden&&host.style.display!=='none';
    if(watching===active)return;
    watching=active;
    options.watch?.(active);
  }

  const status=statusGeometry(anchor,widthAnchor,position);
  const dock=options.editor?.nodeType===1&&createDock({concealed,
    doc,win,editor:options.editor,host,root,surface,toggle,sheet,bar,foot,content,settings,historyButton,
    current,gear,copyButton,insertButton,previousLabel,expand,availability,storage,
    action,element,icon,position,onToggle,render,
    get:()=>({page,language,state,pinned,full,timing:prefs.timing,running:options.running,
      latest:!!original?.text&&!options.running&&!options.waiting&&!original.archived&&original.sourceTurnId===options.turnId})
  });
  function position(){
    if(destroyed)return;
    if(dock){dock.position(status);syncWatch();return}
    const stack=anchor.getBoundingClientRect();
    const editor=widthAnchor?.getBoundingClientRect();
    const bounds=status&&editor?.width&&editor.height?editor:
      prefs.layout==='wide'&&editor?.width?{top:stack.top,bottom:stack.bottom,left:editor.left,
        right:editor.right,width:editor.width}:stack;
    const {toggle:button,panel,down,visible}=getPlacement(bounds,{
      width:viewport?.width??win.innerWidth,height:viewport?.height??win.innerHeight,
      left:viewport?.offsetLeft,top:viewport?.offsetTop
    },prefs.layout,full,page,language,status?.rectangles());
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
    sheet.style.height=page==='settings'&&!options.archive?'auto':panel.height+'px';
    sheet.classList.toggle('short',panel.height<146);
    arrow.classList.toggle('reverse',state.open!==down);
    expand.hidden=prefs.layout!=='wide'||!state.text||(!full&&content.scrollHeight<=content.clientHeight+1);
    expand.textContent=full?t.collapse:t.expand;
    syncWatch();
  }

  function awaitingRetention(){
    return pendingAction==='days'&&(page==='detail'||(pinned??original)?.archived===true);
  }

  function render(){
    if(destroyed)return;
    localize();
    const {open,status,text}=state;
    const saving=pendingAction!==null;
    const prior=options.running||!!pinned;
    const reading=page==='current'||page==='detail';
    surface.className='surface '+prefs.layout+(concealed(prefs.timing,options.running,open)?' concealed':'');
    toggle.setAttribute('aria-expanded',String(open));
    const source=pinned&&older?'earlier':prior?'previous':'current';
    name.textContent=t.names[source];
    previousLabel.textContent=t[source];
    toggle.setAttribute('aria-label',t.titles[source]);
    sheet.setAttribute('aria-label',page==='settings'?t.settings:page==='current'?t.titles[source]:t.history);
    const prefix=language==='zh'&&prior&&prefs.layout==='minimal'?t[source]:'';
    availability.textContent=prefix+((original||pinned)?t.ready:t.none);
    availability.classList.toggle('ready',!!(original||pinned));
    current.textContent=options.running?(pinned?t.switchPrevious:t.previous):(pinned?t.switchCurrent:t.current);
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
    message.textContent=prior?t.emptyPrevious:t.empty;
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
    updateCopyLabel();
    const mode=deliveryMode(),result=outcome(mode),review=t.review[result];
    insertButton.hidden=!reading||!options.insert;
    insertButton.disabled=copyButton.disabled||status==='busy'||receipt?.status==='sending'||
      mode!=='draft'&&result!=='idle'&&!review;
    insertButton.dataset.status=result;
    if(review)insertButton.dataset.review='';else delete insertButton.dataset.review;
    insertButton.setAttribute('title',t.insertHint);
    insertIcon.firstChild.setAttribute('d',paths[result]??paths.insert);
    const only=mode==='only',busy=options.running||options.waiting;
    const sending=mode!=='draft';
    const sendAction=only?(language==='zh'?'只发预测':'Send only'):(language==='zh'?'发送':'Send');
    if(dock)insertButton.toggleAttribute('data-only',only);
    if(only){
      if(busy)insertButton.disabled=true;
      insertButton.title=busy?(language==='zh'?'请等本轮结束':'Wait for this reply'):
        (language==='zh'?'只发送这条预测，保留草稿和附件':'Send only this prediction and keep the draft and attachments');
    }else if(sending){
      insertButton.title=language==='zh'?'插入预测并发送整个草稿及全部附件':'Insert and send the entire draft with all attachments';
      if(result==='idle')insertIcon.firstChild.setAttribute('d','M10 17V3m-6 6 6-6 6 6');
    }
    if(review)insertButton.title=review;
    insertLabel.textContent=sending&&result==='idle'?sendAction:t.insert[result];
    live.textContent=review||(result!=='idle'?t.insert[result]:status==='success'||status==='error'?t.copy[status]:'');
    for(const {button,key,value} of choices){
      button.setAttribute('aria-pressed',String((config?.[key]??prefs[key])===value));
      if(key==='days')button.disabled=saving||!config;
    }
    retention.hidden=historyPrefs.hidden=startupPrefs.hidden=trayPrefs.hidden=!options.archive;
    enabled.textContent=pendingAction==='enabled'||(saving&&!config)?t.sync:config?(config.enabled?t.on:t.off):t.unknown;
    enabled.disabled=clear.disabled=saving||!config;
    for(const [key,control] of [['startup',startup],['tray',tray]]){
      const known=typeof config?.[key]==='boolean';
      const blocked=config?.[key+'Blocked'];
      const repair=config?.[key+'Repair']&&!config[key];
      control.textContent=blocked?t.blocked:repair?t.repair:known?t[key+(config[key]?'On':'Off')]:config?t.unknown:'…';
      control.disabled=!!(saving||!known||config.available===false||blocked||repair);
    }
    clear.textContent=confirmClear?t.confirm:t.clear;
    const hints=[pendingAction==='tray'||pendingAction==='startup'?'sync':notice,config?.issue,config?.startupDisabled&&'startupDisabled',config?.trayDisabled&&'trayDisabled',
      ...['startup','tray'].map(k=>config?.[k+'Blocked']?k+'Blocked':config?.[k+'Repair']&&k+'Repair'),
      config?.available!==false&&(config?.conflict?'startupConflict':config?.uncertain&&'startupReview')];
    note.textContent=options.archive?[...new Set(hints.filter(Boolean))].map(k=>t[k]).join(' '):t.unavailable;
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
    setState(next);
    return true;
  }
  function textFor(view){
    if(view==='detail')return detail?.text??'';
    return view==='current'?(pinned??original)?.text??'':'';
  }
  function setState(next){
    state=next;
    armed=spaceRequest=null;
    win.clearTimeout(copyTimer);
    render();
  }
  function refreshText(){
    setState({...state,text:textFor(page),status:'idle'});
  }
  async function configure(action,value){
    if(!options.archive||pendingAction)return;
    pendingAction=action;confirmClear=false;
    render();
    const prior=config;
    try{
      // Same-thread transitions reuse this panel. The bridge validates the
      // owner on reply; keep the control pending until SQLite confirms it.
      const result=await options.archive(action,value);
      if(destroyed)return;
      notice='';
      // Opening settings returns a complete snapshot. A save may only echo
      // the changed preference, so keep unrelated settings on those replies.
      config=action==='settings'?{...result}:{...prior,...result};
      if(action==='startup'||action==='tray'){
        if(!result.issue&&result[action]===value&&!config[action+'Disabled']&&
           !config[action+'Blocked']&&!config[action+'Repair']&&
           !(action==='startup'&&value&&(config.conflict||config.uncertain)))notice='startupSaved';
        else if(result.issue==='startupFailure'&&action==='tray')config.issue='trayFailure';
      }
      if(action==='clear')notice='cleared';
    }catch{
      config=action==='startup'||action==='tray'?{...prior,available:false}:null;
      notice=action==='startup'?'startupFailure':action==='tray'?'trayFailure':'failure';
    }finally{pendingAction=null;render()}
  }
  // Keep just the displayed page while reading a detail or editing settings.
  // Clear it synchronously on revocation, close or an identity boundary.
  let historyView=null;
  function clearRecords(){
    historyView=null;
    records.setAttribute('aria-busy','false');
    win.clearTimeout(midnightTimer);
    historyLabels.clear();
    records.replaceChildren();
  }
  function updateHistoryTimes(entries){
    const now=new Date();
    for(const {button,row} of entries){
      const {label,title}=historyTime(row.received,now);
      button.textContent=label+' · '+row.text.slice(0,90);
      button.setAttribute('title',title);
    }
    // Keep the open page and focus through local midnight, including DST changes.
    const midnight=new Date(now).setHours(24,0,0,0);
    midnightTimer=win.setTimeout(()=>updateHistoryTimes(entries),midnight-now);
  }
  function historyLabel(node,label){
    historyLabels.set(node,label);
    node.textContent=label();
  }
  async function list(cursor=0,restore=false,trigger){
    const id=++revision;
    const old=historyView;
    if(!old){
      clearRecords();
      historyView={cursor:0,info:element(records,'div',{class:'note',role:'status'}),buttons:[],nav:[],scroll:0};
    }
    const view=historyView;
    view.pending=id;
    const scroll=restore?view.scroll:records.scrollTop;
    if(restore)records.scrollTop=scroll;
    const focused=view.buttons.indexOf(root.activeElement);
    for(const button of view.buttons){
      button.disabled=true;
      button.dataset.progress=button===trigger?'loading':'';
    }
    if(trigger)trigger.textContent=t.loading;
    records.setAttribute('aria-busy',String(!!options.archive));
    historyLabel(view.info,()=>options.archive?t.loading:t.unavailable);
    if(!options.archive)return;
    try{
      const {rows,more}=await options.archive('list',cursor);
      if(destroyed||id!==revision)return;
      // An older page can disappear while the reader is open. Only fall
      // back once the archive confirms that its cursor has no rows left.
      if(cursor&&!rows.length){
        if(cursor===view.cursor){
          clearRecords();
          return list();
        }
        view.scroll=scroll;
        return list(view.cursor,true);
      }
      clearRecords();
      const info=element(records,'div',{class:'note',role:'status'});
      const nav=[];
      historyView={cursor,info,nav,buttons:[],scroll:restore?scroll:0};
      const navigation=(key,target)=>{
        const button=action(records,key,'',()=>list(target,false,button));
        nav.push(button);
        historyLabel(button,()=>button.dataset.progress==='loading'?t.loading:
          button.dataset.progress==='retry'?t[key]+' · '+t.retry:t[key]);
      };
      historyLabel(info,()=>rows.length?t.hint:t.noRecords);
      if(cursor)navigation('newest',0);
      const entries=rows.map(row=>({
        row,button:action(records,'record','',()=>{detail=row;show('detail')})
      }));
      historyView.entries=entries;
      if(entries.length)updateHistoryTimes(entries);
      if(more&&rows.length)navigation('older',rows.at(-1).id);
      historyView.buttons=[...entries.map(e=>e.button),...nav];
      records.scrollTop=restore?scroll:0;
      if(focused>=0&&doc.activeElement===doc.body)
        historyView.buttons[restore?focused:0]?.focus({preventScroll:true});
    }catch{
      if(destroyed||id!==revision)return;
      view.pending=null;
      records.setAttribute('aria-busy','false');
      historyLabel(view.info,()=>t.failure);
      // Old rows are display-only until the archive authorizes a new page.
      for(const button of view.nav)button.disabled=false;
      if(trigger){
        trigger.dataset.progress='retry';
        trigger.textContent=historyLabels.get(trigger)();
      }else if(!view.retry){
        const retry=action(records,'retry','',()=>list(cursor,true,retry));
        view.retry=retry;
        view.nav.push(retry);view.buttons.push(retry);
        historyLabel(retry,()=>retry.dataset.progress==='loading'?t.loading:t.retry);
      }
    }
  }
  function show(next,returning=false){
    if(page==='history'&&historyView)historyView.scroll=records.scrollTop;
    if(next==='settings'&&page!=='settings'){
      returnTo=page;
      readerScroll=content.hidden?null:content.scrollTop;
    }
    if(next==='current'&&page==='current'||next==='history')pinned=null;
    page=next;revision++;confirmClear=false;
    clearSelection();
    refreshText();
    if(page==='history')list(returning?historyView?.cursor??0:0,returning);
    else if(page==='current')clearRecords();
    if(page==='settings')configure('settings');
  }
  function textKind(){
    return page==='detail'?'history':pinned?'pinned':'current';
  }
  function deliveryMode(){
    const mode=dock?dock.delivery():'draft';
    return mode==='send'&&(options.running||options.waiting)?'draft':mode;
  }
  function itemKey(){
    const row=page==='detail'?detail:page==='current'?(pinned??original):null;
    if(row?.id!=null)return 'history/'+row.id;
    return row?.sourceTurnId!=null?'turn/'+row.sourceTurnId:row;
  }
  // The clipboard has its own transactions and feedback timer. A copy
  // cannot release the send lock or consume an outstanding native receipt.
  function outcome(mode){
    return receipt?.mode===mode&&receipt.item===itemKey()?receipt.status:'idle';
  }
  function clearReceipt(){
    receipt=null;
    win.clearTimeout(insertTimer);
    render();
  }
  function editorChanged(){
    if(receipt?.unchanged&&!receipt.unchanged())clearReceipt();
  }
  const editor=options.editor;
  editor?.addEventListener?.('input',editorChanged);
  editor?.addEventListener?.('keyup',editorChanged);
  function press(){
    return {reader:state,mode:deliveryMode(),status:insertButton.dataset.status};
  }
  function samePress(start){
    return start?.reader===state&&start.mode===deliveryMode()&&start.status===insertButton.dataset.status;
  }
  insertButton.addEventListener('pointerdown',()=>{armed=press()});
  insertButton.addEventListener('pointercancel',()=>{armed=null});
  // Enter activates on press; Space activates on release. Reject repeats
  // and a changed reader, while retaining native accessibility activation.
  insertButton.addEventListener('keydown',event=>{
    if(event.key!==' '&&event.key!=='Enter')return;
    if(event.repeat||event.isComposing){event.preventDefault();return}
    if(event.key===' ')spaceRequest=press();
  });
  insertButton.addEventListener('keyup',event=>{
    if(event.key!==' ')return;
    if(!samePress(spaceRequest)||event.isComposing)event.preventDefault();
    spaceRequest=null;
  });
  insertButton.addEventListener('blur',()=>{spaceRequest=null});
  function isCopyKey(event){
    return event.ctrlKey&&!event.altKey&&!event.shiftKey&&!event.metaKey&&
      event.key.toLowerCase()==='c'&&!event.isComposing;
  }
  function copying(event){
    return event.type==='pointerdown'&&event.composedPath().includes(copyButton)||
      event.type==='keydown'&&!!selection&&(event.key==='Control'||isCopyKey(event));
  }
  async function onInsert(event){
    if(!event.isTrusted||event.detail>1||(event.detail&&!samePress(armed))||
       !state.open||!state.text||insertButton.hidden||insertButton.disabled||awaitingRetention())return;
    armed=null;
    const mode=deliveryMode(),only=mode==='only',send=mode!=='draft';
    const prior=outcome(mode);
    // Review actions never submit. An ambiguous independent send needs
    // a separate, deliberate press after the user checks the conversation.
    if(prior==='unknown'){clearReceipt();return}
    if(prior==='inDraft'||prior==='checkDraft'){
      editor?.focus?.({preventScroll:true});
      editorChanged();
      return;
    }
    if(receipt?.status==='sending'||send&&prior!=='idle')return;
    if(only&&(options.running||options.waiting))return;
    const request={mode,item:itemKey(),status:'sending'};
    const view=revision;
    receipt=request;
    win.clearTimeout(insertTimer);
    if(send)render();
    let result='error';
    try{
      const confirm=send?()=>!destroyed&&receipt===request&&revision===view&&
        request.item===itemKey()&&mode===deliveryMode()&&state.open&&!awaitingRetention():null;
      const value=options.insert(state.text,textKind(),confirm,only,copying);
      result=send?await value:value;
    }catch{}
    if(destroyed||receipt!==request)return;
    receipt={...request,status:result?.status??result,unchanged:result?.unchanged};
    render();
    if(!t.review[receipt.status])insertTimer=win.setTimeout(clearReceipt,1800);
  }
  function updateCopyLabel(){
    copyLabel.textContent=awaitingRetention()?t.sync:selection&&state.status==='idle'?t.copyPart:t.copy[state.status];
  }
  async function onCopy(){
    if(awaitingRetention()||!dispatch({type:'copy'}))return;
    const request=state;
    let ok=false;
    const range=selection?{start:selection.startOffset,end:selection.endOffset}:null;
    try{await options.copy(request.text,textKind(),range);ok=true}catch{}
    if(dispatch({type:'result',request,ok})){
      copyTimer=win.setTimeout(()=>dispatch({type:'clear'}),2400);
    }
  }
  function cancelClose(){
    win.clearTimeout(leaveTimer);
    leaveTimer=undefined;
  }
  function pinPreview(){
    cancelClose();
    previewing=false;
  }
  function closePreviewSoon(){
    if(!previewing||leaveTimer!==undefined)return;
    leaveTimer=win.setTimeout(()=>{
      leaveTimer=undefined;
      if(previewing&&!destroyed&&state.open)onToggle();
    },300);
  }
  // Only the button starts a preview. Crossing the gap to the sheet
  // briefly leaves the surface, so re-entry cancels the pending close.
  function previewOnButton(e){
    if(!dock&&prefs.layout==='wide'&&e.pointerType!=='touch'&&!e.buttons&&
       concealed(prefs.timing,options.running,state.open)){
      previewing=true;
      dispatch({type:'toggle'});
    }
  }
  let autoOpened=false;
  function onToggle(){
    autoOpened=false;
    pinPreview();
    if(!dispatch({type:'toggle'}))return;
    if(!state.open){
      detail=null;pinned=null;show('current');
    }
  }
  function activateToggle(){
    if(previewing)pinPreview();
    else onToggle();
  }

  // The document selection belongs to ProseMirror, including during IME.
  // Highlight a separate Range on drag without touching focus or Selection.
  let scrollFrame;
  function endDrag(){
    drag=null;
    if(scrollFrame)win.cancelAnimationFrame(scrollFrame);
    scrollFrame=null;
  }
  function clearSelection(){
    endDrag();
    if(!selection)return;
    win.CSS.highlights.delete('cpa-selection');
    selection=null;
    win.removeEventListener('keydown',selectionKey,true);
    win.removeEventListener('pointerdown',outside,true);
    win.removeEventListener('blur',clearSelection);
    win.removeEventListener('beforeinput',clearSelection,true);
    updateCopyLabel();
  }
  function outside(event){
    if(!event.composedPath().includes(copyButton))clearSelection();
  }
  function selectionKey(event){
    if(!event.isTrusted||!selection)return;
    if(isCopyKey(event)){
      event.preventDefault();
      event.stopImmediatePropagation();
      if(!event.repeat&&state.open&&!content.hidden&&host.style.display!=='none')onCopy();
    }else if(!['Control','Shift','Alt','Meta'].includes(event.key))clearSelection();
  }
  function offset(x,y){
    const point=doc.caretPositionFromPoint?.(x,y,{shadowRoots:[root]});
    return point&&point.offsetNode===content.firstChild?point.offset:null;
  }
  function extendSelection(){
    if(!drag||drag.from==null||!win.Highlight)return;
    const box=content.getBoundingClientRect();
    const to=offset(clamp(drag.x,box.left+2,box.right-6),clamp(drag.y,box.top+2,box.bottom-2));
    if(to==null)return;
    if(!selection){
      if(to===drag.from)return;
      selection=doc.createRange();
      win.addEventListener('keydown',selectionKey,true);
      win.addEventListener('pointerdown',outside,true);
      win.addEventListener('blur',clearSelection);
      win.addEventListener('beforeinput',clearSelection,true);
      updateCopyLabel();
    }
    selection.setStart(content.firstChild,Math.min(to,drag.from));
    selection.setEnd(content.firstChild,Math.max(to,drag.from));
    win.CSS.highlights.set('cpa-selection',new win.Highlight(selection));
    const speed=drag.y<box.top?-8:drag.y>box.bottom?8:0;
    if(speed&&!scrollFrame){
      scrollFrame=win.requestAnimationFrame(()=>{
        scrollFrame=null;
        const before=content.scrollTop;
        content.scrollTop+=speed;
        if(content.scrollTop!==before)extendSelection();
      });
    }
  }
  content.addEventListener('pointerdown',e=>{
    clearSelection();
    if(e.button!==0)return;
    if(state.status!=='idle'&&state.status!=='busy')dispatch({type:'clear'});
    drag={x:e.clientX,y:e.clientY,from:offset(e.clientX,e.clientY)};
    if(e.isTrusted)content.setPointerCapture(e.pointerId);
  });
  content.addEventListener('pointermove',e=>{
    if(!drag||!(e.buttons&1))return;
    drag.x=e.clientX;drag.y=e.clientY;
    extendSelection();
  });
  content.addEventListener('pointercancel',clearSelection);
  content.addEventListener('pointerup',()=>{
    endDrag();
    if(selection?.collapsed)clearSelection();
  });
  content.addEventListener('lostpointercapture',endDrag);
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
      e.preventDefault();
    }
  });
  root.addEventListener('pointerdown',keepSelection);
  root.addEventListener('mousedown',keepSelection);
  for(const key of ['click','pointerup','mouseup'])root.addEventListener(key,e=>e.stopPropagation());
  toggle.addEventListener('click',activateToggle);
  root.addEventListener('focusin',pinPreview);
  toggle.addEventListener('pointerenter',previewOnButton);
  surface.addEventListener('pointerenter',cancelClose);
  surface.addEventListener('pointerleave',closePreviewSoon);
  win.addEventListener('blur',closePreviewSoon);
  function onScroll(event){
    // The timeline scrolls independently of the fixed composer. Still
    // track ancestors, status rows and the toolbar itself.
    const target=event.target;
    if(dock&&target!==doc&&target!==win&&!target?.contains?.(anchor)&&
        (!anchor.contains?.(target)||options.editor.contains(target)))return;
    position();
  }
  doc.addEventListener('visibilitychange',syncWatch);
  win.addEventListener('resize',position);
  win.addEventListener('scroll',onScroll,true);
  viewport?.addEventListener('resize',position);
  viewport?.addEventListener('scroll',position);
  // A floating/rearranged pane can also move without resizing any ancestor.
  // A tight intersection boundary watches the editor itself, never a stream
  // of conversation mutations. No frame loop runs while the pane is still.
  const box=widthAnchor??anchor;
  let movement;
  function watchMovement(){
    movement?.disconnect();
    if(!dock||!win.IntersectionObserver||destroyed)return;
    const r=box.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const rootMargin=[1-Math.floor(r.top),Math.ceil(r.right)-win.innerWidth+1,
      Math.ceil(r.bottom)-win.innerHeight+1,1-Math.floor(r.left)].map(v=>v+'px').join(' ');
    movement=new win.IntersectionObserver(([entry],self)=>{
      if(destroyed||self!==movement||!entry)return;
      const next=entry.boundingClientRect;
      if(Math.abs(r.left-next.left)<1&&Math.abs(r.top-next.top)<1)return;
      position();
      watchMovement();
    },{rootMargin,threshold:1});
    movement.observe(box);
  }
  const observer=win.ResizeObserver&&new win.ResizeObserver(entries=>{
    position();
    if(dock&&(!movement||entries?.some(entry=>entry.target===box)))watchMovement();
  });
  const localeObserver=win.MutationObserver&&new win.MutationObserver(()=>{
    if(prefs.language==='auto')render();
  });
  localeObserver?.observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
  observer?.observe(anchor);
  if(widthAnchor&&widthAnchor!==anchor)observer?.observe(widthAnchor);
  // A side pane can move the centered composer while both of our anchors
  // stay at max width. Watch its containing layout, never chat or draft nodes.
  if(dock&&observer){
    for(let parent=(widthAnchor??anchor).parentElement;parent&&parent!==doc.body;parent=parent.parentElement){
      if(parent!==anchor)observer.observe(parent);
      if(parent.tagName==='MAIN')break;
    }
  }
  if(dock)dock.mount();else doc.body.append(host);
  render();

  return {
    host,
    update(value,fresh=false){
      if(destroyed)return;
      const incoming=dock&&fresh&&dock.automatic()&&!options.running&&!options.waiting&&
        !original&&value?.text&&value.sourceTurnId===options.turnId;
      original=value?.text?value:null;
      if(incoming&&!state.open&&page==='current'&&!pinned){
        autoOpened=true;
        state={...state,open:true};
      }
      if(page==='current'&&!pinned)dispatch({type:'update',value});
      else render();
    },
    pinned(){return pinned},
    revokeHistory(keep=()=>false,partial=false){
      const view=historyView;
      if(!partial)revision++;
      else if(view&&page==='history')view.scroll=records.scrollTop;
      if(original?.archived&&!keep(original))original=null;
      if(pinned?.archived&&!keep(pinned))pinned=null;
      if(detail&&!keep(detail)){
        detail=null;
        if(returnTo==='detail')returnTo='history';
        if(page==='detail')page='history';
      }
      if(!partial)clearRecords();
      else if(view?.entries){
        // Drop expired text immediately, including in a hidden page. Keep
        // surviving rows visible during refresh and retain its back target.
        const entries=view.entries.filter(({row,button})=>{
          if(keep(row))return true;
          button.disabled=true;
          button.remove();
          return false;
        });
        if(entries.length!==view.entries.length){
          win.clearTimeout(midnightTimer);
          view.entries=entries;
          view.buttons=[...entries.map(e=>e.button),...view.nav];
          if(entries.length)updateHistoryTimes(entries);
        }
      }
      refreshText();
      if(page==='history'&&(!partial||view?.pending!==revision))list(historyView?.cursor??0,partial);
    },
    transition(next){
      if(dock&&autoOpened&&state.open&&page==='current'&&!drag&&!selection&&!pinned&&
         (next.running!==options.running||next.turnId!==options.turnId))onToggle();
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
      if(page==='history'&&(!historyView?.buttons.length||historyView.buttons.some(b=>b.disabled)))
        list(historyView?.cursor??0,true);
      if(page==='settings')configure('settings');
    },
    archiveError(){notice='failure';render()},
    reset(){
      pinPreview();
      original=pinned=detail=null;
      page='current';revision++;
      clearRecords();
      dispatch({type:'reset'});
    },
    destroy(){
      if(destroyed)return;
      destroyed=true;
      pinPreview();
      toggle.removeEventListener('pointerenter',previewOnButton);
      surface.removeEventListener('pointerenter',cancelClose);
      surface.removeEventListener('pointerleave',closePreviewSoon);
      win.removeEventListener('blur',closePreviewSoon);
      clearSelection();
      doc.removeEventListener('visibilitychange',syncWatch);
      if(watching)options.watch?.(false);
      win.clearTimeout(copyTimer);
      win.clearTimeout(insertTimer);
      editor?.removeEventListener?.('input',editorChanged);
      editor?.removeEventListener?.('keyup',editorChanged);
      receipt=armed=spaceRequest=null;
      observer?.disconnect();
      movement?.disconnect();
      if(dock)dock.close();status?.close();
      localeObserver?.disconnect();
      win.removeEventListener('resize',position);
      win.removeEventListener('scroll',onScroll,true);
      viewport?.removeEventListener('resize',position);
      viewport?.removeEventListener('scroll',position);
      host.remove();
      content.textContent='';
      clearRecords();
      original=pinned=detail=null;
      state=null;
    }
  };
}
