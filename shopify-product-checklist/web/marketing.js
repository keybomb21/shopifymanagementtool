import { animateEntrance } from './motion.js';

const stages = ['Backlog', 'In Progress', 'For Review', 'Approved', 'Scheduled', 'Published'];
const types = ['Post', 'Product promotion', 'Paid campaign', 'Creative asset'];
const formats = ['Single Image','Carousel','Reel/Video','Article','EDM'];
const pillars = ['Product Spotlights','Promotions','Product Education','Lifestyle/Inspiration','Customer Experience','Others'];
const stores = ['Garden Art', 'Jardin de Chloe', 'Overstock Furnitures'];
const storeNames = {'garden-art':'Garden Art','jardin-de-chloe':'Jardin de Chloe','overstock-furnitures':'Overstock Furnitures'};
const groups = [
  ['Workspace', [['Overview','Overview','Your marketing activity at a glance.'],['Content Calendar','Calendar','Plan upcoming posts and campaigns.'],['Marketing Board','Marketing board','Manage work from idea to publication.'],['Product Marketing Board','Product promotions','Plan promotions for your Shopify products.']]],
  ['Advertising & assets', [['Paid Ads Campaigns','Paid campaigns','Manage campaign objectives, budgets and results.'],['Creative Assets','Creative assets','Organise your creative links and approval workflow.'],['Performance Reports','Reports','Review manually recorded campaign performance.']]]
];
const descriptions = Object.fromEntries(groups.flatMap(([,items])=>items.map(([id,label,desc])=>[id,{label,desc}])));
function el(tag, text, cls) { const n=document.createElement(tag); if(text!=null)n.textContent=text; if(cls)n.className=cls; return n; }
function button(text,action,cls='button'){const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b;}
const icons = {
  Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'Content Calendar':'M4 6h16v15H4z M8 3v6 M16 3v6 M4 11h16',
  'Marketing Board':'M3 4h18v16H3z M9 4v16 M15 4v16 M5 8h2 M11 8h2 M17 8h2',
  'Product Marketing Board':'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10',
  'Paid Ads Campaigns':'M3 9h5l12-5v16l-12-5H3z M8 15l2 6',
  'Creative Assets':'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15 8h.01',
  'Performance Reports':'M4 3v17h17 M8 16v-5 M13 16V7 M18 16V4',
  plus:'M12 5v14 M5 12h14', refresh:'M20 7a9 9 0 10 2 8 M20 3v5h-5', search:'M10 3a7 7 0 100 14 7 7 0 000-14z M15 15l6 6',
  left:'M15 6l-6 6 6 6', right:'M9 6l6 6-6 6', check:'M5 12l4 4L19 6', clock:'M12 3a9 9 0 100 18 9 9 0 000-18z M12 7v5l3 2'
};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[name]||icons.Overview);svg.append(path);return svg;}
function iconButton(name,label,action,cls='button'){const b=button('',action,cls);b.append(icon(name),el('span',label));return b;}
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dateLabel(value){if(!value)return 'Not scheduled';const [y,m,d]=value.slice(0,10).split('-').map(Number);const date=new Date(y,m-1,d);return Number.isNaN(date.valueOf())?value:date.toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})+(value.includes('T')?' · '+value.slice(11,16):'');}
function overdue(r){if(!r.scheduled||r.status==='Published')return false;try{const now=new Intl.DateTimeFormat('sv-SE',{timeZone:r.timezone||'UTC',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).replace(' ','T');return r.scheduled<now}catch{return false}}
function pill(value){const n=el('span',value||'Backlog','mk-pill');n.dataset.status=(value||'Backlog').toLowerCase().replaceAll(' ','-');return n;}
async function api(body){const response=await fetch('/api/workspace/marketing',{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw Error(data.error||'Marketing request failed.');return data;}
export function connectMarketing({viewer,products}){
  const workspace=document.querySelector('#marketing-workspace');
  const sidebar=el('nav',null,'mk-nav');sidebar.setAttribute('aria-label','Marketing sections');
  const main=el('div',null,'mk-main');
  const header=el('div',null,'mk-section-heading');const heading=el('h2');const description=el('p');const headingText=el('div');headingText.append(heading,description);
  const create=iconButton('plus','New item',()=>edit(defaultRecord()),'button button-primary mk-primary');
  header.append(headingText,create);
  const toolbar=el('div',null,'mk-toolbar');
  const status=el('p',null,'mk-message');status.setAttribute('role','status');
  const body=el('div',null,'marketing-body');const editor=el('section',null,'card marketing-editor');editor.hidden=true;
  let records=[],view='Overview',month=new Date(),store='',search='',loaded=false,loading=null,generation=0,editing=false;
  const navButtons=new Map();
  const briefing=el('section',null,'sidebar-group mk-sidebar-brief');
  const briefCounts=el('p',null,'sidebar-brief-text');briefing.append(el('h2','Marketing snapshot','sidebar-group-title'),briefCounts);
  for(const [group,items] of groups){const section=el('div',null,'mk-nav-group');section.append(el('p',group,'mk-nav-label'));for(const [id,label] of items){const b=iconButton(id,label,()=>switchView(id),'mk-nav-button');navButtons.set(id,b);section.append(b)}sidebar.append(section)}
  sidebar.append(briefing);
  const storeFilter=el('select',null,'field-control');storeFilter.setAttribute('aria-label','Filter store');for(const x of ['',...stores])storeFilter.add(new Option(x||'All stores',x));storeFilter.onchange=()=>{store=storeFilter.value;render()};
  const searchInput=el('input',null,'field-control');searchInput.type='search';searchInput.placeholder='Search marketing items';searchInput.setAttribute('aria-label','Search marketing items');searchInput.oninput=()=>{search=searchInput.value.toLowerCase();render()};
  const searchWrap=el('div',null,'mk-search');searchWrap.append(icon('search'),searchInput);
  const refresh=iconButton('refresh','Refresh',load,'button mk-refresh');const clearFilters=button('Clear filters',()=>{store='';search='';storeFilter.value='';searchInput.value='';render()},'mk-link');clearFilters.hidden=true;
  toolbar.append(searchWrap,storeFilter,clearFilters,refresh);
  main.append(header,toolbar,status,editor,body);workspace.replaceChildren(main);document.querySelector('#sidebar-marketing').replaceChildren(sidebar);
  function switchView(id){
    if(editing&&!confirm('Discard unsaved marketing item changes?'))return;
    const changed=id!==view;
    closeEditor(false);view=id;render();
    if(changed)animateEntrance([header,toolbar,body.querySelector('.mk-metrics, .mk-panel-heading, .mk-lane-heading')],{duration:260,distance:9,stagger:0,limit:3,opacity:.58});
  }
  function defaultRecord(){return {type:view==='Paid Ads Campaigns'?'Paid campaign':view==='Product Marketing Board'?'Product promotion':view==='Creative Assets'?'Creative asset':'Post',store};}
  async function load(){
    if(loading)return loading;const current=++generation;refresh.disabled=true;
    loading=(async()=>{try{status.textContent='Loading marketing records…';const result=await api();if(current!==generation)return;records=result.records;loaded=true;status.textContent='';render()}catch(e){if(current===generation)status.textContent=e.message}finally{if(current===generation){loading=null;refresh.disabled=false}}})();return loading;
  }
  function clear(){generation++;loading=null;loaded=false;records=[];refresh.disabled=false;closeEditor();body.replaceChildren();status.textContent='';briefCounts.textContent='';}
  function closeEditor(animate=true){const wasEditing=editing;editing=false;editor.hidden=true;editor.replaceChildren();body.hidden=false;toolbar.hidden=false;create.hidden=false;render();if(wasEditing&&animate!==false)animateEntrance([header,toolbar],{duration:260,distance:9,stagger:0,limit:2,opacity:.65});}
  function panel(title,action){const p=el('section',null,'card mk-panel');const h=el('div',null,'mk-panel-heading');h.append(el('h3',title));if(action)h.append(action);p.append(h);return p;}
  function empty(message,action){const n=el('div',null,'mk-empty');n.append(el('p',message));if(action)n.append(action);return n;}
  function card(r){const n=el('article',null,'marketing-card');const meta=el('div',null,'mk-card-meta');meta.append(el('span',r.store||'No store'),pill(r.status));n.append(meta,el('strong',r.title,'mk-card-title'),el('p',[r.format||r.type,r.pillar,r.platform,r.assignee].filter(Boolean).join(' · '),'mk-muted'));if(r.scheduled)n.append(el('p',dateLabel(r.scheduled)+(r.timezone?' · '+r.timezone:''),'mk-muted'));n.append(button('View / edit',()=>edit(r),'mk-link'));return n;}
  function row(r){const n=button('',()=>edit(r),'mk-list-row');const txt=el('div');txt.append(el('strong',r.title),el('span',[r.store,r.format,r.pillar,r.platform,r.scheduled?dateLabel(r.scheduled):''].filter(Boolean).join(' · '),'mk-muted'));n.append(txt,pill(r.status));return n;}
  function metrics(stats){const grid=el('div',null,'mk-metrics');for(const [label,value,ico,hint] of stats){const n=el('article',null,'card mk-metric');const top=el('div',null,'mk-metric-top');top.append(el('span',label),icon(ico));n.append(top,el('strong',String(value),'mk-value'));if(hint)n.append(el('p',hint,'mk-muted'));grid.append(n)}return grid;}
  function render(){
    heading.textContent=descriptions[view].label;description.textContent=descriptions[view].desc;create.querySelector('span').textContent=view==='Paid Ads Campaigns'?'New campaign':view==='Creative Assets'?'Add asset':view==='Product Marketing Board'?'New promotion':'New item';
    for(const [id,b] of navButtons){b.setAttribute('aria-pressed',String(id===view));if(id===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
    briefCounts.textContent=loaded?records.filter(r=>r.status==='Scheduled').length+' scheduled · '+records.filter(r=>r.status==='For Review').length+' for review':'Loading marketing summary…';
    clearFilters.hidden=!store&&!search;body.replaceChildren();
    if(editing)return;
    const items=records.filter(r=>(!store||r.store===store)&&(!search||JSON.stringify(r).toLowerCase().includes(search)));
    const paid=items.filter(r=>r.type==='Paid campaign');const sum=k=>paid.reduce((n,r)=>n+Number(r[k]||0),0);
    if(view==='Overview'){
      body.append(metrics([['Scheduled posts',items.filter(r=>r.type==='Post'&&r.status==='Scheduled').length,'Content Calendar','Ready on the calendar'],['Paid campaigns',paid.length,'Paid Ads Campaigns','Campaign records'],['Awaiting approval',items.filter(r=>r.status==='For Review').length,'check','Needs review'],['Overdue items',items.filter(overdue).length,'clock','Past scheduled time']]));
      const layout=el('div',null,'mk-overview-grid');
      const upcoming=panel('Upcoming schedule',button('View calendar',()=>switchView('Content Calendar'),'mk-link'));
      const events=items.filter(r=>r.scheduled&&!overdue(r)&&r.status!=='Published').sort((a,b)=>a.scheduled.localeCompare(b.scheduled)).slice(0,5);
      upcoming.append(...(events.length?events.map(row):[empty('No upcoming content yet.',button('Plan content',()=>edit({type:'Post',store}),'mk-link'))]));
      const approvals=panel('Needs attention',button('View board',()=>switchView('Marketing Board'),'mk-link'));
      const queue=items.filter(r=>r.status==='For Review'||overdue(r)).slice(0,5);approvals.append(...(queue.length?queue.map(row):[empty('You are all caught up.')]));
      layout.append(upcoming,approvals);body.append(layout);
      const recent=panel('Recently updated',button('View board',()=>switchView('Marketing Board'),'mk-link'));recent.append(...(items.length?items.slice(0,5).map(row):[empty('No marketing records yet. Create an item to get started.')]));body.append(recent);return;
    }
    if(view==='Performance Reports'){
      const spend=sum('spend'),revenue=sum('revenue'),conversions=sum('conversions'),impressions=sum('impressions');
      const money=v=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD',currencyDisplay:'narrowSymbol'}).format(v);
      body.append(metrics([['Spend (AUD)',money(spend),'Paid Ads Campaigns'],['Revenue (AUD)',money(revenue),'Performance Reports'],['ROAS',spend?(revenue/spend).toFixed(2)+'×':'—','Performance Reports'],['CPA (AUD)',conversions?money(spend/conversions):'—','Paid Ads Campaigns'],['CTR',impressions?(sum('clicks')/impressions*100).toFixed(2)+'%':'—','Performance Reports']]));
      const p=panel('Campaign results');p.append(el('p','Manually entered metrics · AUD · No advertising account is connected.','mk-muted'));p.append(...(paid.length?paid.map(row):[empty('No campaign results to report yet.')]));body.append(p);return;
    }
    if(view==='Content Calendar'){
      const p=panel('Publishing calendar');const nav=el('div',null,'mk-calendar-nav');
      const prev=iconButton('left','Previous',()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);render()},'button mk-calendar-button');const next=iconButton('right','Next',()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);render()},'button mk-calendar-button');
      nav.append(prev,el('strong',month.toLocaleDateString('en-AU',{month:'long',year:'numeric'})),button('Today',()=>{month=new Date();render()},'button'),next);p.append(nav);
      const grid=el('div',null,'marketing-calendar');const y=month.getFullYear(),m=month.getMonth(),today=dayKey(new Date());for(const d of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])grid.append(el('span',d,'mk-weekday'));
      for(let i=0;i<(new Date(y,m,1).getDay()+6)%7;i++)grid.append(el('div',null,'marketing-day mk-blank'));
      for(let d=1;d<=new Date(y,m+1,0).getDate();d++){const date=dayKey(new Date(y,m,d)),cell=el('div',null,'marketing-day');const events=items.filter(r=>r.scheduled?.startsWith(date)).sort((a,b)=>a.scheduled.localeCompare(b.scheduled));if(date===today)cell.dataset.today='true';if(events.length)cell.dataset.events='true';const bar=el('div',null,'mk-day-heading');bar.append(el('span',String(d),'mk-day-number'),el('span',new Date(y,m,d).toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'}),'mk-day-full'));const add=button('+',()=>edit({type:'Post',store,scheduled:date+'T09:00'}),'mk-day-add');add.setAttribute('aria-label','Plan content on '+date);bar.append(add);cell.append(bar);for(const r of events){const entry=button(r.scheduled.slice(11,16)+' '+r.title,()=>edit(r),'mk-calendar-event');entry.dataset.status=r.status.toLowerCase().replaceAll(' ','-');cell.append(entry)}grid.append(cell)}
      p.append(grid,el('p','On smaller screens, scheduled days and today appear in a compact agenda. Use New item to plan any other date.','mk-calendar-hint'));body.append(p);return;
    }
    if(view==='Product Marketing Board'){
      const p=panel('Products ready for promotion');const ready=products().filter(r=>r.qaStatus==='approved'&&r.shopifyStatus==='active'&&(!store||storeNames[r.store]===store)&&!records.some(x=>x.productId===r.id&&x.type==='Product promotion')&&(!search||(r.name+' '+(r.sku||'')).toLowerCase().includes(search)));
      const list=el('div',null,'mk-ready-list');for(const r of ready.slice(0,6)){const n=el('div',null,'mk-ready-row');const txt=el('div');txt.append(el('strong',r.name),el('p',[storeNames[r.store],r.sku].filter(Boolean).join(' · '),'mk-muted'));n.append(txt,button('Plan promotion',()=>edit({type:'Product promotion',productId:r.id,title:r.name,store:storeNames[r.store]}),'mk-link'));list.append(n)}
      if(ready.length>6){const more=el('details',null,'mk-more-products');more.append(el('summary','View '+(ready.length-6)+' more products'));for(const r of ready.slice(6)){const n=el('div',null,'mk-ready-row');n.append(el('strong',r.name),button('Plan promotion',()=>edit({type:'Product promotion',productId:r.id,title:r.name,store:storeNames[r.store]}),'mk-link'));more.append(n)}list.append(more)}
      p.append(ready.length?list:empty('No additional approved, active products match this filter.'));body.append(p);
    }
    const filtered=items.filter(r=>view==='Product Marketing Board'?r.type==='Product promotion':view==='Paid Ads Campaigns'?r.type==='Paid campaign':view==='Creative Assets'?r.type==='Creative asset':true);
    const board=el('div',null,'marketing-board');board.setAttribute('aria-label','Marketing workflow board');
    for(const stage of stages){const lane=el('section',null,'marketing-lane');const laneHeading=el('div',null,'mk-lane-heading');const list=filtered.filter(r=>r.status===stage);laneHeading.append(pill(stage),el('span',String(list.length),'mk-muted'));lane.append(laneHeading);for(const r of list)lane.append(card(r));if(!list.length)lane.append(el('p','No items','mk-lane-empty'));if(stage==='Backlog'||stage==='In Progress')lane.append(button('+ Add item',()=>edit({...defaultRecord(),status:stage}),'mk-link'));board.append(lane)}body.append(board);
  }
  function edit(record){
    if(editing&&!confirm('Discard unsaved marketing item changes?'))return;
    editing=true;editor.hidden=false;body.hidden=true;toolbar.hidden=true;create.hidden=true;editor.replaceChildren();
    const top=el('div',null,'mk-panel-heading');top.append(el('h3',record.id?'Edit marketing item':'Create marketing item'),button('Back to '+descriptions[view].label,closeEditor,'mk-link'));editor.append(top);
    const form=el('form',null,'mk-editor-form');const inputs={};form.addEventListener('invalid',e=>{const details=e.target.closest('details');if(details)details.open=true;},true);
    function section(title,desc,collapse=false){const wrap=el(collapse?'details':'section',null,'mk-form-section');if(collapse){wrap.append(el('summary',title));}else{wrap.append(el('h4',title));}if(desc)wrap.append(el('p',desc,'mk-muted'));const grid=el('div',null,'mk-form-grid');wrap.append(grid);form.append(wrap);return {wrap,grid}}
    function field(grid,name,label,options,type='text',wide=false){const wrapper=el('label',label,'field-label'+(wide?' mk-field-wide':''));const input=el(options?'select':type==='textarea'?'textarea':'input',null,'field-control');if(options)for(const [value,label] of options.map(x=>Array.isArray(x)?x:[x,x]))input.add(new Option(label,value));else if(type!=='textarea')input.type=type;input.name=name;input.value=record[name]??(name==='type'?'Post':name==='status'?'Backlog':name==='timezone'?Intl.DateTimeFormat().resolvedOptions().timeZone:'');if(options&&record[name]&&!Array.from(input.options).some(o=>o.value===record[name])){input.add(new Option(record[name],record[name]));input.value=record[name]}wrapper.append(input);grid.append(wrapper);inputs[name]=input;return input;}
    const basic=section('Details','Choose what you are working on and where it belongs.');field(basic.grid,'title','Title',null,'text',true).required=true;field(basic.grid,'format','Format/Type',[['','Select format'],...formats]);field(basic.grid,'pillar','Pillars',[['','Select pillar'],...pillars]);field(basic.grid,'type','Workflow category',types);field(basic.grid,'status','Status',stages);field(basic.grid,'store','Store',['',...stores]);field(basic.grid,'platform','Platform',['','Facebook','Instagram','TikTok','YouTube','Meta Ads','Google Ads','Email','Website']);
    const planning=section('Planning','Schedule the work and assign ownership.');field(planning.grid,'scheduled','Scheduled date & time',null,'datetime-local');field(planning.grid,'timezone','Timezone');field(planning.grid,'assignee','Assigned to');field(planning.grid,'priority','Priority',['','Low','Medium','High','Urgent']);field(planning.grid,'productId','Linked product',[['','None'],...products().map(p=>[p.id,p.name+' · '+(p.sku||'')+' · '+p.qaStatus])],'text',true);
    const content=section('Content & links','Caption, creative files and publication link.',true);field(content.grid,'caption','Caption',null,'textarea',true);field(content.grid,'asset','Creative asset HTTPS link',null,'url',true);field(content.grid,'publishedUrl','Published post / campaign link',null,'url',true);
    const campaign=section('Campaign settings','Audience, timing and planned spend.',true);field(campaign.grid,'objective','Campaign objective');field(campaign.grid,'audience','Audience / geographic targeting');field(campaign.grid,'startDate','Campaign start',null,'date');field(campaign.grid,'endDate','Campaign end',null,'date');const budget=field(campaign.grid,'budget','Budget AUD',null,'number');budget.min='0';budget.step='any';
    const performance=section('Performance metrics','Optional, manually entered actual results.',true);for(const [key,label] of [['spend','Spend AUD'],['revenue','Revenue AUD'],['conversions','Conversions'],['clicks','Clicks'],['impressions','Impressions']]){const i=field(performance.grid,key,label,null,'number');i.min='0';i.step='any'}
    const notes=section('Additional notes',null,true);field(notes.grid,'notes','Notes / comments',null,'textarea',true);
    function adapt(){const isPaid=inputs.type.value==='Paid campaign';campaign.wrap.hidden=!isPaid&&!['objective','audience','startDate','endDate','budget'].some(k=>inputs[k].value);performance.wrap.hidden=!isPaid&&!['spend','revenue','conversions','clicks','impressions'].some(k=>inputs[k].value);if(isPaid&& !record.id)campaign.wrap.open=true;content.wrap.open=inputs.type.value==='Post'||inputs.type.value==='Creative asset'||Boolean(record.caption||record.asset||record.publishedUrl);}
    inputs.type.addEventListener('change',adapt);adapt();
    const error=el('p',null,'mk-form-error');error.setAttribute('role','alert');const actions=el('div',null,'mk-form-actions');const save=el('button','Save item','button button-primary');save.type='submit';actions.append(button('Cancel',closeEditor),save);if(record.id&&viewer()&&(viewer().role==='admin'||(['Post','Product promotion','Paid campaign'].includes(record.type)&&record.status!=='Published'))){const remove=button('Delete',async()=>{if(!confirm('Permanently delete “'+record.title+'” from ShelfRelay? This does not cancel or remove anything on an external platform.'))return;remove.disabled=save.disabled=true;try{await api({id:record.id,action:'delete',updatedAt:record.updatedAt});closeEditor();await load()}catch(e){error.textContent=e.message}finally{remove.disabled=save.disabled=false}},'mk-link mk-danger');actions.prepend(remove);}form.append(error,actions);
    form.onsubmit=async e=>{e.preventDefault();save.disabled=true;error.textContent='';try{await api({...Object.fromEntries(new FormData(form)),id:record.id,updatedAt:record.updatedAt});closeEditor();await load()}catch(e){error.textContent=e.message}finally{save.disabled=false}};
    editor.append(form);editor.scrollIntoView({block:'start'});inputs.title.focus({preventScroll:true});
    animateEntrance([top,form.querySelector('.mk-form-section')],{duration:260,distance:9,stagger:0,limit:2,opacity:.58});
  }
  render();
  return {load,render,clear,loaded:()=>loaded};
}
