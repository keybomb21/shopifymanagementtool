import { checklistProgress, qaHistoryLabel, qaLabels, reworkReasons, shopifyLabels, storeLabels } from './products.js';

function csvRows(source) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  const finishField = () => {
    row.push(field);
    field = '';
    closedQuote = false;
  };
  const finishRow = () => {
    finishField();
    if (row.some(value => value.trim())) rows.push(row);
    row = [];
  };
  const text = source.replace(/^\uFEFF/, '');
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += char;
      }
    } else if (char === '"' && !field && !closedQuote) {
      quoted = true;
    } else if (char === ',') {
      finishField();
    } else if (char === '\r' || char === '\n') {
      finishRow();
      if (char === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      if (char === '"' || closedQuote) throw new Error('The CSV has a field with invalid quotation marks.');
      field += char;
    }
  }
  if (quoted) throw new Error('The CSV has an unclosed quotation mark.');
  finishRow();
  return rows;
}

export function readProductCsv(source) {
  const [header = [], ...rows] = csvRows(source);
  const headings = header.map(value => value.trim().toLowerCase());
  const column = (...names) => headings.findIndex(heading => names.includes(heading));
  const title = column('title', 'product title', 'product name');
  const handle = column('url handle', 'handle');
  const sku = column('sku', 'variant sku');
  const status = column('status', 'shopify status');
  const url = column('shopify url', 'shopify product url', 'product url');
  if (title < 0) throw new Error('Include a Title or Product Name column in the CSV.');
  const listings = new Map();
  for (const row of rows) {
    const name = row[title]?.trim() ?? '';
    const productHandle = row[handle]?.trim() ?? '';
    const productSku = row[sku]?.trim() ?? '';
    if (!name && !productHandle) continue;
    const link = row[url]?.trim() ?? '';
    const key = productHandle ? 'handle:' + productHandle.toLowerCase() :
      link ? 'url:' + link : 'item:' + JSON.stringify([name, productSku]);
    if (!listings.has(key)) listings.set(key, { name: '', handle: productHandle, skus: new Set(), status: '', url: '' });
    const product = listings.get(key);
    product.name ||= name;
    if (productSku) product.skus.add(productSku);
    const shopifyStatus = row[status]?.trim().toLowerCase();
    if (Object.hasOwn(shopifyLabels, shopifyStatus)) product.status ||= shopifyStatus;
    product.url ||= link;
  }
  const products = [...listings.values()].filter(product => product.name).map(({ skus, ...product }) => ({
    ...product, sku: [...skus].join(', ')
  }));
  if (!products.length) throw new Error('No products with titles were found in the CSV.');
  return { products, skipped: listings.size - products.length };
}

export function exportQaCsv(products, people) {
  const title = ['Product Name', 'SKU', 'Shopify URL', 'Store', 'Shopify Status', 'Uploaded By', 'Upload Checklist',
    'QA Status', 'QA Assigned To', 'QA Checked By', 'QA Checklist', 'Latest Rework Note', 'Rework Reasons', 'QA History'];
  const count = (product, qa) => {
    const { checked, applicable } = checklistProgress(product, qa);
    return checked + ' of ' + applicable;
  };
  const history = product => product.qaHistory.map(entry => [
    entry.at ? new Date(entry.at).toISOString() : 'Earlier review',
    qaHistoryLabel(entry),
    people[entry.actor], (entry.reasons ?? []).map(reason => reworkReasons[reason]).join(', '), entry.comment
  ].filter(Boolean).join(' · ')).join('\n');
  const rows = products.map(product => [
    product.name, product.sku, product.shopifyUrl, storeLabels[product.store], shopifyLabels[product.shopifyStatus],
    people[product.uploader], count(product, false), qaLabels[product.qaStatus], people[product.qaAssignee],
    people[product.qaCheckedBy], count(product, true), product.qaComment, (product.qaReasons ?? []).map(reason => reworkReasons[reason]).join(', '), history(product)
  ]);
  const quote = value => {
    const text = String(value ?? '');
    const safe = /^[\s\uFEFF]*[=+@\-]|^[\t\r\n]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [title, ...rows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
}
