import { checklistProgress, isProductUploader, qaLabels, shopifyLabels, storeLabels, teamLabels } from './products.js';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,fn,cls='dash-link')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b};
const dateTime=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const localMinute=(now,zone)=>{const format=timeZone=>new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now).replace(' ','T');try{return format(zone||undefined)}catch{return format(undefined)}};
const normalize=s=>String(s??'').trim().toLowerCase();
export function summarizeDashboard(products,viewer,marketing=[],now=new Date()){
  const named=products.filter(p=>p.name?.trim());
  const assigned=named.filter(p=>p.qaAssignee===viewer.id);
  const mine=named.filter(p=>isProductUploader(p,viewer,teamLabels));
  const pending=assigned.filter(p=>p.qaStatus==='pending');
  const rework=mine.filter(p=>p.qaStatus==='rework');
  const incomplete=mine.filter(p=>!checklistProgress(p).complete);
  const counts=(list,labels,key)=>Object.fromEntries(Object.keys(labels).map(k=>[k,list.filter(p=>p[key]===k).length]));
  const active=marketing.filter(r=>r.status!=='Published');
  const due=[],late=[];
  for(const r of marketing){
    const minute=localMinute(now,r.timezone),day=minute.slice(0,10);
    const assignedToMe=[viewer.id,viewer.name,viewer.email,viewer.originalName].map(normalize).filter(Boolean).includes(normalize(r.assignee));
    const dates=[['Scheduled',r.status!=='Published'?r.scheduled:''],['Campaign starts',r.type==='Paid campaign'?r.startDate:''],['Campaign ends',r.type==='Paid campaign'?r.endDate:'']];
    for(const [kind,value] of dates){
      if(!value)continue;
      const item={...r,kind,dueAt:value,assignedToMe};
      if(value.slice(0,10)===day)due.push(item);
      if(kind==='Scheduled'&&value<minute)late.push(item);
    }
  }
  const order=(a,b)=>Number(b.assignedToMe)-Number(a.assignedToMe)||a.dueAt.localeCompare(b.dueAt);
  due.sort(order);late.sort(order);
  return {named,assigned,mine,pending,rework,incomplete,qa:counts(named,qaLabels,'qaStatus'),shopify:counts(named,shopifyLabels,'shopifyStatus'),assignedQa:counts(assigned,qaLabels,'qaStatus'),due,late,marketingReview:active.filter(r=>r.status==='For Review')};
}
export function connectDashboard({viewer,products,ready,request,canProducts,canMarketing,openProduct,openQueue,openMarketing,openChangelog,openNotifications,onSummary=()=>{}}){
  const root=document.querySelector('#dashboard-workspace'),greeting=document.querySelector('#dashboard-greeting');
  let logs=null,marketing=null,inbox=null,errors={},loading=null,lastLoad=0,loadedViewer='';
  let animateNextEntry=false;
  function enter(){ animateNextEntry=true; }
  function animateMetrics(grid){
    // Animate only the four small summary cards, once per explicit page entry.
    // Background polling and ordinary data refreshes never schedule motion.
    if(!animateNextEntry || !ready() || document.querySelector('#dashboard-view')?.hidden)return;
    animateNextEntry=false;
    if(typeof window.matchMedia!=='function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    [...grid.children].slice(0,4).forEach((card,index)=>{
      if(typeof card.animate==='function')card.animate([{opacity:0.78,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,delay:index*18,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'});
    });
  }
  function panel(title,sub,action){const p=el('section',null,'card dash-panel'),h=el('div',null,'dash-panel-header'),left=el('div');const ids={'Needs your attention':'attention','My QA assignments':'assignments','All products by status':'statuses','Marketing briefing':'marketing','Recent changelogs':'changelogs','Recent unread notifications':'notifications'};if(ids[title]){p.id='dashboard-'+ids[title];p.tabIndex=-1;}left.append(el('h2',title));if(sub)left.append(el('p',sub,'dash-muted'));h.append(left);if(action)h.append(action);p.append(h);return p}
  const empty=text=>el('p',text,'dash-empty');
  function metric(label,value,note,action){const p=el('article',null,'card dash-metric');p.append(el('p',label,'dash-label'),el('strong',value,'dash-number'),el('p',note,'dash-muted'));if(action)p.append(action);return p}
  function pill(label,value){const n=el('span',label,'dash-pill');n.dataset.status=value;return n}
  function row(title,detail,status,action){const n=el('div',null,'dash-row'),t=el('div');t.append(el('strong',title),el('p',detail,'dash-muted'));n.append(t);if(status)n.append(status);if(action)n.append(action);return n}
  function productRow(p,qa){return row(p.name,[storeLabels[p.store],p.sku].filter(Boolean).join(' · ')||'No store or SKU',pill(qaLabels[p.qaStatus]??'Unknown',p.qaStatus),canProducts()?button('Open',()=>openProduct(p.id,qa)):null)}
  function bounded(list,fn,max=5){const nodes=list.slice(0,max).map(fn);if(list.length>max){const d=el('details',null,'dash-more');d.append(el('summary','Show '+(list.length-max)+' more'));d.append(...list.slice(max).map(fn));nodes.push(d)}return nodes}
  function breakdown(title,counts,total,labels){const n=el('div',null,'dash-breakdown');n.append(el('h3',title));for(const [key,label] of Object.entries(labels)){const line=el('div',null,'dash-breakdown-row'),bar=el('progress',null,'dash-progress');bar.max=Math.max(1,total);bar.value=counts[key]??0;bar.dataset.status=key;bar.setAttribute('aria-label',label+' '+bar.value+' of '+total);line.append(el('span',label),bar,el('strong',counts[key]??0));n.append(line)}return n}
  function marketRow(r){return row(r.title,[r.kind,r.dueAt?.replace('T',' '),r.timezone,r.store,r.platform,r.assignedToMe?'Assigned to you':r.assignee].filter(Boolean).join(' · '),pill(r.status,r.status.toLowerCase().replaceAll(' ','-')))}
  function section(title,list,fn,message){const d=el('div',null,'dash-task-group');d.append(el('h3',title),...(list.length?bounded(list,fn):[empty(message)]));return d}
  function render(){
    const v=viewer();if(!v)return;
    if(loadedViewer&&loadedViewer!==v.id){logs=marketing=inbox=null;errors={};lastLoad=0}
    const m=summarizeDashboard(products(),v,marketing??[]),qty=n=>ready()?String(n):'—';
    onSummary({due:marketing?m.due.length:null,unread:inbox?inbox.unreadCount:null});
    greeting.textContent='Welcome, '+v.name+' · '+new Intl.DateTimeFormat(undefined,{dateStyle:'full'}).format(new Date());
    root.replaceChildren();
    const top=el('div',null,'dash-toolbar');top.append(el('span',ready()?'Shared workspace overview':'Loading product records…','dash-muted'),button('Refresh dashboard',()=>load(true),'button'));root.append(top);
    const metrics=el('div',null,'dash-metrics');
    metrics.append(metric('Assigned to me',qty(m.assigned.length),'QA assignments, all statuses',canProducts()?button('My QA queue',()=>openQueue('my-assigned')):null),metric('Pending my QA',qty(m.pending.length),'Assigned and awaiting review',canProducts()?button('Review queue',()=>openQueue('my-assigned','pending')):null),metric('My products in rework',qty(m.rework.length),'Uploaded by you',canProducts()?button('Open rework queue',()=>openQueue('my-rework')):null),metric('Unread updates',inbox?String(inbox.unreadCount):'—','Personal notifications',button('View notifications',openNotifications)));root.append(metrics);animateMetrics(metrics);
    const attention=panel('Needs your attention','Your actionable work, separate from team totals.');
    const tasks=el('div',null,'dash-attention-grid');
    tasks.append(section('Pending QA · '+qty(m.pending.length),m.pending,p=>productRow(p,true),ready()?'No pending QA assignments.':'Loading assignments…'),section('Rework requested · '+qty(m.rework.length),m.rework,p=>productRow(p,false),ready()?'No products awaiting your rework.':'Loading products…'),section('Incomplete uploads · '+qty(m.incomplete.length),m.incomplete,p=>productRow(p,false),ready()?'No incomplete upload checklists.':'Loading products…'));attention.append(tasks);root.append(attention);
    const grid=el('div',null,'dash-two'),assigned=panel('My QA assignments','Current assignee, not historical reviewer.'),all=panel('All products by status',ready()?m.named.length+' named products across all stores':'Loading product records…',canProducts()?button('Open QA review',()=>openQueue()):null);
    assigned.append(breakdown('Assignment status',m.assignedQa,m.assigned.length,qaLabels),...(m.assigned.length?bounded(m.assigned,p=>productRow(p,true)):[empty('No products assigned for QA.')]));
    all.append(breakdown('QA status',m.qa,m.named.length,qaLabels),breakdown('Shopify listing status',m.shopify,m.named.length,shopifyLabels));const unknown=m.named.length-Object.values(m.shopify).reduce((a,b)=>a+b,0);if(unknown)all.append(el('p',unknown+' product(s) have no Shopify status.','dash-muted'));grid.append(assigned,all);root.append(grid);
    const mk=panel('Marketing briefing','Team schedule · dates follow the item’s configured timezone.',canMarketing()?button('Marketing & Paid Ads',openMarketing):null);
    const brief=el('div',null,'dash-brief-counts');for(const [label,value] of [['Due today',m.due.length],['Past scheduled time',m.late.length],['Awaiting approval',m.marketingReview.length]]){const c=el('div');c.append(el('strong',marketing?value:'—'),el('span',label));brief.append(c)}mk.append(brief);
    const mg=el('div',null,'dash-two');mg.append(section('Due today',m.due,marketRow,errors.marketing||(!marketing?'Loading marketing schedule…':'Nothing scheduled for today.')),section('Past scheduled time',m.late,marketRow,marketing?'No overdue scheduled items.':'Schedule unavailable.'));mk.append(mg);if(m.marketingReview.length)mk.append(section('Awaiting marketing approval',m.marketingReview,r=>marketRow({...r,kind:'Awaiting approval',dueAt:r.scheduled}),''));root.append(mk);
    const news=panel('Recent changelogs','Latest five published workspace updates.',button('View all changelogs',()=>openChangelog()));
    if(logs?.length){const scroll=el('div',null,'dash-table-scroll'),table=el('table',null,'dash-table'),head=el('thead'),tr=el('tr');for(const label of ['Date','Update','Summary','Published by','Action']){const th=el('th',label);th.scope='col';tr.append(th)}head.append(tr);const tb=el('tbody');for(const entry of logs.slice(0,5)){const r=el('tr'),note=String(entry.notes??'').replace(/\s+/g,' ').trim();for(const value of [entry.publishedAt?dateTime.format(entry.publishedAt):'—',entry.title,note.length>150?note.slice(0,147)+'…':note,entry.authorName])r.append(el('td',value));const a=el('td');a.append(button('Read',()=>openChangelog(entry)));r.append(a);tb.append(r)}table.append(head,tb);scroll.append(table);news.append(scroll)}else news.append(empty(errors.logs||(!logs?'Loading changelogs…':'No changelog updates published yet.')));root.append(news);
    const notes=panel('Recent unread notifications','Updates addressed to your account.',button('Open notifications',openNotifications));const unread=inbox?.items?.filter(n=>!n.readAt)??[];const kinds={assigned:'QA assigned',resubmitted:'Resubmitted',approved:'Approved',rework:'Rework requested',cancelled:'Cancelled',changelog:'Changelog'};notes.append(...(unread.length?bounded(unread,n=>row(n.title??n.productName??'Workspace update',[kinds[n.kind]??'Update',n.actorName,n.createdAt?dateTime.format(n.createdAt):''].filter(Boolean).join(' · '))):[empty(errors.inbox||(!inbox?'Loading notifications…':'No unread notifications in the recent list.'))]));root.append(notes);
  }
  async function load(force=false){
    const v=viewer();if(!v||loading)return loading;if(!force&&loadedViewer===v.id&&Date.now()-lastLoad<30000)return;
    const id=v.id;
    loading=(async()=>{try{const requests=[['logs','/api/workspace/changelog'],['marketing','/api/workspace/marketing-summary'],['inbox','/api/workspace/notifications?include=changelog']];const results=await Promise.allSettled(requests.map(([,path])=>request(path)));if(viewer()?.id!==id)return;errors={};results.forEach((result,i)=>{const key=requests[i][0];if(result.status==='fulfilled'){if(key==='logs')logs=result.value.entries??[];if(key==='marketing')marketing=result.value.records??[];if(key==='inbox')inbox=result.value}else{errors[key]='Unable to load this section. Refresh to retry.';if(key==='logs')logs=null;if(key==='marketing')marketing=null;if(key==='inbox')inbox=null}});loadedViewer=id;lastLoad=Date.now();render()}finally{loading=null}})();return loading;
  }
  return {render,load,enter};
}
