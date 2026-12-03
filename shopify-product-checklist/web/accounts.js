const select = selector => document.querySelector(selector);
const roles = { admin: 'Administrator', 'product-manager': 'Product Manager', marketing: 'Social Media Manager / Paid Ads Specialist' };
const setupHints = {
  SUPABASE_URL: 'Enter the project URL from your Supabase Connect dialog. It should look like https://your-project.supabase.co.',
  SUPABASE_SECRET_KEY: 'Enter the secret key that starts with sb_secret_ from Supabase Project Settings → API Keys.',
  SHELFRELAY_SETUP_EMAIL: 'Enter a valid email address for the first admin.',
  SHELFRELAY_SETUP_CODE: 'Enter a 64-character setup code made up of digits and lowercase letters a–f.'
};

async function requestAccount(path, method = 'GET', body) {
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? 'ShelfRelay could not complete the request. Try again.');
  return result;
}

function showMessage(element, message = '') {
  element.textContent = message;
  element.hidden = !message;
}

function values(form) {
  return Object.fromEntries(new FormData(form));
}

function showPasswordChange(title, help, submitPassword) {
  const form = select('#reset-password-form');
  const back = select('#reset-password-return');
  const error = select('#reset-password-error');
  back.hidden = false;
  form.hidden = false;
  form.elements.namedItem('password').focus();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const { password, confirm } = values(form);
    if (password !== confirm) {
      showMessage(error, 'Your passwords do not match.');
      return;
    }
    const submit = event.submitter;
    submit.disabled = true;
    showMessage(error);
    try {
      await submitPassword(password);
      form.reset();
      form.hidden = true;
      title.textContent = 'Password updated';
      help.textContent = 'Sign in with your new password.';
    } catch (failure) {
      showMessage(error, failure.message);
    } finally {
      submit.disabled = false;
    }
  });
}

function openPasswordReset(token, title, help) {
  history.replaceState(history.state, '', location.pathname + location.search);
  title.textContent = 'Reset your password';
  if (!/^[a-f0-9]{56}$/.test(token)) {
    help.textContent = 'This reset link is invalid. Ask your admin for a new one.';
    select('#reset-password-return').hidden = false;
    return;
  }
  help.textContent = 'Choose a new password of at least 15 characters.';
  showPasswordChange(title, help, password => requestAccount('/api/account/reset-password', 'POST', { token, password }));
}

// The welcome is offered once per sign-in session during the first 30 days.
function openMemberWelcome(viewer) {
  const dialog = select('#member-welcome-dialog');
  if (!viewer || dialog.open) return;
  const title = select('#member-welcome-heading');
  const start = select('#member-welcome-start');
  const profile = select('#member-welcome-profile');
  const error = select('#member-welcome-error');
  const assigned = viewer.roles ?? [viewer.role];
  const admin = viewer.role === 'admin' || assigned.includes('admin');
  title.textContent = 'Welcome to ShelfRelay, ' + (viewer.name?.trim() || 'team member') + '!';
  select('#member-welcome-products').hidden = !admin && !assigned.includes('product-manager');
  select('#member-welcome-marketing').hidden = !admin && !assigned.includes('marketing');
  select('#member-welcome-admin').hidden = !admin;
  let busy = false;
  let saveFailed = false;
  async function finish(openProfile = false) {
    if (busy || !dialog.open) return;
    busy = start.disabled = profile.disabled = true;
    showMessage(error);
    try {
      await requestAccount('/api/account/welcome', 'POST', {});
    } catch (failure) {
      saveFailed = true;
      showMessage(error, 'Your welcome preference could not be saved. Retry or press Escape to continue.');
      busy = start.disabled = profile.disabled = false;
      return;
    }
    busy = start.disabled = profile.disabled = false;
    dialog.close('acknowledged');
    if (openProfile) select('#open-profile').click();
  }
  start.addEventListener('click', () => finish());
  profile.addEventListener('click', () => finish(true));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!busy) {
      if (saveFailed) dialog.close('unsaved');
      else finish();
    }
  });
  dialog.showModal();
}

