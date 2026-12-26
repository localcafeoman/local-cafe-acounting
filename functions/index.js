/* Local Cafe: online payment through Amwal Pay (Oman).
   The secure key never reaches the phone: it is read here from Firestore (paykeys/amwal: the owner can write it, nobody can read it from an app),
   the order amount is taken from the order saved in Firestore, and an order is marked paid only after
   Amwal confirms the payment (its own API, or a response signed with the secure key).

   One HTTPS function, three paths:
     POST /start  {id, back}      -> SmartBox settings + SecureHash for that order
     POST /verify {id, data?}     -> checks the payment and marks the order paid
     GET|POST /return?o=<id>      -> Amwal sends the customer here after paying; checks, then sends them back to the app
*/
const {onRequest} = require('firebase-functions/v2/https');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore} = require('firebase-admin/firestore');
const crypto = require('crypto');

initializeApp();
const db = getFirestore();
const REGION = 'me-central1';

const HOSTS = {
  test: {api: 'https://test.amwalpg.com:14443', script: 'https://test.amwalpg.com:7443/js/SmartBox.js?v=1.1'},
  live: {api: 'https://webhook.amwalpg.com', script: 'https://checkout.amwalpg.com/js/SmartBox.js?v=1.1'}
};
const CALLBACK_FIELDS = ['amount', 'currencyId', 'customerId', 'customerTokenId', 'merchantId', 'merchantReference', 'responseCode', 'terminalId', 'transactionId', 'transactionTime'];

