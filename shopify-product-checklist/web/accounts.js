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
  let mode;
  const setMode = next => {
    mode = next;
    const creating = mode !== 'login';
    const setup = mode === 'setup';
    const heading = setup ? 'Set up the first admin' : creating ? 'Create your account' : 'Sign in';
    title.textContent = submit.textContent = heading;
    help.textContent = creating
      ? 'Enter the invited email address and choose a password of at least 15 characters.'
      : 'Sign in to view your team’s products and QA reviews.';
    for (const [field, visible] of [['name', setup], ['code', creating], ['confirm', creating]]) {
      const input = form.elements.namedItem(field);
      input.parentElement.hidden = !visible;
      input.required = visible;
      input.disabled = !visible;
    }
    const secret = form.elements.namedItem('password');
    secret.autocomplete = creating ? 'new-password' : 'current-password';
    secret.minLength = creating ? 15 : 1;
    toggle.hidden = setup;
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
      const name = document.createElement('strong');
      name.textContent = member.name;
      const detail = document.createElement('span');
      const status = member.id ? member.active ? 'Active' : 'Disabled' : 'Invited';
      detail.textContent = `${member.email} · ${(member.roles ?? [member.role]).map(role => roles[role]).join(', ')} · ${status}`;
      row.append(name, detail);
      const actions = document.createElement('div');
      actions.className = 'account-buttons';
      if (member.active) {
        const reset = document.createElement('button');
        const resetFeedback = document.createElement('p');
        reset.type = 'button';
        reset.className = 'button';
        reset.textContent = 'Email reset link';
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
          temporary.textContent = 'Temporary password';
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
        legend.textContent = 'Roles for ' + member.name;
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
        button.textContent = 'Save roles';
        button.addEventListener('click', () => setAccess(button, Boolean(member.active)));
        const access = document.createElement('button');
        access.type = 'button';
        access.className = 'button';
        access.textContent = member.active ? 'Disable access' : 'Restore access';
        access.addEventListener('click', () => setAccess(access, !member.active));
        actions.append(role, button, access);
      } else {
        button.textContent = 'Cancel invitation';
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
  }

  manage.addEventListener('click', () => {
    linkPanel.hidden = true;
    link.value = '';
    members.replaceChildren();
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
