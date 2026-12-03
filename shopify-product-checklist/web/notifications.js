const activity = {
  assigned: 'assigned you a product for QA',
  resubmitted: 'resubmitted a product for QA',
  approved: 'approved your product',
  rework: 'requested rework on your product',
  cancelled: 'cancelled QA for your product',
  changelog: 'published a changelog update'
};

const cursorFor = item => item.createdAt + '.' + item.id;

export function openNotifications({ request, prepareProduct, openProduct, prepareChangelog, openChangelog }) {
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
    if (!document.hidden) refresh();
  }, 30000);
}
