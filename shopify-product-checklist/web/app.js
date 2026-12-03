import { changeProduct, newProduct, normaliseProduct, noteLimit, qaLabels, sections, shopifyLabels, storeLabels, teamLabels, total } from './products.js';
import { openAccountWorkspace } from './accounts.js';

const accountMode = typeof __SHELFRELAY_ACCOUNTS__ !== 'undefined' && __SHELFRELAY_ACCOUNTS__;

const storageKey = 'shopify-product-checklist-v1';
const select = selector => document.querySelector(selector);
const productsList = select('#products');
const uploadTable = select('#upload-table');
const uploadRows = select('#upload-rows');
const uploadEmpty = select('#upload-empty');
const uploadFilters = select('#upload-filters');
const uploadSearch = select('#upload-search');
const uploadResultCount = select('#upload-result-count');
const clearUploadFilters = select('#clear-upload-filters');
const uploadQaFilter = select('#upload-filter-qa');
const uploadQaSelection = select('#upload-qa-selection');
const uploadQaAll = select('#upload-qa-all');
const uploadQaOptions = select('#upload-qa-options');
const allProductsButton = select('#all-products');
const checklistHeading = select('#checklist-view-heading');
const checklistItems = sections.flatMap(section => section.items);
const infoButtonTemplate = select('#info-button-template');
const uploadReworkDialog = select('#upload-rework-dialog');
const nameInput = select('#product-name');
const shopifyStatusSelect = select('#shopify-status');
const uploaderSelect = select('#uploader');
const storeSelect = select('#product-store');
const filter = select('#unchecked-only');
const saveStatus = select('#save-status');
const progressNumber = select('#progress-number');
const progressPill = select('#progress-pill');
const progressTrack = select('#progress-track');
const groups = select('#groups');
const completeMessage = select('#complete-message');
const newButton = select('#new-product');
const deleteButton = select('#delete-product');
const deleteDialog = select('#delete-dialog');
const deleteDescription = select('#delete-description');
const qaView = select('#qa-view');
const qaRows = select('#qa-rows');
const qaTable = select('#qa-table');
const qaEmpty = select('#qa-empty');
const qaSearch = select('#qa-search');
const qaScope = select('#qa-scope');
const qaFilters = select('#qa-filters');
const refreshButton = select('#refresh-workspace');
const reviewDialog = select('#review-dialog');
const reviewStatus = select('#review-status');
const checkedBySelect = select('#qa-checked-by');
const qaChecklist = select('#qa-check-groups');
const qaChecklistProgress = select('#qa-checklist-progress');
const descriptionPromptDialog = select('#description-prompt-dialog');
const descriptionPromptText = select('#description-prompt-text');
const descriptionPromptFeedback = select('#description-prompt-feedback');
const reviewIdentity = select('#review-identity');
const reviewNote = select('#rework-note');
const reviewNotes = select('#review-notes');
const reviewSave = select('#review-save');
const reviewClose = select('#review-close');
const reviewError = select('#review-error');
const shareDialog = select('#share-dialog');
const shareStart = select('#share-start');
const shareReady = select('#share-ready');
const shareError = select('#share-error');
const shareFeedback = select('#share-feedback');
const workspaceLink = select('#workspace-link');
const createWorkspaceButton = select('#create-workspace');
const shareButton = select('#share-workspace');
const teamGate = select('#team-gate');
const signIn = select('#team-sign-in');
const signOut = select('#team-sign-out');
const acceptInvite = select('#accept-invite');
const teamMembers = select('#team-members');
const teamRoster = select('#team-roster');
const issuedInvite = select('#issued-invite');
const issuedCode = select('#issued-code');
const viewButtons = [...document.querySelectorAll('[data-view]')];

let workspaceToken = readWorkspaceToken();
let workspaceReady = false;
let workspaceViewer = null;
let roster = [];
let pendingCreateToken = '';
let pendingDeleteId;
let reviewing = null;
let qaDraft = new Set();
let activeView = 'checklist';
let showingProduct = false;
let qaFilter = 'all';
let pendingChanges = 0;
let pendingName;
let nameSaveTimer;
let refreshSequence = 0;
let updateQueue = Promise.resolve();
const sharedWorkspace = () => accountMode || Boolean(workspaceToken);
let state = sharedWorkspace() ? { products: [], activeId: null } : loadPersonal();

