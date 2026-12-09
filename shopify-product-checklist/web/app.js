import { allSections, changeProduct, checklistProgress, isProductUploader, newProduct, normaliseProduct, noteLimit,
  qaHistoryLabel, qaLabels, reworkReasons, shopifyLabels, storeLabels, teamLabels, templates, productSections, productKindLabels, componentReady, bundleComponentLimit } from './products.js';
import { exportQaCsv, readProductCsv } from './csv.js';
import { connectChangelog } from './changelog.js';
import { connectProfiles, showMemberAvatar } from './profiles.js';
import { openNotifications } from './notifications.js';
import { openAccountWorkspace } from './accounts.js';
import { connectMarketing } from './marketing.js';
import { connectDashboard } from './dashboard.js';
import { animateEntrance, cancelEntrance, moveTabIndicator } from './motion.js';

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
const productPage = select('#product-page');
const productHeading = select('#product-heading');
const responseDraft = select('#resubmit-draft');
const responseNote = select('#resubmit-note');
const productFeedback = select('#product-feedback');
const qaFilterUnchecked = select('#qa-unchecked-only');
const reviewProgressTrack = select('#qa-progress-track');
const reviewDraftButton = select('#review-draft');
const reviewFeedback = select('#review-feedback');
const reviewHeading = select('#review-product');
const reviewFromProduct = select('#review-from-product');
const reviewReasons = Object.entries(reworkReasons).map(([value, label]) => {
  const pill = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.value = value;
  const text = document.createElement('span');
  text.textContent = label;
  pill.append(input, text);
  select('#rework-reason-options').append(pill);
  return input;
});
const infoButtonTemplate = select('#info-button-template');
const uploadReworkDialog = select('#upload-rework-dialog');
const nameInput = select('#product-name');
const shopifyStatusSelect = select('#shopify-status');
const uploaderSelect = select('#uploader');
const storeSelect = select('#product-store');
const skuInput = select('#product-sku');
const shopifyUrlInput = select('#product-shopify-url');
const shopifyListing = select('#open-shopify-listing');
const templateSelect = select('#product-template-select');
const assignQaSelect = select('#assign-qa');
const reviewAssignee = select('#review-assignee');
const assignmentFeedback = select('#review-assignment-feedback');
const resubmit = select('#resubmit-qa');
const csvImportButton = select('#open-csv-import');
const csvExportButton = select('#export-qa-csv');
const csvDialog = select('#csv-import-dialog');
const csvStore = select('#csv-store');
const csvSubmit = select('#csv-submit');
const csvClose = select('#csv-close');
const filter = select('#unchecked-only');
const saveStatus = select('#save-status');
const accountMenu = select('#account-menu');
const accountMenuTrigger = accountMenu.querySelector('summary');
const progressNumber = select('#progress-number');
const missingHeading = select('#missing-heading');
const missingItems = select('#missing-items');
const uploadComplete = select('#upload-complete');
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
const myQueueTab = qaFilters.querySelector('[data-filter="my-queue"]');
const qaAdvancedToggle = select('#qa-advanced-toggle');
const qaAdvancedFilters = select('#qa-advanced-filters');
const qaAdvancedCount = select('#qa-advanced-count');
const qaAssigneeFilter = select('#qa-filter-assignee');
const qaReviewerFilter = select('#qa-filter-reviewer');
const clearQaFilters = select('#clear-qa-filters');
const qaResultCount = select('#qa-result-count');
const refreshButton = select('#refresh-workspace');
const reviewPage = select('#review-page');
const reviewStatus = select('#review-status');
const checkedBySelect = select('#qa-checked-by');
const qaChecklist = select('#qa-check-groups');
const qaChecklistProgress = select('#qa-checklist-progress');
const descriptionPromptDialog = select('#description-prompt-dialog');
const descriptionPromptText = select('#description-prompt-text');
const descriptionPromptFeedback = select('#description-prompt-feedback');
const reviewIdentity = select('#review-identity');
const reviewNote = select('#rework-note');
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
// Compact workspace menu for phones and tablets. Desktop navigation is
// unaffected, and responsive visibility follows CSS rather than inline styles.
function connectResponsiveSidebar(sidebar, toggle, context, compact) {
  const expanded = () => toggle.getAttribute('aria-expanded') === 'true';
  function setOpen(open, restoreFocus = false) {
    toggle.setAttribute('aria-expanded', String(open));
    sidebar.dataset.compactOpen = String(open);
    if (!open && restoreFocus && compact.matches) toggle.focus({preventScroll:true});
  }
  setOpen(false);
  toggle.addEventListener('click', () => setOpen(!expanded()));
  sidebar.addEventListener('keydown', event => {
    if (event.key === 'Escape' && compact.matches && expanded()) {
      event.preventDefault();
      setOpen(false,true);
    }
  });
  // Close before an intentional navigation, not when typing into product search.
  context.addEventListener('click', event => {
    if (!compact.matches || !expanded()) return;
    const button = event.target.closest('.sidebar-shortcut, .product-link, .mk-nav-button');
    if (button && !button.disabled) setOpen(false,context.contains(document.activeElement));
  }, true);
  const reset = () => {
    if (compact.matches) setOpen(false,context.contains(document.activeElement));
    else setOpen(false);
  };
  if (typeof compact.addEventListener === 'function') compact.addEventListener('change',reset);
  else compact.addListener?.(reset);
  return () => { if (compact.matches && expanded()) setOpen(false,context.contains(document.activeElement)); };
}

const closeCompactSidebar = connectResponsiveSidebar(select('.sidebar'),select('#sidebar-toggle'),select('#sidebar-context'),window.matchMedia('(max-width: 1180px)'));

let workspaceToken = readWorkspaceToken();
let workspaceReady = false;
let workspaceViewer = null;
let roster = [];
let pendingCreateToken = '';
let pendingDeleteId;
let pendingDeleteView = 'checklist';
let reviewing = null;
let qaDraft = new Set();
let qaSkipped = new Set();
let componentQaDraft = [];
const reviewEdits = new Map();
const responseEdits = new Map();
let activeView = 'checklist';
let marketingWorkspace = null;
let dashboardWorkspace = null;
let lastMotionPage = '';
let lastMotionTab = '';
let motionSurfaces = [];
let tabIndicator = null;
let sidebarSignature = '';
let dashboardSidebarCounts = null;
let showingProduct = false;
let showingReview = false;
const queuePositions = new Map();
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let qaFilter = 'all';
let pendingChanges = 0;
let pendingName;
let nameSaveTimer;
let refreshSequence = 0;
let updateQueue = Promise.resolve();
const sharedWorkspace = () => accountMode || Boolean(workspaceToken);
let state = sharedWorkspace() ? { products: [], activeId: null } : loadPersonal();

