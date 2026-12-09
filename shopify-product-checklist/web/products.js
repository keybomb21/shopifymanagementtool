export const sections = [
  {
    id: 'details',
    title: 'Product details',
    icon: 'clipboard',
    items: [
      ['sku', 'Product SKU', 'Confirm the correct SKU for each variant.'],
      ['inventory', 'Product Inventory', 'Check stock quantities for each location and variant.'],
      ['title', 'Product Title', 'Check the name, spelling and any size or colour in the title.'],
      ['price', 'Product Price', 'Verify the selling price for each variant.'],
      ['description', 'Product Description', 'Review the copy, specifications and formatting.'],
      ['image', 'Product Image', 'Check the main image, gallery and variant photos.']
    ]
  },
  {
    id: 'organise',
    title: 'Product organisation',
    icon: 'grid-icon',
    items: [
      ['type', 'Product Type', 'Select the product type used by your store.'],
      ['vendor', 'Product Vendor', 'Confirm the vendor name matches the product’s brand or supplier.'],
      ['collections', 'Product Collections', 'Check that the product appears in the right collections.'],
      ['tags', 'Product Tags', 'Check for the tags your store uses for filters and collections.'],
      ['materials', 'Product Materials', 'Verify the materials in your product details or material metafield.']
    ]
  }
];

const furnitureSpecs = {
  id: 'furniture-specs',
  title: 'Furniture specifications',
  icon: 'clipboard',
  items: [
    ['dimensions', 'Product dimensions', 'Confirm the dimensions, their order and units.'],
    ['package-size', 'Package dimensions', 'Check the carton dimensions for each component.'],
    ['seating', 'Seating capacity', 'Confirm how many people can sit comfortably. Mark this not applicable for items such as side tables.']
  ]
};
const clearanceDetails = {
  id: 'clearance-details',
  title: 'Clearance details',
  icon: 'clipboard',
  items: [
    ['condition', 'Product condition', 'Check the condition notes and any photos of imperfections.'],
    ['pickup', 'Pickup details', 'Confirm the pickup location and any restrictions.']
  ]
};

export const templates = {
  standard: { name: 'Standard', sections },
  outdoor: { name: 'Outdoor furniture', sections: [...sections, furnitureSpecs] },
  clearance: { name: 'Clearance furniture', sections: [...sections, clearanceDetails] }
};
const bundleDetails = {
  id: 'bundle-details',
  title: 'Bundle requirements',
  icon: 'clipboard',
  items: [
    ['bundle-components', 'Included products and quantities', 'Verify every included item and quantity against the bundle listing.'],
    ['bundle-skus', 'Component SKUs and variants', 'Confirm component SKUs, colours and variants match the intended bundle.'],
    ['bundle-availability', 'Bundle stock availability', 'Verify component availability and the number of complete sets available at the relevant location.'],
    ['bundle-price', 'Bundle pricing', 'Check the total bundle price and any discount against the included items.'],
    ['bundle-media', 'Bundle imagery and inclusions', 'Confirm the imagery and description accurately represent the complete set.']
  ]
};
export const productKindLabels = { single: 'Single Product', bundle: 'Bundled Product' };
export const allSections = [...sections, furnitureSpecs, clearanceDetails, bundleDetails];
export function productSections(product) {
  const base = templates[product.template]?.sections ?? sections;
  return product.productKind === 'bundle' ? [...base, bundleDetails] : base;
}
const itemIds = new Set(allSections.flatMap(section => section.items.map(([id]) => id)));