progressTrack.max = total;
reviewNote.maxLength = noteLimit;
for (const [value, label] of Object.entries(qaLabels)) reviewStatus.add(new Option(label, value));
uploaderSelect.add(new Option('Select uploader', ''));
checkedBySelect.add(new Option('Select team member', ''));
for (const [id, name] of Object.entries(teamLabels)) {
  uploaderSelect.add(new Option(name, id));
  checkedBySelect.add(new Option(name, id));
  select('#qa-uploaders').append(new Option(name, id));
}
for (const [id, name] of Object.entries(storeLabels)) storeSelect.add(new Option(name, id));
for (const [field, labels] of [
  ['#upload-filter-store', storeLabels],
  ['#upload-filter-shopify', shopifyLabels],
  ['#upload-filter-uploader', teamLabels]
]) {
  const menu = select(field);
  for (const [id, label] of Object.entries(labels)) menu.add(new Option(label, id));
}
const uploadQaChecks = Object.entries(qaLabels).map(([status, name]) => {
  const label = document.createElement('label');
  label.className = 'qa-filter-option';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.name = 'qaStatus';
  checkbox.value = status;
  checkbox.defaultChecked = true;
  label.append(checkbox, name);
  uploadQaOptions.append(label);
  return checkbox;
});

function readWorkspaceToken() {
  return new URLSearchParams(location.hash.slice(1)).get('workspace') ?? '';
}

function loadPersonal() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!Array.isArray(saved?.products)) return { products: [], activeId: null };
    const products = saved.products.map(product => normaliseProduct(product)).filter(Boolean);
    const activeId = products.some(product => product.id === saved.activeId) ? saved.activeId : products[0]?.id ?? null;
    return { products, activeId };
  } catch {
    return { products: [], activeId: null };
  }
}

function setSaveStatus(message, { error = false, busy = false } = {}) {
  saveStatus.toggleAttribute('data-error', error);
  saveStatus.toggleAttribute('data-busy', busy);
  if (saveStatus.textContent !== message) saveStatus.textContent = message;
  saveStatus.hidden = false;
}

function savePersonal() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    setSaveStatus('Saved in this browser');
  } catch {
    setSaveStatus('Changes cannot be saved in this browser', { error: true });
  }
}

function currentProduct() {
  return state.products.find(product => product.id === state.activeId);
}

function displayName(product) {
  return product.name.trim() || 'Untitled product';
}

function updateProductLink(button, product) {
  const name = displayName(product);
  button.querySelector('.product-initial').textContent = [...name][0].toUpperCase();
  button.querySelector('.product-link-name').textContent = name;
  button.querySelector('.product-link-progress').textContent = product.checked.length + ' of ' + total + ' checked';
  button.classList.toggle('done', product.checked.length === total);
  if (product.id === state.activeId) button.setAttribute('aria-current', 'true');
  else button.removeAttribute('aria-current');
}

function renderProductList() {
  const template = select('#product-template');
  const existing = new Map([...productsList.children].map(item => [item.firstElementChild.dataset.id, item]));
  const focusedId = productsList.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  const items = state.products.map(product => {
    const item = existing.get(product.id) ?? template.content.firstElementChild.cloneNode(true);
    const button = item.firstElementChild;
    button.dataset.id = product.id;
    updateProductLink(button, product);
    return item;
  });
  if (items.length !== productsList.children.length || items.some((item, index) => item !== productsList.children[index])) {
    productsList.replaceChildren(...items);
    if (focusedId) existing.get(focusedId)?.firstElementChild.focus({ preventScroll: true });
  }
}

function openProduct(id, focus = false) {
  state.activeId = id;
  showView('checklist', true);
  renderProductList();
  if (!sharedWorkspace()) savePersonal();
  if (focus) nameInput.focus();
}

function createChecklist(container, prefix, onChange) {
  return sections.map(section => {
    const group = select('#group-template').content.firstElementChild.cloneNode(true);
    const heading = group.querySelector('h3');
    heading.id = prefix + section.id + '-heading';
    heading.textContent = section.title;
    group.setAttribute('aria-labelledby', heading.id);
    const icon = group.querySelector('.group-icon');
    icon.classList.add(section.id + '-icon');
    icon.firstElementChild.className = section.icon;
    const itemContainer = group.querySelector('.group-items');
    const rows = section.items.map(([id, title, tip]) => {
      const row = select('#row-template').content.firstElementChild.cloneNode(true);
      const box = row.querySelector('input');
      const titleElement = row.querySelector('.item-title');
      const tipElement = row.querySelector('.item-tip');
      titleElement.id = prefix + id + '-title';
      titleElement.textContent = title;
      tipElement.id = prefix + id + '-tip';
      tipElement.textContent = tip;
      box.setAttribute('aria-labelledby', titleElement.id);
      box.setAttribute('aria-describedby', tipElement.id);
      box.addEventListener('change', () => onChange(id, box));
      if (id === 'description') {
        const info = infoButtonTemplate.content.firstElementChild.cloneNode(true);
        info.classList.add('description-info');
        info.setAttribute('aria-label', 'Open Product Description prompt');
        info.addEventListener('click', () => {
          descriptionPromptFeedback.textContent = '';
          descriptionPromptDialog.showModal();
          descriptionPromptText.scrollTop = 0;
        });
        row.append(info);
      }
      itemContainer.append(row);
      return { id, row, box };
    });
    container.append(group);
    return { group, rows, count: group.querySelector('.group-count') };
  });
}