export async function openAccountWorkspace({ onSession, readBrowserProducts, onImport }) {
  const gate = select('#account-gate');
  const layout = select('.layout');
  const form = select('#account-form');
  const submit = select('#account-submit');
  const toggle = select('#account-toggle');
  const error = select('#account-error');
  const title = select('#account-title');
  const help = select('#account-help');
  const fragment = new URLSearchParams(location.hash.slice(1));
  const setupCode = fragment.get('setup');
  const inviteCode = fragment.get('invite');
  const previousWorkspace = fragment.get('workspace');
  layout.hidden = true;
  gate.hidden = false;
  if (fragment.has('reset')) {
    openPasswordReset(fragment.get('reset'), title, help);
    return;
  }
  title.textContent = 'Checking your session';

  let session;
  try {
    session = await requestAccount('/api/account');
  } catch (failure) {
    title.textContent = 'ShelfRelay is unavailable';
    help.textContent = failure.message;
    return;
  }
  if (session.viewer) {
    gate.hidden = true;
    layout.hidden = false;
    showSession(session.viewer, { readBrowserProducts, onImport });
    if (previousWorkspace) select('#account-import').elements.link.value = location.href;
    onSession(session.viewer);
    if (session.welcomePending) openMemberWelcome(session.viewer);
    return;
  }

  const needsSetup = session.needsSetup;
  if (needsSetup && !session.setupReady) {
    title.textContent = 'Set up ShelfRelay';
    help.textContent = 'Check these settings under Cloudflare → shelfrelay → Settings → Variables and Secrets.';
    const list = document.createElement('ul');
    for (const name of session.setupIssues ?? []) {
      if (!Object.hasOwn(setupHints, name)) continue;
      const item = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = name;
      item.append(label, ' · ' + setupHints[name]);
      list.append(item);
    }
    if (list.children.length) help.after(list);
    return;
  }
  const firstMode = needsSetup ? 'setup' : inviteCode ? 'register' : 'login';
  const secret = form.elements.namedItem('password');
  const visibility = select('#account-password-visibility');
  const setPasswordVisible = visible => {
    secret.type = visible ? 'text' : 'password';
    visibility.setAttribute('aria-pressed', String(visible));
    visibility.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  };
  visibility.addEventListener('click', () => setPasswordVisible(secret.type === 'password'));
  let mode;
  const setMode = next => {
    mode = next;
    const creating = mode !== 'login';
    const setup = mode === 'setup';
    const heading = setup ? 'Set up the first admin' : creating ? 'Create your account' : 'Sign in';
    title.textContent = creating ? heading : 'Sign in to ShelfRelay';
    submit.textContent = heading;
    help.textContent = creating
      ? 'Enter the invited email address and choose a password of at least 15 characters.'
      : 'Access your team’s products, tasks and QA reviews.';
    for (const [field, visible] of [['name', setup], ['code', creating], ['confirm', creating]]) {
      const input = form.elements.namedItem(field);
      input.parentElement.hidden = !visible;
      input.required = visible;
      input.disabled = !visible;
    }
    setPasswordVisible(false);
    secret.autocomplete = creating ? 'new-password' : 'current-password';
    secret.minLength = creating ? 15 : 1;
    toggle.hidden = setup;
    select('#account-divider').hidden = setup;
    toggle.textContent = creating ? 'Back to sign in' : 'Use an invitation code';
    select('#account-reset-help').hidden = creating;
    showMessage(error);
  };
  setMode(firstMode);
  if (setupCode || inviteCode) form.elements.code.value = (setupCode || inviteCode).trim();
  form.hidden = false;
  toggle.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const { confirm, ...payload } = values(form);
    if (mode !== 'login' && confirm !== payload.password) {
      showMessage(error, 'Your passwords do not match.');
      return;
    }
    if (payload.code) payload.code = payload.code.trim();
    submit.disabled = toggle.disabled = true;
    showMessage(error);
    try {
      const result = await requestAccount(`/api/account/${mode}`, 'POST', payload);
      if (result.passwordChangeRequired) {
        setPasswordVisible(false);
        form.reset();
        form.hidden = true;
        select('#account-reset-help').hidden = true;
        title.textContent = 'Choose a new password';
        help.textContent = 'Before opening ShelfRelay, replace your temporary password with one of at least 15 characters.';
        showPasswordChange(title, help, async password => {
          await requestAccount('/api/account/change-temporary-password', 'POST', {
            email: payload.email, temporaryPassword: payload.password, password
          });
          payload.password = '';
        });
        return;
      }
      const destination = new URL(location.href);
      destination.hash = previousWorkspace ? 'workspace=' + encodeURIComponent(previousWorkspace) : '';
      location.replace(destination.pathname + destination.search + destination.hash);
    } catch (failure) {
      showMessage(error, failure.message);
    } finally {
      submit.disabled = toggle.disabled = false;
    }
  });
}

