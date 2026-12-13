const { MongoClient, ObjectId } = require('mongodb');

let clientPromise;
function getClient() {
  if (!process.env.MONGODB_URI) return null;
  if (!clientPromise) {
    clientPromise = new MongoClient(process.env.MONGODB_URI).connect();
  }
  return clientPromise;
}
async function col() {
  const p = getClient();
  if (!p) return null;
  const client = await p;
  return client.db('drsaad').collection('bookings');
}
function isAdmin(req) {
  return process.env.ADMIN_PASSWORD && req.headers['x-admin-password'] === process.env.ADMIN_PASSWORD;
}
const clean = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

module.exports = async (req, res) => {
  try {
    const bookings = await col();
    if (!bookings) return res.status(503).json({ ok: false, error: 'database_not_configured' });

    if (req.method === 'POST') {
      const b = req.body || {};
      const doc = {
        name: clean(b.name, 80),
        phone: clean(b.phone, 30),
        petType: clean(b.petType, 30),
        petAge: clean(b.petAge, 40),
        concern: clean(b.concern, 80),
        details: clean(b.details, 1000),
        status: 'pending',
        createdAt: new Date(),
      };
      if (!doc.name || !doc.phone) return res.status(400).json({ ok: false, error: 'name_phone_required' });
      const r = await bookings.insertOne(doc);
      return res.status(201).json({ ok: true, id: String(r.insertedId) });
    }

    if (!isAdmin(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });

    if (req.method === 'GET') {
      const list = await bookings.find({}).sort({ createdAt: -1 }).limit(200).toArray();
      return res.json({ ok: true, bookings: list.map(d => ({ ...d, _id: String(d._id) })) });
    }
    if (req.method === 'PATCH') {
      const { id, status } = req.body || {};
      if (!['pending', 'confirmed', 'done', 'cancelled'].includes(status)) {
        return res.status(400).json({ ok: false, error: 'bad_status' });
      }
      await bookings.updateOne({ _id: new ObjectId(id) }, { $set: { status } });
      return res.json({ ok: true });
    }
    if (req.method === 'DELETE') {
      const { id } = req.body || {};
      await bookings.deleteOne({ _id: new ObjectId(id) });
      return res.json({ ok: true });
    }
    return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  } catch (e) {
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
};