const groupViews = createChecklist(groups, '', async (id, box) => {
  const checked = box.checked;
  const productId = state.activeId;
  box.disabled = true;
  try {
    await commit({ type: 'check', id: productId, item: id, checked });
    if (filter.checked && checked && productId === state.activeId) {
      const next = groups.querySelector('.group:not([hidden]) .check-row:not([hidden]) input:not(:disabled)');
      (next ?? filter).focus();
    }
  } catch (error) {
    renderChecklist();
    setSaveStatus(error.message, { error: true });
  } finally {
    box.disabled = false;
  }
});

const qaGroupViews = createChecklist(qaChecklist, 'qa-', (id, box) => {
  if (box.checked) qaDraft.add(id);
  else qaDraft.delete(id);
  renderQAChecklist();
});

function renderCheckGroups(views, checked, showUnchecked = false) {
  for (const { group, rows, count } of views) {
    let groupChecked = 0;
    for (const { id, row, box } of rows) {
      box.checked = checked.has(id);
      row.classList.toggle('checked', box.checked);
      row.hidden = showUnchecked && box.checked;
      groupChecked += Number(box.checked);
    }
    count.textContent = groupChecked + ' / ' + rows.length;
    count.classList.toggle('done', groupChecked === rows.length);
    group.hidden = showUnchecked && groupChecked === rows.length;
  }
}

function renderQAChecklist() {
  renderCheckGroups(qaGroupViews, qaDraft);
  qaChecklistProgress.textContent = qaDraft.size + ' of ' + total + ' checked';
  qaChecklistProgress.classList.toggle('done', qaDraft.size === total);
}

function renderChecklist() {
  const checked = new Set(currentProduct()?.checked);
  const showUnchecked = filter.checked;
  renderCheckGroups(groupViews, checked, showUnchecked);
  const progressText = checked.size + ' / ' + total;
  if (progressNumber.textContent !== progressText) progressNumber.textContent = progressText;
  progressPill.textContent = Math.round(checked.size / total * 100) + '%';
  progressTrack.value = checked.size;
  completeMessage.hidden = !showUnchecked || checked.size !== total;
}

function renderActiveProduct({ preserveName = false } = {}) {
  const product = currentProduct();
  if (!product) return;
  if (!preserveName || document.activeElement !== nameInput) nameInput.value = product.name;
  shopifyStatusSelect.value = product.shopifyStatus;
  uploaderSelect.value = product.uploader;
  storeSelect.value = product.store;
  renderChecklist();
}

function showView(view, productDetail = false) {
  activeView = view;
  showingProduct = view === 'checklist' && productDetail && Boolean(currentProduct());
  select('#checklist-view').hidden = view !== 'checklist' || !teamGate.hidden;
  qaView.hidden = view !== 'qa' || !teamGate.hidden;
  select('#checklist-overview').hidden = showingProduct;
  select('#checklist-overview-intro').hidden = showingProduct;
  select('#checklist-detail-intro').hidden = !showingProduct;
  select('#checklist-content').hidden = !showingProduct;
  allProductsButton.hidden = !showingProduct;
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  if (view === 'qa') renderQA();
  else if (showingProduct) renderActiveProduct();
  else renderUploadTable();
}

