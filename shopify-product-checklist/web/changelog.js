export function connectChangelog({ request }) {
  const button = document.querySelector('#open-changelog');
  const dialog = document.querySelector('#changelog-dialog');
  const list = document.querySelector('#changelog-entries');
  const status = document.querySelector('#changelog-status');
  const error = document.querySelector('#changelog-error');
  const back = document.querySelector('#changelog-all');
  const older = document.querySelector('#changelog-older');
  const close = document.querySelector('#changelog-close');
  const composer = document.querySelector('#changelog-composer');
  const form = document.querySelector('#changelog-form');
  const fields = form.querySelector('fieldset');
  const publishError = document.querySelector('#changelog-publish-error');
  const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  let nextBefore = null;
  let sequence = 0;
  let publishing = false;
  let attempt = null;

  function renderEntry(entry) {
    const card = document.createElement('article');
    card.className = 'changelog-entry';
    const title = document.createElement('h3');
    title.textContent = entry.title;
    const byline = document.createElement('p');
    byline.className = 'changelog-byline';
    const time = document.createElement('time');
    time.dateTime = new Date(entry.publishedAt).toISOString();
    time.textContent = formatter.format(entry.publishedAt);
    byline.append(time, ' · ' + entry.authorName);
    const notes = document.createElement('p');
    notes.className = 'changelog-notes';
    notes.textContent = entry.notes;
    card.append(title, byline, notes);
    return card;
  }

  async function loadEntries(before = null) {
    const requestId = ++sequence;
    older.disabled = true;
    status.textContent = before === null ? 'Loading updates…' : 'Loading older updates…';
    error.hidden = true;
    try {
      const { entries, nextBefore: next } = await request('GET', undefined, before === null ? '' : '?before=' + before);
      if (requestId !== sequence) return;
      list.append(...entries.map(renderEntry));
      status.textContent = list.children.length ? '' : 'There are no changelog updates yet.';
      nextBefore = next;
      older.hidden = nextBefore === null;
    } catch (failure) {
      if (requestId !== sequence) return;
      status.textContent = '';
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      if (requestId === sequence) older.disabled = false;
    }
  }

  function show(entry = null, message = '') {
    sequence += 1;
    nextBefore = null;
    error.hidden = publishError.hidden = true;
    status.textContent = message;
    list.replaceChildren();
    back.hidden = !entry;
    older.hidden = true;
    if (!dialog.open) dialog.showModal();
    if (entry) {
      list.append(renderEntry(entry));
    } else {
      loadEntries();
    }
  }

  button.addEventListener('click', () => show());
  back.addEventListener('click', () => show());
  older.addEventListener('click', () => {
    if (nextBefore !== null) loadEntries(nextBefore);
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (publishing) event.preventDefault();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (publishing) return;
    const title = form.elements.namedItem('title').value.trim();
    const notes = form.elements.namedItem('notes').value.trim();
    if (!title || !notes) {
      publishError.textContent = 'Enter a title and release notes.';
      publishError.hidden = false;
      return;
    }
    if (attempt?.title !== title || attempt?.notes !== notes) attempt = { title, notes, requestKey: crypto.randomUUID() };
    close.disabled = fields.disabled = publishing = true;
    publishError.hidden = true;
    try {
      const { entry } = await request('POST', attempt);
      attempt = null;
      form.reset();
      composer.open = false;
      show(entry, 'Update published.');
      back.focus();
    } catch (failure) {
      publishError.textContent = failure.message;
      publishError.hidden = false;
    } finally {
      close.disabled = fields.disabled = publishing = false;
    }
  });
  button.hidden = false;
  return {
    show,
    async loadEntry(id) {
      const { entry } = await request('GET', undefined, '?entry=' + id);
      return entry;
    }
  };
}
