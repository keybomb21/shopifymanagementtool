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

const itemIds = new Set(sections.flatMap(section => section.items.map(([id]) => id)));
export const total = itemIds.size;

export const shopifyLabels = { active: 'Active', draft: 'Draft', unlisted: 'Unlisted', archived: 'Archived' };
export const qaLabels = { pending: 'Pending review', approved: 'Approved', rework: 'Rework', cancelled: 'Cancelled' };
export const teamLabels = { romelie: 'Romelie', stan: 'Stan', mikey: 'Mikey' };
export const storeLabels = {
  'garden-art': 'Garden Art',
  'jardin-de-chloe': 'Jardin de Chloe',
  'overstock-furnitures': 'Overstock Furnitures'
};
export const noteLimit = 2000;

export function validProductId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9.-]{1,80}$/.test(id);
}

function normaliseChecks(items) {
  return Array.isArray(items) ? [...new Set(items.filter(id => itemIds.has(id)))] : [];
}

export function normaliseProduct(product, labels = teamLabels) {
  if (!product || !validProductId(product.id) || typeof product.name !== 'string') return null;

  return {
    id: product.id,
    name: product.name.slice(0, 160),
    uploader: Object.hasOwn(labels, product.uploader) ? product.uploader : '',
    store: typeof product.store === 'string' && Object.hasOwn(storeLabels, product.store) ? product.store : '',
    shopifyStatus: Object.hasOwn(shopifyLabels, product.shopifyStatus) ? product.shopifyStatus : '',
    checked: normaliseChecks(product.checked),
    qaChecked: normaliseChecks(product.qaChecked),
    qaCheckedBy: Object.hasOwn(labels, product.qaCheckedBy) ? product.qaCheckedBy : '',
    qaStatus: Object.hasOwn(qaLabels, product.qaStatus) ? product.qaStatus : 'pending',
    qaComment: typeof product.qaComment === 'string' ? product.qaComment.slice(0, noteLimit) : '',
    qaReviewer: Object.hasOwn(labels, product.qaReviewer) ? product.qaReviewer : '',
    qaRevision: Number.isSafeInteger(product.qaRevision) && product.qaRevision >= 0 ? product.qaRevision : 0
  };
}

export function newProduct(id = crypto.randomUUID()) {
  return normaliseProduct({ id, name: '' });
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
    case 'check': {
      if (!itemIds.has(action.item) || typeof action.checked !== 'boolean') break;
      const checked = new Set(product.checked);
      if (action.checked) checked.add(action.item);
      else checked.delete(action.item);
      return { ...product, checked: [...checked] };
    }
    case 'review':
      if (!Object.hasOwn(qaLabels, action.status) || typeof action.comment !== 'string' || action.comment.length > noteLimit) break;
      if (action.qaChecked !== undefined && (!Array.isArray(action.qaChecked) || action.qaChecked.some(id => !itemIds.has(id)))) break;
      if (action.qaCheckedBy !== undefined && action.qaCheckedBy !== '' && !Object.hasOwn(labels, action.qaCheckedBy)) break;
      if (action.revision !== product.qaRevision) {
        throw new ProductError('This review was updated by someone else. Reopen it to see the latest decision.', 409);
      }
      return {
        ...product,
        qaChecked: action.qaChecked === undefined ? product.qaChecked : normaliseChecks(action.qaChecked),
        qaCheckedBy: action.qaCheckedBy ?? product.qaCheckedBy,
        qaStatus: action.status,
        qaComment: action.status === 'rework' ? action.comment.trim() : product.qaComment,
        qaReviewer: action.status === 'pending'
          ? product.qaReviewer
          : Object.hasOwn(labels, action.reviewer) ? action.reviewer : '',
        qaRevision: product.qaRevision + 1
      };
  }
  throw new ProductError('The product update is invalid.');
}