function renderUploadTable() {
  const template = select('#upload-row-template');
  const focused = uploadRows.contains(document.activeElement) ? document.activeElement : null;
  const filterData = new FormData(uploadFilters);
  const { search, store, shopifyStatus, uploader, progress } = Object.fromEntries(filterData);
  const selectedQaStatuses = filterData.getAll('qaStatus');
  const allQaStatuses = selectedQaStatuses.length === uploadQaChecks.length;
  const query = search.trim().toLocaleLowerCase();
  const hasFilters = Boolean(query) || !allQaStatuses || [store, shopifyStatus, uploader, progress].some(value => value !== 'all');
  const matchingProducts = state.products.filter(product =>
    displayName(product).toLocaleLowerCase().includes(query) &&
    (store === 'all' || product.store === store) &&
    (shopifyStatus === 'all' || product.shopifyStatus === shopifyStatus) &&
    (uploader === 'all' || product.uploader === uploader) &&
    selectedQaStatuses.includes(product.qaStatus) &&
    (progress === 'all' || (product.checked.length === total ? 'complete' : 'incomplete') === progress)
  );
  const rows = matchingProducts.map(product => {
    const row = template.content.firstElementChild.cloneNode(true);
    const name = displayName(product);
    const productLink = row.querySelector('.product-name-link');
    productLink.textContent = name;
    productLink.dataset.id = product.id;
    row.querySelector('.upload-shopify').textContent = shopifyLabels[product.shopifyStatus] ?? 'Not set';
    row.querySelector('.upload-uploader').textContent = teamLabels[product.uploader] ?? 'Unassigned';
    const checked = new Set(product.checked);
    const missing = checklistItems.filter(([id]) => !checked.has(id)).map(([, title]) => title);
    row.querySelector('.upload-progress-count').textContent = checked.size + ' of ' + total + ' checked';
    const track = row.querySelector('progress');
    track.max = total;
    track.value = checked.size;
    track.setAttribute('aria-label', 'Upload progress for ' + name);
    const missingCell = row.querySelector('.upload-missing');
    missingCell.textContent = missing.length ? missing.join(', ') : 'Completed';
    missingCell.classList.toggle('complete', !missing.length);
    const badge = row.querySelector('.qa-badge');
    badge.textContent = qaLabels[product.qaStatus];
    badge.dataset.status = product.qaStatus;
    if (product.qaStatus === 'rework') {
      const info = infoButtonTemplate.content.firstElementChild.cloneNode(true);
      info.dataset.id = product.id;
      info.dataset.action = 'rework';
      info.setAttribute('aria-label', 'View rework notes for ' + name);
      row.querySelector('.upload-qa-controls').append(info);
    }
    row.querySelector('.upload-qa-checked-by').textContent = product.qaStatus === 'pending'
      ? 'Waiting for a member to review'
      : teamLabels[product.qaCheckedBy] ?? 'Not set';
    return row;
  });
  uploadRows.replaceChildren(...rows);
  uploadTable.hidden = !rows.length;
  uploadEmpty.hidden = Boolean(rows.length);
  const loading = sharedWorkspace() && !workspaceReady;
  const productCount = state.products.length;
  const noun = productCount === 1 ? 'product' : 'products';
  uploadResultCount.textContent = loading ? '' : hasFilters
    ? rows.length + ' of ' + productCount + ' ' + noun
    : productCount + ' ' + noun;
  uploadQaAll.checked = allQaStatuses;
  uploadQaAll.indeterminate = !allQaStatuses && selectedQaStatuses.length > 0;
  if (allQaStatuses) uploadQaSelection.textContent = 'All statuses';
  else if (selectedQaStatuses.length === 1) uploadQaSelection.textContent = qaLabels[selectedQaStatuses[0]];
  else uploadQaSelection.textContent = selectedQaStatuses.length + ' selected';
  clearUploadFilters.disabled = !hasFilters;
  uploadEmpty.querySelector('h2').textContent = loading ? 'Loading products' : productCount ? 'No matching products' : 'No products yet';
  const emptyDetails = uploadEmpty.querySelector('p');
  emptyDetails.hidden = loading;
  emptyDetails.textContent = productCount ? 'Try changing or clearing the filters.' : 'Add a product to start its checklist.';
  if (focused) {
    const replacement = [...uploadRows.querySelectorAll('[data-id]')].find(button =>
      button.dataset.id === focused.dataset.id && button.dataset.action === focused.dataset.action);
    (replacement ?? uploadSearch).focus({ preventScroll: true });
  }
}

function renderQA() {
  const named = state.products.filter(product => product.name.trim());
  const scope = qaScope.value;
  const matched = named.filter(product => {
    if (scope === 'all') return true;
    if (scope === 'my-uploads') return product.uploader === workspaceViewer?.id;
    if (scope === 'my-reviews') return [product.qaReviewer, product.qaCheckedBy].includes(workspaceViewer?.id);
    return product.uploader === scope;
  });
  const counts = { all: matched.length, pending: 0, approved: 0, rework: 0, cancelled: 0 };
  for (const product of matched) counts[product.qaStatus] += 1;
  for (const button of qaFilters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === qaFilter));
    button.querySelector('span').textContent = counts[button.dataset.filter];
  }

  const query = qaSearch.value.trim().toLocaleLowerCase();
  const visible = matched.filter(product =>
    (qaFilter === 'all' || product.qaStatus === qaFilter) && product.name.toLocaleLowerCase().includes(query));
  const focused = qaRows.contains(document.activeElement) ? document.activeElement : null;
  const template = select('#qa-row-template');
  qaRows.replaceChildren(...visible.map(product => {
    const row = template.content.firstElementChild.cloneNode(true);
    const productLink = row.querySelector('.product-name-link');
    productLink.textContent = displayName(product);
    productLink.dataset.id = product.id;
    productLink.dataset.action = 'product';
    row.querySelector('.qa-uploader').textContent = teamLabels[product.uploader] ?? '—';
    const reviewedBy = teamLabels[product.qaReviewer];
    const checkedBy = teamLabels[product.qaCheckedBy];
    const checkedByDetail = row.querySelector('.qa-checked-by');
    row.querySelector('.qa-reviewed-by').textContent = reviewedBy ?? (checkedBy ? '' : '—');
    checkedByDetail.hidden = !checkedBy || checkedBy === reviewedBy;
    if (checkedBy) checkedByDetail.textContent = 'Checked by ' + checkedBy;
    row.querySelector('.qa-shopify').textContent = shopifyLabels[product.shopifyStatus] ?? '—';
    row.querySelector('.upload-count').textContent = 'Upload ' + product.checked.length + ' / ' + total;
    row.querySelector('.review-count').textContent = 'QA ' + product.qaChecked.length + ' / ' + total;
    const badge = row.querySelector('.qa-badge');
    badge.textContent = qaLabels[product.qaStatus];
    badge.dataset.status = product.qaStatus;
    row.querySelector('.qa-note span').textContent = product.qaComment || '—';
    const review = row.querySelector('.qa-review button');
    review.setAttribute('aria-label', 'Review ' + displayName(product));
    review.dataset.id = product.id;
    review.dataset.action = 'review';
    return row;
  }));
  qaTable.hidden = !visible.length;
  qaEmpty.hidden = Boolean(visible.length);
  if (!visible.length) {
    qaEmpty.textContent = sharedWorkspace() && !workspaceReady
      ? 'Refresh the workspace to load its products.'
      : named.length
        ? 'No products match these filters.'
        : 'Add a product and enter its name to start a QA review.';
  }
  if (focused) {
    const replacement = [...qaRows.querySelectorAll('button')].find(button =>
      button.dataset.id === focused.dataset.id && button.dataset.action === focused.dataset.action);
    (replacement ?? qaSearch).focus({ preventScroll: true });
  }
}