/* HMAC-SHA256 over "k=v&k=v" (keys A→Z), key = hex secure key, result in upper-case hex. */
function sign(params, hexKey) {
  const data = Object.keys(params).sort().map(k => `${k}=${params[k] ?? ''}`).join('&');
  return crypto.createHmac('sha256', Buffer.from(String(hexKey).trim(), 'hex')).update(data, 'utf8').digest('hex').toUpperCase();
}
const same = (a, b) => { const x = Buffer.from(String(a || '').toUpperCase()), y = Buffer.from(String(b || '').toUpperCase()); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const omr = n => (Math.round(+n * 1000) / 1000).toFixed(3);
const utcStamp = (d = new Date()) => d.toISOString().replace(/[-:T]/g, '').slice(0, 14); // yyyyMMddHHmmss

async function config() {
  const [a, b] = await Promise.all([db.doc('pay/amwal').get(), db.doc('paykeys/amwal').get()]);
  const c = {...(a.data() || {}), key: (b.data() || {}).key};
  if (!c.mid || !c.tid || !c.key) throw Object.assign(new Error('Amwal Pay is not set up'), {code: 503});
  return {mid: String(c.mid).trim(), tid: String(c.tid).trim(), key: String(c.key).trim(), env: c.live ? 'live' : 'test'};
}

/* Item options (size, milk, extras...): the same defaults as the app, unless staff saved their own in settings/opts. */
const OPT_DEF = {}; /* option groups belong to one item each (own); old shared groups are ignored */
async function optPrices() {
  const d = (await db.doc('settings/opts').get()).data();
  if (!d || !d.g) return OPT_DEF;
  const o = {}; for (const [k, g] of Object.entries(d.g)) if (g && g.own) o[k] = {own: g.own, multi: !!g.multi, def: +g.def || 0, n: (g.v || []).map(c => c.n || ''), p: (g.v || []).map(c => +c.p || 0)}; return o;
}
/* The lowest a line may cost: menu price plus the chosen options (a cheaper size lowers it). */
function linePrice(p, sel, op, pid) {
  let x = +p.price || 0;
  for (const [k, v] of Object.entries(sel || {})) { const t = op[k]; if (!t || (pid && t.own && t.own !== pid)) continue; /* another item's option can't change this price */ const pick = t.multi ? [...new Set((Array.isArray(v) ? v : [v]).map(Number))] : [Array.isArray(v) ? v[0] : v]; for (const i of pick) x += +t.p[+i] || 0; }
  return Math.max(0, x);
}

/* What staff read on the order (item name and options) must be what was priced: a changed phone could send water's id under the name «لاتيه».
   The label is built the same way as optLabel in app.js; saved maps come back in another order, so the parts are compared sorted. */
function optLabel(sel, op) {
  const out = [];
  for (const [k, v] of Object.entries(sel || {})) { const t = op[k]; if (!t) continue; if (Array.isArray(v)) v.forEach(i => t.n[i] !== undefined && out.push(t.n[i])); else if (v !== t.def && t.n[v]) out.push(k === 'sugar' ? 'سكر ' + t.n[v] : t.n[v]); }
  return out.join(' · ');
}
const labelSet = t => String(t || '').split(' · ').sort().join(' · ');
const sameItem = (i, p, op) => i.name === p.name && labelSet(i.opts) === labelSet(optLabel(i.sel, op)) && Object.keys(i.sel || {}).every(k => !op[k] || op[k].own === i.pid);

/* A quantity is a whole number from 1 to 99 (a phone could send 0.01 or -2 to lower the price). */
const okQty = q => Number.isInteger(+q) && +q >= 1 && +q <= 99;

/* What the customer must pay. A gift is re-priced from the menu so nobody can lower it from the phone. */
async function amountOf(o) {
  if (o.giftFor) {
    const g = (await db.doc('gifts/' + o.giftFor).get()).data();
    if (!g || !Array.isArray(g.items) || !g.items.length) throw Object.assign(new Error('gift not found'), {code: 400});
    let sum = 0;
    for (const i of g.items) { if (!okQty(i.qty)) throw Object.assign(new Error('bad quantity'), {code: 400}); const p = (await db.doc('products/' + i.pid).get()).data(); if (!p) throw Object.assign(new Error('item missing'), {code: 400}); sum += (+p.price || 0) * (+i.qty || 0); }
    return +omr(sum);
  }
  /* A normal order: every line must cost at least the menu price with its chosen options, and the total must match the lines. */
  const items = Array.isArray(o.items) ? o.items : [];
  if (!items.length) throw Object.assign(new Error('empty order'), {code: 400});
  let sub = 0; const op = await optPrices();
  for (const i of items) {
    const p = (await db.doc('products/' + i.pid).get()).data();
    if (!p || +i.price + 0.0005 < linePrice(p, i.sel, op, i.pid) || !okQty(i.qty) || !sameItem(i, p, op)) throw Object.assign(new Error('price changed, please order again'), {code: 409});
    if (p.soldOut && p.soldOut === new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10)) throw Object.assign(new Error('sold out: ' + (p.name || '')), {code: 409});
    /* stock: what staff screens counted since the quantity was set, plus this order, must stay within dq */
    if (p.dq !== undefined && p.dq !== null && p.dq !== '') { const used = p.sold && p.sold.at === p.dqAt ? +p.sold.n || 0 : 0; const want = items.filter(x => x.pid === i.pid).reduce((a, x) => a + (+x.qty || 0), 0); if (used + want > +p.dq) throw Object.assign(new Error('sold out: ' + (p.name || '')), {code: 409}); }
    sub += +i.price * +i.qty;
  }
  const disc = Math.min(sub, Math.max(0, +o.disc || 0));
  if (disc > 0) {
    const c0 = o.coupon ? (await db.doc('coupons/' + o.coupon).get()).data() : null;
    /* the same checks as the app: active, not expired, minimum order reached */
    const c = c0 && c0.active && !(c0.expires && c0.expires < new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10)) && sub + 0.0005 >= (+c0.min || 0) ? c0 : null;
    const max = !c ? 0 : c.type === 'percent' ? sub * (+c.value || 0) / 100 : Math.min(sub, +c.value || 0);
    if (disc > max + 0.0005) throw Object.assign(new Error('discount not valid'), {code: 409});
  }
  let giftUse = Math.max(0, +o.giftUse || 0);
  if (giftUse > 0) {
    const g = o.gift ? (await db.doc('gifts/' + o.gift).get()).data() : null;
    if (!g || giftUse > (+g.balance || 0) + 0.0005 + (o.giftDone ? giftUse : 0)) throw Object.assign(new Error('gift not valid'), {code: 409});
  }
  const total = sub - disc - giftUse;
  if (Math.abs(total - (+o.total || 0)) > 0.0015) throw Object.assign(new Error('total does not match'), {code: 409});
  return +omr(total);
}

const okBack = u => { try { const x = new URL(u); return (x.protocol === 'https:' && (x.hostname.endsWith('.github.io') || x.hostname === 'localcafeom.com' || x.hostname === 'www.localcafeom.com' || x.hostname.endsWith('.web.app') || x.hostname.endsWith('.firebaseapp.com'))) || (process.env.FUNCTIONS_EMULATOR === 'true' && /^(127\.0\.0\.1|localhost)$/.test(x.hostname)); } catch (e) { return false; } };

