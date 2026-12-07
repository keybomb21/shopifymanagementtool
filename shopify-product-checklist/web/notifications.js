const activity = {
  assigned: 'assigned you a product for QA',
  resubmitted: 'resubmitted a product for QA',
  approved: 'approved your product',
  rework: 'requested rework on your product',
  cancelled: 'cancelled QA for your product',
  changelog: 'published a changelog update'
};

const cursorFor = item => item.createdAt + '.' + item.id;

// Device alerts are opt-in, account-specific, and contain no private product data.
// A service worker displays native notifications on mobile browsers that require it.
export function createDeviceAlerts(accountId, {onOpen, status, toggle}) {
  const key = 'shelfrelay-device-alerts:' + accountId;
  let enabled = false, baseline = null, registration = null, busy = false;
  const supported = typeof Notification !== 'undefined' && typeof navigator !== 'undefined' && window.isSecureContext;
  function read() { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
  function write(value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
  const saved = read();
  enabled = saved?.enabled === true;
  baseline = saved?.baseline ?? null;
  function render(message) {
    const allowed = supported && Notification.permission === 'granted';
    toggle.disabled = busy || !supported || (Notification.permission === 'denied');
    toggle.textContent = enabled && allowed ? 'Disable device alerts' : 'Enable device alerts';
    status.textContent = message || (!supported ? 'This browser does not support device notifications.' :
      Notification.permission === 'denied' ? 'Notifications are blocked. Allow them in your browser site settings.' :
      enabled && allowed ? 'Device alerts enabled while ShelfRelay is open. Your operating system controls pop-up visibility.' :
      'Enable pop-up alerts on this device while ShelfRelay is open.');
  }
  async function getRegistration() {
    if (!registration && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.register('/notification-sw.js', {scope:'/'});
        if (reg.active) registration = reg;
        else registration = await Promise.race([navigator.serviceWorker.ready, new Promise(resolve=>setTimeout(()=>resolve(null),3000))]);
      } catch { /* desktop Notification fallback */ }
    }
    return registration;
  }
  async function show(count) {
    const title = 'ShelfRelay';
    const options = {body: count === 0 ? 'Device notifications are enabled.' : count === 1 ? 'You have a new workspace notification.' : 'You have '+count+' new workspace notifications.', icon:'/shelfrelay.svg', tag:'shelfrelay-new-alerts', renotify:true};
    const reg = await getRegistration();
    if (reg) {
      try { await reg.showNotification(title,options);return; } catch { /* fallback */ }
    }
    try { const alert = new Notification(title,options);alert.onclick=()=>{window.focus();onOpen();alert.close();}; }
    catch { render('Device pop-ups are unavailable in this browser. Your notifications remain in the inbox.'); }
  }
  function newest(items) {
    return items.reduce((latest,item)=>{
      const time=Number(item.createdAt),id=Number(item.id);
      if(!Number.isSafeInteger(time)||!Number.isSafeInteger(id))return latest;
      return !latest||time>latest[0]||(time===latest[0]&&id>latest[1])?[time,id]:latest;
    },null);
  }
  function after(item,point) { return !point||item.createdAt>point[0]||(item.createdAt===point[0]&&item.id>point[1]); }
  let latestItems=[];
  async function ingest(items) {
    latestItems=items;
    if (!supported || !enabled || Notification.permission!=='granted') return;
    const deliver = async()=>{
      const current=read();
      if(current?.enabled!==true)return;
      const prior=current.baseline??baseline;
      const next=newest(items);
      if(!next)return;
      if(prior&&!after({createdAt:next[0],id:next[1]},prior))return;
      // Do not replay old inbox items on first enable or first visit.
      const count=prior?items.filter(item=>!item.readAt&&after(item,prior)).length:0;
      if(!write({enabled:true,baseline:next})) {render('Device alerts need browser storage to prevent duplicate notifications.');return;}
      baseline=next;
      if(count)await show(count);
    };
    try {
      if(navigator.locks?.request)await navigator.locks.request(key,deliver);
      else await deliver();
    } catch { /* never interrupt inbox refresh */ }
  }
  toggle.addEventListener('click',async()=>{
    if(!supported||busy)return;
    if(enabled&&Notification.permission==='granted'){enabled=false;write({enabled:false,baseline});render();return;}
    busy=true;render();
    try{
      const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
      if(permission!=='granted'){render();return;}
      baseline=newest(latestItems)||[Date.now(),Number.MAX_SAFE_INTEGER];
      enabled=write({enabled:true,baseline});
      if(!enabled){render('Enable browser storage before turning on device alerts.');return;}
      await show(0);
      render('Device alerts enabled. A test notification has been requested.');
    }catch{render('Could not enable device alerts. Check your browser permissions.');}
    finally{busy=false;render();}
  });
  window.addEventListener('storage',event=>{if(event.key===key){const value=read();enabled=value?.enabled===true;baseline=value?.baseline??null;render();}});
  navigator.serviceWorker?.addEventListener('message',event=>{if(event.data?.type==='shelfrelay-open-notifications')onOpen();});
  render();
  return {ingest,isEnabled:()=>supported&&enabled&&Notification.permission==='granted'};
}

export function openNotifications({ request, prepareProduct, openProduct, prepareChangelog, openChangelog, accountId }) {
  const button = document.querySelector('#open-notifications');
  const badge = document.querySelector('#notification-unread');
  const dialog = document.querySelector('#notification-dialog');
  const list = dialog.querySelector('ul');
  const status = document.querySelector('#notification-status');
  const error = document.querySelector('#notification-error');
  const readAll = document.querySelector('#notification-read-all');
  const loadMore = document.querySelector('#notification-load-more');
  const close = document.querySelector('#notification-close');
  const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let items = [];
  let unreadCount = 0;
  let nextBefore = null;
  let ready = false;
  let loading = null;
  let saving = false;
  let opening = false;
  const deviceAlerts = createDeviceAlerts(accountId,{onOpen:()=>{if(!dialog.open)button.click();},status:document.querySelector('#device-alert-status'),toggle:document.querySelector('#device-alert-toggle')});

  function renderControls() {
    badge.hidden = unreadCount === 0;
    badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
    button.setAttribute('aria-label', unreadCount ? 'Notifications, ' + unreadCount + ' unread' : 'Notifications');
    readAll.disabled = saving || !unreadCount || !items.length;
    loadMore.hidden = nextBefore === null;
    loadMore.disabled = Boolean(loading) || saving;
  }

  function render() {
    renderControls();
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    status.textContent = !ready ? 'Loading notifications…' : items.length ? '' : 'You have no notifications yet.';
    list.replaceChildren(...items.map(item => {
      const entry = document.createElement('li');
      entry.className = 'notification-entry';
      entry.dataset.unread = String(!item.readAt);

      const body = document.createElement('div');
      const title = document.createElement('button');
      title.className = 'product-name-link';
      title.type = 'button';
      title.dataset.id = item.id;
      title.dataset.action = 'open';
      title.textContent = item.title;
      const description = document.createElement('p');
      description.textContent = item.actorName + ' ' + activity[item.kind] + '.';
      const timestamp = document.createElement('time');
      timestamp.dateTime = new Date(item.createdAt).toISOString();
      timestamp.textContent = formatter.format(item.createdAt);
      body.append(title, description, timestamp);
      entry.append(body);

      if (!item.readAt) {
        const mark = document.createElement('button');
        mark.type = 'button';
        mark.className = 'button notification-mark';
        mark.dataset.id = item.id;
        mark.dataset.action = 'read';
        mark.textContent = 'Mark read';
        mark.setAttribute('aria-label', 'Mark notification for ' + item.title + ' as read');
        entry.append(mark);
      }
      return entry;
    }));
    if (focused) {
      const sameItem = [...list.querySelectorAll('button')].filter(control => control.dataset.id === focused.dataset.id);
      (sameItem.find(control => control.dataset.action === focused.dataset.action) ?? sameItem[0] ?? close)
        .focus({ preventScroll: true });
    }
  }

  function refresh({ older = false, announceError = false } = {}) {
    if (loading || saving || (older && nextBefore === null)) return loading;
    error.hidden = true;
    const cursor = older ? nextBefore : null;
    loading = (async () => {
      try {
        const data = await request('GET', undefined, cursor);
        const boundary = !older && data.nextBefore !== null ?
          items.findIndex(item => cursorFor(item) === data.nextBefore) : -1;
        const tail = boundary >= 0 ? items.slice(boundary + 1) : [];
        const incoming = older ? [...items, ...data.items] : [...data.items, ...tail];
        const changed = !ready || unreadCount !== data.unreadCount || JSON.stringify(incoming) !== JSON.stringify(items);
        nextBefore = tail.length ? nextBefore : data.nextBefore;
        unreadCount = data.unreadCount;
        items = incoming;
        ready = true;
        if (!older) void deviceAlerts.ingest(data.items);
        if (changed) render();
      } catch (failure) {
        if (announceError || dialog.open) {
          error.textContent = failure.message;
          error.hidden = false;
        }
        if (!ready) status.textContent = '';
      } finally {
        loading = null;
        renderControls();
      }
    })();
    renderControls();
    return loading;
  }

  async function markRead(change) {
    if (saving) return;
    saving = true;
    renderControls();
    try {
      await loading;
      error.hidden = true;
      const { readAt } = await request('PATCH', change);
      const [time, id] = (change.through ?? '').split('.').map(Number);
      items = items.map(item => {
        const included = change.id ? item.id === change.id :
          item.createdAt < time || (item.createdAt === time && item.id <= id);
        return included && !item.readAt ? { ...item, readAt } : item;
      });
      unreadCount = change.id ? Math.max(0, unreadCount - 1) : items.filter(item => !item.readAt).length;
      render();
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
      return;
    } finally {
      saving = false;
      renderControls();
    }
    refresh();
  }

  button.addEventListener('click', () => {
    dialog.showModal();
    render();
    refresh({ announceError: true });
  });
  close.addEventListener('click', () => dialog.close());
  readAll.addEventListener('click', () => {
    if (items.length) markRead({ through: cursorFor(items[0]) });
  });
  loadMore.addEventListener('click', () => refresh({ older: true, announceError: true }));
  list.addEventListener('click', async event => {
    const control = event.target.closest('button[data-id]');
    const item = items.find(entry => String(entry.id) === control?.dataset.id);
    if (!item) return;
    if (control.dataset.action === 'read') {
      markRead({ id: item.id });
      return;
    }
    if (opening) return;
    opening = true;
    control.disabled = true;
    try {
      if (item.kind === 'changelog') {
        const entry = await prepareChangelog(item.entryId);
        dialog.close();
        openChangelog(entry);
      } else {
        await prepareProduct(item.productId);
        dialog.close();
        openProduct(item.productId);
      }
      if (!item.readAt) markRead({ id: item.id });
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      control.disabled = false;
      opening = false;
    }
  });
  button.hidden = false;
  refresh();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  setInterval(() => {
    if (!document.hidden || deviceAlerts.isEnabled()) refresh();
  }, 15000);
}