function replaceProducts(products, activeId = state.activeId) {
  const previousId = state.activeId;
  state = {
    products,
    activeId: products.some(product => product.id === activeId) ? activeId : products[0]?.id ?? null
  };
  renderProductList();
  renderActiveProduct({ preserveName: previousId === state.activeId });
  if (activeView === 'qa') renderQA();
  else if (showingProduct && !products.some(product => product.id === previousId)) showView('checklist');
  else if (!showingProduct) renderUploadTable();
}

async function workspaceRequest(token, method = 'GET', body, path = '/api/workspace') {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { ...(!accountMode ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    throw new Error('Could not reach the shared workspace. Try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error ?? 'The shared workspace could not be saved or loaded.');
    error.code = result.code;
    throw error;
  }
  if (path === '/api/workspace' && !Array.isArray(result.products)) {
    throw new Error('The shared workspace could not be loaded.');
  }
  return result;
}

function authPath(action) {
  const returnTo = '/#workspace=' + encodeURIComponent(workspaceToken);
  return '/' + action + '-with-chatgpt?return_to=' + encodeURIComponent(returnTo);
}

function setViewer(viewer) {
  workspaceViewer = viewer ?? null;
  for (const option of qaScope.querySelectorAll('option[value^="my-"]')) {
    option.disabled = option.hidden = !workspaceViewer;
  }
  if (!workspaceViewer && qaScope.value.startsWith('my-')) qaScope.value = 'all';
}

function showAccessGate(error) {
  if (accountMode && error.code === 'account-sign-in') {
    location.reload();
    return true;
  }
  if (!['sign-in', 'invite-required'].includes(error.code)) return false;
  workspaceReady = false;
  setViewer(null);
  teamGate.hidden = false;
  signIn.hidden = error.code !== 'sign-in';
  signIn.href = authPath('signin');
  signOut.hidden = error.code === 'sign-in';
  signOut.href = authPath('signout');
  acceptInvite.hidden = error.code !== 'invite-required';
  select('#team-gate-message').textContent = error.message;
  select('#join-error').hidden = true;
  newButton.disabled = shareButton.disabled = true;
  for (const button of viewButtons) button.disabled = true;
  if (reviewDialog.open) reviewDialog.close();
  if (shareDialog.open) shareDialog.close();
  if (uploadReworkDialog.open) uploadReworkDialog.close();
  replaceProducts([], null);
  showView(activeView);
  saveStatus.hidden = true;
  return true;
}

function workspaceStatus() {
  if (accountMode && workspaceViewer) {
    const role = workspaceViewer.role === 'admin' ? 'Admin' : 'Product Manager';
    return workspaceViewer.name + ' · ' + role;
  }
  return workspaceViewer ? 'Signed in as ' + teamLabels[workspaceViewer.id] : 'Shared workspace';
}

async function refreshWorkspace({ quiet = false } = {}) {
  if (!sharedWorkspace() || pendingChanges) return;
  const sequence = ++refreshSequence;
  if (!quiet) {
    refreshButton.disabled = true;
    setSaveStatus('Loading shared workspace', { busy: true });
  }
  try {
    const { products, viewer, roster: members, members: accounts } = await workspaceRequest(workspaceToken);
    if (sequence !== refreshSequence) return;
    if (accountMode) addAccountLabels(accounts);
    const changed = !workspaceReady || workspaceViewer?.id !== viewer?.id ||
      JSON.stringify(state.products) !== JSON.stringify(products);
    workspaceReady = true;
    setViewer(viewer);
    if (accountMode) setAccountPermissions(viewer);
    if (members) roster = members;
    const wasGated = !teamGate.hidden;
    teamGate.hidden = true;
    signOut.hidden = accountMode || !viewer;
    signOut.href = authPath('signout');
    newButton.disabled = shareButton.disabled = false;
    for (const button of viewButtons) button.disabled = false;
    if (changed) replaceProducts(products);
    if (wasGated) showView('qa');
    if (!quiet || changed) setSaveStatus(workspaceStatus());
  } catch (error) {
    if (sequence === refreshSequence && !showAccessGate(error) && !quiet) {
      setSaveStatus(error.message, { error: true });
    }
  } finally {
    if (!quiet) refreshButton.disabled = false;
  }
}

async function commit(action, activeId) {
  if (!sharedWorkspace()) {
    let products;
    if (action.type === 'add') products = [newProduct(action.id), ...state.products];
    else if (action.type === 'delete') products = state.products.filter(product => product.id !== action.id);
    else {
      products = state.products.map(product => product.id === action.id ? changeProduct(product, action) : product);
    }
    replaceProducts(products, activeId);
    savePersonal();
    return;
  }
  if (!workspaceReady) throw new Error('Refresh the shared workspace before editing.');
  pendingChanges += 1;
  refreshSequence += 1;
  setSaveStatus('Saving to workspace', { busy: true });
  const task = updateQueue.then(async () => {
    try {
      const { products } = await workspaceRequest(workspaceToken, 'PATCH', action);
      replaceProducts(products, activeId);
      if (pendingChanges === 1) setSaveStatus(workspaceStatus());
    } catch (error) {
      showAccessGate(error);
      throw error;
    }
  });
  updateQueue = task.catch(() => {});
  try {
    await task;
  } finally {
    pendingChanges -= 1;
  }
}

for (const button of viewButtons) {
  button.addEventListener('click', () => {
    showView(button.dataset.view);
    if (sharedWorkspace()) refreshWorkspace({ quiet: true });
  });
}

uploadFilters.addEventListener('submit', event => event.preventDefault());
uploadSearch.addEventListener('input', renderUploadTable);
uploadFilters.addEventListener('change', event => {
  if (event.target === uploadSearch) return;
  if (event.target === uploadQaAll) {
    for (const checkbox of uploadQaChecks) checkbox.checked = uploadQaAll.checked;
  }
  renderUploadTable();
});
clearUploadFilters.addEventListener('click', () => {
  uploadFilters.reset();
  uploadQaFilter.open = false;
  renderUploadTable();
  uploadSearch.focus();
});

uploadRows.addEventListener('click', event => {
  const button = event.target.closest('[data-id]');
  if (!button) return;
  if (button.dataset.action === 'rework') {
    const product = state.products.find(item => item.id === button.dataset.id);
    if (!product) return;
    select('#upload-rework-product').textContent = displayName(product);
    select('#upload-rework-note').textContent = product.qaComment || 'No rework notes have been added yet.';
    uploadReworkDialog.showModal();
    return;
  }
  openProduct(button.dataset.id);
  checklistHeading.focus();
});

allProductsButton.addEventListener('click', () => {
  showView('checklist');
  const currentLink = [...uploadRows.querySelectorAll('.product-name-link')].find(button => button.dataset.id === state.activeId);
  (currentLink ?? uploadSearch).focus();
});

productsList.addEventListener('click', event => {
  const button = event.target.closest('[data-id]');
  if (button) openProduct(button.dataset.id);
});

newButton.addEventListener('click', async () => {
  newButton.disabled = true;
  const product = newProduct();
  try {
    await commit({ type: 'add', id: product.id }, product.id);
    showView('checklist', true);
    nameInput.focus();
  } catch (error) {
    setSaveStatus(error.message, { error: true });
  } finally {
    newButton.disabled = false;
  }
});

nameInput.addEventListener('input', () => {
  if (sharedWorkspace()) {
    pendingName = { type: 'name', id: state.activeId, value: nameInput.value };
    clearTimeout(nameSaveTimer);
    nameSaveTimer = setTimeout(saveSharedName, 350);
    return;
  }
  const product = currentProduct();
  product.name = nameInput.value;
  renderProductList();
  savePersonal();
});

async function saveSharedName() {
  clearTimeout(nameSaveTimer);
  if (!pendingName) return;
  const action = pendingName;
  pendingName = null;
  try {
    await commit(action);
  } catch (error) {
    if (state.activeId === action.id && !pendingName) pendingName = action;
    setSaveStatus(error.message, { error: true });
  }
}

nameInput.addEventListener('blur', saveSharedName);

for (const [field, type] of [[shopifyStatusSelect, 'shopify'], [uploaderSelect, 'uploader'], [storeSelect, 'store']]) {
  field.addEventListener('change', async () => {
    try {
      await commit({ type, id: state.activeId, value: field.value });
    } catch (error) {
      renderActiveProduct();
      setSaveStatus(error.message, { error: true });
    }
  });
}

filter.addEventListener('change', renderChecklist);

deleteButton.addEventListener('click', () => {
  const product = currentProduct();
  pendingDeleteId = product.id;
  deleteDescription.textContent = 'This removes “' + displayName(product) + '” and its QA review ' +
    (sharedWorkspace() ? 'from the shared workspace.' : 'from this browser.');
  deleteDialog.returnValue = 'cancel';
  deleteDialog.showModal();
});

deleteDialog.addEventListener('close', async () => {
  if (deleteDialog.returnValue !== 'delete') return;
  try {
    await commit({ type: 'delete', id: pendingDeleteId });
    showView('checklist');
    (uploadRows.querySelector('button') ?? newButton).focus();
  } catch (error) {
    setSaveStatus(error.message, { error: true });
  }
});

qaFilters.addEventListener('click', event => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  qaFilter = button.dataset.filter;
  renderQA();
});
qaSearch.addEventListener('input', renderQA);
qaScope.addEventListener('change', renderQA);
refreshButton.addEventListener('click', () => refreshWorkspace());

qaRows.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const product = state.products.find(item => item.id === button.dataset.id);
  if (!product) return;
  if (button.dataset.action === 'product') {
    openProduct(product.id, true);
    return;
  }
  reviewing = product;
  qaDraft = new Set(product.qaChecked);
  select('#review-product').textContent = displayName(product);
  reviewStatus.value = product.qaStatus;
  checkedBySelect.value = accountMode ? workspaceViewer.id : product.qaCheckedBy || (product.qaRevision === 0 ? workspaceViewer?.id ?? '' : '');
  reviewIdentity.textContent = workspaceViewer ? 'Saving as ' + teamLabels[workspaceViewer.id] : '';
  reviewNote.value = product.qaComment;
  renderQAChecklist();
  renderReviewFields();
  reviewError.hidden = true;
  reviewDialog.showModal();
});