reviewNote.maxLength = responseNote.maxLength = noteLimit;
allProductsButton.href = pageUrl('checklist');
reviewClose.href = pageUrl('qa');
for (const [value, label] of Object.entries(qaLabels)) reviewStatus.add(new Option(label, value));
uploaderSelect.add(new Option('Select uploader', ''));
checkedBySelect.add(new Option('Select team member', ''));
for (const [id, name] of Object.entries(teamLabels)) {
  uploaderSelect.add(new Option(name, id));
  checkedBySelect.add(new Option(name, id));
  select('#qa-uploaders').append(new Option(name, id));
}
for (const [id, name] of Object.entries(storeLabels)) {
  storeSelect.add(new Option(name, id));
  csvStore.add(new Option(name, id));
}
for (const [id, template] of Object.entries(templates)) templateSelect.add(new Option(template.name, id));
for (const [field, labels] of [
  ['#upload-filter-store', storeLabels],
  ['#upload-filter-shopify', shopifyLabels],
  ['#upload-filter-uploader', teamLabels],
  ['#qa-filter-store', storeLabels],
  ['#qa-filter-shopify', shopifyLabels],
  ['#qa-filter-status', qaLabels],
  ['#qa-filter-assignee', teamLabels],
  ['#qa-filter-reviewer', teamLabels]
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
  saveStatus.hidden = !message;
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
  button.title = name;
  const progress = checklistProgress(product);
  button.querySelector('.product-link-progress').textContent = progress.checked + ' of ' + progress.applicable + ' checked';
  button.classList.toggle('done', progress.complete);
  if ((showingProduct || showingReview) && product.id === state.activeId) button.setAttribute('aria-current', 'true');
  else button.removeAttribute('aria-current');
}

function renderProductList() {
  const template = select('#product-template');
  const existing = new Map([...productsList.children].map(item => [item.firstElementChild.dataset.id, item]));
  const focusedId = productsList.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  const sidebarQuery = select('#sidebar-product-search').value.trim().toLocaleLowerCase();
  const items = state.products.filter(product => !sidebarQuery || matchesProduct(product, sidebarQuery)).map(product => {
    const item = existing.get(product.id) ?? template.content.firstElementChild.cloneNode(true);
    const button = item.firstElementChild;
    button.dataset.id = product.id;
    updateProductLink(button, product);
    return item;
  });
  select('#sidebar-product-empty').hidden = items.length > 0 || !sidebarQuery;
  if (items.length !== productsList.children.length || items.some((item, index) => item !== productsList.children[index])) {
    productsList.replaceChildren(...items);
    if (focusedId) existing.get(focusedId)?.firstElementChild.focus({ preventScroll: true });
  }
}

function defaultView() {
  return accountMode ? 'dashboard' : workspaceToken ? 'qa' : 'checklist';
}

function productAccess(viewer = workspaceViewer) {
  return !accountMode || Boolean(viewer && (viewer.role === 'admin' || (viewer.roles ?? [viewer.role]).includes('product-manager')));
}
function marketingAccess(viewer = workspaceViewer) {
  return accountMode && Boolean(viewer && (viewer.role === 'admin' || (viewer.roles ?? [viewer.role]).includes('marketing')));
}
function allowedView(view) {
  if (!accountMode) return ['marketing','dashboard','faq'].includes(view) ? defaultView() : view;
  if (!workspaceViewer || view === 'dashboard' || view === 'faq') return view;
  if (view === 'marketing' && !marketingAccess()) return 'dashboard';
  if (view !== 'marketing' && !productAccess()) return 'dashboard';
  return view;
}

function readRoute() {
  const query = new URLSearchParams(location.search);
  const view = query.get('view');
  const requested = ['qa', 'checklist', 'marketing', 'dashboard', 'faq'].includes(view) ? view : query.has('product') ? 'checklist' : defaultView();
  const allowed = allowedView(requested);
  return { view: allowed, id: ['marketing','dashboard','faq'].includes(allowed) || requested !== allowed ? null : query.get('product') };
}

function relativeUrl(url) {
  return url.pathname + url.search + url.hash;
}

function pageUrl(view, id = null) {
  const url = new URL(location.href);
  if (view === defaultView()) url.searchParams.delete('view');
  else url.searchParams.set('view', view);
  if (id) url.searchParams.set('product', id);
  else url.searchParams.delete('product');
  return relativeUrl(url);
}

function queueContainer(view) {
  if (['marketing','dashboard','faq'].includes(view)) return null;
  return select(view === 'qa' ? '#qa-view .queue-scroll' : '#checklist-view .queue-scroll');
}

function rememberQueuePosition() {
  if (!showingProduct && !showingReview) {
    queuePositions.set(activeView, { page: window.scrollY, table: queueContainer(activeView)?.scrollTop ?? 0 });
  }
}

function writeRoute(view, id = null, replace = false) {
  const previous = relativeUrl(location);
  const url = pageUrl(view, id);
  if (previous === url) return;
  if (replace) history.replaceState(null, '', url);
  else history.pushState({ shelfRelayFrom: previous }, '', url);
}

function showQueue(view, { focusId, restore = false } = {}) {
  view = allowedView(view);
  showView(view);
  const position = restore ? queuePositions.get(view) : null;
  window.scrollTo(0, position?.page ?? 0);
  if (position && queueContainer(view)) queueContainer(view).scrollTop = position.table;
  if (focusId && ['qa','checklist'].includes(view)) {
    const rows = view === 'qa' ? qaRows : uploadRows;
    const selected = [...rows.querySelectorAll('.product-name-link')].find(link => link.dataset.id === focusId);
    (selected ?? (view === 'qa' ? qaSearch : uploadSearch)).focus({ preventScroll: true });
  }
}

function returnToQueue(view, id) {
  if (history.state?.shelfRelayFrom === pageUrl(view)) {
    history.back();
    return;
  }
  writeRoute(view, null, true);
  showQueue(view, { focusId: id, restore: true });
}

function openProduct(id, focusName = false, write = true) {
  const product = state.products.find(item => item.id === id);
  if (!product) return;
  if (write) {
    rememberQueuePosition();
    writeRoute('checklist', id);
  }
  state.activeId = id;
  responseNote.value = responseEdits.get(id) ?? product.qaResponseDraft ?? '';
  productFeedback.hidden = true;
  showView('checklist', true);
  if (!sharedWorkspace()) savePersonal();
  window.scrollTo(0, 0);
  (focusName ? nameInput : productHeading).focus({ preventScroll: !focusName });
}

function restoreRoute(focusId = null) {
  const { view, id } = readRoute();
  if (['marketing','dashboard','faq'].includes(view)) {
    writeRoute(view, null, true);
    showQueue(view, { restore: true });
    return;
  }
  if (id && (!sharedWorkspace() || workspaceReady)) {
    const product = state.products.find(item => item.id === id);
    if (product) {
      if (view === 'qa') openReview(product, false);
      else openProduct(id, false, false);
      return;
    }
    writeRoute(view, null, true);
    setSaveStatus('This product is no longer available in the workspace.', { error: true });
  }
  showQueue(view, { focusId, restore: true });
}

function handlePageLink(event, link) {
  if (link.tagName !== 'A') return true;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  event.preventDefault();
  return true;
}

function setStatusBadge(badge, status, labels = qaLabels) {
  badge.textContent = labels[status] ?? 'Not set';
  badge.dataset.status = status;
}

function renderDetailHeading(view, product) {
  const review = view === 'review';
  const heading = review ? reviewHeading : productHeading;
  const sku = select(review ? '#review-sku' : '#product-sku-summary');
  heading.textContent = displayName(product);
  sku.textContent = product.sku;
  sku.hidden = !product.sku;
  setStatusBadge(select(review ? '#review-badge' : '#product-badge'), product.qaStatus);
  const kind = select(review ? '#review-kind' : '#product-kind');
  kind.textContent = productKindLabels[product.productKind] ?? productKindLabels.single;
  kind.dataset.kind = product.productKind ?? 'single';
}

function renderReasons(list, reasons = []) {
  list.hidden = !reasons.length;
  list.replaceChildren(...reasons.map(reason => {
    const chip = document.createElement('li');
    chip.textContent = reworkReasons[reason];
    return chip;
  }));
}

function createChecklist(container, prefix, onChange) {
  return allSections.map(section => {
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
      const skip = row.querySelector('.skip-check');
      skip.hidden = !accountMode;
      skip.setAttribute('aria-label', 'Not applicable for ' + title);
      box.addEventListener('change', () => onChange('check', id, box, box.checked));
      skip.addEventListener('click', () => onChange('skip', id, skip, skip.getAttribute('aria-pressed') === 'false'));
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
      return { id, row, box, skip };
    });
    container.append(group);
    return { sectionId: section.id, group, rows, count: group.querySelector('.group-count') };
  });
}

const groupViews = createChecklist(groups, '', async (type, id, control, checked) => {
  const productId = state.activeId;
  control.disabled = true;
  try {
    await commit({ type, id: productId, item: id, checked });
    if (filter.checked && checked && productId === state.activeId) {
      const next = groups.querySelector('.group:not([hidden]) .check-row:not([hidden]) input:not(:disabled)');
      (next ?? filter).focus();
    }
  } catch (error) {
    renderChecklist();
    setSaveStatus(error.message, { error: true });
  } finally {
    control.disabled = false;
  }
});

const qaGroupViews = createChecklist(qaChecklist, 'qa-', (type, id, control, selected) => {
  const [chosen, alternative] = type === 'check' ? [qaDraft, qaSkipped] : [qaSkipped, qaDraft];
  if (selected) {
    chosen.add(id);
    alternative.delete(id);
  } else {
    chosen.delete(id);
  }
  renderQAChecklist();
});

function renderCheckGroups(views, product, qa, showUnchecked = false) {
  const activeSections = new Set(productSections(product).map(section => section.id));
  const checked = new Set(qa ? product.qaChecked : product.checked);
  const skipped = new Set(qa ? product.qaNotApplicable : product.notApplicable);
  for (const { sectionId, group, rows, count } of views) {
    let groupChecked = 0;
    let applicable = 0;
    for (const { id, row, box, skip } of rows) {
      const notApplicable = skipped.has(id);
      box.checked = checked.has(id);
      skip.setAttribute('aria-pressed', String(notApplicable));
      row.classList.toggle('checked', box.checked);
      row.classList.toggle('skipped', notApplicable);
      row.hidden = showUnchecked && (box.checked || notApplicable);
      applicable += Number(!notApplicable);
      groupChecked += Number(box.checked);
    }
    count.textContent = groupChecked + ' / ' + applicable;
    count.classList.toggle('done', groupChecked === applicable);
    group.hidden = !activeSections.has(sectionId) || (showUnchecked && groupChecked === applicable);
  }
}