export const bundleComponentLimit = 30;
export function componentReady(component) {
  return Boolean(component.title.trim() && component.sku.trim() && Number.isInteger(component.quantity) && component.quantity > 0 && component.added && component.unlisted);
}
function normaliseComponents(values) {
  if (!Array.isArray(values)) return [];
  return values.slice(0, bundleComponentLimit).filter(value => value && typeof value === 'object').map(value => ({
    title: typeof value.title === 'string' ? value.title.trim().slice(0,160) : '',
    sku: typeof value.sku === 'string' ? value.sku.trim().slice(0,120) : '',
    quantity: Number.isInteger(value.quantity) && value.quantity >= 1 && value.quantity <= 9999 ? value.quantity : 1,
    added: value.added === true,
    unlisted: value.added === true && value.unlisted === true
  }));
}
function validComponents(values) {
  return Array.isArray(values) && values.length <= bundleComponentLimit && values.every(value => value &&
    typeof value.title === 'string' && value.title.length <= 160 &&
    typeof value.sku === 'string' && value.sku.length <= 120 &&
    Number.isInteger(value.quantity) && value.quantity >= 1 && value.quantity <= 9999 &&
    typeof value.added === 'boolean' && typeof value.unlisted === 'boolean' && (!value.unlisted || value.added));
}
function normaliseComponentQa(values, components) {
  return Array.isArray(values) ? components.map((component,index) => Boolean(componentReady(component) && values[index] === true)) : components.map(() => false);
}
export function checklistProgress(product, qa = false) {
  const items = productSections(product).flatMap(section => section.items);
  const checked = new Set(qa ? product.qaChecked : product.checked);
  const skipped = new Set(qa ? product.qaNotApplicable : product.notApplicable);
  const missing = items.filter(([id]) => !checked.has(id) && !skipped.has(id));
  let applicable = items.length - items.filter(([id]) => skipped.has(id)).length;
  if (product.productKind === 'bundle') {
    const components = product.bundleComponents ?? [];
    applicable += Math.max(1, components.length);
    if (!components.length) missing.push(['component-list', 'Add bundle component products']);
    components.forEach((component,index) => {
      if (!componentReady(component) || (qa && product.componentQa?.[index] !== true)) {
        missing.push(['component-' + index, 'Component ' + (index+1) + (component.title ? ': ' + component.title : '') + (qa ? ' verification' : ' details and Unlisted status')]);
      }
    });
  }
  return { applicable, checked: applicable - missing.length, missing, complete: !missing.length };
}

export function normaliseShopifyUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export const shopifyLabels = { active: 'Active', draft: 'Draft', unlisted: 'Unlisted', archived: 'Archived' };
export const qaLabels = { 'pending-upload': 'Pending upload', pending: 'Pending QA Review', approved: 'Approved', rework: 'Rework', cancelled: 'Cancelled' };
export const teamLabels = { romelie: 'Romelie', stan: 'Stan', mikey: 'Mikey' };
export const storeLabels = {
  'garden-art': 'Garden Art',
  'jardin-de-chloe': 'Jardin de Chloe',
  'overstock-furnitures': 'Overstock Furnitures'
};
export const reworkReasons = {
  'dimensions': 'Dimensions / units',
  'seating': 'Seating / capacity',
  'sku': 'SKU or handle',
  'copy': 'Copy & formatting',
  'media': 'Media / listing link'
};
export const noteLimit = 2000;

function normaliseReasons(values) {
  return Array.isArray(values) ? [...new Set(values.filter(value => Object.hasOwn(reworkReasons, value)))] : [];
}

export function qaHistoryLabel(entry) {
  if (entry.type === 'notes') return 'Notes saved';
  if (entry.type === 'resubmit') return 'Resubmitted for QA';
  return qaLabels[entry.status];
}

function qaLog(action, type, status, comment, reasons) {
  return {
    type, status, comment, reasons,
    actor: action.authoredBy ?? action.actor ?? action.reviewer ?? '',
    at: action.at ?? Date.now()
  };
}
export const skuLimit = 1024;

export function isProductUploader(product, viewer, labels) {
  const legacyName = ['romelie', 'stan', 'mikey'].includes(product.uploader) ? teamLabels[product.uploader] : '';
  if (!viewer) return false;
  if (product.uploader === viewer.id) return true;
  if (!legacyName) return false;
  const viewerName = (viewer.originalName ?? labels[viewer.id] ?? viewer.name)?.trim().toLowerCase();
  if (viewerName === legacyName.toLowerCase()) return true;
  return product.uploader === 'mikey' && viewer.role === 'admin' && viewerName?.split(/\s+/)[0] === 'michael';
}

export function validProductId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9.-]{1,80}$/.test(id);
}

function normaliseChecks(items) {
  return Array.isArray(items) ? [...new Set(items.filter(id => itemIds.has(id)))] : [];
}