function renderReviewFields() {
  reviewIdentity.hidden = !workspaceViewer;
  reviewNotes.hidden = reviewStatus.value !== 'rework';
}

reviewStatus.addEventListener('change', renderReviewFields);

reviewClose.addEventListener('click', () => reviewDialog.close());
reviewDialog.addEventListener('cancel', event => {
  if (reviewSave.disabled) event.preventDefault();
});
select('#review-form').addEventListener('submit', async event => {
  event.preventDefault();
  reviewSave.disabled = reviewClose.disabled = true;
  reviewError.hidden = true;
  try {
    await commit({
      type: 'review',
      id: reviewing.id,
      revision: reviewing.qaRevision,
      status: reviewStatus.value,
      qaChecked: [...qaDraft],
      qaCheckedBy: checkedBySelect.value,
      reviewer: checkedBySelect.value || reviewing.qaReviewer,
      comment: reviewNote.value
    });
    reviewDialog.close();
    const reviewButton = [...qaRows.querySelectorAll('[data-action="review"]')].find(button => button.dataset.id === reviewing.id);
    (reviewButton ?? qaSearch).focus({ preventScroll: true });
  } catch (error) {
    reviewError.textContent = error.message;
    reviewError.hidden = false;
    if (sharedWorkspace()) refreshWorkspace({ quiet: true });
  } finally {
    reviewSave.disabled = reviewClose.disabled = false;
  }
});