// Keep unsaved component edits isolated from background workspace refreshes.
const componentDrafts = new Map();
let componentSaving = false;
const cloneComponents = values => (values ?? []).map(value => ({...value}));
const blankComponent = () => ({title:'',sku:'',quantity:1,added:false,unlisted:false});
function componentEditor(product) {
  if (!componentDrafts.has(product.id)) componentDrafts.set(product.id,{revision:product.qaRevision, rows:cloneComponents(product.bundleComponents), dirty:false});
  return componentDrafts.get(product.id);
}
function componentNode(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function componentMetrics(draft) {
  select('#bundle-count').textContent = draft.rows.length;
  select('#bundle-quantity').textContent = draft.rows.reduce((total,c)=>total+(Number.isInteger(c.quantity)?c.quantity:0),0);
  select('#bundle-complete').textContent = draft.rows.filter(componentReady).length + ' / ' + draft.rows.length;
  select('#bundle-save').disabled = componentSaving || !draft.dirty;
  select('#bundle-discard').disabled = componentSaving || !draft.dirty;
}
function renderBundleEditor(product, force = false) {
  const panel = select('#bundle-component-panel');
  panel.hidden = product?.productKind !== 'bundle';
  if (panel.hidden) return;
  let draft = componentEditor(product);
  if (!draft.dirty && draft.revision !== product.qaRevision) {
    componentDrafts.delete(product.id);draft=componentEditor(product);
  }
  const rows = select('#bundle-component-rows');
  const signature = product.id + ':' + draft.revision + ':' + JSON.stringify(draft.rows);
  // Avoid replacing an input while someone is typing, including during quiet refreshes.
  if (!force && (rows.dataset.signature === signature || (rows.dataset.product === product.id && draft.dirty))) {
    componentMetrics(draft);return;
  }
  rows.dataset.product=product.id;rows.dataset.signature=signature;
  select('#bundle-count-input').value = Math.max(1,draft.rows.length);
  select('#bundle-add').disabled = draft.rows.length >= bundleComponentLimit || componentSaving;
  const message = select('#bundle-save-feedback');
  if (!draft.dirty && !componentSaving) message.textContent='';
  const dirty = () => {draft.dirty=true;message.textContent='Unsaved component changes';componentMetrics(draft);};
  rows.replaceChildren(...draft.rows.map((component,index)=>{
    const card=componentNode('div',undefined,'bundle-component-row');
    const head=componentNode('div',undefined,'bundle-row-head');
    head.append(componentNode('strong','Component '+(index+1)));
    const remove=componentNode('button','Remove','button bundle-remove');remove.type='button';remove.disabled=componentSaving;
    remove.addEventListener('click',()=>{if(componentSaving)return;if((component.title||component.sku||component.added||component.unlisted)&&!confirm('Remove this component from the bundle checklist?'))return;draft.rows.splice(index,1);dirty();renderBundleEditor(product,true);});
    head.append(remove);card.append(head);
    const fields=componentNode('div',undefined,'bundle-component-fields');
    for(const [key,label,type,max] of [['title','Product title','text',160],['sku','Component SKU','text',120],['quantity','Quantity','number',9999]]) {
      const wrapper=componentNode('label',undefined,'bundle-field');wrapper.append(componentNode('span',label,'field-label'));
      const input=componentNode('input',undefined,'field-control');input.type=type;input.value=component[key];input.disabled=componentSaving;
      if(type==='number'){input.min='1';input.max=String(max);input.step='1';}else{input.maxLength=max;input.placeholder=key==='title'?'Enter product title':'Enter SKU';}
      input.addEventListener('input',()=>{component[key]=type==='number'?(input.value===''?0:Number(input.value)):input.value;dirty();});
      wrapper.append(input);fields.append(wrapper);
    }
    card.append(fields);
    const checks=componentNode('div',undefined,'bundle-component-checks');
    let unlistedBox;
    for(const [key,label] of [['added','Product added to Shopify'],['unlisted','Product marked as Unlisted in Shopify']]){
      const wrapper=componentNode('label');const box=componentNode('input');box.type='checkbox';box.checked=component[key];box.disabled=componentSaving||(key==='unlisted'&&!component.added);
      if(key==='unlisted')unlistedBox=box;
      box.addEventListener('change',()=>{component[key]=box.checked;if(key==='added'&&!box.checked){component.unlisted=false;unlistedBox.checked=false;}unlistedBox.disabled=!component.added||componentSaving;dirty();});
      wrapper.append(box,componentNode('span',label));checks.append(wrapper);
    }
    card.append(checks);return card;
  }));
  if(!draft.rows.length) rows.append(componentNode('p','No components yet. Add a component or set the number of component products.','bundle-hint'));
  componentMetrics(draft);
}
function resizeComponents(count) {
  const product=currentProduct();if(!product||product.productKind!=='bundle'||componentSaving)return;
  if(!Number.isInteger(count)||count<1||count>bundleComponentLimit){select('#bundle-save-feedback').textContent='Enter a whole number between 1 and '+bundleComponentLimit+'.';return;}
  const draft=componentEditor(product);
  if(count<draft.rows.length&&draft.rows.slice(count).some(c=>c.title||c.sku||c.added||c.unlisted)&&!confirm('Remove the extra component rows and their details?'))return;
  if(count===draft.rows.length)return;
  draft.rows=draft.rows.slice(0,count);
  while(draft.rows.length<count)draft.rows.push(blankComponent());
  draft.dirty=true;renderBundleEditor(product,true);select('#bundle-save-feedback').textContent='Unsaved component changes';
}
select('#bundle-add').addEventListener('click',()=>{const product=currentProduct();if(product?.productKind==='bundle')resizeComponents(componentEditor(product).rows.length+1);});
select('#bundle-set-count').addEventListener('click',()=>resizeComponents(Number(select('#bundle-count-input').value)));
select('#bundle-discard').addEventListener('click',()=>{const product=currentProduct();if(!product||componentSaving)return;componentDrafts.delete(product.id);renderBundleEditor(product,true);});
select('#bundle-save').addEventListener('click',async()=>{
  const product=currentProduct();if(!product||product.productKind!=='bundle'||componentSaving)return;
  const draft=componentEditor(product),message=select('#bundle-save-feedback');
  if(!draft.dirty)return;
  if(draft.rows.some(c=>!Number.isInteger(c.quantity)||c.quantity<1||c.quantity>9999)){message.textContent='Enter a quantity between 1 and 9,999 for each component.';return;}
  componentSaving=true;renderBundleEditor(product,true);message.textContent='Saving components…';
  try{
    await commit({type:'bundle-components',id:product.id,revision:draft.revision,components:cloneComponents(draft.rows)});
    componentDrafts.delete(product.id);
    if(currentProduct()?.id===product.id){componentSaving=false;renderBundleEditor(currentProduct(),true);message.textContent='Components saved.';}
  }catch(error){message.textContent=error.message;}
  finally{componentSaving=false;if(currentProduct()?.id===product.id){const feedback=message.textContent;renderBundleEditor(currentProduct(),true);message.textContent=feedback;}}
});
function renderBundleQa(product) {
  const panel=select('#bundle-qa-panel');panel.hidden=product?.productKind!=='bundle';if(panel.hidden)return;
  const rows=product.bundleComponents??[];
  select('#bundle-qa-count').textContent=rows.filter((c,i)=>componentReady(c)&&componentQaDraft[i]).length+' / '+rows.length+' verified';
  select('#bundle-qa-rows').replaceChildren(...rows.map((component,index)=>{
    const card=componentNode('div',undefined,'bundle-component-row');
    card.append(componentNode('strong','Component '+(index+1)+' · '+(component.title||'Title missing')));
    card.append(componentNode('p','SKU: '+(component.sku||'Not entered')+' · Quantity: '+component.quantity,'bundle-hint'));
    card.append(componentNode('p','Added to Shopify: '+(component.added?'Confirmed':'Not confirmed')+' · Unlisted: '+(component.unlisted?'Confirmed':'Not confirmed'),'bundle-hint'));
    const wrapper=componentNode('label',undefined,'bundle-verify');const box=componentNode('input');box.type='checkbox';box.checked=Boolean(componentQaDraft[index]&&componentReady(component));box.disabled=!componentReady(component);
    box.addEventListener('change',()=>{componentQaDraft[index]=box.checked;renderQAChecklist();const replacement=select('#bundle-qa-rows').querySelectorAll('input')[index];replacement?.focus({preventScroll:true});});
    wrapper.append(box,componentNode('span','I have independently verified this component'));card.append(wrapper);return card;
  }));
  if(!rows.length)select('#bundle-qa-rows').append(componentNode('p','No components have been saved. Ask the uploader to complete the bundle component checklist.','bundle-hint'));
}

function renderQAChecklist() {
  const product = { ...reviewing, qaChecked: qaDraft, qaNotApplicable: qaSkipped, componentQa: componentQaDraft };
  renderBundleQa(product);
  renderCheckGroups(qaGroupViews, product, true, qaFilterUnchecked.checked);
  const progress = checklistProgress(product, true);
  qaChecklistProgress.textContent = progressText(progress);
  updateProgress(reviewProgressTrack, progress);
  qaChecklistProgress.classList.toggle('done', progress.complete);
}

function progressText(progress, compact = false) {
  const percent = progress.complete ? 100 : Math.round(progress.checked / progress.applicable * 100);
  const count = compact ? progress.checked + '/' + progress.applicable :
    progress.checked + ' of ' + progress.applicable + ' checked';
  return percent + '% · ' + count;
}

function updateProgress(track, progress) {
  track.max = Math.max(progress.applicable, 1);
  track.value = progress.complete ? track.max : progress.checked;
}

function renderChecklist() {
  const product = currentProduct();
  if (!product) return;
  const showUnchecked = filter.checked;
  renderCheckGroups(groupViews, product, false, showUnchecked);
  const progress = checklistProgress(product);
  progressNumber.textContent = progressText(progress);
  missingHeading.textContent = progress.complete ? 'Checklist complete' : 'What’s missing';
  missingItems.hidden = progress.complete;
  missingItems.replaceChildren(...progress.missing.map(([, label]) => {
    const item = document.createElement('li');
    item.textContent = label;
    return item;
  }));
  uploadComplete.hidden = !progress.complete;
  updateProgress(progressTrack, progress);
  completeMessage.hidden = !showUnchecked || !progress.complete;
}

function renderHistory(container, product) {
  container.hidden = !accountMode || !product.qaHistory.length;
  const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  container.querySelector('ol').replaceChildren(...[...product.qaHistory].reverse().map(entry => {
    const item = document.createElement('li');
    const summary = document.createElement('strong');
    const decision = qaHistoryLabel(entry);
    const person = teamLabels[entry.actor];
    const time = entry.at ? formatter.format(entry.at) : 'Earlier review';
    summary.textContent = [decision, person, time].filter(Boolean).join(' · ');
    item.append(summary);
    if (entry.reasons?.length) {
      const tags = document.createElement('ul');
      tags.className = 'reason-tags';
      renderReasons(tags, entry.reasons);
      item.append(tags);
    }
    if (entry.comment) {
      const comment = document.createElement('span');
      comment.textContent = entry.comment;
      item.append(comment);
    }
    return item;
  }));
}

function renderActiveProduct({ preserveName = false } = {}) {
  const product = currentProduct();
  if (!product) return;
  if (showingProduct) renderDetailHeading('product', product);
  if (!preserveName || document.activeElement !== nameInput) nameInput.value = product.name;
  shopifyStatusSelect.value = product.shopifyStatus;
  uploaderSelect.value = product.uploader;
  storeSelect.value = product.store;
  if (accountMode) {
    if (document.activeElement !== skuInput || !preserveName) skuInput.value = product.sku;
    if (document.activeElement !== shopifyUrlInput || !preserveName) shopifyUrlInput.value = product.shopifyUrl;
    templateSelect.value = product.template;
    assignQaSelect.value = product.qaAssignee;
    shopifyListing.hidden = !product.shopifyUrl;
    if (product.shopifyUrl) {
      shopifyListing.href = product.shopifyUrl;
      shopifyListing.title = product.shopifyUrl;
      shopifyUrlInput.title = product.shopifyUrl;
    } else {
      shopifyListing.removeAttribute('href');
      shopifyListing.removeAttribute('title');
      shopifyUrlInput.removeAttribute('title');
    }
    resubmit.hidden = product.qaStatus !== 'rework' ||
      (workspaceViewer?.role !== 'admin' && !isProductUploader(product, workspaceViewer, teamLabels));
    responseDraft.hidden = resubmit.hidden;
    reviewFromProduct.hidden = !product.name.trim();
    select('#resubmit-draft-fields').hidden = resubmit.hidden;
    select('#product-rework').hidden = product.qaStatus !== 'rework';
    select('#published-rework-note').textContent = product.qaComment;
    renderReasons(select('#published-rework-tags'), product.qaReasons);
    renderHistory(select('#product-qa-history'), product);
  }
  renderBundleEditor(product);
  renderChecklist();
  const submitUpload = select('#submit-upload-qa');
  submitUpload.hidden = product.qaStatus !== 'pending-upload';
  submitUpload.disabled = !product.name.trim() || !checklistProgress(product).complete;
}


function sidebarElement(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function navigateSidebarQueue(view, apply) {
  if (!productAccess() || !teamGate.hidden || (accountMode && !workspaceReady)) return;
  if (view === 'qa') {
    qaAdvancedFilters.reset(); qaScope.value = 'all'; qaSearch.value = ''; qaFilter = 'all';
  } else {
    uploadFilters.reset(); uploadQaFilter.open = false;
  }
  apply?.();
  writeRoute(view); showQueue(view);
}
function renderContextSidebar() {
  const shortcuts = select('#sidebar-shortcuts');
  const productNav = select('#sidebar-products');
  const marketingNav = select('#sidebar-marketing');
  const signedIn = accountMode && Boolean(workspaceViewer) && teamGate.hidden;
  const view = activeView;
  const available = !accountMode || signedIn;
  const checklist = available && view === 'checklist' && productAccess();
  const qa = available && view === 'qa' && productAccess();
  const dashboard = signedIn && view === 'dashboard';
  const marketing = signedIn && view === 'marketing' && marketingAccess();
  const faq = signedIn && view === 'faq';
  select('.sidebar').hidden = false;
  productNav.hidden = !checklist;
  marketingNav.hidden = !marketing;
  shortcuts.hidden = !(checklist || qa || dashboard || faq);
  select('#sidebar-product-search').hidden = !accountMode;
  select('.brand-context').textContent = !accountMode ? 'Shopify checklist' : ({dashboard:'Daily overview',checklist:'Product checklist',qa:'Quality assurance',marketing:'Marketing & Paid Ads',faq:'Help centre'})[view] ?? 'Team workspace';
  if (marketing || shortcuts.hidden) return;
  if (checklist && !accountMode) { shortcuts.hidden=true; return; }
  const named = state.products.filter(p => p.name.trim());
  const canCount = !sharedWorkspace() || workspaceReady;
  const count = n => canCount ? n : null;
  const sections = [];
  const controls = [];
  const group = (label, entries) => sections.push({label,entries});
  const item = (key,label,value,selected,action) => {controls.push(action);return {key,label,value,selected,actionIndex:controls.length-1};};
  if (faq) {
    group('Help centre', [...document.querySelectorAll('[data-faq-filter]')].map(button =>
      item('faq-'+button.dataset.faqFilter,button.textContent,null,button.getAttribute('aria-pressed')==='true',()=>{
        button.click();select('#faq-heading').scrollIntoView({block:'start'});
      })));
  } else if (dashboard) {
    const v=workspaceViewer;
    const assigned=named.filter(p=>p.qaAssignee===v.id);
    const mine=named.filter(p=>isProductUploader(p,v,teamLabels));
    const jump = id => () => {const target=select('#'+id);if(target){target.scrollIntoView({block:'start'});target.focus({preventScroll:true});}};
    group('Daily workspace',[
      item('overview','Overview',null,false,jump('dashboard-heading')),
      item('attention','Needs your attention',count(assigned.filter(p=>p.qaStatus==='pending').length+mine.filter(p=>p.qaStatus==='rework').length+mine.filter(p=>!checklistProgress(p).complete).length),false,jump('dashboard-attention')),
      item('assignments','My QA assignments',count(assigned.length),false,jump('dashboard-assignments')),
      item('statuses','All product statuses',count(named.length),false,jump('dashboard-statuses')),
      item('marketing','Marketing briefing',dashboardSidebarCounts?.due??null,false,jump('dashboard-marketing')),
      item('changelogs','Recent changelogs',null,false,jump('dashboard-changelogs')),
      item('notifications','Unread notifications',dashboardSidebarCounts?.unread??null,false,jump('dashboard-notifications'))
    ]);
    group('Quick actions',[
      ...(productAccess()?[item('my-queue','Open my QA queue',null,false,()=>navigateSidebarQueue('qa',()=>{qaFilter='my-queue';}))]:[]),
      ...(marketingAccess()?[item('marketing-workspace','Open marketing workspace',null,false,()=>{writeRoute('marketing');showQueue('marketing');})]:[]),
      item('profile','My profile',null,false,()=>select('#open-profile').click()),
      item('directory','Team directory',null,false,()=>select('#open-directory').click())
    ]);
  } else if (qa) {
    const scope=qaScope.value;
    const advancedClear=Object.values(Object.fromEntries(new FormData(qaAdvancedFilters))).every(value=>value==='all')&&!qaSearch.value.trim();
    const qaChoice=(key,label,n,filter='all',person='all')=>item(key,label,count(n),!showingReview&&advancedClear&&qaFilter===filter&&scope===person,()=>navigateSidebarQueue('qa',()=>{qaFilter=filter;qaScope.value=person;}));
    group('QA queues',[
      ...(signedIn?[
        qaChoice('my-queue','My queue',named.filter(p=>isAssignedToMe(p)||isMyRework(p)).length,'my-queue'),
        qaChoice('assigned','Pending my QA',named.filter(isAssignedToMe).length,'all','my-assigned'),
        qaChoice('my-rework','My rework',named.filter(isMyRework).length,'all','my-rework')
      ]:[]),
      qaChoice('all','All products',named.length)
    ]);
    group('Review status',Object.entries(qaLabels).map(([key,label])=>qaChoice(key,label,named.filter(p=>p.qaStatus===key).length,key)));
    if(signedIn)group('Assignment',[
      item('unassigned','Unassigned QA',count(named.filter(p=>!p.qaAssignee&&p.qaStatus==='pending').length),!showingReview&&qaFilter==='pending'&&qaAdvancedFilters.elements.namedItem('assignee').value==='',()=>navigateSidebarQueue('qa',()=>{qaFilter='pending';qaAdvancedFilters.elements.namedItem('assignee').value='';}))
    ]);
  } else if (checklist && accountMode) {
    const field = key => uploadFilters.elements.namedItem(key);
    const uploadChoice=(key,label,n,filter,value)=>item(key,label,count(n),!showingProduct&&!uploadSearch.value.trim()&&uploadQaChecks.every(c=>c.checked)&&['progress','store','shopifyStatus','uploader'].every(k=>field(k).value===(k===filter?value:'all')),()=>navigateSidebarQueue('checklist',()=>{if(filter)field(filter).value=value;}));
    group('Upload overview',[
      uploadChoice('all','All products',state.products.length),
      uploadChoice('incomplete','Incomplete checklists',state.products.filter(p=>!checklistProgress(p).complete).length,'progress','incomplete'),
      uploadChoice('complete','Completed checklists',state.products.filter(p=>checklistProgress(p).complete).length,'progress','complete')
    ]);
    group('Stores',Object.entries(storeLabels).map(([key,label])=>uploadChoice('store-'+key,label,state.products.filter(p=>p.store===key).length,'store',key)));
  }
  const signature=JSON.stringify([view,sections]);
  if(signature===sidebarSignature)return;
  sidebarSignature=signature;
  const focused=document.activeElement?.dataset?.sidebarKey;
  shortcuts.replaceChildren(...sections.map(({label,entries})=>{
    const section=sidebarElement('section',null,'sidebar-group');
    section.append(sidebarElement('h2',label,'sidebar-group-title'));
    for(const entry of entries){
      const control=sidebarElement('button',null,'sidebar-shortcut');
      control.type='button';control.dataset.sidebarKey=entry.key;
      if(entry.selected)control.setAttribute('aria-current','true');
      control.append(sidebarElement('span',entry.label,'sidebar-shortcut-label'));
      if(entry.value!==null)control.append(sidebarElement('span',String(entry.value),'sidebar-count'));
      control.addEventListener('click',controls[entry.actionIndex]);section.append(control);
    }
    return section;
  }));
  if(focused)[...shortcuts.querySelectorAll('button')].find(b=>b.dataset.sidebarKey===focused)?.focus({preventScroll:true});
}

function animateWorkspaceEntry(view) {
  const page = [select('#dashboard-view'), select('#checklist-view'), qaView, select('#marketing-view'), select('#faq-view'), productPage, reviewPage].find(node=>node && !node.hidden);
  if (!page || !teamGate.hidden) {
    cancelEntrance(motionSurfaces);motionSurfaces=[];lastMotionPage='';lastMotionTab='';return;
  }
  const key=page.id+':'+(page===productPage?state.activeId:page===reviewPage?reviewing?.id:'');
  if (key!==lastMotionPage) {
    cancelEntrance(motionSurfaces);
    lastMotionPage=key;
    const selectors={
      'dashboard-view':['.page-heading'],
      'checklist-view':['.page-heading','.upload-filters'],
      'qa-view':['.page-heading','.qa-filter-bar','.qa-table-top'],
      'marketing-view':['.page-heading','.mk-section-heading','.mk-toolbar'],
      'faq-view':['.faq-hero','.faq-toolbar'],
      'product-page':['.detail-header','.progress-card'],
      'review-page':['.detail-header','.review-information']
    };
    motionSurfaces=(selectors[page.id]??[]).map(selector=>page.querySelector(selector)).filter(Boolean);
    animateEntrance(motionSurfaces,{duration:260,distance:9,stagger:0,limit:3,opacity:.58});
  }
  if (view!==lastMotionTab || !tabIndicator?.isConnected) {
    lastMotionTab=view;
    const selected=[...viewButtons].find(button=>button.dataset.view===view&&!button.hidden);
    if(selected){
      if(!tabIndicator){
        tabIndicator=document.createElement('span');tabIndicator.className='sr-tab-indicator';tabIndicator.setAttribute('aria-hidden','true');
        select('.view-switch').classList.add('has-sliding-indicator');
      }
      tabIndicator.hidden=false;
      moveTabIndicator(selected,tabIndicator);
    } else if(tabIndicator) tabIndicator.hidden=true;
    // Move the small visible menu as one group instead of animating every row.
    const group=view==='marketing'?select('#sidebar-marketing .mk-nav-group'):select('#sidebar-shortcuts .sidebar-group');
    animateEntrance([group],{duration:260,distance:-7,stagger:0,limit:1,opacity:.58,axis:'X'});
    if(group)motionSurfaces.push(group);
  }
}

function showView(view, productDetail = false) {
  view = allowedView(view);
  const previousView = activeView;
  if (previousView !== view) {
    closeCompactSidebar();
    if (previousView === 'qa') { bulkQaSelected.clear(); bulkQaMessage(bulkFeedback); }
  }
  activeView = view;
  const canView = teamGate.hidden && (!accountMode || productAccess());
  const marketingVisible = teamGate.hidden && view === 'marketing' && marketingAccess();
  const dashboardVisible = teamGate.hidden && view === 'dashboard' && accountMode && Boolean(workspaceViewer);
  const faqVisible = teamGate.hidden && view === 'faq' && accountMode && Boolean(workspaceViewer);
  select('#faq-view').hidden = !faqVisible;
  const dashboardPage = select('#dashboard-view');
  const enteringDashboard = dashboardVisible && dashboardPage.hidden;
  select('#marketing-view').hidden = !marketingVisible;
  dashboardPage.hidden = !dashboardVisible;
  select('.layout').classList.remove('marketing-page');
  if (accountMode) newButton.hidden = marketingVisible || dashboardVisible || faqVisible || !productAccess();
  if (marketingVisible && (previousView !== view || !marketingWorkspace?.loaded())) marketingWorkspace?.load();
  if (dashboardVisible) {
    if (enteringDashboard) dashboardWorkspace?.enter();
    dashboardWorkspace?.render();
    dashboardWorkspace?.load();
  }
  showingProduct = canView && view === 'checklist' && productDetail && Boolean(currentProduct());
  showingReview = canView && view === 'qa' && productDetail && Boolean(reviewing);
  select('#checklist-view').hidden = !canView || view !== 'checklist' || showingProduct;
  qaView.hidden = !canView || view !== 'qa' || showingReview;
  productPage.hidden = !showingProduct;
  reviewPage.hidden = !showingReview;
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
  if (showingProduct) {
    allProductsButton.href = pageUrl('checklist');
    renderActiveProduct();
  }
  if (showingReview) reviewClose.href = pageUrl('qa');
  renderProductList();
  if (!showingProduct && !showingReview && canView) {
    if (view === 'qa') renderQA();
    else if (view === 'checklist') renderUploadTable();
  }
  renderContextSidebar();
  animateWorkspaceEntry(view);
}

function matchesProduct(product, query) {
  return displayName(product).toLocaleLowerCase().includes(query) || product.sku.toLocaleLowerCase().includes(query);
}

function showRowSku(row, product) {
  const sku = row.querySelector('.row-sku');
  sku.hidden = !product.sku;
  sku.textContent = product.sku;
  sku.title = product.sku;
  const kind = row.querySelector('.row-product-kind');
  if (kind) { kind.textContent = productKindLabels[product.productKind] ?? productKindLabels.single; kind.dataset.kind = product.productKind ?? 'single'; }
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
    matchesProduct(product, query) &&
    (store === 'all' || product.store === store) &&
    (shopifyStatus === 'all' || product.shopifyStatus === shopifyStatus) &&
    (uploader === 'all' || product.uploader === uploader) &&
    selectedQaStatuses.includes(product.qaStatus) &&
    (progress === 'all' || (checklistProgress(product).complete ? 'complete' : 'incomplete') === progress)
  );
  const rows = matchingProducts.map(product => {
    const row = template.content.firstElementChild.cloneNode(true);
    const name = displayName(product);
    const productLink = row.querySelector('.product-name-link');
    productLink.textContent = name;
    productLink.title = name;
    showRowSku(row, product);
    productLink.dataset.id = product.id;
    productLink.href = pageUrl('checklist', product.id);
    setStatusBadge(row.querySelector('.upload-shopify .shopify-badge'), product.shopifyStatus, shopifyLabels);
    row.querySelector('.upload-uploader').textContent = teamLabels[product.uploader] ?? 'Unassigned';
    const progress = checklistProgress(product);
    const missing = progress.missing.map(([, title]) => title);
    row.querySelector('.upload-progress-count').textContent = progressText(progress, true);
    const track = row.querySelector('progress');
    updateProgress(track, progress);
    track.setAttribute('aria-label', 'Upload progress for ' + name);
    const missingCell = row.querySelector('.upload-missing');
    const preview = missingCell.querySelector('.queue-preview');
    preview.textContent = missing.length ? missing.slice(0, 2).join(', ') : 'Completed';
    if (missing.length) {
      preview.title = missing.join(', ');
      if (missing.length > 2) {
        const more = document.createElement('span');
        more.className = 'upload-missing-more';
        more.textContent = '+' + (missing.length - 2) + ' more';
        more.title = missing.join(', ');
        preview.append(more);
      }
    }
    missingCell.classList.toggle('complete', !missing.length);
    setStatusBadge(row.querySelector('.qa-badge'), product.qaStatus);
    if (product.qaStatus === 'rework') {
      const info = infoButtonTemplate.content.firstElementChild.cloneNode(true);
      info.dataset.id = product.id;
      info.dataset.action = 'rework';
      info.setAttribute('aria-label', 'View rework notes for ' + name);
      row.querySelector('.upload-qa-controls').append(info);
    }
    row.querySelector('.upload-qa-checked-by').textContent = product.qaStatus === 'pending-upload'
      ? 'Waiting for upload' : product.qaStatus === 'pending'
      ? 'Waiting for a member to review'
      : teamLabels[product.qaCheckedBy] ?? 'Not set';
    return row;
  });
  uploadRows.replaceChildren(...rows);
  uploadTable.hidden = !rows.length;
  // Clear an old horizontal offset when filters change the visible records.
  const uploadScroll = uploadTable.closest('.queue-scroll');
  if (uploadScroll && uploadScroll.scrollWidth <= uploadScroll.clientWidth + 1) uploadScroll.scrollLeft = 0;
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
  if (activeView === 'checklist') renderContextSidebar();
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

function isAssignedToMe(product) {
  return Boolean(workspaceViewer && product.qaStatus === 'pending' && product.qaAssignee === workspaceViewer.id);
}

function isMyRework(product) {
  return product.qaStatus === 'rework' && isProductUploader(product, workspaceViewer, teamLabels);
}

function matchesQaPerson(product, scope) {
  if (scope === 'all') return true;
  if (scope === 'my-assigned') return isAssignedToMe(product);
  if (scope === 'my-rework') return isMyRework(product);
  if (scope === 'my-uploads') return isProductUploader(product, workspaceViewer, teamLabels);
  if (scope === 'my-reviews') {
    const viewerId = workspaceViewer?.id;
    return [product.qaReviewer, product.qaCheckedBy].includes(viewerId) ||
      product.qaHistory.some(entry => ['review', 'notes'].includes(entry.type) && entry.actor === viewerId);
  }
  return product.uploader === scope;
}

// Bulk selection is restricted to pending QA rows in the current filtered view.
const bulkQaLimit = 500;
const bulkQaSelected = new Set();
let bulkQaVisible = [], bulkQaMembers = [], bulkQaBusy = false;
const bulkBar = select('#qa-bulk-bar');
const bulkAll = select('#qa-bulk-all');
const bulkCount = select('#qa-bulk-count');
const bulkClear = select('#qa-bulk-clear');
const bulkOpen = select('#qa-bulk-open');
const bulkDialog = select('#qa-bulk-dialog');
const bulkForm = select('#qa-bulk-form');
const bulkAssignee = select('#qa-bulk-assignee');
const bulkReplace = select('#qa-bulk-replace');
const bulkSubmit = select('#qa-bulk-submit');
const bulkCancel = select('#qa-bulk-cancel');
const bulkError = select('#qa-bulk-error');
const bulkFeedback = select('#qa-bulk-feedback');
function bulkQaAllowed() {
  return accountMode && workspaceReady && productAccess() && Boolean(workspaceViewer);
}
function bulkQaMessage(element, value = '') {
  element.textContent = value;
  element.hidden = !value;
}
function bulkQaSync() {
  const allowed = bulkQaAllowed();
  bulkBar.hidden = !allowed;
  const eligible = new Set(bulkQaVisible.map(product => product.id));
  for (const id of bulkQaSelected) if (!eligible.has(id) || !allowed) bulkQaSelected.delete(id);
  const count = bulkQaSelected.size;
  bulkCount.textContent = count + ' selected · up to ' + bulkQaLimit + ' per batch';
  bulkAll.checked = Boolean(bulkQaVisible.length) && count === bulkQaVisible.length;
  bulkAll.indeterminate = count > 0 && !bulkAll.checked;
  bulkAll.disabled = bulkQaBusy || !bulkQaVisible.length;
  bulkClear.disabled = bulkQaBusy || !count;
  bulkOpen.disabled = bulkQaBusy || !count || !bulkQaMembers.length;
  for (const box of qaRows.querySelectorAll('.qa-bulk-checkbox')) {
    box.checked = bulkQaSelected.has(box.dataset.id);
    box.disabled = bulkQaBusy || (!box.checked && count >= bulkQaLimit);
    box.closest('tr').classList.toggle('qa-bulk-selected', box.checked);
  }
}
function bulkQaSetVisible(products) {
  bulkQaVisible = products.filter(product => product.qaStatus === 'pending');
  const visibleIds = new Set(bulkQaVisible.map(product => product.id));
  for (const id of bulkQaSelected) if (!visibleIds.has(id)) bulkQaSelected.delete(id);
}
function bulkQaSetMembers(accounts = []) {
  bulkQaMembers = accounts.filter(member => member.active &&
    (member.role === 'admin' || (member.roles ?? [member.role]).includes('product-manager')));
  const chosen = bulkAssignee.value;
  bulkAssignee.replaceChildren(new Option('Choose a QA reviewer', ''), ...bulkQaMembers.map(member => new Option(member.name, member.id)));
  bulkAssignee.value = bulkQaMembers.some(member => member.id === chosen) ? chosen : '';
  bulkQaSync();
}
function bulkQaSetBusy(value) {
  bulkQaBusy = value;
  bulkSubmit.disabled = bulkCancel.disabled = bulkAssignee.disabled = bulkReplace.disabled = value;
  bulkSubmit.textContent = value ? 'Assigning…' : 'Confirm assignment';
  bulkQaSync();
}
bulkAll.addEventListener('change', () => {
  if (!bulkQaAllowed() || bulkQaBusy) return;
  bulkQaSelected.clear();
  if (bulkAll.checked) for (const product of bulkQaVisible.slice(0, bulkQaLimit)) bulkQaSelected.add(product.id);
  bulkQaMessage(bulkFeedback, bulkQaVisible.length > bulkQaLimit && bulkAll.checked ? 'First 500 pending products selected. Use filters to assign the rest.' : '');
  bulkQaSync();
});
bulkClear.addEventListener('click', () => { if (!bulkQaBusy) { bulkQaSelected.clear(); bulkQaMessage(bulkFeedback); bulkQaSync(); } });
qaRows.addEventListener('change', event => {
  const box = event.target.closest('.qa-bulk-checkbox');
  if (!box || !bulkQaAllowed() || bulkQaBusy) return;
  if (box.checked && bulkQaSelected.size < bulkQaLimit && bulkQaVisible.some(product => product.id === box.dataset.id)) bulkQaSelected.add(box.dataset.id);
  else if (!box.checked) bulkQaSelected.delete(box.dataset.id);
  bulkQaMessage(bulkFeedback);
  bulkQaSync();
});
bulkOpen.addEventListener('click', () => {
  if (!bulkQaAllowed() || bulkQaBusy || !bulkQaSelected.size || !bulkQaMembers.length) return;
  const products = bulkQaVisible.filter(product => bulkQaSelected.has(product.id));
  select('#qa-bulk-dialog-count').textContent = products.length + ' pending product' + (products.length === 1 ? '' : 's') + ' selected';
  const existing = products.filter(product => product.qaAssignee).length;
  select('#qa-bulk-existing').textContent = existing + ' already assigned. Existing assignments are protected unless you choose to replace them.';
  bulkAssignee.value = '';
  bulkReplace.checked = false;
  bulkQaMessage(bulkError);
  bulkDialog.showModal();
  bulkAssignee.focus();
});
bulkCancel.addEventListener('click', () => { if (!bulkQaBusy) bulkDialog.close(); });
bulkDialog.addEventListener('cancel', event => { if (bulkQaBusy) event.preventDefault(); });
bulkForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!bulkQaAllowed() || bulkQaBusy || !bulkDialog.open) return;
  const ids = bulkQaVisible.filter(product => bulkQaSelected.has(product.id)).map(product => product.id);
  if (!ids.length || !bulkQaMembers.some(member => member.id === bulkAssignee.value)) {
    bulkQaMessage(bulkError, 'Choose pending products and an active QA reviewer.');
    return;
  }
  const assignee = bulkAssignee.value;
  const reviewer = bulkQaMembers.find(member => member.id === assignee).name;
  bulkQaSetBusy(true);
  bulkQaMessage(bulkError);
  try {
    const result = await commit({ ids, assignee, replaceExisting: bulkReplace.checked }, undefined, '/api/workspace/bulk-qa', 'POST');
    bulkQaSelected.clear();
    bulkDialog.close();
    bulkQaMessage(bulkFeedback, result.assigned + ' product' + (result.assigned === 1 ? '' : 's') + ' assigned to ' + reviewer + '. ' + result.skipped + ' skipped (already assigned, no longer pending, or unavailable).');
  } catch (error) {
    bulkQaMessage(bulkError, error.message);
    setSaveStatus(error.message, { error: true });
  } finally { bulkQaSetBusy(false); }
});