async function start(req, res) {
  const {id, back} = req.body || {};
  if (!id || typeof id !== 'string') return res.status(400).json({error: 'id'});
  const ref = db.doc('orders/' + id); const snap = await ref.get(); const o = snap.data();
  if (!o) return res.status(404).json({error: 'order'});
  if (o.paid) return res.json({paid: true});
  if (o.pay !== 'online' || o.status === 'cancelled') return res.status(400).json({error: 'not an online order'});
  if (o.payRef) { const r = await confirm(id).catch(() => null); if (r && r.ok) return res.json({paid: true}); } // paid on an earlier try
  const c = await config(); const amount = await amountOf(o);
  if (amount < 0.1) return res.status(400).json({error: 'amount below 0.100'});
  const mref = `${id}-${Date.now().toString(36)}`; const when = new Date().toISOString();
  const SecureHash = sign({Amount: omr(amount), CurrencyId: 512, MerchantId: c.mid, MerchantReference: mref, RequestDateTime: when, SessionToken: '', TerminalId: c.tid}, c.key);
  await ref.update({payRef: mref, payAmount: amount, payEnv: c.env, ...(back && okBack(back) ? {payBack: back} : {})});
  const self = `https://${REGION}-${process.env.GCLOUD_PROJECT}.cloudfunctions.net/amwal`;
  res.json({script: HOSTS[c.env].script, box: {MID: c.mid, TID: c.tid, CurrencyId: 512, AmountTrxn: omr(amount), MerchantReference: mref, LanguageId: req.body.lang === 'en' ? 'en' : 'ar', PaymentViewType: 1, TrxDateTime: when, SessionToken: '', SecureHash, ReturnUrl: `${self}/return?o=${encodeURIComponent(id)}`, ContactInfoType: 4}});
}

/* Ask Amwal which payments exist for this order reference. */
async function lookup(c, mref) {
  const body = {merchantId: +c.mid || c.mid, merchantReference: mref, requestDateTime: utcStamp()};
  body.secureHashValue = sign(body, c.key);
  const r = await fetch(HOSTS[c.env].api + '/Transaction/GetByMerchantReference', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => null);
  if (!j || !j.success) return null; // API not enabled or rejected: caller falls back to the signed response
  return Array.isArray(j.data) ? j.data : [];
}

/* Confirm the payment for an order and mark it paid. data = the response Amwal gave the customer (optional). */
async function confirm(id, data) {
  const ref = db.doc('orders/' + id); const o = (await ref.get()).data();
  if (!o) return {ok: false, why: 'order'};
  if (o.paid) return o.status === 'cancelled' ? {ok: false, why: 'cancelled', o} : {ok: true, o};
  if (!o.payRef) return {ok: false, why: 'not started', o};
  const c = await config(); const want = +o.payAmount;
  /* The order may have changed after the payment box opened (pay method or items): then the money paid is not for this order. */
  const stale = o.pay !== 'online' || (!o.giftFor && Math.abs((+o.total || 0) - want) > 0.0015);
  let txn = null;
  const list = await lookup(c, o.payRef).catch(() => null);
  if (list) txn = list.find(t => String(t.responseCode) === '00' && !t.isRefunded && Math.abs(+t.amount - want) < 0.0005 && (!t.merchantReference || t.merchantReference === o.payRef));
  if (!txn && data && data.secureHashValue) {
    const f = {}; for (const k of CALLBACK_FIELDS) if (data[k] !== undefined && data[k] !== null) f[k] = data[k];
    if (same(sign(f, c.key), data.secureHashValue) && String(f.responseCode) === '00' && f.merchantReference === o.payRef && Math.abs(+f.amount - want) < 0.0005) txn = {id: f.transactionId, via: 'signed response'};
  }
  if (!txn) return {ok: false, why: 'not paid', o};
  const now = Date.now(); const upd = {paid: true, paidAt: now, payTxn: String(txn.id || txn.idN || txn.transactionId || ''), payTxnInfo: JSON.stringify(txn).slice(0, 1500)};
  /* Read the order again inside the transaction: it may have been cancelled, or confirmed by another call, meanwhile. */
  const done = await db.runTransaction(async tx => {
    const x = (await tx.get(ref)).data(); if (!x) return 'order'; if (x.paid) return x.status === 'cancelled' ? 'cancelled' : 'paid';
    if (x.status === 'cancelled') { tx.update(ref, {...upd, refundPending: true}); return 'refund'; } /* paid after it was cancelled: staff see it until the money is back */
    if (stale) { tx.update(ref, {payIssue: `دفع ${omr(want)} أونلاين لكن الطلب تغيّر بعدها (${o.pay} · ${omr(o.total)}). راجع الطلب`, payTxn: upd.payTxn}); return 'order changed'; }
    if (x.giftFor) { tx.update(db.doc('gifts/' + x.giftFor), {status: 'active', paid: true, amount: want, balance: want, by: 'Amwal Pay', paidAt: now}); Object.assign(upd, {status: 'delivered', t_delivered: now, total: want, sub: want}); }
    tx.update(ref, upd); return 'paid';
  });
  if (done === 'refund') { await refundOrder(ref, {...o, ...upd}, c); return {ok: false, why: 'cancelled', o}; }
  return done === 'paid' ? {ok: true, o: {...o, ...upd}} : {ok: false, why: done, o};
}