function showSession(viewer, { readBrowserProducts, onImport }) {
  const logout = select('#account-sign-out');
  const manage = select('#manage-accounts');
  logout.hidden = false;
  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      await requestAccount('/api/account/logout', 'POST', {});
      location.replace('/');
    } catch (error) {
      const status = select('#save-status');
      status.setAttribute('data-error', '');
      showMessage(status, error.message);
      logout.disabled = false;
    }
  });
  manage.hidden = viewer.role !== 'admin';
  connectAdminPanel({ readBrowserProducts, onImport });
}

function connectTemporaryPasswordDialog() {
  const dialog = select('#temporary-password-dialog');
  const memberLabel = select('#temporary-password-member');
  const guidance = select('#temporary-password-guidance');
  const result = select('#temporary-password-result');
  const password = select('#temporary-password-value');
  const status = select('#temporary-password-status');
  const error = select('#temporary-password-error');
  const generate = select('#generate-temporary-password');
  const close = select('#close-temporary-password');
  let member;

  dialog.addEventListener('cancel', event => {
    if (generate.disabled) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    password.value = '';
    member = null;
  });
  generate.addEventListener('click', async () => {
    generate.disabled = close.disabled = true;
    showMessage(error);
    try {
      const { temporaryPassword } = await requestAccount('/api/admin/members/temporary-password', 'POST', { id: member.id });
      guidance.textContent = 'Share this password privately with the member. It expires in 24 hours and disappears when you close this window.';
      password.value = temporaryPassword;
      close.textContent = 'Done';
      result.hidden = false;
      generate.hidden = true;
      password.focus();
      password.select();
    } catch (failure) {
      showMessage(error, failure.message);
    } finally {
      generate.disabled = close.disabled = false;
    }
  });
  select('#copy-temporary-password').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(password.value);
      showMessage(status, 'Temporary password copied.');
    } catch {
      password.focus();
      password.select();
      showMessage(status, 'Use your copy shortcut to copy the temporary password.');
    }
  });

  return account => {
    member = account;
    memberLabel.textContent = `${account.name} · ${account.email}`;
    guidance.textContent = 'This signs the member out on all devices. They’ll use the temporary password to choose a new one before returning to the workspace.';
    result.hidden = true;
    generate.hidden = false;
    close.textContent = 'Cancel';
    showMessage(error);
    showMessage(status);
    dialog.showModal();
  };
}

// Decorative icons are local SVGs; button labels remain accessible.
function teamIcon(name) {
  const paths = {
    mail:'M3 5h18v14H3z M3 6l9 7 9-7',
    key:'M15.5 3a5.5 5.5 0 0 0-4.8 8.2L3 19v2h4v-3h3v-3l3.1-3.1A5.5 5.5 0 1 0 15.5 3z M16 8h.01',
    check:'M5 12l4 4L19 6',
    disable:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M6 6l12 12',
    restore:'M3 11a9 9 0 1 1 3 7 M3 4v7h7',
    close:'M6 6l12 12 M18 6L6 18',
    trash:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
    layers:'M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5'
  };
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]);svg.append(path);return svg;
}
function teamButtonLabel(button,label,icon) {
  button.replaceChildren(teamIcon(icon),document.createTextNode(label));
}

// A native modal keeps keyboard focus inside the confirmation and leaves
// Team Settings open underneath. The destructive action runs only on submit.
function connectMemberRemoval({ onRemove, onRemoved }) {
  const modal = select('#remove-member-dialog');
  const form = select('#remove-member-form');
  const name = select('#remove-member-name');
  const email = select('#remove-member-email');
  const cancel = select('#remove-member-cancel');
  const submit = select('#remove-member-confirm');
  const error = select('#remove-member-error');
  let target = null;
  let busy = false;
  function setBusy(value) {
    busy = cancel.disabled = submit.disabled = value;
    submit.textContent = value ? 'Removing…' : 'Remove member';
    form.setAttribute('aria-busy', String(value));
  }
  cancel.addEventListener('click', () => { if (!busy) modal.close('cancel'); });
  modal.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  modal.addEventListener('close', () => {
    if (!modal.open && !busy) { target = null; showMessage(error); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!modal.open || !target || busy) return;
    const member = target;
    setBusy(true);
    showMessage(error);
    try {
      await onRemove(member);
    } catch (failure) {
      setBusy(false);
      showMessage(error, failure.message || 'Could not remove this member. Try again.');
      return;
    }
    target = null;
    setBusy(false);
    modal.close('removed');
    await onRemoved(member);
  });
  return member => {
    if (busy || modal.open || !member?.id) return;
    target = member;
    name.textContent = member.name;
    email.textContent = member.email;
    showMessage(error);
    setBusy(false);
    modal.showModal();
    cancel.focus();
  };
}