function renderQA() {
  const named = state.products.filter(product => product.name.trim());
  const scope = qaScope.value;
  const query = qaSearch.value.trim().toLocaleLowerCase();
  const values = Object.fromEntries(new FormData(qaAdvancedFilters));
  const { store, shopifyStatus, qaStatus, assignee, reviewer, progress } = values;
  const advancedCount = Object.values(values).filter(value => value !== 'all').length;
  const hasFilters = Boolean(query || advancedCount || scope !== 'all');
  const matched = named.filter(product =>
    matchesProduct(product, query) && matchesQaPerson(product, scope) &&
    (store === 'all' || product.store === store) &&
    (shopifyStatus === 'all' || product.shopifyStatus === shopifyStatus) &&
    (qaStatus === 'all' || product.qaStatus === qaStatus) &&
    (assignee === 'all' || product.qaAssignee === assignee) &&
    (reviewer === 'all' || (reviewer
      ? product.qaReviewer === reviewer || product.qaCheckedBy === reviewer
      : !product.qaReviewer && !product.qaCheckedBy)) &&
    (progress === 'all' || checklistProgress(product, true).complete === (progress === 'complete'))
  );
  const myQueue = matched.filter(product => isAssignedToMe(product) || isMyRework(product));
  const counts = { all: matched.length, 'my-queue': myQueue.length, ...Object.fromEntries(Object.keys(qaLabels).map(status=>[status,0])) };
  for (const product of matched) counts[product.qaStatus] += 1;
  for (const button of qaFilters.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === qaFilter));
    button.querySelector('span').textContent = counts[button.dataset.filter];
  }

  const visible = qaFilter === 'my-queue' ? myQueue : matched.filter(product => qaFilter === 'all' || product.qaStatus === qaFilter);
  bulkQaSetVisible(visible);
  const loading = sharedWorkspace() && !workspaceReady;
  qaAdvancedCount.textContent = advancedCount || '';
  qaAdvancedCount.hidden = advancedCount === 0;
  clearQaFilters.disabled = !hasFilters;
  qaResultCount.textContent = loading ? '' : visible.length + (visible.length === 1 ? ' product' : ' products');
  if (activeView === 'qa') renderContextSidebar();
  const focused = qaRows.contains(document.activeElement) ? document.activeElement : null;
  const template = select('#qa-row-template');
  const qaDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const qaTimeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
  qaRows.replaceChildren(...visible.map(product => {
    const row = template.content.firstElementChild.cloneNode(true);
    const productLink = row.querySelector('.product-name-link');
    productLink.textContent = displayName(product);
    productLink.title = productLink.textContent;
    showRowSku(row, product);
    productLink.dataset.id = product.id;
    productLink.dataset.action = 'inspect';
    productLink.href = pageUrl('qa', product.id);
    const box = row.querySelector('.qa-bulk-checkbox');
    box.hidden = !bulkQaAllowed() || product.qaStatus !== 'pending';
    box.dataset.id = product.id;
    box.dataset.action = 'bulk-select';
    box.setAttribute('aria-label', 'Select ' + displayName(product) + ' for bulk QA assignment');
    row.querySelector('.qa-uploader').textContent = teamLabels[product.uploader] ?? '—';
    const reviewedBy = teamLabels[product.qaReviewer];
    const checkedBy = teamLabels[product.qaCheckedBy];
    const checkedByDetail = row.querySelector('.qa-checked-by');
    const assigned = teamLabels[product.qaAssignee];
    const assignment = row.querySelector('.qa-assigned-to');
    assignment.hidden = !assigned;
    assignment.textContent = assigned ? 'Assigned to ' + assigned : '';
    row.querySelector('.qa-reviewed-by').textContent = reviewedBy ?? (checkedBy || assigned ? '' : '—');
    checkedByDetail.hidden = !checkedBy || checkedBy === reviewedBy;
    if (checkedBy) checkedByDetail.textContent = 'Checked by ' + checkedBy;
    setStatusBadge(row.querySelector('.qa-shopify'), product.shopifyStatus, shopifyLabels);
    const uploadProgress = checklistProgress(product);
    const qaProgress = checklistProgress(product, true);
    row.querySelector('.upload-count').textContent = 'Upload ' + progressText(uploadProgress, true);
    row.querySelector('.review-count').textContent = 'QA ' + progressText(qaProgress, true);
    setStatusBadge(row.querySelector('.qa-badge'), product.qaStatus);
    const lastQaUpdate = (product.qaHistory ?? []).reduce((latest, entry) =>
      Number.isSafeInteger(entry.at) && entry.at > latest && entry.at <= 8.64e15 ? entry.at : latest, 0);
    const updateTime = row.querySelector('.qa-last-update time');
    updateTime.hidden = !lastQaUpdate;
    row.querySelector('.qa-update-empty').hidden = Boolean(lastQaUpdate);
    if (lastQaUpdate) {
      updateTime.dateTime = new Date(lastQaUpdate).toISOString();
      updateTime.querySelector('.qa-update-date').textContent = qaDateFormat.format(lastQaUpdate);
      updateTime.querySelector('.qa-update-time').textContent = qaTimeFormat.format(lastQaUpdate);
      updateTime.title = 'Latest saved QA activity · ' + new Intl.DateTimeFormat(undefined, {
        dateStyle: 'full', timeStyle: 'long'
      }).format(lastQaUpdate);
    }
    const preview = row.querySelector('.note-preview');
    const summary = product.qaComment || (product.qaReasons ?? []).map(reason => reworkReasons[reason]).join(', ');
    preview.textContent = summary;
    preview.title = summary;
    preview.hidden = !summary;
    preview.dataset.id = product.id;
    preview.dataset.action = 'rework';
    preview.setAttribute('aria-label', 'View rework notes for ' + displayName(product));
    row.querySelector('.qa-note-empty').hidden = Boolean(summary);
    const review = row.querySelector('.qa-review button');
    review.setAttribute('aria-label', 'Review ' + displayName(product));
    review.dataset.id = product.id;
    review.dataset.action = 'review';
    return row;
  }));
  bulkQaSync();
  qaTable.hidden = !visible.length;
  qaEmpty.hidden = Boolean(visible.length);
  if (!visible.length) {
    qaEmpty.textContent = loading
      ? 'Refresh the workspace to load its products.'
      : qaFilter === 'my-queue' && !hasFilters
        ? 'Your queue is empty. Products assigned to you for QA and your uploads needing rework appear here.'
        : named.length
          ? 'No products match these filters.'
          : 'Add a product and enter its name to start a QA review.';
  }
  if (focused) {
    const replacement = [...qaRows.querySelectorAll('[data-id]')].find(button =>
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
  if ((showingProduct && !products.some(product => product.id === previousId)) ||
    (showingReview && !products.some(product => product.id === reviewing?.id))) {
    writeRoute(activeView, null, true);
    showQueue(activeView, { restore: true });
  } else if (!showingProduct && !showingReview) {
    if (activeView === 'qa') renderQA();
    else if (activeView === 'checklist') renderUploadTable();
    else if (activeView === 'marketing') marketingWorkspace?.render();
    else if (activeView === 'dashboard') dashboardWorkspace?.render();
  }
  renderContextSidebar();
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
  myQueueTab.hidden = !accountMode || !workspaceViewer;
  if (myQueueTab.hidden && qaFilter === 'my-queue') qaFilter = 'all';
  for (const option of qaScope.querySelectorAll('option[value^="my-"]')) {
    const accountScope = ['my-assigned', 'my-rework'].includes(option.value);
    option.disabled = option.hidden = !workspaceViewer || (accountScope && !accountMode);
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
  showView(activeView);
  if (shareDialog.open) shareDialog.close();
  if (uploadReworkDialog.open) uploadReworkDialog.close();
  replaceProducts([], null);
  saveStatus.hidden = true;
  return true;
}

function workspaceStatus() {
  if (accountMode) return '';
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
    const labelsChanged = accountMode && addAccountLabels(accounts);
    if (accountMode) {
      bulkQaSetMembers(accounts);
      for (const field of [assignQaSelect, reviewAssignee]) {
        const selected = field.value;
        field.replaceChildren(new Option('Unassigned', ''), ...accounts.map(member => {
          const option = new Option(member.name + (member.active ? '' : ' (inactive)'), member.id);
          option.disabled = !member.active;
          return option;
        }));
        field.value = selected;
      }
      csvImportButton.disabled = false;
      csvExportButton.disabled = false;
    }
    const firstLoad = !workspaceReady;
    const changed = firstLoad || labelsChanged || workspaceViewer?.id !== viewer?.id ||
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
    if (!quiet || changed) setSaveStatus(workspaceStatus());
    if (firstLoad || wasGated) restoreRoute();
    else if (activeView === 'dashboard') { dashboardWorkspace?.render(); dashboardWorkspace?.load(); }
  } catch (error) {
    if (sequence === refreshSequence && !showAccessGate(error) && !quiet) {
      setSaveStatus(error.message, { error: true });
    }
  } finally {
    if (!quiet) refreshButton.disabled = false;
  }
}

async function commit(action, activeId, path = '/api/workspace', method = 'PATCH') {
  if (!sharedWorkspace()) {
    let products;
    if (action.type === 'add') products = [newProduct(action.id, action.productKind ?? 'single'), ...state.products];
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
      const response = await workspaceRequest(workspaceToken, method, action, path);
      replaceProducts(response.products, activeId);
      if (pendingChanges === 1) setSaveStatus(workspaceStatus());
      return response;
    } catch (error) {
      showAccessGate(error);
      throw error;
    }
  });
  updateQueue = task.catch(() => {});
  try {
    return await task;
  } finally {
    pendingChanges -= 1;
  }
}

