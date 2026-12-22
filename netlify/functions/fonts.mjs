import { getStore } from '@netlify/blobs';

export const config = { path: '/api/fonts' };

export default async req => {
  const store = getStore({ name: 'fonts', consistency: 'strong' });
  const q = new URL(req.url).searchParams;
  const id = q.get('id');
  const admin = !!process.env.ADMIN_KEY && req.headers.get('x-admin-key') === process.env.ADMIN_KEY;
  const deny = (msg, status) => new Response(msg, { status });

  if (req.method === 'GET' && id) {
    const found = await store.getWithMetadata(id, { type: 'arrayBuffer' });
    if (!found || (!found.metadata.ok && !admin)) return deny('Not found', 404);
    return new Response(found.data, { headers: { 'content-type': 'font/otf', 'content-disposition': `attachment; filename="${found.metadata.name}.otf"` } });
  }
  if (req.method === 'GET') {
    const { blobs } = await store.list();
    const all = await Promise.all(blobs.map(async b => ({ id: b.key, ...(await store.getMetadata(b.key))?.metadata })));
    return Response.json(all.filter(f => admin || f.ok).reverse());
  }
  if (req.method === 'POST' && !id) {
    const data = await req.arrayBuffer();
    if (data.byteLength > 3e6 || new TextDecoder().decode(data.slice(0, 4)) !== 'OTTO') return deny('Not a valid font', 400);
    const name = (q.get('name') || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 40).replace(/tamilchrist$/i, '') + 'tamilchrist';
    await store.set(`${Date.now()}-${crypto.randomUUID().slice(0, 8)}`, data, { metadata: { name, ok: false, reports: 0 } });
    return Response.json({ name });
  }
  // report (anyone), approve or delete (admin)
  const action = q.get('action');
  if (req.method !== 'POST' || (action !== 'report' && !admin)) return deny('Not allowed', 403);
  if (action === 'delete') { await store.delete(id); return Response.json({}); }
  const found = await store.getWithMetadata(id, { type: 'arrayBuffer' });
  if (!found) return deny('Not found', 404);
  const metadata = { ...found.metadata };
  if (action === 'approve') { metadata.ok = true; metadata.reports = 0; }
  else if (action === 'report') metadata.reports++;
  await store.set(id, found.data, { metadata });
  return Response.json({});
};