export function normaliseProduct(product, labels = teamLabels) {
  if (!product || !validProductId(product.id) || typeof product.name !== 'string') return null;

  const checked = normaliseChecks(product.checked);
  const qaChecked = normaliseChecks(product.qaChecked);
  const qaRevision = Number.isSafeInteger(product.qaRevision) && product.qaRevision >= 0 ? product.qaRevision : 0;
  const person = value => Object.hasOwn(labels, value) ? value : '';
  const history = Array.isArray(product.qaHistory) ? product.qaHistory
    .filter(entry => entry && (['resubmit', 'notes'].includes(entry.type) || Object.hasOwn(qaLabels, entry.status)))
    .map(entry => ({
      type: ['resubmit', 'notes'].includes(entry.type) ? entry.type : 'review',
      status: entry.type === 'resubmit' ? 'pending' : entry.status,
      actor: person(entry.actor),
      at: Number.isSafeInteger(entry.at) && entry.at > 0 && entry.at <= 8.64e15 ? entry.at : 0,
      comment: typeof entry.comment === 'string' ? entry.comment.slice(0, noteLimit) : '',
      reasons: normaliseReasons(entry.reasons)
    })) : [];
  const status = Object.hasOwn(qaLabels, product.qaStatus) ? product.qaStatus : 'pending';
  const comment = typeof product.qaComment === 'string' ? product.qaComment.slice(0, noteLimit) : '';
  const reasons = normaliseReasons(product.qaReasons);
  if (!history.length && (!['pending','pending-upload'].includes(status) || (!Array.isArray(product.qaHistory) && qaRevision))) {
    history.push({ type: 'review', status, actor: person(product.qaReviewer || product.qaCheckedBy), at: 0, comment, reasons });
  }

  return {
    id: product.id,
    name: product.name.slice(0, 160),
    productKind: product.productKind === 'bundle' ? 'bundle' : 'single',
    bundleComponents: product.productKind === 'bundle' ? normaliseComponents(product.bundleComponents) : [],
    componentQa: product.productKind === 'bundle' ? normaliseComponentQa(product.componentQa, normaliseComponents(product.bundleComponents)) : [],
    uploader: Object.hasOwn(labels, product.uploader) ? product.uploader : '',
    store: typeof product.store === 'string' && Object.hasOwn(storeLabels, product.store) ? product.store : '',
    shopifyStatus: Object.hasOwn(shopifyLabels, product.shopifyStatus) ? product.shopifyStatus : '',
    sku: typeof product.sku === 'string' ? product.sku.slice(0, skuLimit).trim() : '',
    shopifyUrl: normaliseShopifyUrl(product.shopifyUrl),
    shopifyHandle: typeof product.shopifyHandle === 'string' ? product.shopifyHandle.slice(0, 255) : '',
    template: Object.hasOwn(templates, product.template) ? product.template : 'standard',
    checked,
    notApplicable: normaliseChecks(product.notApplicable).filter(id => !checked.includes(id)),
    qaChecked,
    qaNotApplicable: normaliseChecks(product.qaNotApplicable).filter(id => !qaChecked.includes(id)),
    qaAssignee: person(product.qaAssignee),
    qaHistory: history,
    qaCheckedBy: Object.hasOwn(labels, product.qaCheckedBy) ? product.qaCheckedBy : '',
    qaStatus: status,
    qaComment: comment,
    qaReasons: reasons,
    qaDraft: typeof product.qaDraft?.comment === 'string' ?
      { comment: product.qaDraft.comment.slice(0, noteLimit), reasons: normaliseReasons(product.qaDraft.reasons) } : null,
    qaResponseDraft: typeof product.qaResponseDraft === 'string' ? product.qaResponseDraft.slice(0, noteLimit) : '',
    qaReviewer: Object.hasOwn(labels, product.qaReviewer) ? product.qaReviewer : '',
    qaRevision
  };
}

export function newProduct(id = crypto.randomUUID(), productKind = 'single') {
  if (!Object.hasOwn(productKindLabels, productKind)) throw new ProductError('Choose Single Product or Bundled Product.');
  return normaliseProduct({ id, name: '', productKind, qaStatus: 'pending-upload' });
}