select('#copy-description-prompt').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(descriptionPromptText.textContent);
    descriptionPromptFeedback.textContent = 'Prompt copied.';
  } catch {
    descriptionPromptText.focus();
    const range = document.createRange();
    range.selectNodeContents(descriptionPromptText);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    descriptionPromptFeedback.textContent = 'Prompt selected. Use your copy shortcut to copy it.';
  }
});

function workspaceUrl() {
  return new URL('/#workspace=' + workspaceToken, location.href).href;
}

function showShareDetails() {
  shareStart.hidden = Boolean(workspaceToken);
  shareReady.hidden = !workspaceToken;
  if (workspaceToken) workspaceLink.value = workspaceUrl();
  select('#share-description').textContent = workspaceViewer
    ? 'Team members can open the workspace link and sign in with their ChatGPT account.'
    : 'Anyone with the workspace link can view and edit its products and QA reviews.';
  teamMembers.hidden = !workspaceViewer?.owner;
  issuedInvite.hidden = true;
  issuedCode.value = '';
  if (workspaceViewer?.owner) renderRoster();
  shareFeedback.textContent = '';
  shareError.hidden = true;
}

shareButton.addEventListener('click', () => {
  showShareDetails();
  shareDialog.showModal();
});
for (const button of shareDialog.querySelectorAll('[data-close-share]')) {
  button.addEventListener('click', () => shareDialog.close());
}
createWorkspaceButton.addEventListener('click', async () => {
  createWorkspaceButton.disabled = true;
  shareError.hidden = true;
  if (!pendingCreateToken) {
    pendingCreateToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  try {
    const { products } = await workspaceRequest(pendingCreateToken, 'POST', { products: state.products });
    workspaceToken = pendingCreateToken;
    workspaceReady = true;
    history.replaceState(null, '', workspaceUrl());
    refreshButton.hidden = false;
    replaceProducts(products);
    setSaveStatus('Shared workspace');
    showShareDetails();
    select('#copy-workspace').focus();
  } catch (error) {
    shareError.textContent = error.message;
    shareError.hidden = false;
  } finally {
    createWorkspaceButton.disabled = false;
  }
});

select('#copy-workspace').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(workspaceLink.value);
    shareFeedback.textContent = 'Workspace link copied.';
  } catch {
    workspaceLink.focus();
    workspaceLink.select();
    shareFeedback.textContent = 'Copy the selected link to share it.';
  }
});

