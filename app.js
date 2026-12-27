/* Local Cafe — ordering, staff screen and back office (Firebase edition).
   Customers: #menu, #track-<id>, #coupon-<code>, #gift-<code>. Staff: root URL login. Anything else: 404. */
import * as F from './fb.js';
import * as CFG from './firebase-config.js';
const {firebaseConfig} = CFG; const CAFE = CFG.CAFE || {}; /* CAFE.sampleMenu: Local Cafe's photo menu button (menu/ folder) */
import {DICT} from './i18n-dict.js?v=1798325137';
{
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (n = 20) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, x => 'abcdefghijkmnopqrstuvwxyz23456789'[x % 33]).join(''); };
const code = (n = 6) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''); };
/* Orders, gifts and ratings are written by customers' phones, so anyone can send anything in them. Everything read back
   passes through here first: numbers become numbers, texts become texts, and a broken line can't stop a screen or carry code. */
const num = v => Number.isFinite(+v) ? +v : 0;
const str = v => typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const okId = id => /^[A-Za-z0-9_-]{1,64}$/.test(id);
const cleanLine = l => ({...l, pid: str(l.pid), name: str(l.name), opts: str(l.opts), sel: isObj(l.sel) ? l.sel : {}, price: num(l.price), cost: num(l.cost), qty: num(l.qty)});
const cleanLines = a => (Array.isArray(a) ? a : []).filter(isObj).map(cleanLine);
function cleanOrder(d, id) {
  const o = {...d, id, items: cleanLines(d.items), car: {}, status: STATUS[d.status] ? d.status : 'new'};
  if (isObj(d.car)) ['color', 'type', 'plate'].forEach(k => { if (k in d.car) o.car[k] = str(d.car[k]); });
  ['no', 'at', 'sub', 'disc', 'giftUse', 'total', 'vat'].forEach(k => o[k] = num(d[k]));
  ['eta', 'arrived', 'edited', 'pts'].forEach(k => { if (k in d) o[k] = num(d[k]); });
  ['name', 'phone', 'note', 'coupon', 'gift', 'pay', 'source', 'staffId'].forEach(k => o[k] = str(d[k]));
  ['otype', 'table', 'addr', 'loc', 'receipt', 'giftFor'].forEach(k => { if (k in d) o[k] = str(d[k]); });
  return o;
}
function cleanGift(d, gc) {
  const g = {...d, code: gc}; ['amount', 'balance', 'at'].forEach(k => g[k] = num(d[k])); ['from', 'to', 'toPhone', 'msg', 'by', 'status'].forEach(k => g[k] = str(d[k]));
  if ('items' in d) g.items = cleanLines(d.items); return g;
}
const cleanRating = (d, id) => ({...d, id, no: num(d.no), at: num(d.at), stars: Math.max(1, Math.min(5, Math.round(num(d.stars)) || 1)), comment: str(d.comment), phone: str(d.phone)});
const orderDocs = sn => sn.docs.filter(d => okId(d.id)).map(d => cleanOrder(d.data(), d.id));
const omr = v => { const d = (typeof S !== 'undefined' && S.settings.dec === 2) ? 2 : 3; return (Math.round((+v || 0) * 1000) / 1000).toFixed(d); };
const money = v => `<span class="money">${omr(v)} <small>${cur()}</small></span>`;
/* Café-wide settings (Settings › الإقليم والعملة); Local Cafe defaults: Omani rial, 3 decimals, Muscat time. */
function cur() { return (typeof S !== 'undefined' && S.settings.cur) || 'ر.ع'; }
function tzOff() { return ((typeof S !== 'undefined' && S.settings.tzOff != null) ? +S.settings.tzOff : 4) * 3600e3; }
/* Theme colours (Settings › الهوية والألوان). Empty = Local Cafe's own colours from index.html. */
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = x => Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(x => f(x).toString(16).padStart(2, '0')).join(''); };
const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
/* Colour picker for Settings: ready swatches, a hex code box, and the phone's own picker for any other colour. */
const SWATCH = ['#930918', '#b3121f', '#6b3416', '#8a5a3b', '#b8862b', '#5b6b2e', '#2f6b4f', '#1f6f78', '#2e6e9e', '#1f3a5f', '#5b3a7a', '#222222'];
/* Light colours first: gift card text sits on a dark background by default. */
const GIFT_SW = ['#f6ecd6', '#ffffff', '#d4af37', '#ffd166', '#f4c2c2', '#bfe3ff', '#1f3a5f', '#0f2a44', '#222222', '#6b3a1e', '#930918', '#2e6b4f'];
const clrPick = (n, label, v, sw = SWATCH) => `<div class="f cpick" data-n="${n}"><span>${label}</span><input type="hidden" name="${n}" value="${v}">
  <div class="cp-sw">${sw.map(c => `<button type="button" class="cp-s ${c === v.toLowerCase() ? 'on' : ''}" style="--c:${c}" data-act="clr" data-n="${n}" data-v="${c}" aria-label="${c}"></button>`).join('')}</div>
  <div class="cp-row"><span class="cp-prev" style="background:${v}"></span><input class="in cp-hex" dir="ltr" maxlength="7" value="${v.toUpperCase()}" aria-label="كود اللون" spellcheck="false"><label class="btn sm cp-more"><i data-lucide="palette"></i> لون آخر<input type="color" class="cp-nat" value="${v}"></label></div></div>`;
function setClr(n, v, fromHex) { v = v.toLowerCase(); const w = document.querySelector(`.cpick[data-n="${n}"]`); if (!w || !isHex(v)) return; thEdit[n] = v;
  $(`input[name="${n}"]`, w).value = v; $('.cp-prev', w).style.background = v; $('.cp-nat', w).value = v; if (!fromHex) $('.cp-hex', w).value = v.toUpperCase();
  w.querySelectorAll('.cp-s').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }
function themeVars(t) {
  const v = {};
  if (isHex(t.pri)) Object.assign(v, {'--green': t.pri, '--green-d': shade(t.pri, -.32), '--green-l': `light-dark(${shade(t.pri, .87)},${shade(t.pri, -.72)})`, '--green-t': `light-dark(${t.pri},${shade(t.pri, .45)})`, '--sky': shade(t.pri, .7), '--stripes': `repeating-linear-gradient(90deg,#fcf8ef 0 54px,${shade(t.pri, .7)} 54px 108px)`});
  if (isHex(t.acc)) Object.assign(v, {'--maroon': t.acc, '--maroon-l': `light-dark(${shade(t.acc, .87)},${shade(t.acc, -.65)})`, '--maroon-t': `light-dark(${t.acc},${shade(t.acc, .5)})`});
  return v;
}
let themeNow = '';
function applyTheme() {
  const t = S.settings.theme || {}; const key = JSON.stringify(t); if (key === themeNow) return; themeNow = key;
  const R = document.documentElement.style; ['--green', '--green-d', '--green-l', '--green-t', '--sky', '--stripes', '--maroon', '--maroon-l', '--maroon-t'].forEach(x => R.removeProperty(x));
  const v = themeVars(t); for (const k in v) R.setProperty(k, v[k]);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc && isHex(t.pri)) mc.content = t.pri;
  try { localStorage.setItem('lc.theme', JSON.stringify(v)); } catch (e) {}
}
/* The app's logo (Settings › الهوية والألوان), else Local Cafe's file. */
function LOGO() { return (typeof S !== 'undefined' && S.brand?.appLogo) || 'logo-green.png'; }
/* Gift card background + logo live in settings/gift (opened only when a gift card is shown). */
let giftLookP = null; const giftLookData = {bg: '', logo: '', ink: ''}; /* ink = colour of all text on the card ('' = cream) */
/* The café's own gift card look is cached on the device, so a card never shows the default look first. */
try { Object.assign(giftLookData, JSON.parse(localStorage.getItem('lc.giftlook') || '{}')); } catch (e) {}
/* Cards already on screen (e.g. an open share sheet) get the look as soon as it arrives. */
function giftPaint() { document.querySelectorAll('.giftcard').forEach(c => { c.style.backgroundImage = giftLookData.bg ? `url('${giftLookData.bg}')` : ''; c.style.color = giftLookData.ink || ''; const l = c.querySelector('.gc-logo'); const src = giftLookData.logo || 'logo-cream.png'; if (l && l.getAttribute('src') !== src) l.src = src; }); }
function giftLookReady() { return giftLookP ||= new Promise(res => { let first = true; F.onSnapshot(F.doc(db, 'settings', 'gift'), d => { if (!(d.metadata.fromCache && !d.exists())) { const x = d.data() || {}; Object.assign(giftLookData, {bg: x.bg || '', logo: x.logo || '', ink: x.ink || ''}); try { localStorage.setItem('lc.giftlook', JSON.stringify({bg: giftLookData.bg, logo: giftLookData.logo, ink: giftLookData.ink})); } catch (e) { localStorage.removeItem('lc.giftlook'); } giftPaint(); } if (first) { first = false; res(); } else soon(); }, () => res()); }); }
function giftLook() { if (!giftLookP) giftLookReady().then(() => soon()); return giftLookData; }
function cafeName() { return (typeof S !== 'undefined' && S.settings.name) || 'Local Cafe'; }
const pad = n => String(n).padStart(2, '0');
/* Days follow the café's time zone (Settings), not the phone's: a manager abroad sees the same days as the café. */
const dayKey = d => new Date(+new Date(d) + tzOff()).toISOString().slice(0, 10);
const dayStart = k => Date.parse(k + 'T00:00:00Z') - tzOff();
const today = () => dayKey(Date.now());
/* ---------- language: Arabic (default) or English. Screens are written in Arabic and translated on the fly. ---------- */
let LANG = (() => { try { return localStorage.getItem('lc.lang') === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; } })();
const LOC = () => LANG === 'en' ? 'en-GB' : 'ar-OM';
const AR = /[\u0600-\u06FF]/;
let trKeys = null, trRe = null, trExtra = {};
function trBuild() {
  trExtra = {}; (S?.products || []).forEach(p => { if (p.nameEn) trExtra[p.name] = p.nameEn; if (p.descEn && p.desc) trExtra[p.desc] = p.descEn; }); (S?.cats || []).forEach(c => { if (c.nameEn) trExtra[c.name] = c.nameEn; }); Object.values(OPT).forEach(g => { if (g.en && g.n) trExtra[g.n] = g.en; g.v.forEach(c => { if (c[2] && c[0]) trExtra[c[0]] = c[2]; }); });
  const all = {...DICT, ...trExtra}; trKeys = all;
  const ks = Object.keys(all).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  trRe = new RegExp(`(^|[^\\u0600-\\u06FF])(${ks.join('|')})(?![\\u0600-\\u06FF])`, 'g');
}
const tr = str => { if (LANG !== 'en' || !str || !AR.test(str)) return str; if (!trRe) trBuild(); const t = str.trim(); if (trKeys[t]) return str.replace(t, trKeys[t]); return str.replace(trRe, (m, pre, k) => pre + trKeys[k]).replace(/،/g, ',').replace(/؟/g, '?'); };
const setTx = n => { const v = n.nodeValue; if (!v || !AR.test(v)) return; const t = tr(v); if (t !== v) n.nodeValue = t; };
function trNode(root) {
  if (LANG !== 'en' || !root) return;
  if (root.nodeType === 3) { setTx(root); return; }
  if (root.nodeType !== 1 || root.closest?.('[data-notr]')) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n = root;
  do { if (n.nodeType === 3) { if (!n.parentElement?.closest('textarea,[data-notr]')) setTx(n); }
    else for (const a of ['placeholder', 'aria-label', 'title']) { const v = n.getAttribute?.(a); if (v && AR.test(v)) { const t = tr(v); if (t !== v) n.setAttribute(a, t); } } } while ((n = w.nextNode()));
}
const trObs = new MutationObserver(ms => { if (LANG !== 'en') return; for (const m of ms) { if (m.type === 'characterData') setTx(m.target); else m.addedNodes.forEach(trNode); } });
function applyLang() {
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'en' ? 'ltr' : 'rtl';
  trObs.disconnect(); if (LANG === 'en') { trBuild(); trObs.observe(document.body, {childList: true, subtree: true, characterData: true}); trNode(document.body); }
}
function setLang(l) { LANG = l; try { localStorage.setItem('lc.lang', l); } catch (e) {} closeSheet(); lastH = ''; applyLang(); render(); }
const langBtn = (cls = 'btn sm') => `<button class="${cls} langbtn" data-act="lang" data-notr aria-label="Language / اللغة">${LANG === 'en' ? 'عربي' : 'EN'}</button>`;
/* Times are always shown in Oman time, whatever the device's clock zone. */
let TZ = 'Asia/Muscat'; /* follows Settings › الإقليم والعملة */
const fmtTime = t => new Date(t).toLocaleTimeString(LOC(), {hour: 'numeric', minute: '2-digit', timeZone: TZ});
const fmtDate = t => new Date(t).toLocaleDateString(LOC(), {day: 'numeric', month: 'short', timeZone: TZ});
const fmtDT = t => `${fmtDate(t)} · ${fmtTime(t)}`;
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return LANG === 'en' ? (m < 1 ? 'now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : fmtDate(t)) : m < 1 ? 'الآن' : m < 60 ? `قبل ${m} د` : m < 1440 ? `قبل ${Math.round(m / 60)} س` : fmtDate(t); };
const phoneIntl = p => { p = String(p || '').replace(/\D/g, ''); if (p.startsWith('00')) p = p.slice(2); if (p.length === 8) p = '968' + p; return p; };
const icons = () => { try { lucide.createIcons(); } catch (e) {} };
const baseURL = () => location.origin + location.pathname.replace(/index\.html$/, '');

/* ---------- permissions ---------- */
const PERMS = [
  ['dashboard', 'الداشبورد', 'layout-dashboard'], ['orders', 'الطلبات', 'receipt'], ['pos', 'طلب من الكاشير', 'store'],
  ['sales', 'المبيعات', 'chart-column'], ['purchases', 'المشتريات', 'package'], ['finance', 'المالية', 'landmark'], ['customers', 'العملاء', 'users'],
  ['products', 'الأصناف والأقسام', 'coffee'], ['coupons', 'الكوبونات', 'ticket-percent'], ['gifts', 'الهدايا', 'gift'],
  ['staff', 'الموظفين', 'user-cog'], ['reports', 'التقارير', 'chart-pie'], ['settings', 'الإعدادات', 'settings']];
/* Permissions that are not pages. */
const XPERMS = [['invedit', 'تعديل وحذف الفواتير'], ['audit', 'سجل العمليات'], ['cost', 'إظهار تكلفة الأصناف والأرباح']];
/* extra permissions sit next to the section they belong to in the staff form */
const XAFTER = {cost: 'products'}; const ALLP = PERMS.flatMap(p => [p, ...XPERMS.filter(x => XAFTER[x[0]] === p[0])]).concat(XPERMS.filter(x => !XAFTER[x[0]]));
/* Sidebar groups: a section with its sub pages (route or action). */
const SUB = {
  sales: [['sales', 'فواتير المبيعات', 'file-text']],
  purchases: [['purchases', 'فواتير المشتريات', 'file-text'], ['porders', 'أوامر الشراء', 'clipboard-list']],
  finance: [['finance', 'الخزائن والبنوك', 'banknote'], ['expenses', 'المصاريف', 'receipt']],
  customers: [['customers', 'قائمة العملاء', 'users'], ['loyalty', 'نقاط الولاء', 'star'], ['coupons', 'الكوبونات', 'ticket-percent'], ['ratings', 'التقييمات', 'smile']],
  products: [['products', 'الأصناف والأقسام', 'list'], ['!cat-new', 'إضافة قسم', 'folder-plus'], ['!prod-new', 'إضافة صنف', 'plus']],
  staff: [['staff', 'صلاحيات الموظفين', 'user-cog'], ['audit', 'سجل العمليات', 'history']]};
const ROUTE_PERM = {expenses: 'finance', porders: 'purchases', loyalty: 'customers', ratings: 'owner-only'}; /* owner-only: no staff role has it, the owner passes every check */
const subOk = x => x[0][0] === '!' || can(ROUTE_PERM[x[0]] || x[0]);
const openGrp = new Set(), closedGrp = new Set(); let drawer = false;
const subLink = (r, [k, n, ic]) => k[0] === '!' ? `<a href="javascript:void 0" class="sub" data-act="${k.slice(1)}"><i data-lucide="${ic}"></i>${n}</a>` : `<a href="#${k}" class="sub ${r === k ? 'on' : ''}"><i data-lucide="${ic}"></i>${n}</a>`;
const ROLES = {owner: 'المالك', manager: 'مدير', cashier: 'كاشير', barista: 'باريستا'};
const ROLE_PERMS = {owner: ALLP.map(p => p[0]), manager: ['dashboard', 'orders', 'pos', 'sales', 'purchases', 'finance', 'reports', 'customers', 'products', 'cost', 'coupons', 'gifts'], cashier: ['orders', 'pos', 'sales', 'customers', 'gifts'], barista: ['orders']};
const STATUS = {new: ['جديد', 'm'], preparing: ['قيد التحضير', 'w'], ready: ['جاهز', 'ok'], delivered: ['تم التسليم', 'g'], cancelled: ['ملغي', 'g']};
const PAY = {online: 'أونلاين (أموال باي)', atcar: 'عند الاستلام', cash: 'نقدي', card: 'شبكة', bank: 'تحويل بنكي', gift: 'هدية'};
const CPAY = {cash: 'نقدي عند الاستلام', card: 'شبكة عند الاستلام', bank: 'تحويل بنكي', online: 'ادفع بالتطبيق مباشرة'};
const payLbl = p => p === 'online' ? `<span class="sp">${CPAY.online}<img class="plogos" src="pay-logos.png" alt="Visa · Mastercard · OmanNet · Apple Pay · Google Pay · Maal"></span>` : `<span class="sp">${CPAY[p]}</span>`;
const PAY_IC = {cash: 'banknote', card: 'credit-card', bank: 'landmark', online: 'smartphone'};
const custPays = () => { const st = S.settings; const l = [st.payCash !== false && 'cash', st.payCard !== false && 'card', st.payBank && 'bank', st.payOnline && 'online'].filter(Boolean); return l.length ? l : ['cash']; };
const curPay = () => custPays().includes(ck.cpay) ? ck.cpay : custPays()[0];
const OTYPE = {car: ['طلب من السيارة', 'car', 'نوصل الطلب لين سيارتك'], table: ['طلب من الطاولة', 'armchair', 'نجيب الطلب لطاولتك'], delivery: ['توصيل خارجي', 'bike', 'نوصل الطلب لعنوانك']};
const OSHORT = {car: 'سيارة', table: 'طاولة', delivery: 'توصيل'};
const oTypes = () => { const st = S.settings; const l = [st.oCar !== false && 'car', st.oTable !== false && 'table', st.oDelivery && 'delivery'].filter(Boolean); return l.length ? l : ['car']; };
const curType = () => oTypes().includes(ck.otype) ? ck.otype : oTypes().length === 1 ? oTypes()[0] : '';
const carReq = () => !posMode && !cartMeta.gift && curType() === 'car';
const otypeOf = o => o.otype || (o.source === 'pos' || o.giftFor ? '' : 'car');
let otAsked = false;
function pickType(then) {
  const ts = oTypes(); if (ts.length === 1) { ck.otype = ts[0]; return then && then(); }
  sheet(`${sh('كيف تبي تطلب؟')}<div class="sec otpick">${ts.map(k => `<button type="button" class="otcard ${curType() === k ? 'on' : ''}" data-ot="${k}"><i data-lucide="${OTYPE[k][1]}"></i><span class="sp"><b>${OTYPE[k][0]}</b><small>${OTYPE[k][2]}</small></span><i data-lucide="chevron-left"></i></button>`).join('')}</div>`, el => {
    el.onclick = e => { const b = e.target.closest('[data-ot]'); if (!b) return; ck.otype = b.dataset.ot; try { localStorage.setItem('lc.otype', ck.otype); } catch (er) {} otAsked = true; closeSheet(); render(); then && then(); };
  });
}
let receipt = ''; /* the bank-transfer receipt photo the customer attaches */
function bankBox() {
  const st = S.settings; const rows = [['اسم صاحب الحساب', st.bankHolder], ['البنك', st.bankName], ['رقم الهاتف المربوط بالبنك', st.bankPhone], ['رقم الحساب', st.bankAcct]].filter(r => r[1]);
  return `<div class="card pad bankbox"><b><i data-lucide="landmark"></i> حوّل المبلغ على:</b>${rows.map(([k, v]) => `<div class="row"><span class="mute small sp">${k}</span><b dir="auto">${esc(v)}</b>${/\d{5}/.test(v) ? `<button type="button" class="btn sm icon ghost" data-copy="${esc(v)}" aria-label="نسخ"><i data-lucide="copy"></i></button>` : ''}</div>`).join('') || '<p class="mute small" style="margin:0">ما أضاف المقهى بيانات الحساب بعد</p>'}
  <label class="f"><span>إيصال التحويل <b class="req">*</b></span><span class="upl ${receipt ? 'has' : ''}">${receipt ? `<img src="${receipt}" alt="">` : '<i data-lucide="upload"></i> أرفق صورة الإيصال'}<input type="file" accept="image/*" id="rcpt" hidden></span></label></div>`;
}
/* Shrink a chosen photo in the phone before saving it (no file storage on the free plan). */
function readImg(file, max, type, q, done) {
  const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height); done(c.toDataURL(type, q)); }; im.onerror = () => toast('الصورة غير صالحة'); im.src = r.result; }; r.readAsDataURL(file);
}
function readReceipt(file, done) {
  const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1000 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', .6)); }; im.onerror = () => toast('الصورة غير صالحة'); im.src = r.result; }; r.readAsDataURL(file);
}
const CAR_COLORS = [['أبيض', '#f7f7f5'], ['أسود', '#151515'], ['فضي', '#c0c3c7'], ['رمادي', '#6d7175'], ['أحمر', '#b3262a'], ['أزرق', '#24508f'], ['بني', '#6b4a2f'], ['بيج', '#d8c7a6'], ['أخضر', '#3e5a35']];

/* ---------- store (Firestore) ---------- */
const fbApp = F.initializeApp(firebaseConfig);
const auth = F.getAuth(fbApp);
let db;
/* Customers (menu links) use a light in-memory cache: opening the phone's database first was slowing the menu. Staff keep the offline cache. */
const CUST = /^#(menu|track-|gift-|coupon-)/.test(location.hash);
try { db = CUST ? F.initializeFirestore(fbApp, {}) : F.initializeFirestore(fbApp, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})}); } catch (e) { db = F.initializeFirestore(fbApp, {}); }
if (firebaseConfig.emulator) { F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true}); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); }
const DEF_SETTINGS = {name: 'Local Cafe', tagline: 'قهوتك المفضلة توصلك لين سيارتك', vat: 5, msgNew: 'هلا {name} 👋 استلمنا طلبك رقم {no} وجاري تحضيره ☕', msgReady: 'طلبك رقم {no} جاهز وفي الطريق لسيارتك ({car}) 🚗', loyalty: 6, payOnline: false, best: []};
let S = {settings: {...DEF_SETTINGS}, plog: [], accounts: [], txns: [], porders: [], cats: [], products: [], customers: [], orders: [], purchases: [], expenses: [], employees: [], coupons: [], gifts: [], closes: [], ratings: [], track: {}, rangeCache: {}};
let ready = {menu: false, auth: false, setup: null};
const fail = e => { console.error(e); toast(e && e.code === 'permission-denied' ? 'لا توجد صلاحية لهذا الإجراء' : 'تعذّر الحفظ، تحقق من الاتصال'); };
/* Audit log (سجل العمليات): every staff change is written once and can never be edited or deleted. */
const COLN = {orders: 'طلب', products: 'صنف', cats: 'قسم', purchases: 'فاتورة شراء', porders: 'أمر شراء', txns: 'حركة مالية', accounts: 'حساب', coupons: 'كوبون', customers: 'عميل', gifts: 'هدية', closes: 'إقفال يوم', settings: 'الإعدادات', staff: 'موظف'};
function audit(act, what, d) { if (!me || !me.id) return; F.setDoc(F.doc(F.collection(db, 'audit')), {at: Date.now(), uid: me.id, by: me.name || '', act, what: String(what || '').slice(0, 200), d: String(typeof d === 'number' ? omr(d) : d ?? '').slice(0, 300)}).catch(e => console.warn('audit', e.code)); }
const descOf = (col, id, data = {}) => { const list = Array.isArray(S[col]) ? S[col] : []; const x = {...(list.find(y => y.id === id || y.code === id) || {}), ...data}; return `${COLN[col] || col} ${x.no ? '#' + x.no : x.name || x.supplier || x.code || (col === 'settings' ? '' : id)}`.trim(); };
const known = (col, id) => Array.isArray(S[col]) && S[col].some(y => y.id === id || y.code === id);
const put = (col, id, data, log = true) => { if (log) audit(known(col, id) || col === 'settings' ? 'تعديل' : 'إضافة', descOf(col, id, data), data.total ?? data.amount ?? data.price ?? ''); return F.setDoc(F.doc(db, col, id), data, {merge: true}).catch(fail); };
const remove = (col, id) => { audit('حذف', descOf(col, id)); return F.deleteDoc(F.doc(db, col, id)).catch(fail); };
const strip = o => JSON.parse(JSON.stringify(o));
/* Skip a re-render when the page would come out the same: keeps photos and scroll still. */
let lastH = '';
/* Re-drawing the page re-creates every picture, and big photos (logo, background, menu photos) blink while they
   decode again, most on slower connections. Keep the already-shown picture when the new page has the same one. */
const keepImgs = (a, fn) => { const old = {}; a.querySelectorAll('img[src]').forEach(i => (old[i.getAttribute('src')] ||= []).push(i)); fn();
  if (!Object.keys(old).length) return; a.querySelectorAll('img[src]').forEach(n => { const o = old[n.getAttribute('src')]?.shift(); if (!o) return;
    [...o.attributes].forEach(x => n.hasAttribute(x.name) || o.removeAttribute(x.name)); [...n.attributes].forEach(x => o.getAttribute(x.name) !== x.value && o.setAttribute(x.name, x.value)); n.replaceWith(o); }); };
const APP = {set html(h) { const a = $('#app'); if (h === lastH && a.firstChild) return; lastH = h; keepImgs(a, () => { a.innerHTML = h; }); }};
let rt = 0; const soon = () => { clearTimeout(rt); rt = setTimeout(() => { const a = document.activeElement; if (a && a.matches('#app input, #app textarea, #app select')) return; render(); }, 60); };
let retryT = 0; const retry = () => { clearTimeout(retryT); retryT = setTimeout(() => { if (me) startStaff(); }, 2500); };
const listen = (key, ref, map = d => ({...d.data(), id: d.id})) => F.onSnapshot(ref, snap => { S[key] = snap.docs.filter(d => okId(d.id)).map(map); if (key === 'employees') syncNoPts(); soon(); }, e => { console.warn(key, e.code); if (e.code === 'permission-denied') { S[key] = []; soon(); } else retry(); });

/* public data: settings, menu. The last copy is kept on the phone so the menu opens instantly next time. */
const MENU_KEY = 'lc.menu.v1';
try { const m = JSON.parse(localStorage.getItem(MENU_KEY) || 'null'); if (m && m.products?.length) { S.settings = {...DEF_SETTINGS, ...m.settings}; TZ = S.settings.tz || 'Asia/Muscat'; S.cats = m.cats; S.products = m.products; ready.menu = true; } } catch (e) {}
let mcT = 0; const saveMenu = () => { trRe = null; clearTimeout(mcT); mcT = setTimeout(() => { try { localStorage.setItem(MENU_KEY, JSON.stringify({settings: S.settings, cats: S.cats, products: S.products})); } catch (e) { try { localStorage.setItem(MENU_KEY, JSON.stringify({settings: S.settings, cats: S.cats, products: S.products.map(p => ({...p, img: ''}))})); } catch (e2) {} } }, 800); };
let liveMenu = false;
/* Landing page look (logo + background photo), kept in its own doc so the menu data stays light. */
const BRAND_KEY = 'lc.brand.v1';
S.brand = {}; try { S.brand = JSON.parse(localStorage.getItem(BRAND_KEY) || '{}') || {}; } catch (e) {}
let liveBrand = false;
const saveBrand = () => { try { localStorage.setItem(BRAND_KEY, JSON.stringify(S.brand)); } catch (e) {} };
F.onSnapshot(F.doc(db, 'settings', 'brand'), d => { if (d.metadata.fromCache && !d.exists()) return; liveBrand = true; S.brand = d.data() || {}; saveBrand(); soon(); }, () => {});
const LP_DEF = {on: true, rate: 10, redeemPts: 100, redeemVal: 1};
/* The last copy is kept on the phone (like the menu), so «نقاطي» is there from the first draw and doesn't wait for the live connection. */
let LP = {...LP_DEF}, lpReady = false, liveLP = false;
const setLP = x => { LP = {...LP_DEF, ...x}; lpReady = true; try { localStorage.setItem('lc.lp', JSON.stringify(LP)); } catch (e) {} soon(); };
try { const x = JSON.parse(localStorage.getItem('lc.lp') || 'null'); if (x) { LP = {...LP_DEF, ...x}; lpReady = true; } } catch (e) {}
F.onSnapshot(F.doc(db, 'settings', 'loyalty'), d => { if (d.metadata.fromCache && !d.exists()) return; liveLP = true; setLP(d.data() || {}); }, () => {});
/* The switch beside the menu QR (settings/qr {off, why, at, by}): while off, customers browse the menu and read the reason, but can't order. */
let liveQr = false;
const setQr = x => { S.qr = x || {}; try { localStorage.setItem('lc.qr', JSON.stringify({off: S.qr.off === true, why: S.qr.why || ''})); } catch (e) {} soon(); };
S.qr = {}; try { S.qr = JSON.parse(localStorage.getItem('lc.qr') || '{}') || {}; } catch (e) {}
F.onSnapshot(F.doc(db, 'settings', 'qr'), d => { if (d.metadata.fromCache && !d.exists()) return; liveQr = true; setQr(d.data()); }, () => {});
F.onSnapshot(F.doc(db, 'settings', 'opts'), d => { if (d.metadata.fromCache && !d.exists()) return; const x = d.data(); if (x) { optIn(x); try { localStorage.setItem('lc.opts', JSON.stringify(x)); } catch (e) {} } else { OPT = OPT_DEF; OPT_ORD = Object.keys(OPT_DEF); localStorage.removeItem('lc.opts'); } trRe = null; soon(); }, () => {});
F.onSnapshot(F.doc(db, 'settings', 'main'), d => { S.settings = {...DEF_SETTINGS, ...(d.data() || {})}; TZ = S.settings.tz || 'Asia/Muscat'; applyTheme(); saveMenu(); soon(); }, () => {});
F.onSnapshot(F.collection(db, 'cats'), snap => { S.cats = snap.docs.map(d => ({...d.data(), id: d.id})).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0)); saveMenu(); soon(); }, () => {});
F.onSnapshot(F.collection(db, 'products'), snap => { if (snap.metadata.fromCache && !snap.docs.length) return; liveMenu = liveMenu || !snap.metadata.fromCache; S.products = snap.docs.map(d => ({...d.data(), id: d.id})).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0)); ready.menu = true; saveMenu(); soon(); if (me) syncSold(); }, () => { ready.menu = true; soon(); });
/* Fast first open: the page already asked Firestore for the menu over plain HTTPS; use it until the live listeners answer. */
const restVal = v => { if (!v) return null; if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue; if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return v.timestampValue; if ('arrayValue' in v) return (v.arrayValue.values || []).map(restVal); if ('mapValue' in v) return restObj(v.mapValue.fields); return null; };
const restObj = f => { const o = {}; for (const k in (f || {})) o[k] = restVal(f[k]); return o; };
const restDoc = d => ({...restObj(d.fields), id: d.name.split('/').pop()});
const byOrd = (a, b) => (a.ord ?? 0) - (b.ord ?? 0);
if (window.__menuP && !firebaseConfig.emulator) window.__menuP.then(([p, c, m, b, l, k]) => {
  if (!liveQr && k && k.fields) setQr(restObj(k.fields));
  if (!liveLP && l && l.fields) setLP(restObj(l.fields));
  if (!liveBrand && b && b.fields) { S.brand = restObj(b.fields); saveBrand(); soon(); }
  if (liveMenu) return;
  if (!p || !p.documents) return;
  S.products = p.documents.map(restDoc).sort(byOrd);
  if (c && c.documents) S.cats = c.documents.map(restDoc).sort(byOrd);
  if (m && m.fields) { S.settings = {...DEF_SETTINGS, ...restObj(m.fields)}; TZ = S.settings.tz || 'Asia/Muscat'; applyTheme(); }
  ready.menu = true; saveMenu(); soon();
}).catch(() => {});
F.getDoc(F.doc(db, 'meta', 'setup')).then(d => { ready.setup = d.exists(); soon(); }).catch(() => { ready.setup = true; soon(); });

/* staff data, opened after login according to permissions */
let unsubs = []; let firstOrders = true;
/* Old product photos were saved large; shrink them once so the menu loads fast for customers. */
let shrunk = false;
function shrinkPhotos() {
  if (shrunk || !can('products')) return; shrunk = true;
  S.products.filter(p => p.img && p.img.length > 45000).forEach(p => { const im = new Image(); im.onload = () => { const k = Math.min(1, 420 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const img = c.toDataURL('image/jpeg', .72); if (img.length < p.img.length) put('products', p.id, {img}); }; im.src = p.img; });
}
/* A new order gets the next number; a bank-transfer photo goes to receipts/{id} in the same step.
   If the server still has the older rules, the photo is kept inside the order as before. */
async function saveNew(ref, o) {
  const run = inline => F.runTransaction(db, async tx => {
    const cRef = F.doc(db, 'meta', 'counter'); const c = await tx.get(cRef); const n = (c.exists() ? c.data().n : 100) + 1; o.no = n;
    const x = {...o}; if (inline && x.rcpt) { delete x.rcpt; x.receipt = receipt; }
    tx.set(cRef, {n}); tx.set(ref, strip(x)); if (x.coupon) tx.update(F.doc(db, 'coupons', x.coupon), {used: F.increment(1)}); /* the rules refuse an order whose coupon use isn't counted */ if (!inline && x.rcpt) tx.set(F.doc(db, 'receipts', ref.id), {img: receipt, at: Date.now()});
  });
  try { await run(false); } catch (e) {
    if (e.code === 'permission-denied' && (o.eta || o.arrived)) { delete o.eta; delete o.arrived; return saveNew(ref, o); } /* rules not deployed yet: send the order without the arrival time */
    if (e.code === 'permission-denied' && o.rcpt) await run(true); else throw e; }
}
/* Bank-transfer receipt photos live in receipts/{orderId}, not inside the order, so opening the staff screens
   doesn't download every photo. Old orders still carrying the photo are moved once by the owner's screen. */
const rcCache = {};
const okImg = v => typeof v === 'string' && /^data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : ''; /* a real photo only: the receipt comes from the customer's phone */
async function receiptOf(o) {
  if (o.receipt) return okImg(o.receipt); if (!o.rcpt) return '';
  if (rcCache[o.id]) return rcCache[o.id];
  try { const d = await F.getDoc(F.doc(db, 'receipts', o.id)); return rcCache[o.id] = okImg(d.data()?.img); } catch (e) { return ''; }
}
let rcMoved = false;
async function moveReceipts() {
  if (rcMoved || me?.role !== 'owner') return; rcMoved = true;
  try {
    const q = await F.getDocs(F.query(F.collection(db, 'orders'), F.where('receipt', '>', ''), F.limit(200)));
    for (const d of q.docs) { const img = d.data().receipt; if (typeof img !== 'string' || !img) continue;
      const b = F.writeBatch(db); b.set(F.doc(db, 'receipts', d.id), {img, at: d.data().at || Date.now()}); b.update(d.ref, {receipt: '', rcpt: true}); await b.commit(); }
  } catch (e) { console.warn('receipts move', e.code || e); }
}
let staffGen = 0;
function startStaff() {
  stopStaff(); staffGen++; setTimeout(shrinkPhotos, 4000);
  if (me?.role === 'owner') unsubs.push(F.onSnapshot(F.doc(db, 'pay', 'amwal'), d => { S.amwal = d.data() || {}; soon(); }, () => {}));
  if (me?.role === 'owner') unsubs.push(F.onSnapshot(F.doc(db, 'report', 'mail'), d => { S.rmail = d.data() || {}; soon(); }, () => {}));
  const since = new Date(dayStart(today()) - 35 * 864e5);
  if (['orders', 'dashboard', 'sales', 'customers', 'staff', 'pos', 'reports'].some(can)) unsubs.push(F.onSnapshot(F.query(F.collection(db, 'orders'), F.where('at', '>=', since.getTime())), snap => {
    S.orders = orderDocs(snap).sort((a, b) => a.at - b.at); syncSold();
    if (!firstOrders) { const fresh = snap.docChanges().filter(c => !c.doc.metadata.hasPendingWrites && c.doc.data().status === 'new' && ((c.type === 'added' && !waitPay(c.doc.data())) || (c.type === 'modified' && c.doc.data().paidAt > Date.now() - 60000 && c.doc.data().pay === 'online'))); const cx = snap.docChanges().filter(c => c.type === 'modified' && c.doc.data().status === 'cancelled' && c.doc.data().cancelBy === 'customer' && c.doc.data().t_cancelled > Date.now() - 60000 && !c.doc.data().refundedAt && !c.doc.data().refundPending); if (cx.length) { staffPing(`الزبون لغى الطلب #${cx[cx.length - 1].doc.data().no}`); }
    if (fresh.length) { const last = fresh[fresh.length - 1].doc.data(); staffPing(last.giftFor ? 'طلب هدية جديد، فعّله من قسم الهدايا' : `طلب جديد #${last.no}`); }
      const ed = snap.docChanges().filter(c => c.type === 'modified' && c.doc.data().edited > Date.now() - 60000 && c.doc.data().status === 'new' && !c.doc.metadata.hasPendingWrites); if (ed.length) { staffPing(`العميل عدّل الطلب #${ed[ed.length - 1].doc.data().no}`); }
      const arr = snap.docChanges().filter(c => c.type === 'modified' && c.doc.data().arrived > Date.now() - 120000 && ['new', 'preparing', 'ready'].includes(c.doc.data().status) && !c.doc.metadata.hasPendingWrites && !arrivedSeen[c.doc.id]);
      arr.forEach(c => { arrivedSeen[c.doc.id] = 1; const o = c.doc.data(); staffPing(`🚗 الزبون وصل: طلب #${o.no}${o.car?.plate ? ' · لوحة ' + o.car.plate : ''}${o.car?.color || o.car?.type ? ' · ' + [o.car.color, o.car.type].filter(Boolean).join(' ') : ''}`, arriveChime, 'arr', 9000); }); }
    if (firstOrders) { setTimeout(rest, 300); setTimeout(moveReceipts, 8000); } firstOrders = false; soon(); }, e => { console.warn('orders', e.code); if (e.code !== 'permission-denied') retry(); }));
  /* The orders come first; the other sections start right after, so they don't slow down the first screen. */
  let restOn = false; const gen = staffGen; const rest = () => { if (restOn || gen !== staffGen) return; restOn = true; startRest(); };
  setTimeout(rest, ['orders', 'dashboard', 'sales', 'customers', 'staff', 'pos', 'reports'].some(can) ? 2500 : 0);
}
function startRest() {
  if (can('gifts') || can('pos') || can('orders')) giftLookReady(); /* load the gift card look early */
  if (!me) return;
  ptsMark();
  if (can('purchases') || can('dashboard') || can('reports')) unsubs.push(listen('purchases', F.collection(db, 'purchases')));
  if (can('customers') || can('reports')) { unsubs.push(listen('customers', F.collection(db, 'customers'))); unsubs.push(listen('plog', F.collection(db, 'plog'))); }
  if (can('coupons')) unsubs.push(listen('coupons', F.collection(db, 'coupons'), d => ({...d.data(), code: d.id})));
  if (can('gifts') || can('dashboard') || can('reports')) unsubs.push(listen('gifts', F.collection(db, 'gifts'), d => cleanGift(d.data(), d.id)));
  if (can('staff')) unsubs.push(listen('employees', F.collection(db, 'staff')));
  if (can('sales') || can('reports')) unsubs.push(listen('closes', F.collection(db, 'closes')));
  if (['finance', 'sales', 'purchases', 'reports'].some(can)) { unsubs.push(listen('accounts', F.collection(db, 'accounts'))); unsubs.push(listen('txns', F.collection(db, 'txns'))); }
  if (can('purchases')) unsubs.push(listen('porders', F.collection(db, 'porders')));
  if (can('finance') || can('reports')) unsubs.push(listen('expenses', F.collection(db, 'expenses')));
  if (me?.role === 'owner') unsubs.push(listen('ratings', F.query(F.collection(db, 'ratings'), F.orderBy('at', 'desc'), F.limit(300)), d => cleanRating(d.data(), d.id)));
}
function stopStaff() { staffGen++; unsubs.forEach(u => u()); unsubs = []; firstOrders = true; Object.assign(S, {plog: [], accounts: [], txns: [], porders: [], orders: [], purchases: [], expenses: [], customers: [], coupons: [], gifts: [], employees: [], closes: []}); }

/* ---------- auth ---------- */
let me = null; let meUnsub = null;
F.onAuthStateChanged(auth, user => {
  meUnsub && meUnsub(); meUnsub = null;
  if (!user) { me = null; stopStaff(); ready.auth = true; soon(); return; }
  /* Start loading at once with the role saved from this person's last sign-in, instead of waiting a round trip
     (slow from far away) for the staff record. The record below still decides: rules check every read, and a
     changed or stopped account is corrected or signed out as soon as it arrives. */
  try { const c = JSON.parse(localStorage.getItem('lc.me') || 'null'); if (!me && c && c.id === user.uid && c.active) { me = {...c, email: user.email}; startStaff(); ready.auth = true; if (!route()) go(firstPage()); else soon(); } } catch (e) {}
  meUnsub = F.onSnapshot(F.doc(db, 'staff', user.uid), d => {
    if (d.metadata.hasPendingWrites) return;
    const prev = me && me.perms.join();
    const x = d.data();
    if (!x || !x.active) { if (!d.metadata.fromCache || x) localStorage.removeItem('lc.me'); if (me && staffRoutes.includes(route())) location.hash = ''; me = null; stopStaff(); ready.auth = true; if (x && !x.active) { toast('هذا الحساب موقوف'); F.signOut(auth); } else if (!x && ready.setup && !d.metadata.fromCache) { toast('هذا الحساب ما له صلاحية دخول'); F.signOut(auth); } soon(); return; }
    me = {...x, id: user.uid, email: user.email};
    try { localStorage.setItem('lc.me', JSON.stringify({id: user.uid, role: x.role, perms: x.perms || [], active: true, name: x.name || '', noPts: x.noPts || []})); } catch (e) {}
    if (prev !== me.perms.join()) startStaff();
    ready.auth = true; if (!route()) go(firstPage()); else soon();
  }, () => { ready.auth = true; soon(); });
});
const firstPage = () => (me && (me.perms.find(p => p !== 'pos') || 'orders')) || '';

/* The café's real menu with its own photos (files in menu/). Prices are a starting point the owner edits. */
const MENU_CATS = [['hot', 'قهوة ساخنة', 'Hot coffee'], ['cold', 'مشروبات باردة', 'Cold drinks'], ['sweet', 'حلويات', 'Desserts']];
const MENU_ITEMS = [
  ['إسبريسو', 'Espresso', 'hot', 1.0, .25, 'شوت مركّز بكريمة ذهبية', 'A rich shot with golden crema', 'espresso'],
  ['أمريكانو', 'Americano', 'hot', 1.2, .3, 'إسبريسو مع ماء حار', 'Espresso with hot water', 'americano'],
  ['قهوة مقطرة', 'Drip Coffee', 'hot', 1.3, .3, 'قهوة اليوم بالتقطير', "Today's drip coffee", 'drip-coffee'],
  ['لاتيه', 'Latte', 'hot', 1.6, .45, 'إسبريسو مع حليب مخملي ناعم', 'Espresso with silky milk', 'latte'],
  ['كابتشينو', 'Cappuccino', 'hot', 1.5, .42, 'رغوة كثيفة ورشة كاكاو', 'Thick foam with a dusting of cocoa', 'cappuccino'],
  ['فلات وايت', 'Flat White', 'hot', 1.7, .48, 'دبل شوت بحليب قليل', 'Double shot with a little milk', 'flat-white'],
  ['سبانش لاتيه', 'Spanish Latte', 'hot', 1.9, .55, 'حليب مكثف محلى بلمسة كريمية', 'Sweetened condensed milk, creamy touch', 'spanish-latte'],
  ['موكا', 'Mocha', 'hot', 1.8, .55, 'إسبريسو مع شوكولاتة وحليب', 'Espresso with chocolate and milk', 'mocha'],
  ['آيس أمريكانو', 'Iced Americano', 'cold', 1.4, .3, 'إسبريسو وماء بارد على الثلج', 'Espresso and cold water over ice', 'iced-americano'],
  ['آيس أمريكانو برتقال', 'Iced Orange Americano', 'cold', 1.7, .4, 'أمريكانو بارد مع شريحة برتقال', 'Iced americano with an orange slice', 'iced-orange-americano'],
  ['كولد برو', 'Cold Brew', 'cold', 1.9, .4, 'منقوع 18 ساعة، منعش وناعم', 'Steeped 18 hours, smooth and refreshing', 'cold-brew'],
  ['آيس لاتيه', 'Iced Latte', 'cold', 1.8, .5, 'لاتيه بارد على الثلج', 'Cold latte over ice', 'iced-latte'],
  ['آيس سبانش لاتيه', 'Iced Spanish Latte', 'cold', 2.1, .6, 'المفضل عند زبائن لوكال', 'A Local favourite', 'iced-spanish'],
  ['آيس كراميل لاتيه', 'Iced Caramel Latte', 'cold', 2.1, .6, 'لاتيه بارد مع الكراميل', 'Iced latte with caramel', 'iced-caramel'],
  ['آيس موكا', 'Iced Mocha', 'cold', 2.1, .6, 'شوكولاتة وإسبريسو وحليب على الثلج', 'Chocolate, espresso and milk over ice', 'iced-mocha'],
  ['آيس لاتيه بستاشيو', 'Iced Pistachio Latte', 'cold', 2.3, .75, 'لاتيه بارد مع صوص الفستق', 'Iced latte with pistachio sauce', 'iced-pistachio'],
  ['آيس ماتشا لاتيه', 'Iced Matcha Latte', 'cold', 2.2, .7, 'ماتشا ياباني مع حليب', 'Japanese matcha with milk', 'iced-matcha'],
  ['ماتشا فراولة', 'Strawberry Matcha', 'cold', 2.4, .8, 'ماتشا فوق حليب الفراولة', 'Matcha over strawberry milk', 'strawberry-matcha'],
  ['كركديه بالليمون', 'Iced Hibiscus Lemon', 'cold', 1.5, .35, 'كركديه بارد مع شريحة ليمون', 'Iced hibiscus with a slice of lemon', 'iced-hibiscus'],
  ['آيس بيري', 'Iced Berry', 'cold', 1.6, .4, 'توت أحمر منعش على الثلج', 'Refreshing red berries over ice', 'iced-berry'],
  ['آيس تي خوخ', 'Peach Iced Tea', 'cold', 1.6, .4, 'شاي بارد مع قطع الخوخ', 'Iced tea with peach slices', 'peach-tea'],
  ['موهيتو توت', 'Blueberry Mojito', 'cold', 1.8, .5, 'توت أزرق ونعناع وليمون', 'Blueberry, mint and lime', 'blueberry-mojito'],
  ['عصير مانجو', 'Mango Juice', 'cold', 1.6, .5, 'مانجو طازج على الثلج', 'Fresh mango over ice', 'mango-juice'],
  ['سموذي توت', 'Berry Smoothie', 'cold', 1.9, .6, 'توت مشكّل مخفوق', 'Blended mixed berries', 'berry-smoothie'],
  ['تشيز كيك مانجو', 'Mango Cheesecake', 'sweet', 2.0, .8, 'قطعة تشيز كيك بالمانجو', 'Mango cheesecake slice', 'mango-cheesecake'],
  ['تشيز كيك شوكولاتة', 'Chocolate Cheesecake', 'sweet', 2.0, .8, 'تشيز كيك مع صوص الشوكولاتة', 'Cheesecake with chocolate sauce', 'choc-cheesecake'],
  ['كيكة الجزر', 'Carrot Cake', 'sweet', 1.8, .7, 'كيكة الجزر بكريمة الجبن', 'Carrot cake with cream cheese', 'carrot-cake'],
  ['كيكة شوكولاتة بندق', 'Chocolate Hazelnut Cake', 'sweet', 2.0, .8, 'شوكولاتة غنية مع البندق', 'Rich chocolate with hazelnut', 'choc-hazelnut-cake'],
  ['براونيز', 'Brownie', 'sweet', 1.5, .5, 'براونيز شوكولاتة طازج', 'Fresh chocolate brownie', 'brownie']];
function writeMenu(b) {
  MENU_CATS.forEach(([id, name, nameEn], i) => b.set(F.doc(db, 'cats', id), {name, nameEn, ord: i}));
  MENU_ITEMS.forEach(([name, nameEn, cat, price, cost, desc, descEn, img], i) => b.set(F.doc(db, 'products', uid(10)), {name, nameEn, cat, price, cost, desc, descEn, active: true, img: 'menu/' + img + '.jpg', ord: i}));
}
async function replaceMenu() {
  const keep = new Set(MENU_CATS.map(c => c[0]));
  try { const b = F.writeBatch(db); S.products.forEach(p => b.delete(F.doc(db, 'products', p.id))); S.cats.filter(c => !keep.has(c.id)).forEach(c => b.delete(F.doc(db, 'cats', c.id)));
    writeMenu(b); b.set(F.doc(db, 'settings', 'main'), {best: []}, {merge: true}); await b.commit(); audit('تعديل', 'استبدال المنيو بالكامل', S.products.length + ' صنف'); closeSheet(); toast('تم تحديث المنيو بالصور الجديدة'); } catch (e) { fail(e); }
}
function seedMenu() {
  const cats = [['hot', 'قهوة ساخنة'], ['cold', 'مشروبات باردة'], ['spec', 'مختصة'], ['sweet', 'حلويات']];
  const P = [['لاتيه', 'hot', 1.6, .45, 'إسبريسو مع حليب مخملي ناعم'], ['كابتشينو', 'hot', 1.5, .42, 'رغوة كثيفة وطعم متوازن'], ['سبانش لاتيه', 'hot', 1.9, .55, 'حليب مكثف محلى بلمسة كريمية'], ['فلات وايت', 'hot', 1.7, .48, 'دبل شوت بحليب قليل'],
    ['آيس لاتيه', 'cold', 1.8, .5, 'لاتيه بارد على الثلج'], ['آيس سبانش', 'cold', 2.1, .6, 'المفضل عند زبائن لوكال'], ['كولد برو', 'cold', 1.9, .4, 'منقوع 18 ساعة، منعش وناعم'], ['ماتشا لاتيه', 'cold', 2.2, .7, 'ماتشا ياباني مع حليب'],
    ['V60', 'spec', 2.3, .65, 'محصول اليوم بالتقطير اليدوي'], ['قهوة عمانية', 'spec', 1.2, .25, 'بالهيل والزعفران مع تمر'], ['كوكيز لوكال', 'sweet', 1.0, .3, 'شوكولاتة بلجيكية'], ['تشيز كيك', 'sweet', 2.0, .8, 'قطعة سان سباستيان']];
  const b = F.writeBatch(db); writeMenu(b);
  b.set(F.doc(db, 'settings', 'main'), DEF_SETTINGS, {merge: true});
  return b.commit();
}

function mkOrder({items, cust, car, pay, source, at = Date.now(), no, coupon = null, gift = null, name, phone, note = ''}) {
  const vatRate = (S?.settings?.vat ?? 5) / 100;
  const m3 = n => Math.round(n * 1000) / 1000; /* money in baisa: 3 decimals, no floating leftovers */
  const sub = m3(items.reduce((a, i) => a + i.price * i.qty, 0));
  let disc = 0;
  if (coupon) disc = m3(coupon.type === 'percent' ? sub * coupon.value / 100 : Math.min(sub, coupon.value));
  const afterDisc = m3(sub - disc);
  let giftUse = gift ? m3(Math.min(gift.balance, afterDisc)) : 0;
  const total = m3(afterDisc - giftUse);
  const vat = m3(afterDisc - afterDisc / (1 + vatRate)); /* prices include VAT */
  return {no, at, items, sub, disc, coupon: coupon?.code || '', gift: gift?.code || '', giftUse, total, vat, pay, source, status: 'new', paid: true,
    name: name ?? cust?.name ?? '', phone: phone ?? cust?.phone ?? '', car: car || {}, note};
}

/* 'qr' (stop and restart ordering from the menu QR) goes by role: the owner and managers, nobody else. The rules check the same. */
const can = p => !!(me && (me.role === 'owner' || (p === 'qr' ? me.role === 'manager' : (me.perms || []).includes(p))));
let cart = []; let cartMeta = {coupon: null, gift: null}; let posMode = false;
/* Gift a friend: the customer picks the gift from the normal menu. The order cart is put aside meanwhile and comes back after. */
let giftShop = null;
let editing = null; /* the customer's own order being edited: {id, no} */
let period = 1; let catSel = 'all'; let ordFilter = 'active'; let q = '';

/* ---------- art ---------- */
const LOOKS = {'لاتيه': ['top', '#c8956a'], 'كابتشينو': ['top', '#b47d55'], 'سبانش لاتيه': ['top', '#d2a679'], 'فلات وايت': ['top', '#a8714a'], 'آيس لاتيه': ['glass', '#b88a62', '#f1e6d6'], 'آيس سبانش': ['glass', '#c99a6c', '#f3e7d4'], 'كولد برو': ['glass', '#3a2215', '#6b4430'], 'ماتشا لاتيه': ['glass', '#7fa25a', '#eef3e2'], 'V60': ['v60', '#5a2f17'], 'قهوة عمانية': ['dallah', '#c9a24a'], 'كوكيز لوكال': ['cookie', '#b98a52'], 'تشيز كيك': ['cake', '#f0d9a8']};
const CAT_LOOK = {hot: ['top', '#c8956a'], cold: ['glass', '#b88a62', '#f1e6d6'], spec: ['v60', '#5a2f17'], sweet: ['cake', '#f0d9a8']};
const CAT_ICON = {hot: 'flame', cold: 'snowflake', spec: 'bean', sweet: 'cake-slice'};
const lookOf = p => LOOKS[p.name] || CAT_LOOK[p.cat] || CAT_LOOK.hot;
const TINT = {top: '#efe3d0', glass: '#e4eadb', v60: '#eee0d2', dallah: '#f1e6c9', cookie: '#f3e5cf', cake: '#f5e8d6'};
const tintOf = p => TINT[lookOf(p)[0]];
function artSVG(p, big) {
  if (p.img) return `<img src="${esc(p.img)}" alt="" loading="lazy">`;
  const [k, c, top] = lookOf(p); const id = 'g' + (p.id || 'x') + (big ? 'b' : '');
  const foam = '#f8efe2';
  if (k === 'top') return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="63" cy="66" r="50" fill="#3b2a1a" opacity=".10"/><circle cx="60" cy="60" r="50" fill="#fff"/><circle cx="60" cy="60" r="50" fill="none" stroke="#e8decd" stroke-width="1.5"/><rect x="88" y="52" width="26" height="16" rx="8" fill="#fbf8f3" stroke="#e2d6c3" stroke-width="1.5"/><circle cx="60" cy="60" r="38" fill="#fbf8f3" stroke="#e2d6c3" stroke-width="1.5"/><circle cx="60" cy="60" r="32" fill="${c}"/><circle cx="60" cy="60" r="32" fill="none" stroke="#4a2c16" stroke-opacity=".18" stroke-width="3"/>
  <path d="M60 82c-15-8-19-20-12-26 4-3 9-2 12 2 3-4 8-5 12-2 7 6 3 18-12 26z" fill="${foam}"/><ellipse cx="60" cy="47" rx="10" ry="5.5" fill="${foam}"/><ellipse cx="60" cy="39" rx="6.5" ry="3.5" fill="${foam}"/><path d="M60 34v46" stroke="${c}" stroke-width="1.6"/><path d="M14 70l22-6" stroke="#cbbfae" stroke-width="4" stroke-linecap="round"/></svg>`;
  if (k === 'glass') return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".45" stop-color="${top}"/><stop offset=".62" stop-color="${c}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><ellipse cx="60" cy="112" rx="30" ry="5" fill="#3b2a1a" opacity=".12"/><path d="M33 26h54l-7 80a7 7 0 0 1-7 6H47a7 7 0 0 1-7-6z" fill="#fff" fill-opacity=".55" stroke="#d6cbb8" stroke-width="1.5"/><path d="M35 40h50l-6 66a6 6 0 0 1-6 5H47a6 6 0 0 1-6-5z" fill="url(#${id})"/>
  <rect x="44" y="44" width="15" height="14" rx="3" fill="#fff" opacity=".55" transform="rotate(-10 51 51)"/><rect x="62" y="50" width="14" height="13" rx="3" fill="#fff" opacity=".45" transform="rotate(12 69 56)"/><rect x="50" y="60" width="12" height="11" rx="3" fill="#fff" opacity=".35"/><path d="M40 44l5 58" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/><rect x="29" y="21" width="62" height="7" rx="3.5" fill="#2b3421"/><path d="M68 21l12-19" stroke="#7a181c" stroke-width="6" stroke-linecap="round"/></svg>`;
  if (k === 'v60') return `<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="112" rx="32" ry="5" fill="#3b2a1a" opacity=".12"/><path d="M30 14h60L71 48H49z" fill="#fff" stroke="#d6cbb8" stroke-width="1.5"/><path d="M38 20h44" stroke="#e8ddd0" stroke-width="2"/><rect x="44" y="48" width="32" height="6" rx="3" fill="#2b3421"/><path d="M60 54v14" stroke="${c}" stroke-width="2.5" stroke-dasharray="3 3"/><path d="M34 62h52v30a18 18 0 0 1-18 18H52a18 18 0 0 1-18-18z" fill="#fff" fill-opacity=".6" stroke="#d6cbb8" stroke-width="1.5"/><path d="M36 76h48v16a16 16 0 0 1-16 16H52a16 16 0 0 1-16-16z" fill="${c}"/><path d="M86 70h6a8 8 0 0 1 0 16h-6" fill="none" stroke="#d6cbb8" stroke-width="3"/></svg>`;
  if (k === 'dallah') return `<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="66" rx="52" ry="46" fill="#fff"/><ellipse cx="60" cy="66" rx="52" ry="46" fill="none" stroke="#e8decd" stroke-width="1.5"/><g><circle cx="42" cy="56" r="18" fill="#fbf8f3" stroke="#d9c9a8" stroke-width="2"/><circle cx="42" cy="56" r="13" fill="${c}"/><circle cx="78" cy="56" r="18" fill="#fbf8f3" stroke="#d9c9a8" stroke-width="2"/><circle cx="78" cy="56" r="13" fill="${c}"/></g>${[[44, 90, -20], [60, 94, 0], [76, 90, 20]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="5.5" fill="#6b3416" transform="rotate(${r} ${x} ${y})"/><ellipse cx="${x - 2}" cy="${y - 2}" rx="3" ry="1.4" fill="#fff" opacity=".35" transform="rotate(${r} ${x} ${y})"/>`).join('')}</svg>`;
  if (k === 'cookie') return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="64" cy="66" r="44" fill="#3b2a1a" opacity=".10"/><path d="M60 16c10 0 12 6 20 8s14 10 16 18-2 14 2 22-6 18-14 22-12 10-22 10-16-6-24-8-12-12-14-20 2-14-2-22 6-18 14-22 14-8 24-8z" fill="${c}"/><path d="M60 22c9 0 11 5 18 7s12 9 14 16-2 12 2 19-5 16-12 19-11 9-20 9" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="3"/>${[[46, 44], [70, 40], [58, 62], [80, 66], [40, 72], [62, 84], [76, 88]].map(([x, y]) => `<path d="M${x} ${y}l6-2 3 6-5 4-5-3z" fill="#3a2215"/>`).join('')}</svg>`;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="98" rx="48" ry="10" fill="#fff" stroke="#e8decd" stroke-width="1.5"/><path d="M20 60l60-26 22 20v36H20z" fill="${c}"/><path d="M20 60l60-26 22 20z" fill="#8a4a24"/><path d="M20 60h82" stroke="#8a4a24" stroke-width="2"/><path d="M20 84h82v6H20z" fill="#c89a5e"/><path d="M20 72h82" stroke="#fff" stroke-opacity=".4" stroke-width="3"/><circle cx="86" cy="36" r="7" fill="#7a181c"/><path d="M86 29c2-6 7-7 9-6" stroke="#3e4a30" stroke-width="2" fill="none"/></svg>`;
}
const artFor = p => artSVG(p);

/* ---------- drink options ----------
   Groups live in settings/opts {g: {id: {n, en, multi, def, off, v: [{n, en, p, off, del}]}}, ord: [ids]} and staff edit them.
   Inside the app a choice is [name, price, nameEn, off, del]; a cart line keeps the choice's index, so a deleted choice stays as a tombstone.
   Each item may pick its groups (p.og) and hide single choices (p.ox = ['milk:3']); without p.og the old per-category set is used. */
/* Option groups belong to ONE item each (own = product id), so a group made in Espresso never shows on another item.
   Old shared groups (no own) are ignored, and dropped on the next save: the owner adds groups per item himself. */
const OPT_DEF = {};
let OPT = OPT_DEF, OPT_ORD = Object.keys(OPT_DEF);
const optIn = d => { if (!d || !d.g) return; const g = {}; for (const [k, x] of Object.entries(d.g)) if (x && x.own && Array.isArray(x.v)) g[k] = {own: x.own, n: x.n || '', en: x.en || '', multi: !!x.multi, def: +x.def || 0, off: !!x.off, v: x.v.map(c => [c.n || '', +c.p || 0, c.en || '', !!c.off, !!c.del])}; OPT = g; OPT_ORD = (d.ord || []).filter(k => g[k]).concat(Object.keys(g).filter(k => !(d.ord || []).includes(k))); };
const optOut = () => ({g: Object.fromEntries(Object.entries(OPT).map(([k, x]) => [k, {own: x.own, n: x.n, en: x.en || '', multi: !!x.multi, def: x.def || 0, off: !!x.off, v: x.v.map(c => ({n: c[0], p: +c[1] || 0, en: c[2] || '', off: !!c[3], del: !!c[4]}))}])), ord: OPT_ORD.filter(k => OPT[k])});
try { optIn(JSON.parse(localStorage.getItem('lc.opts') || 'null')); } catch (e) {}
const catOpts = p => [];
const optVis = (p, k, i) => { const c = OPT[k]?.v[i]; return !!c && !c[3] && !c[4] && !(p.ox || []).includes(k + ':' + i); };
const optIdx = (p, k) => (OPT[k]?.v || []).map((c, i) => i).filter(i => optVis(p, k, i));
const optsFor = p => (Array.isArray(p.og) ? p.og : catOpts(p)).filter(k => OPT[k] && OPT[k].own === p.id && !OPT[k].off && optIdx(p, k).length);
const optDef = (p, k) => { const o = OPT[k]; if (o.multi) return []; const vis = optIdx(p, k); return vis.includes(o.def) ? o.def : vis[0]; };
const defSel = p => { const s = {}; optsFor(p).forEach(k => s[k] = optDef(p, k)); return s; };
const optP = (k, i) => +OPT[k]?.v[i]?.[1] || 0;
function priceWith(p, s) { let x = p.price; Object.entries(s).forEach(([k, v]) => { if (!OPT[k] || OPT[k].own !== p.id) return; /* only this item's own option groups */ if (Array.isArray(v)) v.forEach(i => x += optP(k, i)); else x += optP(k, v); }); return Math.max(0, x); }
function optLabel(s) { const out = []; Object.entries(s).forEach(([k, v]) => { const o = OPT[k]; if (!o) return; if (Array.isArray(v)) v.forEach(i => o.v[i] && out.push(o.v[i][0])); else if (v !== o.def && o.v[v]) out.push(k === 'sugar' ? 'سكر ' + o.v[v][0] : o.v[v][0]); }); return out.join(' · '); }

/* ---------- audio ---------- */
let actx = null; const soundOn = true; /* always on (Mahmood); the browser only lets it play after the first tap on the page */
const unlockSound = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume().then(() => soundLocked() || render()).catch(() => {}); } catch (e) {} };
const soundLocked = () => !actx || actx.state !== 'running';
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, unlockSound, {capture: true, passive: true}));
function chime() {
  if (!actx || !soundOn) return;
  try { const t = actx.currentTime; [[880, 0], [1175, .18], [1568, .36]].forEach(([f, d]) => { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.35, t + d + .02); g.gain.exponentialRampToValueAtTime(.001, t + d + .5); o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + .55); }); } catch (e) {}
}
/* «العميل وصل»: a low two-tone beep-beep, twice (like a soft car horn), so staff can tell it from the new-order chime. */
function arriveChime() {
  if (!actx || !soundOn) return;
  try { const t = actx.currentTime; [0, .3, .9, 1.2].forEach(d => [392, 494].forEach(f => { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.3, t + d + .02); g.gain.setValueAtTime(.3, t + d + .17); g.gain.exponentialRampToValueAtTime(.001, t + d + .26); o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + .28); })); } catch (e) {}
}
function enableSound() { unlockSound(); setTimeout(() => { chime(); render(); }, 150); }

/* ---------- UI helpers ---------- */
function toast(t, cls = '', ms = 2600) { const d = document.createElement('div'); d.className = 'toast' + (cls ? ' ' + cls : ''); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), ms); }
function sheet(html, onMount) { const L = $('#layer'); const again = !!$('.sheet', L); const y = again ? [$('.sheet', L).scrollTop, $('.scrim', L).scrollTop] : null; L.innerHTML = `<div class="scrim${again ? ' still' : ''}"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`; if (y) { $('.sheet', L).scrollTop = y[0]; $('.scrim', L).scrollTop = y[1]; } const sc = $('.scrim', L); sc.addEventListener('click', e => { if (e.target === sc) closeSheet(); }); icons(); onMount && onMount($('.sheet', L)); }
function closeSheet() { $('#layer').innerHTML = ''; }
const sh = (title, x = '') => `<div class="sheet-h"><h2>${title}</h2>${x}<button class="btn icon ghost" data-close aria-label="إغلاق"><i data-lucide="x"></i></button></div>`;
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('تم النسخ'); } catch (e) { toast('انسخ الرابط يدوياً'); } }
let qrLib = null; const loadQR = () => qrLib || (qrLib = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'qrcode.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); }));
/* Camera scanner for gift cards: the phone's own detector when it has one, otherwise jsQR (loaded only when needed). */
let scanStream = null;
const stopScan = () => { if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; } };
async function giftScan() {
  if (!navigator.mediaDevices?.getUserMedia) return toast('الكاميرا غير متاحة على هذا الجهاز، اكتب الكود');
  sheet(`${sh('امسح باركود الهدية')}<div class="sec"><div style="position:relative;border-radius:16px;overflow:hidden;background:#000;aspect-ratio:1"><video id="scv" playsinline muted style="width:100%;height:100%;object-fit:cover"></video><div style="position:absolute;inset:18%;border:3px solid #fff;border-radius:18px;box-shadow:0 0 0 999px rgb(0 0 0/.35)"></div></div><p class="mute small" style="margin:0;text-align:center">وجّه الكاميرا على الباركود اللي في بطاقة الهدية</p></div>`);
  const v = $('#scv'); if (!v) return;
  try { scanStream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false}); } catch (e) { closeSheet(); return toast('ما قدرنا نفتح الكاميرا، اسمح للمتصفح باستخدامها'); }
  v.srcObject = scanStream; await v.play().catch(() => {});
  let det = null; if ('BarcodeDetector' in window) { try { det = new BarcodeDetector({formats: ['qr_code']}); } catch (e) {} }
  if (!det && !window.jsQR) await new Promise(ok => { const sc = document.createElement('script'); sc.src = 'jsqr.js'; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently: true});
  const tick = async () => {
    if (!scanStream || !v.isConnected) return stopScan();
    let txt = '';
    try {
      if (det) { const r = await det.detect(v); txt = r[0]?.rawValue || ''; }
      else if (window.jsQR && v.videoWidth) { const k = Math.min(1, 640 / v.videoWidth); cv.width = v.videoWidth * k; cv.height = v.videoHeight * k; cx.drawImage(v, 0, 0, cv.width, cv.height); txt = jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height)?.data || ''; }
    } catch (e) {}
    const m = txt.match(/#gift-([A-Za-z0-9]+)/) || txt.match(/^\s*([A-Za-z0-9]{6,12})\s*$/);
    if (m) { stopScan(); closeSheet(); if (navigator.vibrate) navigator.vibrate(80); go('gift-' + m[1].toUpperCase()); return; }
    requestAnimationFrame(tick);
  };
  tick();
}
/* Print-ready QR: a vector PDF (A4) drawn with plain rectangles, so it stays sharp at any size. */
async function qrPDF(text, file) {
  await loadQR(); const g = qrcode(0, 'H'); g.addData(text); g.make();
  const n = g.getModuleCount(), W = 595.28, H = 841.89, size = 400, cell = size / n, x0 = (W - size) / 2, y0 = (H - size) / 2 + 30;
  let d = '0 0 0 rg\n';
  for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!g.isDark(r, c)) { c++; continue; } let e = c; while (e < n && g.isDark(r, e)) e++; d += `${(x0 + c * cell).toFixed(3)} ${(y0 + size - (r + 1) * cell).toFixed(3)} ${((e - c) * cell).toFixed(3)} ${cell.toFixed(3)} re\n`; c = e; } }
  d += 'f\n';
  const name = String(S.settings.name || '').replace(/[^\x20-\x7e]/g, '').trim().replace(/[()\\]/g, '');
  const t = (str, sz, y) => `BT /F1 ${sz} Tf ${((W - str.length * sz * .55) / 2).toFixed(2)} ${y} Td (${str}) Tj ET\n`;
  if (name) d += t(name.toUpperCase(), 30, (y0 + size + 50).toFixed(2));
  d += '0.35 0.35 0.35 rg\n' + t('SCAN TO ORDER', 16, (y0 - 40).toFixed(2));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`, `<< /Length ${d.length} >>\nstream\n${d}endstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  let pdf = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xr = pdf.length; pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pdf], {type: 'application/pdf'})); a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function qrInto(el, text) { if (typeof qrcode === 'undefined') { loadQR().then(() => el.isConnected && qrInto(el, text)).catch(() => {}); return; } try { const g = qrcode(0, 'M'); g.addData(text); g.make(); el.innerHTML = g.createSvgTag({cellSize: 4, margin: 0}).replace(/fill="black"/g, 'fill="#0f2a44"'); } catch (e) {} }
function qr(el, text) { if (!el) return; if (typeof qrcode === 'undefined') { loadQR().then(() => el.isConnected && qr(el, text)).catch(() => {}); return; } try { const g = qrcode(0, 'M'); g.addData(text); g.make(); el.innerHTML = g.createSvgTag({cellSize: 6, margin: 0}).replace(/fill="black"/g, 'fill="#1d4e75"'); } catch (e) { el.textContent = ''; } }
const waLink = (phone, text) => `https://wa.me/${phoneIntl(phone)}?text=${encodeURIComponent(text)}`;
const fill = (t, o) => t.replace(/\{name\}/g, o.name || '').replace(/\{no\}/g, o.no).replace(/\{car\}/g, otypeOf(o) === 'table' ? 'طاولة ' + (o.table || '') : otypeOf(o) === 'delivery' ? (o.addr || '') : [o.car?.color, o.car?.type].filter(Boolean).join(' '));

/* ---------- install (PWA) ---------- */
let deferredPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
try { if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com')) navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {}); } catch (e) {}
function install() {
  if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.finally(() => deferredPrompt = null); return; }
  sheet(`${sh('ثبّت التطبيق على جوالك')}
  <div class="sec"><div class="card pad row" style="gap:14px"><img src="icon-192.png" alt="" style="width:64px;border-radius:16px"><div><b>${esc(cafeName())}</b><div class="mute small">يفتح بملء الشاشة مثل أي تطبيق، بدون متجر تطبيقات</div></div></div></div>
  <div class="sec"><h3><i data-lucide="smartphone"></i> آيفون (Safari)</h3><ol style="margin:0;padding-inline-start:22px;line-height:2">
  <li>اضغط زر المشاركة <i data-lucide="share"></i> أسفل الشاشة</li><li>اختر «إضافة إلى الشاشة الرئيسية»</li><li>اضغط «إضافة»</li></ol></div>
  <div class="sec"><h3><i data-lucide="smartphone"></i> أندرويد (Chrome)</h3><ol style="margin:0;padding-inline-start:22px;line-height:2">
  <li>اضغط القائمة <i data-lucide="ellipsis-vertical"></i> أعلى المتصفح</li><li>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</li></ol></div>
  <div class="sec"><h3><i data-lucide="monitor"></i> الكمبيوتر (Chrome / Edge)</h3><p class="mute" style="margin:0">اضغط أيقونة التثبيت <i data-lucide="monitor-down"></i> في شريط العنوان.</p></div>`);
}

/* ---------- routing ---------- */
const staffRoutes = ['ratings', 'dashboard', 'orders', 'pos', 'sales', 'purchases', 'porders', 'finance', 'expenses', 'reports', 'customers', 'loyalty', 'products', 'coupons', 'gifts', 'staff', 'audit', 'settings', 'qr', 'more'];
function route() { return decodeURIComponent(location.hash.slice(1)); }
/* Staff alerts (sound + toast) only on staff screens: a staff browser that opens the customer menu or a track page stays quiet. */
const onCustPage = () => /^(menu|track-|gift-|coupon-)/.test(route());
function staffPing(msg, snd = chime, cls = '', ms) { if (onCustPage()) return; snd(); toast(msg, cls, ms); }

function go(h) { if (location.hash.slice(1) === h) render(); else location.hash = h; }
addEventListener('hashchange', () => { drawer = false; closeSheet(); render(); scrollTo(0, 0); });

function render() {
  const r = route();
  const mf = document.querySelector('link[rel=manifest]'); if (mf) { const want = (r === '' || staffRoutes.includes(r)) ? 'manifest.webmanifest' : r.startsWith('track-') ? 'manifest-track.webmanifest' : 'manifest-menu.webmanifest'; if (!mf.href.endsWith(want)) mf.setAttribute('href', want); }
  /* On an order page the address carries ?t=<order>, so "Add to Home Screen" (iPhone) saves that order's page. */
  try { const want = r.startsWith('track-') ? '?t=' + encodeURIComponent(r.slice(6)) : ''; if (location.search !== want && (want || /[?&]t=/.test(location.search))) history.replaceState(history.state, '', location.pathname + want + location.hash); } catch (e) {}
  if (r.startsWith('coupon-')) return openCoupon(r.slice(7));
  if (r.startsWith('gift-')) return renderGift(r.slice(5));
  if (r.startsWith('track-')) return renderTrack(r.slice(6));
  if (r === 'menu') { posMode = false; return !ready.menu ? renderSplash() : !otAsked && !editing ? renderLanding() : renderMenu(); }
  if (!ready.auth) return renderSplash();
  if (r === '') return me ? go(firstPage()) : renderLogin();
  if (staffRoutes.includes(r) && me) return renderStaff(r);
  render404();
}
function renderSplash() { APP.html = `<div class="login"><img src="${LOGO()}" alt="" style="width:200px;animation:pop .6s"></div>`; }
async function openCoupon(k) {
  const c = await fetchCoupon(k); if (c) { cartMeta.coupon = c; posMode = false; }
  if (route() !== 'coupon-' + k) return;
  renderMenu(c ? `كوبون ${esc(c.code)} مفعّل: ${c.type === 'percent' ? c.value + '%' : omr(c.value) + ' ' + cur() + ''} خصم على طلبك` : 'هذا الكوبون غير صالح أو منتهي');
}

function render404() {
  document.title = '404';
  APP.html = `<div class="nf"><div class="nf-n">404</div><h1>الصفحة غير موجودة</h1><p class="mute">الرابط اللي فتحته غير صحيح أو لم يعد متاحاً.</p><a class="btn pri" href="#menu"><i data-lucide="coffee"></i> المنيو</a></div>`; icons();
}

/* =================== CUSTOMER MENU =================== */
/* mine = the coupon of an order being edited: its use is already counted, so the limit and dates don't apply again. */
async function fetchCoupon(c, mine) {
  const k = String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!k) return null;
  try { const d = await F.getDoc(F.doc(db, 'coupons', k)); const x = d.data(); if (x && mine) return {...x, code: k}; if (!x || !x.active) return null; if (x.expires && x.expires < today()) return null; if (x.max && x.used >= x.max) return null; return {...x, code: k}; } catch (e) { return null; }
}

async function fetchGift(c) {
  const k = String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!k) return null;
  try { const d = await F.getDoc(F.doc(db, 'gifts', k)); const x = d.data(); return x ? cleanGift(x, k) : null; } catch (e) { return null; }
}

const cartCount = () => cart.reduce((a, i) => a + i.qty, 0);
const cartSum = () => cart.reduce((a, i) => a + i.qty * i.price, 0);
let bump = false;
/* «نفد اليوم»: a product marked sold out for today (Oman date). It comes back on its own the next day. */
const omToday = () => new Date(Date.now() + tzOff()).toISOString().slice(0, 10);
/* Stock: p.dq = quantity set by the owner at p.dqAt (missing = no limit, 0 = unavailable). Orders since then lower it. */
const hasQty = p => p?.dq !== undefined && p?.dq !== null && p?.dq !== '';
const soldSince = p => p?.sold?.at === p?.dqAt ? +p.sold.n || 0 : 0;
const leftOf = p => hasQty(p) ? Math.max(0, +p.dq - soldSince(p)) + (!posMode && editing?.own?.[p.id] || 0) : Infinity;
const isOut = p => !!p && (p.soldOut === omToday() || leftOf(p) <= 0);
const OUT_TXT = 'غير متوفر';
/* Staff screens count the orders since the quantity was set and write products/{id}.sold = {at: dqAt, n}, so the menu
   shows «غير متوفر» once the quantity is used up. Same value from every device, so it is safe to run everywhere. */
let soldT = 0;
function syncSold() { clearTimeout(soldT); soldT = setTimeout(() => {
  if (!me || !(can('orders') || can('pos'))) return;
  const win = dayStart(today()) - 35 * 864e5; /* the orders listener holds the last 35 days */
  S.products.filter(p => hasQty(p) && +p.dq > 0 && p.dqAt).forEach(p => {
    let v = 0; S.orders.forEach(o => { if (o.at < p.dqAt || o.status === 'cancelled' || o.giftFor || waitPay(o)) return; (o.items || []).forEach(i => { if (i.pid === p.id) v += +i.qty || 0; }); });
    if (p.dqAt < win) v = Math.max(v, soldSince(p)); /* older orders are outside the window: never count down */
    if (p.sold?.at === p.dqAt && +p.sold.n === v) return; p.sold = {at: p.dqAt, n: v}; F.updateDoc(F.doc(db, 'products', p.id), {sold: {at: p.dqAt, n: v}}).catch(() => {}); });
}, 800); }
function addLine(p, sel, qty = 1) {
  if (isOut(p)) return toast(`${p.name} ${OUT_TXT}`);
  if (!giftShop && pidQty(p.id) + qty > leftOf(p)) return toast(`باقي ${leftOf(p)} بس من ${p.name}`);
  const key = p.id + '|' + JSON.stringify(sel); const l = cart.find(x => x.key === key);
  if (l) l.qty += qty; else cart.push({key, pid: p.id, name: p.name, opts: optLabel(sel), sel: strip(sel), price: +priceWith(p, sel).toFixed(3), cost: p.cost, qty});
  bump = true;
}
function addToCart(pid) { const p = S.products.find(x => x.id === pid); if (p) addLine(p, giftShop ? {} : defSel(p)); }
function startGiftShop() { if (posMode) return; if (qrStop()) return toast(closedMsg()); if (!giftShop) { giftShop = {cart, meta: cartMeta}; cart = []; cartMeta = {coupon: null, gift: null}; } otAsked = true; closeSheet(); if (route() !== 'menu') go('menu'); else render(); scrollTo(0, 0); }
function endGiftShop() { if (!giftShop) return; cart = giftShop.cart; cartMeta = giftShop.meta; giftShop = null; }
function changeLine(key, d) { const l = cart.find(x => x.key === key); if (l && d > 0 && !giftShop) { const p = S.products.find(x => x.id === l.pid); if (pidQty(l.pid) + d > leftOf(p)) { toast(`باقي ${leftOf(p)} بس من ${l.name}`); return; } } if (l) l.qty += d; cart = cart.filter(x => x.qty > 0); }
const pidQty = pid => cart.filter(x => x.pid === pid).reduce((a, x) => a + x.qty, 0);
function bestSellers() {
  const ids = S.settings.best || []; const act = S.products.filter(p => p.active);
  const b = ids.map(id => act.find(p => p.id === id)).filter(Boolean);
  return (b.length >= 3 ? b : act).slice(0, 6);
}

function greeting() { const h = new Date().getHours(); return h >= 4 && h < 12 ? ['sun', 'صباح القهوة'] : h < 17 ? ['sun', 'يومك أحلى مع قهوة'] : h < 19 ? ['sunset', 'عصرية قهوة؟'] : ['moon', 'مساء الخير']; }

/* Landing page: the first thing a customer sees after scanning the QR. Everything on it is set in Settings. */
const SVG = (d, extra = '') => `<svg viewBox="0 0 24 24" width="24" height="24" ${extra}>${d}</svg>`;
const SOC_IC = {
  whatsapp: SVG('<path d="M3.6 20.4l1.2-4a8.6 8.6 0 1 1 3.3 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.2 7.6c-.5 0-1.1.6-1.1 1.5 0 2.9 3.6 6.6 6.8 6.6.9 0 1.5-.6 1.5-1.2l-.1-.6-1.9-.9-.9 1c-1.4-.5-2.6-1.7-3.1-3.1l.9-.9-.8-2z" fill="currentColor"/>'),
  tiktok: SVG('<path d="M14.5 3c.3 2.3 1.8 3.9 4.2 4.1v2.8c-1.5 0-2.9-.4-4.1-1.2v5.9a5.3 5.3 0 1 1-5.3-5.3c.3 0 .6 0 .9.1v2.9a2.5 2.5 0 1 0 1.6 2.3V3z" fill="currentColor"/>'),
  snap: SVG('<path d="M12 3.2c2.9 0 4.8 2.1 4.8 4.9v2.2c.6.2 1.3-.4 1.7.1.4.5-.5 1-1.4 1.4.3 1.6 1.7 3 3.4 3.5-.2.6-1.3.8-2 .9-.2.4-.1 1-.5 1.1-.7.1-1.5-.2-2.4.2-.9.4-1.8 1.4-3.6 1.4s-2.7-1-3.6-1.4c-.9-.4-1.7-.1-2.4-.2-.4-.1-.3-.7-.5-1.1-.7-.1-1.8-.3-2-.9 1.7-.5 3.1-1.9 3.4-3.5-.9-.4-1.8-.9-1.4-1.4.4-.5 1.1.1 1.7-.1V8.1c0-2.8 1.9-4.9 4.8-4.9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'),
  x: SVG('<path d="M4 4h4.6l11.4 16h-4.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M19.6 4l-6.4 7.2M4.4 20l6.4-7.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>')
};
const handle = v => String(v || '').trim().replace(/^@/, '').replace(/\s+/g, '');
const isURL = v => /^https?:\/\//i.test(String(v || '').trim());
/* [setting, label, icon, link builder, input hint] */
const SOC = [
  ['socWa', 'واتساب', 'whatsapp', v => 'https://wa.me/' + phoneIntl(v), 'رقم الواتساب 9XXXXXXX'],
  ['socIg', 'انستقرام', 'instagram', v => isURL(v) ? v.trim() : 'https://instagram.com/' + handle(v), 'اسم الحساب أو الرابط'],
  ['socMap', 'موقع الكافيه', 'map-pin', v => isURL(v) ? v.trim() : 'https://maps.google.com/?q=' + encodeURIComponent(v.trim()), 'رابط خرائط قوقل'],
  ['socTt', 'تيك توك', 'tiktok', v => isURL(v) ? v.trim() : 'https://www.tiktok.com/@' + handle(v), 'اسم الحساب أو الرابط'],
  ['socSnap', 'سناب شات', 'snap', v => isURL(v) ? v.trim() : 'https://www.snapchat.com/add/' + handle(v), 'اسم الحساب أو الرابط'],
  ['socX', 'إكس (تويتر)', 'x', v => isURL(v) ? v.trim() : 'https://x.com/' + handle(v), 'اسم الحساب أو الرابط']
];
const socIcon = ic => SOC_IC[ic] || `<i data-lucide="${ic}"></i>`;
const LAND_EM = {table: '🍽️', car: '🚗', delivery: '🛵'};
/* ---------- opening hours (Settings › أوقات العمل), two periods a day, in Oman time ---------- */
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const hm = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const t12 = mins => { mins %= 1440; const h = Math.floor(mins / 60), m = mins % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const dayPeriods = (H, d) => { const x = H['d' + d] || {}; if (x.off) return []; return [[x.a1, x.b1], [x.a2, x.b2]].map(([a, b]) => [hm(a), hm(b)]).filter(([a, b]) => a !== null && b !== null).map(([a, b]) => [a, b <= a ? b + 1440 : b]); };
const hoursSet = H => H && DAYS.some((_, d) => H['d' + d]?.off || dayPeriods(H, d).length);
function openState(H) {
  const om = new Date(Date.now() + tzOff()); const d = om.getUTCDay(); const now = om.getUTCHours() * 60 + om.getUTCMinutes();
  for (const [a, b] of dayPeriods(H, d)) if (now >= a && now < b) return {open: true, until: b};
  for (const [a, b] of dayPeriods(H, (d + 6) % 7)) if (b > 1440 && now < b - 1440) return {open: true, until: b};
  for (let k = 0; k < 7; k++) { const dd = (d + k) % 7; const next = dayPeriods(H, dd).map(p => p[0]).filter(a => k || a > now).sort((x, y) => x - y)[0]; if (next !== undefined) return {open: false, at: next, day: k === 0 ? '' : k === 1 ? 'بكرة' : DAYS[dd]}; }
  return {open: false};
}
function hoursHTML(st) {
  const H = st.hours; if (!hoursSet(H)) return '';
  const s = openState(H); const today = new Date(Date.now() + tzOff()).getUTCDay();
  const order = [...Array(7)].map((_, k) => (today + k) % 7);
  return `<details class="lhours"><summary><span class="hdot ${s.open ? 'on' : ''}"></span><b>${s.open ? 'مفتوح الآن' : 'مغلق الآن'}</b>${s.open ? `<span>· يغلق ${t12(s.until)}</span>` : s.at !== undefined ? `<span>· يفتح ${s.day ? s.day + ' ' : ''}${t12(s.at)}</span>` : ''}<i data-lucide="chevron-down"></i></summary>
  <ul>${order.map(d => { const ps = dayPeriods(H, d); return `<li class="${d === today ? 'today' : ''}"><span>${DAYS[d]}</span><span class="num">${ps.length ? ps.map(([a, b]) => `${t12(a)} – ${t12(b)}`).join('<br>') : 'مغلق'}</span></li>`; }).join('')}</ul></details>`;
}

/* ---------- «طلباتي»: the customer's orders, remembered on this phone only (no lookup by phone number) ---------- */
const myList = () => { try { return JSON.parse(localStorage.getItem('lc.mine') || '[]').filter(x => x && okId(x.id)); } catch (e) { return []; } }; /* older versions also saved bare ids here */
function myAdd(id, no) { const l = myList(); if (l.some(x => x.id === id)) return; l.unshift({id, no, at: Date.now()}); try { localStorage.setItem('lc.mine', JSON.stringify(l.slice(0, 15))); } catch (e) {} }
const myCache = {}; let myLoaded = false;
const myActive = () => myList().filter(x => { const o = S.track[x.id] || myCache[x.id]; return o && ['new', 'preparing', 'ready'].includes(o.status); }).length;
async function myLoad() {
  if (myLoaded) return; myLoaded = true;
  await Promise.all(myList().map(x => F.getDoc(F.doc(db, 'orders', x.id)).then(d => { myCache[x.id] = d.exists() ? cleanOrder(d.data(), x.id) : null; }).catch(() => {})));
  if (route() === 'menu') render(); if ($('#mylist')) myOrders(false);
}
function myOrders(fresh = true) {
  if (fresh) { myLoaded = false; myLoad(); }
  const l = myList().filter(x => myCache[x.id] !== null);
  const st = o => !o ? ['…', 'g'] : waitPay(o) && o.status !== 'cancelled' ? ['بانتظار الدفع', 'w'] : o.status === 'ready' ? [{table: 'في الطريق لطاولتك', delivery: 'في الطريق لعنوانك'}[otypeOf(o)] || 'في الطريق لسيارتك', 'ok'] : STATUS[o.status] || ['', 'g'];
  sheet(`${sh('طلباتي')}<div class="sec" id="mylist">${l.length ? l.map(x => { const o = S.track[x.id] || myCache[x.id]; const [t, c] = st(o); return `<a class="myrow" href="#track-${esc(x.id)}"><span class="no num">#${esc(x.no)}</span><span class="sp"><b>${o ? o.items.map(i => i.qty + '× ' + esc(i.name)).join('، ') : ''}</b><span class="mute small">${fmtDT(o?.at || x.at)}</span></span><span class="pill ${c}">${esc(t)}</span><i data-lucide="chevron-left"></i></a>`; }).join('') : '<div class="empty">ما عندك طلبات على هذا الجوال</div>'}
  <p class="mute small" style="margin:4px 0 0;text-align:center">الطلبات محفوظة على هذا الجوال فقط</p></div>`);
}

/* ---------- «نقاطي»: the customer's loyalty balance ----------
   Customer records are closed to customers, so the server answers, and only for orders kept on this phone that were delivered. */
const ptsBal = {};
async function ptsAsk(ids) {
  const r = await fetch(PUSH_FN + '/points', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ids})});
  if (!r.ok) throw new Error('points ' + r.status);
  return r.json();
}
/* The button shows only when this café's server knows how to answer. Staff screens find that out and save it in settings/main (ptsUp),
   which every phone reads with the menu, so customers don't wait for a check. Until it is saved, the phone checks by itself and remembers. */
let ptsUp = false, ptsTries = 0; try { ptsUp = localStorage.getItem('lc.ptsup') === '1'; } catch (e) {}
const ptsLive = () => ptsUp || S.settings.ptsUp === true;
function ptsProbe() {
  if (ptsLive() || ptsTries) return; ptsTries = 1;
  const go = () => ptsAsk([]).then(() => { ptsUp = true; try { localStorage.setItem('lc.ptsup', '1'); } catch (e) {} if (route() === 'menu') render(); });
  go().catch(() => setTimeout(() => go().catch(() => {}), 3000));
}
const ptsMark = () => { if (can('settings') && S.settings.ptsUp !== true) ptsAsk([]).then(() => put('settings', 'main', {ptsUp: true}, false)).catch(() => {}); };
/* Track page: ask once for each award (again if the award changes), then draw the balance beside the earned points. */
function ptsTrack(o) {
  const k = o.id + ':' + o.pts; if (!LP.on || !o.pts || k in ptsBal) return;
  ptsBal[k] = null;
  ptsAsk([o.id]).then(b => { if (typeof b.pts === 'number') { ptsBal[k] = b.pts; if (route() === 'track-' + o.id) renderTrack(o.id); } }).catch(e => console.warn('points', e));
}
let ptsRun = 0;
async function myPoints() {
  const run = ++ptsRun; const ids = myList().map(x => x.id);
  const show = h => sheet(`${sh('نقاطي')}<div class="sec mypts" id="mypts">${h}</div>`);
  const none = '<div class="empty">نقاطك تظهر هنا بعد ما تستلم أول طلب من هذا الجوال</div>';
  if (!ids.length) return show(none);
  show('<div class="empty">لحظة، نجيب رصيدك…</div>');
  let b; try { b = await ptsAsk(ids); } catch (e) { console.warn('points', e); }
  if (run !== ptsRun || !$('#mypts')) return; /* closed or tapped again meanwhile */
  if (!b) return show('<div class="empty">ما قدرنا نجيب رصيدك الحين</div><button class="btn pri block" data-act="my-points">جرّب مرة ثانية</button>');
  if (typeof b.pts !== 'number') return show(none);
  const need = Math.max(1, +LP.redeemPts || 1), times = Math.floor(b.pts / need), left = need - b.pts % need, val = +LP.redeemVal || 0;
  show(`<div class="mp-top"><b class="num">${b.pts}</b><span>نقطة</span></div>
  ${val > 0 ? `${times ? `<div class="pill ok" style="margin:auto;white-space:normal"><i data-lucide="star"></i><span>عندك خصم ${omr(times * val)} ${cur()}، اطلبه من الموظف</span></div>` : ''}
  <div class="mp-bar" aria-hidden="true"><i style="width:${Math.round((need - left) / need * 100)}%"></i></div>
  <p style="margin:0;text-align:center">${times ? `<span>باقي ${left} نقطة للخصم التالي</span>` : `<span>باقي ${left} نقطة وتحصل خصم ${omr(val)} ${cur()}</span>`}</p>` : ''}
  <p class="mute small" style="margin:0;text-align:center"><span>الرصيد للرقم المنتهي بـ</span> <span class="num" dir="ltr">${esc(b.tail)}</span></p>`);
}

/* Outside opening hours, customers can browse the menu but can't send a new order. */
/* Ordering stopped by the owner or a manager (the switch beside the QR). An order already sent can still be edited, and the cashier keeps working. */
const qrStop = () => !posMode && !editing && S.qr.off === true;
const stopBox = () => qrStop() ? `<div class="stopbox" role="status"><i data-lucide="alert-triangle"></i><div><b>الطلب موقوف الحين</b><p data-notr dir="auto">${esc(S.qr.why)}</p></div></div>` : '';
/* An order refused by the server: if ordering was stopped a moment ago and this phone hadn't heard yet, show the reason. */
async function stoppedNow(e) {
  if (e.code !== 'permission-denied' || posMode) return false;
  try { const d = await F.getDoc(F.doc(db, 'settings', 'qr')); setQr(d.data()); } catch (er) {}
  if (!qrStop()) return false;
  closeSheet(); render(); scrollTo(0, 0); toast('الطلب موقوف الحين'); return true;
}
function closedMsg() { if (qrStop()) return 'الطلب موقوف الحين'; const H = S.settings.hours; if (posMode || editing || !hoursSet(H)) return ''; const s = openState(H); if (s.open) return ''; return s.at !== undefined ? `مغلقين الحين، نفتح ${s.day ? s.day + ' ' : ''}الساعة ${t12(s.at)}` : 'مغلقين الحين'; }

function renderLanding() {
  const st = S.settings; const b = S.brand || {};
  document.title = st.name || 'Local Cafe';
  const types = ['table', 'car', 'delivery'].filter(k => oTypes().includes(k));
  const soc = SOC.filter(x => String(st[x[0]] || '').trim());
  if (myList().length) myLoad();
  if (!me && lpReady && LP.on) ptsProbe();
  APP.html = `<div class="land">
  <header class="lhero ${b.bg ? '' : 'nobg'}">${b.bg ? `<img class="lbg" src="${b.bg}" alt="">` : ''}${langBtn('btn sm langfloat')}
   ${me ? '<button type="button" class="btn sm lback" data-act="staff-home"><i data-lucide="arrow-right"></i> لوحة التحكم</button>' : ''}
   ${!me && myList().length ? `<button type="button" class="lmine" data-act="my-orders" aria-label="طلباتي" title="طلباتي"><i data-lucide="clipboard-list"></i>${myActive() ? `<span class="mybadge num">${myActive()}</span>` : ''}</button>` : ''}
   ${b.logo ? `<div class="lbadge"><img src="${b.logo}" alt=""></div>` : ''}
   <h1>${esc(st.name || 'Local Cafe')}</h1>${st.name2 ? `<div class="lname2" dir="auto">${esc(st.name2)}</div>` : ''}
   ${st.tagline ? `<p>${esc(st.tagline)}</p>` : ''}
   ${st.showRate !== false && st.rN > 0 ? `<div class="lrate" aria-label="التقييم ${st.rAvg} من 5"><span class="lstars" style="--p:${Math.max(0, Math.min(100, st.rAvg / 5 * 100))}%">★★★★★</span><b class="num">${(+st.rAvg).toFixed(1)}</b><span class="num">(${st.rN} <span>تقييم</span>)</span></div>` : ''}
   ${hoursHTML(st)}
  </header>
  <main class="lbody">
   ${stopBox()}
   ${(qrStop() ? [['browse', '☕', 'تصفّح المنيو']] : [...types.map(k => [k, LAND_EM[k], OTYPE[k][0]]), ['gift', '🎁', 'أهدِ صديق']]).map(([k, em, l]) => `<button type="button" class="lbtn" data-land="${k}"><span class="lic" aria-hidden="true">${em}</span><b>${l}</b><i data-lucide="chevron-left"></i></button>`).join('')}
   ${!me && lpReady && LP.on && ptsLive() ? '<button type="button" class="lbtn" data-act="my-points"><span class="lic" aria-hidden="true">⭐</span><b>نقاطي</b><i data-lucide="chevron-left"></i></button>' : ''}
   ${soc.length ? `<nav class="lsoc">${soc.map(([k, l, ic, f]) => `<a href="${esc(f(String(st[k])))}" target="_blank" rel="noopener" aria-label="${l}" title="${l}">${socIcon(ic)}</a>`).join('')}</nav>` : ''}
  </main></div>`;
  icons();
}
function landPick(k) {
  otAsked = true;
  if (k !== 'gift' && k !== 'browse') { ck.otype = k; try { localStorage.setItem('lc.otype', k); } catch (e) {} }
  render(); scrollTo(0, 0);
  if (k === 'gift') setTimeout(startGiftShop, 60);
}

/* List or grid of menu items: the customer's and the cashier's choice are kept apart on the device. */
const viewKey = () => posMode ? 'lc.view.pos' : 'lc.view.menu';
const menuView = () => { try { return localStorage.getItem(viewKey()) === 'grid' ? 'grid' : 'list'; } catch (e) { return 'list'; } };
function renderMenu(bannerText) {
  document.title = S.settings.name || 'Local Cafe';
  if (qrStop()) endGiftShop();
  if (!posMode && !editing && !qrStop() && !otAsked && oTypes().length > 1 && !$('#layer .sheet')) { otAsked = true; setTimeout(() => pickType(), 400); }
  const cats = S.cats.filter(c => S.products.some(p => p.cat === c.id && p.active));
  const [gi, gt] = greeting(); const best = bestSellers();
  const n = cartCount();
  APP.html = `<div class="cust">
  <header class="hero"><div class="top">${posMode ? `<a class="btn sm" href="#orders"><i data-lucide="arrow-right"></i> رجوع</a><span class="pill m">طلب من الكاشير</span>` : me ? '<button class="btn sm" data-act="staff-home"><i data-lucide="arrow-right"></i> لوحة التحكم</button>' : ''}<span class="sp"></span>
   ${!posMode && !giftShop && !qrStop() ? '<button class="btn sm" data-act="gift-buy"><i data-lucide="gift"></i> أهدِ صديق</button>' : ''}
   ${langBtn()}
</div>
   <div class="hero-in"><div class="hero-txt"><span class="greet"><i data-lucide="${gi}"></i>${gt}</span><img class="hero-logo" src="${LOGO()}" alt=""${posMode ? '' : ' data-act="home" style="cursor:pointer"'}><p>${esc(S.settings.tagline)}</p>
    <div class="feats">${posMode || giftShop || qrStop() ? '' : curType() ? `<button type="button" class="otchip" data-act="otype"><i data-lucide="${OTYPE[curType()][1]}"></i>${OTYPE[curType()][0]}${oTypes().length > 1 ? '<i data-lucide="chevron-down"></i>' : ''}</button>` : ''}<span><i data-lucide="clock"></i>جاهز بدقائق</span></div></div></div></header>
  ${qrStop() ? `<div class="banner">${stopBox()}</div>` : ''}
  ${giftShop ? `<div class="banner gbanner"><div class="card"><i data-lucide="gift"></i><span>تختار هدية لصديقك 🎁 أضف اللي تبي تهديه، وبعدها اضغط «التالي»</span><button class="btn sm" data-act="gift-cancel" style="color:var(--ink);background:#fff;flex:none">إلغاء</button></div></div>` : ''}
  ${editing && !posMode ? `<div class="banner"><div class="card"><i data-lucide="pencil"></i><span>تعدّل طلبك رقم ${editing.no}. أضف أو شيل الأصناف ثم احفظ</span><button class="btn sm" data-act="edit-cancel" style="color:var(--ink);background:#fff;flex:none">إلغاء التعديل</button></div></div>` : ''}
  ${bannerText || cartMeta.coupon ? `<div class="banner"><div class="card"><i data-lucide="ticket-percent"></i><span>${bannerText || `كوبون ${esc(cartMeta.coupon.code)} مفعّل على طلبك`}</span></div></div>` : ''}
  <nav class="cats"><div class="cats-in"><span class="vseg" role="group" aria-label="طريقة العرض"><button type="button" class="${menuView() === 'list' ? 'on' : ''}" data-act="view" data-v="list" aria-label="عرض قائمة" title="قائمة"><i data-lucide="list"></i></button><button type="button" class="${menuView() === 'grid' ? 'on' : ''}" data-act="view" data-v="grid" aria-label="عرض شبكي" title="شبكة"><i data-lucide="grid"></i></button></span>${cats.map(c => `<button class="chip ${catSel === c.id ? 'on' : ''}" data-cat="${esc(c.id)}"><i data-lucide="${CAT_ICON[c.id] || 'coffee'}"></i>${esc(c.name)}</button>`).join('')}</div></nav>
  <main class="menu-wrap ${menuView() === 'grid' ? 'gv' : ''}">
   ${!posMode && !giftShop && !qrStop() ? `<button class="giftpromo" data-act="gift-buy"><span class="gp-ic"><i data-lucide="gift"></i></span><span class="sp"><b>أهدِ صديقك قهوة</b><small>يوصله رابط هدية على الواتساب ويطلب فيه اللي يبي</small></span><i data-lucide="chevron-left"></i></button>` : ''}
   ${best.length ? `<section class="best"><div class="sec-h"><h2>الأكثر طلباً</h2><span class="sp"></span><button class="btn sm icon" data-scroll="1" aria-label="السابق"><i data-lucide="chevron-right"></i></button><button class="btn sm icon" data-scroll="-1" aria-label="التالي"><i data-lucide="chevron-left"></i></button></div>
   <div class="rail" id="rail">${best.map((p, i) => `<article class="bcard ${isOut(p) ? 'item out' : ''}" data-open="${p.id}" style="--t:${tintOf(p)}"><span class="rank">${i + 1}</span><div class="bart">${artSVG(p, true)}</div><h3>${esc(p.name)}</h3><div class="row"><span class="price">${isOut(p) ? '<span class="pill m">غير متوفر</span>' : money(p.price)}</span><span class="sp"></span>${isOut(p) ? '' : plusBtn(p)}</div></article>`).join('')}</div></section>` : ''}
   ${cats.map(c => { const ps = S.products.filter(p => p.cat === c.id && p.active); return `<section class="msec" id="sec-${esc(c.id)}" data-sec="${esc(c.id)}"><div class="sec-h"><span class="sec-ic"><i data-lucide="${CAT_ICON[c.id] || 'coffee'}"></i></span><h2>${esc(c.name)}</h2><span class="mute small">${ps.length} أصناف</span></div><div class="items">${ps.map(itemCard).join('')}</div></section>`; }).join('') || '<div class="empty">المنيو فارغ حالياً</div>'}
   <p class="mute small" style="text-align:center;margin:30px 0 0">الأسعار شاملة ضريبة القيمة المضافة ${esc(S.settings.vat)}%</p></main>
  ${closedMsg() && !giftShop ? `<div class="cartbar"><div class="closedbar"><i data-lucide="clock"></i><span>${esc(closedMsg())}</span></div></div>` : ''}${n && (!closedMsg() || giftShop) ? `<div class="cartbar"><button class="btn pri ${bump ? 'bump' : ''}" data-act="checkout"><span class="cnt">${n}</span><span>${n === 1 ? 'صنف واحد' : n === 2 ? 'صنفين' : n + ' أصناف'}</span><span class="dot-sep"></span>${money(cartSum())}<span class="sp"></span><b class="go">${giftShop ? 'التالي' : editing && !posMode ? 'احفظ التعديل' : 'اطلب'} <i data-lucide="arrow-left"></i></b></button></div>` : ''}
  </div>`;
  bump = false; icons(); syncCats();
}
/* The + 0 − stepper on each menu item (customer menu, cashier and gift shop). */
const plusBtn = p => { if (qrStop()) return ''; const q = pidQty(p.id); return `<div class="stp ${q ? 'has' : ''}" data-stp><button type="button" class="stp-b add" data-add="${p.id}" aria-label="أضف ${esc(p.name)}"><i data-lucide="plus"></i></button><b class="stp-n">${q}</b><button type="button" class="stp-b sub" data-sub="${p.id}" aria-label="نقّص ${esc(p.name)}" ${q ? '' : 'disabled'}><i data-lucide="minus"></i></button></div>`; };
/* − takes one off the newest cart line of that item. */
function subFromCart(pid) { for (let i = cart.length - 1; i >= 0; i--) if (cart[i].pid === pid) { cart[i].qty--; if (cart[i].qty <= 0) cart.splice(i, 1); return; } }
function itemCard(p) {
  const out = isOut(p);
  return `<article class="card item ${out ? 'out' : ''}" data-open="${p.id}" style="--t:${tintOf(p)}"><div class="txt"><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p><div class="prow"><span class="price">${out ? '<span class="pill m">غير متوفر</span>' : money(p.price)}</span>${out ? '' : plusBtn(p)}</div></div><div class="art">${artSVG(p)}${out ? '' : plusBtn(p)}</div></article>`;
}
function syncCats() { if (!$('.cats')) return; let cur = null; document.querySelectorAll('.msec').forEach(s => { if (s.getBoundingClientRect().top < 140) cur = s.dataset.sec; }); if (!cur) cur = document.querySelector('.msec')?.dataset.sec; document.querySelectorAll('.chip[data-cat]').forEach(c => { const on = c.dataset.cat === cur; if (on !== c.classList.contains('on')) { c.classList.toggle('on', on); if (on) { const sc = c.parentElement, cr = c.getBoundingClientRect(), sr = sc.getBoundingClientRect(); sc.scrollBy({left: (cr.left + cr.width / 2) - (sr.left + sr.width / 2), behavior: 'smooth'}); } } }); }
addEventListener('scroll', () => { if ($('.cats')) syncCats(); }, {passive: true});

function itemSheet(pid) {
  const p = S.products.find(x => x.id === pid); if (!p) return; if (isOut(p)) return toast(`${p.name} ${OUT_TXT} الحين، جرّب صنف ثاني`);
  const sel = giftShop ? {} : defSel(p); let qty = 1;
  const groups = giftShop ? [] : optsFor(p);
  const body = () => `<div class="ihead" style="--t:${tintOf(p)}"><button class="btn icon ghost" data-close aria-label="إغلاق"><i data-lucide="x"></i></button><div class="iart">${artSVG(p, true)}</div></div>
  <div class="ibody"><h2>${esc(p.name)}</h2><p class="mute" style="margin:4px 0 0">${esc(p.desc)}</p>
  ${groups.map(k => `<div class="og"><div class="og-h"><b>${esc(OPT[k].n)}</b>${OPT[k].multi ? '<span class="mute small">اختياري</span>' : ''}</div><div class="opts">${optIdx(p, k).map(i => { const [n, d] = OPT[k].v[i]; const on = OPT[k].multi ? sel[k].includes(i) : sel[k] === i; return `<button type="button" class="opt ${on ? 'on' : ''}" data-og="${k}" data-oi="${i}">${esc(n)}${d ? `<small>${d > 0 ? '+' : ''}${omr(d)}</small>` : ''}</button>`; }).join('')}</div></div>`).join('')}
  </div><div class="ifoot"><span class="qty"><button class="btn" data-q="1" aria-label="زيادة"><i data-lucide="plus"></i></button><b>${qty}</b><button class="btn" data-q="-1" aria-label="نقص"><i data-lucide="minus"></i></button></span>
  <button class="btn pri sp" data-act-add style="min-height:54px;font-size:16px" ${qrStop() ? 'disabled' : ''}>${qrStop() ? 'الطلب موقوف الحين' : 'أضف للسلة'}<span class="dot-sep"></span>${money(priceWith(p, sel) * qty)}</button></div>`;
  sheet(`<div class="isheet">${body()}</div>`, el => {
    el.classList.add('item-sheet');
    el.addEventListener('click', e => {
      const o = e.target.closest('[data-og]'), qb = e.target.closest('[data-q]'), a = e.target.closest('[data-act-add]');
      if (o) { const k = o.dataset.og, i = +o.dataset.oi; if (OPT[k].multi) sel[k] = sel[k].includes(i) ? sel[k].filter(x => x !== i) : [...sel[k], i].sort(); else sel[k] = i; }
      else if (qb) qty = Math.max(1, qty + +qb.dataset.q);
      else if (a) { if (qrStop()) { closeSheet(); render(); return toast(closedMsg()); } addLine(p, sel, qty); closeSheet(); renderMenuKeep(); toast(`أُضيف ${p.name}`); return; }
      else return;
      $('.isheet', el).innerHTML = body(); icons();
    });
  });
}

let ck = {name: '', phone: '', color: 'أبيض', type: '', plate: '', note: '', eta: '', etaT: '', pay: 'cash', cpay: 'cash', code: '', otype: '', table: '', addr: '', loc: ''};
try { Object.assign(ck, JSON.parse(localStorage.getItem('lc.ck') || '{}')); ck.cpay = localStorage.getItem('lc.cpay') || 'cash'; ck.otype = localStorage.getItem('lc.otype') || ''; } catch (e) {}
function totals() {
  const sub = cartSum(); const c = cartMeta.coupon; let disc = 0;
  if (c && sub >= (c.min || 0)) disc = c.type === 'percent' ? sub * c.value / 100 : Math.min(sub, c.value);
  const g = cartMeta.gift; const gu = g ? Math.min(g.balance, sub - disc) : 0;
  return {sub, disc, gu, total: sub - disc - gu, couponBlocked: c && sub < (c.min || 0)};
}
const posType = () => ck.ptype === 'table' ? 'table' : 'car'; /* the cashier picks car or table */
const posPay = () => ck.pay === 'card' ? 'card' : 'cash'; /* the cashier takes cash or card only */
function checkout() {
  if (!cartCount()) return closeSheet();
  if (giftShop) return giftBuy();
  if (closedMsg()) { closeSheet(); return toast(closedMsg()); }
  const open = $('#layer #ckf') ? [$('#layer .sheet').scrollTop, $('#layer .scrim').scrollTop] : null;
  if (open) setTimeout(() => { const sh = $('#layer .sheet'), sc = $('#layer .scrim'); if (sh) { sh.scrollTop = open[0]; sc.scrollTop = open[1]; } });
  const t = totals();
  sheet(`${sh(posMode ? 'طلب كاشير' : 'سلتك')}
  <div class="sec"><div class="lines">${cart.map(l => `<div class="line"><div class="sp"><b>${esc(l.name)}</b>${l.opts ? `<div class="mute small">${esc(l.opts)}</div>` : ''}</div><span class="qty"><button class="btn" data-line="${esc(l.key)}" data-d="1" aria-label="زيادة"><i data-lucide="plus"></i></button><b>${l.qty}</b><button class="btn" data-line="${esc(l.key)}" data-d="-1" aria-label="نقص"><i data-lucide="minus"></i></button></span>${money(l.qty * l.price)}</div>`).join('')}</div></div>
  ${posMode ? '' : `<div class="sec" style="padding-top:0"><button type="button" class="btn block" data-act="add-more"><i data-lucide="plus"></i> أضف أصناف ثانية</button></div>`}
  <form id="ckf" class="sec" novalidate>
   ${posMode ? '' : '<h3><i data-lucide="user"></i> بياناتك</h3>'}
   ${editing ? `<div class="pill w" style="white-space:normal"><i data-lucide="pencil"></i> تعدّل طلبك رقم ${editing.no}</div>` : ''}
   ${posMode ? '' : `<label class="f"><span>رقم الواتساب <b class="req">*</b></span><input class="in" name="phone" value="${esc(ck.phone)}" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="9XXXXXXX" required></label>`}
   ${posMode ? `<h3 style="margin-top:0"><i data-lucide="list-checks"></i> نوع الطلب</h3><div class="payopts" id="ptSeg">${['car', 'table'].map(k => `<button type="button" class="payopt ${posType() === k ? 'on' : ''}" data-pt="${k}"><span class="box">${posType() === k ? '<i data-lucide="check"></i>' : ''}</span><i data-lucide="${OTYPE[k][1]}"></i><span class="sp">${OTYPE[k][0]}</span></button>`).join('')}</div>${posType() === 'table' ? `<label class="f"><span>رقم الطاولة <b class="req">*</b></span><input class="in" name="table" value="${esc(ck.table)}" inputmode="numeric" dir="ltr" placeholder="مثال: 5"></label>` : ''}` : `<h3 style="margin-top:6px"><i data-lucide="list-checks"></i> نوع الطلب <b class="req">*</b></h3><div class="payopts" id="otSeg">${oTypes().map(k => `<button type="button" class="payopt ${curType() === k ? 'on' : ''}" data-ot2="${k}"><span class="box">${curType() === k ? '<i data-lucide="check"></i>' : ''}</span><i data-lucide="${OTYPE[k][1]}"></i><span class="sp">${OTYPE[k][0]}</span></button>`).join('')}</div>`}
   ${!posMode && curType() === 'table' ? `<label class="f"><span>رقم الطاولة <b class="req">*</b></span><input class="in" name="table" value="${esc(ck.table)}" inputmode="numeric" dir="ltr" placeholder="مثال: 5"></label>` : ''}
   ${!posMode && curType() === 'delivery' ? `<label class="f"><span>عنوان التوصيل <b class="req">*</b></span><textarea class="in" name="addr" rows="2" placeholder="المنطقة، الشارع، رقم البيت أو أقرب معلم">${esc(ck.addr)}</textarea></label><button type="button" class="btn block" data-act="my-loc"><i data-lucide="map-pin"></i> ${ck.loc ? 'تم إرفاق موقعك ✓ (اضغط للتحديث)' : 'أرفق موقعي من الخريطة'}</button>` : ''}
   ${(posMode && posType() === 'car') || (!posMode && curType() === 'car') ? `<h3 style="margin-top:6px"><i data-lucide="car"></i> ${cartMeta.gift ? 'سيارتك (اختياري، لو بتنتظر في السيارة)' : 'سيارتك (نوصل الطلب لك)'}</h3>
   <div class="colors" role="radiogroup" aria-label="لون السيارة">${CAR_COLORS.map(([n, c]) => `<button type="button" class="sw ${ck.color === n ? 'on' : ''}" style="background:${c}" data-color="${n}" title="${n}" aria-label="${n}"></button>`).join('')}</div>
   <div class="grid2"><label class="f"><span>نوع السيارة ${carReq() ? '<b class="req">*</b>' : ''}</span><input class="in" name="type" value="${esc(ck.type)}" placeholder="مثال: لاندكروزر"></label>
   <label class="f"><span>رقم اللوحة ${carReq() || posMode ? '<b class="req">*</b>' : ''}</span><input class="in" name="plate" value="${esc(ck.plate)}" placeholder="12345 أ ب"></label></div>` : ''}
   ${!posMode && curType() === 'car' ? etaBox() : ''}
   <label class="f">ملاحظة للطلب<input class="in" name="note" value="${esc(ck.note)}" placeholder="بدون سكر، حليب شوفان..."></label>
   ${editing ? '' : `<h3 style="margin-top:6px"><i data-lucide="ticket-percent"></i> كوبون أو كود هدية</h3>
   <div class="row" style="flex-wrap:nowrap"><input class="in" name="code" value="${esc(cartMeta.coupon?.code || cartMeta.gift?.code || '')}" dir="ltr" placeholder="LOCAL10"><button type="button" class="btn" data-act="apply-code">تطبيق</button></div>`}
   ${t.couponBlocked ? `<p class="pill w">الكوبون يتطلب طلباً بقيمة ${omr(cartMeta.coupon.min)} ${cur()} أو أكثر</p>` : ''}
   ${posMode ? `<h3 style="margin-top:6px"><i data-lucide="wallet"></i> طريقة الدفع</h3><div class="payopts" id="paySeg">${['cash', 'card'].map(p => `<button type="button" class="payopt ${posPay() === p ? 'on' : ''}" data-pay="${p}"><span class="box">${posPay() === p ? '<i data-lucide="check"></i>' : ''}</span><i data-lucide="${PAY_IC[p]}"></i>${PAY[p]}</button>`).join('')}</div>` : t.total > 0 ? `<h3 style="margin-top:6px"><i data-lucide="wallet"></i> طريقة الدفع <b class="req">*</b></h3><div class="payopts" id="cpaySeg">${custPays().map(p => `<button type="button" class="payopt ${curPay() === p ? 'on' : ''}" data-cpay="${p}"><span class="box">${curPay() === p ? '<i data-lucide="check"></i>' : ''}</span><i data-lucide="${PAY_IC[p]}"></i>${payLbl(p)}</button>`).join('')}</div>${curPay() === 'bank' ? bankBox() : ''}` : ''}
   ${!posMode && LP.on && t.total > 0 && ptsFor(t.total) > 0 ? `<div class="pill ok" style="white-space:normal"><i data-lucide="star"></i> بهذا الطلب تجمع ${ptsFor(t.total)} نقطة ولاء على رقمك</div>` : ''}
   <div class="tot"><div><span>المجموع</span>${money(t.sub)}</div>${t.disc ? `<div class="pill m" style="display:flex"><span>خصم ${esc(cartMeta.coupon.code)}</span><span>-${omr(t.disc)}</span></div>` : ''}${t.gu ? `<div style="color:var(--green-t)"><span>رصيد هدية ${esc(cartMeta.gift.code)}</span><span class="money">-${omr(t.gu)}</span></div>` : ''}
   <div class="g"><span>الإجمالي</span>${money(t.total)}</div><div class="mute small"><span>شامل ضريبة ${esc(S.settings.vat)}%</span></div></div>
   <button class="btn ${posMode ? 'pri' : 'acc'} block" style="min-height:56px;font-size:17px">${posMode ? '<i data-lucide="check"></i> تسجيل الطلب' : editing ? '<i data-lucide="check"></i> حفظ التعديل' : t.total > 0 && ck.cpay === 'online' ? '<i data-lucide="credit-card"></i> ادفع الآن' : (cartMeta.gift && t.total <= 0 ? '<i data-lucide="gift"></i> استلم هديتك' : '<i data-lucide="send"></i> أرسل الطلب')}</button>
  </form>`, el => {
    const f = $('#ckf', el);
    f.addEventListener('input', () => { const d = Object.fromEntries(new FormData(f)); Object.assign(ck, {name: d.name ?? ck.name, phone: d.phone ?? ck.phone, type: d.type ?? ck.type, plate: d.plate ?? ck.plate, table: d.table ?? ck.table, addr: d.addr ?? ck.addr, note: d.note, etaT: d.etaT ?? ck.etaT}); const eh = $('#etaHint'); if (eh) eh.textContent = etaHint(); try { localStorage.setItem('lc.ck', JSON.stringify({name: ck.name, phone: ck.phone, color: ck.color, type: ck.type, plate: ck.plate, addr: ck.addr})); } catch (e) {} });
    f.addEventListener('submit', e => { e.preventDefault(); placeOrder(); });
    const rc = $('#rcpt', el); if (rc) rc.onchange = () => { const fl = rc.files[0]; if (fl) readReceipt(fl, u => { receipt = u; checkout(); }); };
  });
}
async function applyCode() {
  const v = $('#ckf [name=code]')?.value || ''; if (!v.trim()) { cartMeta = {coupon: null, gift: null}; return checkout(); }
  const c = await fetchCoupon(v); const g = !c && await fetchGift(v);
  if (c) { cartMeta.coupon = c; toast('تم تطبيق الكوبون'); } else if (g && g.balance > 0) { cartMeta.gift = g; toast(`رصيد الهدية ${omr(g.balance)} ${cur()}`); } else toast('الكود غير صالح');
  checkout();
}

/* Arrival time (car orders, optional): ck.eta = '' (not given), 0 (already at the café), minutes, or 'at' (a clock time in ck.etaT). */
const ETA_M = [5, 10, 15, 20, 30]; const ETA_MAX = 6 * 3600e3;
function etaCalc() {
  if (ck.eta === '' || ck.eta === 0 || ck.eta == null) return null;
  if (ck.eta !== 'at') return Date.now() + ck.eta * 60000;
  const m = /^(\d{1,2}):(\d{2})/.exec(ck.etaT || ''); if (!m) return null;
  let t = dayStart(omToday()) + (+m[1] * 60 + +m[2]) * 60000; if (t < Date.now() - 600000) t += 86400e3; return t;
}
function etaHint() {
  if (ck.eta === 0) return 'بنبلّغ الموظفين إنك عند الكوفي الحين.';
  const t = etaCalc(); if (t) return `توصل تقريباً الساعة ${fmtTime(t)}. لما توصل اضغط «وصلت».`;
  if (ck.eta === 'at') return 'اختر الساعة اللي بتوصل فيها.';
  if (editing?.eta) return `وقت وصولك الحالي ${fmtTime(editing.eta)}. اختر وقت جديد لو تبي تغيّره.`;
  return 'لو تعرف متى بتوصل اختر الوقت، عشان نجهّز طلبك على وصولك.';
}
function etaBox() {
  const ch = (v, l, ic) => `<button type="button" class="chip ${ck.eta === v ? 'on' : ''}" data-eta="${v}">${ic ? `<i data-lucide="${ic}"></i>` : ''}${l}</button>`;
  return `<h3 style="margin-top:6px"><i data-lucide="clock"></i> متى بتوصل؟ <span class="mute small" style="font-weight:500">(اختياري)</span></h3>
   <div class="etas">${ch(0, 'أنا عند الكوفي')}${ETA_M.map(m => ch(m, m + ' د')).join('')}${ch('at', 'وقت محدد', 'calendar-days')}</div>
   ${ck.eta === 'at' ? `<label class="f"><span>الساعة كم بتوصل؟</span><input class="in" type="time" name="etaT" value="${esc(ck.etaT)}" dir="ltr"></label>` : ''}
   <div class="mute small" id="etaHint">${etaHint()}</div>`;
}
const etaMin = m => m < 60 ? `${m} د` : `${Math.floor(m / 60)} س${m % 60 ? ` و${m % 60} د` : ''}`;
const etaLeft = t => { const m = Math.ceil((t - Date.now()) / 60000); return LANG === 'en' ? (m > 0 ? `in about ${m} min` : 'due now') : m > 0 ? `بعد ${etaMin(m)} تقريباً` : 'وقت وصولك الحين'; };
const etaPill = t => { const m = Math.ceil((t - Date.now()) / 60000); return m > 0 ? `<span class="pill eta"><i data-lucide="clock"></i> يوصل ${fmtTime(t)} · بعد ${etaMin(m)}</span>` : `<span class="pill etalate"><i data-lucide="hourglass"></i> كان المفروض يوصل ${fmtTime(t)}</span>`; };

let placing = false;
async function placeOrder() {
  if (placing) return;
  const bad = (n, m) => { const i = $(`#ckf [name=${n}]`); if (i) { i.classList.add('bad'); i.focus(); i.addEventListener('input', () => i.classList.remove('bad'), {once: true}); } toast(m); };
  if (posMode && posType() === 'car' && !ck.plate.trim()) return bad('plate', 'الرجاء إدخال رقم اللوحة');
  if (posMode && posType() === 'table' && !ck.table.trim()) return bad('table', 'الرجاء إدخال رقم الطاولة');
  if (closedMsg()) { closeSheet(); return toast(closedMsg()); }
  if (!posMode) {
    if (phoneIntl(ck.phone).length < 11) return bad('phone', ck.phone.trim() ? 'الرجاء إدخال رقم واتساب صحيح' : 'الرجاء إدخال رقم الواتساب');
    if (!curType()) { toast('الرجاء اختيار نوع الطلب'); $('#otSeg')?.scrollIntoView({block: 'center'}); return; }
    if (curType() === 'table' && !ck.table.trim()) return bad('table', 'الرجاء إدخال رقم الطاولة');
    if (curType() === 'delivery' && !ck.addr.trim()) return bad('addr', 'الرجاء إدخال عنوان التوصيل');
    if (carReq() && !ck.type.trim()) return bad('type', 'الرجاء إدخال نوع السيارة');
    if (carReq() && !ck.plate.trim()) return bad('plate', 'الرجاء إدخال رقم اللوحة');
    if (curType() === 'car' && ck.eta === 'at' && !etaCalc()) return bad('etaT', 'اختر الساعة اللي بتوصل فيها');
    if (curType() === 'car' && etaCalc() > Date.now() + ETA_MAX) return bad('etaT', 'اختر وقت خلال ٦ ساعات من الحين');
    if (totals().total > 0 && curPay() === 'bank' && !receipt) { toast('الرجاء إرفاق إيصال التحويل'); $('#ckf .upl')?.scrollIntoView({block: 'center'}); return; }
  }
  const gone = cart.find(l => isOut(S.products.find(x => x.id === l.pid))); if (gone) { toast(`«${gone.name}» ${OUT_TXT} الحين، شيله من السلة`); return; }
  const over = cart.find(l => !giftShop && pidQty(l.pid) > leftOf(S.products.find(x => x.id === l.pid))); if (over) { toast(`باقي ${leftOf(S.products.find(x => x.id === over.pid))} بس من «${over.name}»، نقّص الكمية`); return; }
  const t = totals(); const pay = posMode ? posPay() : (t.total <= 0 ? 'gift' : curPay());
  const coupon = t.couponBlocked ? null : cartMeta.coupon;
  const o = mkOrder({items: cart.map(x => ({pid: x.pid, name: x.name, opts: x.opts || '', sel: x.sel || {}, price: x.price, cost: x.cost || 0, qty: x.qty})), car: (posMode ? posType() : curType()) === 'car' ? {color: ck.color, type: ck.type.trim().slice(0, 60), plate: ck.plate.trim().slice(0, 30)} : {}, pay, source: posMode ? 'pos' : 'qr', coupon, gift: cartMeta.gift, name: posMode ? ck.name.trim() : '', phone: posMode ? '' : ck.phone.trim(), note: ck.note.trim()});
  o.staffId = posMode && me ? me.id : ''; o.giftDone = false; o.paid = false; /* cash, card and bank stay unpaid until staff tap «استلمت المبلغ» or deliver the order */ if (!posMode && pay === 'bank') o.rcpt = true;
  if (posMode) { o.otype = posType(); if (o.otype === 'table') o.table = ck.table.trim().slice(0, 10); }
  if (!posMode) { o.otype = curType(); if (o.otype === 'table') o.table = ck.table.trim().slice(0, 10); if (o.otype === 'delivery') { o.addr = ck.addr.trim().slice(0, 200); if (ck.loc) o.loc = ck.loc; } if (o.otype === 'car') { if (ck.eta === 0) o.arrived = Date.now(); else { const t = etaCalc(); if (t) o.eta = Math.round(t); } } }
  placing = true;
  if (editing && !posMode) {
    const id = editing.id;
    try { const up = {items: o.items, sub: o.sub, disc: o.disc, total: o.total, vat: o.vat, pay: o.pay, car: o.car, phone: o.phone, note: o.note, otype: o.otype, table: o.table || '', addr: o.addr || '', loc: o.loc || '', edited: Date.now(), ...(o.eta ? {eta: o.eta} : {}), ...(o.arrived ? {arrived: o.arrived} : {})};
      if (o.pay !== 'bank') await F.updateDoc(F.doc(db, 'orders', id), up);
      else { try { const b = F.writeBatch(db); b.update(F.doc(db, 'orders', id), {...up, rcpt: true, receipt: ''}); b.set(F.doc(db, 'receipts', id), {img: receipt, at: Date.now()}); await b.commit(); }
        catch (er) { if (er.code !== 'permission-denied') throw er; await F.updateDoc(F.doc(db, 'orders', id), {...up, receipt}); } } /* older rules: keep the photo in the order */
      cart = []; cartMeta = {coupon: null, gift: null}; editing = null; ck.note = ''; ck.eta = ''; ck.etaT = ''; receipt = ''; closeSheet(); toast('تم تعديل طلبك'); go('track-' + id);
    } catch (e) { if (e.code === 'permission-denied') { toast('بدأ تحضير طلبك، ما يمكن تعديله الحين'); cart = []; cartMeta = {coupon: null, gift: null}; editing = null; closeSheet(); go('track-' + id); } else fail(e); } finally { placing = false; }
    return;
  }
  try {
    if (coupon && !(await fetchCoupon(coupon.code))) { cartMeta.coupon = null; checkout(); return toast('الكوبون ما عاد صالح، راجع المبلغ وأرسل الطلب مرة ثانية'); }
    const ref = F.doc(F.collection(db, 'orders'));
    await saveNew(ref, o);
    if (posMode) audit('إضافة', 'طلب #' + o.no + ' (كاشير)', o.total);
    if (posMode && o.gift && o.giftUse) await useGift({...o, id: ref.id});
    if (posMode) ck.table = '';
    cart = []; cartMeta = {coupon: null, gift: null}; ck.note = ''; ck.eta = ''; ck.etaT = ''; receipt = ''; closeSheet();
    if (posMode) { go('orders'); if (pay === 'online') payOnline(ref.id); else toast(`تم تسجيل الطلب رقم ${o.no}`); } else { myAdd(ref.id, o.no); go('track-' + ref.id); if (o.pay === 'online') payOnline(ref.id); }
  } catch (e) { if (!(await stoppedNow(e))) fail(e); } finally { placing = false; }
}
/* Take the gift amount off the card. Returns false (and changes nothing) when the card no longer has enough,
   e.g. the same code was used on two orders at once. */
async function useGift(o) {
  if (!o.gift || !o.giftUse || o.giftDone) return true;
  let short = -1;
  try { await F.runTransaction(db, async tx => { const gRef = F.doc(db, 'gifts', o.gift); const g = await tx.get(gRef); const have = +(g.data()?.balance || 0); if (have + 0.0005 < o.giftUse) { short = have; return; } const bal = Math.max(0, have - o.giftUse); tx.update(gRef, {balance: +bal.toFixed(3)}); tx.update(F.doc(db, 'orders', o.id), {giftDone: true}); }); } catch (e) { fail(e); return false; }
  if (short >= 0) { sheet(`${sh('رصيد الهدية ما يكفي')}<div class="sec"><p style="margin:0">طلب #${o.no} يحتاج <b>${omr(o.giftUse)} ${cur()}</b> من بطاقة الهدية ${esc(o.gift)}، والمتبقي فيها <b>${omr(short)} ${cur()}</b> بس (غالباً انستخدمت في طلب ثاني). عدّل الطلب أو اطلب الفرق من الزبون قبل التحضير.</p><button class="btn pri block" data-close>تمام</button></div>`); return false; }
  return true;
}

/* Online payment (Amwal Pay). The café's secure key lives only on the server (Cloud Function):
   the phone asks it for a signed payment box, the customer pays in Amwal's own window,
   and the server checks with Amwal before the order is marked paid. */
const needPay = o => !o.paid && !o.giftFor && o.pay !== 'online' && o.total > 0; /* paid at the café, not yet received (a «هدية» order with money still to pay counts too) */
const waitPay = o => o.pay === 'online' && !o.paid && !o.giftFor; /* waiting for Amwal Pay (customer or cashier) */
/* Rating after pickup: 1 to 5 stars and a short comment. Only the owner reads them. */
const rated = () => { try { return JSON.parse(localStorage.getItem('lc.rated') || '{}'); } catch (e) { return {}; } };
let rateStars = {};
function rateBox(o) {
  if (rated()[o.id]) return `<div class="card pad" style="text-align:center"><b>شكراً على تقييمك ${'★'.repeat(rated()[o.id])}</b></div>`;
  const n = rateStars[o.id] || 0;
  return `<div class="card pad rate" style="display:grid;gap:10px;text-align:center"><b>كيف كان طلبك؟</b><div class="stars">${[1, 2, 3, 4, 5].map(k => `<button type="button" class="${k <= n ? 'on' : ''}" data-star="${k}" data-oid="${o.id}" aria-label="${k}">★</button>`).join('')}</div>
  ${n ? `<textarea class="in" id="rateC" maxlength="300" rows="2" placeholder="اكتب ملاحظتك (اختياري)"></textarea><button class="btn pri block" data-act="rate-send" data-id="${o.id}">أرسل التقييم</button>` : '<span class="mute small">اضغط على النجوم</span>'}</div>`;
}
async function rateSend(id) {
  const o = S.track[id]; const n = rateStars[id]; if (!o || !n) return;
  const c = ($('#rateC')?.value || '').trim().slice(0, 300);
  try { await F.setDoc(F.doc(db, 'ratings', id), {stars: n, comment: c, at: Date.now(), no: o.no, phone: o.phone || ''}); } catch (e) { if (e.code !== 'permission-denied') return fail(e); }
  const r = rated(); r[id] = n; try { localStorage.setItem('lc.rated', JSON.stringify(r)); } catch (e) {}
  toast('شكراً على تقييمك 🌟'); renderTrack(id); fetch(PUSH_FN + '/rated', {method: 'POST'}).catch(() => {});
}
function cancelMine(id) {
  const o = S.track[id] || S.orders.find(x => x.id === id);
  const paidOnline = o && o.pay === 'online' && o.paid;
  sheet(`${sh('إلغاء الطلب')}<div class="sec"><p style="margin:0">متأكد تبي تلغي طلبك؟${paidOnline ? ' المبلغ اللي دفعته بيرجع لبطاقتك.' : ''}</p><div class="row"><button class="btn sp" data-close>لا، خلّه</button><button class="btn acc sp" id="cxOk"><i data-lucide="x"></i> نعم، ألغِ الطلب</button></div></div>`, el => {
    $('#cxOk', el).onclick = async () => { $('#cxOk', el).disabled = true; try { const j = await postFn('/cancel', {id}); closeSheet(); toast(j.refunded ? 'تم إلغاء الطلب ورجع المبلغ ✓' : paidOnline ? 'تم إلغاء الطلب، والمقهى بيرجع لك المبلغ' : 'تم إلغاء الطلب'); } catch (e) { closeSheet(); toast(e.status === 409 ? 'بدأ تحضير طلبك، ما يمكن إلغاؤه الحين' : 'تعذّر الإلغاء، جرّب مرة ثانية'); } };
  });
}
async function reportNow() {
  if (!S.rmail?.hasPass) return toast('احفظ بيانات الإيميل أول');
  toast('جاري إرسال التقرير…');
  try { const r = await fetch(PAY_FN.replace(/amwal$/, 'reportNow'), {method: 'POST', headers: {Authorization: 'Bearer ' + await auth.currentUser.getIdToken()}}); const j = await r.json().catch(() => ({}));
    if (r.ok && j.sent) toast('انرسل التقرير ✓ شيّك الإيميل'); else toast(j.error === 'not set up' ? 'بيانات الإيميل ناقصة' : /Invalid login|535|Username and Password/i.test(j.error || '') ? 'جيميل رفض الدخول: تأكد من الإيميل وكلمة مرور التطبيقات' : 'ما انرسل: ' + (j.error || r.status)); } catch (e) { toast('تعذّر الاتصال بالسيرفر'); }
}
const PAY_FN = firebaseConfig.emulator ? `http://127.0.0.1:5001/${firebaseConfig.projectId}/me-central1/amwal` : `https://me-central1-${firebaseConfig.projectId}.cloudfunctions.net/amwal`;
const postFn = async (path, body) => { const r = await fetch(PAY_FN + path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'failed'), {status: r.status, why: j.error}); return j; };
let sbLoaded = '';
const loadSB = src => sbLoaded === src && window.SmartBox ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = () => { sbLoaded = src; ok(); }; sc.onerror = no; document.head.appendChild(sc); });
async function payOnline(id) {
  toast('جاري فتح صفحة الدفع…'); let stage = 'A';
  try {
    const j = await postFn('/start', {id, back: location.href.split('#')[0], lang: LANG});
    if (j.paid) return toast('هذا الطلب مدفوع');
    stage = 'B'; await loadSB(j.script);
    stage = 'C'; const done = async data => { toast('جاري التأكد من الدفع…'); for (let k = 0; k < 4; k++) { try { const v = await postFn('/verify', {id, data}); if (v.paid) return toast('تم الدفع بنجاح ✓'); if (v.why === 'cancelled') return toast('الطلب ملغي، والمبلغ بيرجع لك'); } catch (e) {} await new Promise(r => setTimeout(r, 2500)); } toast('ما تأكد الدفع بعد. لو انخصم المبلغ، تواصل مع المقهى'); };
    SmartBox.Checkout.configure = {...j.box, completeCallback: done, errorCallback: () => toast('ما تم الدفع، جرّب مرة ثانية'), cancelCallback: () => toast('ألغيت الدفع، طلبك ما يوصل للمقهى إلا بعد الدفع')};
    SmartBox.Checkout.showSmartBox();
  } catch (e) { console.warn('pay', e); toast(e.why === 'not set up' ? 'الدفع أونلاين غير مفعّل حالياً، اختر طريقة ثانية' : e.status === 409 ? 'تغيّرت الأسعار، عدّل طلبك ثم ادفع' : `تعذّر فتح صفحة الدفع، جرّب مرة ثانية (${stage}${e.status ? '-' + e.status : ''}${e.why && e.why !== 'failed' ? ' ' + e.why : ''})`); }
}

let trackUnsub = null, trackId = '';
function renderTrack(id) {
  if (!okId(id)) { APP.html = `<div class="status"><div class="empty">لم نجد هذا الطلب</div><a class="btn pri" href="#menu">العودة للمنيو</a></div>`; return; }
  if (!me && S.track[id]?.no) myAdd(id, S.track[id].no);
  if (trackId !== id) { trackUnsub && trackUnsub(); trackId = id; S.track[id] = undefined; trackUnsub = F.onSnapshot(F.doc(db, 'orders', id), d => { S.track[id] = d.exists() ? cleanOrder(d.data(), id) : null; if (route() === 'track-' + id) renderTrack(id); }, () => { S.track[id] = null; if (route() === 'track-' + id) renderTrack(id); }); }
  const o = S.track[id];
  if (o === undefined) return renderSplash();
  if (!o) { APP.html = `<div class="status"><div class="empty">لم نجد هذا الطلب</div><a class="btn pri" href="#menu">العودة للمنيو</a></div>`; return; }
  const order = ['new', 'preparing', 'ready', 'delivered']; const i = order.indexOf(o.status);
  const st = [['استلمنا طلبك', !o.paid && o.pay === 'bank' ? 'وصل طلبك مع إيصال التحويل، وبنتأكد منه' : !o.paid && CPAY[o.pay] && o.pay !== 'online' ? `وصل طلبك، والدفع ${o.pay === 'card' ? 'شبكة' : 'نقدي'} عند الاستلام` : o.pay === 'atcar' ? 'وصل طلبك، والدفع عند الاستلام' : 'تم الدفع وتأكيد الطلب', 'check'], ['قيد التحضير', 'الباريستا يحضّر طلبك الحين', 'coffee'], [{table: 'في الطريق لطاولتك', delivery: 'في الطريق لعنوانك'}[otypeOf(o)] || 'في الطريق لسيارتك', otypeOf(o) === 'delivery' ? 'المندوب في الطريق لك' : 'جهّز نفسك، بنوصلك خلال لحظات', OTYPE[otypeOf(o)]?.[1] || 'car'], ['تم التسليم', 'بالعافية! نشوفك قريب', 'heart']];
  APP.html = `<div class="cust" style="padding-bottom:20px"><header class="hero" style="padding-bottom:0"><div class="hero-in" style="padding:10px 0 60px;grid-template-columns:1fr;text-align:center"><img class="hero-logo" src="${LOGO()}" alt="" style="width:180px;margin:auto"></div></header>
  <div class="status"><div class="card pad" style="text-align:center;display:grid;gap:6px"><div class="mute">رقم طلبك</div><div class="bigno num">${o.no}</div>
  ${o.status === 'cancelled' ? `<span class="pill m" style="margin:auto">تم إلغاء الطلب</span>${o.pay === 'online' && o.paid ? `<div class="small mute">${o.refunded ? 'رجع المبلغ لبطاقتك، وقد ياخذ كم يوم لين يظهر في حسابك' : 'بيرجع لك المبلغ من المقهى قريب'}</div>` : ''}` : waitPay(o) ? '<span class="pill w" style="margin:auto;white-space:normal">لم يكتمل الدفع بعد، طلبك يوصل للمقهى بعد الدفع</span>' : `<div>${esc(st[Math.max(0, i)][1])}</div>`}</div>
  ${waitPay(o) && o.status !== 'cancelled' ? `<button class="btn acc block" style="min-height:56px;font-size:17px" data-act="pay-now" data-id="${o.id}"><i data-lucide="credit-card"></i> ادفع الآن ${money(o.total)}</button>` : ''}
  <div class="card pad steps">${st.map((s, k) => `<div class="step ${k < i || o.status === 'delivered' ? 'done' : k === i ? 'now' : ''}"><span class="dot"><i data-lucide="${s[2]}"></i></span><div><b>${s[0]}</b><div class="mute small">${k === 0 ? fmtTime(o.at) : ''}</div></div></div>`).join('')}</div>
  ${otypeOf(o) === 'table' ? `<div class="card pad car"><i data-lucide="armchair"></i><b class="sp">طاولة رقم ${esc(o.table || '')}</b></div>` : otypeOf(o) === 'delivery' ? `<div class="card pad car"><i data-lucide="bike"></i><div class="sp"><b>توصيل إلى</b><div class="small">${esc(o.addr || '')}</div></div></div>` : o.car?.type || o.car?.plate ? `<div class="card pad car"><span class="cdot" style="background:${(CAR_COLORS.find(c => c[0] === o.car.color) || [, '#ccc'])[1]}"></span><div class="sp"><b>${esc([o.car.color, o.car.type].filter(Boolean).join(' '))}</b>${o.car.plate ? ` <span class="plate">${esc(o.car.plate)}</span>` : ''}</div><i data-lucide="car"></i></div>` : ''}
  <div class="card pad"><ul style="margin:0;padding:0;list-style:none;display:grid;gap:6px">${o.items.map(l => `<li class="row"><b>${l.qty}×</b><span class="sp">${esc(l.name)}${l.opts ? ` <small class="mute">${esc(l.opts)}</small>` : ''}</span>${money(l.qty * l.price)}</li>`).join('')}</ul><div class="tot" style="margin-top:12px"><div class="g" style="border:0;margin:0;padding:0"><span>${o.paid || o.pay === 'bank' ? 'المدفوع' : o.pay === 'online' ? 'المطلوب' : 'المطلوب عند الاستلام'}</span>${money(o.total)}</div></div></div>
  ${o.pts ? `<div class="pill ok" style="margin:auto"><i data-lucide="star"></i> كسبت ${o.pts} نقطة ولاء${LP.on && ptsBal[o.id + ':' + o.pts] != null ? `، ورصيدك الحالي ${ptsBal[o.id + ':' + o.pts]} نقطة` : ''}</div>` : LP.on && !o.ptsDone && o.status !== 'cancelled' && !o.giftFor && ptsFor(amt(o)) > 0 ? `<div class="pill ok" style="margin:auto;white-space:normal"><i data-lucide="star"></i> تجمع ${ptsFor(amt(o))} نقطة ولاء أول ما تستلم طلبك</div>` : ''}
  ${canEdit(o) ? `<button class="btn acc block" data-act="edit-order" data-id="${o.id}" style="min-height:52px"><i data-lucide="pencil"></i> عدّل طلبك</button><p class="mute small" style="text-align:center;margin:-4px 0 0">تقدر تعدّل لين ما نبدأ التحضير</p>` : ''}
  ${o.status === 'delivered' && !o.giftFor ? rateBox(o) : ''}
  ${o.status === 'new' && o.source === 'qr' && !o.giftFor ? `<button class="btn block" data-act="cancel-mine" data-id="${o.id}" style="color:#b3121f"><i data-lucide="x"></i> إلغاء الطلب</button>` : ''}
  ${trackLive(o) && otypeOf(o) === 'car' && !o.arrived && o.eta ? `<div class="card pad etabox"><i data-lucide="clock"></i><div class="sp"><b>وقت وصولك المتوقع ${fmtTime(o.eta)}</b><div class="small" data-eta-t="${o.eta}">${etaLeft(o.eta)}</div></div></div>` : ''}
  ${trackLive(o) && otypeOf(o) === 'car' ? (o.arrived ? `<div class="pill ok" style="margin:auto;white-space:normal"><i data-lucide="car"></i> بلّغنا الموظفين إنك وصلت، جايينك</div>` : `<button class="btn acc block" style="min-height:56px;font-size:17px" data-act="arrived" data-id="${o.id}"><i data-lucide="map-pin"></i> وصلت</button><p class="mute small" style="text-align:center;margin:-4px 0 0">اضغطه إذا طلبت وأنت في الطريق ووصلت الحين</p>`) : ''}
  ${trackLive(o) ? pushBox(o) : ''}
  <a class="btn block" href="#menu"><i data-lucide="coffee"></i> طلب جديد</a></div></div>`;
  icons();
  ptsTrack(o);
  if (trackLive(o) && otypeOf(o) === 'car' && !o.arrived) farCheck(o);
  if (trackLive(o)) { keepOpenPop(o.id); if (pushOK() && Notification.permission === 'granted' && !pushOn(o.id) && !pushTried[o.id]) { pushTried[o.id] = 1; pushSub(o.id, true).then(ok => ok && route() === 'track-' + o.id && renderTrack(o.id)); } }
}

/* ---------- order notifications (customer) ----------
   After ordering, the customer can allow notifications: when staff change the order's status, the server sends
   a notification to the phone even if the page is closed. iPhone allows this only from a page added to the home screen. */
const PUSH_FN = PAY_FN.replace(/amwal$/, 'push');
/* An order still new or being prepared after settings.lateMin minutes (default 10, 0 = off) is shown in light red on the board. */
const isLate = o => { const m = S.settings.lateMin ?? 10; return m > 0 && ['new', 'preparing'].includes(o.status) && !o.giftFor && Date.now() - o.at > m * 60000; };
const trackLive = o => o && ['new', 'preparing', 'ready'].includes(o.status) && !o.giftFor && !waitPay(o);
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushOn = id => { try { return localStorage.getItem('lc.push.' + id) === '1'; } catch (e) { return false; } };
const pushTried = {}; const arrivedSeen = {};
const b64u = s => { const r = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function pushSub(id, quiet) {
  try {
    if (!pushOK()) throw new Error('no push');
    if (Notification.permission !== 'granted') {
      if (quiet) return false;
      const p = await Notification.requestPermission();
      if (p !== 'granted') { toast(p === 'denied' ? 'الإشعارات مقفلة من إعدادات المتصفح' : 'ما تم تفعيل الإشعارات'); return false; }
    }
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('no sw')), 8000))]);
    let sub = await reg.pushManager.getSubscription();
    if (!sub) { const {key} = await (await fetch(PUSH_FN + '/key')).json(); sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64u(key)}); }
    const r = await fetch(PUSH_FN + '/sub', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({id, sub: sub.toJSON(), back: location.origin + location.pathname})});
    if (!r.ok) throw new Error('sub ' + r.status);
    try { localStorage.setItem('lc.push.' + id, '1'); } catch (e) {}
    if (!quiet) toast('تمام! بنرسل لك إشعار لما يجهز طلبك');
    return true;
  } catch (e) { console.warn('push', e); if (!quiet) toast('تعذّر تفعيل الإشعارات على هذا الجهاز'); return false; }
}
function pushBox(o) {
  if (pushOn(o.id)) return '<div class="pill ok" style="margin:auto;white-space:normal"><i data-lucide="bell"></i> الإشعارات مفعّلة، بنخبرك لما يجهز طلبك</div>';
  if (pushOK()) return `<div class="card pad pushc"><div class="row"><i data-lucide="bell-ring"></i><div class="sp"><b>نخبرك لما يجهز طلبك؟</b><div class="mute small">يوصلك إشعار على جوالك حتى لو سكّرت الصفحة</div></div></div><button class="btn pri block" data-act="push-on" data-id="${o.id}"><i data-lucide="bell"></i> فعّل الإشعارات</button></div>`;
  if (isIOS && !standalone()) return `<div class="card pad pushc"><div class="row"><i data-lucide="bell-ring"></i><div class="sp"><b>تبي يوصلك إشعار لما يجهز طلبك؟</b><div class="mute small">في الآيفون، أضف الصفحة للشاشة الرئيسية أول:</div></div></div><ol class="iosteps"><li>اضغط زر المشاركة <i data-lucide="share"></i> تحت الشاشة</li><li>اختر «إضافة إلى الشاشة الرئيسية»</li><li>افتح «${esc(cafeName())}» من الشاشة الرئيسية واضغط «فعّل الإشعارات»</li></ol></div>`;
  return '';
}
/* Car order placed while far from the café: after the order, check the customer's location once.
   If they are more than 300 m away, a popup tells them to press «وصلت» when they get close. Nothing is sent anywhere. */
const parseLL = t => { const m = String(t).match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/); if (!m) return null; const lat = +m[1], lng = +m[2]; return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? {lat, lng} : null; };
const distM = (a, b) => { const R = 6371e3, r = x => x * Math.PI / 180, dl = r(b.lat - a.lat), dn = r(b.lng - a.lng); const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
const farDone = {};
function farCheck(o) {
  const c = S.settings.cafeLoc; if (!c || !c.lat || !navigator.geolocation || farDone[o.id]) return; farDone[o.id] = 1;
  try { if (localStorage.getItem('lc.far.' + o.id)) return; localStorage.setItem('lc.far.' + o.id, '1'); } catch (e) {}
  navigator.geolocation.getCurrentPosition(p => {
    const m = distM({lat: p.coords.latitude, lng: p.coords.longitude}, c); if (m < 300) return;
    const show = () => { if ($('.kpop')) return setTimeout(show, 1000); const cur = S.track[o.id]; if (route() !== 'track-' + o.id || !cur || cur.arrived || !trackLive(cur)) return; farPop(m); };
    setTimeout(show, 1200);
  }, () => {}, {enableHighAccuracy: false, timeout: 15000, maximumAge: 120000});
}
function farPop(m) {
  $('.farpop')?.remove();
  const d = document.createElement('div'); d.className = 'farpop'; d.setAttribute('role', 'dialog');
  const km = m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} كم` : `${Math.round(m / 50) * 50} متر`;
  d.innerHTML = `<div class="fp-card"><div class="fp-ic"><i data-lucide="car"></i></div><h3>استلمنا طلبك 👌</h3><p>شكلك بعيد عن المقهى (تقريباً <b>${km}</b>).<br>لما توصل عندنا، اضغط زر <b>«وصلت»</b> عشان نطلع لك الطلب للسيارة.</p><button class="btn acc block" data-act="far-ok"><i data-lucide="check"></i> تمام</button></div>`;
  document.body.appendChild(d); icons();
  d.addEventListener('click', e => { if (e.target === d) d.remove(); });
}
function keepOpenPop(id) {
  try { if (sessionStorage.getItem('lc.kp.' + id)) return; sessionStorage.setItem('lc.kp.' + id, '1'); } catch (e) {}
  $('.kpop')?.remove();
  const d = document.createElement('div'); d.className = 'kpop'; d.setAttribute('role', 'status');
  const draw = () => { d.innerHTML = `<button class="btn icon ghost x" aria-label="إغلاق"><i data-lucide="x"></i></button><p>خلّ هالصفحة مفتوحة عشان تتابع طلبك أول بأول، وتقدر تستخدم جوالك عادي 😊</p>${pushOn(id) ? '<p class="b2"><i data-lucide="bell"></i> وبنرسل لك إشعار لما يجهز طلبك</p>' : pushOK() ? `<button class="btn pri sm" data-pp><i data-lucide="bell"></i> فعّل الإشعارات</button>` : ''}<span class="bar"></span>`; icons(); };
  draw(); document.body.appendChild(d);
  const t = setTimeout(() => d.remove(), 15000);
  d.onclick = async e => { if (e.target.closest('.x')) { clearTimeout(t); d.remove(); } else if (e.target.closest('[data-pp]')) { if (await pushSub(id)) { draw(); if (route() === 'track-' + id) renderTrack(id); } } };
}
/* Staff side: after a status change, ask the server to notify the customer (does nothing if they didn't allow notifications). */
async function notifyCust(id) { try { await fetch(PUSH_FN + '/notify', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken()}, body: JSON.stringify({id})}); } catch (e) {} }

const canEdit = o => o.status === 'new' && o.source === 'qr' && !o.paid && !o.giftFor && !o.gift && o.pay !== 'online' && !o.payRef; /* an online order's amount is fixed once the payment box opens */
/* Put the order back in the cart so the customer can change it before preparing starts. */
async function editOrder(id) {
  const o = S.track[id]; if (!o || !canEdit(o)) return toast('بدأ تحضير طلبك، ما يمكن تعديله الحين');
  editing = {id, no: o.no, eta: o.arrived ? 0 : o.eta || 0, own: {}}; o.items.forEach(i => editing.own[i.pid] = (editing.own[i.pid] || 0) + i.qty); /* these pieces are already this customer's */
  cart = []; o.items.forEach(i => { const p = S.products.find(x => x.id === i.pid); const sel = i.sel || {};
    if (p) addLine(p, Object.keys(sel).length ? sel : defSel(p), i.qty); else cart.push({key: i.pid + '|' + JSON.stringify(sel), pid: i.pid, name: i.name, opts: i.opts || '', sel, price: i.price, cost: i.cost || 0, qty: i.qty}); });
  cartMeta = {coupon: o.coupon ? await fetchCoupon(o.coupon, true) : null, gift: null}; posMode = false; ck.eta = ''; ck.etaT = '';
  Object.assign(ck, {phone: o.phone || ck.phone, color: o.car?.color || ck.color, type: o.car?.type || '', plate: o.car?.plate || '', note: o.note || ''}); if (CPAY[o.pay]) ck.cpay = o.pay; receipt = o.receipt || (o.rcpt ? await receiptOf(o) : ''); ck.otype = otypeOf(o); ck.table = o.table || ''; ck.addr = o.addr || ck.addr; ck.loc = o.loc || '';
  go('menu'); toast('أضف أو شيل الأصناف، وبعدها اضغط «احفظ التعديل»');
}

/* ---------- gifts (customer) ---------- */
const giftPickHTML = (pick = {}) => `<div class="gpick" id="gpick">${S.products.filter(p => p.active || pick[p.id]).map(p => `<div class="gp-row ${pick[p.id] ? 'on' : ''}" data-pid="${p.id}"><span class="gp-art">${p.img ? `<img src="${esc(p.img)}" alt="">` : artFor(p)}</span><span class="sp"><b>${esc(p.name)}</b><span class="mute small num">${omr(priceWith(p, defSel(p)))} ${cur()}</span></span><span class="qty"><button type="button" class="btn sm icon" data-gq="-1" aria-label="أنقص"><i data-lucide="minus"></i></button><b class="num">${pick[p.id] || 0}</b><button type="button" class="btn sm icon" data-gq="1" aria-label="أضف"><i data-lucide="plus"></i></button></span></div>`).join('') || '<div class="empty">المنيو فارغ</div>'}</div>`;
const pickItems = pick => Object.entries(pick).filter(([, q]) => q > 0).map(([pid, qty]) => { const p = S.products.find(x => x.id === pid); return p && {pid, name: p.name, qty, price: +priceWith(p, defSel(p)).toFixed(3)}; }).filter(Boolean);
const pickSum = items => +items.reduce((a, i) => a + i.qty * i.price, 0).toFixed(3);
function bindPick(el, pick, onChange) {
  $('#gpick', el).onclick = e => { const b = e.target.closest('[data-gq]'); if (!b) return; const row = b.closest('[data-pid]'); const id = row.dataset.pid;
    pick[id] = Math.max(0, Math.min(9, (pick[id] || 0) + +b.dataset.gq)); $('.qty b', row).textContent = pick[id]; row.classList.toggle('on', pick[id] > 0); onChange(); };
}
const isOwner = () => me?.role === 'owner';
const giftUsed = g => g.status === 'active' && (g.balance < g.amount || S.orders.some(o => o.gift === g.code && o.status !== 'cancelled'));
const giftFrom = g => { if (g.from) return g.from; const o = S.orders.find(x => x.giftFor === g.code); return o ? [o.name, o.phone].filter(Boolean).join(' · ') : '—'; };
const giftWhat = g => g.items?.length ? g.items.map(i => i.qty + '× ' + i.name).join('، ') : `رصيد ${omr(g.amount)} ${cur()}`;
const giftState = g => g.status === 'refunded' ? ['مسترجعة', 'g'] : g.status === 'pending' ? ['بانتظار الدفع', 'w'] : !giftUsed(g) ? ['مدفوعة · لم تُستلم بعد', 'ok'] : ['مدفوعة · تم استلامها', 'm'];
async function giftOrderOf(gc) { return S.orders.find(o => o.giftFor === gc) || (await F.getDocs(F.query(F.collection(db, 'orders'), F.where('giftFor', '==', gc)))).docs.map(d => cleanOrder(d.data(), d.id))[0]; }
function giftEdit(gc) {
  const g = S.gifts.find(x => x.code === gc); if (!g) return;
  const used = giftUsed(g);
  if (g.status === 'refunded' || used) return toast(g.status === 'refunded' ? 'الهدية مسترجعة' : 'الهدية مستخدمة، ما يمكن تعديلها');
  const pick = {}; (g.items || []).forEach(i => pick[i.pid] = i.qty);
  sheet(`${sh('تعديل الهدية ' + esc(gc))}<form id="ge" class="sec" novalidate>
  <div class="grid2"><label class="f">إلى<input class="in" name="to" value="${esc(g.to)}" required></label><label class="f">واتساب المستلم<input class="in" name="toPhone" dir="ltr" inputmode="tel" value="${esc(g.toPhone || '')}"></label></div>
  <label class="f">الرسالة <span class="mute small">(70 حرف بالكثير)</span><input class="in" name="msg" maxlength="70" value="${esc(g.msg || '')}"></label>
  ${g.items ? `<h3 style="margin-top:6px"><i data-lucide="coffee"></i> الأصناف</h3>${giftPickHTML(pick)}<div class="tot"><div class="g" style="border:0;margin:0;padding:0"><span>قيمة الهدية</span><span id="gsum">${money(g.amount)}</span></div>${g.status === 'active' ? '<div class="mute small">لو تغيّرت القيمة، استلم الفرق من الزبون أو رجّعه له.</div>' : ''}</div>` : `<label class="f">القيمة (${cur()})<input class="in" name="amount" inputmode="decimal" dir="ltr" value="${esc(g.amount)}"></label>`}
  <button class="btn pri block">حفظ التعديل</button></form>`, el => {
    if (g.items) bindPick(el, pick, () => { $('#gsum', el).innerHTML = money(pickSum(pickItems(pick))); });
    $('#ge', el).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      if (!d.to.trim()) return toast('اكتب اسم المستلم');
      const items = g.items ? pickItems(pick) : null; if (g.items && !items.length) return toast('اختر صنف واحد على الأقل');
      const amount = items ? pickSum(items) : +d.amount; if (!(amount > 0)) return toast('القيمة');
      const up = {to: d.to.trim(), toPhone: d.toPhone.trim(), msg: d.msg.trim().slice(0, GMSG), amount, editedBy: me.name, editedAt: Date.now()};
      if (items) up.items = items; if (g.status !== 'pending') up.balance = amount;
      try {
        const b = F.writeBatch(db); b.update(F.doc(db, 'gifts', gc), up);
        const o = await giftOrderOf(gc);
        if (o && g.status === 'pending') b.update(F.doc(db, 'orders', o.id), {items: [{...o.items[0], name: `هدية لـ ${up.to}: ${items ? items.map(i => i.qty + '× ' + i.name).join('، ') : ''}`, price: amount}], sub: amount, total: amount});
        await b.commit(); audit('تعديل', 'هدية ' + gc, omr(amount)); closeSheet(); toast('تم حفظ التعديل');
      } catch (er) { fail(er); }
    };
  });
}
function giftDelete(gc) {
  if (!isOwner()) return toast('حذف الهدايا لصاحب الكافيه فقط');
  const g = S.gifts.find(x => x.code === gc);
  if (g && giftUsed(g)) return toast('الهدية مستخدمة، ما يمكن حذفها');
  sheet(`${sh('حذف الهدية')}<div class="sec"><p style="margin:0">متأكد تبي تحذف الهدية <b dir="ltr">${esc(gc)}</b>${g ? ` من <b>${esc(giftFrom(g))}</b> إلى <b>${esc(g.to)}</b>` : ''}؟ تنحذف الهدية وطلبها نهائياً، وما يمكن التراجع.</p><div class="row"><button class="btn sp" data-act="close">رجوع</button><button class="btn acc sp" id="gDelOk"><i data-lucide="trash-2"></i> حذف</button></div></div>`, el => {
    $('#gDelOk', el).onclick = async () => { $('#gDelOk', el).disabled = true;
      try { const o = await giftOrderOf(gc); const b = F.writeBatch(db); if (g) b.delete(F.doc(db, 'gifts', gc)); if (o) b.delete(F.doc(db, 'orders', o.id));
        await b.commit(); audit('حذف', 'هدية ' + gc, g ? omr(g.amount) : ''); S.rangeCache = {}; closeSheet(); toast('تم حذف الهدية'); render();
      } catch (er) { $('#gDelOk', el).disabled = false; fail(er); } };
  });
}
function giftRefund(gc) {
  if (!isOwner()) return toast('الاسترجاع لصاحب الكافيه فقط');
  const g = S.gifts.find(x => x.code === gc); if (!g) return toast('الهدية غير موجودة');
  if (g.status === 'refunded') return toast('الهدية مسترجعة من قبل');
  if (giftUsed(g)) return toast('الهدية مستخدمة، ما يمكن استرجاعها');
  const pending = g.status === 'pending';
  sheet(`${sh(pending ? 'إلغاء الهدية' : 'استرجاع الهدية')}<div class="sec">${giftCardHTML({...g, balance: g.amount})}
  <div class="tot"><div><span>من</span><b>${esc(giftFrom(g))}</b></div><div class="g"><span>${pending ? 'لم يُدفع بعد' : 'رجّع للزبون'}</span>${money(pending ? 0 : g.amount)}</div></div>
  <div class="mute small">${pending ? 'تنلغي الهدية وطلبها.' : 'الهدية تتوقف فوراً، والمبلغ ينشال من مبيعات يوم البيع.'}</div>
  <button class="btn acc block" id="doRefund"><i data-lucide="undo-2"></i> ${pending ? 'إلغاء الهدية' : 'تأكيد الاسترجاع'}</button></div>`, el => {
    $('#doRefund', el).onclick = async () => { $('#doRefund', el).disabled = true;
      try { const o = await giftOrderOf(gc); const now = Date.now(); const b = F.writeBatch(db);
        b.update(F.doc(db, 'gifts', gc), {status: 'refunded', balance: 0, refundedAt: now, refundBy: me.name});
        if (o) b.update(F.doc(db, 'orders', o.id), {status: 'cancelled', refunded: true, refundedAt: now, refundBy: me.name});
        await b.commit(); audit(pending ? 'إلغاء' : 'استرجاع', 'هدية ' + gc, omr(g.amount)); closeSheet(); toast(pending ? 'تم إلغاء الهدية' : 'تم استرجاع الهدية'); render();
      } catch (er) { $('#doRefund', el).disabled = false; fail(er); }
    };
  });
}
/* The gift items: the gift-shop cart grouped by item, at the menu price (the server prices gifts the same way). */
const gItemsOf = () => { const m = {}; cart.forEach(l => { const p = S.products.find(x => x.id === l.pid); if (!p) return; (m[l.pid] ||= {pid: l.pid, name: p.name, qty: 0, price: +(+p.price).toFixed(3)}).qty += l.qty; }); return Object.values(m); };
const gselHTML = () => gItemsOf().map(i => `<div class="line"><div class="sp"><b>${esc(i.name)}</b></div><span class="qty"><button type="button" class="btn" data-gl="${i.pid}" data-d="1" aria-label="زيادة"><i data-lucide="plus"></i></button><b>${i.qty}</b><button type="button" class="btn" data-gl="${i.pid}" data-d="-1" aria-label="نقص"><i data-lucide="minus"></i></button></span>${money(i.qty * i.price)}</div>`).join('') + `<button type="button" class="btn sm" data-act="gift-back" style="justify-self:start"><i data-lucide="plus"></i> أضف من المنيو</button>`;
function giftBuy() {
  if (!giftShop || !cartCount()) return startGiftShop();
  sheet(`${sh('أهدِ صديقك قهوة')}<form id="gf" class="sec" novalidate>
  <p class="mute" style="margin:0">اختر اللي تبي تهديه من المنيو، وبعد ما تدفع يوصلك رابط ترسله لصديقك على الواتساب، ويستلم هديته من الكافيه.</p>
  <h3 style="margin-top:6px"><i data-lucide="coffee"></i> الهدية</h3>
  <div class="card pad gsel">${gselHTML()}</div>
  <h3 style="margin-top:6px"><i data-lucide="heart"></i> لمين الهدية؟</h3>
  <div class="grid2"><label class="f">اسم صديقك<input class="in" name="to" required></label><label class="f">واتساب صديقك<input class="in" name="toPhone" inputmode="tel" dir="ltr" placeholder="9XXXXXXX"></label></div>
  <label class="f">رسالتك له <span class="mute small">(70 حرف بالكثير)</span><textarea class="in" name="msg" maxlength="70" rows="2" placeholder="صباحك قهوة ☕"></textarea></label>
  <h3 style="margin-top:6px"><i data-lucide="user"></i> بياناتك</h3>
  <div class="grid2"><label class="f"><span>اسمك <b class="req">*</b></span><input class="in" name="from" value="${esc(ck.name)}" required></label><label class="f"><span>رقم الواتساب <b class="req">*</b></span><input class="in" name="phone" value="${esc(ck.phone)}" inputmode="tel" dir="ltr" placeholder="9XXXXXXX"></label></div>
  <p class="mute small" style="margin:-4px 0 0"><i data-lucide="eye-off" style="width:15px;height:15px;vertical-align:-3px"></i> بياناتك تظهر للمقهى فقط، وصديقك ما يعرف مين أهداه.</p>
  <h3 style="margin-top:6px"><i data-lucide="wallet"></i> طريقة الدفع <b class="req">*</b></h3><div id="gpay"></div>
  <div class="tot"><div class="g" style="border:0;margin:0;padding:0"><span>قيمة الهدية</span><span id="gsum">${money(pickSum(gItemsOf()))}</span></div></div>
  <button class="btn acc block" style="min-height:54px"><i data-lucide="gift"></i> اطلب بطاقة الهدية</button></form>`, el => {
    const gItems = gItemsOf; let amt = pickSum(gItems());
    $('.gsel', el).onclick = ev => { const b = ev.target.closest('[data-gl]'); if (!b) return; const pid = b.dataset.gl, dq = +b.dataset.d; const ls = cart.filter(l => l.pid === pid); if (!ls.length) return;
      if (dq > 0) ls[0].qty++; else { const l = ls[ls.length - 1]; l.qty--; if (l.qty <= 0) cart = cart.filter(x => x !== l); }
      if (!cartCount()) { closeSheet(); render(); return; }
      amt = pickSum(gItems()); $('.gsel', el).innerHTML = gselHTML(); $('#gsum', el).innerHTML = money(amt); icons(); };
    const st = S.settings; const hasBank = !!(st.bankHolder || st.bankName || st.bankPhone || st.bankAcct);
    const gp = [hasBank && 'bank', st.payOnline && 'online'].filter(Boolean); let gpay = gp[0] || '';
    const drawPay = () => { const box = $('#gpay', el); box.innerHTML = gp.length ? `<div class="payopts">${gp.map(k => `<button type="button" class="payopt ${gpay === k ? 'on' : ''}" data-gp="${k}"><span class="box">${gpay === k ? '<i data-lucide="check"></i>' : ''}</span><i data-lucide="${PAY_IC[k]}"></i>${k === 'bank' ? '<span class="sp">تحويل بنكي</span>' : payLbl('online')}</button>`).join('')}</div>${gpay === 'bank' ? bankBox() : ''}` : '<p class="pill w" style="white-space:normal">الدفع البنكي أو الأونلاين غير متاح حالياً، تواصل مع المقهى</p>'; icons();
      const rc = $('#rcpt', box); if (rc) rc.onchange = () => { const fl = rc.files[0]; if (fl) readReceipt(fl, u => { receipt = u; drawPay(); }); }; };
    $('#gpay', el).onclick = e => { const b = e.target.closest('[data-gp]'); if (b) { gpay = b.dataset.gp; drawPay(); } };
    drawPay();
    $('#gf', el).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      const items = gItems(); if (!items.length) return toast('اختر الهدية من المنيو');
      if (amt > 50) return toast('الحد الأعلى للهدية 50 ' + cur() + '');
      if (!d.from.trim() || !d.to.trim()) return toast('اكتب اسمك واسم صديقك');
      if (phoneIntl(d.phone).length < 11) return toast('الرجاء إدخال رقم واتساب صحيح');
      if (!gpay) return toast('الدفع غير متاح حالياً، تواصل مع المقهى');
      if (gpay === 'bank' && !receipt) { toast('الرجاء إرفاق إيصال التحويل'); $('#gpay .upl', el)?.scrollIntoView({block: 'center'}); return; }
      if (qrStop()) { closeSheet(); render(); return toast(closedMsg()); }
      const btn = $('#gf button.acc', el); btn.disabled = true;
      Object.assign(ck, {name: d.from.trim(), phone: d.phone.trim()});
      const gc = code(10);
      const g = {from: '', to: d.to.trim(), toPhone: d.toPhone.trim(), msg: d.msg.trim().slice(0, GMSG), items, amount: amt, balance: 0, at: Date.now(), paid: false, status: 'pending', by: ''};
      try {
        await F.setDoc(F.doc(db, 'gifts', gc), g);
        const o = mkOrder({items: [{pid: 'gift', name: `هدية لـ ${g.to}: ${items.map(i => i.qty + '× ' + i.name).join('، ')}`, opts: '', sel: {}, price: amt, cost: 0, qty: 1}], car: {}, pay: gpay, source: 'qr', name: d.from.trim(), phone: d.phone.trim(), note: gpay === 'bank' ? 'هدية: تأكد من إيصال التحويل وفعّل البطاقة' : 'هدية: دفع أونلاين'});
        Object.assign(o, {staffId: '', giftDone: false, paid: false, giftFor: gc, vat: 0}); if (gpay === 'bank') o.rcpt = true;
        const ref = F.doc(F.collection(db, 'orders'));
        await saveNew(ref, o);
        try { const mine = JSON.parse(localStorage.getItem('lc.gifts') || '[]'); mine.push(gc); localStorage.setItem('lc.gifts', JSON.stringify(mine.slice(-20))); } catch (er) {}
        try { const m = JSON.parse(localStorage.getItem('lc.giftOrd') || '{}'); m[gc] = {id: ref.id, pay: gpay}; localStorage.setItem('lc.giftOrd', JSON.stringify(m)); } catch (er) {}
        receipt = ''; endGiftShop(); closeSheet(); go('gift-' + gc); if (gpay === 'online') payOnline(ref.id);
      } catch (er) { btn.disabled = false; if (!(await stoppedNow(er))) fail(er); }
    };
  });
}
function giftShare(g) {
  const url = baseURL() + '#gift-' + g.code;
  const text = `${g.to} 🎁 وصلتك هدية من ${cafeName()}!\n${g.msg ? g.msg + '\n' : ''}افتح هديتك: ${url}`;
  sheet(`${sh('هديتك جاهزة')}<div class="sec">${giftCardHTML(g)}
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button type="button" class="btn pri" data-act="gift-pdf" data-code="${esc(g.code)}"><i data-lucide="file-down"></i> تحميل البطاقة</button><button type="button" class="btn" data-copy="${esc(url)}"><i data-lucide="copy"></i> نسخ رابط البطاقة</button></div>
  <a class="btn wa block" href="${esc(waLink(g.toPhone || '', text))}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i> أرسلها على الواتساب</a></div>`);
}
const giftItemsText = g => g.items?.length ? g.items.map(i => `${i.qty}× ${i.name}`).join('، ') : `${omr(g.balance ?? g.amount)} ${cur()}`;
const giftDead = g => g && (g.status === 'refunded' || (g.status === 'active' && !(g.balance > 0)));
const GMSG = 70; /* gift message: at most 70 characters, shown on two lines */
const giftCardHTML = g => { const t = giftItemsText(g); const gl = giftLook(), st = (gl.bg ? `background-image:url('${gl.bg}');` : '') + (gl.ink ? `color:${gl.ink};` : ''); return `<div class="giftcard${giftDead(g) ? ' used' : ''}"${st ? ` style="${st}"` : ''}><img class="gc-logo" src="${giftLook().logo || 'logo-cream.png'}" alt=""><span class="gc-tag">بطاقة هدية</span>
  <div class="gc-main"><div class="gc-to">${esc(g.to)}</div><div class="gc-items ${t.length > 40 ? 'xs' : t.length > 18 ? 'sm' : ''}">${esc(t)}</div></div>
  <div class="gc-msg${(g.msg || '').length > 24 ? ' two' : ''}">${esc((g.msg || 'قهوتك علينا ☕').slice(0, GMSG))}</div><span class="gc-cl">الكود</span><b class="gc-code">${esc(g.code)}</b><span class="gc-qr" data-gqr="${esc(g.code)}"></span>${giftDead(g) ? `<span class="gc-stamp">${g.status === 'refunded' ? 'مسترجعة' : 'مستخدمة'}<small>غير صالحة</small></span>` : ''}</div>`; };
/* Fill every gift-card QR on the page (it opens the gift link, so staff can scan it). */
const giftQRs = () => document.querySelectorAll('[data-gqr]').forEach(el => { if (!el.firstChild) qrInto(el, baseURL() + '#gift-' + el.dataset.gqr); });
/* Save the gift card as a picture (phone gallery): drawn on a canvas so it needs no extra library. */
async function giftImage(g) {
  try { await document.fonts.ready; } catch (e) {}
  const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  await giftLookReady(); const [bg, logo] = await Promise.all([load(giftLook().bg || 'gift-bg.jpg'), load(giftLook().logo || 'logo-cream.png')]);
  const W = 1581, H = 995, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  if (bg) x.drawImage(bg, 0, 0, W, H); else { x.fillStyle = '#0f3558'; x.fillRect(0, 0, W, H); }
  if (logo) { const lw = W * .29; x.drawImage(logo, W - W * .064 - lw, H * .062, lw, lw * logo.height / logo.width); }
  const F = (w, px) => `${w} ${px}px "IBM Plex Sans Arabic", sans-serif`; x.fillStyle = giftLook().ink || '#f6ecd6'; x.direction = 'rtl'; x.textBaseline = 'middle';
  x.font = F(700, 46); x.textAlign = 'center'; x.fillText('بطاقة هدية', W * (.22 + .086), H * .118);
  const R = W * (1 - .056), maxW = W * .58, t = giftItemsText(g); const size = t.length > 40 ? 41 : t.length > 18 ? 54 : 74;
  x.font = F(800, size); x.textAlign = 'right'; const lines = []; let line = '';
  for (const w of t.split(' ')) { const tt = line ? line + ' ' + w : w; if (x.measureText(tt).width > maxW && line) { lines.push(line); line = w; } else line = tt; } if (line) lines.push(line);
  const lh = size * 1.15, bottom = H * (1 - .506); let y = bottom - lh / 2;
  x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 12; x.shadowOffsetY = 4; for (let k = lines.length - 1; k >= 0; k--) { x.fillText(lines[k], R, y); y -= lh; } x.restore();
  x.font = F(700, 52); x.fillText(g.to || '', R, y - 8);
  x.textAlign = 'center'; { const m = (g.msg || 'قهوتك علينا ☕').slice(0, GMSG), two = m.length > 24, mw = W * (two ? .40 : .38), cx = W * (two ? .58 + .20 : .61 + .19);
    x.font = F(600, two ? 35 : 46); const ls = []; let ln = ''; for (const w of m.split(' ')) { const tt = ln ? ln + ' ' + w : w; if (x.measureText(tt).width > mw && ln) { ls.push(ln); ln = w; } else ln = tt; } if (ln) ls.push(ln);
    if (ls.length > 2) { ls[1] = ls.slice(1).join(' '); ls.length = 2; } if (x.measureText(ls[ls.length - 1]).width > mw) { let t = ls[ls.length - 1]; while (x.measureText(t + '…').width > mw && t.length > 3) t = t.slice(0, -1); ls[ls.length - 1] = t + '…'; }
    if (ls.length === 1) x.fillText(ls[0], cx, H * .6); else { x.fillText(ls[0], cx, H * .605); x.fillText(ls[1], cx, H * .652); } }
  x.font = F(700, 46); x.textAlign = 'right'; x.fillText('الكود', W * (1 - .038), H * .86);
  x.font = F(800, 56); x.textAlign = 'center'; x.direction = 'ltr'; x.fillText(String(g.code).split('').join(String.fromCharCode(8202)), W * (.572 + .153), H * (.818 + .043));
  try { await loadQR(); const q = qrcode(0, 'M'); q.addData(baseURL() + '#gift-' + g.code); q.make(); const n = q.getModuleCount(), bx = W * .074, by = H * .63, bs = W * .16, pad = bs * .08, cs = (bs - pad * 2) / n;
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(bx, by, bs, bs, bs * .08); x.fill(); x.fillStyle = '#0f2a44';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(bx + pad + c * cs, by + pad + r * cs, Math.ceil(cs), Math.ceil(cs)); } catch (e) {}
  if (giftDead(g)) { x.fillStyle = 'rgba(8,18,30,.55)'; x.fillRect(0, 0, W, H); x.save(); x.translate(W / 2, H / 2); x.rotate(-.18); x.strokeStyle = '#e04b4b'; x.lineWidth = 14; x.strokeRect(-430, -140, 860, 280); x.fillStyle = '#ff6b6b'; x.textAlign = 'center'; x.direction = 'rtl'; x.font = F(800, 130); x.fillText(g.status === 'refunded' ? 'مسترجعة' : 'مستخدمة', 0, -22); x.font = F(700, 56); x.fillText('غير صالحة', 0, 88); x.restore(); }
  return new Promise(res => cv.toBlob(res, 'image/jpeg', .93));
}
/* The gift card as a PDF the size of a bank card (85.6 × 54 mm), ready to print. */
async function giftPDF(c) {
  const g = giftDoc && giftDoc.code === c ? giftDoc : (S.gifts.find(x => x.code === c || x.id === c) || await fetchGift(c)); if (!g) return toast('الهدية غير موجودة');
  const blob = await giftImage({...g, code: c}); if (!blob) return toast('تعذّر تجهيز البطاقة');
  const jpg = new Uint8Array(await blob.arrayBuffer()); const iw = 1581, ih = 995, W = 242.65, H = +(W * ih / iw).toFixed(2);
  const enc = new TextEncoder(); const parts = []; let len = 0; const off = [];
  const add = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const content = `q ${W} 0 0 ${H} 0 0 cm /Im1 Do Q`;
  add('%PDF-1.4\n');
  const obj = (n, body) => { off[n] = len; add(`${n} 0 obj\n`); body(); add('\nendobj\n'); };
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>`));
  obj(4, () => add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  obj(5, () => { add(`<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); add(jpg); add('\nendstream'); });
  const xr = len; add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(off[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, {type: 'application/pdf'})); a.download = `LocalCafe-gift-${c}.pdf`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast('تم تحميل البطاقة');
}
async function giftDownload(c) {
  const g = giftDoc && giftDoc.code === c ? giftDoc : await fetchGift(c); if (!g) return toast('الهدية غير موجودة');
  const blob = await giftImage({...g, code: c}); if (!blob) return toast('تعذّر تجهيز الصورة');
  const file = new File([blob], `LocalCafe-gift-${c}.jpg`, {type: 'image/jpeg'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('تم تنزيل بطاقة الهدية');
}
let giftUnsub = null, giftId = '', giftDoc;
const giftPayOf = c => { try { return JSON.parse(localStorage.getItem('lc.giftOrd') || '{}')[c]?.pay || ''; } catch (e) { return ''; } };
const myGift = c => { try { return JSON.parse(localStorage.getItem('lc.gifts') || '[]').includes(c); } catch (e) { return false; } };
function renderGift(c) {
  c = String(c).toUpperCase();
  if (giftId !== c) { giftUnsub && giftUnsub(); giftId = c; giftDoc = undefined; giftUnsub = F.onSnapshot(F.doc(db, 'gifts', c), d => { giftDoc = d.exists() ? cleanGift(d.data(), c) : null; if (route().toUpperCase() === 'GIFT-' + c) renderGift(c); }, () => { giftDoc = null; if (route().toUpperCase() === 'GIFT-' + c) renderGift(c); }); }
  const g = giftDoc; if (g === undefined) return renderSplash();
  const sender = myGift(c); const pending = g && g.status === 'pending';
  const url = baseURL() + '#gift-' + c;
  const text = g ? `${g.to} 🎁 وصلتك هدية من ${cafeName()}!\n${g.msg ? g.msg + '\n' : ''}افتح هديتك واطلب اللي تبي: ${url}` : '';
  const shown = g ? {...g, balance: pending ? g.amount : g.balance} : null;
  const dlBtn = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button class="btn" data-act="gift-dl" data-code="${esc(c)}" style="min-height:50px;padding:0 10px"><i data-lucide="download"></i> تحميل البطاقة</button><button class="btn" data-copy="${esc(url)}" style="min-height:50px;padding:0 10px"><i data-lucide="link"></i> نسخ رابط الهدية</button></div>`;
  let body;
  if (!g) body = '<div class="empty">رابط الهدية غير صحيح</div><a class="btn pri" href="#menu">المنيو</a>';
  else if (sender && (pending || g.balance > 0)) body = `${giftCardHTML(shown)}${pending && giftPayOf(c) === 'online' ? `<div class="card pad" style="display:grid;gap:10px;text-align:center"><span class="pill w" style="margin:auto;white-space:normal">لم يكتمل الدفع بعد، البطاقة تتفعّل بعد الدفع</span><button class="btn acc block" style="min-height:54px" data-act="gift-pay" data-code="${esc(c)}"><i data-lucide="credit-card"></i> ادفع الآن ${money(g.amount)}</button></div>` : ''}${dlBtn}<div class="card pad" style="display:grid;gap:10px;text-align:center"><span class="pill ok" style="margin:auto"><i data-lucide="check"></i> تم إنشاء البطاقة بنجاح</span><span class="mute">يمكنك الاحتفاظ برابط أو صورة البطاقة بالضغط على الأيقونات لحفظ حقك.. وسوف يتواصل المقهى لتسليم الهدية لصديقك نيابةً عنك.. شكراً لك 😉</span></div><a class="btn block" href="#menu"><i data-lucide="coffee"></i> رجوع للمنيو</a>`;
  else if (pending) body = `<div class="card pad empty">هذه الهدية لم تتفعّل بعد</div><a class="btn pri" href="#menu">المنيو</a>`;
  else body = `${giftCardHTML(shown)}${g.balance > 0 ? `<div class="card pad" style="display:grid;gap:10px;text-align:center"><b>استلم هديتك</b><span class="mute">${g.items?.length ? 'اضغط «استلم هديتك» وأرسل الطلب. لو بتنتظر في السيارة اكتب رقمها ونجيبها لك، أو تعال الكاونتر.' : 'اختر قهوتك ويتطبق رصيد الهدية تلقائياً، أو اعرض الرمز للكاشير.'}</span><div class="qrbox" id="gq"></div></div>
  <button class="btn pri block" data-act="use-gift" data-code="${esc(c)}" style="min-height:54px"><i data-lucide="coffee"></i> ${g.items?.length ? 'استلم هديتك' : 'اطلب الحين'}</button>` : (g.status === 'refunded' ? '<div class="pill m" style="margin:auto">تم استرجاع هذه الهدية</div>' : '<div class="pill g" style="margin:auto">تم استلام الهدية</div>')}`;
  if (g && me && can('gifts') && !sender) { /* staff scanned the card: show its state and the hand-over button */
    const dead = giftDead(g), used = !dead && g.status === 'active' && giftUsed(g) && g.items?.length;
    body = `${giftCardHTML(shown)}<div class="card pad" style="display:grid;gap:10px;text-align:center"><b>${esc(g.to || '')}</b>
    ${g.status === 'pending' ? '<span class="pill w" style="margin:auto">بانتظار التفعيل، ما تنصرف قبل التأكد من الدفع</span>'
      : dead || used ? `<span class="pill m" style="margin:auto;font-size:15px"><i data-lucide="circle-x"></i> ${g.status === 'refunded' ? 'هذه الهدية مسترجعة' : 'تم استخدام هذه الهدية'}، غير صالحة</span>`
      : g.items?.length ? `<span class="pill ok" style="margin:auto;font-size:15px"><i data-lucide="circle-check"></i> هدية صالحة: ${esc(giftItemsText(g))}</span><button class="btn pri block" style="min-height:54px" data-act="gift-hand" data-code="${esc(c)}"><i data-lucide="hand-heart"></i> تسليم الهدية</button>`
      : `<span class="pill ok" style="margin:auto;font-size:15px"><i data-lucide="circle-check"></i> رصيد صالح: ${omr(g.balance)} ${cur()}</span><span class="mute small">افتح «طلب من الكاشير» واكتب الكود ${esc(c)} في الدفع</span>`}
    </div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button class="btn" data-act="gift-scan"><i data-lucide="scan-line"></i> امسح بطاقة ثانية</button><a class="btn" href="#gifts"><i data-lucide="arrow-right"></i> الهدايا</a></div>`;
  }
  APP.html = `<div class="cust"><div class="status" style="padding-top:calc(env(safe-area-inset-top) + 30px)">${body}</div></div>`;
  icons(); giftQRs(); const el = $('#gq'); if (el && g) qr(el, c);
}

/* =================== STAFF =================== */
let loginMode = 'in';
function renderLogin() {
  const setup = ready.setup === false;
  const mode = setup ? 'setup' : loginMode;
  APP.html = `<div class="login">${langBtn('btn sm langfloat')}<form class="card" id="lf" novalidate><img src="${LOGO()}" alt="" style="width:150px;margin:auto">
  <div><h2>${mode === 'setup' ? 'إنشاء حساب المالك' : mode === 'reset' ? 'استعادة كلمة المرور' : 'تسجيل الدخول'}</h2><p class="mute" style="margin:6px 0 0">${mode === 'setup' ? 'أول مرة؟ سجّل حساب صاحب الكافيه، وبعدها تضيف الموظفين من داخل التطبيق.' : mode === 'reset' ? 'نرسل لك رابط تغيير كلمة المرور على إيميلك.' : 'أدخل إيميلك وكلمة المرور'}</p></div>
  ${mode === 'setup' ? '<label class="f" style="text-align:start">الاسم<input class="in" name="name" autocomplete="name" required></label>' : ''}
  <label class="f" style="text-align:start">الإيميل<input class="in" name="email" type="email" dir="ltr" autocomplete="username" required></label>
  ${mode === 'reset' ? '' : `<label class="f" style="text-align:start">كلمة المرور<input class="in" name="pass" type="password" dir="ltr" autocomplete="${mode === 'setup' ? 'new-password' : 'current-password'}" required></label>`}
  <button class="btn pri block" style="min-height:52px">${mode === 'setup' ? 'إنشاء الحساب' : mode === 'reset' ? 'أرسل الرابط' : 'دخول'}</button>
  ${mode === 'in' ? '<button type="button" class="btn ghost" data-lm="reset">نسيت كلمة المرور؟</button>' : mode === 'reset' ? '<button type="button" class="btn ghost" data-lm="in">رجوع لتسجيل الدخول</button>' : ''}
  </form></div>`;
  icons();
  $('#lf').querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { loginMode = b.dataset.lm; renderLogin(); });
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const btn = $('#lf button.pri'); btn.disabled = true;
    try {
      if (mode === 'reset') { await F.sendPasswordResetEmail(auth, d.email.trim()); toast('أرسلنا الرابط على إيميلك'); loginMode = 'in'; return renderLogin(); }
      if (mode === 'setup') {
        if (!d.name.trim() || (d.pass || '').length < 6) { toast('الاسم وكلمة مرور 6 أحرف أو أكثر'); btn.disabled = false; return; }
        const cr = await F.createUserWithEmailAndPassword(auth, d.email.trim(), d.pass);
        const b = F.writeBatch(db);
        b.set(F.doc(db, 'staff', cr.user.uid), {name: d.name.trim(), email: d.email.trim(), role: 'owner', perms: ROLE_PERMS.owner, active: true, phone: ''});
        b.set(F.doc(db, 'meta', 'setup'), {owner: cr.user.uid, at: Date.now()});
        await b.commit(); ready.setup = true; await seedMenu(); toast('تم إنشاء الحساب، أضفنا لك منيو مبدئي تقدر تعدّله');
        return;
      }
      await F.signInWithEmailAndPassword(auth, d.email.trim(), d.pass);
    } catch (er) {
      const m = {'auth/invalid-credential': 'الإيميل أو كلمة المرور غير صحيحة', 'auth/wrong-password': 'كلمة المرور غير صحيحة', 'auth/user-not-found': 'الإيميل غير مسجّل', 'auth/email-already-in-use': 'الإيميل مسجّل من قبل', 'auth/invalid-email': 'الإيميل غير صحيح', 'auth/too-many-requests': 'محاولات كثيرة، جرّب بعد شوي', 'auth/weak-password': 'كلمة المرور ضعيفة'}[er.code];
      toast(m || 'تعذّر الدخول، تحقق من الاتصال'); console.error(er); btn.disabled = false;
    }
  };
}
function logout() { F.signOut(auth).finally(() => { location.hash = ''; render(); }); }

const activeCount = () => S.orders.filter(o => !o.giftFor && !waitPay(o) && ['new', 'preparing', 'ready'].includes(o.status)).length;
/* A gift bought by a customer must cost at least the menu price of its items (the phone works out the amount, so check it here). */
const giftShort = (g, total) => { if (!g?.items?.length || !S.products.length) return 0; let v = 0; for (const i of g.items) { const p = S.products.find(x => x.id === i.pid); if (!p) return 0; v += (+p.price || 0) * (+i.qty || 0); } v = Math.round(v * 1000) / 1000; return v - (+total || 0) > 0.0015 ? v : 0; };
const pendingGifts = () => S.orders.filter(o => o.giftFor && !o.paid && o.status === 'new');
function renderStaff(r) {
  if (r !== 'more' && r !== 'pos' && !can(ROUTE_PERM[r] || r)) { const f = me.perms.find(p => p !== 'pos'); return f && f !== r ? go(f) : renderDenied(); }
  if (r === 'pos') { if (!can('pos')) return renderDenied(); posMode = true; return renderMenu(); }
  const nav = PERMS.filter(p => can(p[0]) && p[0] !== 'pos' && !(p[0] === 'coupons' && can('customers')));
  const badge = activeCount();
  const tabs = ['dashboard', 'orders', 'sales', 'customers'].filter(can).slice(0, 4);
  const body = {dashboard: vDashboard, orders: vOrders, sales: vSales, purchases: vPurchases, porders: vPOrders, finance: vFinance, expenses: vExpenses, reports: vReports, loyalty: vLoyalty, customers: vCustomers, products: vProducts, coupons: vCoupons, gifts: vGifts, staff: vStaff, audit: vAudit, ratings: vRatings, settings: vSettings, qr: vQr, more: vMore}[r]();
  APP.html = `<div class="shell"><aside class="side"><img src="${LOGO()}" alt=""><nav class="nav">${nav.map(([k, n, ic]) => SUB[k] ? `<div class="grp ${openGrp.has(k) || SUB[k].some(x => x[0] === r) && !closedGrp.has(k) ? 'open' : ''}"><a href="javascript:void 0" class="gh" data-act="grp" data-g="${k}"><i data-lucide="${ic}"></i>${n}<i data-lucide="chevron-down" class="chev"></i></a>${SUB[k].filter(subOk).map(x => subLink(r, x)).join('')}</div>` : `<a href="#${k}" class="${r === k ? 'on' : ''}"><i data-lucide="${ic}"></i>${n}${k === 'orders' && badge ? `<span class="badge">${badge}</span>` : ''}${k === 'gifts' && pendingGifts().length ? `<span class="badge">${pendingGifts().length}</span>` : ''}</a>`).join('')}
   ${qrPage() ? `<a href="#qr" class="${r === 'qr' ? 'on' : ''}"><i data-lucide="qr-code"></i>باركود المنيو${S.qr.off ? '<span class="badge">موقوف</span>' : ''}</a>` : ''}
   <a href="#menu" target="_self"><i data-lucide="coffee"></i>منيو الزبائن</a><a href="javascript:void 0" data-act="install"><i data-lucide="download"></i>تثبيت التطبيق</a><a href="javascript:void 0" data-act="lang" data-notr><i data-lucide="languages"></i>${LANG === 'en' ? 'عربي' : 'English'}</a></nav>
   <div class="me"><span class="avatar">${esc(me.name[0])}</span><div class="sp"><b>${esc(me.name)}</b><div class="small" style="opacity:.7">${ROLES[me.role] || ''}</div></div><button class="btn sm icon" data-act="logout" aria-label="خروج"><i data-lucide="log-out"></i></button></div></aside>
  <div class="main"><div class="mtop"><img src="${LOGO()}" alt=""><span class="sp"></span>${can('pos') ? '<a class="btn sm" href="#pos"><i data-lucide="plus"></i> طلب</a>' : ''}<button class="btn sm icon" data-act="logout" aria-label="خروج"><i data-lucide="log-out"></i></button></div>${body}</div>
  <nav class="tabbar" style="grid-template-columns:repeat(${tabs.length + 1},minmax(0,1fr))">${tabs.map(k => { const p = PERMS.find(x => x[0] === k); return `<a href="#${k}" class="${r === k ? 'on' : ''}"><i data-lucide="${p[2]}"></i>${p[1].split(' ')[0]}${k === 'orders' && badge ? `<span class="badge">${badge}</span>` : ''}</a>`; }).join('')}<a href="javascript:void 0" data-act="drawer" class="${r === 'more' || !tabs.includes(r) ? 'on' : ''}"><i data-lucide="menu"></i>المزيد</a></nav><div class="dscrim" data-act="drawer"></div></div>`;
  $('.shell').classList.toggle('drawer', drawer);
  icons(); afterStaff(r);
}
function renderDenied() { APP.html = `<div class="login"><div class="card"><i data-lucide="lock"></i><h2>لا توجد صلاحية</h2><button class="btn pri" data-act="logout">تسجيل خروج</button></div></div>`; icons(); }
const PH = (t, p, x = '') => `<div class="ph"><div class="t"><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div>${x}</div>`;
function vMore() { return PH('المزيد') + `<div class="more">${PERMS.filter(p => can(p[0]) && p[0] !== 'pos').filter(p => !(p[0] === 'coupons' && can('customers'))).flatMap(([k, n, ic]) => SUB[k] ? SUB[k].filter(x => x[0][0] !== '!' && subOk(x)) : [[k, n, ic]]).map(([k, n, ic]) => `<a href="#${k}"><i data-lucide="${ic}"></i>${n}</a>`).join('')}${qrPage() ? '<a href="#qr"><i data-lucide="qr-code"></i>باركود المنيو</a>' : ''}<a href="#menu"><i data-lucide="coffee"></i>منيو الزبائن</a><a href="javascript:void 0" data-act="install"><i data-lucide="download"></i>تثبيت التطبيق</a><a href="javascript:void 0" data-act="lang" data-notr><i data-lucide="languages"></i>${LANG === 'en' ? 'عربي' : 'English'}</a></div>`; }

/* ---------- dashboard ---------- */
const inRange = (t, days) => t >= dayStart(today()) - (days - 1) * 864e5;
const valid = o => o.status !== 'cancelled' && !o.giftFor && !waitPay(o); /* an online order that was never paid is not a sale */ /* gift card purchases sit in Gifts; the sale is counted when the gift is redeemed */
const amt = o => o.total + (o.giftUse || 0);
function stats(days) {
  const os = S.orders.filter(o => valid(o) && inRange(o.at, days));
  const prev = (rangeOrders(daysAgo(days * 2 - 1), daysAgo(days)) || []).filter(valid); /* 30 days back needs orders older than the live list */
  const sum = a => a.reduce((x, o) => x + o.total + (o.giftUse || 0), 0);
  const sales = sum(os), ps = sum(prev);
  const vat = os.reduce((x, o) => x + o.vat, 0);
  const cogs = os.reduce((x, o) => x + o.items.reduce((y, l) => y + (l.cost || 0) * l.qty, 0), 0);
  const ps0 = S.purchases.filter(p => inRange(p.at, days)), xs = (S.expenses || []).filter(x => inRange(x.at, days));
  const pur = ps0.reduce((x, p) => x + +p.amount - vatOf(+p.amount, p.vat), 0), exp = xs.reduce((a, x) => a + +x.amount - vatOf(+x.amount, x.vat), 0);
  /* the same sum as the P&L report: sales, purchases and expenses, all without VAT */
  return {os, sales, ps, vat, cogs, pur, exp, cnt: os.length, avg: os.length ? sales / os.length : 0, net: sales - vat - pur - exp};
}
const delta = (a, b) => b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / b * 100))}%` : '';
function vDashboard() {
  const s = stats(period);
  const top = {}; s.os.forEach(o => o.items.forEach(l => { top[l.name] = (top[l.name] || 0) + l.qty; }));
  const topArr = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 6); const tmax = topArr[0]?.[1] || 1;
  if (can('settings')) { const cnt = {}; S.orders.filter(valid).forEach(o => o.items.forEach(l => cnt[l.pid] = (cnt[l.pid] || 0) + l.qty)); const best = Object.entries(cnt).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 6).map(x => x[0]);
    /* at most every 6 hours: two staff screens (e.g. one abroad) could otherwise keep overwriting each other, and every write re-draws every open screen (the flicker) */
    if (best.length >= 3 && best.join() !== (S.settings.best || []).join() && Date.now() - (S.settings.bestAt || 0) > 6 * 3600e3) put('settings', 'main', {best, bestAt: Date.now()}, false); }
  const pay = {}; s.os.forEach(o => { pay[o.pay] = (pay[o.pay] || 0) + o.total; if (o.giftUse) pay.gift = (pay.gift || 0) + o.giftUse; });
  const payTot = Object.values(pay).reduce((a, b) => a + b, 0) || 1;
  const qrShare = s.cnt ? Math.round(s.os.filter(o => o.source === 'qr').length / s.cnt * 100) : 0;
  const lbl = {1: 'اليوم', 7: 'آخر ٧ أيام', 30: 'آخر ٣٠ يوم'}[period];
  return PH(`أهلاً ${esc(me.name)}`, `ملخص ${lbl} · ${new Date().toLocaleDateString(LOC(), {weekday: 'long', day: 'numeric', month: 'long'})}`, `<div class="seg" id="perSeg">${[[1, 'اليوم'], [7, '٧ أيام'], [30, '٣٠ يوم']].map(([d, n]) => `<button class="${period === d ? 'on' : ''}" data-per="${d}">${n}</button>`).join('')}</div>`) +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="wallet"></i> المبيعات</span><span class="v">${omr(s.sales)}<small>${cur()}</small></span><span class="small" style="color:#dbeaf6">${delta(s.sales, s.ps)} عن الفترة السابقة</span></div>
  <div class="card kpi"><span class="l"><i data-lucide="receipt"></i> عدد الطلبات</span><span class="v">${s.cnt}</span><span class="small mute">${qrShare}% من QR</span></div>
  <div class="card kpi"><span class="l"><i data-lucide="coffee"></i> متوسط الطلب</span><span class="v">${omr(s.avg)}<small>${cur()}</small></span><span class="small mute">${activeCount()} طلب نشط الآن</span></div>
  <div class="card kpi"><span class="l"><i data-lucide="trending-up"></i> صافي تقريبي</span><span class="v" style="color:${s.net >= 0 ? 'var(--ok)' : 'var(--maroon-t)'}">${omr(s.net)}<small>${cur()}</small></span><span class="small mute">بعد الضريبة ${omr(s.vat)} والمشتريات ${omr(s.pur)}${s.exp ? ` والمصاريف ${omr(s.exp)}` : ''}</span></div></div>
  <div class="dgrid"><div class="card pad"><div class="row"><h3 class="sp">${period === 1 ? 'المبيعات حسب الساعة' : 'المبيعات اليومية'}</h3><span class="mute small">${cur()}</span></div><div class="fig" id="chart"></div></div>
  <div class="card pad" style="display:grid;gap:14px;align-content:start"><h3>الأكثر طلباً</h3><div class="bars">${topArr.map(([n, q]) => `<div class="bar"><div class="row"><span class="sp">${esc(n)}</span><b class="num">${q}</b></div><div class="tr"><i style="width:${q / tmax * 100}%"></i></div></div>`).join('') || '<div class="mute">لا توجد مبيعات</div>'}</div></div></div>
  <div class="dgrid" style="margin-top:14px"><div class="card"><div class="pad row"><h3 class="sp">آخر الطلبات</h3><a class="btn sm" href="#orders">كل الطلبات</a></div>${ordersTable(S.orders.slice(-6).reverse())}</div>
  <div style="display:grid;gap:14px;align-content:start"><div class="card pad" style="display:grid;gap:14px;align-content:start"><h3>طرق الدفع</h3><div class="bars">${Object.entries(pay).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bar"><div class="row"><span class="sp">${PAY[k]}</span>${money(v)}</div><div class="tr"><i style="width:${v / payTot * 100}%;background:${k === 'online' ? 'var(--green)' : k === 'cash' ? 'var(--gold)' : 'var(--maroon)'}"></i></div></div>`).join('')}</div>
  <div class="row small mute"><i data-lucide="users"></i> ${S.customers.length} عميل · <i data-lucide="gift"></i> ${S.gifts.filter(g => g.balance > 0).length} هدية فعالة</div></div>
  <div class="card pad" style="display:grid;gap:14px;align-content:start"><div class="row"><h3 class="sp">المبيعات حسب الموظف</h3><a class="btn sm" href="#reports">التفاصيل</a></div><div class="bars">${(() => { const m = txGroups(s.os); const ks = Object.keys(m).sort((a, b) => (a[0] === '~') - (b[0] === '~') || m[b].sales - m[a].sales); const mx = Math.max(...ks.map(k => m[k].sales), 0.001);
    return ks.map(k => `<div class="bar"><div class="row"><span class="sp">${esc(txName(k))}</span>${money(m[k].sales)}</div><div class="tr"><i style="width:${m[k].sales / mx * 100}%;background:${k[0] === '~' ? '#c09038' : 'var(--green)'}"></i></div></div>`).join('') || '<p class="mute small">لا توجد مبيعات</p>'; })()}</div></div></div></div>`;
}
function drawChart() {
  const box = $('#chart'); if (!box) return;
  let pts;
  if (period === 1) { const h = Array(24).fill(0); S.orders.filter(o => valid(o) && dayKey(o.at) === today()).forEach(o => h[new Date(o.at + tzOff()).getUTCHours()] += amt(o)); const h0 = Math.min(6, h.findIndex(v => v > 0) < 0 ? 6 : h.findIndex(v => v > 0)); pts = h.slice(h0).map((v, i) => [String(i + h0), v]); } /* from 6 AM, or earlier when there were sales after midnight */
  else { pts = []; for (let d = period - 1; d >= 0; d--) { const k = daysAgo(d); const x = new Date(k + 'T12:00:00Z'); pts.push([period > 7 ? String(x.getUTCDate()) : x.toLocaleDateString(LOC(), {weekday: 'short', timeZone: 'UTC'}), S.orders.filter(o => valid(o) && dayKey(o.at) === k).reduce((a, o) => a + amt(o), 0)]); } }
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const max = Math.max(...pts.map(p => p[1]), 1); const nice = Math.ceil(max / 10) * 10 || 10;
    const L = 36, B = 24, T = 10, cw = (W - L - 4) / pts.length, bw = Math.max(4, Math.min(34, cw * .62));
    const y = v => T + (H - T - B) * (1 - v / nice);
    let s = `<svg viewBox="0 0 ${W} ${H}">`;
    [0, .5, 1].forEach(f => { const yy = y(nice * f); s += `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${Math.round(nice * f)}</text>`; });
    const skip = W < 520 ? Math.ceil(pts.length / 7) : Math.ceil(pts.length / 15);
    pts.forEach(([lab, v], i) => { const x = L + cw * i + (cw - bw) / 2; const last = i === pts.length - 1; s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${Math.max(0, H - B - y(v))}" rx="${Math.min(6, bw / 3)}" fill="${last ? 'var(--maroon)' : 'var(--green)'}" opacity="${last ? 1 : .85}"><title>${lab}: ${omr(v)}</title></rect>`; if (i % skip === 0 || last) s += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mute)">${lab}</text>`; });
    box.innerHTML = s + '</svg>';
  };
  draw(); window.__ro && window.__ro.disconnect(); window.__ro = new ResizeObserver(draw); window.__ro.observe(box);
}
function ordersTable(list) {
  if (!list.length) return '<div class="empty">لا توجد طلبات</div>';
  return `<div class="scroll"><table class="tbl stack"><thead><tr><th>#</th><th>العميل</th><th>الوقت</th><th>الدفع</th><th>الحالة</th><th class="n">المبلغ</th><th></th></tr></thead><tbody>${list.map(o => `<tr><td><b class="num">${o.no}</b></td><td>${o.name ? esc(o.name) : o.phone ? `<span dir="ltr">${esc(o.phone)}</span>` : 'زبون'}${o.giftFor ? ' <span class="pill m"><i data-lucide="gift"></i> بيع هدية</span>' : o.gift ? ' <span class="pill m"><i data-lucide="gift"></i> مدفوع بهدية</span>' : ''}</td><td class="mute">${fmtDT(o.at)}</td><td>${PAY[o.pay] || ''}</td><td><span class="pill ${o.refunded ? 'm' : STATUS[o.status][1]}">${o.refunded ? 'مسترجع' : STATUS[o.status][0]}</span></td><td class="n">${money(o.total)}</td><td class="n">${o.giftFor && isOwner() && o.status !== 'cancelled' && !giftUsed(S.gifts.find(x => x.code === o.giftFor) || {}) ? `<button class="btn sm" data-act="gift-refund" data-code="${esc(o.giftFor)}"><i data-lucide="undo-2"></i> استرجاع</button>` : ''}<button class="btn sm icon ghost" data-act="inv-print" data-id="${o.id}" aria-label="طباعة"><i data-lucide="printer"></i></button>${can('invedit') && !o.giftFor ? `<button class="btn sm icon ghost" data-act="inv-edit" data-id="${o.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button><button class="btn sm icon ghost" data-act="inv-del" data-id="${o.id}" aria-label="حذف"><i data-lucide="trash-2"></i></button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- edit / delete a sales invoice ---------- */
const findOrder = id => S.orders.find(x => x.id === id) || Object.values(S.rangeCache).flat().find(x => x && x.id === id);
function invForm(id) {
  const o = findOrder(id); if (!o) return;
  let lines = o.items.map(l => ({...l})); let disc = o.disc || 0;
  const calc = () => { const sub = lines.reduce((a, l) => a + l.qty * l.price, 0); const d = Math.min(disc, sub); const after = sub - d; const gu = Math.min(o.giftUse || 0, after); const vr = (S.settings.vat ?? 5) / 100; return {sub: +sub.toFixed(3), disc: +d.toFixed(3), giftUse: +gu.toFixed(3), total: +(after - gu).toFixed(3), vat: +(after - after / (1 + vr)).toFixed(3)}; };
  const body = () => { const t = calc(); return `${sh((['delivered', 'cancelled'].includes(o.status) ? 'تعديل فاتورة ' : 'تعديل الطلب ') + o.no)}<form id="invf" class="sec" novalidate>
  <div class="lines">${lines.map((l, i) => `<div class="line"><div class="sp"><b>${esc(l.name)}</b>${l.opts ? `<div class="mute small">${esc(l.opts)}</div>` : ''}</div><input class="in" style="width:84px" inputmode="decimal" dir="ltr" data-lp="${i}" value="${omr(l.price)}" aria-label="السعر"><span class="qty"><button type="button" class="btn" data-lq="${i}" data-d="1" aria-label="زيادة"><i data-lucide="plus"></i></button><b>${l.qty}</b><button type="button" class="btn" data-lq="${i}" data-d="-1" aria-label="نقص"><i data-lucide="minus"></i></button></span></div>`).join('') || '<div class="empty">لا أصناف</div>'}</div>
  <label class="f">إضافة صنف<select class="in" id="invAdd"><option value="">اختر صنف…</option>${S.products.map(p => `<option value="${p.id}">${esc(p.name)} · ${omr(p.price)}</option>`).join('')}</select></label>
  <div class="grid2"><label class="f">رقم الهاتف<input class="in" name="phone" dir="ltr" inputmode="tel" value="${esc(o.phone || '')}"></label><label class="f">طريقة الدفع<select class="in" name="pay">${['cash', 'card', 'bank', 'online', 'atcar'].filter(k => k !== 'online' || o.pay === 'online' || o.paid).concat(o.pay === 'gift' ? ['gift'] : []).map(k => `<option value="${k}" ${o.pay === k ? 'selected' : ''}>${PAY[k]}</option>`).join('')}</select></label></div>
  <div class="grid2"><label class="f">الخصم (${cur()})<input class="in" name="disc" inputmode="decimal" dir="ltr" value="${omr(disc)}"></label><label class="f">ملاحظة<input class="in" name="note" value="${esc(o.note || '')}"></label></div>
  <div class="tot"><div><span>المجموع</span>${money(t.sub)}</div>${t.disc ? `<div><span>الخصم</span>-${omr(t.disc)}</div>` : ''}${t.giftUse ? `<div><span>مدفوع بهدية</span>-${omr(t.giftUse)}</div>` : ''}<div class="g"><span>الإجمالي</span>${money(t.total)}</div></div>
  <button class="btn pri block"><i data-lucide="check"></i> حفظ التعديل</button></form>`; };
  sheet(body(), el => {
    const keep = () => { const f = $('#invf', el); return {phone: f.phone.value, pay: f.pay.value, note: f.note.value}; };
    const redraw = () => { const k = keep(); el.innerHTML = body(); const f = $('#invf', el); f.phone.value = k.phone; f.pay.value = k.pay; f.note.value = k.note; icons(); bind(); };
    const bind = () => { const f = $('#invf', el);
      f.onclick = e => { const b = e.target.closest('[data-lq]'); if (!b) return; const l = lines[+b.dataset.lq]; l.qty += +b.dataset.d; if (l.qty <= 0) lines.splice(+b.dataset.lq, 1); redraw(); };
      f.onchange = e => { if (e.target.dataset.lp != null) { lines[+e.target.dataset.lp].price = Math.max(0, +e.target.value || 0); redraw(); } else if (e.target.name === 'disc') { disc = Math.max(0, +e.target.value || 0); redraw(); } else if (e.target.id === 'invAdd' && e.target.value) { const p = S.products.find(x => x.id === e.target.value); const sel = defSel(p); const key = p.id + '|' + JSON.stringify(sel); const l = lines.find(x => (x.pid + '|' + JSON.stringify(x.sel || {})) === key); if (l) l.qty++; else lines.push({pid: p.id, name: p.name, opts: optLabel(sel), sel: strip(sel), price: +priceWith(p, sel).toFixed(3), cost: p.cost || 0, qty: 1}); redraw(); } };
      f.onsubmit = async e => { e.preventDefault(); if (!lines.length) return toast('الفاتورة لازم فيها صنف واحد على الأقل'); const k = keep(); const t = calc();
        try { const up = {items: lines, ...t, pay: k.pay, phone: k.phone.trim(), note: k.note.trim(), editedBy: me.name, editedAt: Date.now()}; const back = o.gift && o.giftDone ? r3((o.giftUse || 0) - t.giftUse) : 0;
          /* the order now takes less from the gift card: give the difference back to the card */
          if (back > 0) await F.runTransaction(db, async tx => { const gRef = F.doc(db, 'gifts', o.gift); const g = await tx.get(gRef); if (g.exists()) tx.update(gRef, {balance: r3((+g.data().balance || 0) + back)}); tx.update(F.doc(db, 'orders', id), up); });
          else await F.updateDoc(F.doc(db, 'orders', id), up); audit('تعديل', 'فاتورة #' + o.no, omr(o.total) + ' ← ' + omr(t.total)); ptsFix({...o, id}, t.total + t.giftUse, 'تعديل فاتورة'); S.rangeCache = {}; closeSheet(); toast('تم تعديل الفاتورة'); render(); } catch (er) { fail(er); } };
    };
    bind();
  });
}
/* After handing over an order: quick print / edit / delete for a few seconds. */
function doneToast(o) {
  document.querySelector('.toast.act')?.remove(); const d = document.createElement('div'); d.className = 'toast act';
  d.innerHTML = `<span>تم تسليم الطلب #${o.no}</span><button class="btn sm" data-act="inv-print" data-id="${o.id}"><i data-lucide="printer"></i> طباعة</button>${can('invedit') && !o.giftFor ? `<button class="btn sm icon" data-act="inv-edit" data-id="${o.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button><button class="btn sm icon" data-act="inv-del" data-id="${o.id}" aria-label="حذف"><i data-lucide="trash-2"></i></button>` : ''}<button class="btn sm icon x" data-act="toast-x" aria-label="إغلاق"><i data-lucide="x"></i></button>`;
  document.body.appendChild(d); icons();
}
/* Prints an 80 mm receipt for one invoice. */
function printInv(id) {
  const o = findOrder(id); if (!o) return; const st = S.settings;
  /* The receipt follows the app's language: English when the app is in English. */
  const en = LANG === 'en'; const L = (ar, e) => en ? e : ar; const T = x => en ? tr(String(x ?? '')) : String(x ?? '');
  const iname = l => en ? (S.products.find(p => p.id === l.pid)?.nameEn || tr(l.name)) : l.name;
  const car = [o.car?.color, o.car?.type, o.car?.plate].filter(Boolean).map(T).join(' ');
  const ot = otypeOf(o); const otName = ot ? (en ? {car: 'Car', table: 'Table', delivery: 'Delivery'}[ot] || T(OSHORT[ot]) : OSHORT[ot]) : '';
  const body = `<div class="rcp"><img src="${LOGO()}" alt=""><div class="c">${esc(st.name || 'Local Cafe')}</div>${st.vatNo ? `<div class="c small">${L('الرقم الضريبي', 'VAT No.')}: ${esc(st.vatNo)}</div>` : ''}<div class="c"><b>${L('فاتورة ضريبية مبسطة', 'Simplified Tax Invoice')}</b></div>
  <div class="rr"><span>${L('رقم الفاتورة', 'Invoice No.')}</span><b>${o.no}</b></div><div class="rr"><span>${L('التاريخ', 'Date')}</span><span dir="ltr">${new Date(o.at).toLocaleString('en-GB', {dateStyle: 'short', timeStyle: 'short', timeZone: TZ})}</span></div>${o.phone ? `<div class="rr"><span>${L('العميل', 'Customer')}</span><span dir="ltr">${esc(o.phone)}</span></div>` : ''}${ot ? `<div class="rr"><span>${L('نوع الطلب', 'Order type')}</span><b>${esc(otName)}${ot === 'table' && o.table ? L(' رقم ', ' No. ') + esc(o.table) : ''}</b></div>` : ''}${car && ot !== 'table' ? `<div class="rr"><span>${L('السيارة', 'Car')}</span><span>${esc(car)}</span></div>` : ''}${o.addr ? `<div class="rr"><span>${L('العنوان', 'Address')}</span><span>${esc(o.addr)}</span></div>` : ''}
  <hr>${o.items.map(l => `<div class="rr"><span>${l.qty}× ${esc(iname(l))}${l.opts ? `<small> (${esc(T(l.opts))})</small>` : ''}</span><span>${omr(l.qty * l.price)}</span></div>`).join('')}<hr>
  <div class="rr"><span>${L('المجموع', 'Subtotal')}</span><span>${omr(o.sub)}</span></div>${o.disc ? `<div class="rr"><span>${L('الخصم', 'Discount')}${o.coupon ? ' ' + esc(o.coupon) : ''}</span><span>-${omr(o.disc)}</span></div>` : ''}${o.giftUse ? `<div class="rr"><span>${L('رصيد هدية', 'Gift card')}</span><span>-${omr(o.giftUse)}</span></div>` : ''}
  <div class="rr"><span>${L(`منها ضريبة ${esc(st.vat)}%`, `Incl. VAT ${esc(st.vat)}%`)}</span><span>${omr(o.vat)}</span></div><div class="rr big"><span>${L('الإجمالي', 'Total')}</span><b>${omr(o.total)} ${en ? (cur() === 'ر.ع' ? 'OMR' : T(cur())) : cur()}</b></div><div class="rr"><span>${L('طريقة الدفع', 'Payment')}</span><span>${esc(T(PAY[o.pay] || ''))}</span></div>${o.status === 'cancelled' ? `<div class="c"><b>${L('ملغية', 'CANCELLED')}</b></div>` : ''}
  <hr><div class="c">${L('شكراً لزيارتكم ☕', 'Thank you for your visit ☕')}</div></div>`;
  /* Print from a hidden frame that holds only this receipt, so the page behind is never printed. */
  $('#printFrame')?.remove(); const f = document.createElement('iframe'); f.id = 'printFrame'; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0;visibility:hidden'; document.body.appendChild(f);
  const css = `@page{margin:4mm}body{margin:0;direction:${LANG === 'en' ? 'ltr' : 'rtl'};font:12px/1.5 "IBM Plex Sans Arabic",Tahoma,sans-serif;color:#000;background:#fff}.rcp{width:72mm;margin:0 auto}.rcp img{display:block;width:44mm;margin:0 auto 4px}.c{text-align:center}.small,small{font-size:10px}.rr{display:flex;justify-content:space-between;gap:8px}.rr.big{font-size:15px;margin:4px 0}hr{border:0;border-top:1px dashed #000;margin:6px 0}`;
  const d = f.contentDocument; d.open(); d.write(`<!doctype html><html lang="${LANG === 'en' ? 'en' : 'ar'}" dir="${LANG === 'en' ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><base href="${location.href.split('#')[0].replace(/[^/]*$/, '')}"><title>${LANG === 'en' ? 'Invoice' : 'فاتورة'} ${o.no}</title><style>${css}</style></head><body>${body}</body></html>`); d.close();
  const go2 = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('تعذّرت الطباعة'); } };
  const im = d.querySelector('img'); im && !im.complete ? (im.onload = im.onerror = go2) : setTimeout(go2, 60);
}
function invDel(id) {
  const o = findOrder(id); if (!o) return;
  sheet(`${sh('حذف فاتورة ' + o.no)}<div class="sec"><p style="margin:0">متأكد تبي تحذف الفاتورة رقم <b>${o.no}</b> بمبلغ <b>${omr(o.total)} ${cur()}</b>؟ الحذف نهائي وما يمكن التراجع عنه.</p><div class="row"><button class="btn sp" data-close>إلغاء</button><button class="btn acc sp" id="invDelOk"><i data-lucide="trash-2"></i> نعم، احذف</button></div></div>`, el => {
    $('#invDelOk', el).onclick = async () => { try { if (o.gift && o.giftUse && o.giftDone) await F.runTransaction(db, async tx => { const gRef = F.doc(db, 'gifts', o.gift); const g = await tx.get(gRef); if (g.exists()) tx.update(gRef, {balance: +((+g.data().balance || 0) + o.giftUse).toFixed(3)}); tx.delete(F.doc(db, 'orders', id)); }); else await F.deleteDoc(F.doc(db, 'orders', id)); audit('حذف', 'فاتورة #' + o.no, omr(o.total) + (o.giftDone ? ' · رجع ' + omr(o.giftUse) + ' لبطاقة الهدية ' + o.gift : '')); ptsFix({...o, id}, null, 'حذف فاتورة'); S.rangeCache = {}; closeSheet(); toast('تم حذف الفاتورة'); render(); } catch (er) { fail(er); } };
  });
}

/* ---------- orders board ---------- */
/* Staff mark items sold out for today with one tap. */
function soldOutSheet() {
  if (!can('orders') && !can('products')) return;
  const body = () => `${sh('نفد اليوم')}<div class="sec"><p class="mute small" style="margin:0">اضغط على الصنف اللي خلص، وما يقدر أحد يطلبه لين بكرة. اضغط مرة ثانية إذا رجع.</p><div class="sold">${S.cats.map(c => { const ps = S.products.filter(p => p.cat === c.id && p.active !== false); return ps.length ? `<h4>${esc(c.name)}</h4>${ps.map(p => `<button type="button" class="soldb ${isOut(p) ? 'on' : ''}" data-so="${p.id}"><span class="sp">${esc(p.name)}</span><b>${isOut(p) ? 'نفد اليوم' : 'متوفر'}</b></button>`).join('')}` : ''; }).join('')}</div></div>`;
  sheet(body(), el => el.addEventListener('click', async e => { const b = e.target.closest('[data-so]'); if (!b) return; const p = S.products.find(x => x.id === b.dataset.so); if (!p) return;
    const v = isOut(p) ? '' : omToday(); b.disabled = true;
    try { await F.updateDoc(F.doc(db, 'products', p.id), {soldOut: v}); p.soldOut = v; audit('تعديل', 'صنف ' + p.name, v ? 'نفد اليوم' : 'رجع متوفر'); $('.sec', el).outerHTML = body().slice(body().indexOf('<div class="sec">')); } catch (er) { fail(er); } }));
}
function vOrders() {
  const act = S.orders.filter(o => !o.giftFor && !waitPay(o) && ['new', 'preparing', 'ready'].includes(o.status)).sort((a, b) => (b.paidAt || b.at) - (a.paidAt || a.at)); /* newest first */
  const done = S.orders.filter(o => !o.giftFor && ['delivered', 'cancelled'].includes(o.status) && dayKey(o.at) === today()).sort((a, b) => b.at - a.at); /* today's only, empties at the café's midnight; all of them stay in فواتير المبيعات */
  const list = ordFilter === 'active' ? act : done;
  const pg = pendingGifts().length;
  const stop = S.qr.off ? `<div class="stopbox" style="margin-bottom:14px"><i data-lucide="alert-triangle"></i><div><b>الطلب من الباركود موقوف</b><p data-notr dir="auto">${esc(S.qr.why)}</p></div>${can('qr') ? '<button type="button" class="btn sm" data-act="qr-open">تغيير</button>' : ''}</div>` : '';
  return PH('الطلبات', 'التنبيه الصوتي يعمل دائماً، أي طلب جديد يرن مباشرة',
    `<div class="row">${pg && can('gifts') ? `<a class="btn" href="#gifts"><i data-lucide="gift"></i> هدايا بانتظار التفعيل (${pg})</a>` : ''}${can('pos') ? '<a class="btn pri" href="#pos"><i data-lucide="plus"></i> طلب من الكاشير</a>' : ''}</div>`) + stop +
  (() => { const rp = S.orders.filter(o => o.refundPending); return rp.length ? `<div class="card pad" style="border:1.5px solid #b3121f;margin-bottom:14px;display:grid;gap:8px"><b style="color:#b3121f"><i data-lucide="alert-triangle"></i> طلبات ملغية مدفوعة أونلاين، لازم ترجع مبلغها يدوياً من لوحة أموال باي</b>${rp.map(o => `<div class="row"><span class="sp">#${o.no} · ${esc(o.phone || '')} · <b class="num">${omr(o.payAmount || o.total)} ${cur()}</b>${o.refundError ? `<div class="small mute" dir="ltr" style="text-align:start">${esc(o.refundError)}</div>` : ''}</span>${isOwner() ? `<button class="btn" data-act="refund-done" data-id="${o.id}"><i data-lucide="check"></i> تم الإرجاع</button>` : ''}</div>`).join('')}</div>` : ''; })() +
  `<div class="row" style="margin-bottom:14px"><div class="seg" id="ordSeg"><button class="${ordFilter === 'active' ? 'on' : ''}" data-of="active">النشطة (${act.length})</button><button class="${ordFilter === 'done' ? 'on' : ''}" data-of="done">المنتهية اليوم (${done.length})</button></div></div>
  ${list.length ? `<div class="board ob">${list.map(orderCard).join('')}</div>` : `<div class="card empty"><i data-lucide="coffee"></i><div>${ordFilter === 'active' ? 'لا توجد طلبات نشطة. أول ما يطلب أحد بيرن الجهاز.' : 'لا توجد طلبات منتهية اليوم. طلبات الأيام السابقة في فواتير المبيعات.'}</div></div>`}`;
}
function expected(o) {
  let sub = 0;
  for (const l of o.items || []) { const p = S.products.find(x => x.id === l.pid); if (!p) return S.products.length ? -1 : null; /* unknown item: flag it */ if (!Number.isInteger(+l.qty) || +l.qty < 1 || +l.qty > 99) return -1; /* 0.5 or -2 cups: flag it */ const sel = defSel(p); Object.assign(sel, l.sel || {}); sub += priceWith(p, sel) * l.qty; }
  return sub;
}
/* The name and options are what the barista reads, the item id and choices are what sets the price: they must say the same thing
   (a changed phone could send water's id and price under the name «لاتيه»). */
const labelSet = t => String(t || '').split(' · ').sort().join(' · ');
const oddLine = l => { const p = S.products.find(x => x.id === l.pid); if (!p) return false; /* unknown items are flagged by expected() */
  return p.name !== l.name || labelSet(l.opts) !== labelSet(optLabel(l.sel)) || Object.entries(l.sel).some(([k, v]) => OPT[k] && (OPT[k].own !== p.id || (Array.isArray(v) && (!OPT[k].multi || new Set(v.map(Number)).size !== v.length)))); };
function orderCard(o) {
  const ex = o.source === 'qr' && !o.giftFor ? expected(o) : null;
  /* A customer's phone works out the prices; check them here: item prices, and total = items − discount − gift. */
  const bad = o.source === 'qr' && !o.giftFor && ((ex != null && Math.abs(ex - o.sub) > 0.01) || Math.abs((+o.sub || 0) - (+o.disc || 0) - (+o.giftUse || 0) - (+o.total || 0)) > 0.01 || ((+o.disc || 0) > 0.0005 && !o.coupon));
  const odd = o.source === 'qr' && !o.giftFor && trackLive(o) && o.items.some(oddLine);
  const col = (CAR_COLORS.find(c => c[0] === o.car?.color) || [, 'transparent'])[1];
  const next = {new: ['preparing', 'ابدأ التحضير', 'coffee'], preparing: ['ready', 'جاهز، في الطريق', 'car'], ready: ['delivered', 'تم التسليم', 'check']}[o.status];
  const msg = o.status === 'new' ? fill(S.settings.msgNew, o) : fill(S.settings.msgReady, o);
  const gban = o.giftFor ? `<div class="giftban"><i data-lucide="gift"></i><span class="sp"><b>بيع بطاقة هدية</b><small>${o.paid ? 'تم الدفع والتفعيل' : o.pay === 'bank' ? 'تأكد من إيصال التحويل ثم فعّل الهدية. ما يحتاج تحضير' : o.pay === 'online' ? 'دفع أونلاين: تأكد من الدفع ثم فعّل الهدية' : 'استلم المبلغ وفعّل الهدية. ما يحتاج تحضير'}</small></span></div>`
    : o.gift ? `<div class="giftban"><i data-lucide="gift"></i><span class="sp"><b>طلب هدية · مدفوع ✓</b><small>مدفوع من بطاقة الهدية ${esc(o.gift)}${o.giftUse ? ` (${omr(o.giftUse)} ${cur()})` : ''}. حضّره عادي، وما تستلم من الزبون${o.total > 0 ? ` إلا ${omr(o.total)} ${cur()}` : ' شي'}</small></span></div>` : '';
  const late = isLate(o);
  return `<article class="card ord ${o.status}${o.giftFor || o.gift ? ' isgift' : ''}${late ? ' late' : ''}"><div class="row"><span class="no num">#${o.no}</span>${otypeOf(o) ? `<span class="pill g ot-${otypeOf(o)}"><i data-lucide="${OTYPE[otypeOf(o)][1]}"></i> ${OSHORT[otypeOf(o)]}${otypeOf(o) === 'table' && o.table ? ' ' + esc(o.table) : ''}</span>` : ''}${o.giftFor || o.gift ? '<span class="pill m"><i data-lucide="gift"></i> هدية</span>' : ''}${o.edited && o.status === 'new' ? '<span class="pill w"><i data-lucide="pencil"></i> معدّل</span>' : ''}${o.arrived && ['new', 'preparing', 'ready'].includes(o.status) ? `<span class="pill arrived"><i data-lucide="map-pin"></i> وصل ${fmtTime(o.arrived)}</span>` : ''}${!o.arrived && o.eta && otypeOf(o) === 'car' && ['new', 'preparing', 'ready'].includes(o.status) ? etaPill(o.eta) : ''}<span class="sp"></span>${late ? `<span class="pill late"><i data-lucide="clock"></i> متأخر ${Math.floor((Date.now() - o.at) / 60000)} د</span>` : ''}<span class="pill ${STATUS[o.status][1]}">${STATUS[o.status][0]}</span></div><div class="ordtime mute small" title="${esc(fmtDT(o.at))}"><i data-lucide="clock"></i> ${fmtTime(o.at)} · ${ago(o.at)}</div>
  ${o.giftFor && !o.car?.type && !o.car?.plate ? '' : otypeOf(o) === 'table' ? `<div class="car otbox"><i data-lucide="armchair"></i><b class="sp">طاولة رقم ${esc(o.table || '?')}</b></div>` : otypeOf(o) === 'delivery' ? `<div class="car otbox"><i data-lucide="bike"></i><div class="sp"><b>توصيل خارجي</b><div class="small">${esc(o.addr || '')}</div></div>${o.loc ? `<a class="btn sm" href="https://maps.google.com/?q=${esc(o.loc)}" target="_blank" rel="noopener"><i data-lucide="map-pin"></i> الخريطة</a>` : ''}</div>` : o.car?.type || o.car?.plate ? `<div class="car"><span class="cdot" style="background:${col}"></span><div class="sp"><b>${esc([o.car.color, o.car.type].filter(Boolean).join(' '))}</b></div>${o.car.plate ? `<span class="plate">${esc(o.car.plate)}</span>` : ''}</div>` : '<div class="car"><i data-lucide="store"></i><b class="sp">استلام من الكاونتر</b></div>'}
  ${gban}${o.payIssue && !o.paid ? `<div class="pill" style="white-space:normal;background:#fde8e6;color:#b42318"><i data-lucide="triangle-alert"></i> ${esc(o.payIssue)}</div>` : ''}${bad && !o.giftFor ? `<div class="pill m" style="white-space:normal"><i data-lucide="triangle-alert"></i> انتبه: سعر الطلب (${omr(o.sub)}) لا يطابق المنيو (${omr(ex)}). تأكد قبل التحصيل.</div>` : ''}${odd ? `<div class="pill m" style="white-space:normal"><i data-lucide="triangle-alert"></i> انتبه: اسم الصنف أو خياراته ما يطابق المنيو. تأكد من الزبون قبل التحضير.</div>` : ''}
  <ul>${o.items.map(l => `<li><b>${l.qty}×</b><span>${esc(l.name)}${l.opts ? ` <small class="mute">${esc(l.opts)}</small>` : ''}</span></li>`).join('')}</ul>${o.note ? `<div class="pill w" style="white-space:normal">${esc(o.note)}</div>` : ''}
  <div class="row small mute"><i data-lucide="user"></i>${o.name ? esc(o.name) + ' ' : o.phone ? '' : 'زبون'}${o.phone ? `<span dir="ltr">${esc(o.phone)}</span>` : ''}<span class="sp"></span>${(o.paid || (o.pay === 'gift' && !(o.total > 0))) && !o.gift ? '<span class="pill ok" style="font-size:12px"><i data-lucide="check"></i> مدفوع</span> ' : needPay(o) ? '<span class="pill" style="font-size:12px;background:#fde8e6;color:#b42318">غير مدفوع</span> ' : ''}${PAY[o.pay]} · ${money(o.total)}</div>${needPay(o) && o.status !== 'cancelled' ? `<button class="btn block" data-act="got-pay" data-id="${o.id}"><i data-lucide="${PAY_IC[o.pay] || 'banknote'}"></i> ${o.pay === 'bank' ? 'تأكدت من التحويل' : 'استلمت المبلغ'} ${money(o.total)}</button>` : ''}${o.receipt || o.rcpt ? `<button class="btn block" data-act="receipt" data-id="${o.id}"><i data-lucide="receipt"></i> إيصال التحويل</button>` : ''}
  ${o.giftFor && !o.paid && o.status !== 'cancelled' ? `<button class="btn acc block" data-act="gift-activate" data-oid="${o.id}"><i data-lucide="gift"></i> استلمت ${omr(o.total)} ${cur()}، فعّل الهدية</button>` : ''}
  ${(next && !(o.giftFor && !o.paid)) || (o.phone && !['delivered', 'cancelled'].includes(o.status)) ? `<div class="ordact">${next && !(o.giftFor && !o.paid) ? `<button class="btn pri" data-st="${o.id}" data-to="${next[0]}"><i data-lucide="${next[2]}"></i> ${next[1]}</button>` : ''}${o.phone && !['delivered', 'cancelled'].includes(o.status) ? `<a class="btn wa" href="${esc(waLink(o.phone, msg))}" target="_blank" rel="noopener" aria-label="واتساب"><i data-lucide="message-circle"></i> واتساب</a>` : ''}</div>` : ''}
  <div class="ordtools">${o.status !== 'cancelled' ? `<button class="btn icon ghost" data-act="inv-print" data-id="${o.id}" aria-label="طباعة" title="طباعة"><i data-lucide="printer"></i></button>` : ''}${can('invedit') && !o.giftFor ? `<button class="btn icon ghost" data-act="inv-edit" data-id="${o.id}" aria-label="تعديل" title="تعديل"><i data-lucide="pencil"></i></button><button class="btn icon ghost" data-act="inv-del" data-id="${o.id}" aria-label="حذف" title="حذف"><i data-lucide="trash-2"></i></button>` : ''}${o.giftFor && isOwner() ? `${o.status !== 'cancelled' ? `<button class="btn icon ghost" data-act="gift-edit" data-code="${esc(o.giftFor)}" aria-label="تعديل" title="تعديل"><i data-lucide="pencil"></i></button>` : ''}<button class="btn icon ghost" data-act="gift-del" data-code="${esc(o.giftFor)}" aria-label="حذف" title="حذف"><i data-lucide="trash-2"></i></button>` : ''}</div></article>`;
}

/* ---------- sales & daily close ---------- */
let salesDay = today();
/* Orders between two days (inclusive). The last 35 days are live; older ranges are fetched once. */
const RECENT = () => dayStart(today()) - 35 * 864e5;
function rangeOrders(from, to) {
  const a = from ? dayStart(from) : 0, end = dayStart(to || today()) + 864e5, cut = RECENT();
  const live = S.orders.filter(o => o.at >= Math.max(a, cut) && o.at < end); if (a >= cut) return live;
  const b = Math.min(end, cut); /* only the old part is fetched and kept; the last 35 days always come from the live list */
  const k = a + '|' + b; if (!(k in S.rangeCache)) { S.rangeCache[k] = null; F.getDocs(F.query(F.collection(db, 'orders'), F.where('at', '>=', a), F.where('at', '<', b))).then(sn => { S.rangeCache[k] = orderDocs(sn); render(); }).catch(e => { delete S.rangeCache[k]; fail(e); }); }
  return S.rangeCache[k] && S.rangeCache[k].concat(live);
}
const monthStart = () => today().slice(0, 8) + '01';
const daysAgo = n => dayKey(Date.now() - n * 864e5);
const inv = {preset: '30', from: daysAgo(29), to: today(), q: '', page: 1};
const RANGES = [['today', 'اليوم', () => [today(), today()]], ['7', '7 أيام', () => [daysAgo(6), today()]], ['month', 'هذا الشهر', () => [monthStart(), today()]], ['30', '30 يوم', () => [daysAgo(29), today()]], ['all', 'الكل', () => ['', today()]]];
const rangeBar = (st, id) => `<div class="row rbar" id="${id}" style="gap:8px;margin-bottom:14px"><div class="seg">${RANGES.map(([k, n]) => `<button type="button" class="${st.preset === k ? 'on' : ''}" data-rk="${k}">${n}</button>`).join('')}</div><label class="row" style="gap:6px"><span class="small mute">من</span><input type="date" class="in" data-rf="from" value="${st.from}" max="${today()}" style="width:auto"></label><label class="row" style="gap:6px"><span class="small mute">إلى</span><input type="date" class="in" data-rf="to" value="${st.to}" max="${today()}" style="width:auto"></label></div>`;
function bindRange(id, st, cb = render) { const bar = $('#' + id); if (!bar) return;
  bar.onclick = e => { const b = e.target.closest('[data-rk]'); if (!b) return; const [f, t] = RANGES.find(x => x[0] === b.dataset.rk)[2](); Object.assign(st, {preset: b.dataset.rk, from: f, to: t, page: 1}); cb(); };
  bar.onchange = e => { const k = e.target.dataset.rf; if (!k) return; st[k] = e.target.value || (k === 'to' ? today() : ''); st.preset = ''; st.page = 1; cb(); }; }
function vSales() {
  const got = rangeOrders(inv.from, inv.to); if (got === null) return PH('فواتير المبيعات') + rangeBar(inv, 'invR') + '<div class="card empty">جاري تحميل الفواتير…</div>';
  const qq = inv.q.trim(); const os = got.filter(o => !waitPay(o)).filter(o => !qq || String(o.no) === qq.replace('#', '') || (o.phone || '').includes(qq) || (o.name || '').includes(qq)).sort((a, b) => b.at - a.at);
  const shown = os.slice(0, inv.page * 100);
  const v = os.filter(valid); const by = k => v.filter(o => o.pay === k).reduce((a, o) => a + o.total, 0);
  const total = v.reduce((a, o) => a + amt(o), 0), vat = v.reduce((a, o) => a + o.vat, 0), disc = v.reduce((a, o) => a + o.disc, 0);
  const closed = S.closes.find(c => c.date === today()); const gr = v.filter(o => o.giftUse > 0); const gsum = gr.reduce((a, o) => a + o.giftUse, 0);
  const gb = os.filter(o => o.giftFor && o.paid && o.status !== 'cancelled'); const gbsum = gb.reduce((a, o) => a + o.total, 0);
  return PH('فواتير المبيعات', 'كل الفواتير، ابحث برقم الفاتورة أو رقم الهاتف', `<div class="row"><button class="btn" data-act="csv"><i data-lucide="download"></i> تصدير</button>${closed ? `<span class="pill ok"><i data-lucide="lock"></i> اليوم مُقفل</span>` : ''}<button class="btn acc" data-act="close-day"><i data-lucide="lock"></i> إقفال يوم</button></div>`) + rangeBar(inv, 'invR') +
  `<div class="row" style="margin:-4px 0 14px"><input class="in" id="invQ" type="search" placeholder="رقم الفاتورة أو رقم الهاتف" value="${esc(inv.q)}" style="max-width:340px"></div>` +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="wallet"></i> إجمالي المبيعات</span><span class="v">${omr(total)}<small>${cur()}</small></span><span class="small" style="color:#dbeaf6">${v.length} فاتورة</span></div>
  <div class="card kpi"><span class="l"><i data-lucide="credit-card"></i> أونلاين</span><span class="v">${omr(by('online'))}<small>${cur()}</small></span></div>
  <div class="card kpi"><span class="l"><i data-lucide="banknote"></i> طرق الدفع</span><div class="pays"><span>نقدي<b class="num">${omr(by('cash'))}</b></span><span>شبكة<b class="num">${omr(by('card'))}</b></span>${by('bank') ? `<span>تحويل بنكي<b class="num">${omr(by('bank'))}</b></span>` : ''}<span>عند الاستلام<b class="num">${omr(by('atcar'))}</b></span></div></div>
  <div class="card kpi"><span class="l"><i data-lucide="percent"></i> الضريبة ${esc(S.settings.vat)}%</span><span class="v">${omr(vat)}<small>${cur()}</small></span><span class="small mute">خصومات ${omr(disc)}</span></div>
  <a class="card kpi" href="#gifts" style="text-decoration:none;color:inherit"><span class="l"><i data-lucide="gift"></i> مدفوع بالهدايا (ضمن الإجمالي)</span><span class="v">${omr(gsum)}<small>${cur()}</small></span><span class="small mute">${gr.length} هدية مستلمة${gb.length ? ` · بيع بطاقات ${omr(gbsum)} ${cur()} في قسم الهدايا` : ''}</span></a></div>
  <div class="card">${ordersTable(shown)}${os.length > shown.length ? `<div class="pad" style="text-align:center"><button class="btn" data-act="inv-more">عرض المزيد (${os.length - shown.length})</button></div>` : ''}</div>
  ${S.closes.length ? `<div class="card" style="margin-top:14px"><div class="pad"><h3>سجل الإقفال اليومي</h3></div><div class="scroll"><table class="tbl stack"><thead><tr><th>اليوم</th><th>بواسطة</th><th class="n">الطلبات</th><th class="n">نقدي</th><th class="n">شبكة</th><th class="n">أونلاين</th><th class="n">الإجمالي</th></tr></thead><tbody>${S.closes.slice().reverse().map(c => `<tr><td>${esc(c.date)}</td><td>${esc(c.by)}</td><td class="n">${c.count}</td><td class="n">${omr(c.cash)}</td><td class="n">${omr(c.card)}</td><td class="n">${omr(c.online)}</td><td class="n"><b>${omr(c.total)}</b></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}
function closeDay() {
  const all = rangeOrders(salesDay, salesDay);
  if (!all) { sheet(`${sh('إقفال يوم ' + esc(salesDay))}<div class="sec" id="closeWait"><div class="empty">جاري تحميل الفواتير…</div></div>`); setTimeout(() => { if ($('#closeWait')) closeDay(); }, 1000); return; } /* never close a day before its invoices arrive */
  const v = all.filter(valid); const by = k => r3(v.filter(o => o.pay === k).reduce((a, o) => a + o.total, 0));
  const gbo = all.filter(o => o.giftFor && o.paid && o.status !== 'cancelled'); const gb = gbo.reduce((a, o) => a + o.total, 0);
  const gbCash = gbo.filter(o => o.pay === 'cash' || o.pay === 'atcar').reduce((a, o) => a + o.total, 0), gbBank = r3(gb - gbCash); /* gift cards paid by transfer or online go to the bank, not the drawer */
  const unp = v.filter(needPay);
  const c = {date: salesDay, by: me.name, at: Date.now(), count: v.length, cash: by('cash'), card: by('card'), bank: by('bank'), online: by('online'), atcar: by('atcar'), gift: r3(v.reduce((a, o) => a + (o.giftUse || 0), 0)), giftCards: r3(gb), gbCash: r3(gbCash), gbBank, total: r3(v.reduce((a, o) => a + amt(o), 0))};
  sheet(`${sh('إقفال يوم ' + esc(salesDay))}<div class="sec"><label class="f">اليوم<input type="date" class="in" id="closeDayD" value="${salesDay}" max="${today()}"></label>${S.closes.find(x => x.date === salesDay) ? '<div class="pill w" style="white-space:normal"><i data-lucide="lock"></i> هذا اليوم مُقفل من قبل، الإقفال من جديد يحدّث الأرقام</div>' : ''}<div class="tot"><div><span>عدد الطلبات</span><b>${c.count}</b></div><div><span>نقدي (يجب أن يكون في الدرج)</span>${money(c.cash)}</div><div><span>شبكة</span>${money(c.card)}</div>${c.bank ? `<div><span>تحويل بنكي</span>${money(c.bank)}</div>` : ''}<div><span>أونلاين</span>${money(c.online)}</div><div><span>عند الاستلام</span>${money(c.atcar)}</div><div><span>مدفوع بالهدايا</span>${money(c.gift)}</div><div class="g"><span>الإجمالي</span>${money(c.total)}</div>${c.giftCards ? `<div><span>+ مبالغ بطاقات هدايا مستلمة (في قسم الهدايا)</span>${money(c.giftCards)}</div>` : ''}</div>${unp.length ? `<div class="pill" style="white-space:normal;background:#fde8e6;color:#b42318"><i data-lucide="triangle-alert"></i> فيه ${unp.length} طلب «غير مدفوع» بعد بمبلغ ${omr(unp.reduce((a, o) => a + o.total, 0))} ${cur()}. تأكد منها قبل الإقفال</div>` : ''}
  <label class="f">النقد الفعلي في الدرج<input class="in" id="cashCount" inputmode="decimal" value="${omr(c.cash)}" dir="ltr"></label>
  ${S.accounts.length ? `<div class="grid2"><label class="f">النقد يروح إلى<select class="in" id="cashAcc">${accOpts('cash')}</select></label><label class="f">الشبكة والتحويل والأونلاين تروح إلى<select class="in" id="bankAcc">${accOpts('bank')}</select></label></div>` : ''}<button class="btn acc block" id="doClose"><i data-lucide="lock"></i> تأكيد الإقفال</button></div>`, el => {
    $('#closeDayD', el).onchange = e => { salesDay = e.target.value || today(); closeDay(); };
    $('#doClose', el).onclick = () => { c.counted = +$('#cashCount', el).value || 0; c.diff = r3(c.counted - c.cash); put('closes', c.date, c);
      const ca = $('#cashAcc', el)?.value, ba = $('#bankAcc', el)?.value, at = Date.now();
      const had = k => S.txns.some(t => t.id === 'close-' + c.date + k); /* closing again with zero must also correct the earlier movement */
      if (ca && (c.counted + gbCash || had('-cash'))) put('txns', 'close-' + c.date + '-cash', {at, acc: ca, amount: +(c.counted + gbCash).toFixed(3), kind: 'close', note: `إقفال يوم ${c.date} (نقدي${gbCash ? ' + بطاقات هدايا' : ''})`, by: me.name});
      if (ba && (c.card + c.bank + c.online + gbBank || had('-bank'))) put('txns', 'close-' + c.date + '-bank', {at, acc: ba, amount: +(c.card + c.bank + c.online + gbBank).toFixed(3), kind: 'close', note: `إقفال يوم ${c.date} (شبكة وتحويل وأونلاين${gbBank ? ' + بطاقات هدايا' : ''})`, by: me.name}); closeSheet(); toast(c.diff ? `تم الإقفال · فرق النقد ${omr(c.diff)}` : 'تم إقفال اليوم'); render(); };
  });
}
/* ---------- reports ---------- */
const rp = {preset: 'month', from: monthStart(), to: today(), type: 'summary', page: 1};
const REP = [['summary', 'ملخص المبيعات', 'chart-column', 'الملخص'], ['daily', 'المبيعات اليومية', 'calendar-days', 'اليومية'], ['items', 'الأصناف', 'coffee'], ['purchases', 'المشتريات', 'package'], ['pl', 'الأرباح والخسائر', 'trending-up', 'الأرباح'], ['vat', 'الضريبة', 'percent'], ['accounts', 'الخزائن والبنوك', 'landmark', 'الخزائن'], ['gifts', 'الهدايا', 'gift'], ['points', 'نقاط الولاء', 'star', 'النقاط'], ['customers', 'العملاء', 'users'], ['staff', 'معاملات الموظفين', 'clipboard-list', 'الموظفين'], ['check', 'المطابقة', 'shield-check']];
const r3 = n => +(+n || 0).toFixed(3); const eq = (a, b) => Math.abs(r3(a) - r3(b)) < 0.0015;
const inSpan = (at, from, to) => { const a = from ? dayStart(from) : 0, b = dayStart(to || today()) + 864e5; return at >= a && at < b; };
const vatOf = (amount, incl) => incl ? r3(amount - amount / (1 + (S.settings.vat ?? 5) / 100)) : 0;
let repRows = [], repFoot = false; /* the table shown, for the Excel export */
const tbl = (head, rows, foot) => { repFoot = !!foot; repRows = [head, ...rows.map(r => r.map(c => typeof c === 'object' && c ? c.t : c))].concat(foot ? [foot.map(c => typeof c === 'object' && c ? c.t : c)] : []);
  const cell = (c, i) => { const v = typeof c === 'object' && c ? c.h : (typeof c === 'number' ? omr(c) : esc(c ?? '')); return `<td class="${i ? 'n' : ''}">${v}</td>`; };
  return `<div class="scroll"><table class="tbl stack rep"><thead><tr>${head.map((h, i) => `<th class="${i ? 'n' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('') || `<tr><td class="mute" colspan="${head.length}">لا توجد بيانات في هذه الفترة</td></tr>`}</tbody>${foot ? `<tfoot><tr>${foot.map((c, i) => `<th class="${i ? 'n' : ''}">${typeof c === 'number' ? omr(c) : esc(c ?? '')}</th>`).join('')}</tr></tfoot>` : ''}</table></div>`; };
const krow = items => `<div class="kpis">${items.map(([l, v, sub, hi]) => `<div class="card kpi${hi ? ' hi' : ''}"><span class="l">${l}</span><span class="v">${typeof v === 'number' ? omr(v) + '<small>' + cur() + '</small>' : v}</span>${sub ? `<span class="small ${hi ? '' : 'mute'}" ${hi ? 'style="color:#dbeaf6"' : ''}>${sub}</span>` : ''}</div>`).join('')}</div>`;
function salesStats(os) {
  const v = os.filter(valid), cx = os.filter(o => o.status === 'cancelled' && !o.giftFor);
  const st = {n: v.length, gross: 0, disc: 0, net: 0, gift: 0, vat: 0, cost: 0, cancelled: cx.length, cancelledV: r3(cx.reduce((a, o) => a + amt(o), 0)), pay: {}};
  v.forEach(o => { st.gross += o.sub; st.disc += o.disc; st.net += amt(o); st.gift += o.giftUse || 0; st.vat += o.vat; st.pay[o.pay] = (st.pay[o.pay] || 0) + o.total; (o.items || []).forEach(l => st.cost += (l.cost || 0) * l.qty); });
  ['gross', 'disc', 'net', 'gift', 'vat', 'cost'].forEach(k => st[k] = r3(st[k])); st.exVat = r3(st.net - st.vat); return st;
}
/* Employee transactions: whose hands each sale went through. A cashier order belongs to the cashier who entered it (staffId);
   a customer order to whoever tapped «استلمت المبلغ» or delivered it unpaid (paidById, or paidBy name on older orders); orders paid online belong to no one. */
const TX_ON = '~online', TX_NA = '~none';
function txOwner(o) { if (o.staffId) return [o.staffId, 0]; if (o.paidById) return [o.paidById, 1];
  if (o.paidBy) { const e = S.employees.find(x => x.name === o.paidBy); if (e) return [e.id, 1]; }
  return [o.pay === 'online' ? TX_ON : TX_NA, 0]; }
function txGroups(os) { const m = {}; os.filter(valid).forEach(o => { const [k, got] = txOwner(o); const x = m[k] ||= {n: 0, cash: 0, card: 0, other: 0, total: 0, sales: 0, list: []};
    x.n++; x.total += o.total; x.sales += amt(o); if (o.pay === 'cash') x.cash += o.total; else if (o.pay === 'card' || o.pay === 'bank') x.card += o.total; else x.other += o.total; x.list.push({o, got}); });
  Object.values(m).forEach(x => { ['cash', 'card', 'other', 'total', 'sales'].forEach(k => x[k] = r3(x[k])); x.list.sort((a, b) => b.o.at - a.o.at); }); return m; }
const txName = k => k === TX_ON ? 'أونلاين (الزبون دفع)' : k === TX_NA ? 'غير محدد' : (S.employees.find(e => e.id === k)?.name || 'موظف محذوف');
const etx = {preset: 'today', from: today(), to: today(), id: ''};
function empTx(id, from) { if (id) { etx.id = id; Object.assign(etx, from ? {preset: from.preset, from: from.from, to: from.to} : {preset: 'today', from: today(), to: today()}); }
  const os = rangeOrders(etx.from, etx.to), x = os && (txGroups(os)[etx.id] || {n: 0, cash: 0, card: 0, other: 0, total: 0, list: []});
  const body = !os ? '<div class="empty">جاري تحميل البيانات…</div>' : `<div class="r3 etx-k"><div><span>معاملة</span><b>${x.n}</b></div><div><span>الإجمالي ${cur()}</span><b>${omr(x.total)}</b></div><div><span>منها نقدي</span><b>${omr(x.cash)}</b></div></div>
    <div class="scroll"><table class="tbl rep etx"><thead><tr><th>رقم الطلب</th><th class="n">الوقت</th><th class="n">الدفع</th><th class="n">المبلغ</th></tr></thead><tbody>${x.list.map(({o, got}) => `<tr><td><b>#${esc(o.no)}</b></td><td class="n">${etx.from !== etx.to ? `<span class="mute small">${dayKey(o.at).slice(5)}</span> ` : ''}${fmtTime(o.at)}</td><td class="n">${esc(PAY[o.pay] || o.pay || '')}${got ? ' <span class="stf-c y" title="طلب زبون، هو اللي استلم مبلغه">استلم</span>' : ''}</td><td class="n">${omr(o.total)}</td></tr>`).join('') || '<tr><td colspan="4" class="mute">ما فيه معاملات في هذي الفترة</td></tr>'}</tbody>${x.n ? `<tfoot><tr><th>${x.n} معاملة</th><th></th><th></th><th class="n">${omr(x.total)}</th></tr></tfoot>` : ''}</table></div>
    ${x.list.some(l => l.got) ? '<p class="small mute">«استلم» = طلب زبون، والموظف هو اللي استلم مبلغه أو سلّمه.</p>' : ''}`;
  sheet(`<h2>معاملات ${esc(txName(etx.id))}</h2>${rangeBar(etx, 'etxR')}${body}<button class="btn block" data-close>إغلاق</button>`, el => { bindRange('etxR', etx, () => empTx());
    $('[data-close]', el).onclick = closeSheet; });
  if (!os) setTimeout(() => { if ($('#etxR')) empTx(); }, 700);
}
function vReports() {
  const os = rangeOrders(rp.from, rp.to);
  const head = `<div class="rep-hd"><h1>التقارير</h1><div class="row no-print" style="gap:8px"><button class="btn icon" data-act="rep-csv" title="تصدير Excel" aria-label="تصدير Excel"><i data-lucide="download"></i></button><button class="btn icon" data-act="rep-print" title="طباعة" aria-label="طباعة"><i data-lucide="printer"></i></button></div></div><p class="print-only">الفترة: ${rp.from || 'من البداية'} إلى ${rp.to}</p>` +
    `<div class="no-print"><div class="card rcard">${rangeBar(rp, 'repR')}</div><div class="rep-lbl">اختر التقرير</div><div class="reptabs rgrid" id="repT">${REP.map(([k, n, ic, sn]) => `<button type="button" class="${rp.type === k ? 'on' : ''}" data-rt="${k}" title="${n}"><i data-lucide="${ic}"></i>${sn || n}</button>`).join('')}</div></div><h2 class="print-only">${REP.find(x => x[0] === rp.type)[1]}</h2>`;
  if (os === null) return head + '<div class="card empty">جاري تحميل البيانات…</div>';
  return head + `<div class="card pad repbody">${(REPF[rp.type] || REPF.summary)(os)}</div>`;
}
const REPF = {
  summary(os) { const st = salesStats(os); const pays = ['cash', 'card', 'bank', 'online', 'atcar', 'gift'];
    const rows = pays.filter(k => st.pay[k]).map(k => [PAY[k], r3(st.pay[k])]); if (st.gift) rows.push(['رصيد هدايا مستخدم', st.gift]);
    const tot = r3(rows.reduce((a, r) => a + r[1], 0)); tbl(['طريقة الدفع', 'المبلغ'], rows, ['الإجمالي', tot]); /* keeps the CSV rows */
    const PCLR = {cash: '#2e6b4f', card: 'var(--green)', online: '#c09038', bank: '#6b3a1e', atcar: '#7a6f9b', gift: '#930918', giftbal: '#930918'}, ks = pays.filter(k => st.pay[k]).concat(st.gift ? ['giftbal'] : []), mx = Math.max(...rows.map(r => r[1]), 0.001);
    return `<div class="rhero"><span>صافي المبيعات</span><b>${omr(st.net)} <small>${cur()}</small></b><div><span>${st.n} فاتورة</span><span>قبل الخصم ${omr(st.gross)}</span>${st.cancelled ? `<span>${st.cancelled} ملغية بقيمة ${omr(st.cancelledV)}</span>` : ''}</div></div>
      <div class="r3"><div><span>الخصومات</span><b>${omr(st.disc)}</b></div><div><span>الضريبة</span><b>${omr(st.vat)}</b></div><div><span>متوسط الفاتورة</span><b>${omr(st.n ? r3(st.net / st.n) : 0)}</b></div></div>
      <div class="rpay"><h3>حسب طريقة الدفع</h3>${rows.map((r, i) => `<div class="rbarw"><div class="row"><span class="sp">${esc(r[0])}</span><b>${omr(r[1])}</b></div><div class="rtr"><i style="width:${Math.max(2, Math.round(r[1] / mx * 100))}%;background:${PCLR[ks[i]] || '#888'}"></i></div></div>`).join('') || '<p class="mute small">لا توجد بيانات في هذه الفترة</p>'}` + (eq(rows.reduce((a, r) => a + r[1], 0), st.net) ? '<p class="pill ok"><i data-lucide="check"></i> مجموع طرق الدفع يساوي صافي المبيعات</p>' : '<p class="pill m">مجموع طرق الدفع لا يساوي صافي المبيعات، راجع تقرير المطابقة</p>') + '</div>'; },
  daily(os) { const days = {}; os.forEach(o => (days[dayKey(o.at)] ||= []).push(o)); const keys = Object.keys(days).sort().reverse();
    const rows = keys.map(d => { const st = salesStats(days[d]); const c = S.closes.find(x => x.date === d); const ok = c && eq(c.total, st.net);
      return [d, {h: String(st.n), t: st.n}, st.net, st.vat, r3(st.pay.cash || 0), r3((st.pay.card || 0) + (st.pay.bank || 0) + (st.pay.online || 0)), r3((st.pay.atcar || 0) + st.gift), {h: c ? (ok ? '<span class="pill ok">مُقفل</span>' : `<span class="pill m">الإقفال ${omr(c.total)}</span>`) : '<span class="pill g">غير مُقفل</span>', t: c ? (ok ? 'مقفل' : 'الإقفال ' + omr(c.total)) : 'غير مقفل'}]; });
    const sum = i => r3(rows.reduce((a, r) => a + (typeof r[i] === 'object' ? r[i].t : r[i]), 0));
    return tbl(['اليوم', 'الفواتير', 'الصافي', 'الضريبة', 'نقدي', 'شبكة وتحويل وأونلاين', 'عند الاستلام وهدايا', 'الإقفال'], rows, ['الإجمالي', String(sum(1)), sum(2), sum(3), sum(4), sum(5), sum(6), '']); },
  items(os) { const m = {}; os.filter(valid).forEach(o => (o.items || []).forEach(l => { const k = l.name; const x = m[k] ||= {q: 0, rev: 0, cost: 0}; x.q += l.qty; x.rev += l.qty * l.price; x.cost += l.qty * (l.cost || 0); }));
    const rows = Object.entries(m).sort((a, b) => b[1].rev - a[1].rev).map(([n, x]) => [n, {h: String(x.q), t: x.q}, r3(x.rev), r3(x.cost), r3(x.rev - x.cost), {h: x.rev ? Math.round((1 - x.cost / x.rev) * 100) + '%' : '', t: x.rev ? Math.round((1 - x.cost / x.rev) * 100) + '%' : ''}]);
    const t = k => r3(Object.values(m).reduce((a, x) => a + x[k], 0)); const st = salesStats(os);
    return (can('cost') ? tbl(['الصنف', 'الكمية', 'المبيعات', 'التكلفة', 'الربح', 'الهامش'], rows, ['الإجمالي', String(t('q')), t('rev'), t('cost'), r3(t('rev') - t('cost')), '']) : tbl(['الصنف', 'الكمية', 'المبيعات'], rows.map(r => r.slice(0, 3)), ['الإجمالي', String(t('q')), t('rev')])) + `<p class="small mute">مبيعات الأصناف قبل الخصومات. الخصومات في هذه الفترة ${omr(st.disc)} ${cur()}، فالصافي ${omr(st.net)} ${cur()}${eq(t('rev') - st.disc, st.net) ? ' ✓' : ''}.</p>`; },
  purchases() { const ps = S.purchases.filter(p => inSpan(p.at, rp.from, rp.to)); const by = (f) => { const m = {}; ps.forEach(p => { const k = f(p) || '-'; const x = m[k] ||= {n: 0, a: 0, v: 0}; x.n++; x.a += +p.amount; x.v += vatOf(+p.amount, p.vat); }); return Object.entries(m).sort((a, b) => b[1].a - a[1].a); };
    const tot = r3(ps.reduce((a, p) => a + +p.amount, 0)), vt = r3(ps.reduce((a, p) => a + vatOf(+p.amount, p.vat), 0)), unpaid = r3(ps.filter(p => !p.acc).reduce((a, p) => a + +p.amount, 0));
    const t2 = (title, list) => `<h3>${title}</h3>` + tbl([title === 'حسب التصنيف' ? 'التصنيف' : 'المورد', 'الفواتير', 'المبلغ', 'منها ضريبة'], list.map(([k, x]) => [k, {h: String(x.n), t: x.n}, r3(x.a), r3(x.v)]), ['الإجمالي', String(ps.length), tot, vt]);
    return krow([['إجمالي المشتريات', tot, `${ps.length} فاتورة`, 1], ['ضريبة المشتريات', vt], ['مدفوعة', r3(tot - unpaid)], ['آجل (غير مدفوعة)', unpaid]]) + t2('حسب التصنيف', by(p => p.cat)) + t2('حسب المورد', by(p => p.supplier)) +
      `<h3>الفواتير</h3>` + tbl(['التاريخ', 'المورد', 'التصنيف', 'المبلغ', 'الدفع من'], ps.slice().sort((a, b) => b.at - a.at).map(p => [dayKey(p.at), p.supplier, p.cat, +p.amount, accName(p.acc) || 'آجل']), ['الإجمالي', '', '', tot, '']); },
  pl(os) { const st = salesStats(os); const ps = S.purchases.filter(p => inSpan(p.at, rp.from, rp.to)); const pTot = r3(ps.reduce((a, p) => a + +p.amount, 0)), pV = r3(ps.reduce((a, p) => a + vatOf(+p.amount, p.vat), 0)); const pEx = r3(pTot - pV);
    const xs = S.expenses.filter(x => inSpan(x.at, rp.from, rp.to)); const xTot = r3(xs.reduce((a, x) => a + +x.amount, 0)), xV = r3(xs.reduce((a, x) => a + vatOf(+x.amount, x.vat), 0)); const xEx = r3(xTot - xV);
    const gross = r3(st.exVat - pEx), profit = r3(gross - xEx);
    const byCat = {}; xs.forEach(x => byCat[x.cat] = r3((byCat[x.cat] || 0) + +x.amount - vatOf(+x.amount, x.vat)));
    return krow([['صافي الربح', profit, profit >= 0 ? 'ربح' : 'خسارة', 1], ['المبيعات بدون ضريبة', st.exVat], ['المشتريات بدون ضريبة', pEx], ['المصاريف بدون ضريبة', xEx]]) +
      tbl(['البند', 'المبلغ'], [['صافي المبيعات (شامل الضريبة)', st.net], ['ناقص: ضريبة المبيعات', -st.vat], [{h: '<b>المبيعات بدون ضريبة</b>', t: 'المبيعات بدون ضريبة'}, st.exVat], ['فواتير المشتريات بدون ضريبة', -pEx], [{h: '<b>الربح بعد المشتريات</b>', t: 'الربح بعد المشتريات'}, gross], ...Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => ['مصروف: ' + k, -v]), [{h: '<b>المصاريف بدون ضريبة</b>', t: 'المصاريف بدون ضريبة'}, -xEx]], ['صافي الربح', profit]) +
      `<p class="small mute">طريقة الحساب: المبيعات بدون ضريبة، ناقص فواتير المشتريات، ناقص المصاريف (إيجار، رواتب، فواتير…)، كلها بدون ضريبة وفي نفس الفترة.${can('cost') ? ` للعلم: تكلفة الأصناف المباعة حسب التكلفة المسجلة لكل صنف = ${omr(st.cost)} ${cur()}، والربح الإجمالي على الأصناف = ${omr(r3(st.exVat - st.cost))} ${cur()}.` : ''}</p>`; },
  vat(os) { const st = salesStats(os); const ps = S.purchases.filter(p => inSpan(p.at, rp.from, rp.to)); const pV = r3(ps.reduce((a, p) => a + vatOf(+p.amount, p.vat), 0));
    return krow([['الضريبة المستحقة', r3(st.vat - pV), 'ضريبة المبيعات ناقص ضريبة المشتريات', 1], ['ضريبة المبيعات', st.vat], ['ضريبة المشتريات', pV]]) + tbl(['البند', 'المبلغ الخاضع', 'الضريبة'], [['المبيعات', st.exVat, st.vat], ['المشتريات', r3(ps.filter(p => p.vat).reduce((a, p) => a + +p.amount, 0) - pV), pV]], ['المستحق', '', r3(st.vat - pV)]); },
  accounts() { const a0 = rp.from ? dayStart(rp.from) : 0, b0 = dayStart(rp.to) + 864e5;
    const rows = S.accounts.map(a => { const tx = S.txns.filter(t => t.acc === a.id); const open = r3((+a.opening || 0) + tx.filter(t => t.at < a0).reduce((x, t) => x + t.amount, 0)); const inn = r3(tx.filter(t => t.at >= a0 && t.at < b0 && t.amount > 0).reduce((x, t) => x + t.amount, 0)); const out = r3(tx.filter(t => t.at >= a0 && t.at < b0 && t.amount < 0).reduce((x, t) => x - t.amount, 0)); return [a.name + (a.type === 'bank' ? ' (بنك)' : ' (خزينة)'), open, inn, out, r3(open + inn - out)]; });
    const s = i => r3(rows.reduce((a, r) => a + r[i], 0));
    return rows.length ? tbl(['الحساب', 'رصيد أول الفترة', 'وارد', 'صادر', 'رصيد آخر الفترة'], rows, ['الإجمالي', s(1), s(2), s(3), s(4)]) + (rp.to === today() && eq(s(4), S.accounts.reduce((a, x) => a + accBal(x), 0)) ? '<p class="pill ok"><i data-lucide="check"></i> الأرصدة تطابق قسم الخزائن والبنوك</p>' : '') : '<div class="empty">ما فيه خزائن أو بنوك. أضفها من المالية</div>'; },
  gifts(os) { const sold = os.filter(o => o.giftFor && o.paid && o.status !== 'cancelled'); const staffG = S.gifts.filter(g => !g.items && g.paid && inSpan(g.at, rp.from, rp.to)); const used = os.filter(o => valid(o) && o.giftUse > 0); const ref = S.gifts.filter(g => g.status === 'refunded' && inSpan(g.at, rp.from, rp.to));
    const soldV = r3(sold.reduce((a, o) => a + o.total, 0) + staffG.reduce((a, g) => a + (+g.amount || 0), 0)), usedV = r3(used.reduce((a, o) => a + o.giftUse, 0)), out = r3(S.gifts.filter(g => g.status !== 'refunded' && g.paid).reduce((a, g) => a + (+g.balance || 0), 0));
    return krow([['هدايا مباعة', soldV, `${sold.length + staffG.length} هدية`, 1], ['هدايا مستخدمة (دخلت المبيعات)', usedV, `${used.length} طلب`], ['أرصدة هدايا لم تُستخدم (الآن)', out], ['مسترجعة', `${ref.length}`, 'هدية']]) +
      tbl(['التاريخ', 'رقم الطلب', 'العميل', 'المستخدم من الهدية'], used.map(o => [dayKey(o.at), {h: '#' + o.no, t: o.no}, o.phone || o.name || '', o.giftUse]), ['الإجمالي', '', '', usedV]); },
  points() { const l = S.plog.filter(x => inSpan(x.at, rp.from, rp.to)); const s = k => l.filter(x => x.kind === k).reduce((a, x) => a + x.pts, 0);
    const name = id => { const c = S.customers.find(x => x.id === id); return c ? (c.name || c.phone || id) : id; };
    return krow([['نقاط مكتسبة', `${s('earn')}`, 'من الطلبات', 1], ['نقاط مستبدلة', `${-s('redeem')}`, 'كوبونات خصم'], ['تعديل يدوي', `${s('manual')}`], ['رصيد النقاط الآن', `${S.customers.reduce((a, c) => a + (c.points || 0), 0)}`]]) +
      tbl(['التاريخ', 'العميل', 'النوع', 'النقاط', 'البيان'], l.slice().sort((a, b) => b.at - a.at).map(x => [dayKey(x.at), name(x.cust), {earn: 'اكتساب', redeem: 'استبدال', manual: 'يدوي'}[x.kind] || x.kind, {h: String(x.pts), t: x.pts}, x.note || ''])); },
  customers(os) { const m = {}; os.filter(valid).forEach(o => { const k = phoneIntl(o.phone || '') || 'بدون رقم'; const x = m[k] ||= {phone: o.phone || '', n: 0, v: 0, last: 0}; x.n++; x.v += amt(o); x.last = Math.max(x.last, o.at); });
    const rows = Object.values(m).sort((a, b) => b.v - a.v).map(x => [{h: `<span dir="ltr">${esc(x.phone || 'بدون رقم')}</span>`, t: x.phone || 'بدون رقم'}, {h: String(x.n), t: x.n}, r3(x.v), r3(x.v / x.n), dayKey(x.last)]);
    return krow([['عملاء في الفترة', `${Object.keys(m).length}`, '', 1]]) + tbl(['العميل', 'الطلبات', 'المشتريات', 'متوسط الطلب', 'آخر طلب'], rows, ['الإجمالي', String(rows.reduce((a, r) => a + r[1].t, 0)), r3(rows.reduce((a, r) => a + r[2], 0)), '', '']); },
  staff(os) { const m = txGroups(os); const ks = Object.keys(m).sort((a, b) => (a[0] === '~') - (b[0] === '~') || m[b].total - m[a].total);
    const rows = ks.map(k => [{h: k[0] === '~' ? esc(txName(k)) : `<button type="button" class="lnk" data-act="emp-tx" data-id="${k}">${esc(txName(k))}</button>`, t: txName(k)}, {h: String(m[k].n), t: m[k].n}, m[k].cash, m[k].card, m[k].other, m[k].total]);
    const t = f => r3(ks.reduce((a, k) => a + m[k][f], 0));
    return tbl(['الموظف', 'المعاملات', 'نقدي', 'شبكة وتحويل', 'أخرى', 'الإجمالي'], rows, ['الإجمالي', String(ks.reduce((a, k) => a + m[k].n, 0)), t('cash'), t('card'), t('other'), t('total')]) +
      '<p class="small mute">اضغط على اسم الموظف تطلع أرقام معاملاته. طلب الكاشير ينحسب للي دخّله، وطلب الزبون للي استلم مبلغه، والمدفوع أونلاين ما ينحسب على أحد. «أخرى» = عند الاستلام أو هدية أو أونلاين.</p>'; },
  check(os) { const issues = []; const okL = [];
    const bad = os.filter(o => { const s2 = r3((o.items || []).reduce((a, l) => a + l.qty * l.price, 0)); return !eq(s2, o.sub) || !eq(o.sub - o.disc, o.total + (o.giftUse || 0)); });
    bad.length ? issues.push(['فواتير حسابها غير متطابق (الأصناف أو الخصم لا يساوي الإجمالي)', bad.map(o => '#' + o.no).join('، ')]) : okL.push('كل فاتورة: مجموع الأصناف ناقص الخصم يساوي إجمالي الفاتورة');
    const st = salesStats(os); eq(Object.values(st.pay).reduce((a, x) => a + x, 0) + st.gift, st.net) ? okL.push('مجموع طرق الدفع يساوي صافي المبيعات') : issues.push(['مجموع طرق الدفع لا يساوي صافي المبيعات', '']);
    const closes = S.closes.filter(c => inSpan(new Date(c.date + 'T12:00').getTime(), rp.from, rp.to)); const days = {}; os.forEach(o => (days[dayKey(o.at)] ||= []).push(o));
    const cd = closes.filter(c => !eq(c.total, salesStats(days[c.date] || []).net)); cd.length ? issues.push(['أيام تغيّرت فواتيرها بعد الإقفال (أعد الإقفال)', cd.map(c => `${c.date}: الإقفال ${omr(c.total)} والفواتير ${omr(salesStats(days[c.date] || []).net)}`).join(' · ')]) : closes.length && okL.push(`كل الإقفالات (${closes.length}) تطابق الفواتير`);
    const nc = Object.keys(days).filter(d => d !== today() && !S.closes.some(c => c.date === d) && days[d].some(valid)); nc.length && issues.push(['أيام فيها مبيعات وما انقفلت', nc.sort().join('، ')]);
    const cdiff = closes.filter(c => c.diff && Math.abs(c.diff) >= 0.001); cdiff.length && issues.push(['فرق في النقد عند الإقفال', cdiff.map(c => `${c.date}: ${omr(c.diff)}`).join(' · ')]);
    const post = closes.filter(c => { const t1 = S.txns.find(t => t.id === 'close-' + c.date + '-cash'), t2 = S.txns.find(t => t.id === 'close-' + c.date + '-bank'); const gc = c.gbCash ?? (c.giftCards || 0), gk = c.gbBank || 0; /* gift cards paid by transfer or online were posted to the bank */
      return (t1 && !eq(t1.amount, (c.counted || 0) + gc)) || (t2 && !eq(t2.amount, (c.card || 0) + (c.bank || 0) + (c.online || 0) + gk)); });
    post.length ? issues.push(['إقفالات قيدها في الخزينة أو البنك لا يطابق', post.map(c => c.date).join('، ')]) : closes.length && okL.push('قيود الإقفال في الخزائن والبنوك مطابقة');
    const ps = S.purchases.filter(p => inSpan(p.at, rp.from, rp.to)); const pb = ps.filter(p => p.acc && !S.txns.some(t => t.id === 'pur-' + p.id && eq(t.amount, -p.amount) && t.acc === p.acc)); pb.length ? issues.push(['فواتير مشتريات مدفوعة بدون حركة مطابقة في الحساب', pb.map(p => `${dayKey(p.at)} ${p.supplier}`).join('، ')]) : ps.length && okL.push('كل فواتير المشتريات المدفوعة لها حركة مطابقة في الخزينة أو البنك');
    const neg = S.accounts.filter(a => accBal(a) < 0); neg.length && issues.push(['حسابات رصيدها بالسالب', neg.map(a => `${a.name}: ${omr(accBal(a))}`).join('، ')]);
    return `<div class="checks">${okL.map(t => `<div class="chk-ok"><i data-lucide="check"></i> ${t}</div>`).join('')}${issues.map(([t, d]) => `<div class="chk-bad"><i data-lucide="triangle-alert"></i><div><b>${t}</b>${d ? `<div class="small">${esc(d)}</div>` : ''}</div></div>`).join('')}${!issues.length ? '<div class="pill ok" style="margin-top:8px">كل الحسابات متطابقة في هذه الفترة</div>' : ''}</div>`; },
};
/* Styled Excel (.xlsx) for report exports: a small zip writer plus one sheet in the café's colours. */
const XL = (() => {
  const enc = new TextEncoder(), CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const zip = files => { const parts = [], cen = []; let off = 0;
    files.forEach(([name, str]) => { const nm = enc.encode(name), data = enc.encode(str), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(h.buffer), nm, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + data.length; });
    const cs = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}); };
  const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
  const hex = c => 'FF' + String(c || '').replace('#', '').toUpperCase().padEnd(6, '0').slice(0, 6);
  const al = (h, rtl) => `<alignment horizontal="${h}" vertical="center"${h==='right'||h==='left' ? ' indent="1"' : ''}${rtl ? ' readingOrder="2"' : ''}/>`;
  const styles = (pri, acc) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.000"/></numFmts>
<fonts count="6"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="18"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FF7A7A7A"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="${hex(acc)}"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FF1C1C1C"/><name val="Arial"/></font></fonts>
<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="${hex(acc)}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="${hex(pri)}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE4EEF6"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF8F5EF"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFBF0D9"/></patternFill></fill></fills>
<borders count="3"><border/><border><left style="thin"><color rgb="FFE3DED3"/></left><right style="thin"><color rgb="FFE3DED3"/></right><top style="thin"><color rgb="FFE3DED3"/></top><bottom style="thin"><color rgb="FFE3DED3"/></bottom></border><border><left style="thin"><color rgb="FFE3DED3"/></left><right style="thin"><color rgb="FFE3DED3"/></right><top style="medium"><color rgb="${hex(acc)}"/></top><bottom style="medium"><color rgb="${hex(acc)}"/></bottom></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="14">
<xf/>
<xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1">${al('right', 1)}</xf>
<xf fontId="2" fillId="3" applyFont="1" applyFill="1" applyAlignment="1">${al('right', 1)}</xf>
<xf fontId="3" applyFont="1" applyAlignment="1">${al('right', 1)}</xf>
<xf fontId="4" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>
<xf borderId="1" applyBorder="1" applyAlignment="1">${al('right', 1)}</xf>
<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>
<xf fillId="5" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('right', 1)}</xf>
<xf numFmtId="164" fillId="5" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>
<xf fontId="5" fillId="6" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('right', 1)}</xf>
<xf numFmtId="164" fontId="5" fillId="6" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>
<xf numFmtId="1" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>
<xf numFmtId="1" fillId="5" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>
<xf numFmtId="1" fontId="5" fillId="6" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al('center')}</xf>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  /* {cafe, title, period, stamp, head, rows, foot, pri, acc} → Blob. Numbers stay numbers; a column of whole counts keeps no decimals. */
  return function xlsx(o) {
    const n = Math.max(o.head.length, 1), last = col(n - 1), out = [], all = [...o.rows, ...(o.foot ? [o.foot] : [])];
    const isNum = v => typeof v === 'number' && isFinite(v);
    const intCol = o.head.map((h, i) => o.rows.some(r => isNum(r[i])) && all.every(r => !isNum(r[i]) || Number.isInteger(r[i])) && /عدد|الفواتير|الكمية|النقاط|طلب|فاتورة|مرات/.test(h));
    const cell = (r, c, v, k) => { const ref = col(c) + r;
      if (isNum(v)) return `<c r="${ref}" s="${(intCol[c] ? {d: 11, z: 12, t: 13} : {d: 6, z: 8, t: 10})[k]}"><v>${v}</v></c>`;
      return `<c r="${ref}" s="${{d: 5, z: 7, t: 9, h: 4}[k]}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; };
    const row = (r, cells, ht) => `<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells}</row>`;
    const band = (r, s, t) => `<c r="A${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(t)}</t></is></c>` + Array.from({length: n - 1}, (_, i) => `<c r="${col(i + 1)}${r}" s="${s}"/>`).join('');
    out.push(row(1, band(1, 1, o.cafe), 36), row(2, band(2, 2, o.title + (o.period ? '   |   ' + o.period : '')), 26), row(3, band(3, 3, o.stamp || ''), 18));
    out.push(row(5, o.head.map((h, i) => cell(5, i, h, 'h')).join(''), 28));
    o.rows.forEach((r, k) => out.push(row(6 + k, r.map((v, i) => cell(6 + k, i, v ?? '', k % 2 ? 'z' : 'd')).join(''), 21)));
    if (o.foot) { const fr = 6 + o.rows.length; out.push(row(fr, o.foot.map((v, i) => cell(fr, i, v ?? '', 't')).join(''), 24)); }
    const w = o.head.map((h, i) => Math.min(46, Math.max(11, String(h).length + 4, ...all.map(r => String(isNum(r[i]) ? r[i].toFixed(3) : r[i] ?? '').length + 4))));
    const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${w.map((v, i) => `<col min="${i + 1}" max="${i + 1}" width="${v}" customWidth="1"/>`).join('')}</cols>
<sheetData>${out.join('')}</sheetData><mergeCells count="3"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/><mergeCell ref="A3:${last}3"/></mergeCells>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${n > 5 ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
    const sn = x(String(o.title).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${sn}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', styles(o.pri || '#2E6E9E', o.acc || '#1f3a5f')],
      ['xl/worksheets/sheet1.xml', sheet]]);
  };
})();
function repCSV() { if (!repRows.length) return toast('لا توجد بيانات');
  const r = REP.find(x => x[0] === rp.type) || [], th = S.settings.theme || {}, d = new Date();
  const num = c => typeof c === 'string' && /^-?\d{1,6}(\.\d+)?$/.test(c) ? +c : c; /* short numeric text (counts) as numbers; phones stay text */
  const body = repRows.slice(1).map(r => r.map(num)), foot = repFoot ? body.pop() : null;
  const stamp = `صُدّر في ${dayKey(d.getTime())} الساعة ${d.toLocaleTimeString('ar-OM-u-nu-latn', {timeZone: TZ, hour: 'numeric', minute: '2-digit'})}`;
  try { const blob = XL({cafe: S.settings.name || '', title: r[1] || 'تقرير', period: `من ${rp.from || 'البداية'} إلى ${rp.to}`, stamp, head: repRows[0], rows: body, foot, pri: isHex(th.pri) ? th.pri : '', acc: isHex(th.acc) ? th.acc : ''});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `report-${rp.type}-${rp.from || 'all'}_${rp.to}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { console.error(e); toast('تعذّر إنشاء الملف'); } }

function exportCSV() {
  const rows = [['رقم', 'التاريخ', 'العميل', 'الهاتف', 'الأصناف', 'الدفع', 'الخصم', 'الضريبة', 'الإجمالي', 'الحالة']].concat((rangeOrders(inv.from, inv.to) || []).slice().sort((a, b) => a.at - b.at).map(o => [o.no, new Date(o.at).toLocaleString('en-GB', {timeZone: TZ}), o.name, o.phone, o.items.map(l => l.qty + 'x ' + l.name).join(' + '), PAY[o.pay], omr(o.disc), omr(o.vat), omr(o.total), STATUS[o.status][0]]));
  const csv = '﻿' + rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = `local-sales-${inv.from || 'all'}_${inv.to}.csv`; document.body.appendChild(a); a.click(); a.remove(); } catch (e) {}
  copy(csv);
}

/* ---------- purchases ---------- */
/* ---------- expenses (المالية › المصاريف) ----------
   Running costs that are not stock purchases: rent, salaries, bills… expenses/{id} {at, cat, desc, amount, vat, acc, by}.
   Paid from a cash box or bank → a txn 'exp-<id>' takes it off that balance. The P&L report subtracts them. */
const EXP_CATS = ['إيجار', 'رواتب', 'كهرباء وماء', 'إنترنت واتصالات', 'صيانة', 'تسويق وإعلانات', 'اشتراكات وبرامج', 'رسوم بنكية', 'نقل ومواصلات', 'أخرى'];
let expMonth = '';
function vExpenses() {
  const now = dayKey(Date.now()).slice(0, 7); const mk = expMonth || now;
  const all = S.expenses.slice().sort((a, b) => b.at - a.at);
  const list = all.filter(x => dayKey(x.at).startsWith(mk)); const tot = list.reduce((a, x) => a + +x.amount, 0);
  const byCat = {}; list.forEach(x => byCat[x.cat] = (byCat[x.cat] || 0) + +x.amount);
  const months = [...new Set([now, ...all.map(x => dayKey(x.at).slice(0, 7))])].sort().reverse();
  const mName = k => new Date(k + '-15T12:00').toLocaleDateString(LOC(), {month: 'long', year: 'numeric'});
  return PH('المصاريف', 'الإيجار والرواتب والفواتير وكل مصاريف التشغيل، عشان يطلع الربح الصافي في التقارير', `<button class="btn pri" data-act="exp-new"><i data-lucide="plus"></i> مصروف جديد</button>`) +
  `<div class="row" style="margin-bottom:12px"><label class="f" style="min-width:200px">الشهر<select class="in" id="expM">${months.map(k => `<option value="${k}" ${k === mk ? 'selected' : ''}>${esc(mName(k))}</option>`).join('')}</select></label></div>
  <div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="receipt"></i> مصاريف الشهر</span><span class="v">${omr(tot)}<small>${cur()}</small></span><span class="small" style="color:#dbeaf6">${list.length} مصروف</span></div>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `<div class="card kpi"><span class="l"><i data-lucide="tag"></i> ${esc(k)}</span><span class="v">${omr(v)}<small>${cur()}</small></span></div>`).join('')}</div>
  <div class="card">${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>التاريخ</th><th>النوع</th><th>التفاصيل</th><th class="n">المبلغ</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td>${fmtDate(x.at)}</td><td><span class="pill g">${esc(x.cat)}</span></td><td>${esc(x.desc || '')}</td><td class="n">${money(x.amount)}<div class="small mute">${x.acc ? esc(accName(x.acc)) : 'لم يُدفع بعد'}</div></td><td class="n"><button class="btn sm icon ghost" data-exp="${x.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">لا توجد مصاريف في هذا الشهر</div>'}</div>`;
}
function expForm(id) {
  const x = S.expenses.find(e => e.id === id) || {at: Date.now(), cat: EXP_CATS[0], desc: '', amount: '', vat: false, acc: S.accounts.find(a => a.active !== false)?.id || ''};
  const cats = [...new Set([...EXP_CATS, ...S.expenses.map(e => e.cat)])];
  sheet(`${sh(id ? 'تعديل مصروف' : 'مصروف جديد')}<form id="xf" class="sec" novalidate><datalist id="xcats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
  <div class="xchips">${EXP_CATS.map(c => `<button type="button" class="chip ${c === x.cat ? 'on' : ''}" data-xc="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <div class="grid2"><label class="f">النوع<input class="in" name="cat" list="xcats" value="${esc(x.cat)}" required></label><label class="f">التاريخ<input class="in" type="date" name="date" value="${dayKey(x.at)}"></label></div>
  <div class="grid2"><label class="f">المبلغ (${cur()})<input class="in" name="amount" inputmode="decimal" dir="ltr" value="${esc(x.amount)}" required></label><label class="f">الدفع من<select class="in" name="acc"><option value="">لم يُدفع بعد</option>${S.accounts.filter(a => a.active !== false || a.id === x.acc).map(a => `<option value="${a.id}" ${a.id === x.acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label></div>
  <label class="f">التفاصيل (اختياري)<input class="in" name="desc" value="${esc(x.desc || '')}" placeholder="إيجار شهر ديسمبر"></label>
  <label class="chk"><input type="checkbox" name="vat" ${x.vat ? 'checked' : ''}> المبلغ يشمل ضريبة ${esc(S.settings.vat)}% (فاتورة ضريبية)</label>
  <div class="row"><button class="btn pri sp"><i data-lucide="check"></i> حفظ</button>${id ? `<button type="button" class="btn" data-del-exp="${id}" aria-label="حذف"><i data-lucide="trash-2"></i></button>` : ''}</div></form>`, el => {
    $('.xchips', el).onclick = e => { const b = e.target.closest('[data-xc]'); if (!b) return; $('#xf', el).cat.value = b.dataset.xc; el.querySelectorAll('[data-xc]').forEach(c => c.classList.toggle('on', c === b)); };
    $('#xf', el).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const amt = +parseFloat(String(d.amount).replace(/[^\d.]/g, '')).toFixed(3);
      if (!d.cat.trim() || !(amt > 0)) return toast('اكتب نوع المصروف والمبلغ');
      const rec = {at: new Date(d.date + 'T12:00').getTime(), cat: d.cat.trim(), desc: d.desc.trim(), amount: amt, vat: !!d.vat, acc: d.acc || '', by: x.by || me.name};
      const xid = x.id || uid(); put('expenses', xid, rec);
      if (rec.acc) put('txns', 'exp-' + xid, {at: rec.at, acc: rec.acc, amount: -amt, kind: 'expense', note: `مصروف: ${rec.cat}${rec.desc ? ' · ' + rec.desc : ''}`, by: me.name}); else if (x.acc) remove('txns', 'exp-' + xid);
      closeSheet(); toast('تم الحفظ'); };
    const del = $('[data-del-exp]', el); if (del) del.onclick = () => { if (del.dataset.sure !== '1') { del.dataset.sure = '1'; del.classList.add('acc'); del.textContent = 'اضغط مرة ثانية للحذف'; return; } remove('expenses', id); if (x.acc) remove('txns', 'exp-' + id); closeSheet(); toast('تم الحذف'); };
  });
}
function vPurchases() {
  const mk = today().slice(0, 7);
  const list = S.purchases.slice().sort((a, b) => b.at - a.at);
  const month = list.filter(p => dayKey(p.at).startsWith(mk)); const mt = month.reduce((a, p) => a + +p.amount, 0);
  const byCat = {}; month.forEach(p => byCat[p.cat] = (byCat[p.cat] || 0) + +p.amount);
  return PH('فواتير المشتريات', 'فواتير الموردين والمصاريف', `<button class="btn pri" data-act="pur-new"><i data-lucide="plus"></i> فاتورة شراء</button>`) +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="package"></i> مشتريات هذا الشهر</span><span class="v">${omr(mt)}<small>${cur()}</small></span><span class="small" style="color:#dbeaf6">${month.length} فاتورة</span></div>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `<div class="card kpi"><span class="l"><i data-lucide="tag"></i> ${esc(k)}</span><span class="v">${omr(v)}<small>${cur()}</small></span></div>`).join('')}</div>
  <div class="card">${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>التاريخ</th><th>المورد</th><th>البند</th><th>التصنيف</th><th class="n">المبلغ</th><th></th></tr></thead><tbody>${list.map(p => `<tr><td>${fmtDate(p.at)}</td><td><b>${esc(p.supplier)}</b></td><td>${esc(p.desc)}</td><td><span class="pill g">${esc(p.cat)}</span></td><td class="n">${money(p.amount)}<div class="small mute">${p.acc ? esc(accName(p.acc)) : 'آجل'}</div></td><td class="n"><button class="btn sm icon ghost" data-pur="${p.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">لا توجد مشتريات</div>'}</div>`;
}
function purForm(id, preset = {}) {
  const p = S.purchases.find(x => x.id === id) || {at: Date.now(), supplier: '', cat: 'بن', desc: '', amount: '', vat: true, ...preset};
  const sups = [...new Set(S.purchases.map(x => x.supplier))];
  sheet(`${sh(id ? 'تعديل فاتورة شراء' : 'فاتورة شراء جديدة')}<form id="pf" class="sec" novalidate><datalist id="sups">${sups.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
  <div class="grid2"><label class="f">المورد<input class="in" name="supplier" list="sups" value="${esc(p.supplier)}" required></label><label class="f">التاريخ<input class="in" type="date" name="date" value="${dayKey(p.at)}"></label></div>
  <label class="f">البند<input class="in" name="desc" value="${esc(p.desc)}" placeholder="بن إثيوبي 5 كجم"></label>
  <div class="grid2"><label class="f">التصنيف<select class="in" name="cat">${['بن', 'حليب', 'حلويات', 'تغليف', 'إيجار', 'رواتب', 'كهرباء وماء', 'أخرى'].map(c => `<option ${c === p.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
  <label class="f">المبلغ (${cur()})<input class="in" name="amount" inputmode="decimal" dir="ltr" value="${esc(p.amount)}" required></label></div>
  <label class="chk"><input type="checkbox" name="vat" ${p.vat ? 'checked' : ''}> الفاتورة تشمل ضريبة ${esc(S.settings.vat)}%</label>
  <label class="f">الدفع من<select class="in" name="acc"><option value="">لم يُدفع بعد (آجل)</option>${S.accounts.filter(a => a.active !== false).map(a => `<option value="${a.id}" ${a.id === p.acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
  <div class="row"><button class="btn pri sp"><i data-lucide="check"></i> حفظ</button>${id ? '<button type="button" class="btn" data-del-pur="' + id + '"><i data-lucide="trash-2"></i></button>' : ''}</div></form>`, el => {
    $('#pf', el).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const amt = +parseFloat(String(d.amount).replace(/[^\d.]/g, '')).toFixed(3); if (!d.supplier.trim() || !(amt > 0)) return toast('اكتب المورد والمبلغ');
      const rec = {at: new Date(d.date + 'T12:00').getTime(), supplier: d.supplier.trim(), desc: d.desc.trim(), cat: d.cat, amount: amt, vat: !!d.vat, acc: d.acc || '', poId: p.poId || ''};
      const pid = p.id || uid(); put('purchases', pid, rec);
      if (rec.acc) put('txns', 'pur-' + pid, {at: rec.at, acc: rec.acc, amount: -amt, kind: 'purchase', note: `فاتورة شراء: ${rec.supplier}${rec.desc ? ' · ' + rec.desc : ''}`, by: me.name}); else if (p.acc) remove('txns', 'pur-' + pid);
      if (p.poId) put('porders', p.poId, {status: 'received', purId: pid});
      closeSheet(); };
    const del = $('[data-del-pur]', el); if (del) del.onclick = () => { remove('purchases', id); if (p.acc) remove('txns', 'pur-' + id); closeSheet(); toast('تم الحذف'); };
  });
}

/* ---------- purchase orders ---------- */
const PO_ST = {open: ['مفتوح', 'w'], received: ['تم الاستلام', 'ok'], cancelled: ['ملغي', 'g']};
function vPOrders() {
  const list = S.porders.slice().sort((a, b) => b.at - a.at); const open = list.filter(o => o.status === 'open');
  return PH('أوامر الشراء', 'اطلب من المورد، ولما توصلك البضاعة حوّل الأمر لفاتورة شراء', `<button class="btn pri" data-act="po-new"><i data-lucide="plus"></i> أمر شراء</button>`) +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="clipboard-list"></i> أوامر مفتوحة</span><span class="v">${open.length}</span><span class="small" style="color:#dbeaf6">بقيمة ${omr(open.reduce((a, o) => a + o.total, 0))} ${cur()}</span></div></div>
  <div class="card">${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>رقم</th><th>التاريخ</th><th>المورد</th><th>الأصناف</th><th class="n">المبلغ</th><th>الحالة</th><th></th></tr></thead><tbody>${list.map(o => `<tr><td><b class="num">PO-${String(o.no).padStart(4, '0')}</b></td><td>${fmtDate(o.at)}</td><td><b>${esc(o.supplier)}</b></td><td class="small">${esc(o.items.map(i => i.qty + '× ' + i.desc).join('، '))}</td><td class="n">${money(o.total)}</td><td><span class="pill ${PO_ST[o.status][1]}">${PO_ST[o.status][0]}</span></td><td class="n" style="white-space:nowrap">${o.status === 'open' ? `<button class="btn sm" data-act="po-receive" data-id="${o.id}"><i data-lucide="file-check"></i> حوّل لفاتورة</button>` : ''}<button class="btn sm icon ghost" data-act="po-edit" data-id="${o.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">لا توجد أوامر شراء</div>'}</div>`;
}
function poForm(id) {
  const o = S.porders.find(x => x.id === id) || {at: Date.now(), supplier: '', items: [{desc: '', qty: 1, price: ''}], note: '', status: 'open'};
  const sups = [...new Set([...S.purchases.map(x => x.supplier), ...S.porders.map(x => x.supplier)])];
  const row = (i = {desc: '', qty: 1, price: ''}) => `<div class="grid3 po-line"><input class="in" name="desc" placeholder="الصنف" value="${esc(i.desc)}"><input class="in" name="qty" inputmode="decimal" dir="ltr" placeholder="الكمية" value="${esc(i.qty)}"><input class="in" name="price" inputmode="decimal" dir="ltr" placeholder="سعر الوحدة" value="${esc(i.price)}"></div>`;
  sheet(`${sh(id ? 'تعديل أمر شراء' : 'أمر شراء جديد')}<form id="pof" class="sec" novalidate><datalist id="sups2">${sups.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
  <div class="grid2"><label class="f">المورد<input class="in" name="supplier" list="sups2" value="${esc(o.supplier)}" required></label><label class="f">التاريخ<input class="in" type="date" name="date" value="${dayKey(o.at)}"></label></div>
  <div class="grid3 small mute"><span>الصنف</span><span>الكمية</span><span>سعر الوحدة (${cur()})</span></div><div id="poLines">${o.items.map(row).join('')}</div>
  <button type="button" class="btn sm" id="poAdd"><i data-lucide="plus"></i> سطر</button>
  <label class="f">ملاحظة<input class="in" name="note" value="${esc(o.note || '')}"></label>
  ${id ? `<label class="f">الحالة<select class="in" name="status">${Object.entries(PO_ST).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>` : ''}
  <div class="tot"><div class="g" style="border:0;margin:0;padding:0"><span>الإجمالي</span><span id="poSum">${money(o.total || 0)}</span></div></div>
  <div class="row"><button class="btn pri sp"><i data-lucide="check"></i> حفظ</button>${id ? `<button type="button" class="btn" id="poDel"><i data-lucide="trash-2"></i></button>` : ''}</div></form>`, el => {
    const lines = () => [...el.querySelectorAll('.po-line')].map(r => ({desc: $('[name=desc]', r).value.trim(), qty: +$('[name=qty]', r).value || 0, price: +$('[name=price]', r).value || 0})).filter(i => i.desc && i.qty > 0);
    const sum = () => +lines().reduce((a, i) => a + i.qty * i.price, 0).toFixed(3);
    $('#poLines', el).oninput = () => { $('#poSum', el).innerHTML = money(sum()); };
    $('#poAdd', el).onclick = () => { $('#poLines', el).insertAdjacentHTML('beforeend', row()); };
    const dl = $('#poDel', el); if (dl) dl.onclick = () => { remove('porders', id); closeSheet(); toast('تم الحذف'); };
    $('#pof', el).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const items = lines(); if (!d.supplier.trim() || !items.length) return toast('اكتب المورد وصنف واحد على الأقل');
      const no = o.no || (S.porders.reduce((a, x) => Math.max(a, x.no || 0), 0) + 1);
      put('porders', o.id || uid(), {no, at: new Date(d.date + 'T12:00').getTime(), supplier: d.supplier.trim(), items, total: sum(), note: d.note.trim(), status: d.status || o.status || 'open', by: me.name}); closeSheet(); };
  });
}
function poReceive(id) {
  const o = S.porders.find(x => x.id === id); if (!o) return;
  purForm(null, {supplier: o.supplier, desc: `أمر شراء PO-${String(o.no).padStart(4, '0')}: ${o.items.map(i => i.qty + '× ' + i.desc).join('، ')}`, amount: o.total, cat: 'أخرى', poId: o.id});
}

/* ---------- finance: cash boxes & banks ---------- */
const accName = id => S.accounts.find(a => a.id === id)?.name || '—';
const accBal = a => +((+a.opening || 0) + S.txns.filter(t => t.acc === a.id).reduce((x, t) => x + t.amount, 0)).toFixed(3);
const accOpts = type => { const l = S.accounts.filter(a => a.active !== false).sort((a, b) => (b.type === type) - (a.type === type)); return `<option value="">لا تسجّل</option>` + l.map((a, i) => `<option value="${a.id}" ${i === 0 && a.type === type ? 'selected' : ''}>${esc(a.name)}</option>`).join(''); };
const TX_KIND = {deposit: 'إيداع', withdraw: 'سحب', transfer: 'تحويل', close: 'إقفال يومي', purchase: 'فاتورة شراء', expense: 'مصروف', opening: 'رصيد افتتاحي'};
function vFinance() {
  const acc = S.accounts.slice().sort((a, b) => (a.type > b.type) - (a.type < b.type) || a.at - b.at);
  const tot = t => acc.filter(a => a.type === t).reduce((x, a) => x + accBal(a), 0);
  const recent = S.txns.slice().sort((a, b) => b.at - a.at).slice(0, 15);
  return PH('الخزائن والبنوك', 'أرصدة النقد والبنوك، الإيداع والسحب والتحويل', `<div class="row"><button class="btn" data-act="tx-new" data-k="transfer"><i data-lucide="arrow-left-right"></i> تحويل</button><button class="btn" data-act="tx-new" data-k="withdraw"><i data-lucide="minus"></i> سحب</button><button class="btn" data-act="tx-new" data-k="deposit"><i data-lucide="plus"></i> إيداع</button><button class="btn pri" data-act="acc-new"><i data-lucide="banknote"></i> إضافة خزينة أو بنك</button></div>`) +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="wallet"></i> إجمالي الرصيد</span><span class="v">${omr(tot('cash') + tot('bank'))}<small>${cur()}</small></span></div><div class="card kpi"><span class="l"><i data-lucide="banknote"></i> الخزائن (نقدي)</span><span class="v">${omr(tot('cash'))}<small>${cur()}</small></span></div><div class="card kpi"><span class="l"><i data-lucide="landmark"></i> البنوك</span><span class="v">${omr(tot('bank'))}<small>${cur()}</small></span></div></div>
  ${acc.length ? `<div class="board">${acc.map(a => `<article class="card ord acc-card" style="border-inline-start-color:${a.type === 'bank' ? 'var(--maroon)' : 'var(--green)'}"><div class="row"><span class="avatar"><i data-lucide="${a.type === 'bank' ? 'landmark' : 'banknote'}"></i></span><div class="sp"><b>${esc(a.name)}</b><div class="small mute">${a.type === 'bank' ? 'حساب بنكي' : 'خزينة'}${a.bank ? ' · ' + esc(a.bank) : ''}${a.active === false ? ' · موقوف' : ''}</div>${a.iban ? `<div class="small mute" dir="ltr" style="text-align:end">${esc(a.iban)}</div>` : ''}</div><button class="btn sm icon ghost" data-act="acc-edit" data-id="${a.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button></div>
  <div class="row"><span class="mute small">الرصيد</span><span class="sp"></span><b class="num" style="font-size:22px">${money(accBal(a))}</b></div><button class="btn block" data-act="acc-stmt" data-id="${a.id}"><i data-lucide="scroll-text"></i> كشف الحساب</button></article>`).join('')}</div>` : '<div class="card"><div class="empty">ما فيه خزائن أو بنوك. اضغط «إضافة خزينة أو بنك» وابدأ بالخزينة الرئيسية (درج الكاشير)</div></div>'}
  ${recent.length ? `<div class="card" style="margin-top:14px"><div class="pad"><h3>آخر الحركات</h3></div><div class="scroll"><table class="tbl stack"><thead><tr><th>التاريخ</th><th>الحساب</th><th>النوع</th><th>البيان</th><th class="n">المبلغ</th></tr></thead><tbody>${recent.map(t => `<tr><td>${fmtDate(t.at)}</td><td>${esc(accName(t.acc))}</td><td><span class="pill g">${TX_KIND[t.kind] || ''}</span></td><td class="small">${esc(t.note || '')}</td><td class="n" style="color:${t.amount < 0 ? 'var(--maroon-t)' : 'var(--ok)'}"><b class="num" dir="ltr">${t.amount < 0 ? '-' : '+'}${omr(Math.abs(t.amount))}</b></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}
function accForm(id) {
  const a = S.accounts.find(x => x.id === id) || {name: '', type: 'cash', bank: '', iban: '', opening: 0, active: true};
  sheet(`${sh(id ? 'تعديل ' + esc(a.name) : 'إضافة خزينة أو بنك')}<form id="acf" class="sec" novalidate>
  <div class="seg" id="acT">${[['cash', 'خزينة (نقدي)'], ['bank', 'حساب بنكي']].map(([k, n]) => `<button type="button" data-t="${k}" class="${a.type === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <label class="f">الاسم<input class="in" name="name" value="${esc(a.name)}" placeholder="الخزينة الرئيسية" required></label>
  <div class="grid2 bankonly" ${a.type === 'bank' ? '' : 'hidden'}><label class="f">اسم البنك<input class="in" name="bank" value="${esc(a.bank || '')}" placeholder="بنك مسقط"></label><label class="f">رقم الحساب / IBAN<input class="in" name="iban" dir="ltr" value="${esc(a.iban || '')}"></label></div>
  <label class="f">الرصيد الافتتاحي (${cur()})<input class="in" name="opening" inputmode="decimal" dir="ltr" value="${esc(a.opening || 0)}"></label>
  ${id ? `<label class="chk"><input type="checkbox" name="active" ${a.active !== false ? 'checked' : ''}> فعّال</label>` : ''}
  <button class="btn pri block"><i data-lucide="check"></i> حفظ</button></form>`, el => {
    let type = a.type;
    $('#acT', el).onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; type = b.dataset.t; [...$('#acT', el).children].forEach(x => x.classList.toggle('on', x === b)); $('.bankonly', el).hidden = type !== 'bank'; };
    $('#acf', el).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); if (!d.name.trim()) return toast('اكتب الاسم');
      put('accounts', a.id || uid(8), {name: d.name.trim(), type, bank: type === 'bank' ? d.bank.trim() : '', iban: type === 'bank' ? d.iban.trim() : '', opening: +d.opening || 0, active: id ? !!d.active : true, at: a.at || Date.now()}); closeSheet(); toast('تم الحفظ'); };
  });
}
function txForm(kind) {
  if (!S.accounts.length) return toast('أضف خزينة أو بنك أول');
  const opts = S.accounts.filter(a => a.active !== false).map(a => `<option value="${a.id}">${esc(a.name)} (${omr(accBal(a))})</option>`).join('');
  const T = {deposit: 'إيداع', withdraw: 'سحب', transfer: 'تحويل بين الحسابات'}[kind];
  sheet(`${sh(T)}<form id="txf" class="sec" novalidate>
  <div class="grid2"><label class="f">${kind === 'transfer' ? 'من' : 'الحساب'}<select class="in" name="acc">${opts}</select></label>${kind === 'transfer' ? `<label class="f">إلى<select class="in" name="to">${opts}</select></label>` : `<label class="f">التاريخ<input class="in" type="date" name="date" value="${today()}"></label>`}</div>
  <label class="f">المبلغ (${cur()})<input class="in" name="amount" inputmode="decimal" dir="ltr" required></label>
  <label class="f">البيان<input class="in" name="note" placeholder="${kind === 'withdraw' ? 'مصروف نثري' : kind === 'deposit' ? 'إيداع من المالك' : 'إيداع النقد في البنك'}"></label>
  <button class="btn pri block"><i data-lucide="check"></i> تسجيل</button></form>`, el => {
    if (kind === 'transfer') { const t = $('[name=to]', el); if (t.options.length > 1) t.selectedIndex = 1; }
    $('#txf', el).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const v = +d.amount; if (!(v > 0)) return toast('اكتب المبلغ');
      if (kind === 'transfer' && d.acc === d.to) return toast('اختر حسابين مختلفين');
      const at = d.date ? new Date(d.date + 'T' + new Date().toTimeString().slice(0, 5)).getTime() : Date.now(); const ref = uid(10); const base = {at, kind, by: me.name, ref};
      try { const b = F.writeBatch(db);
        if (kind === 'transfer') { b.set(F.doc(db, 'txns', ref + '-o'), {...base, acc: d.acc, amount: -v, note: `تحويل إلى ${accName(d.to)}${d.note ? ' · ' + d.note : ''}`}); b.set(F.doc(db, 'txns', ref + '-i'), {...base, acc: d.to, amount: v, note: `تحويل من ${accName(d.acc)}${d.note ? ' · ' + d.note : ''}`}); }
        else b.set(F.doc(db, 'txns', ref), {...base, acc: d.acc, amount: kind === 'withdraw' ? -v : v, note: d.note.trim()});
        await b.commit(); audit('إضافة', 'حركة مالية: ' + ({deposit: 'إيداع', withdraw: 'سحب', transfer: 'تحويل'}[kind] || kind) + ' · ' + accName(d.acc), omr(v)); closeSheet(); toast('تم التسجيل'); } catch (er) { fail(er); }
    };
  });
}
function accStmt(id) {
  const a = S.accounts.find(x => x.id === id); if (!a) return;
  let run = +a.opening || 0; const rows = S.txns.filter(t => t.acc === id).sort((x, y) => x.at - y.at).map(t => { run += t.amount; return {...t, run}; }).reverse();
  sheet(`${sh('كشف حساب: ' + esc(a.name))}<div class="sec"><div class="tot"><div><span>الرصيد الافتتاحي</span>${money(+a.opening || 0)}</div><div><span>داخل</span>${money(rows.filter(t => t.amount > 0).reduce((x, t) => x + t.amount, 0))}</div><div><span>خارج</span>${money(-rows.filter(t => t.amount < 0).reduce((x, t) => x + t.amount, 0))}</div><div class="g"><span>الرصيد الحالي</span>${money(accBal(a))}</div></div>
  ${rows.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="n">المبلغ</th><th class="n">الرصيد</th><th></th></tr></thead><tbody>${rows.map(t => `<tr><td class="small">${fmtDate(t.at)}</td><td class="small"><span class="pill g">${TX_KIND[t.kind] || ''}</span> ${esc(t.note || '')}</td><td class="n" style="color:${t.amount < 0 ? 'var(--maroon-t)' : 'var(--ok)'}">${t.amount < 0 ? '-' : '+'}${omr(Math.abs(t.amount))}</td><td class="n">${omr(t.run)}</td><td class="n">${['deposit', 'withdraw', 'transfer'].includes(t.kind) && can('finance') ? `<button class="btn sm icon ghost" data-act="tx-del" data-id="${t.id}" aria-label="حذف"><i data-lucide="trash-2"></i></button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">لا توجد حركات</div>'}</div>`);
}

/* ---------- customers ---------- */
function custList() {
  const m = new Map();
  const hid = {}; /* a deleted customer keeps a hidden marker, so their older orders don't bring them back */
  S.customers.forEach(c => { const k = phoneIntl(c.phone) || c.id; if (c.hidden) { hid[k] = c.hidden; return; } m.set(k, {key: k, id: c.id, name: c.name, phone: c.phone, note: c.note || '', os: []}); });
  S.orders.filter(valid).forEach(o => { const k = phoneIntl(o.phone); if (k.length < 11 || o.at <= (hid[k] || 0)) return; if (!m.has(k)) m.set(k, {key: k, name: o.name, phone: o.phone, os: []}); const c = m.get(k); c.os.push(o); if (o.name) c.name = c.name || o.name; });
  return [...m.values()].map(c => ({c, s: {n: c.os.length, spent: c.os.reduce((a, o) => a + amt(o), 0), last: c.os.reduce((a, o) => Math.max(a, o.at), 0), car: c.os.length ? c.os[c.os.length - 1].car : null}}));
}

function vCustomers() {
  const L = 0; const ptsOf = c => (S.customers.find(x => x.id === c.key) || {}).points || 0;
  const all = custList(); const list = all.filter(x => !q || ((x.c.name || '') + x.c.phone).includes(q)).sort((a, b) => b.s.spent - a.s.spent);
  return PH('العملاء', `${all.length} عميل · آخر 35 يوم${LP.on ? ` · ${LP.rate} نقطة لكل ريال` : ''}`, `<button class="btn pri" data-act="cust-new"><i data-lucide="user-plus"></i> عميل</button>`) +
  `<div class="row" style="margin-bottom:14px"><input class="in" id="q" placeholder="بحث بالاسم أو الرقم" value="${esc(q)}" style="max-width:360px"></div>
  ${list.length ? `<div class="clist">${list.map(({c, s}) => { const prog = L ? s.n % L : 0; const earned = L ? Math.floor(s.n / L) : 0; const car = s.car ? [s.car.color, s.car.type].filter(Boolean).join(' ') : ''; return `<div class="card ccard"><div class="row" style="flex-wrap:nowrap"><span class="avatar">${esc((c.name || '?')[0])}</span><div class="sp" style="min-width:0"><b>${esc(c.name || 'زبون')}</b><div class="small mute" dir="ltr" style="text-align:end">${esc(c.phone || '')}</div></div>${c.phone ? `<a class="btn sm icon wa" href="${esc(waLink(c.phone, `هلا ${c.name || ''} 👋`))}" target="_blank" rel="noopener" aria-label="واتساب"><i data-lucide="message-circle"></i></a>` : ''}${custBtns(c)}</div>
  <div class="cstats"><span><small>الطلبات</small><b class="num">${s.n}</b></span><span><small>الإنفاق</small><b class="num">${omr(s.spent)}</b></span><span><small>آخر زيارة</small><b>${s.last ? fmtDate(s.last) : '—'}</b></span>${LP.on ? `<span><small>النقاط</small><b class="okc num">${ptsOf(c)}</b></span>` : ''}</div>${car ? `<div class="small mute row" style="gap:6px"><i data-lucide="car" style="width:16px;height:16px"></i>${esc(car)}</div>` : ''}</div>`; }).join('')}</div>` : ''}
  <div class="card ctable">${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>العميل</th><th>الهاتف</th><th>السيارة</th><th class="n">الطلبات</th><th class="n">الإنفاق</th><th>آخر زيارة</th><th>النقاط</th><th></th></tr></thead><tbody>${list.map(({c, s}) => { const prog = L ? s.n % L : 0; const earned = L ? Math.floor(s.n / L) : 0; return `<tr><td><b>${esc(c.name)}</b></td><td dir="ltr" style="text-align:end">${esc(c.phone)}</td><td>${s.car ? esc([s.car.color, s.car.type].filter(Boolean).join(' ')) : ''}</td><td class="n">${s.n}</td><td class="n">${money(s.spent)}</td><td class="mute">${s.last ? fmtDate(s.last) : ''}</td><td>${LP.on ? `<span class="pill ok">${ptsOf(c)}</span>` : ''}</td><td class="n">${c.phone ? `<a class="btn sm icon wa" href="${esc(waLink(c.phone, `هلا ${c.name} 👋`))}" target="_blank" rel="noopener" aria-label="واتساب"><i data-lucide="message-circle"></i></a>` : ''}${custBtns(c)}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">لا يوجد عملاء</div>'}</div>`;
}
/* ---------- loyalty points ---------- */
/* An invoice was edited (newAmt) or deleted (newAmt null): move the customer's points by the difference, at the rate used when they were earned. */
async function ptsFix(o, newAmt, why) {
  if (!o.ptsDone || !o.pts) return; const k = phoneIntl(o.phone); if (k.length < 11) return;
  const n = newAmt == null || !(amt(o) > 0) ? 0 : Math.max(0, Math.floor(o.pts * newAmt / amt(o) + 1e-9)); const diff = n - o.pts; if (!diff) return;
  try { await F.runTransaction(db, async tx => { const cRef = F.doc(db, 'customers', k); const c = await tx.get(cRef); const have = +(c.data()?.points || 0);
      if (c.exists()) tx.update(cRef, {points: Math.max(0, have + diff), last: Date.now()});
      if (newAmt != null) tx.update(F.doc(db, 'orders', o.id), {pts: n});
      tx.set(F.doc(db, 'plog', uid(12)), {cust: k, at: Date.now(), pts: diff, kind: 'manual', note: `${why} رقم ${o.no}`, by: me?.name || ''}); });
  } catch (e) { console.warn('points', e.code); toast('ما قدرت أعدّل نقاط الزبون، عدّلها من نقاط الولاء'); }
}
/* Staff phone numbers earn no points. Only the owner may read every staff record, so the owner's screen copies the
   numbers of active staff onto each staff record (noPts), and each person reads the list from their own. */
const isStaffPhone = k => (me?.noPts || []).includes(k) || S.employees.some(e => e.active && phoneIntl(e.phone) === k);
function syncNoPts() {
  if (me?.role !== 'owner') return;
  const list = [...new Set(S.employees.filter(e => e.active).map(e => phoneIntl(e.phone)).filter(k => k.length >= 11))].sort(); const key = list.join();
  S.employees.filter(e => (e.noPts || []).join() !== key).forEach(e => F.updateDoc(F.doc(db, 'staff', e.id), {noPts: list}).catch(er => console.warn('noPts', er.code)));
}
/* One award per order: the history line's id comes from the order, and the rules let a line be created but never
   rewritten, so a second press (or a second device) is refused as a whole and adds nothing. */
/* Points for an amount. Rounded first: 1.150 × 100 is 114.99999999999999 on a computer and would lose a point. */
const ptsFor = v => Math.floor(r3(v * LP.rate));
async function earnPoints(o) {
  const k = phoneIntl(o.phone); if (!LP.on || o.giftFor || o.ptsDone || k.length < 11 || o.status === 'cancelled') return;
  if (isStaffPhone(k)) { F.updateDoc(F.doc(db, 'orders', o.id), {ptsDone: true, pts: 0}).catch(e => console.warn('points', e.code)); return; }
  const n = ptsFor(amt(o)); if (n <= 0) return;
  try { const b = F.writeBatch(db); b.set(F.doc(db, 'customers', k), {...(o.name ? {name: o.name} : {}), phone: o.phone, points: F.increment(n), earned: F.increment(n), last: Date.now()}, {merge: true});
    b.update(F.doc(db, 'orders', o.id), {ptsDone: true, pts: n}); b.set(F.doc(db, 'plog', 'earn-' + o.id), {cust: k, at: Date.now(), pts: n, kind: 'earn', note: `طلب رقم ${o.no}`, by: me?.name || ''}); await b.commit(); } catch (e) { console.warn('points', e.code); }
}
function vLoyalty() {
  const cs = S.customers.filter(c => (c.points || 0) > 0 || (!c.hidden && c.earned)).sort((a, b) => (b.points || 0) - (a.points || 0));
  const out = cs.reduce((a, c) => a + (c.points || 0), 0); const val = LP.redeemPts ? out / LP.redeemPts * LP.redeemVal : 0;
  return PH('نقاط الولاء', 'الزبون يكسب نقاط مع كل طلب يتسلّمه، ويستبدلها بخصم', `<button class="btn pri" data-act="pts-adj"><i data-lucide="plus"></i> إضافة نقاط</button>`) +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="star"></i> نقاط عند الزبائن</span><span class="v">${out}</span><span class="small" style="color:#dbeaf6">قيمتها ${omr(val)} ${cur()}</span></div><div class="card kpi"><span class="l"><i data-lucide="users"></i> أعضاء البرنامج</span><span class="v">${cs.length}</span></div><div class="card kpi"><span class="l"><i data-lucide="${LP.on ? 'toggle-right' : 'toggle-left'}"></i> البرنامج</span><span class="v" style="font-size:20px">${LP.on ? 'مفعّل' : 'موقوف'}</span></div></div>
  <div class="card pad" style="margin-bottom:14px"><h3 style="margin-top:0"><i data-lucide="settings-2"></i> إعدادات النقاط</h3><form id="lpf" class="grid3" style="align-items:end">
  <label class="chk"><input type="checkbox" name="on" ${LP.on ? 'checked' : ''}> تفعيل نقاط الولاء</label>
  <label class="f">نقاط لكل 1 ${cur()}<input class="in" name="rate" inputmode="decimal" dir="ltr" value="${esc(LP.rate)}"></label>
  <div class="grid2"><label class="f">كل كم نقطة<input class="in" name="redeemPts" inputmode="numeric" dir="ltr" value="${esc(LP.redeemPts)}"></label><label class="f">= خصم (${cur()})<input class="in" name="redeemVal" inputmode="decimal" dir="ltr" value="${esc(LP.redeemVal)}"></label></div>
  <button class="btn pri">حفظ الإعدادات</button></form><p class="small mute" style="margin:8px 0 0">مثال: ${LP.rate} نقطة لكل ريال، يعني طلب بـ 2 ${cur()} يعطي ${Math.floor(2 * LP.rate)} نقطة. وكل ${LP.redeemPts} نقطة = ${omr(LP.redeemVal)} ${cur()} خصم.</p></div>
  <div class="card">${cs.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>العميل</th><th>الهاتف</th><th class="n">النقاط</th><th class="n">تساوي</th><th class="n">مكتسبة</th><th></th></tr></thead><tbody>${cs.map(c => `<tr><td><b>${esc(c.name || 'زبون')}</b></td><td dir="ltr" style="text-align:end">${esc(c.phone || '')}</td><td class="n"><b class="num">${c.points || 0}</b></td><td class="n">${omr((c.points || 0) / (LP.redeemPts || 1) * LP.redeemVal)}</td><td class="n mute">${c.earned || 0}</td><td class="n" style="white-space:nowrap">${(c.points || 0) >= LP.redeemPts ? `<button class="btn sm acc" data-act="pts-redeem" data-id="${c.id}"><i data-lucide="ticket-percent"></i> استبدال</button>` : ''}<button class="btn sm icon ghost" data-act="pts-adj" data-id="${c.id}" aria-label="تعديل النقاط"><i data-lucide="diff"></i></button><button class="btn sm icon ghost" data-act="pts-log" data-id="${c.id}" aria-label="السجل"><i data-lucide="history"></i></button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">ما فيه نقاط بعد. الزبون يكسب نقاط أول ما يتسلّم طلبه</div>'}</div>`;
}
function ptsAdj(id) {
  const c = S.customers.find(x => x.id === id);
  sheet(`${sh(c ? 'نقاط ' + esc(c.name || '') : 'إضافة نقاط')}<form id="paf" class="sec" novalidate>
  ${c ? `<div class="tot"><div class="g" style="border:0;margin:0;padding:0"><span>الرصيد الحالي</span><b>${c.points || 0} نقطة</b></div></div>` : `<div class="grid2"><label class="f">اسم العميل<input class="in" name="name"></label><label class="f">رقم الواتساب<input class="in" name="phone" dir="ltr" inputmode="tel" required></label></div>`}
  <div class="seg" id="paT"><button type="button" class="on" data-s="1">إضافة</button><button type="button" data-s="-1">خصم</button></div>
  <label class="f">عدد النقاط<input class="in" name="pts" inputmode="numeric" dir="ltr" required></label><label class="f">السبب<input class="in" name="note" placeholder="تعويض، هدية، تصحيح…"></label>
  <button class="btn pri block"><i data-lucide="check"></i> حفظ</button></form>`, el => {
    let sign = 1; $('#paT', el).onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; sign = +b.dataset.s; [...$('#paT', el).children].forEach(x => x.classList.toggle('on', x === b)); };
    $('#paf', el).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const n = Math.round(+d.pts || 0); if (!(n > 0)) return toast('اكتب عدد النقاط');
      const k = c ? c.id : phoneIntl(d.phone || ''); if (!c && k.length < 11) return toast('اكتب رقم واتساب صحيح');
      if (sign < 0 && n > (c?.points || 0)) return toast('النقاط أكثر من رصيد العميل');
      try { const b = F.writeBatch(db); b.set(F.doc(db, 'customers', k), {...(c ? {} : {name: (d.name || '').trim(), phone: d.phone.trim()}), points: F.increment(sign * n), ...(sign > 0 ? {earned: F.increment(n)} : {})}, {merge: true});
        b.set(F.doc(db, 'plog', uid(12)), {cust: k, at: Date.now(), pts: sign * n, kind: 'manual', note: d.note.trim(), by: me.name}); await b.commit(); audit('تعديل', 'نقاط ولاء ' + (c?.phone || d.phone || k), (sign > 0 ? '+' : '-') + n + ' نقطة'); closeSheet(); toast('تم الحفظ'); } catch (er) { fail(er); }
    };
  });
}
function ptsRedeem(id) {
  const c = S.customers.find(x => x.id === id); if (!c) return; const times = Math.floor((c.points || 0) / LP.redeemPts); if (!times) return toast('النقاط ما تكفي');
  sheet(`${sh('استبدال نقاط ' + esc(c.name || ''))}<form id="prf2" class="sec" novalidate><div class="tot"><div><span>رصيده</span><b>${c.points} نقطة</b></div><div class="g"><span>كل ${LP.redeemPts} نقطة</span>${money(LP.redeemVal)}</div></div>
  <label class="f">كم مرة يستبدل؟ (حد أعلى ${times})<input class="in" name="t" inputmode="numeric" dir="ltr" value="${times}"></label>
  <p class="small mute" style="margin:0">يطلع له كوبون خصم يستخدمه مرة وحدة، وترسله له على الواتساب.</p><button class="btn acc block"><i data-lucide="ticket-percent"></i> أنشئ الكوبون</button></form>`, el => {
    $('#prf2', el).onsubmit = async e => { e.preventDefault(); const t = Math.min(times, Math.max(1, Math.round(+new FormData(e.target).get('t') || 1))); const pts = t * LP.redeemPts, value = +(t * LP.redeemVal).toFixed(3);
      const cc = 'LP' + code(6); const exp = new Date(); exp.setMonth(exp.getMonth() + 3);
      try { const b = F.writeBatch(db); b.set(F.doc(db, 'coupons', cc), {type: 'amount', value, min: 0, max: 1, expires: dayKey(exp), note: `نقاط ولاء: ${c.name || c.phone}`, active: true, used: 0});
        b.update(F.doc(db, 'customers', c.id), {points: F.increment(-pts), redeemed: F.increment(pts)}); b.set(F.doc(db, 'plog', uid(12)), {cust: c.id, at: Date.now(), pts: -pts, kind: 'redeem', note: `كوبون ${cc} بقيمة ${omr(value)} ${cur()}`, by: me.name}); await b.commit(); audit('استبدال نقاط', 'عميل ' + (c.phone || c.id), pts + ' نقطة ← كوبون ' + cc);
        const url = baseURL() + '#coupon-' + cc; const msg = `هلا ${c.name || ''} 👋 استبدلنا ${pts} نقطة من نقاطك في ${cafeName()} بخصم ${omr(value)} ${cur()} ☕\nاطلب من هنا والخصم يتفعّل تلقائياً: ${url}`;
        sheet(`${sh('الكوبون جاهز')}<div class="sec" style="text-align:center"><div class="pill ok" style="margin:auto">خصم ${omr(value)} ${cur()}</div><div class="linkbox"><code>${esc(url)}</code><button class="btn sm" data-copy="${esc(url)}"><i data-lucide="copy"></i></button></div>${c.phone ? `<a class="btn wa block" href="${esc(waLink(c.phone, msg))}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i> أرسله على الواتساب</a>` : ''}</div>`);
      } catch (er) { fail(er); }
    };
  });
}
function ptsLog(id) {
  const c = S.customers.find(x => x.id === id); const rows = S.plog.filter(l => l.cust === id).sort((a, b) => b.at - a.at);
  sheet(`${sh('سجل نقاط ' + esc(c?.name || ''))}<div class="sec">${rows.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="n">النقاط</th></tr></thead><tbody>${rows.map(l => `<tr><td class="small">${fmtDate(l.at)}</td><td class="small">${esc(l.note || '')}${l.by ? ` <span class="mute">· ${esc(l.by)}</span>` : ''}</td><td class="n" dir="ltr" style="color:${l.pts < 0 ? 'var(--maroon-t)' : 'var(--ok)'}"><b>${l.pts > 0 ? '+' : ''}${l.pts}</b></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">لا يوجد سجل</div>'}</div>`);
}
const custBtns = c => `<span class="row" style="gap:4px;flex-wrap:nowrap;display:inline-flex"><button class="btn sm icon" data-act="cust-edit" data-id="${esc(c.key)}" aria-label="تعديل"><i data-lucide="pencil"></i></button><button class="btn sm icon" data-act="cust-del" data-id="${esc(c.key)}" aria-label="حذف"><i data-lucide="trash-2"></i></button></span>`;
const custOf = k => custList().find(x => x.c.key === k)?.c;
function custForm(k) {
  const c = k ? custOf(k) : null; if (k && !c) return;
  sheet(`${sh(c ? 'تعديل العميل' : 'عميل جديد')}<form id="cf" class="sec" novalidate><label class="f">الاسم<input class="in" name="name" required value="${esc(c?.name || '')}"></label><label class="f">رقم الواتساب<input class="in" name="phone" dir="ltr" inputmode="tel" value="${esc(c?.phone || '')}"></label><label class="f">ملاحظة<input class="in" name="note" value="${esc(c?.note || '')}"></label><button class="btn pri block">حفظ</button></form>`, el => {
    $('#cf', el).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); if (!d.name.trim()) return toast('الرجاء إدخال الاسم');
      const nk = phoneIntl(d.phone).length >= 11 ? phoneIntl(d.phone) : (c ? (c.id || c.key) : uid()); const data = {name: d.name.trim(), phone: d.phone.trim(), note: d.note.trim(), hidden: 0};
      if (!c) { put('customers', nk, {...data, created: Date.now()}); closeSheet(); return; }
      const old = c.id || c.key;
      if (nk === old) { put('customers', old, data); closeSheet(); toast('تم الحفظ'); return; }
      /* new number: move the customer (and their points) to the new number, and hide the old one */
      try { const prev = S.customers.find(x => x.id === old) || {}; const {id: _i, ...keep} = prev; const b = F.writeBatch(db); b.set(F.doc(db, 'customers', nk), {...keep, ...data, created: prev.created || Date.now()}, {merge: true}); b.set(F.doc(db, 'customers', old), {name: '', note: '', points: 0, hidden: Date.now(), movedTo: nk}, {merge: true}); await b.commit(); audit('تعديل', 'عميل ' + (c.phone || old) + ' ← ' + d.phone.trim()); closeSheet(); toast('تم الحفظ'); } catch (er) { fail(er); }
    };
  });
}
function custDel(k) {
  const c = custOf(k); if (!c) return; const pts = (S.customers.find(x => x.id === k) || {}).points || 0;
  sheet(`${sh('حذف العميل')}<div class="sec"><p style="margin:0">متأكد تبي تحذف <b>${esc(c.name || c.phone || 'العميل')}</b>${pts ? ` ونقاطه (<b>${pts}</b> نقطة)` : ''}؟ فواتيره القديمة تبقى في المبيعات، ولو طلب مرة ثانية يرجع يظهر في القائمة.</p><div class="row"><button class="btn sp" data-close>لا</button><button class="btn acc sp" id="cdOk"><i data-lucide="trash-2"></i> نعم، احذف</button></div></div>`, el => {
    $('#cdOk', el).onclick = async () => { try { await F.setDoc(F.doc(db, 'customers', c.id || k), {name: '', note: '', points: 0, hidden: Date.now()}, {merge: true}); audit('حذف', 'عميل ' + (c.name || '') + ' ' + (c.phone || ''), pts ? pts + ' نقطة' : ''); closeSheet(); toast('تم حذف العميل'); } catch (er) { fail(er); } };
  });
}

/* ---------- products ---------- */
/* Products page: one compact card per item, with a search box and category chips (filtered in place, no re-render). */
const pf = {q: '', cat: ''};
const pfMatch = (p, q) => !q || (p.name + ' ' + (p.nameEn || '')).toLowerCase().includes(q);
function pfApply() {
  const q = pf.q.trim().toLowerCase();
  document.querySelectorAll('.pcsec').forEach(sec => { let n = 0;
    sec.querySelectorAll('.pc').forEach(c => { const on = !q || c.dataset.pq.includes(q); c.hidden = !on; if (on) n++; });
    sec.hidden = (pf.cat && sec.dataset.pc !== pf.cat) || (q && !n); });
  document.querySelectorAll('[data-pcat]').forEach(b => b.classList.toggle('on', b.dataset.pcat === pf.cat));
  const e = $('#pcNone'); if (e) e.hidden = !!document.querySelector('.pcsec:not([hidden])');
}
function vProducts() {
  const q = pf.q.trim().toLowerCase(), cost = can('cost');
  const card = p => { const mg = p.price ? Math.round((1 - p.cost / (p.price / (1 + (S.settings.vat ?? 5) / 100))) * 100) : 0;
    return `<div class="pc ${p.active ? '' : 'off'}" data-pq="${esc((p.name + ' ' + (p.nameEn || '')).toLowerCase())}" ${pfMatch(p, q) ? '' : 'hidden'}>
    <div class="pc-img">${p.img ? `<img src="${esc(p.img)}" alt="" decoding="async">` : `<span class="noimg"><i data-lucide="image"></i>بدون صورة</span>`}</div>
    <div class="pc-mid"><b class="pc-nm">${esc(p.name)}</b><div class="pc-pr">${money(p.price)}</div>
    <div class="pc-meta">${cost ? `<span>التكلفة ${omr(p.cost)}</span><span>الهامش ${mg}%</span>` : ''}${hasQty(p) ? `<span class="${isOut(p) ? 'r' : 'g'}">${isOut(p) ? 'غير متوفر' : 'باقي ' + leftOf(p)}</span>` : ''}</div></div>
    <div class="pc-side"><label class="tgl" title="متاح"><input type="checkbox" data-avail="${p.id}" ${p.active ? 'checked' : ''}><i></i></label><span class="pc-st">${p.active ? 'متاح' : 'مخفي'}</span><button class="btn sm icon ghost" data-prod="${p.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button></div></div>`; };
  let vis = 0;
  const secs = S.cats.map(c => { const ps = S.products.filter(p => p.cat === c.id); const n = ps.filter(p => pfMatch(p, q)).length; const show = !((pf.cat && pf.cat !== c.id) || (q && !n)); if (show) vis++;
    return `<section class="pcsec" data-pc="${c.id}" ${show ? '' : 'hidden'}><h3 class="pch">${esc(c.name)} <small>${ps.length} أصناف</small></h3><div class="pcl">${ps.map(card).join('') || '<p class="mute small">لا أصناف</p>'}</div></section>`; }).join('');
  return PH('الأصناف والأقسام', cost ? 'الأسعار شاملة الضريبة · التكلفة تُستخدم لحساب الربح' : 'الأسعار شاملة الضريبة', `<div class="row"><button class="btn" data-act="cat-new"><i data-lucide="folder-plus"></i> إضافة قسم</button><button class="btn pri" data-act="prod-new"><i data-lucide="plus"></i> صنف جديد</button></div>`) +
  `<div class="pcbar"><label class="pcq"><i data-lucide="search"></i><input class="in" id="pcQ" type="search" placeholder="ابحث عن صنف…" value="${esc(pf.q)}"></label>
  <div class="chips pcchips"><button type="button" class="chip ${pf.cat ? '' : 'on'}" data-pcat="">الكل</button>${S.cats.map(c => `<button type="button" class="chip ${pf.cat === c.id ? 'on' : ''}" data-pcat="${c.id}">${esc(c.name)}</button>`).join('')}</div></div>` +
  secs + `<p class="mute" id="pcNone" ${vis ? 'hidden' : ''}>ما في صنف بهذا الاسم</p>`;
}
/* Square photo cropper: drag to move, slider or pinch to zoom. Saves a 420×420 photo. */
function cropImage(src, done) {
  const L = document.createElement('div'); L.className = 'cropper';
  L.innerHTML = `<div class="crop-card"><b>قص الصورة</b><div class="crop-vp"><img draggable="false" alt=""><span class="crop-grid"></span></div>
  <label class="f">التكبير<input type="range" min="1" max="4" step="0.01" value="1"></label><span class="mute small" style="text-align:center">اسحب الصورة عشان تحرّكها</span>
  <div class="row"><button type="button" class="btn sp" data-c="0">إلغاء</button><button type="button" class="btn pri sp" data-c="1"><i data-lucide="check"></i> تم</button></div></div>`;
  document.body.appendChild(L); icons();
  const vp = $('.crop-vp', L), im = $('img', L), rg = $('input', L);
  let V = 0, base = 1, z = 1, x = 0, y = 0, w = 0, h = 0;
  const sc = () => base * z;
  const clamp = () => { const s = sc(); x = Math.min(0, Math.max(V - w * s, x)); y = Math.min(0, Math.max(V - h * s, y)); };
  const draw = () => { clamp(); im.style.transform = `translate(${x}px,${y}px) scale(${sc()})`; };
  const zoomTo = nz => { nz = Math.max(1, Math.min(4, nz)); const s0 = sc(), cx = (V / 2 - x) / s0, cy = (V / 2 - y) / s0; z = nz; x = V / 2 - cx * sc(); y = V / 2 - cy * sc(); rg.value = z; draw(); };
  im.onload = () => { V = vp.clientWidth; w = im.naturalWidth; h = im.naturalHeight; im.style.width = w + 'px'; im.style.height = h + 'px'; base = V / Math.min(w, h); x = (V - w * base) / 2; y = (V - h * base) / 2; draw(); };
  im.src = src;
  rg.oninput = () => zoomTo(+rg.value);
  const pts = new Map(); let last = null, pinch = 0;
  vp.onpointerdown = e => { try { vp.setPointerCapture(e.pointerId); } catch (er) {} pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]) / z; } };
  vp.onpointermove = e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; zoomTo(Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch); return; }
    x += e.clientX - last[0]; y += e.clientY - last[1]; last = [e.clientX, e.clientY]; draw(); };
  vp.onpointerup = vp.onpointercancel = e => { pts.delete(e.pointerId); const r = [...pts.values()][0]; if (r) last = r; };
  vp.onwheel = e => { e.preventDefault(); zoomTo(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); };
  L.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return;
    if (b.dataset.c === '1' && w) { const s = sc(), c = document.createElement('canvas'); c.width = c.height = 420; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 420, 420); g.drawImage(im, -x / s, -y / s, V / s, V / s, 0, 0, 420, 420); done(c.toDataURL('image/jpeg', .76)); }
    L.remove(); };
}
/* Option groups editor (size, milk, sugar, extras...): names, prices, default, hide, add, delete.
   It sits inside the item form. W is a working copy from optOut(); it is saved with optSave(W) when the item is saved. */
const oeRow = (k, g, c, i) => c.del ? '' : `<div class="oe-c ${c.off ? 'off' : ''}">${g.multi ? '<span></span>' : `<label class="oe-def" title="الافتراضي"><input type="radio" name="def-${k}" data-oe="def" data-k="${k}" data-i="${i}" ${+g.def === i ? 'checked' : ''}></label>`}<input class="in" data-oe="n" data-k="${k}" data-i="${i}" value="${esc(c.n)}" placeholder="الاسم"><input class="in" dir="ltr" data-oe="en" data-k="${k}" data-i="${i}" value="${esc(c.en)}" placeholder="English"><input class="in oe-p" dir="ltr" inputmode="decimal" data-oe="p" data-k="${k}" data-i="${i}" value="${c.p ? omr(c.p) : ''}" placeholder="0.000"><button type="button" class="btn sm icon ghost" data-oe-hide="${k}:${i}" aria-label="${c.off ? 'إظهار' : 'إخفاء'}" title="${c.off ? 'مخفي، اضغط للإظهار' : 'ظاهر، اضغط للإخفاء'}"><i data-lucide="${c.off ? 'eye-off' : 'eye'}"></i></button><button type="button" class="btn sm icon ghost" data-oe-del="${k}:${i}" aria-label="حذف"><i data-lucide="trash-2"></i></button></div>`;
const oeGroup = (W, k) => { const g = W.g[k]; return `<div class="grid2"><label class="f">اسم المجموعة<input class="in" data-oe="gn" data-k="${k}" value="${esc(g.n)}"></label><label class="f">بالإنجليزي<input class="in" dir="ltr" data-oe="gen" data-k="${k}" value="${esc(g.en)}"></label></div>
    <div class="row"><select class="in" style="width:auto" data-oe="multi" data-k="${k}"><option value="0" ${g.multi ? '' : 'selected'}>الزبون يختار واحد</option><option value="1" ${g.multi ? 'selected' : ''}>يختار أكثر من واحد (اختياري)</option></select><span class="sp"></span>
    <button type="button" class="btn sm ${g.off ? '' : 'ghost'}" data-oe-ghide="${k}"><i data-lucide="${g.off ? 'eye-off' : 'eye'}"></i> ${g.off ? 'مخفية للكل' : 'ظاهرة'}</button><button type="button" class="btn sm icon ghost" data-oe-gdel="${k}" aria-label="حذف المجموعة"><i data-lucide="trash-2"></i></button></div>
    <div class="oe-h mute small">${g.multi ? '<span></span>' : '<span>افتراضي</span>'}<span>الخيار</span><span>English</span><span>السعر +/-</span></div>${g.v.map((c, i) => oeRow(k, g, c, i)).join('')}
    <div class="row"><button type="button" class="btn sm" data-oe-add="${k}"><i data-lucide="plus"></i> خيار</button><span class="sp"></span><button type="button" class="btn sm pri" data-oe-done="${k}"><i data-lucide="check"></i> تم</button></div>
    <span class="mute small">السعر يُضاف على سعر الصنف (بالسالب للتخفيض، مثل -0.200 للحجم الصغير).</span>`; };
const oeNewGroup = (W, own) => { const k = 'g' + uid(5); W.g[k] = {own, n: '', en: '', multi: false, def: 0, off: false, v: [{n: '', en: '', p: 0, off: false, del: false}]}; W.ord.push(k); W.dirty = true; return k; };
function oeInput(W, ev, redraw) { const t = ev.target, f = t.dataset.oe; if (!f) return; const g = W.g[t.dataset.k], i = +t.dataset.i; if (!g) return; W.dirty = true;
  if (f === 'gn') g.n = t.value; else if (f === 'gen') g.en = t.value; else if (f === 'multi') { if (ev.type === 'change') { g.multi = t.value === '1'; redraw(); } }
  else if (f === 'def') g.def = i; else if (f === 'n') g.v[i].n = t.value; else if (f === 'en') g.v[i].en = t.value; else if (f === 'p') g.v[i].p = t.value; }
/* A tap on an editor button: 'wait' (delete needs a second tap), 'gdel' (group deleted), true (handled) or false. */
function oeClick(W, fresh, b, box) { const d = b.dataset;
  if (d.oeHide) { const [k, i] = d.oeHide.split(':'); W.g[k].v[i].off = !W.g[k].v[i].off; }
  else if (d.oeDel) { const [k, i] = d.oeDel.split(':'); if (fresh.has(d.oeDel) && +i === W.g[k].v.length - 1) W.g[k].v.pop(); else W.g[k].v[i].del = true; }
  else if (d.oeAdd) { const g = W.g[d.oeAdd]; g.v.push({n: '', en: '', p: 0, off: false, del: false}); fresh.add(d.oeAdd + ':' + (g.v.length - 1)); setTimeout(() => { const ins = box.querySelectorAll(`[data-oe="n"][data-k="${d.oeAdd}"]`); ins[ins.length - 1]?.focus(); }, 30); }
  else if (d.oeGhide) W.g[d.oeGhide].off = !W.g[d.oeGhide].off;
  else if (d.oeGdel) { const k = d.oeGdel; if (d.sure !== '1') { b.dataset.sure = '1'; b.classList.add('acc'); b.classList.remove('icon', 'ghost'); b.textContent = 'اضغط مرة ثانية للحذف'; return 'wait'; } delete W.g[k]; W.ord = W.ord.filter(x => x !== k); W.dirty = true; return 'gdel'; }
  else return false;
  W.dirty = true; return true; }
function oeCheck(W) {
  for (const k of W.ord) { const g = W.g[k]; g.n = g.n.trim(); g.en = (g.en || '').trim(); if (!g.n) return 'اكتب اسم كل مجموعة';
    for (const c of g.v) { if (c.del) continue; c.n = c.n.trim(); c.en = (c.en || '').trim(); c.p = +(+String(c.p).replace(/[^\d.-]/g, '') || 0).toFixed(3); if (!c.n) return `اكتب اسم كل خيار في «${g.n}»`; }
    if (!g.v.some(c => !c.del)) return `مجموعة «${g.n}» ما فيها خيارات`;
    if (!g.multi && (g.v[g.def]?.del || !g.v[g.def])) g.def = g.v.findIndex(c => !c.del); }
  return ''; }
const optSave = W => { const {dirty, ...doc} = W; return F.setDoc(F.doc(db, 'settings', 'opts'), doc).then(() => { optIn(doc); audit('تعديل', 'الخيارات والإضافات'); }); };
const onProducts = f => { drawer = false; $('.shell')?.classList.remove('drawer'); if (route() === 'products') return f(); go('products'); setTimeout(f, 120); };
/* The form shows what is left. A new number starts a new count from now; the same number keeps the count. */
function qtyRec(p, v) {
  v = String(v ?? '').trim();
  if (v === '') return {dq: null, dqAt: null, sold: null};
  const n = Math.max(0, Math.floor(+v || 0));
  if (hasQty(p) && n === leftOf(p)) return {dq: p.dq, dqAt: p.dqAt || null, sold: p.sold || null};
  const at = Date.now(); return {dq: n, dqAt: at, sold: {at, n: 0}};
}
function prodForm(id) {
  const p = S.products.find(x => x.id === id) || {name: '', cat: S.cats[0]?.id, price: '', cost: '', desc: '', active: true};
  const pid = p.id || uid(10); /* known before saving, so new groups can belong to this item */
  const cost = can('cost'), mgOf = (pr, c) => +pr > 0 ? Math.round((1 - (+c || 0) / (+pr / (1 + (S.settings.vat ?? 5) / 100))) * 100) : null;
  const mg0 = mgOf(p.price, p.cost);
  sheet(`${sh(id ? 'تعديل الصنف' : 'صنف جديد')}<form id="prf" class="sec pform" novalidate>
  <div class="pf-ph"><div class="pf-img" id="phPrev">${p.img ? `<img src="${esc(p.img)}" alt="">` : `<label for="phIn" class="pf-noimg"><i data-lucide="image-plus"></i>اضغط لإضافة صورة</label>`}</div>
  <div class="pf-pb"><label class="btn pri" for="phIn"><i data-lucide="image-plus"></i> <span id="phLbl">${p.img ? 'تغيير الصورة' : 'إضافة صورة'}</span></label><input type="file" accept="image/*" id="phIn" hidden>
  <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn sp" id="phCrop" ${p.img ? '' : 'hidden'}><i data-lucide="crop"></i> قص</button><button type="button" class="btn sp pf-red" id="phDel" ${p.img ? '' : 'hidden'}><i data-lucide="trash-2"></i> إزالة</button></div></div></div>
  <div class="pf-card"><h4><i data-lucide="file-text"></i> معلومات الصنف</h4><div class="grid2 pf-g2"><label class="f"><span>الاسم <b class="req">*</b></span><input class="in" name="name" value="${esc(p.name)}" required></label><label class="f"><span>الاسم بالإنجليزي <b class="req">*</b></span><input class="in" name="nameEn" dir="ltr" value="${esc(p.nameEn || '')}" placeholder="Latte" required></label></div><label class="f">الوصف<input class="in" name="desc" value="${esc(p.desc)}" placeholder="مثلاً: إسبريسو مع حليب مخملي"></label>
  <details class="pf-en"><summary><i data-lucide="languages"></i> الوصف بالإنجليزي (اختياري)<i data-lucide="chevron-down" class="pf-chev"></i></summary><label class="f">الوصف بالإنجليزي<input class="in" name="descEn" dir="ltr" value="${esc(p.descEn || '')}"></label></details></div>
  <div class="pf-card"><h4><i data-lucide="wallet"></i> السعر والمخزون</h4><label class="f">القسم<select class="in" name="cat">${S.cats.map(c => `<option value="${esc(c.id)}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  <div class="grid2 pf-g2"><label class="f">السعر (${cur()})<input class="in" name="price" inputmode="decimal" dir="ltr" value="${esc(p.price)}"></label>${cost ? `<label class="f">التكلفة (${cur()})<input class="in" name="cost" inputmode="decimal" dir="ltr" value="${esc(p.cost)}"></label>` : ''}</div>
  ${cost ? `<div class="pf-mg" id="pfMg" ${mg0 === null ? 'hidden' : ''}>الهامش <b>${mg0 ?? 0}%</b></div>` : ''}
  <label class="f"><span>الكمية المتوفرة</span><input class="in" name="dq" inputmode="numeric" dir="ltr" value="${hasQty(p) ? leftOf(p) : ''}" placeholder="فاضي = بدون حد"><span class="mute small">كل طلب ينقص منها، ولما توصل صفر يصير «غير متوفر» تلقائياً. اكتب 0 عشان تخليه غير متوفر الحين.</span></label></div>
  <div class="pf-card"><h4><i data-lucide="coffee"></i> الخيارات والإضافات</h4><div id="pog" class="pog"></div><span class="mute small">هذي الخيارات لهذا الصنف بس، مثل الحجم أو نوع الحليب.</span></div>
  <div class="row pf-save"><button class="btn pri sp"><i data-lucide="check"></i> حفظ</button>${id ? `<button type="button" class="btn pf-red" data-del-prod="${id}" aria-label="حذف"><i data-lucide="trash-2"></i></button>` : ''}</div></form>`, el => {
    let img = p.img || '';
    const W = optOut(), fresh = new Set(); let edit = null;
    let og = (Array.isArray(p.og) ? p.og : catOpts(p)).filter(k => W.g[k]?.own === pid), ox = [...(p.ox || [])];
    const drawOg = () => { $('#pog', el).innerHTML = W.ord.filter(k => W.g[k]?.own === pid).map(k => { const g = W.g[k], on = og.includes(k);
      if (edit === k) return `<div class="pog-g oe-g oe">${oeGroup(W, k)}</div>`;
      return `<div class="pog-g ${on ? '' : 'off'}"><div class="row"><label class="chk sp"><input type="checkbox" data-pg="${k}" ${on ? 'checked' : ''}> <b>${esc(g.n)}</b>${g.off ? ' <span class="pill g">مخفية للكل</span>' : ''}</label><button type="button" class="btn sm ghost" data-pedit="${k}"><i data-lucide="pencil"></i> تعديل</button></div><div class="opts">${g.v.map((c, i) => c.del ? '' : `<button type="button" class="opt ${on && !ox.includes(k + ':' + i) && !c.off ? 'on' : ''}" data-px="${k}:${i}" ${c.off || !on ? 'disabled' : ''} ${c.off ? 'title="مخفي للكل"' : ''}>${esc(c.n)}${+c.p ? `<small>${c.p > 0 ? '+' : ''}${omr(c.p)}</small>` : ''}</button>`).join('')}</div></div>`; }).join('') + `<button type="button" class="btn block" data-pnew><i data-lucide="plus"></i> مجموعة خيارات جديدة</button>`; icons(); };
    drawOg();
    const pog = $('#pog', el);
    pog.oninput = pog.onchange = ev => { const c = ev.target.closest('[data-pg]'); if (c) { if (ev.type !== 'change') return; const k = c.dataset.pg; og = c.checked ? W.ord.filter(x => x === k || og.includes(x)) : og.filter(x => x !== k); return drawOg(); } oeInput(W, ev, drawOg); };
    pog.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.px) { ox = ox.includes(d.px) ? ox.filter(y => y !== d.px) : [...ox, d.px]; return drawOg(); }
      if ((d.pedit || d.oeDone || 'pnew' in d) && edit && W.g[edit]) { const er = oeCheck(W); if (er) return toast(er); }
      if (d.pedit) { edit = d.pedit; return drawOg(); }
      if (d.oeDone) { edit = null; return drawOg(); }
      if ('pnew' in d) { const k = oeNewGroup(W, pid); fresh.add(k + ':0'); og = [...og, k]; edit = k; drawOg(); setTimeout(() => pog.querySelector(`[data-oe="gn"][data-k="${k}"]`)?.focus(), 30); return; }
      const r = oeClick(W, fresh, b, pog); if (r === 'wait') return; if (r === 'gdel') { og = og.filter(x => W.g[x]); edit = null; } if (r) drawOg(); };
    const phShow = on => { $('#phCrop', el).hidden = $('#phDel', el).hidden = !on; $('#phLbl', el).textContent = on ? 'تغيير الصورة' : 'إضافة صورة'; };
    const setImg = v => { img = v; $('#phPrev', el).innerHTML = `<img src="${img}" alt="">`; phShow(true); };
    const mgUp = () => { const m = $('#pfMg', el); if (!m) return; const f = $('#prf', el), v = mgOf(f.price.value, f.cost.value); m.hidden = v === null; m.querySelector('b').textContent = (v ?? 0) + '%'; m.classList.toggle('bad', v !== null && v < 0); };
    $('#prf', el).addEventListener('input', ev => { if (ev.target.name === 'price' || ev.target.name === 'cost') mgUp(); });
    $('#phIn', el).onchange = ev => { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => cropImage(r.result, setImg); r.readAsDataURL(f); ev.target.value = ''; };
    $('#phCrop', el).onclick = () => img && cropImage(img, setImg);
    $('#phDel', el).onclick = () => { img = ''; $('#phPrev', el).innerHTML = `<label for="phIn" class="pf-noimg"><i data-lucide="image-plus"></i>اضغط لإضافة صورة</label>`; icons(); phShow(false); };
    $('#prf', el).onsubmit = e => { e.preventDefault(); document.activeElement?.blur?.(); const d = Object.fromEntries(new FormData(e.target)); if (!d.name.trim() || !(+d.price > 0)) return toast('الاسم والسعر مطلوبة');
      if (!(d.nameEn || '').trim()) { const n = e.target.nameEn; n.classList.add('bad'); n.oninput = () => n.classList.remove('bad'); n.scrollIntoView({block: 'center', behavior: 'smooth'}); return toast('اكتب اسم الصنف بالإنجليزي أيضاً'); }
      if (W.dirty) { const er = oeCheck(W); if (er) return toast(er); optSave(W).catch(fail); }
      const rec = {name: d.name.trim(), desc: d.desc.trim(), nameEn: (d.nameEn || '').trim(), descEn: (d.descEn || '').trim(), cat: d.cat, price: +d.price, cost: can('cost') ? +d.cost || 0 : +p.cost || 0, img, og: og.filter(k => W.g[k]), ox: ox.filter(x => og.includes(x.split(':')[0])), active: p.active ?? true, ord: p.ord ?? S.products.length, ...qtyRec(p, d.dq)}; if (img.length > 900000) return toast('الصورة كبيرة جداً'); put('products', pid, rec); closeSheet(); };
    const del = $('[data-del-prod]', el); if (del) del.onclick = () => confirmPop('حذف الصنف', `متأكد تبي تحذف <b>${esc(p.name)}</b>؟ ما بيظهر في المنيو بعدها. الطلبات والفواتير القديمة تبقى.`, 'نعم، احذف', () => { remove('products', id); closeSheet(); toast('تم حذف الصنف'); });
  });
}

/* ---------- coupons ---------- */
function vCoupons() {
  return PH('الكوبونات الرقمية', 'كل كوبون له رابط ورمز QR، الزبون يفتح الرابط والخصم يتفعّل تلقائياً', `<button class="btn pri" data-act="cpn-new"><i data-lucide="plus"></i> كوبون جديد</button>`) +
  `<div class="board">${S.coupons.map(c => { const exp = c.expires && c.expires < today(); const full = c.max && c.used >= c.max; return `<article class="card ord" style="border-inline-start-color:${c.active && !exp && !full ? 'var(--maroon)' : 'var(--line)'}"><div class="row"><span class="no" dir="ltr">${esc(c.code)}</span><span class="sp"></span><span class="pill ${c.active && !exp && !full ? 'ok' : 'g'}">${!c.active ? 'موقوف' : exp ? 'منتهي' : full ? 'مكتمل' : 'فعّال'}</span></div>
  <div style="font-size:24px;font-weight:700;color:var(--maroon-t)">${c.type === 'percent' ? `${c.value}% خصم` : `${omr(c.value)} ${cur()} خصم`}</div>
  <div class="row small mute"><span>استُخدم ${c.used}${c.max ? ` من ${c.max}` : ''}</span>${c.min ? `<span>· حد أدنى ${omr(c.min)}</span>` : ''}${c.expires ? `<span>· حتى ${esc(c.expires)}</span>` : ''}</div>${c.note ? `<div class="small">${esc(c.note)}</div>` : ''}
  <div class="row"><button class="btn sp" data-cpn-share="${esc(c.code)}"><i data-lucide="share-2"></i> الرابط و QR</button><button class="btn icon" data-cpn="${esc(c.code)}" aria-label="تعديل"><i data-lucide="pencil"></i></button></div></article>`; }).join('')}</div>`;
}
function cpnForm(codeId) {
  const c = S.coupons.find(x => x.code === codeId) || {code: 'LOCAL' + code(3), type: 'percent', value: 10, min: 0, max: 0, used: 0, expires: '', active: true, note: ''};
  sheet(`${sh(codeId ? 'تعديل كوبون' : 'كوبون جديد')}<form id="cpf" class="sec" novalidate>
  <div class="grid2"><label class="f">الكود<input class="in" name="code" dir="ltr" value="${esc(c.code)}" ${codeId ? 'readonly' : ''} style="text-transform:uppercase"></label><label class="f">النوع<select class="in" name="type"><option value="percent" ${c.type === 'percent' ? 'selected' : ''}>نسبة %</option><option value="amount" ${c.type === 'amount' ? 'selected' : ''}>مبلغ ثابت ${cur()}</option></select></label></div>
  <div class="grid3"><label class="f">القيمة<input class="in" name="value" inputmode="decimal" dir="ltr" value="${esc(c.value)}"></label><label class="f">حد أدنى للطلب<input class="in" name="min" inputmode="decimal" dir="ltr" value="${esc(c.min)}"></label><label class="f">أقصى استخدام (0 = مفتوح)<input class="in" name="max" inputmode="numeric" dir="ltr" value="${esc(c.max)}"></label></div>
  <div class="grid2"><label class="f">ينتهي في<input class="in" type="date" name="expires" value="${esc(c.expires)}"></label><label class="f">ملاحظة<input class="in" name="note" value="${esc(c.note)}"></label></div>
  <label class="chk"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}> فعّال</label><button class="btn pri block">حفظ</button></form>`, el => {
    $('#cpf', el).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const k = d.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!k || !(+d.value > 0)) return toast('الكود والقيمة مطلوبة');
      if (!codeId && S.coupons.some(x => x.code === k)) return toast('الكود مستخدم');
      const rec = {type: d.type, value: +d.value, min: +d.min || 0, max: +d.max || 0, expires: d.expires, note: d.note.trim(), active: !!d.active, used: c.used || 0}; put('coupons', k, rec); closeSheet(); cpnShareData(k, rec); };
  });
}
function cpnShare(k) { cpnShareData(k, S.coupons.find(x => x.code === k)); }
function cpnShareData(k, c) { const url = baseURL() + '#coupon-' + k;
  const text = `☕ خصم ${c.type === 'percent' ? c.value + '%' : omr(c.value) + ' ' + cur() + ''} من ${cafeName()}!\nاطلب من هنا والخصم يتفعّل تلقائياً: ${url}`;
  sheet(`${sh('رابط الكوبون ' + esc(k))}<div class="sec" style="text-align:center"><div class="qrbox" id="cq"></div><div class="linkbox"><code>${esc(url)}</code><button class="btn sm" data-copy="${esc(url)}"><i data-lucide="copy"></i></button></div>
  <a class="btn wa block" href="${esc('https://wa.me/?text=' + encodeURIComponent(text))}" target="_blank" rel="noopener"><i data-lucide="message-circle"></i> شاركه على الواتساب</a><p class="mute small" style="margin:0">اطبع الـ QR أو انشره في الستوري. أي أحد يفتح الرابط يتطبق له الخصم.</p></div>`, el => qr($('#cq', el), url));
}

/* ---------- gifts (staff) ---------- */
/* Hand over a gift at the café: it becomes an active order (paid by the gift, amount 0) so the barista prepares it. */
async function giftHand(gc) {
  const g = S.gifts.find(x => x.code === gc) || (giftDoc && giftDoc.code === gc ? giftDoc : null); if (!g) return toast('الهدية غير موجودة');
  if (!can('pos')) return toast('تحتاج صلاحية «طلب من الكاشير» لتسليم الهدية');
  if (g.status !== 'active' || giftUsed(g) || !(g.balance > 0)) return toast('الهدية مستخدمة أو غير مفعّلة');
  const items = (g.items?.length ? g.items : []).map(i => { const p = S.products.find(x => x.id === i.pid); return {pid: i.pid, name: i.name, opts: '', sel: {}, price: i.price, cost: p?.cost || 0, qty: i.qty}; });
  if (!items.length) return toast('هذه بطاقة رصيد، اطلب من الكاشير واكتب كود الهدية');
  const o = mkOrder({items, car: {}, pay: 'gift', source: 'pos', gift: {code: gc, balance: g.balance}, name: g.to || '', phone: g.toPhone || '', note: 'تسليم هدية ' + gc});
  Object.assign(o, {staffId: me.id, paid: true, giftDone: false});
  try {
    const ref = F.doc(F.collection(db, 'orders'));
    await F.runTransaction(db, async tx => { const cRef = F.doc(db, 'meta', 'counter'); const c = await tx.get(cRef); const n = (c.exists() ? c.data().n : 100) + 1; o.no = n; tx.set(cRef, {n}); tx.set(ref, strip(o)); if (o.rcpt) tx.set(F.doc(db, 'receipts', ref.id), {img: receipt, at: Date.now()}); });
    await useGift({...o, id: ref.id});
    audit('تسليم', 'هدية ' + gc + ' · طلب #' + o.no, g.to || ''); chime(); toast(`تم تسليم الهدية، الطلب #${o.no} في الطلبات النشطة`); go('orders');
  } catch (er) { fail(er); }
}
function vGifts() {
  const act = S.gifts.filter(g => g.balance > 0 && g.status === 'active'); const liab = act.reduce((a, g) => a + g.balance, 0); const sold = S.gifts.filter(g => g.status === 'active');
  return PH('الهدايا', 'بطاقات هدية رقمية تُرسل برابط على الواتساب', `<button class="btn pri" data-act="gift-staff"><i data-lucide="gift"></i> إصدار هدية</button>`) +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="gift"></i> هدايا مباعة</span><span class="v">${omr(sold.reduce((a, g) => a + g.amount, 0))}<small>${cur()}</small></span><span class="small" style="color:#dbeaf6">${sold.length} بطاقة · تنحسب في المبيعات وقت الاستلام</span></div><div class="card kpi"><span class="l"><i data-lucide="hourglass"></i> رصيد غير مستخدم</span><span class="v">${omr(liab)}<small>${cur()}</small></span><span class="small mute">${act.length} بطاقة فعالة</span></div></div>
  ${(() => { const pg = pendingGifts().sort((a, b) => a.at - b.at); return pg.length ? `<h3 style="margin:4px 0 10px"><i data-lucide="hourglass"></i> بانتظار التفعيل (${pg.length})</h3><div class="board" style="margin-bottom:18px">${pg.map(o => `<article class="card ord new isgift"><div class="row"><span class="no num">#${o.no}</span><span class="pill m"><i data-lucide="gift"></i> هدية</span><span class="sp"></span><span class="pill w">${PAY[o.pay] || o.pay}</span></div><div class="ordtime mute small"><i data-lucide="clock"></i> ${fmtTime(o.at)} · ${ago(o.at)}</div>
  <div class="car"><i data-lucide="user"></i><div class="sp"><b>${esc(o.name || '—')}</b><div class="small mute" dir="ltr" style="text-align:end">${esc(o.phone || '')}</div></div><b class="num">${money(o.total)}</b></div>
  <ul>${(S.gifts.find(g => g.code === o.giftFor)?.items || []).map(i => `<li><b>${i.qty}×</b><span>${esc(i.name)}</span></li>`).join('') || `<li>${esc(o.items[0]?.name || '')}</li>`}</ul>
  <div class="small mute">إلى: <b>${esc(S.gifts.find(g => g.code === o.giftFor)?.to || '')}</b></div>${(() => { const v = giftShort(S.gifts.find(g => g.code === o.giftFor), o.total); return v ? `<div class="pill" style="white-space:normal;background:#fde8e6;color:#b42318"><i data-lucide="triangle-alert"></i> المبلغ أقل من سعر الأصناف بالمنيو (${money(v)})</div>` : ''; })()}
  ${o.receipt || o.rcpt ? `<button class="btn block" data-act="receipt" data-id="${o.id}"><i data-lucide="receipt"></i> إيصال التحويل</button>` : ''}
  <div class="ordact"><button class="btn pri" data-act="gift-activate" data-oid="${o.id}"><i data-lucide="check"></i> تأكدت من الدفع، فعّل الهدية</button></div>
  ${isOwner() ? `<div class="ordtools"><button class="btn icon ghost" data-act="gift-edit" data-code="${esc(o.giftFor)}" aria-label="تعديل" title="تعديل"><i data-lucide="pencil"></i></button><button class="btn icon ghost" data-act="gift-del" data-code="${esc(o.giftFor)}" aria-label="حذف" title="حذف"><i data-lucide="trash-2"></i></button></div>` : ''}</article>`).join('')}</div>` : ''; })()}
  <div class="row" style="margin-bottom:14px"><input class="in" id="redeem" dir="ltr" placeholder="كود الهدية" style="max-width:220px;text-transform:uppercase"><button class="btn" data-act="redeem"><i data-lucide="search"></i> فحص الرصيد</button><button class="btn pri" data-act="gift-scan"><i data-lucide="scan-line"></i> امسح باركود الهدية</button></div>
  <div class="card">${S.gifts.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>الكود</th><th>من</th><th>إلى</th><th>الهدية</th><th>التاريخ</th><th class="n">القيمة</th><th>الحالة</th><th></th></tr></thead><tbody>${S.gifts.slice().sort((a, b) => b.at - a.at).map(g => { const st = giftState(g); const locked = g.status === 'refunded' || giftUsed(g); return `<tr><td dir="ltr" style="text-align:end"><b>${esc(g.code)}</b></td><td>${esc(giftFrom(g))}</td><td>${esc(g.to)}</td><td class="small">${esc(giftWhat(g))}</td><td class="mute">${fmtDate(g.at)}</td><td class="n">${omr(g.amount)}</td><td><span class="pill ${st[1]}">${st[0]}</span></td><td class="n" style="white-space:nowrap">${g.status === 'active' && g.items?.length && !giftUsed(g) && g.balance > 0 ? `<button class="btn sm pri" data-act="gift-hand" data-code="${esc(g.code)}" title="الزبون في المقهى: يتحول طلب نشط مدفوع"><i data-lucide="hand-heart"></i> تسليم الهدية</button>` : ''}${g.status === 'active' ? `<button class="btn sm icon ghost" data-gift-share="${esc(g.code)}" aria-label="مشاركة"><i data-lucide="share-2"></i></button>` : ''}${isOwner() && !locked ? `<button class="btn sm icon ghost" data-act="gift-edit" data-code="${esc(g.code)}" aria-label="تعديل"><i data-lucide="pencil"></i></button><button class="btn sm icon ghost" data-act="gift-refund" data-code="${esc(g.code)}" aria-label="استرجاع"><i data-lucide="undo-2"></i></button>` : ''}${isOwner() && !giftUsed(g) ? `<button class="btn sm icon ghost" data-act="gift-del" data-code="${esc(g.code)}" aria-label="حذف"><i data-lucide="trash-2"></i></button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">لا توجد هدايا</div>'}</div>`;
}
function giftStaff() {
  sheet(`${sh('إصدار بطاقة هدية')}<form id="gs" class="sec" novalidate><div class="grid2"><label class="f">من<input class="in" name="from" value="Local Cafe"></label><label class="f">إلى<input class="in" name="to" required></label></div>
  <div class="grid2"><label class="f">القيمة (${cur()})<input class="in" name="amount" inputmode="decimal" dir="ltr" value="3"></label><label class="f">واتساب المستلم<input class="in" name="toPhone" dir="ltr" inputmode="tel"></label></div>
  <label class="f">الرسالة <span class="mute small">(70 حرف بالكثير)</span><input class="in" name="msg" maxlength="70" placeholder="شكراً لأنك من زبائن لوكال"></label><button class="btn pri block">إصدار</button></form>`, el => {
    $('#gs', el).onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const a = +d.amount; if (!d.to.trim() || !(a > 0)) return toast('الاسم والقيمة');
      const g = {code: code(8), from: d.from.trim() || 'Local Cafe', to: d.to.trim(), toPhone: d.toPhone.trim(), msg: d.msg.trim().slice(0, GMSG), amount: a, balance: a, at: Date.now(), paid: true, status: 'active', by: me.name}; const {code: gc, ...rest} = g; put('gifts', gc, rest); giftShare(g); };
  });
}

/* ---------- staff & permissions ---------- */
/* ---------- audit log page ---------- */
const au = {preset: '7', from: daysAgo(6), to: today(), q: '', who: '', list: null, key: ''};
const AU_PILL = {'حذف': 'del', 'تعديل': 'w', 'إضافة': 'ok', 'تغيير حالة': 'g', 'استرجاع': 'del', 'إلغاء': 'del'};
function loadAudit(force) {
  const key = au.from + '|' + au.to; if (!force && au.key === key) return; au.key = key; au.list = null;
  const a = au.from ? dayStart(au.from) : 0, b = dayStart(au.to) + 864e5;
  F.getDocs(F.query(F.collection(db, 'audit'), F.where('at', '>=', a), F.where('at', '<', b), F.orderBy('at', 'desc'), F.limit(1500)))
    .then(sn => { if (au.key !== key) return; au.list = sn.docs.map(d => ({...d.data(), id: d.id})); render(); })
    .catch(e => { au.list = []; console.warn('audit', e.code); render(); });
}
function vRatings() {
  const rs = S.ratings; const avg = rs.length ? rs.reduce((a, r) => a + r.stars, 0) / rs.length : 0;
  if (rs.length && rs.length < 300) { const v = {rN: rs.length, rAvg: Math.round(avg * 10) / 10}; if (S.settings.rN !== v.rN || S.settings.rAvg !== v.rAvg) put('settings', 'main', v, false); } /* keeps the welcome-page average up to date */
  const cnt = k => rs.filter(r => r.stars === k).length; const st = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  return PH('التقييمات', 'تقييمات الزبائن بعد استلام الطلب، تظهر لك بس') +
  `<div class="kpis"><div class="card kpi hi"><span class="l"><i data-lucide="smile"></i> متوسط التقييم</span><span class="v">${rs.length ? avg.toFixed(1) : '—'}<small>/ 5</small></span><span class="small" style="color:#dbeaf6">${rs.length} تقييم</span></div>
  <div class="card kpi"><span class="l">توزيع النجوم</span><div class="pays">${[5, 4, 3, 2, 1].map(k => `<span>${'★'.repeat(k)}<b class="num">${cnt(k)}</b></span>`).join('')}</div></div></div>` +
  `<div class="card">${rs.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>التاريخ</th><th>الطلب</th><th>التقييم</th><th>الملاحظة</th><th>الزبون</th></tr></thead><tbody>${rs.map(r => `<tr><td>${esc(dayKey(r.at))} ${fmtTime(r.at)}</td><td class="num">#${r.no || ''}</td><td style="color:${r.stars <= 2 ? '#b3121f' : '#c08a1e'};white-space:nowrap">${st(r.stars)}</td><td>${esc(r.comment || '—')}</td><td dir="ltr" style="text-align:end">${esc(r.phone || '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><i data-lucide="smile"></i><div>لا توجد تقييمات بعد</div></div>'}</div>`;
}
function vAudit() {
  loadAudit();
  const all = au.list || []; const q = au.q.trim();
  const who = [...new Set(all.map(x => x.by).filter(Boolean))];
  const list = all.filter(x => (!au.who || x.by === au.who) && (!q || [x.act, x.what, x.d, x.by].join(' ').includes(q)));
  return PH('سجل العمليات', 'كل إضافة وتعديل وحذف في النظام، مع اسم الموظف ووقتها. السجل ما ينعدل ولا ينحذف.', '<button class="btn" data-act="audit-reload"><i data-lucide="refresh-cw"></i> تحديث</button>') +
  rangeBar(au, 'auR') +
  `<div class="row" style="margin:-4px 0 14px;gap:8px"><input class="in" id="auQ" type="search" placeholder="ابحث: رقم طلب، صنف، عملية..." value="${esc(au.q)}" style="max-width:340px"><select class="in" id="auW" style="max-width:220px"><option value="">كل الموظفين</option>${who.map(w => `<option ${au.who === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></div>` +
  `<div class="card">${au.list === null ? '<div class="empty">جاري التحميل…</div>' : list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>الوقت</th><th>الموظف</th><th>العملية</th><th>على</th><th>التفاصيل</th></tr></thead><tbody>${list.slice(0, 500).map(x => `<tr><td class="mute" style="white-space:nowrap">${fmtDate(x.at)} · ${fmtTime(x.at)}</td><td><b>${esc(x.by || '—')}</b></td><td><span class="pill ${AU_PILL[x.act] || 'g'}">${esc(x.act)}</span></td><td>${esc(x.what)}</td><td class="small mute">${esc(x.d || '')}</td></tr>`).join('')}</tbody></table></div>${list.length > 500 ? '<div class="mute small" style="padding:10px">يظهر آخر 500 عملية، ضيّق التاريخ أو ابحث لرؤية الباقي</div>' : ''}` : '<div class="empty">لا توجد عمليات في هذه الفترة</div>'}</div>`;
}

/* Staff page: summary tiles, then one compact card per person; the permission list folds open. */
const ROLE_CLR = {owner: ['#c09038', '#fbf1dc', '#8a5a00'], manager: ['#6b3a1e', '#f3ebe4', '#6b3a1e'], cashier: ['#2E6E9E', '#eef5fb', '#1d4e75'], barista: ['#2e6b4f', '#e6f4ea', '#1e7a3c']};
function vStaff() {
  const td = S.orders.filter(o => dayKey(o.at) === today() && o.status !== 'cancelled' && !o.giftFor && !o.waitPay).length;
  const head = PH('الموظفين والصلاحيات', 'كل موظف يدخل بإيميله ويشوف بس الأقسام المسموحة له', isOwner() ? '' : '<span class="pill g">إضافة الموظفين وتعديل صلاحياتهم للمالك فقط</span>') +
    `<div class="stf-stats"><div><b>${S.employees.length}</b><span>موظفين</span></div><div><b>${S.employees.filter(e => e.active).length}</b><span>نشطين</span></div><div><b>${td}</b><span>طلب اليوم</span></div></div>` +
    (isOwner() ? `<button class="btn pri block stf-add" data-act="emp-new"><i data-lucide="user-plus"></i> إضافة موظف</button>` : '');
  const txT = txGroups(S.orders.filter(o => dayKey(o.at) === today()));
  const card = e => { const tx = txT[e.id], sold = tx ? tx.n : 0, own = e.role === 'owner', c = ROLE_CLR[e.role] || ROLE_CLR.cashier;
    const ps = ALLP.filter(p => e.perms.includes(p[0]));
    return `<article class="stf ${e.active ? '' : 'off'}"><div class="stf-r"><span class="stf-av" style="background:${e.active ? c[0] : '#9a9a9a'}">${esc((e.name || '?')[0])}</span>
    <div class="stf-mid"><div class="stf-nm"><b>${esc(e.name)}</b><span class="stf-role" style="background:${c[1]};color:${c[2]}">${own ? '👑 ' : ''}${ROLES[e.role] || ''}</span></div><div class="stf-em" dir="ltr">${esc(e.email || '')}</div></div>
    ${isOwner() ? `<button class="btn sm icon" data-emp="${e.id}" aria-label="تعديل"><i data-lucide="pencil"></i></button>${e.id !== me.id ? `<button class="btn sm icon" data-act="emp-del" data-id="${e.id}" aria-label="حذف" style="color:#b3121f"><i data-lucide="trash-2"></i></button>` : ''}` : ''}</div>
    ${own ? `<div class="stf-ft"><span class="stf-c y">كل الصلاحيات</span>${sold ? `<span class="stf-c">${sold} ${sold === 1 || sold > 10 ? 'معاملة' : 'معاملات'} اليوم</span><span class="stf-c">${omr(tx.total)} ${cur()}</span>` : ''}</div>`
      : `<details class="stf-d"><summary class="stf-ft">${e.active ? '<span class="stf-c g">● نشط</span>' : '<span class="stf-c r">موقوف</span>'}<span class="stf-c">${ps.length} ${ps.length === 1 ? 'صلاحية' : 'صلاحيات'}</span>${sold ? `<span class="stf-c">${sold} ${sold === 1 || sold > 10 ? 'معاملة' : 'معاملات'} اليوم</span><span class="stf-c">${omr(tx.total)} ${cur()}</span>` : ''}<span class="stf-more">الصلاحيات<i data-lucide="chevron-down"></i></span></summary><div class="stf-perms">${ps.map(p => `<span>${p[1]}</span>`).join('') || '<span>بدون صلاحيات</span>'}</div></details>`}<button class="btn block stf-tx" data-act="emp-tx" data-id="${e.id}"><i data-lucide="receipt"></i> معاملات الموظف</button></article>`; };
  return head + `<div class="stf-list">${[...S.employees].sort((x, y) => (y.role === 'owner') - (x.role === 'owner') || (y.active ? 1 : 0) - (x.active ? 1 : 0)).map(card).join('')}</div>`;
}
async function createStaffUser(email, pass) {
  const a2 = F.initializeApp(firebaseConfig, 'add' + Date.now()); const au2 = F.getAuth(a2);
  if (firebaseConfig.emulator) F.connectAuthEmulator(au2, 'http://127.0.0.1:9099', {disableWarnings: true});
  try { const c = await F.createUserWithEmailAndPassword(au2, email, pass); await F.signOut(au2); return c.user.uid; } finally { F.deleteApp(a2).catch(() => {}); }
}
/* «تصفير البيانات» (owner only): wipes the numbers and keeps customers, items, staff and settings. Written with batches, so no audit lines are added. */
function resetAll() {
  if (!isOwner()) return;
  sheet(`${sh('تصفير البيانات')}<form id="rstf" class="sec" novalidate><p style="margin:0">هذا بيحذف <b>كل</b> الطلبات والفواتير والمشتريات والمصاريف وحركات الخزائن والإقفالات والتقييمات وبطاقات الهدايا، ويرجّع نقاط العملاء وأرصدة الخزائن وكميات الأصناف للصفر. <b>ما يمكن التراجع عنه.</b></p><label class="f"><span>اكتب كلمة <b>صفّر</b> عشان تأكد</span><input class="in" name="w" autocomplete="off"></label><div class="row"><button type="button" class="btn sp" data-close>تراجع</button><button class="btn sp rst-btn" id="rstGo"><i data-lucide="rotate-ccw"></i> صفّر الحين</button></div></form>`, el => {
    $('#rstf', el).onsubmit = async e => { e.preventDefault(); if (e.target.w.value.trim().replace(/ّ/g, '') !== 'صفر') return toast('اكتب كلمة صفّر بالضبط');
      const b = $('#rstGo', el); b.disabled = true; b.textContent = 'جاري التصفير…';
      try { await doReset(); closeSheet(); S.rangeCache = {}; toast('تم تصفير البيانات'); go('dashboard'); } catch (er) { b.disabled = false; b.textContent = 'صفّر الحين'; fail(er); } };
  });
}
async function doReset() {
  const ops = []; const all = async n => (await F.getDocs(F.collection(db, n))).docs;
  const orders = await all('orders');
  orders.forEach(d => { ops.push(['d', d.ref]); ops.push(['d', F.doc(db, 'receipts', d.id)]); });
  for (const n of ['closes', 'purchases', 'porders', 'expenses', 'txns', 'ratings', 'plog', 'gifts']) (await all(n)).forEach(d => ops.push(['d', d.ref]));
  (await all('customers')).forEach(d => ops.push(['u', d.ref, {points: 0, earned: 0}]));
  (await all('coupons')).forEach(d => ops.push(['u', d.ref, {used: 0}]));
  (await all('accounts')).forEach(d => ops.push(['u', d.ref, {opening: 0}]));
  (await all('products')).forEach(d => ops.push(['u', d.ref, {dq: null, dqAt: 0, sold: {at: 0, n: 0}, soldOut: ''}]));
  ops.push(['u', F.doc(db, 'settings', 'main'), {rAvg: 0, rN: 0, best: [], bestAt: 0}]);
  ops.push(['d', F.doc(db, 'meta', 'counter')]);
  for (let i = 0; i < ops.length; i += 400) { const bt = F.writeBatch(db); ops.slice(i, i + 400).forEach(([k, r, v]) => k === 'd' ? bt.delete(r) : bt.update(r, v)); await bt.commit(); }
}
/* A centred yes / back confirmation, for steps that cannot be undone. */
function confirmPop(title, text, okLabel, onOk) {
  $('.cpop')?.remove();
  const d = document.createElement('div'); d.className = 'farpop cpop'; d.setAttribute('role', 'alertdialog');
  d.innerHTML = `<div class="fp-card"><div class="fp-ic danger"><i data-lucide="trash-2"></i></div><h3>${title}</h3><p>${text}</p><div class="row"><button type="button" class="btn sp" data-c="0">تراجع</button><button type="button" class="btn sp danger-btn" data-c="1"><i data-lucide="trash-2"></i> ${okLabel}</button></div></div>`;
  document.body.appendChild(d); icons();
  d.onclick = e => { const b = e.target.closest('[data-c]'); if (e.target === d || (b && b.dataset.c === '0')) return d.remove(); if (b) { d.remove(); onOk(); } };
}
function empDel(id) {
  const e = S.employees.find(x => x.id === id); if (!e) return;
  if (!isOwner()) return toast('حذف الموظفين للمالك فقط'); if (id === me.id) return toast('ما تقدر تحذف حسابك');
  confirmPop('حذف الموظف', `متأكد تبي تحذف <b>${esc(e.name)}</b>؟ ما بيقدر يدخل التطبيق بعدها. طلباته وفواتيره القديمة تبقى.`, 'نعم، احذف', async () => {
    try { await F.deleteDoc(F.doc(db, 'staff', id)); audit('حذف', 'موظف ' + e.name, e.email || ''); toast('تم حذف الموظف'); } catch (er) { fail(er); } });
}
function empForm(id) {
  if (!isOwner()) return toast('إضافة الموظفين وتعديل صلاحياتهم للمالك فقط');
  const e = S.employees.find(x => x.id === id) || {name: '', role: 'cashier', email: '', phone: '', active: true, perms: ROLE_PERMS.cashier};
  sheet(`${sh(id ? 'تعديل موظف' : 'موظف جديد')}<form id="ef" class="sec" novalidate><div class="grid2"><label class="f">الاسم<input class="in" name="name" value="${esc(e.name)}" required></label><label class="f">الجوال<input class="in" name="phone" dir="ltr" inputmode="tel" value="${esc(e.phone)}"></label></div><p class="small mute" style="margin:0">رقم جوال الموظف ما يكسب نقاط ولاء.</p>
  <div class="grid2"><label class="f">الإيميل (للدخول)<input class="in" name="email" type="email" dir="ltr" value="${esc(e.email)}" ${id ? 'readonly' : ''}></label>${id ? `<div class="f" style="align-self:end"><button type="button" class="btn block" id="resetPw"><i data-lucide="key-round"></i> إرسال رابط تغيير كلمة المرور</button></div>` : '<label class="f">كلمة المرور (6 أحرف أو أكثر)<input class="in" name="pass" type="text" dir="ltr" autocomplete="off"></label>'}</div>
  <label class="f">الدور<select class="in" name="role" id="roleSel">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === e.role ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <h3>الصلاحيات</h3><div class="perm" id="perms">${ALLP.map(([k, n]) => `<label class="chk"><input type="checkbox" name="p_${k}" ${e.perms.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
  <label class="chk"><input type="checkbox" name="active" ${e.active ? 'checked' : ''}> الحساب فعّال</label><button class="btn pri block">حفظ</button></form>`, el => {
    $('#roleSel', el).onchange = ev => { const ps = ROLE_PERMS[ev.target.value]; ALLP.forEach(([k]) => { $(`[name=p_${k}]`, el).checked = ps.includes(k); }); };
    const rp = $('#resetPw', el); if (rp) rp.onclick = () => F.sendPasswordResetEmail(auth, e.email).then(() => toast('أرسلنا الرابط على إيميل الموظف')).catch(fail);
    $('#ef', el).onsubmit = async ev => { ev.preventDefault(); const d = Object.fromEntries(new FormData(ev.target)); const btn = $('#ef button.pri', el);
      if (!d.name.trim()) return toast('اكتب الاسم');
      if (d.phone.trim() && phoneIntl(d.phone).length < 11) return toast('رقم الجوال غير صحيح، اكتبه بالأرقام الإنجليزية');
      const perms = ALLP.map(p => p[0]).filter(k => d['p_' + k]);
      if (e.id === me.id && (!perms.includes('staff') || !d.active)) return toast('لا تقدر تشيل صلاحية الموظفين عن نفسك أو توقف حسابك');
      const rec = {name: d.name.trim(), phone: d.phone.trim(), role: d.role, perms, active: !!d.active};
      btn.disabled = true;
      try {
        let sid = e.id;
        if (!sid) { if (!/\S+@\S+\.\S+/.test(d.email || '') || (d.pass || '').length < 6) { btn.disabled = false; return toast('إيميل صحيح وكلمة مرور 6 أحرف أو أكثر'); } sid = await createStaffUser(d.email.trim(), d.pass); rec.email = d.email.trim(); }
        await F.setDoc(F.doc(db, 'staff', sid), rec, {merge: true}); audit(e.id ? 'تعديل' : 'إضافة', 'موظف ' + rec.name, ROLES[rec.role] + (rec.active ? '' : ' · موقوف')); closeSheet(); toast(e.id ? 'تم الحفظ' : 'تمت إضافة الموظف. أعطه الإيميل وكلمة المرور');
      } catch (er) { btn.disabled = false; er.code === 'auth/email-already-in-use' ? toast('الإيميل مستخدم لحساب ثاني') : fail(er); }
    };
  });
}

/* ---------- settings ---------- */
let brEdit = {}; /* logo/background picked but not saved yet */
const brandV = k => k in brEdit ? brEdit[k] : (S.brand || {})[k] || '';
const CURS = [['OMR', 'ر.ع', 3, 'ريال عماني'], ['AED', 'د.إ', 2, 'درهم إماراتي'], ['SAR', 'ر.س', 2, 'ريال سعودي'], ['QAR', 'ر.ق', 2, 'ريال قطري'], ['KWD', 'د.ك', 3, 'دينار كويتي'], ['BHD', 'د.ب', 3, 'دينار بحريني']];
const TZS = [['Asia/Muscat', 4, 'عُمان'], ['Asia/Dubai', 4, 'الإمارات'], ['Asia/Riyadh', 3, 'السعودية'], ['Asia/Qatar', 3, 'قطر'], ['Asia/Kuwait', 3, 'الكويت'], ['Asia/Bahrain', 3, 'البحرين']];
let thEdit = {}; /* images picked in «الهوية والألوان» but not saved yet */
const setOpen = new Set(); /* which Settings section is open (one at a time) */
/* A saved secret shows as dots: the field holds this stand-in, never the real value (the app can't read it). */
const KEEP = 'kkkk'; /* 4 characters = 4 grey dots */
/* ---------- the menu QR and its on/off switch ---------- */
const qrPage = () => can('qr') && !can('settings'); /* the switch is in Settings; a manager who can't open Settings gets a page of its own */
function qrOpen() {
  if (!can('settings')) return go('qr');
  setOpen.clear(); setOpen.add('qrc'); go('settings'); setTimeout(() => $('#qrc')?.scrollIntoView({block: 'start', behavior: 'smooth'}), 80);
}
let qrDraft = null; /* the reason being written, not saved yet */
function qrSwitch() {
  if (!can('qr')) return '';
  const off = S.qr.off === true, box = off || qrDraft !== null;
  return `<div class="qrsw ${box ? 'off' : ''}"><div class="row" style="flex-wrap:nowrap"><span class="sp"><b>الطلب من الباركود</b><br><span class="small ${box ? '' : 'mute'}">${off ? 'موقوف، الزبون يشوف السبب وما يقدر يطلب' : box ? 'ما يتوقف إلا بعد ما تكتب السبب وتضغط «أوقف الطلب»' : 'شغّال، الزبون يمسح ويطلب'}</span></span><label class="tgl"><input type="checkbox" data-act="qr-tgl" aria-label="الطلب من الباركود" ${box ? '' : 'checked'}><i></i></label></div>
  ${box ? `<label class="f"><span>سبب الإيقاف (يظهر للزبون) <b class="req">*</b></span><textarea class="in" id="qrWhy" rows="3" maxlength="200" placeholder="مثال: عندنا صيانة، نرجع الساعة 5 العصر">${esc(qrDraft ?? S.qr.why)}</textarea></label>
  <button type="button" class="btn ${off ? 'pri' : 'acc'} block" data-act="qr-save">${off ? 'حفظ السبب' : 'أوقف الطلب'}</button>` : ''}</div>`;
}
const qrCard = () => `<div id="qrc" class="card pad sec" style="margin:0;text-align:center"><h3 style="justify-content:center"><i data-lucide="qr-code"></i> QR المنيو للسيارات والطاولات</h3><div class="qrbox" id="mq"></div>${qrSwitch()}<div class="grid2" style="grid-template-columns:1fr 1fr"><button type="button" class="btn pri" data-act="qr-pdf"><i data-lucide="file-down"></i> حمّل PDF</button><button type="button" class="btn" data-copy="${esc(baseURL() + '#menu')}"><i data-lucide="copy"></i> انسخ الرابط</button></div></div>`;
function vQr() { return PH('باركود المنيو', 'شغّل الطلب من الباركود أو أوقفه') + `<div style="max-width:520px">${qrCard()}</div>`; }
async function qrWrite(off, why) {
  try { await F.setDoc(F.doc(db, 'settings', 'qr'), {off, why, at: Date.now(), by: me?.name || ''}); } catch (e) { fail(e); return false; }
  return true;
}
async function qrToggle() {
  if (S.qr.off !== true) { qrDraft = qrDraft === null ? '' : null; render(); $('#qrWhy')?.focus(); return; }
  if (await qrWrite(false, '')) { qrDraft = null; audit('تشغيل', 'الطلب من الباركود'); toast('اشتغل الطلب من الباركود ✓'); render(); }
}
async function qrSave() {
  const i = $('#qrWhy'), why = (i?.value || '').trim(), was = S.qr.off === true;
  if (!why) { i?.classList.add('bad'); i?.focus(); return toast('اكتب سبب الإيقاف'); }
  if (await qrWrite(true, why)) { qrDraft = null; audit(was ? 'تعديل' : 'إيقاف', 'الطلب من الباركود', why); toast(was ? 'تم الحفظ' : 'توقف الطلب من الباركود'); render(); }
}
function vSettings() {
  const st = S.settings;
  return PH('الإعدادات', 'بيانات الكافيه، رسائل الواتساب، ورمز QR للمنيو') +
  `<div class="dgrid setlist"><form id="sf" class="card pad sec" novalidate style="margin:0;align-content:start"><h3><i data-lucide="store"></i> بيانات الكافيه ورسائل الواتساب</h3>
  <div class="grid2"><label class="f">اسم الكافيه<input class="in" name="name" value="${esc(st.name)}"></label><label class="f">نسبة الضريبة %<input class="in" name="vat" inputmode="decimal" dir="ltr" value="${esc(st.vat)}"></label></div>
  <div class="grid2"><label class="f">العبارة تحت الشعار<input class="in" name="tagline" value="${esc(st.tagline)}"></label><label class="f">الرقم الضريبي (يظهر في الفاتورة)<input class="in" name="vatNo" dir="ltr" value="${esc(st.vatNo || '')}"></label></div>
  <label class="f">رسالة استلام الطلب (واتساب)<textarea class="in" name="msgNew">${esc(st.msgNew)}</textarea></label>
  <label class="f">رسالة الطلب جاهز (واتساب)<textarea class="in" name="msgReady">${esc(st.msgReady)}</textarea></label>
  <p class="mute small" style="margin:0">المتغيرات: {name} اسم الزبون · {no} رقم الطلب · {car} السيارة</p>
  
  <button class="btn pri">حفظ الإعدادات</button></form>
  <div class="setsub">${qrCard()}
  <form id="brf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="image"></i> صفحة الترحيب وحسابات التواصل</h3><p class="mute small" style="margin:0">أول صفحة يشوفها الزبون بعد ما يمسح الباركود</p>
  <div class="brand-prev"><span class="ph round">${brandV('logo') ? `<img src="${brandV('logo')}" alt="">` : '<i data-lucide="image-plus"></i>'}</span><span class="sp"><b>الشعار</b><br><label class="btn sm"><i data-lucide="upload"></i> ${brandV('logo') ? 'تغيير' : 'رفع الشعار'}<input type="file" accept="image/*" id="brLogo" hidden></label>${brandV('logo') ? ' <button type="button" class="btn sm ghost" data-act="br-rm" data-k="logo">حذف</button>' : ''}</span></div>
  <div class="brand-prev"><span class="ph">${brandV('bg') ? `<img src="${brandV('bg')}" alt="">` : '<i data-lucide="image-plus"></i>'}</span><span class="sp"><b>صورة الخلفية</b><br><label class="btn sm"><i data-lucide="upload"></i> ${brandV('bg') ? 'تغيير' : 'رفع الخلفية'}<input type="file" accept="image/*" id="brBg" hidden></label>${brandV('bg') ? ' <button type="button" class="btn sm ghost" data-act="br-rm" data-k="bg">حذف</button>' : ''}</span></div>
  <label class="f">سطر تحت الاسم (اختياري)<input class="in" name="name2" value="${esc(st.name2 || '')}" placeholder="LOCAL CAFE"></label>
  <p class="mute small" style="margin:0">اسم الكافيه والعبارة تحت الشعار من البطاقة الأولى. حسابات التواصل (اترك الفارغ يختفي):</p>
  ${SOC.map(([k, l, ic, f, ph]) => `<label class="f">${l}<input class="in" name="${k}" dir="ltr" value="${esc(st[k] || '')}" placeholder="${ph}"></label>`).join('')}
  <button class="btn pri">حفظ صفحة الترحيب</button> <a class="btn" href="#menu" target="_blank"><i data-lucide="eye"></i> معاينة</a></form>
  ${isOwner() ? `<form id="thf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="palette"></i> الهوية والألوان والعملة</h3>
  ${clrPick('pri', 'اللون الأساسي (الأزرار)', thEdit.pri || (isHex(st.theme?.pri) ? st.theme.pri : '#2e6e9e'))}${clrPick('acc', 'اللون الثاني (البطاقات المميزة)', thEdit.acc || (isHex(st.theme?.acc) ? st.theme.acc : '#1f3a5f'))}
  <button type="button" class="btn sm" data-act="theme-reset"><i data-lucide="rotate-ccw"></i> رجّع الألوان الأصلية</button>
  <div class="brand-prev"><span class="ph">${thEdit.appLogo ?? S.brand?.appLogo ? `<img src="${thEdit.appLogo ?? S.brand.appLogo}" alt="">` : `<img src="logo-green.png" alt="">`}</span><span class="sp"><b>شعار التطبيق</b> <span class="mute small">(المنيو، الدخول، الفاتورة)</span><br><label class="btn sm"><i data-lucide="upload"></i> تغيير<input type="file" accept="image/*" id="thLogo" hidden></label></span></div>
  <div class="brand-prev"><span class="ph">${thEdit.gbg ?? giftLook().bg ? `<img src="${thEdit.gbg ?? giftLook().bg}" alt="">` : '<img src="gift-bg.jpg" alt="">'}</span><span class="sp"><b>خلفية بطاقة الهدية</b><br><label class="btn sm"><i data-lucide="upload"></i> تغيير<input type="file" accept="image/*" id="thGbg" hidden></label></span></div>
  <div class="brand-prev"><span class="ph" style="background:#0f3558">${thEdit.glogo ?? giftLook().logo ? `<img src="${thEdit.glogo ?? giftLook().logo}" alt="">` : '<img src="logo-cream.png" alt="">'}</span><span class="sp"><b>شعار بطاقة الهدية</b> <span class="mute small">(فاتح، يطلع فوق الخلفية)</span><br><label class="btn sm"><i data-lucide="upload"></i> تغيير<input type="file" accept="image/*" id="thGlogo" hidden></label></span></div>
  ${clrPick('gink', 'لون خط بطاقة الهدية', thEdit.gink ?? (giftLook().ink || '#f6ecd6'), GIFT_SW)}
  <div class="grid2"><label class="f">العملة<select class="in" name="cur">${CURS.map(([k, sym, dec, n]) => `<option value="${k}" ${(st.cur || 'ر.ع') === sym ? 'selected' : ''}>${n} (${sym})</option>`).join('')}</select></label>
  <label class="f">المنطقة الزمنية<select class="in" name="tz">${TZS.map(([z, off, n]) => `<option value="${z}" ${(st.tz || 'Asia/Muscat') === z ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
  <p class="mute small" style="margin:0">الدفع أونلاين (أموال باي) بالريال العماني فقط.</p>
  <button class="btn pri">حفظ الهوية والألوان</button></form>` : ''}
  ${isOwner() ? `<form id="otf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="list-checks"></i> أنواع الطلب للزبائن</h3><p class="mute small" style="margin:0">الزبون يختار منها أول ما يفتح المنيو</p>
  <label class="chk"><input type="checkbox" name="oCar" ${st.oCar !== false ? 'checked' : ''}> طلب من السيارة</label><label class="chk"><input type="checkbox" name="oTable" ${st.oTable !== false ? 'checked' : ''}> طلب من الطاولة</label><label class="chk"><input type="checkbox" name="oDelivery" ${st.oDelivery ? 'checked' : ''}> توصيل خارجي</label>
  <label class="f">تنبيه الطلب المتأخر بعد (دقائق)<input class="in" name="lateMin" inputmode="numeric" dir="ltr" value="${esc(st.lateMin ?? 10)}" placeholder="10"><span class="mute small">بطاقة الطلب تصير حمراء لو ما خلص خلال هالوقت. اكتب 0 عشان توقفها.</span></label>
  <label class="f">موقع المقهى<input class="in" name="cafeLoc" dir="ltr" value="${st.cafeLoc ? esc(st.cafeLoc.lat + ', ' + st.cafeLoc.lng) : ''}" placeholder="23.5880, 58.3829"></label>
  <div class="row"><button type="button" class="btn sm" data-act="cafe-here"><i data-lucide="map-pin"></i> استخدم موقعي الحالي</button><span class="mute small sp">اضغطه وأنت داخل المقهى، أو الصق رابط قوقل ماب فيه الإحداثيات. لو الزبون طلب من السيارة وهو بعيد، يطلع له تنبيه «لما توصل اضغط وصلت».</span></div>
  <button class="btn pri">حفظ أنواع الطلب</button></form>` : ''}
  ${isOwner() ? `<form id="hrf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="clock"></i> أوقات العمل</h3><p class="mute small" style="margin:0">تظهر للزبون في صفحة الترحيب. لكل يوم فترتين (الثانية اختيارية). لو الإغلاق بعد نص الليل، اكتب وقته عادي (مثلاً 1:00 ص).</p>
  <div class="hrs">${DAYS.map((n, d) => { const x = (st.hours || {})['d' + d] || {}; return `<div class="hrow" data-d="${d}"><b>${n}</b><label class="chk"><input type="checkbox" name="off${d}" ${x.off ? 'checked' : ''}> مغلق</label><div class="hp"><input class="in" type="time" name="a1_${d}" value="${esc(x.a1 || '')}" aria-label="من"><span>إلى</span><input class="in" type="time" name="b1_${d}" value="${esc(x.b1 || '')}" aria-label="إلى"></div><div class="hp"><input class="in" type="time" name="a2_${d}" value="${esc(x.a2 || '')}" aria-label="من"><span>إلى</span><input class="in" type="time" name="b2_${d}" value="${esc(x.b2 || '')}" aria-label="إلى"></div></div>`; }).join('')}</div>
  <button type="button" class="btn sm" data-act="hrs-copy"><i data-lucide="copy"></i> انسخ أوقات الأحد لكل الأيام</button>
  <label class="chk"><input type="checkbox" name="showRate" ${st.showRate !== false ? 'checked' : ''}> أظهر متوسط تقييم الزبائن في صفحة الترحيب</label>
  <button class="btn pri">حفظ أوقات العمل</button></form>` : ''}
  ${isOwner() ? `<form id="payf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="wallet"></i> طرق الدفع للزبائن</h3><p class="mute small" style="margin:0">اختر الطرق اللي تظهر للزبون في السلة</p>
  <label class="chk"><input type="checkbox" name="payCash" ${st.payCash !== false ? 'checked' : ''}> نقدي عند الاستلام</label><label class="chk"><input type="checkbox" name="payCard" ${st.payCard !== false ? 'checked' : ''}> شبكة عند الاستلام</label><label class="chk"><input type="checkbox" name="payBank" ${st.payBank ? 'checked' : ''}> تحويل بنكي (الزبون يرفق الإيصال)</label>
  <div class="grid2"><label class="f">اسم صاحب الحساب<input class="in" name="bankHolder" value="${esc(st.bankHolder || '')}"></label><label class="f">البنك<input class="in" name="bankName" value="${esc(st.bankName || '')}" placeholder="بنك مسقط"></label></div>
  <div class="grid2"><label class="f">رقم الهاتف المربوط بالبنك<input class="in" name="bankPhone" dir="ltr" inputmode="tel" value="${esc(st.bankPhone || '')}"></label><label class="f">رقم الحساب (اختياري)<input class="in" name="bankAcct" dir="ltr" value="${esc(st.bankAcct || '')}"></label></div>
  <button class="btn pri">حفظ طرق الدفع</button></form>` : ''}
  ${isOwner() ? `<form id="amf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="credit-card"></i> الدفع أونلاين (أموال باي)</h3>
  <label class="chk"><input type="checkbox" name="payOnline" ${st.payOnline ? 'checked' : ''}> تفعيل الدفع أونلاين للزبائن</label>
  <div class="grid2"><label class="f">Merchant ID<input class="in" name="mid" dir="ltr" inputmode="numeric" value="${esc(S.amwal?.mid || '')}"></label><label class="f">Terminal ID<input class="in" name="tid" dir="ltr" inputmode="numeric" value="${esc(S.amwal?.tid || '')}"></label></div>
  <label class="f">Secure Key (المفتاح السري)<input class="in${S.amwal?.hasKey ? ' kept' : ''}" name="key" type="password" dir="ltr" autocomplete="new-password" ${S.amwal?.hasKey ? `value="${KEEP}" onfocus="this.select()" oninput="this.classList.remove('kept')"` : 'placeholder="الصق المفتاح هنا"'}></label>
  <label class="f">نوع الحساب<select class="in" name="live"><option value="0" ${S.amwal?.live ? '' : 'selected'}>تجريبي (UAT)</option><option value="1" ${S.amwal?.live ? 'selected' : ''}>حقيقي (Live)</option></select></label>
  <button class="btn pri">حفظ الدفع أونلاين</button></form>` : ''}
  ${isOwner() ? (() => { const r = S.rmail || {}; return `<form id="rmf" class="card pad sec" style="margin:0" novalidate><h3><i data-lucide="mail"></i> التقرير اليومي بالإيميل</h3>
  <p class="mute small" style="margin:0">كل يوم الساعة 12 بالليل بتوقيت عمان يوصلك تقرير اليوم: المبيعات وطرق الدفع والطلبات والهدايا والأكثر طلباً.</p>
  <label class="chk"><input type="checkbox" name="on" ${r.on ? 'checked' : ''}> تشغيل التقرير اليومي</label>
  <label class="f">يوصل على الإيميل (لأكثر من إيميل افصل بفاصلة)<input class="in" name="to" dir="ltr" inputmode="email" value="${esc(r.to || '')}"></label>
  <label class="f">يرسل من حساب جيميل<input class="in" name="from" dir="ltr" inputmode="email" placeholder="example@gmail.com" value="${esc(r.from || '')}"></label>
  <label class="f">كلمة مرور التطبيقات لهذا الجيميل (App Password)<input class="in${r.hasPass ? ' kept' : ''}" name="pass" type="password" dir="ltr" autocomplete="new-password" ${r.hasPass ? `value="${KEEP}" onfocus="this.select()" oninput="this.classList.remove('kept')"` : 'placeholder="16 حرف من إعدادات جوجل"'}></label>
  ${r.lastSent ? `<p class="mute small" style="margin:0">آخر تقرير انرسل: ${esc(r.lastDay || '')} · ${fmtTime(r.lastSent)}</p>` : ''}
  <button class="btn pri block">حفظ</button><button type="button" class="btn block" data-act="report-now"><i data-lucide="send"></i> أرسل تقرير تجريبي الحين</button></form>`; })() : ''}
  ${S.products.length ? '' : '<div class="card pad sec" style="margin:0"><h3><i data-lucide="coffee"></i> المنيو فارغ</h3><button class="btn" data-act="seed-menu">إضافة منيو مبدئي</button></div>'}
  ${isOwner() ? `<div class="card pad sec rst-sec" style="margin:0"><h3><i data-lucide="rotate-ccw"></i> تصفير البيانات</h3><p class="small mute" style="margin:0">يحذف الطلبات والفواتير والمشتريات والمصاريف وحركات الخزائن والإقفالات والتقييمات والهدايا، ويرجّع النقاط والأرصدة والكميات للصفر. العملاء والأصناف والموظفين والإعدادات تبقى.</p><button type="button" class="btn rst-btn" data-act="reset-all"><i data-lucide="rotate-ccw"></i> تصفير كل الأرقام</button></div>` : ''}</div></div>`;
}

/* On phones, stacked tables show each column's name next to its value. */
const labelTables = () => document.querySelectorAll('table.stack').forEach(t => { const hs = [...t.querySelectorAll('thead th')].map(h => h.textContent.trim()); t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { if (hs[i] && !td.hasAttribute('data-l')) td.setAttribute('data-l', hs[i]); })); t.querySelectorAll('tfoot tr').forEach(tr => [...tr.children].forEach((th, i) => { if (i && hs[i] && !th.hasAttribute('data-l')) th.setAttribute('data-l', hs[i]); })); });
function afterStaff(r) {
  labelTables();
  if (r === 'loyalty') $('#lpf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const v = {on: !!d.on, rate: Math.max(0, +d.rate || 0), redeemPts: Math.max(1, Math.round(+d.redeemPts || 100)), redeemVal: Math.max(0, +d.redeemVal || 0)}; F.setDoc(F.doc(db, 'settings', 'loyalty'), v).then(() => { audit('تعديل', 'إعدادات نقاط الولاء'); toast('تم الحفظ'); }).catch(fail); };
  if (r === 'dashboard') drawChart();
  if (r === 'expenses' && $('#expM')) $('#expM').onchange = e => { expMonth = e.target.value; render(); };
  if (r === 'settings' && $('#otf')) $('#otf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const v = {oCar: !!d.oCar, oTable: !!d.oTable, oDelivery: !!d.oDelivery}; if (!v.oCar && !v.oTable && !v.oDelivery) return toast('فعّل نوع طلب واحد على الأقل'); const ll = parseLL(d.cafeLoc || ''); if ((d.cafeLoc || '').trim() && !ll) return toast('ما قدرت أقرأ موقع المقهى، اكتبه كذا: 23.5880, 58.3829'); v.cafeLoc = ll || null; v.lateMin = Math.max(0, Math.min(240, Math.round(+d.lateMin || 0))); put('settings', 'main', v).then(() => toast('تم الحفظ')); };
  if (r === 'settings' && $('#rmf')) $('#rmf').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    const okMail = x => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(x); const to = d.to.split(/[,،\s]+/).map(x => x.trim()).filter(Boolean);
    if (d.pass === KEEP) d.pass = ''; const v = {on: !!d.on, to: to.join(', '), from: d.from.trim(), hasPass: !!(S.rmail?.hasPass || d.pass.trim()), at: Date.now(), by: me.name};
    if (to.some(x => !okMail(x)) || (v.from && !okMail(v.from))) return toast('اكتب الإيميل صح');
    if (v.on && (!to.length || !v.from || !v.hasPass)) return toast('اكتب الإيميل اللي يستلم وحساب الجيميل وكلمة مرور التطبيقات قبل التشغيل');
    try { if (d.pass.trim()) await F.setDoc(F.doc(db, 'paykeys', 'mail'), {pass: d.pass.replace(/\s+/g, '')}); await F.setDoc(F.doc(db, 'report', 'mail'), v, {merge: true}); audit('تعديل', 'التقرير اليومي بالإيميل', v.on ? 'مفعّل' : 'موقف'); e.target.pass.value = ''; toast('تم الحفظ'); } catch (er) { fail(er); } };
  if (r === 'settings' && $('#amf')) $('#amf').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
    if (d.key === KEEP) d.key = ''; const v = {mid: d.mid.trim(), tid: d.tid.trim(), live: d.live === '1', hasKey: !!(S.amwal?.hasKey || d.key.trim()), at: Date.now(), by: me.name};
    if (d.payOnline && (!v.mid || !v.tid || !v.hasKey)) return toast('اكتب Merchant ID و Terminal ID والمفتاح السري قبل التفعيل');
    if (d.key.trim() && !/^[0-9a-fA-F]{32,}$/.test(d.key.trim())) return toast('المفتاح السري لازم يكون أرقام وحروف A-F مثل ما أعطتك أموال');
    try { if (d.key.trim()) await F.setDoc(F.doc(db, 'paykeys', 'amwal'), {key: d.key.trim()}); await F.setDoc(F.doc(db, 'pay', 'amwal'), v); await put('settings', 'main', {payOnline: !!d.payOnline}, false); audit('تعديل', 'إعدادات الدفع أونلاين (أموال باي)', v.live ? 'حقيقي' : 'تجريبي'); toast('تم الحفظ'); } catch (er) { fail(er); } };
  if (r === 'settings' && $('#payf')) $('#payf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const v = {payCash: !!d.payCash, payCard: !!d.payCard, payBank: !!d.payBank, bankHolder: d.bankHolder.trim(), bankName: d.bankName.trim(), bankPhone: d.bankPhone.trim(), bankAcct: d.bankAcct.trim()};
    if (!v.payCash && !v.payCard && !v.payBank && !S.settings.payOnline) return toast('فعّل طريقة دفع وحدة على الأقل'); if (v.payBank && !v.bankHolder && !v.bankPhone && !v.bankAcct) return toast('اكتب بيانات الحساب البنكي'); put('settings', 'main', v).then(() => toast('تم الحفظ')); };
  if (r === 'settings' && $('#thf')) {
    document.querySelectorAll('.cpick').forEach(w => { const n = w.dataset.n; $('.cp-hex', w).oninput = ev => { let v = ev.target.value.trim(); if (!v.startsWith('#')) v = '#' + v; if (isHex(v)) setClr(n, v, true); }; $('.cp-nat', w).oninput = ev => setClr(n, ev.target.value); });
    const pick = (id, k, max, type, q) => { const i = $(id); if (i) i.onchange = () => { const f = i.files[0]; if (f) readImg(f, max, type, q, u => { thEdit[k] = u; render(); toast('اضغط حفظ الهوية والألوان'); }); }; };
    pick('#thLogo', 'appLogo', 480, 'image/png', 1); pick('#thGbg', 'gbg', 1400, 'image/jpeg', .8); pick('#thGlogo', 'glogo', 480, 'image/png', 1);
    $('#thf').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      const c = CURS.find(x => x[0] === d.cur) || CURS[0]; const z = TZS.find(x => x[0] === d.tz) || TZS[0];
      const theme = d.pri === '#2e6e9e' && d.acc === '#1f3a5f' ? {} : {pri: d.pri, acc: d.acc};
      try {
        if ('appLogo' in thEdit) { const b = {...S.brand, appLogo: thEdit.appLogo}; await F.setDoc(F.doc(db, 'settings', 'brand'), b); S.brand = b; saveBrand(); }
        if ('gbg' in thEdit || 'glogo' in thEdit || 'gink' in thEdit) await F.setDoc(F.doc(db, 'settings', 'gift'), {bg: thEdit.gbg ?? giftLook().bg ?? '', logo: thEdit.glogo ?? giftLook().logo ?? '', ink: thEdit.gink ?? giftLook().ink ?? ''});
        thEdit = {}; await put('settings', 'main', {theme, cur: c[1], dec: c[2], tz: z[0], tzOff: z[1]}); toast('تم الحفظ'); render();
      } catch (er) { fail(er); } };
  }
  if (r === 'settings' && $('#hrf')) $('#hrf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const hours = {};
    for (let i = 0; i < 7; i++) { const x = {off: !!d['off' + i], a1: d['a1_' + i] || '', b1: d['b1_' + i] || '', a2: d['a2_' + i] || '', b2: d['b2_' + i] || ''};
      if ((x.a1 && !x.b1) || (!x.a1 && x.b1) || (x.a2 && !x.b2) || (!x.a2 && x.b2)) return toast(`أكمل وقت البداية والنهاية ليوم ${DAYS[i]}`); hours['d' + i] = x; }
    put('settings', 'main', {hours, showRate: !!d.showRate}).then(() => toast('تم الحفظ')); };
  if (r === 'settings' && $('#brf')) {
    const pick = (id, k, max, type, q) => { const i = $(id); if (i) i.onchange = () => { const f = i.files[0]; if (f) readImg(f, max, type, q, u => { brEdit[k] = u; render(); toast('اضغط حفظ صفحة الترحيب'); }); }; };
    pick('#brLogo', 'logo', 360, 'image/png', 1); pick('#brBg', 'bg', 1200, 'image/jpeg', .72);
    $('#brf').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const v = {name2: (d.name2 || '').trim()}; SOC.forEach(([k]) => v[k] = (d[k] || '').trim());
      try {
        if (Object.keys(brEdit).length) { const b = {...S.brand, logo: brandV('logo'), bg: brandV('bg')}; await F.setDoc(F.doc(db, 'settings', 'brand'), b); S.brand = b; brEdit = {}; saveBrand(); audit('تعديل', 'شعار وخلفية صفحة الترحيب'); }
        await put('settings', 'main', v); toast('تم الحفظ'); render();
      } catch (er) { fail(er); }
    };
  }
  if (r === 'settings') document.querySelectorAll('.setlist .card.sec').forEach(c => { const h = c.querySelector(':scope>h3'); if (!h) return; const k = c.id || h.textContent.trim(); c.classList.add('fold'); c.classList.toggle('open', setOpen.has(k));
    h.onclick = () => { const on = !c.classList.contains('open'); document.querySelectorAll('.setlist .card.sec.open').forEach(x => x !== c && x.classList.remove('open')); setOpen.clear(); if (on) setOpen.add(k); c.classList.toggle('open', on); if (on) setTimeout(() => c.scrollIntoView({block: 'start', behavior: 'smooth'}), 30); }; });
  if (r === 'settings' || r === 'qr') { qr($('#mq'), baseURL() + '#menu'); const w = $('#qrWhy'); if (w) w.oninput = () => { qrDraft = w.value; w.classList.remove('bad'); }; }
  if (r === 'settings') { $('#sf').onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); put('settings', 'main', {name: d.name.trim() || 'Local Cafe', tagline: d.tagline.trim(), vatNo: (d.vatNo || '').trim(), vat: +d.vat || 0, msgNew: d.msgNew, msgReady: d.msgReady, loyalty: +d.loyalty || 0}).then(() => toast('تم الحفظ')); }; }
  if (r === 'customers') { const i = $('#q'); i.oninput = () => { q = i.value.trim(); const pos = i.selectionStart; render(); const j = $('#q'); j.focus(); j.setSelectionRange(pos, pos); }; }
  if (r === 'audit') { bindRange('auR', au); const i = $('#auQ'); if (i) i.oninput = () => { au.q = i.value; const pos = i.selectionStart; render(); const j = $('#auQ'); j.focus(); j.setSelectionRange(pos, pos); }; const w = $('#auW'); if (w) w.onchange = () => { au.who = w.value; render(); }; }
  if (r === 'sales') { bindRange('invR', inv); const i = $('#invQ'); if (i) i.oninput = () => { inv.q = i.value; inv.page = 1; const pos = i.selectionStart; render(); const j = $('#invQ'); j.focus(); j.setSelectionRange(pos, pos); }; }
  if (r === 'products') { const i = $('#pcQ'); if (i) i.oninput = () => { pf.q = i.value; pfApply(); }; }
  if (r === 'reports') { bindRange('repR', rp); if ($('#repT')) $('#repT').onclick = e => { const b = e.target.closest('[data-rt]'); if (b) { rp.type = b.dataset.rt; render(); } }; }
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-star],[data-land],[data-act],[data-add],[data-sub],[data-stp],[data-line],[data-open],[data-scroll],[data-cat],[data-close],[data-st],[data-copy],[data-color],[data-pay],[data-cpay],[data-ot2],[data-pt],[data-per],[data-of],[data-pur],[data-prod],[data-cpn],[data-cpn-share],[data-emp],[data-gift-share],[data-avail],[data-pcat],[data-eta]');
  if (!t) return; const d = t.dataset;
  if ('close' in d) return closeSheet();
  if (d.land) return landPick(d.land);
  if (d.add) { e.stopPropagation(); addToCart(d.add); renderMenuKeep(); return; }
  if (d.sub) { e.stopPropagation(); subFromCart(d.sub); renderMenuKeep(); return; }
  if ('stp' in d) return; /* a tap on the number does nothing */
  if (d.star) { const c = $('#rateC')?.value || ''; rateStars[d.oid] = +d.star; renderTrack(d.oid); if ($('#rateC')) $('#rateC').value = c; return; }
  if (d.line) { changeLine(d.line, +d.d); cartCount() ? checkout() : closeSheet(); renderMenuKeep(); return; }
  if (d.open) return itemSheet(d.open);
  if (d.scroll) { const r = $('#rail'); r && r.scrollBy({left: -d.scroll * r.clientWidth * .8, behavior: 'smooth'}); return; }
  if (d.cat) { const sec = $('#sec-' + CSS.escape(d.cat)); if (sec) scrollTo({top: sec.getBoundingClientRect().top + scrollY - 70, behavior: 'smooth'}); return; }
  if (d.copy) return copy(d.copy);
  if (d.color) { ck.color = d.color; document.querySelectorAll('.sw').forEach(s => s.classList.toggle('on', s === t)); return; }
  if (d.pt) { ck.ptype = d.pt; checkout(); return; }
  if ('eta' in d) { const v = d.eta === 'at' ? 'at' : +d.eta; ck.eta = ck.eta === v ? '' : v; checkout(); if (ck.eta === 'at') setTimeout(() => $('#ckf [name=etaT]')?.focus(), 50); return; }
  if (d.ot2) { ck.otype = d.ot2; try { localStorage.setItem('lc.otype', d.ot2); } catch (e) {} checkout(); return; }
  if (d.cpay) { ck.cpay = d.cpay; try { localStorage.setItem('lc.cpay', d.cpay); } catch (e) {} document.querySelectorAll('#cpaySeg button').forEach(b => b.classList.toggle('on', b === t)); checkout(); return; }
  if (d.pay) { ck.pay = d.pay; checkout(); return; }
  if (d.per) { period = +d.per; return render(); }
  if (d.of) { ordFilter = d.of; return render(); }
  if (d.st) { const o = S.orders.find(x => x.id === d.st); if (!o) return; (async () => { if (d.to !== 'new' && !(await useGift(o))) return; put('orders', o.id, {status: d.to, ['t_' + d.to]: Date.now(), ...(d.to === 'delivered' && needPay(o) ? {paid: true, paidAt: Date.now(), paidBy: me?.name || '', paidById: me?.id || ''} : {})}, false).then(() => o.source === 'qr' && notifyCust(o.id)); audit('تغيير حالة', 'طلب #' + o.no, STATUS[o.status][0] + ' ← ' + STATUS[d.to][0]); if (d.to === 'delivered') { earnPoints(o); doneToast(o); } })(); return; }
  if (d.pur) return purForm(d.pur);
  if (d.exp) return expForm(d.exp);
  if (d.prod) return prodForm(d.prod);
  if (d.cpn) return cpnForm(d.cpn);
  if (d.cpnShare) return cpnShare(d.cpnShare);
  if (d.emp) return empForm(d.emp);
  if (d.giftShare) return giftShare(S.gifts.find(g => g.code === d.giftShare));
  if ('pcat' in d) { pf.cat = d.pcat; pfApply(); return; }
  if (d.avail) { const c = t.closest('.pc'); if (c) { c.classList.toggle('off', !t.checked); const l = c.querySelector('.pc-st'); if (l) l.textContent = t.checked ? 'متاح' : 'مخفي'; } put('products', d.avail, {active: t.checked}); return; }
  e.preventDefault();
  ({checkout, install, 'qr-tgl': qrToggle, 'qr-open': qrOpen, 'qr-save': qrSave, 'reset-all': resetAll, 'qr-pdf': () => qrPDF(baseURL() + '#menu', 'menu-qr.pdf').catch(() => toast('تعذّر إنشاء الملف')), 'staff-home': () => { otAsked = false; go(firstPage()); }, home: () => { endGiftShop(); otAsked = false; render(); scrollTo(0, 0); }, 'br-rm': d => { brEdit[d.k] = ''; render(); toast('اضغط حفظ صفحة الترحيب'); }, 'gift-buy': startGiftShop, 'gift-cancel': () => { endGiftShop(); render(); scrollTo(0, 0); }, 'gift-back': () => closeSheet(), 'apply-code': applyCode, logout, sound: () => enableSound(), 'close-day': () => { salesDay = today(); closeDay(); }, csv: exportCSV, 'inv-more': () => { inv.page++; render(); }, 'rep-csv': repCSV, 'rep-print': () => print(),
    'emp-del': () => empDel(d.id), 'emp-tx': () => empTx(d.id, route() === 'reports' ? rp : null), 'pur-new': () => purForm(), 'exp-new': () => expForm(), 'cust-new': () => custForm(), 'cust-edit': () => custForm(d.id), 'cust-del': () => custDel(d.id), 'prod-new': () => onProducts(() => prodForm()), 'cpn-new': () => cpnForm(), 'gift-staff': giftStaff, 'emp-new': () => empForm(), 
    'cat-new': () => onProducts(() => sheet(`${sh('قسم جديد')}<form id="ctf" class="sec"><label class="f">اسم القسم<input class="in" name="n" required></label><label class="f">الاسم بالإنجليزي<input class="in" name="en" dir="ltr"></label><button class="btn pri block">إضافة</button></form>`, el => { $('#ctf', el).onsubmit = ev => { ev.preventDefault(); const fd = new FormData(ev.target); const n = fd.get('n').trim(); if (!n) return; put('cats', uid(8), {name: n, nameEn: (fd.get('en') || '').trim(), ord: S.cats.length}); closeSheet(); }; })),
    'seed-menu': () => seedMenu().then(() => toast('تمت إضافة المنيو')).catch(fail),
    'gift-activate': async () => { const o = d.oid ? S.orders.find(x => x.id === d.oid) : await giftOrderOf(d.code); if (!o) return toast('طلب الهدية غير موجود');
      { const g = S.gifts.find(x => x.code === o.giftFor) || await fetchGift(o.giftFor); const v = giftShort(g, o.total); if (v) return toast(`ما يمكن التفعيل: سعر الأصناف بالمنيو ${omr(v)} ${cur()}، والمبلغ ${omr(o.total)} بس`); }
      try { const b = F.writeBatch(db); b.update(F.doc(db, 'gifts', o.giftFor), {status: 'active', paid: true, balance: o.total, by: me.name, paidAt: Date.now()}); b.update(F.doc(db, 'orders', o.id), {paid: true, status: 'delivered', t_delivered: Date.now()}); await b.commit(); audit('تفعيل', 'هدية ' + o.giftFor + ' · طلب #' + o.no, omr(o.total)); toast('تفعّلت الهدية، والزبون يقدر يرسلها الحين'); } catch (er) { fail(er); } },
    'got-pay': () => { const o = S.orders.find(x => x.id === d.id); if (!o || o.paid) return; put('orders', o.id, {paid: true, paidAt: Date.now(), paidBy: me?.name || '', paidById: me?.id || ''}, false); audit('استلام مبلغ', 'طلب #' + o.no, PAY[o.pay] + ' · ' + omr(o.total)); toast('تم تسجيل الدفع ✓'); },
    view: () => { try { localStorage.setItem(viewKey(), d.v === 'grid' ? 'grid' : 'list'); } catch (e) {} renderMenuKeep(); },
    'edit-order': () => editOrder(d.id),
    otype: () => pickType(), 'my-loc': () => { if (!navigator.geolocation) return toast('الجهاز ما يدعم تحديد الموقع'); toast('جاري تحديد موقعك…'); navigator.geolocation.getCurrentPosition(p => { ck.loc = `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`; toast('تم إرفاق موقعك'); checkout(); }, () => toast('ما قدرنا نحدد موقعك، اكتب العنوان'), {enableHighAccuracy: true, timeout: 12000}); },
    'inv-edit': () => { document.querySelector('.toast.act')?.remove(); invForm(d.id); }, 'inv-del': () => { document.querySelector('.toast.act')?.remove(); invDel(d.id); }, 'inv-print': () => { document.querySelector('.toast.act')?.remove(); printInv(d.id); }, 'toast-x': () => document.querySelector('.toast.act')?.remove(),
    'add-more': () => { closeSheet(); setTimeout(() => ($('.cats') || $('.item'))?.scrollIntoView({behavior: 'smooth', block: 'start'}), 150); },
    receipt: async () => { const o = S.orders.find(x => x.id === d.id); const img = o && await receiptOf(o); if (!img) return toast('ما فيه إيصال'); sheet(`${sh('إيصال التحويل · طلب ' + o.no)}<div class="sec"><img src="${img}" alt="" style="width:100%;border-radius:14px"><div class="tot"><div class="g" style="border:0;margin:0;padding:0"><span>المبلغ المطلوب</span>${money(o.total)}</div></div></div>`); },
    'edit-cancel': () => { const id = editing?.id; editing = null; cart = []; cartMeta = {coupon: null, gift: null}; go(id ? 'track-' + id : 'menu'); },
    'use-gift': async () => { const g = await fetchGift(d.code); if (!g || !(g.balance > 0)) return toast('الهدية غير متاحة');
      cartMeta.gift = g; posMode = false; if (!ck.name) ck.name = g.to || ''; if (!ck.phone) ck.phone = g.toPhone || '';
      if (g.items?.length) { cart = []; g.items.forEach(i => { const p = S.products.find(x => x.id === i.pid); if (p) addLine(p, defSel(p), i.qty); }); go('menu'); setTimeout(checkout, 300); } else go('menu'); },
    lang: () => setLang(LANG === 'en' ? 'ar' : 'en'),
    'acc-new': () => accForm(), 'acc-edit': () => accForm(d.id), 'acc-stmt': () => accStmt(d.id), 'tx-new': () => txForm(d.k),
    'tx-del': async () => { const t = S.txns.find(x => x.id === d.id); if (!t) return; try { const b = F.writeBatch(db); S.txns.filter(x => t.ref && x.ref === t.ref).forEach(x => b.delete(F.doc(db, 'txns', x.id))); b.delete(F.doc(db, 'txns', t.id)); await b.commit(); audit('حذف', 'حركة مالية: ' + (t.note || accName(t.acc)), omr(t.amount)); toast('تم الحذف'); closeSheet(); } catch (er) { fail(er); } },
    'po-new': () => poForm(), 'po-edit': () => poForm(d.id), 'po-receive': () => poReceive(d.id),
    grp: () => { const g = t.closest('.grp'), open = !g.classList.contains('open'); if (open) { /* one group open at a time */ document.querySelectorAll('.nav .grp.open').forEach(x => x !== g && x.classList.remove('open')); Object.keys(SUB).forEach(k => { if (k !== d.g) { openGrp.delete(k); closedGrp.add(k); } }); } g.classList.toggle('open', open); (open ? openGrp : closedGrp).add(d.g); (open ? closedGrp : openGrp).delete(d.g); },
    drawer: () => { drawer = !drawer; $('.shell')?.classList.toggle('drawer', drawer); },
    'menu-replace': () => sheet(`${sh('المنيو الجديد بالصور')}<div class="sec"><p class="mute" style="margin:0">تنحذف كل الأصناف الحالية، وتنضاف ${MENU_ITEMS.length} أصناف جديدة بصورها (قهوة ساخنة، مشروبات باردة، حلويات). الأسعار مبدئية وتقدر تعدّلها بعدين.</p><div class="mphotos">${MENU_ITEMS.map(i => `<img src="menu/${i[7]}.jpg" alt="" loading="lazy">`).join('')}</div><button class="btn acc block" data-act="menu-replace-ok"><i data-lucide="check"></i> استبدل المنيو</button></div>`),
    'menu-replace-ok': () => replaceMenu(),
    'pts-adj': () => ptsAdj(d.id), 'pts-redeem': () => ptsRedeem(d.id), 'pts-log': () => ptsLog(d.id),
    'my-points': () => myPoints(), 'gift-edit': () => giftEdit(d.code), 'gift-refund': () => giftRefund(d.code), 'gift-del': () => giftDelete(d.code), 'gift-dl': () => giftDownload(d.code), 'gift-scan': () => giftScan(), 'pay-now': () => payOnline(d.id), 'sold-out': () => soldOutSheet(), 'rate-send': () => rateSend(d.id), 'cancel-mine': () => cancelMine(d.id), 'theme-reset': () => { setClr('pri', '#2e6e9e'); setClr('acc', '#1f3a5f'); toast('اضغط حفظ الهوية والألوان'); }, 'clr': () => setClr(d.n, d.v), 'hrs-copy': () => { const f = $('#hrf'); ['a1', 'b1', 'a2', 'b2'].forEach(k => { for (let i = 1; i < 7; i++) f[k + '_' + i].value = f[k + '_0'].value; }); for (let i = 1; i < 7; i++) f['off' + i].checked = f.off0.checked; toast('اضغط حفظ أوقات العمل'); }, 'arrived': async () => { try { await F.updateDoc(F.doc(db, 'orders', d.id), {arrived: Date.now()}); toast('تمام! بلّغنا الموظفين إنك وصلت'); } catch (e) { toast('تعذّر الإرسال، جرّب مرة ثانية'); } }, 'my-orders': () => myOrders(), 'cafe-here': () => { if (!navigator.geolocation) return toast('الجهاز ما يدعم تحديد الموقع'); toast('جاري تحديد موقعك…'); navigator.geolocation.getCurrentPosition(p => { const f = $('#otf'); if (f) f.cafeLoc.value = p.coords.latitude.toFixed(6) + ', ' + p.coords.longitude.toFixed(6); toast('تمام، اضغط حفظ أنواع الطلب'); }, () => toast('ما قدرنا نحدد موقعك، اسمح للمتصفح بالموقع'), {enableHighAccuracy: true, timeout: 15000}); }, 'far-ok': () => { $('.farpop')?.remove(); const b = $('[data-act="arrived"]'); if (b) { b.scrollIntoView({behavior: 'smooth', block: 'center'}); b.classList.add('pulse'); setTimeout(() => b.classList.remove('pulse'), 3000); } }, 'push-on': async () => { if (await pushSub(d.id)) renderTrack(d.id); }, 'refund-done': () => { const o = S.orders.find(x => x.id === d.id); if (!o || !isOwner()) return toast('للمالك فقط'); put('orders', o.id, {refundPending: false, refunded: true, refundedAt: Date.now(), refundBy: me.name}, false); audit('استرجاع', 'طلب #' + o.no + ' (يدوي)', omr(o.total)); toast('تم'); }, 'report-now': () => reportNow(), 'gift-pay': () => { let id = ''; try { id = JSON.parse(localStorage.getItem('lc.giftOrd') || '{}')[d.code]?.id; } catch (e) {} id ? payOnline(id) : toast('تواصل مع المقهى لإكمال الدفع'); }, 'gift-pdf': () => giftPDF(d.code).catch(() => toast('تعذّر تجهيز البطاقة')), 'gift-hand': () => giftHand(d.code), 'gift-rcpt': async () => { const o = await giftOrderOf(d.code); const img = o && await receiptOf(o); if (img) sheet(`${sh('إيصال التحويل')}<div class="sec"><img src="${img}" alt="" style="width:100%;border-radius:14px"></div>`); else toast('ما فيه إيصال'); }, 'audit-reload': () => loadAudit(true),
    redeem: async () => { const g = await fetchGift($('#redeem').value); g ? giftShare(g) : toast('كود غير موجود'); }
  }[d.act] || (() => {}))();
});
function renderMenuKeep() { const y = scrollY; renderMenu(); scrollTo(0, y); }

setInterval(() => { const r = route(); if (me && r === 'orders' && !$('#layer').innerHTML) render(); document.querySelectorAll('[data-eta-t]').forEach(el => { const s = etaLeft(+el.dataset.etaT); if (el.textContent !== s) el.textContent = s; }); }, 30000);

applyLang();
render();
/* New release check: an open staff screen picks up a new version by itself (when nobody is typing),
   so nobody has to clear the cache after an update. */
const MY_V = (document.querySelector('script[src*="app.js"]')?.getAttribute('src') || '').split('v=')[1] || '';
let newV = false;
async function checkUpdate() {
  if (!MY_V || newV || CUST) return;
  try {
    const h = await (await fetch('./index.html?u=' + Date.now(), {cache: 'no-store'})).text();
    const v = (h.match(/app\.js\?v=(\d+)/) || [])[1];
    if (v && v !== MY_V) { newV = true; reloadWhenIdle(); }
  } catch (e) {}
}
function reloadWhenIdle() {
  const busy = () => document.activeElement?.matches('input, textarea, select') || $('#layer .sheet') || document.body.classList.contains('printing');
  /* reload at most once every 5 minutes: if the web host still hands out the old page for a while, the screen would otherwise keep reloading */
  if (!busy()) { const k = 'lc.reloadAt', last = +sessionStorage.getItem(k) || 0; if (Date.now() - last < 300000) { newV = false; return; } sessionStorage.setItem(k, Date.now()); return location.reload(); }
  setTimeout(reloadWhenIdle, 5000);
}
setInterval(checkUpdate, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
setTimeout(checkUpdate, 8000);
}