for (const button of viewButtons) {
  button.addEventListener('click', () => {
    if (button.hidden) return;
    rememberQueuePosition();
    writeRoute(button.dataset.view);
    showQueue(button.dataset.view, { restore: true });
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

function showReworkPreview(id) {
  const product = state.products.find(item => item.id === id);
  if (!product) return;
  select('#upload-rework-product').textContent = displayName(product);
  select('#upload-rework-note').textContent = product.qaComment ||
    (product.qaReasons?.length ? '' : 'No rework notes have been added yet.');
  renderReasons(select('#rework-preview-tags'), product.qaReasons);
  uploadReworkDialog.showModal();
}

uploadRows.addEventListener('click', event => {
  const control = event.target.closest('[data-id]');
  if (!control || !handlePageLink(event, control)) return;
  if (control.dataset.action === 'rework') showReworkPreview(control.dataset.id);
  else openProduct(control.dataset.id);
});

allProductsButton.addEventListener('click', event => {
  if (handlePageLink(event, allProductsButton)) returnToQueue('checklist', state.activeId);
});

select('#sidebar-product-search').addEventListener('input', renderProductList);
productsList.addEventListener('click', event => {
  const button = event.target.closest('[data-id]');
  if (button) openProduct(button.dataset.id);
});

const kindDialog = select('#new-product-kind-dialog');
const kindForm = select('#new-product-kind-form');
const kindSubmit = select('#new-product-kind-submit');
const kindCancel = select('#new-product-kind-cancel');
const kindError = select('#new-product-kind-error');
let creatingProduct = false;
newButton.addEventListener('click', () => {
  if (creatingProduct || (accountMode && (!workspaceReady || !productAccess()))) return;
  kindForm.reset();
  kindError.hidden = true;
  kindDialog.showModal();
});
kindCancel.addEventListener('click', () => { if (!creatingProduct) kindDialog.close(); });
kindDialog.addEventListener('cancel', event => { if (creatingProduct) event.preventDefault(); });
kindForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (creatingProduct || !kindDialog.open || (accountMode && (!workspaceReady || !productAccess()))) return;
  const kind = new FormData(kindForm).get('productKind');
  if (!Object.hasOwn(productKindLabels, kind)) return;
  creatingProduct = true;
  newButton.disabled = kindSubmit.disabled = kindCancel.disabled = true;
  for (const radio of kindForm.querySelectorAll('input')) radio.disabled = true;
  kindSubmit.textContent = 'Creating…';
  kindError.hidden = true;
  try {
    const product = newProduct(undefined, kind);
    await commit({ type: 'add', id: product.id, productKind: kind }, product.id);
    kindDialog.close();
    openProduct(product.id, true);
  } catch (error) {
    kindError.textContent = error.message;
    kindError.hidden = false;
    setSaveStatus(error.message, { error: true });
  } finally {
    creatingProduct = false;
    newButton.disabled = kindSubmit.disabled = kindCancel.disabled = false;
    for (const radio of kindForm.querySelectorAll('input')) radio.disabled = false;
    kindSubmit.textContent = 'Create product';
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
  productHeading.textContent = displayName(product);
  select('#submit-upload-qa').disabled = !product.name.trim() || !checklistProgress(product).complete;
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
select('#submit-upload-qa').addEventListener('click', async () => {
  const product = currentProduct();
  if (!product || product.qaStatus !== 'pending-upload') return;
  const button = select('#submit-upload-qa');button.disabled=true;
  try { await saveSharedName(); await commit({type:'submit-upload',id:product.id});setSaveStatus('Submitted for QA review.'); }
  catch(error){setSaveStatus(error.message,{error:true});renderActiveProduct();}
});

for (const [field, type] of [[shopifyStatusSelect, 'shopify'], [uploaderSelect, 'uploader'], [storeSelect, 'store'],
  [skuInput, 'sku'], [shopifyUrlInput, 'shopify-url'], [templateSelect, 'template'], [assignQaSelect, 'assign-qa']]) {
  field.addEventListener('change', async () => {
    try {
      await commit({ type, id: state.activeId, value: field.value });
    } catch (error) {
      renderActiveProduct();
      setSaveStatus(error.message, { error: true });
    }
  });
}

responseNote.addEventListener('input', () => responseEdits.set(state.activeId, responseNote.value));

async function saveResubmission(type) {
  const product = currentProduct();
  if (!product) return;
  resubmit.disabled = responseDraft.disabled = true;
  productFeedback.hidden = true;
  productFeedback.removeAttribute('data-error');
  try {
    await commit({ type, id: product.id, revision: product.qaRevision, comment: responseNote.value });
    responseEdits.delete(product.id);
    if (showingProduct && state.activeId === product.id) {
      productFeedback.textContent = type === 'resubmit' ? 'Resubmitted for QA.' : 'Draft saved to QA history.';
      productFeedback.hidden = false;
      if (type === 'resubmit') productHeading.focus({ preventScroll: true });
    }
  } catch (error) {
    if (showingProduct && state.activeId === product.id) {
      productFeedback.textContent = error.message;
      productFeedback.setAttribute('data-error', '');
      productFeedback.hidden = false;
    }
    refreshWorkspace({ quiet: true });
  } finally {
    resubmit.disabled = responseDraft.disabled = false;
  }
}

resubmit.addEventListener('click', () => saveResubmission('resubmit'));
responseDraft.addEventListener('click', () => saveResubmission('qa-response-draft'));
filter.addEventListener('change', renderChecklist);

function confirmProductDeletion(product) {
  if (!product || (accountMode && (!workspaceViewer || !workspaceReady))) return;
  pendingDeleteId = product.id;
  pendingDeleteView = activeView;
  deleteDescription.textContent = 'Permanently remove “' + displayName(product) + '” and its QA history ' +
    (sharedWorkspace() ? 'from the shared workspace.' : 'from this browser.') + ' This does not delete the product in Shopify.';
  deleteDialog.returnValue = 'cancel';
  deleteDialog.showModal();
}
deleteButton.addEventListener('click', () => confirmProductDeletion(currentProduct()));

deleteDialog.addEventListener('close', async () => {
  if (deleteDialog.returnValue !== 'delete') return;
  try {
    const id = pendingDeleteId;
    const destination = pendingDeleteView === 'dashboard' ? 'dashboard' : 'checklist';
    await commit({ type: 'delete', id });
    if (activeView !== destination || showingProduct || showingReview) {
      writeRoute(destination, null, true);
      showQueue(destination, { restore: true });
    }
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
qaAdvancedToggle.addEventListener('click', () => {
  qaAdvancedFilters.hidden = !qaAdvancedFilters.hidden;
  qaAdvancedToggle.setAttribute('aria-expanded', String(!qaAdvancedFilters.hidden));
});
qaAdvancedFilters.addEventListener('submit', event => event.preventDefault());
qaAdvancedFilters.addEventListener('change', renderQA);
clearQaFilters.addEventListener('click', () => {
  qaAdvancedFilters.reset();
  qaScope.value = 'all';
  qaSearch.value = '';
  renderQA();
  qaAdvancedToggle.focus();
});
refreshButton.addEventListener('click', () => refreshWorkspace());

function openReview(product, write = true) {
  if (write) {
    rememberQueuePosition();
    writeRoute('qa', product.id);
  }
  reviewing = product;
  state.activeId = product.id;
  qaDraft = new Set(product.qaChecked);
  qaSkipped = new Set(product.qaNotApplicable);
  componentQaDraft = [...(product.componentQa ?? [])];
  qaFilterUnchecked.checked = false;
  reviewAssignee.value = product.qaAssignee;
  assignmentFeedback.textContent = '';
  select('#review-assignment').hidden = !accountMode;
  renderHistory(select('#review-qa-history'), product);
  renderDetailHeading('review', product);
  reviewStatus.value = product.qaStatus;
  checkedBySelect.value = accountMode ? workspaceViewer.id : product.qaCheckedBy || (product.qaRevision === 0 ? workspaceViewer?.id ?? '' : '');
  reviewIdentity.textContent = workspaceViewer ? 'Saving as ' + teamLabels[workspaceViewer.id] : '';
  const draft = reviewEdits.get(product.id) ?? product.qaDraft ?? { comment: product.qaComment, reasons: product.qaReasons ?? [] };
  reviewNote.value = draft.comment;
  for (const field of reviewReasons) field.checked = draft.reasons.includes(field.value);
  renderQAChecklist();
  renderReviewFields();
  reviewError.hidden = reviewFeedback.hidden = true;
  showView('qa', true);
  window.scrollTo(0, 0);
  reviewHeading.focus({ preventScroll: true });
}

qaRows.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.dataset.action === 'bulk-select' || !handlePageLink(event, button)) return;
  const product = state.products.find(item => item.id === button.dataset.id);
  if (!product) return;
  if (button.dataset.action === 'rework') showReworkPreview(product.id);
  else openReview(product);
});
reviewFromProduct.addEventListener('click', () => {
  const product = currentProduct();
  if (product) openReview(product);
});
select('#review-upload').addEventListener('click', () => {
  if (reviewing) openProduct(reviewing.id);
});

function renderReviewFields() {
  reviewIdentity.hidden = !workspaceViewer;
  reviewSave.textContent = { approved: 'Approve', rework: 'Send to rework' }[reviewStatus.value] ?? 'Save review';
}

function selectedReasons() {
  return reviewReasons.filter(field => field.checked).map(field => field.value);
}

function rememberReviewNotes() {
  if (reviewing) reviewEdits.set(reviewing.id, { comment: reviewNote.value, reasons: selectedReasons() });
}

reviewStatus.addEventListener('change', renderReviewFields);
qaFilterUnchecked.addEventListener('change', renderQAChecklist);
reviewNote.addEventListener('input', rememberReviewNotes);
for (const field of reviewReasons) field.addEventListener('change', rememberReviewNotes);
reviewAssignee.addEventListener('change', async () => {
  const id = reviewing.id;
  const value = reviewAssignee.value;
  reviewAssignee.disabled = true;
  assignmentFeedback.textContent = 'Saving assignment…';
  try {
    await commit({ type: 'assign-qa', id, value });
    if (reviewing?.id === id) assignmentFeedback.textContent = value ? 'QA reviewer assigned.' : 'QA assignment removed.';
  } catch (error) {
    if (reviewing?.id === id) {
      assignmentFeedback.textContent = error.message;
      reviewAssignee.value = state.products.find(product => product.id === id)?.qaAssignee ?? '';
    }
  } finally {
    reviewAssignee.disabled = false;
  }
});


reviewClose.addEventListener('click', event => {
  if (handlePageLink(event, reviewClose)) returnToQueue('qa', reviewing?.id);
});

async function saveReview(type) {
  if (!reviewing || reviewSave.disabled) return;
  const currentReview = reviewing;
  const { id, qaRevision } = currentReview;
  reviewError.hidden = reviewFeedback.hidden = true;
  const comment = reviewNote.value;
  const reasons = selectedReasons();
  if (type === 'review') {
    const progress = checklistProgress({ ...reviewing, qaChecked: qaDraft, qaNotApplicable: qaSkipped, componentQa: componentQaDraft }, true);
    if (reviewStatus.value === 'approved' && (reviewing.qaStatus !== 'approved' || reviewing.productKind === 'bundle') && !progress.complete) {
      reviewError.textContent = 'Complete the remaining QA checklist items before approving.';
    } else if (reviewStatus.value === 'rework' && !comment.trim() && !reasons.length) {
      reviewError.textContent = 'Select a rework reason or enter a note before sending this product back.';
    } else {
      reviewError.textContent = '';
    }
    if (reviewError.textContent) {
      reviewError.hidden = false;
      return;
    }
  }
  reviewSave.disabled = reviewDraftButton.disabled = true;
  const review = {
    status: reviewStatus.value, qaChecked: [...qaDraft], qaNotApplicable: [...qaSkipped], componentQa: [...componentQaDraft],
    qaCheckedBy: checkedBySelect.value, reviewer: checkedBySelect.value || reviewing.qaReviewer,
    enforceReview: true
  };
  try {
    await commit({ type, id, revision: qaRevision, comment, reasons,
      ...(type === 'review' ? review : { authoredBy: workspaceViewer?.id, componentQa: [...componentQaDraft] }) });
    reviewEdits.delete(id);
    if (!showingReview || reviewing !== currentReview) return;
    reviewing = state.products.find(product => product.id === id);
    if (!reviewing) return;
    componentQaDraft = [...(reviewing.componentQa ?? [])];
    renderQAChecklist();
    renderDetailHeading('review', reviewing);
    renderHistory(select('#review-qa-history'), reviewing);
    reviewFeedback.textContent = type === 'qa-draft' ? 'Draft saved to QA history.' :
      reviewing.qaStatus === 'approved' ? 'Product approved.' :
      reviewing.qaStatus === 'rework' ? 'Product sent back for rework.' : 'Review saved.';
    reviewFeedback.hidden = false;
  } catch (error) {
    if (showingReview && reviewing === currentReview) {
      reviewError.textContent = error.message;
      reviewError.hidden = false;
    }
    if (sharedWorkspace()) refreshWorkspace({ quiet: true });
  } finally {
    reviewSave.disabled = reviewDraftButton.disabled = false;
  }
}

reviewDraftButton.addEventListener('click', () => saveReview('qa-draft'));
select('#review-form').addEventListener('submit', event => {
  event.preventDefault();
  saveReview('review');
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

csvImportButton.addEventListener('click', () => {
  select('#csv-import-form').reset();
  select('#csv-feedback').textContent = '';
  select('#csv-error').hidden = true;
  csvDialog.showModal();
});

csvClose.addEventListener('click', () => csvDialog.close());
csvDialog.addEventListener('cancel', event => {
  if (csvSubmit.disabled) event.preventDefault();
});
select('#csv-import-form').addEventListener('submit', async event => {
  event.preventDefault();
  const errorMessage = select('#csv-error');
  const feedback = select('#csv-feedback');
  const file = select('#csv-file').files[0];
  if (!file) return;
  csvSubmit.disabled = csvClose.disabled = true;
  errorMessage.hidden = true;
  feedback.textContent = 'Reading products…';
  try {
    const { products, skipped } = readProductCsv(await file.text());
    const { imported, duplicates } = await commit({ store: csvStore.value, products }, undefined, '/api/workspace/import-csv', 'POST');
    feedback.textContent = imported + ' imported. ' + duplicates + ' already in the workspace.' +
      (skipped ? ' ' + skipped + ' skipped because they had no product title.' : '');
    select('#csv-file').value = '';
  } catch (error) {
    feedback.textContent = '';
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  } finally {
    csvSubmit.disabled = csvClose.disabled = false;
  }
});

csvExportButton.addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([exportQaCsv(state.products, teamLabels)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'shelfrelay-qa-' + new Date().toISOString().slice(0, 10) + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    const destination = new URL(workspaceUrl());
    if (activeView !== defaultView()) destination.searchParams.set('view', activeView);
    if (showingProduct || showingReview) destination.searchParams.set('product', state.activeId);
    history.replaceState(null, '', destination);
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
window.addEventListener('popstate', () => {
  const selectedId = showingReview ? reviewing?.id : showingProduct ? state.activeId : null;
  restoreRoute(selectedId);
});
window.addEventListener('hashchange', () => {
  if (!accountMode && readWorkspaceToken() !== workspaceToken) location.reload();
});
window.addEventListener('focus', () => {
  if (sharedWorkspace() && !showingReview && !shareDialog.open && !uploadReworkDialog.open) {
    refreshWorkspace({ quiet: workspaceReady });
  }
});
setInterval(() => {
  if (workspaceReady && !document.hidden && !showingProduct && !showingReview && !shareDialog.open && !uploadReworkDialog.open) {
    refreshWorkspace({ quiet: true });
  }
}, 20000);

function addAccountLabels(accounts = []) {
  const fields = [uploaderSelect, checkedBySelect, select('#qa-uploaders'), select('#upload-filter-uploader'), qaAssigneeFilter, qaReviewerFilter];
  let changed = false;
  for (const { id, name } of accounts) {
    if (teamLabels[id] === name) continue;
    changed = true;
    teamLabels[id] = name;
    for (const field of fields) {
      const option = [...field.querySelectorAll('option')].find(item => item.value === id);
      if (option) option.textContent = name;
      else field.append(new Option(name, id));
    }
  }
  return changed;
}

function setAccountPermissions(viewer) {
  const admin = viewer?.role === 'admin';
  const assigned = viewer?.roles ?? [viewer?.role];
  const hasProducts = productAccess(viewer);
  const hasMarketing = marketingAccess(viewer);
  for (const button of viewButtons) button.hidden = button.dataset.view === 'dashboard' ? !viewer : button.dataset.view === 'marketing' ? !hasMarketing : !hasProducts;
  select('.view-switch').hidden = !viewer;
  csvImportButton.hidden = csvExportButton.hidden = !hasProducts;
  if (!hasMarketing) marketingWorkspace?.clear();
  if (!viewer) dashboardSidebarCounts = null;
  if (workspaceReady && allowedView(activeView) !== activeView) {
    const next = allowedView(activeView);
    writeRoute(next, null, true);
    showView(next);
  }
  newButton.hidden = !hasProducts || ['marketing','dashboard','faq'].includes(activeView);
  select('#member-actions').hidden = !viewer;
  select('#open-faq').hidden = !viewer;
  select('#workspace-footer').hidden = !viewer;
  select('#account-menu-name').textContent = viewer ? viewer.name + ' · ' + assigned.map(role => ({ admin: 'Administrator', 'product-manager': 'Product Manager', marketing: 'Social Media / Paid Ads' })[role]).filter(Boolean).join(', ') : '';
  select('#account-menu-name').title = select('#account-menu-name').textContent;
  showMemberAvatar(viewer);
  deleteButton.hidden = !viewer;
  uploaderSelect.disabled = !admin;
  checkedBySelect.disabled = true;
  select('#manage-accounts').hidden = !admin;
  select('#changelog-composer').hidden = !admin;
  if (!admin) select('#accounts-dialog').close();
}

// Help content is static, searchable and accessible without a backend request.
function connectFaq() {
  const search = select('#faq-search');
  const buttons = [...document.querySelectorAll('[data-faq-filter]')];
  const sections = [...document.querySelectorAll('[data-faq-category]')];
  const clear = select('#faq-clear');
  let category = 'all';
  function render() {
    const query = search.value.trim().toLocaleLowerCase();
    const words = query.split(/\s+/).filter(Boolean);
    let total = 0;
    for (const section of sections) {
      const categoryMatches = category === 'all' || category === section.dataset.faqCategory;
      let count = 0;
      for (const item of section.querySelectorAll('.faq-item')) {
        const searchable = item.textContent.toLocaleLowerCase();
        item.hidden = !categoryMatches || !words.every(word => searchable.includes(word));
        if (!item.hidden) count++;
      }
      section.hidden = count === 0;
      total += count;
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.faqFilter === category));
    select('#faq-result-count').textContent = total + (total === 1 ? ' answer' : ' answers');
    select('#faq-empty').hidden = total !== 0;
    clear.hidden = !query && category === 'all';
    if (activeView === 'faq') renderContextSidebar();
  }
  search.addEventListener('input',render);
  for (const button of buttons) button.addEventListener('click',()=>{category=button.dataset.faqFilter;render();});
  clear.addEventListener('click',()=>{search.value='';category='all';render();search.focus();});
  const open = () => {
    if (!accountMode || !workspaceViewer) return;
    rememberQueuePosition();
    writeRoute('faq');showQueue('faq');
    select('#faq-heading').focus({preventScroll:true});
  };
  select('#open-faq').addEventListener('click',open);
  select('#footer-faq').addEventListener('click',open);
  select('#footer-changelog').addEventListener('click',()=>select('#open-changelog').click());
  select('#faq-directory').addEventListener('click',()=>select('#open-directory').click());
  for (const year of document.querySelectorAll('[data-copyright-year]')) year.textContent=String(new Date().getFullYear());
  render();
}

connectFaq();
renderProductList();
renderActiveProduct();
if (accountMode) {
  document.title = 'ShelfRelay';
  select('.brand-name').textContent = 'ShelfRelay';
  shareButton.hidden = true;
  select('#product-workflow-fields').hidden = false;
  select('#product-workflow-actions').hidden = false;
  csvImportButton.hidden = csvExportButton.hidden = false;
  csvImportButton.disabled = csvExportButton.disabled = true;
  newButton.disabled = true;
  accountMenu.addEventListener('click', event => {
    if (!event.target.closest('.account-menu-panel button')) return;
    accountMenuTrigger.focus();
    accountMenu.open = false;
  }, { capture: true });
  accountMenu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !accountMenu.open) return;
    event.preventDefault();
    accountMenu.open = false;
    accountMenuTrigger.focus();
  });
  accountMenu.addEventListener('focusout', event => {
    if (event.relatedTarget && !accountMenu.contains(event.relatedTarget)) accountMenu.open = false;
  });
  document.addEventListener('click', event => {
    if (!accountMenu.contains(event.target)) accountMenu.open = false;
  });
  openAccountWorkspace({
    readBrowserProducts: () => loadPersonal().products,
    onImport: () => refreshWorkspace(),
    onSession(viewer) {
      setViewer(viewer);
      marketingWorkspace = connectMarketing({ viewer: () => workspaceViewer, products: () => state.products });
      setAccountPermissions(viewer);
      refreshButton.hidden = false;
      connectProfiles({
        request: (path, method, body) => workspaceRequest(workspaceToken, method, body, path),
        onSave(profile) {
          const { id, name, role, avatarVersion, originalName } = profile;
          setViewer({ ...workspaceViewer, id, name, role, avatarVersion, originalName });
          setAccountPermissions(workspaceViewer);
          refreshWorkspace({ quiet: true });
        }
      });
      const changelog = connectChangelog({
        request: (method, body, query = '') =>
          workspaceRequest(workspaceToken, method, body, '/api/workspace/changelog' + query)
      });
      dashboardWorkspace = connectDashboard({
        viewer: () => workspaceViewer, products: () => state.products, ready: () => workspaceReady,
        request: path => workspaceRequest(workspaceToken, 'GET', undefined, path),
        deleteProduct: id => confirmProductDeletion(state.products.find(p=>p.id===id)),
        deleteMarketing: record => workspaceRequest(workspaceToken, 'POST', {action:'delete',id:record.id,updatedAt:record.updatedAt}, '/api/workspace/marketing'),
        canProducts: () => productAccess(), canMarketing: () => marketingAccess(),
        onSummary: counts => { dashboardSidebarCounts = counts; if(activeView==='dashboard')renderContextSidebar(); },
        openProduct: (id, qa) => { if (!productAccess()) return; const p = state.products.find(item => item.id === id); if (p) qa ? openReview(p) : openProduct(id); },
        openQueue: (scope = 'all', status = 'all') => {
          if (!productAccess()) return;
          qaAdvancedFilters.reset(); qaScope.value = scope; qaSearch.value = ''; qaFilter = status;
          writeRoute('qa'); showQueue('qa');
        },
        openMarketing: () => { if (marketingAccess()) { writeRoute('marketing'); showQueue('marketing'); } },
        openChangelog: entry => changelog.show(entry),
        openNotifications: () => select('#open-notifications').click()
      });
      showView(readRoute().view);
      refreshWorkspace();
      openNotifications({
        accountId: viewer.id,
        request: (method, body, before = null) => workspaceRequest(workspaceToken, method, body,
          '/api/workspace/notifications?include=changelog' + (before === null ? '' : '&before=' + encodeURIComponent(before))),
        prepareChangelog: changelog.loadEntry,
        openChangelog: changelog.show,
        async prepareProduct(id) {
          await refreshWorkspace({ quiet: true });
          if (!state.products.some(product => product.id === id)) {
            throw new Error('This product is no longer available in the workspace.');
          }
        },
        openProduct: id => { if (productAccess()) openProduct(id, true); }
      });
    }
  });
} else if (workspaceToken) {
  newButton.disabled = true;
  refreshButton.hidden = false;
  showView(readRoute().view);
  refreshWorkspace();
} else {
  restoreRoute();
  savePersonal();
}