function connectAdminPanel({ readBrowserProducts, onImport }) {
  const dialog = select('#accounts-dialog');
  const members = select('#account-roster');
  const feedback = select('#account-admin-feedback');
  const error = select('#account-admin-error');
  const linkPanel = select('#account-link-panel');
  const link = select('#account-invite-link');
  const inviteForm = select('#new-account-invite');
  const manage = select('#manage-accounts');
  const openTemporaryPassword = connectTemporaryPasswordDialog();
  const openRemoval = connectMemberRemoval({
    onRemove: member => requestAccount('/api/admin/members', 'PATCH', {action:'remove-member',id:member.id}),
    onRemoved: async member => {
      showMessage(error);
      showMessage(feedback, member.name + ' was removed from the team.');
      try { await renderMembers(); }
      catch (failure) { showMessage(error, 'Member removed, but the team list could not refresh. Reopen Team Settings.'); }
    }
  });

  async function run(button, operation) {
    button.disabled = true;
    showMessage(error);
    showMessage(feedback);
    try {
      await operation();
    } catch (failure) {
      showMessage(error, failure.message);
    } finally {
      button.disabled = false;
    }
  }

  async function renderMembers() {
    const { viewer, accounts, invites } = await requestAccount('/api/admin/members');
    const list = [];
    for (const member of [...accounts, ...invites]) {
      const row = document.createElement('li');
      row.className = 'team-member-card';
      const header = document.createElement('div');header.className='team-member-header';
      const avatar = document.createElement('span');avatar.className='team-member-avatar';avatar.setAttribute('aria-hidden','true');
      avatar.textContent=String(member.name || member.email || '?').trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]?.toUpperCase() || '').join('') || '?';
      const identity=document.createElement('div');identity.className='team-member-identity';
      const name = document.createElement('strong');
      name.textContent = member.name;
      const detail = document.createElement('span');detail.className='team-member-email';detail.textContent=member.email;
      const roleList=document.createElement('div');roleList.className='team-member-roles';
      for(const role of (member.roles ?? [member.role])) {
        const tag=document.createElement('span');tag.className='team-role-tag';tag.textContent=roles[role] ?? role;roleList.append(tag);
      }
      identity.append(name,detail,roleList);
      const status = member.id ? member.active ? 'Active' : 'Disabled' : 'Invited';
      const badge=document.createElement('span');badge.className='team-member-status';badge.dataset.status=status.toLowerCase();badge.textContent=status;
      header.append(avatar,identity,badge);row.append(header);
      const actions = document.createElement('div');
      actions.className = 'account-buttons';
      if (member.active) {
        const reset = document.createElement('button');
        const resetFeedback = document.createElement('p');
        reset.type = 'button';
        reset.className = 'button';
        teamButtonLabel(reset,'Email reset link','mail');
        reset.setAttribute('aria-label', `Email reset link to ${member.name}`);
        resetFeedback.className = 'account-reset-feedback';
        resetFeedback.setAttribute('role', 'status');
        resetFeedback.hidden = true;
        reset.addEventListener('click', async () => {
          reset.disabled = true;
          resetFeedback.removeAttribute('data-error');
          showMessage(resetFeedback, 'Sending reset email…');
          try {
            await requestAccount('/api/admin/members/reset-password', 'POST', { id: member.id });
            showMessage(resetFeedback, `Reset email sent to ${member.email}.`);
          } catch (failure) {
            resetFeedback.setAttribute('data-error', '');
            showMessage(resetFeedback, failure.message);
          } finally {
            reset.disabled = false;
          }
        });
        actions.append(reset);
        if (member.id !== viewer.id) {
          const temporary = document.createElement('button');
          temporary.type = 'button';
          temporary.className = 'button';
          teamButtonLabel(temporary,'Temporary password','key');
          temporary.setAttribute('aria-label', `Temporary password for ${member.name}`);
          temporary.setAttribute('aria-haspopup', 'dialog');
          temporary.addEventListener('click', () => openTemporaryPassword(member));
          actions.append(temporary);
        }
        row.append(actions, resetFeedback);
      }
      if (member.id === viewer.id) {
        list.push(row);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button';
      if (member.id) {
        const role = document.createElement('fieldset');
        role.className = 'role-checkboxes';
        const legend = document.createElement('legend');
        legend.append(teamIcon('layers'),document.createTextNode('Roles for ' + member.name));
        role.append(legend);
        for (const [value, label] of Object.entries(roles)) {
          const wrapper = document.createElement('label');
          const check = document.createElement('input');
          check.type = 'checkbox';
          check.value = value;
          check.checked = (member.roles ?? [member.role]).includes(value);
          wrapper.append(check, document.createTextNode(label));
          role.append(wrapper);
        }
        const setAccess = async (button, active) => run(button, async () => {
          await requestAccount('/api/admin/members', 'PATCH', { id: member.id, roles: [...role.querySelectorAll('input:checked')].map(option => option.value), active });
          await renderMembers();
          showMessage(feedback, 'Access updated.');
        });
        button.classList.add('button-primary');
        teamButtonLabel(button,'Save roles','check');
        button.addEventListener('click', () => setAccess(button, Boolean(member.active)));
        const access = document.createElement('button');
        access.type = 'button';
        access.className = 'button';
        access.classList.add(member.active?'team-disable':'team-restore');
        teamButtonLabel(access,member.active?'Disable access':'Restore access',member.active?'disable':'restore');
        access.addEventListener('click', () => setAccess(access, !member.active));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'button team-remove';
        teamButtonLabel(remove,'Remove member','trash');
        remove.setAttribute('aria-label', 'Remove ' + member.name + ' from ShelfRelay');
        remove.setAttribute('aria-haspopup', 'dialog');
        remove.addEventListener('click', () => openRemoval(member));
        actions.append(role, button, access, remove);
      } else {
        button.classList.add('team-disable');
        teamButtonLabel(button,'Cancel invitation','close');
        button.addEventListener('click', () => run(button, async () => {
          await requestAccount('/api/admin/members', 'PATCH', { action: 'cancel-invite', email: member.email });
          link.value = '';
          linkPanel.hidden = true;
          await renderMembers();
          showMessage(feedback, 'Invitation cancelled.');
        }));
        actions.append(button);
      }
      if (!member.active) row.append(actions);
      list.push(row);
    }
    members.replaceChildren(...list);
    const summary=select('#team-member-summary');
    summary.replaceChildren();
    for(const [label,value] of [['Active members',accounts.filter(member=>member.active).length],['Disabled',accounts.filter(member=>!member.active).length],['Invitations',invites.length]]) {
      const stat=document.createElement('div');const number=document.createElement('strong');number.textContent=String(value);const text=document.createElement('span');text.textContent=label;stat.append(number,text);summary.append(stat);
    }
    if(!list.length){const empty=document.createElement('li');empty.className='team-empty';empty.textContent='No members or pending invitations.';members.append(empty);}
  }

  manage.addEventListener('click', () => {
    linkPanel.hidden = true;
    link.value = '';
    const loading=document.createElement('li');loading.className='team-empty';loading.textContent='Loading members…';members.replaceChildren(loading);
    select('#team-member-summary').replaceChildren();
    dialog.showModal();
    run(manage, renderMembers);
  });
  inviteForm.addEventListener('submit', event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const { code } = await requestAccount('/api/admin/members', 'POST', { ...values(inviteForm), roles: new FormData(inviteForm).getAll('role') });
      link.value = new URL('/#invite=' + code, location.origin).href;
      linkPanel.hidden = false;
      inviteForm.reset();
      await renderMembers();
      showMessage(feedback, 'The invitation is ready to send.');
      link.focus();
      link.select();
    });
  });
  select('#copy-account-link').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      showMessage(feedback, 'Invitation link copied.');
    } catch {
      link.focus();
      link.select();
      showMessage(feedback, 'Use your copy shortcut to copy the invitation link.');
    }
  });
  const importProducts = async body => {
    const { imported, duplicates } = await requestAccount('/api/workspace/import', 'POST', body);
    await onImport();
    const message = `${imported} ${imported === 1 ? 'product' : 'products'} imported.`;
    showMessage(feedback, duplicates ? `${message} Kept ${duplicates} existing team ${duplicates === 1 ? 'record' : 'records'}.` : message);
  };
  select('#account-import').addEventListener('submit', event => {
    event.preventDefault();
    run(event.submitter, async () => {
      const url = new URL(values(event.currentTarget).link);
      const workspaceToken = new URLSearchParams(url.hash.slice(1)).get('workspace');
      if (!/^[a-f0-9]{64}$/.test(workspaceToken ?? '')) throw new Error('Enter a previous shared workspace link.');
      await importProducts({ workspaceToken, workspaceOrigin: url.origin });
    });
  });
  const importLocal = select('#import-browser-products');
  importLocal.addEventListener('click', () => run(importLocal, async () => {
    const products = readBrowserProducts();
    if (!products.length) throw new Error('There are no saved personal products at this address in this browser.');
    await importProducts({ products });
  }));
}