/* Give the money back through Amwal: void first (same day, before settlement), then refund. Returns {ok, via, msg}. */
async function refundTxn(c, o) {
  let t = {}; try { t = JSON.parse(o.payTxnInfo || '{}'); } catch (e) {}
  const guid = [t.transactionId, t.id, o.payTxn].map(x => String(x || '')).find(x => /^[0-9a-f-]{32,36}$/i.test(x));
  const idn = [t.idN, t.transactionIdN, t.idn].map(x => String(x || '')).find(x => /^\d+$/.test(x));
  const tid = String(t.transactionId || t.id || o.payTxn || guid || idn || '');
  if (!tid) return {ok: false, msg: 'no transaction id'};
  const msgs = [];
  for (const kind of ['Void', 'Refund']) {
    const body = {transactionId: tid, transactionIdentifierValue: idn || guid || tid, transactionIdentifierType: idn ? 1 : 2, requestDateTime: utcStamp(), terminalId: +c.tid || c.tid, merchantId: +c.mid || c.mid, currencyCode: '512', amount: omr(o.payAmount)};
    body.secureHashValue = sign(body, c.key);
    try {
      const r = await fetch(HOSTS[c.env].api + '/Execute/' + kind, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
      const j = await r.json().catch(() => null);
      if (j && j.success && String(j.responseCode) === '00') return {ok: true, via: kind, ref: String(j.data?.transactionId || '')};
      msgs.push(kind + ': ' + ((j && (j.message || (j.errorList || []).join(' '))) || r.status));
    } catch (e) { msgs.push(kind + ': ' + e.message); }
  }
  return {ok: false, msg: msgs.join(' | ').slice(0, 300)};
}

/* Refund a cancelled order and note the result; when Amwal refuses, refundPending keeps it on the staff screen. */
async function refundOrder(ref, o, c) {
  let r; try { r = await refundTxn(c || await config(), o); } catch (e) { r = {ok: false, msg: e.message}; }
  await ref.update(r.ok ? {refunded: true, refundPending: false, refundedAt: Date.now(), refundBy: 'Amwal ' + r.via, refundRef: r.ref || ''} : {refundPending: true, refundError: r.msg || ''});
  return !!r.ok;
}

/* The customer cancels their own order. Allowed only while it is still new (preparing not started).
   A paid online order is refunded through Amwal; if Amwal refuses, the order is flagged for the staff to refund by hand. */
async function cancelOrder(id) {
  const ref = db.doc('orders/' + id);
  const o = await db.runTransaction(async tx => {
    const x = (await tx.get(ref)).data();
    if (!x) throw Object.assign(new Error('order'), {code: 404});
    if (x.status === 'cancelled') return null;
    if (x.status !== 'new' || x.source !== 'qr' || x.giftFor) throw Object.assign(new Error('too late'), {code: 409});
    const cRef = x.coupon ? db.doc('coupons/' + x.coupon) : null, cp = cRef && (await tx.get(cRef)).data();
    if (cp) tx.update(cRef, {used: Math.max(0, (+cp.used || 0) - 1)}); /* the coupon (maybe bought with points) can be used again */
    tx.update(ref, {status: 'cancelled', t_cancelled: Date.now(), cancelBy: 'customer'});
    return x;
  });
  if (!o) return {cancelled: true};
  if (o.pay === 'online' && o.paid) return {cancelled: true, refunded: await refundOrder(ref, o)};
  if (o.pay === 'online' && o.payRef) { /* maybe paid a moment ago and not confirmed yet: confirm() sends it back */
    await confirm(id).catch(e => console.warn('cancel check', e.message)); const x = (await ref.get()).data() || {};
    if (x.paid) return {cancelled: true, refunded: !!x.refunded};
  }
  return {cancelled: true};
}

const backTo = (o, id) => { const base = o && o.payBack && okBack(o.payBack) ? o.payBack.split('#')[0] : ''; return base ? `${base}#${o.giftFor ? 'gift-' + o.giftFor : 'track-' + id}` : ''; };

exports.amwal = onRequest({region: REGION, cors: true, maxInstances: 5, timeoutSeconds: 30}, async (req, res) => {
  try {
    const path = req.path.replace(/\/+$/, '');
    if (path.endsWith('/start') && req.method === 'POST') return await start(req, res);
    if (path.endsWith('/cancel') && req.method === 'POST') { try { return res.json(await cancelOrder(String(req.body?.id || ''))); } catch (e) { if ([404, 409].includes(e.code)) return res.status(e.code).json({error: e.message}); throw e; } }
    if (path.endsWith('/verify') && req.method === 'POST') { const r = await confirm(String(req.body?.id || ''), req.body?.data); return res.json({paid: r.ok, why: r.why}); }
    if (path.endsWith('/return')) {
      const id = String(req.query.o || ''); const data = {...req.query, ...(typeof req.body === 'object' ? req.body : {})};
      const r = await confirm(id, data); const url = backTo(r.o, id);
      return url ? res.redirect(302, url) : res.status(r.ok ? 200 : 402).send(r.ok ? 'تم الدفع، ارجع للتطبيق' : 'لم يكتمل الدفع');
    }
    res.status(404).json({error: 'not found'});
  } catch (e) {
    console.error(e);
    const st = [400, 409, 503].includes(e.code) ? e.code : 500;
    res.status(st).json({error: st === 503 ? 'not set up' : st === 409 ? e.message : 'failed'});
  }
});

exports._test = {sign, utcStamp, linePrice};

/* ---------- Daily report by email ----------
   Every night at 00:00 Oman time it emails the day that just ended (orders, sales, payments, gifts, best sellers).
   Settings (owner only): report/mail {on, to, from}; the Gmail app password sits in paykeys/mail {pass} (never readable from an app).
   POST /report-now with the owner's sign-in token sends today's report at once, as a test. */
const {onSchedule} = require('firebase-functions/v2/scheduler');
const {getAuth} = require('firebase-admin/auth');
/* Time zone + currency come from Settings › الهوية والألوان والعملة (settings/main tzOff, cur, dec). Default: Oman. */
let OM = 4 * 3600e3, CUR = 'ر.ع', DEC = 3;
async function loadZone() { const st = (await db.doc('settings/main').get()).data() || {}; OM = (st.tzOff != null ? +st.tzOff : 4) * 3600e3; CUR = st.cur || 'ر.ع'; DEC = st.dec === 2 ? 2 : 3; return st; }
const fmt = n => (Math.round(+n * 1000) / 1000).toFixed(DEC);
const omDay = t => new Date(t + OM).toISOString().slice(0, 10);
const dayRange = key => { const a = Date.parse(key + 'T00:00:00Z') - OM; return [a, a + 864e5]; };
const PAYN = {cash: 'نقدي', card: 'شبكة', bank: 'تحويل بنكي', online: 'أونلاين', atcar: 'عند الاستلام', gift: 'هدية'};
const OTN = {car: 'سيارة', table: 'طاولة', delivery: 'توصيل'};
const esc2 = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

async function buildReport(key) {
  const [a, b] = dayRange(key);
  const [os, gs, st] = await Promise.all([db.collection('orders').where('at', '>=', a).where('at', '<', b).get(), db.collection('gifts').where('at', '>=', a).where('at', '<', b).get(), db.doc('settings/main').get()]);
  const orders = os.docs.map(d => d.data()); const cafe = (st.data() || {}).name || 'المقهى';
  const unpaidOnline = o => o.pay === 'online' && !o.paid; /* customer or cashier: not a sale until Amwal confirms */
  const valid = orders.filter(o => o.status !== 'cancelled' && !o.giftFor && !unpaidOnline(o));
  const r = {cafe, key, n: valid.length, gross: 0, disc: 0, net: 0, vat: 0, giftUse: 0, pay: {}, types: {}, items: {}, cancelled: 0, cancelledV: 0, abandoned: orders.filter(unpaidOnline).length, open: valid.filter(o => ['new', 'preparing', 'ready'].includes(o.status)).length};
  for (const o of valid) {
    r.gross += +o.sub || 0; r.disc += +o.disc || 0; r.net += (+o.total || 0) + (+o.giftUse || 0); r.vat += +o.vat || 0; r.giftUse += +o.giftUse || 0;
    if (+o.total) r.pay[o.pay] = (r.pay[o.pay] || 0) + +o.total;
    const t = o.source === 'pos' ? 'كاشير' : OTN[o.otype || 'car'] || 'سيارة'; r.types[t] = (r.types[t] || 0) + 1;
    for (const l of o.items || []) { const x = r.items[l.name] ||= {q: 0, v: 0}; x.q += +l.qty || 0; x.v += (+l.qty || 0) * (+l.price || 0); }
  }
  if (r.giftUse) r.pay.gift = r.giftUse;
  for (const o of orders.filter(o => o.status === 'cancelled' && !o.giftFor)) { r.cancelled++; r.cancelledV += (+o.total || 0) + (+o.giftUse || 0); }
  const bought = orders.filter(o => o.giftFor && o.paid && o.status !== 'cancelled');
  const staffG = gs.docs.map(d => d.data()).filter(g => !g.items && g.paid);
  r.giftsSold = bought.length + staffG.length; r.giftsSoldV = bought.reduce((s, o) => s + (+o.total || 0), 0) + staffG.reduce((s, g) => s + (+g.amount || 0), 0);
  r.giftsWaiting = orders.filter(o => o.giftFor && !o.paid && o.status === 'new').length;
  r.top = Object.entries(r.items).sort((x, y) => y[1].q - x[1].q).slice(0, 8);
  return r;
}

function reportHTML(r) {
  const m = n => fmt(n) + ' ' + CUR;
  const row = (k, v, bold) => `<tr><td style="padding:8px 10px;border-bottom:1px solid #eee">${k}</td><td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:left;${bold ? 'font-weight:700' : ''}">${v}</td></tr>`;
  const box = (title, rows) => `<h3 style="margin:22px 0 8px;color:#1f3a5f;font-size:16px">${title}</h3><table style="width:100%;border-collapse:collapse;background:#fff;border-radius:10px">${rows}</table>`;
  return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#f6f3ec;padding:18px;color:#222"><div style="max-width:560px;margin:auto">
  <h2 style="margin:0 0 4px;color:#930918">${esc2(r.cafe)}: تقرير يوم ${r.key}</h2><p style="margin:0;color:#777;font-size:13px">من 12:00 الصبح إلى 11:59 بالليل (توقيت المقهى)</p>
  ${box('المبيعات', row('عدد الطلبات', r.n) + row('صافي المبيعات', m(r.net), 1) + row('قبل الخصم', m(r.gross)) + row('الخصومات', m(r.disc)) + row('منها ضريبة', m(r.vat)) + (r.open ? row('طلبات ما خلصت بعد', r.open) : ''))}
  ${box('طرق الدفع', Object.entries(r.pay).map(([k, v]) => row(PAYN[k] || k, m(v))).join('') || row('لا يوجد', '—'))}
  ${box('أنواع الطلب', Object.entries(r.types).map(([k, v]) => row(k, v)).join('') || row('لا يوجد', '—'))}
  ${box('الهدايا', row('بطاقات مباعة', `${r.giftsSold} · ${m(r.giftsSoldV)}`) + row('مستخدم من الهدايا', m(r.giftUse)) + (r.giftsWaiting ? row('بانتظار التفعيل', r.giftsWaiting) : ''))}
  ${box('الأكثر طلباً', r.top.map(([k, x]) => row(`${esc2(k)} × ${x.q}`, m(x.v))).join('') || row('لا يوجد', '—'))}
  ${r.cancelled || r.abandoned ? box('ملاحظات', (r.cancelled ? row('طلبات ملغية', `${r.cancelled} · ${m(r.cancelledV)}`) : '') + (r.abandoned ? row('طلبات أونلاين ما اندفعت', r.abandoned) : '')) : ''}
  <p style="color:#999;font-size:12px;margin-top:22px">رسالة تلقائية من نظام ${esc2(r.cafe)}. لإيقافها: الإعدادات › التقرير اليومي بالإيميل.</p></div></div>`;
}

async function sendReport(key, force) {
  const [c, k] = await Promise.all([db.doc('report/mail').get(), db.doc('paykeys/mail').get()]);
  const cf = c.data() || {}; const pass = (k.data() || {}).pass;
  if (!force && !cf.on) return {sent: false, why: 'off'};
  if (!cf.to || !cf.from || !pass) throw Object.assign(new Error('mail not set up'), {code: 503});
  const r = await buildReport(key);
  const nodemailer = require('nodemailer');
  const tr = nodemailer.createTransport({service: 'gmail', auth: {user: cf.from, pass: String(pass).replace(/\s+/g, '')}});
  await tr.sendMail({from: `"${r.cafe}" <${cf.from}>`, to: cf.to, subject: `تقرير ${r.cafe} · ${key} · ${fmt(r.net)} ${CUR}`, html: reportHTML(r)});
  await db.doc('report/mail').set({lastSent: Date.now(), lastDay: key}, {merge: true});
  return {sent: true, net: r.net, n: r.n};
}

/* Runs every hour and sends at midnight in the café's own time zone. */
exports.dailyReport = onSchedule({schedule: '0 * * * *', timeZone: 'UTC', region: REGION, retryCount: 1}, async () => {
  await loadZone(); if (new Date(Date.now() + OM).getUTCHours() !== 0) return;
  await sendReport(omDay(Date.now() - 3600e3)); /* the day that just ended */
});

exports.reportNow = onRequest({region: REGION, cors: true, maxInstances: 2}, async (req, res) => {
  try {
    const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const u = await getAuth().verifyIdToken(tok).catch(() => null);
    const s = u && (await db.doc('staff/' + u.uid).get()).data();
    if (!s || s.role !== 'owner' || s.active !== true) return res.status(403).json({error: 'owner only'});
    await loadZone(); res.json(await sendReport(omDay(Date.now()), true));
  } catch (e) { console.error(e); res.status(e.code === 503 ? 503 : 500).json({error: e.code === 503 ? 'not set up' : String(e.message || 'failed').slice(0, 120)}); }
});
exports._test.buildReport = buildReport; exports._test.reportHTML = reportHTML; exports._test.omDay = omDay;

/* ---------- Order notifications to the customer's phone (Web Push, free) ----------
   The keys (VAPID) are made here the first time: the private one sits in paykeys/vapid (no app can read it).
   Subscriptions sit in pushsubs/{orderId}, which no app can read either.
     GET  /key                     -> the public key the phone needs to subscribe
     POST /sub    {id, sub, back}  -> saves the phone's subscription for that order
     POST /points {ids}            -> the loyalty balance behind the customer's own orders (see pointsOf)
     POST /notify {id}  (staff sign-in token) -> sends the order's current status to the customer */
const STAFF_ROLES_OK = s => s && s.active === true;
async function vapid() {
  const ref = db.doc('paykeys/vapid'); const d = (await ref.get()).data();
  if (d && d.pub && d.priv) return d;
  const k = require('web-push').generateVAPIDKeys(); const v = {pub: k.publicKey, priv: k.privateKey, at: Date.now()};
  try { await ref.create(v); return v; } catch (e) { return (await ref.get()).data(); } /* another call made them first */
}
const OT_TO = {car: 'لسيارتك', table: 'لطاولتك', delivery: 'لعنوانك'};
function pushText(o) {
  const n = o.no ? ` رقم ${o.no}` : '';
  return {preparing: `طلبك${n} قيد التحضير الحين ☕`, ready: `طلبك${n} جاهز وفي الطريق ${OT_TO[o.otype || 'car'] || OT_TO.car} 🎉`, delivered: 'تم تسليم طلبك، بالعافية! ☕ قيّم تجربتك معنا', cancelled: `تم إلغاء طلبك${n}`}[o.status] || '';
}
async function notifyOrder(id) {
  const [od, sd] = await Promise.all([db.doc('orders/' + id).get(), db.doc('pushsubs/' + id).get()]);
  const o = od.data(); const ps = sd.data();
  if (!o || !ps || !(ps.subs || []).length) return {sent: 0};
  const body = pushText(o); if (!body || ps.last === o.status) return {sent: 0};
  const v = await vapid(); const wp = require('web-push');
  const st = (await db.doc('settings/main').get()).data() || {};
  const url = ps.back && okBack(ps.back) ? `${ps.back.split('#')[0].split('?')[0]}?t=${id}#track-${id}` : '';
  const payload = JSON.stringify({title: st.name || 'Local Cafe', body, url, tag: 'order-' + id});
  const keep = []; let sent = 0;
  for (const s of ps.subs) {
    try { await wp.sendNotification(s, payload, {vapidDetails: {subject: 'mailto:noreply@localcafe.app', publicKey: v.pub, privateKey: v.priv}, TTL: 3600, urgency: 'high'}); sent++; keep.push(s); }
    catch (e) { if (![404, 410].includes(e.statusCode)) { console.warn('push', e.statusCode, String(e.body || e.message).slice(0, 200)); keep.push(s); } }
  }
  if (['delivered', 'cancelled'].includes(o.status) || !keep.length) await db.doc('pushsubs/' + id).delete();
  else await db.doc('pushsubs/' + id).update({subs: keep, last: o.status});
  return {sent};
}
const okSub = s => s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string' && s.keys.p256dh.length < 200 && s.keys.auth.length < 100;

exports.push = onRequest({region: REGION, cors: true, maxInstances: 5, timeoutSeconds: 30}, async (req, res) => {
  try {
    const p = req.path.replace(/\/+$/, '');
    if (p.endsWith('/key')) return res.json({key: (await vapid()).pub});
    if (req.method !== 'POST') return res.status(405).json({error: 'POST'});
    if (p.endsWith('/rated')) return res.json(await rateSummary());
    if (p.endsWith('/points')) return res.json(await pointsOf(req.body?.ids));
    const b = req.body || {}; const id = String(b.id || '');
    if (!/^[A-Za-z0-9_-]{5,40}$/.test(id)) return res.status(400).json({error: 'bad id'});
    if (p.endsWith('/sub')) {
      const sub = b.sub && {endpoint: b.sub.endpoint, keys: {p256dh: b.sub.keys?.p256dh, auth: b.sub.keys?.auth}};
      if (!okSub(sub)) return res.status(400).json({error: 'bad sub'});
      const o = (await db.doc('orders/' + id).get()).data();
      if (!o || ['delivered', 'cancelled'].includes(o.status)) return res.status(409).json({error: 'order closed'});
      const ref = db.doc('pushsubs/' + id);
      await db.runTransaction(async t => { const d = (await t.get(ref)).data() || {}; const subs = (d.subs || []).filter(x => x.endpoint !== sub.endpoint).concat(sub).slice(-3);
        t.set(ref, {subs, at: Date.now(), last: d.last || o.status, ...(b.back && okBack(String(b.back)) ? {back: String(b.back).slice(0, 300)} : {})}, {merge: true}); });
      return res.json({ok: true});
    }
    if (p.endsWith('/notify')) {
      const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
      const u = await getAuth().verifyIdToken(tok).catch(() => null);
      const s = u && (await db.doc('staff/' + u.uid).get()).data();
      if (!STAFF_ROLES_OK(s)) return res.status(403).json({error: 'staff only'});
      return res.json(await notifyOrder(id));
    }
    res.status(404).json({error: 'not found'});
  } catch (e) { console.error(e); res.status(500).json({error: 'failed'}); }
});
exports._test.pushText = pushText;

/* Average rating for the welcome page: worked out here from every rating (customers can't read ratings),
   saved as settings/main {rAvg, rN}, which anyone can read. Called after a customer rates. */
async function rateSummary() {
  const {AggregateField} = require('firebase-admin/firestore');
  const a = (await db.collection('ratings').aggregate({n: AggregateField.count(), avg: AggregateField.average('stars')}).get()).data();
  const v = {rN: a.n || 0, rAvg: a.n ? Math.round(a.avg * 10) / 10 : 0};
  const st = (await db.doc('settings/main').get()).data() || {};
  if (st.rN !== v.rN || st.rAvg !== v.rAvg) await db.doc('settings/main').set(v, {merge: true}); /* anyone can call this: write (and redraw every open screen) only on a real change */
  return v;
}

/* Loyalty balance for the customer («نقاطي» and the track page). Apps can't read customer records, and there is no lookup
   by phone number: the phone sends the ids of its own orders (long and random), and gets the balance of the number on the
   latest delivered one. An order still on its way answers nothing, since its number can be typed by anyone. */
const intl = p => { p = String(p || '').replace(/\D/g, ''); if (p.startsWith('00')) p = p.slice(2); return p.length === 8 ? '968' + p : p; }; /* same as phoneIntl in app.js */
async function pointsOf(ids) {
  const l = [...new Set(Array.isArray(ids) ? ids : [])].filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{5,40}$/.test(x)).slice(0, 15);
  if (!l.length) return {};
  const o = (await db.getAll(...l.map(x => db.doc('orders/' + x)))).map(d => d.data())
    .filter(x => x && x.status === 'delivered' && !x.giftFor && intl(x.phone).length >= 11).sort((a, b) => b.at - a.at)[0];
  if (!o) return {};
  let k = intl(o.phone), c = (await db.doc('customers/' + k).get()).data() || {};
  if (c.movedTo && !c.points) { k = String(c.movedTo); c = (await db.doc('customers/' + k).get()).data() || {}; } /* staff changed the customer's number */
  return {pts: Math.max(0, Math.round(+c.points || 0)), tail: k.slice(-3)};
}