export class ProductError extends Error {
  constructor(message, status = 400, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function changeProduct(product, action, labels = teamLabels) {
  switch (action.type) {
    case 'bundle-components': {
      if (product.productKind !== 'bundle' || !validComponents(action.components)) throw new ProductError('Enter valid bundle component details (maximum 30).');
      if (action.revision !== product.qaRevision) throw new ProductError('This bundle changed. Reopen the product before saving.',409);
      const bundleComponents = normaliseComponents(action.components);
      if (JSON.stringify(bundleComponents) === JSON.stringify(product.bundleComponents ?? [])) return product;
      const invalidated = ['bundle-components','bundle-skus','bundle-availability','bundle-price','bundle-media'];
      const remaining = values => values.filter(id => !invalidated.includes(id));
      return { ...product, bundleComponents, componentQa: bundleComponents.map(() => false),
        checked: remaining(product.checked), notApplicable: remaining(product.notApplicable),
        qaChecked: remaining(product.qaChecked), qaNotApplicable: remaining(product.qaNotApplicable),
        qaStatus: product.qaStatus === 'approved' ? 'pending' : product.qaStatus,
        qaRevision: product.qaRevision + 1 };
    }
    case 'name':
      if (typeof action.value !== 'string' || action.value.length > 160) break;
      return { ...product, name: action.value };
    case 'shopify':
      if (action.value !== '' && !Object.hasOwn(shopifyLabels, action.value)) break;
      return { ...product, shopifyStatus: action.value };
    case 'uploader':
      if (action.value !== '' && !Object.hasOwn(labels, action.value)) break;
      return { ...product, uploader: action.value };
    case 'store':
      if (typeof action.value !== 'string' || (action.value !== '' && !Object.hasOwn(storeLabels, action.value))) break;
      return { ...product, store: action.value };
    case 'sku':
      if (typeof action.value !== 'string' || action.value.length > skuLimit) break;
      return { ...product, sku: action.value.trim() };
    case 'shopify-url': {
      if (typeof action.value !== 'string') break;
      const shopifyUrl = normaliseShopifyUrl(action.value);
      if (action.value.trim() && !shopifyUrl) throw new ProductError('Enter a full Shopify product link starting with https://.');
      return { ...product, shopifyUrl };
    }
    case 'template':
      if (!Object.hasOwn(templates, action.value)) break;
      if (product.template === action.value) return product;
      return { ...product, template: action.value, qaRevision: product.qaRevision + 1 };
    case 'submit-upload': {
      if (product.qaStatus !== 'pending-upload') throw new ProductError('Only products pending upload can be submitted for QA.',409);
      if (!product.name.trim() || !checklistProgress(product).complete) throw new ProductError('Enter a product name and complete the upload checklist before submitting for QA.');
      return { ...product, qaStatus: 'pending', qaRevision: product.qaRevision + 1 };
    }
    case 'assign-qa':
      if (action.value !== '' && !Object.hasOwn(labels, action.value)) break;
      return { ...product, qaAssignee: action.value };
    case 'qa-draft':
    case 'qa-response-draft': {
      if (typeof action.comment !== 'string' || action.comment.length > noteLimit) break;
      if (action.revision !== product.qaRevision) {
        throw new ProductError('The review changed while you were editing. Reopen it before saving.', 409);
      }
      if (action.type === 'qa-response-draft' && product.qaStatus !== 'rework') {
        throw new ProductError('Resubmission notes are only available while the product is in rework.', 409);
      }
      const comment = action.comment.trim();
      const reasons = action.type === 'qa-draft' ? normaliseReasons(action.reasons) : [];
      const draft = action.type === 'qa-draft' ? { qaDraft: { comment, reasons } } : { qaResponseDraft: comment };
      if (action.type === 'qa-draft' && product.productKind === 'bundle' && action.componentQa !== undefined) {
        if (!Array.isArray(action.componentQa) || action.componentQa.length !== product.bundleComponents.length || action.componentQa.some(value => typeof value !== 'boolean')) throw new ProductError('The component verification list is invalid.');
        draft.componentQa = normaliseComponentQa(action.componentQa, product.bundleComponents);
        if (product.qaStatus === 'approved' && !draft.componentQa.every(Boolean)) throw new ProductError('Save a new review decision before changing approved component verification.');
      }
      return {
        ...product, ...draft, qaRevision: product.qaRevision + 1,
        qaHistory: [...product.qaHistory, qaLog(action, 'notes', product.qaStatus, comment, reasons)]
      };
    }
    case 'resubmit': {
      if (action.comment !== undefined && (typeof action.comment !== 'string' || action.comment.length > noteLimit)) break;
      if (action.revision !== product.qaRevision || product.qaStatus !== 'rework') {
        throw new ProductError('This product review changed. Refresh the workspace and try again.', 409);
      }
      return {
        ...product,
        qaStatus: 'pending',
        qaChecked: [],
        qaNotApplicable: [],
        componentQa: (product.bundleComponents ?? []).map(() => false),
        qaCheckedBy: '',
        qaReviewer: '',
        qaRevision: product.qaRevision + 1,
        qaDraft: null,
        qaResponseDraft: '',
        qaHistory: [...product.qaHistory, qaLog(action, 'resubmit', 'pending', action.comment?.trim() ?? '', product.qaReasons)]
      };
    }
    case 'check': {
      if (!itemIds.has(action.item) || typeof action.checked !== 'boolean') break;
      const checked = new Set(product.checked);
      if (action.checked) checked.add(action.item);
      else checked.delete(action.item);
      return {
        ...product, checked: [...checked],
        notApplicable: action.checked ? product.notApplicable.filter(id => id !== action.item) : product.notApplicable
      };
    }
    case 'skip': {
      if (!itemIds.has(action.item) || typeof action.checked !== 'boolean') break;
      const skipped = new Set(product.notApplicable);
      if (action.checked) skipped.add(action.item);
      else skipped.delete(action.item);
      return {
        ...product, notApplicable: [...skipped],
        checked: action.checked ? product.checked.filter(id => id !== action.item) : product.checked
      };
    }
    case 'review': {
      if (!Object.hasOwn(qaLabels, action.status) || typeof action.comment !== 'string' || action.comment.length > noteLimit) break;
      if (action.qaChecked !== undefined && (!Array.isArray(action.qaChecked) || action.qaChecked.some(id => !itemIds.has(id)))) break;
      if (action.qaNotApplicable !== undefined && (!Array.isArray(action.qaNotApplicable) || action.qaNotApplicable.some(id => !itemIds.has(id)))) break;
      if (action.qaCheckedBy !== undefined && action.qaCheckedBy !== '' && !Object.hasOwn(labels, action.qaCheckedBy)) break;
      if (action.revision !== product.qaRevision) {
        throw new ProductError('This review was updated by someone else. Reopen it to see the latest decision.', 409);
      }
      const qaChecked = action.qaChecked === undefined ? product.qaChecked : normaliseChecks(action.qaChecked);
      const skipped = action.qaNotApplicable === undefined ? product.qaNotApplicable : normaliseChecks(action.qaNotApplicable);
      const qaNotApplicable = skipped.filter(id => !qaChecked.includes(id));
      if (action.componentQa !== undefined && (!Array.isArray(action.componentQa) ||
        action.componentQa.length !== (product.bundleComponents ?? []).length || action.componentQa.some(value => typeof value !== 'boolean'))) {
        throw new ProductError('The component verification list is invalid.');
      }
      const componentQa = normaliseComponentQa(action.componentQa ?? product.componentQa, product.bundleComponents ?? []);
      const comment = action.comment.trim();
      const reasons = action.reasons === undefined ? product.qaReasons : normaliseReasons(action.reasons);
      if (action.enforceReview && action.status === 'rework' && !comment && !reasons.length) {
        throw new ProductError('Select a rework reason or enter a note before sending this product back.');
      }
      if (action.enforceReview && action.status === 'approved' && (product.qaStatus !== 'approved' || product.productKind === 'bundle')) {
        const { missing } = checklistProgress({ ...product, qaChecked, qaNotApplicable, componentQa }, true);
        if (missing.length) throw new ProductError('Complete the remaining QA checklist items before approving.');
      }
      return {
        ...product,
        qaChecked,
        qaNotApplicable,
        componentQa,
        qaDraft: null,
        qaHistory: [...product.qaHistory, qaLog(action, 'review', action.status, comment, reasons)],
        qaCheckedBy: action.qaCheckedBy ?? product.qaCheckedBy,
        qaStatus: action.status,
        qaComment: action.status === 'rework' ? comment : product.qaComment,
        qaReasons: action.status === 'rework' ? reasons : product.qaReasons,
        qaReviewer: ['pending','pending-upload'].includes(action.status)
          ? product.qaReviewer
          : Object.hasOwn(labels, action.reviewer) ? action.reviewer : '',
        qaRevision: product.qaRevision + 1
      };
    }
  }
  throw new ProductError('The product update is invalid.');
}