function renderRoster() {
  teamRoster.replaceChildren(...roster.map(member => {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    const detail = document.createElement(member.status === 'joined' ? 'span' : 'button');
    name.textContent = member.name;
    if (member.status === 'joined') {
      detail.textContent = 'Joined';
    } else {
      detail.type = 'button';
      detail.className = 'button';
      detail.dataset.invite = member.id;
      detail.textContent = member.status === 'invited' ? 'New code' : 'Create code';
      detail.setAttribute('aria-label', detail.textContent + ' for ' + member.name);
    }
    item.append(name, detail);
    return item;
  }));
}

teamRoster.addEventListener('click', async event => {
  const button = event.target.closest('[data-invite]');
  if (!button) return;
  button.disabled = true;
  shareError.hidden = true;
  try {
    const result = await workspaceRequest(workspaceToken, 'POST', {
      type: 'invite', member: button.dataset.invite
    }, '/api/workspace/members');
    roster = result.roster;
    renderRoster();
    select('#issued-label').textContent = 'Invitation code for ' + teamLabels[result.member];
    issuedCode.value = result.code;
    issuedInvite.hidden = false;
    issuedCode.focus();
    issuedCode.select();
  } catch (error) {
    shareError.textContent = error.message;
    shareError.hidden = false;
  } finally {
    button.disabled = false;
  }
});

acceptInvite.addEventListener('submit', async event => {
  event.preventDefault();
  const button = acceptInvite.querySelector('button');
  const errorText = select('#join-error');
  const code = select('#invite-code');
  button.disabled = true;
  errorText.hidden = true;
  try {
    await workspaceRequest(workspaceToken, 'POST', { type: 'claim', code: code.value }, '/api/workspace/members');
    code.value = '';
    await refreshWorkspace();
  } catch (error) {
    if (!showAccessGate(error)) {
      errorText.textContent = error.message;
      errorText.hidden = false;
    }
  } finally {
    button.disabled = false;
  }
});

window.addEventListener('storage', event => {
  if (sharedWorkspace() || (event.key !== storageKey && event.key !== null)) return;
  if (deleteDialog.open) deleteDialog.close('cancel');
  const saved = loadPersonal();
  replaceProducts(saved.products, saved.activeId);
});
window.addEventListener('hashchange', () => {
  if (!accountMode && readWorkspaceToken() !== workspaceToken) location.reload();
});
window.addEventListener('focus', () => {
  if (sharedWorkspace() && !reviewDialog.open && !shareDialog.open && !uploadReworkDialog.open) {
    refreshWorkspace({ quiet: workspaceReady });
  }
});
setInterval(() => {
  if (workspaceReady && !document.hidden && !showingProduct && !reviewDialog.open && !shareDialog.open && !uploadReworkDialog.open) {
    refreshWorkspace({ quiet: true });
  }
}, 20000);

function addAccountLabels(accounts = []) {
  for (const { id, name } of accounts) {
    if (Object.hasOwn(teamLabels, id)) continue;
    teamLabels[id] = name;
    uploaderSelect.add(new Option(name, id));
    checkedBySelect.add(new Option(name, id));
    select('#qa-uploaders').append(new Option(name, id));
    select('#upload-filter-uploader').add(new Option(name, id));
  }
}

function setAccountPermissions(viewer) {
  const admin = viewer?.role === 'admin';
  deleteButton.hidden = !admin;
  uploaderSelect.disabled = !admin;
  checkedBySelect.disabled = true;
  select('#manage-accounts').hidden = !admin;
  if (!admin) select('#accounts-dialog').close();
}

renderProductList();
renderActiveProduct();
if (accountMode) {
  document.title = 'ShelfRelay';
  select('.brand-name').textContent = 'ShelfRelay';
  shareButton.hidden = true;
  newButton.disabled = true;
  openAccountWorkspace({
    readBrowserProducts: () => loadPersonal().products,
    onImport: () => refreshWorkspace(),
    onSession(viewer) {
      setViewer(viewer);
      setAccountPermissions(viewer);
      showView('checklist');
      refreshButton.hidden = false;
      refreshWorkspace();
    }
  });
} else if (workspaceToken) {
  newButton.disabled = true;
  refreshButton.hidden = false;
  showView('qa');
  refreshWorkspace();
} else {
  showView('checklist');
  savePersonal();
}
