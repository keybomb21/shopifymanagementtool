import { ProductError } from './products.js';
import { canMarket } from './accounts.js';
const stages = ['Backlog','In Progress','For Review','Approved','Scheduled','Published'];
const types = ['Post','Product promotion','Paid campaign','Creative asset'];
const formats = ['Single Image','Carousel','Reel/Video','Article','EDM'];
const pillars = ['Product Spotlights','Promotions','Product Education','Lifestyle/Inspiration','Customer Experience','Others'];
const fields = ['title','format','pillar','store','platform','scheduled','timezone','caption','asset','productId','assignee','objective','audience','priority','publishedUrl','notes','startDate','endDate','budget','spend','revenue','conversions','clicks','impressions'];
const text = (value, max = 4000) => typeof value === 'string' ? value.trim().slice(0,max) : '';
// Operational briefing for authenticated teammates; omit campaign financials, creative details and private notes.
export async function marketingDashboardSummary(request, db) {
  if (request.method !== 'GET') throw new ProductError('Method not allowed.',405);
  await db.prepare('CREATE TABLE IF NOT EXISTS shelfrelay_marketing (id TEXT PRIMARY KEY, record TEXT NOT NULL, updated_at INTEGER NOT NULL)').run();
  const rows = await db.prepare('SELECT record FROM shelfrelay_marketing ORDER BY updated_at DESC LIMIT 2000').all();
  const keys = ['id','title','type','format','pillar','status','store','platform','scheduled','timezone','startDate','endDate','assignee','priority','updatedAt'];
  return { records: rows.results.map(row => {const record=JSON.parse(row.record);return Object.fromEntries(keys.map(key=>[key,record[key]??'']));}) };
}
export function canDeleteMarketingRecord(viewer, record) {
  return Boolean(viewer && record && (viewer.role === 'admin' || (['Post','Product promotion','Paid campaign'].includes(record.type) && stages.includes(record.status) && record.status !== 'Published')));
}
export async function marketingRoute(request, db, viewer, readBody) {
  if (request.method === 'GET' && !canMarket(viewer)) throw new ProductError('Marketing access is required.',403);
  await db.prepare('CREATE TABLE IF NOT EXISTS shelfrelay_marketing (id TEXT PRIMARY KEY, record TEXT NOT NULL, updated_at INTEGER NOT NULL)').run();
  if (request.method === 'GET') {
    const rows = await db.prepare('SELECT record FROM shelfrelay_marketing ORDER BY updated_at DESC LIMIT 2000').all();
    return { records: rows.results.map(row => JSON.parse(row.record)) };
  }
  if (request.method !== 'POST') throw new ProductError('Method not allowed.',405);
  const input = await readBody(request, 32768);
  if (!input || typeof input !== 'object') throw new ProductError('Invalid marketing record.');
  if (input.action !== 'delete' && !canMarket(viewer)) throw new ProductError('Marketing access is required.',403);
  if (input.action === 'delete' && (!text(input.id,80) || text(input.id,80) !== input.id)) throw new ProductError('Choose a marketing item to delete.');
  const id = text(input.id,80) || crypto.randomUUID();
  const existing = await db.prepare('SELECT record FROM shelfrelay_marketing WHERE id = ?').bind(id).first();
  const previous = existing ? JSON.parse(existing.record) : null;
  if (input.action === 'delete') {
    if (!previous) throw new ProductError('This marketing item is no longer available.',404);
    if (!canDeleteMarketingRecord(viewer, previous)) throw new ProductError('Only an administrator can delete published items or creative asset records.',403);
    if (input.updatedAt !== previous.updatedAt) throw new ProductError('This item changed. Refresh before deleting.',409);
    const result = await db.prepare('DELETE FROM shelfrelay_marketing WHERE id = ? AND updated_at = ?').bind(id,previous.updatedAt).run();
    if (!result.meta.changes) throw new ProductError('This item changed. Refresh before deleting.',409);
    return { ok:true };
  }
  if (!types.includes(input.type) || !stages.includes(input.status) || !text(input.title,180)) throw new ProductError('Choose a valid title, workflow category and status.');
  // Older clients may omit the new metadata; preserve it rather than erase it.
  input.format ??= previous?.format ?? '';
  input.pillar ??= previous?.pillar ?? '';
  if (input.format !== '' && !formats.includes(input.format)) throw new ProductError('Choose a valid format.');
  if (input.pillar !== '' && !pillars.includes(input.pillar)) throw new ProductError('Choose a valid content pillar.');
  if (['Approved','Scheduled','Published'].includes(input.status) && viewer.role !== 'admin') {
    if (!previous || !['Approved','Scheduled','Published'].includes(previous.status)) throw new ProductError('Administrator approval is required.',403);
    // Approved content cannot be modified by a non-admin without returning it for review.
    if (fields.some(key => !['publishedUrl','spend','revenue','conversions','clicks','impressions'].includes(key) && text(input[key]) !== text(previous[key])) || input.type !== previous.type) throw new ProductError('Return edited content to For Review before saving.',403);
  }
  if (input.status === 'Scheduled' && (!input.scheduled || !input.timezone)) throw new ProductError('Scheduled items need a date, time and timezone.');
  if (input.scheduled && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.scheduled)) throw new ProductError('Enter a valid schedule date and time.');
  if (input.timezone) { try { new Intl.DateTimeFormat('en',{timeZone:input.timezone}); } catch { throw new ProductError('Enter a valid IANA timezone, such as Asia/Manila.'); } }
  const record = { id, type:input.type, status:input.status, ...Object.fromEntries(fields.map(key=>[key,text(input[key])])), updatedAt:Date.now(), updatedBy:viewer.id, createdBy:previous?.createdBy ?? viewer.id };
  record.title=text(input.title,180);
  for(const key of ['asset','publishedUrl']) if(record[key]) { try { const url=new URL(record[key]); if(url.protocol!=='https:' || url.username || url.password) throw Error(); } catch { throw new ProductError('Use a valid HTTPS link.'); } }
  for(const key of ['budget','spend','revenue','conversions','clicks','impressions']) if(record[key] && (!Number.isFinite(Number(record[key])) || Number(record[key])<0)) throw new ProductError('Metrics must be non-negative numbers.');
  if(previous && input.updatedAt !== previous.updatedAt) throw new ProductError('This item changed. Refresh and try again.',409);
  if(previous) {
    const result=await db.prepare('UPDATE shelfrelay_marketing SET record=?, updated_at=? WHERE id=? AND updated_at=?').bind(JSON.stringify(record),record.updatedAt,id,previous.updatedAt).run();
    if(!result.meta.changes) throw new ProductError('This item changed. Refresh and try again.',409);
  } else await db.prepare('INSERT INTO shelfrelay_marketing (id, record, updated_at) VALUES (?,?,?)').bind(id,JSON.stringify(record),record.updatedAt).run();
  return { record };
}