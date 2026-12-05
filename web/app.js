/* e-finance DLH Kabupaten Bengkalis — aplikasi web (tanpa build step).
 * Backend: Supabase Edge Function "ekeuangan-api" (window.EKEUANGAN_API_BASE).
 * Menu: Dashboard, DPA, BKU (tabel input), RFK (tabel input), Katalog Laporan, Laporan RFK, Pengguna.
 */
(() => {
  'use strict';

  // ------------------------------------------------------------------ util
  const BASE = String(window.EKEUANGAN_API_BASE || '').replace(/\/+$/, '');
  const SKEY = 'efinance.session';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const rp = (v) => nf0.format(Math.round(Number(v) || 0));
  const pc = (v) => (Number(v) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (a, b) => (b ? (a / b) * 100 : 0);
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const initials = (s) => String(s || '?').replace(/[^A-Za-z ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const parseNum = (v) => {
    const s = String(v ?? '').trim().replace(/\s/g, '');
    if (!s) return 0;
    // format Indonesia: 1.234.567,89
    const n = Number(s.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  const toIso = (d) => {
    const s = String(d || '').trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (m) { const i = BULAN.findIndex((b) => b.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3))); if (i >= 0) return `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  };
  const fmtTgl = (d) => {
    const iso = toIso(d);
    if (!iso) return d || '';
    const [y, mo, da] = iso.split('-');
    return `${Number(da)} ${BULAN[Number(mo) - 1]} ${y}`;
  };

  // ------------------------------------------------------------------ ikon (garis, 24px)
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    dpa: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    bku: '<path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/>',
    rfk: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    report: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    rfkrep: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 16v-4M12 16V8M17 16v-6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    check: '<path d="M5 12.5 10 17l9-10"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    back: '<path d="M15 18 9 12l6-6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
    coins: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    chevL: '<path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/>',
    chevR: '<path d="M13 17l5-5-5-5M6 17l5-5-5-5"/>',
  };
  const ic = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

  // ------------------------------------------------------------------ sesi & API
  const S = { session: null, app: null, rfk: null, rfkInput: {}, rfkInputList: null, users: null };
  try { S.session = JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch { S.session = null; }
  try { S.collapsed = localStorage.getItem('efinance.nav.collapsed') === '1'; } catch { S.collapsed = false; }
  const saveSession = (s) => { S.session = s; if (s) sessionStorage.setItem(SKEY, JSON.stringify(s)); else sessionStorage.removeItem(SKEY); };

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (S.session?.token) headers['X-Ekeuangan-Session'] = S.session.token;
    let res;
    try {
      res = await fetch(BASE + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'omit' });
    } catch {
      throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    }
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (res.status === 401 && path !== '/api/auth/login') {
      saveSession(null); resetData(); location.hash = '#/login';
      throw new Error((data && data.error) || 'Sesi berakhir. Silakan masuk kembali.');
    }
    if (!res.ok) throw new Error((data && data.error) || `Gagal (${res.status})`);
    return data;
  }
  const resetData = () => { S.app = null; S.rfk = null; S.rfkInput = {}; S.rfkInputList = null; S.users = null; };
  const loadApp = async (force) => { if (!S.app || force) S.app = await api('/api/app'); return S.app; };
  const loadRfk = async () => { if (!S.rfk) S.rfk = await api('/api/rfk'); return S.rfk; };
  const loadRfkInput = async (b, force) => { if (!S.rfkInput[b] || force) S.rfkInput[b] = await api(`/api/rfk/input/${b}`); return S.rfkInput[b]; };

  const role = () => S.session?.user?.role || '';
  const canWrite = () => ['admin', 'bendahara'].includes(role());
  const canRfk = () => ['admin', 'bendahara', 'pptk'].includes(role());
  const isAdmin = () => role() === 'admin';

  // ------------------------------------------------------------------ toast & modal
  let toastT;
  function toast(msg, err) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('err', !!err); t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, err ? 6000 : 3000);
  }
  function modal(title, bodyHtml, onSubmit, submitLabel = 'Simpan') {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal" novalidate>
      <div class="modal-h"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close>${ic('x')}</button></div>
      ${bodyHtml}
      <button class="btn primary" type="submit">${esc(submitLabel)}</button></form>`;
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    $('form', bg).addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', bg);
      btn.disabled = true;
      try { if ((await onSubmit(new FormData(e.target), bg)) !== false) close(); }
      catch (err) { toast(err.message, true); }
      finally { btn.disabled = false; }
    });
    document.body.appendChild(bg);
    setTimeout(() => $('input,select,textarea', bg)?.focus(), 30);
    return bg;
  }

  // ------------------------------------------------------------------ RFK: master sub kegiatan dari dokumen RFK
  function rfkMaster(rfkDoc) {
    const out = [];
    let p = 0, k = 0, s = 0;
    for (const f of rfkDoc?.rfk?.flat || []) {
      if (f.level === 'P') { p++; k = 0; s = 0; out.push({ lv: 'P', nama: f.nama, pagu: f.pagu }); }
      else if (f.level === 'K') { k++; s = 0; out.push({ lv: 'K', nama: f.nama, pagu: f.pagu }); }
      else if (f.level === 'S') {
        s++;
        out.push({ lv: 'S', key: `${p}.${k}.${s}`, nama: f.nama, pagu: Number(f.pagu) || 0, pptk: f.pptk || '',
          target: Number(f.target) || 0, fisik: Number(f.fisik) || 0, keuangan: Number(f.realisasi) || 0 });
      }
    }
    return out;
  }
  const rfkBulanDok = (rfkDoc) => {
    const m = String(rfkDoc?.meta?.periode || rfkDoc?.meta?.kondisi || '').toUpperCase();
    const i = BULAN.findIndex((b) => m.includes(b.toUpperCase()));
    return i >= 0 ? i + 1 : new Date().getMonth() + 1;
  };
  // gabungkan nilai input ke master, lalu hitung agregat program/kegiatan (fisik & target tertimbang pagu)
  function rfkCompute(master, values) {
    const rows = master.map((r) => (r.lv === 'S' ? { ...r, ...(values[r.key] || { target: 0, fisik: 0, keuangan: 0, keterangan: '' }) } : { ...r }));
    const agg = (from, stopLv) => {
      let pagu = 0, keu = 0, fw = 0, tw = 0;
      for (let i = from + 1; i < rows.length; i++) {
        const r = rows[i];
        if (stopLv.includes(r.lv)) break;
        if (r.lv === 'S') { pagu += r.pagu; keu += r.keuangan; fw += r.fisik * r.pagu; tw += r.target * r.pagu; }
      }
      return { pagu, keuangan: keu, fisik: pagu ? fw / pagu : 0, target: pagu ? tw / pagu : 0 };
    };
    rows.forEach((r, i) => { if (r.lv === 'P') Object.assign(r, agg(i, ['P'])); else if (r.lv === 'K') Object.assign(r, agg(i, ['P', 'K'])); });
    const subs = rows.filter((r) => r.lv === 'S');
    const pagu = sum(subs, (r) => r.pagu), keu = sum(subs, (r) => r.keuangan);
    const total = { pagu, keuangan: keu, fisik: pagu ? sum(subs, (r) => r.fisik * r.pagu) / pagu : 0, target: pagu ? sum(subs, (r) => r.target * r.pagu) / pagu : 0 };
    return { rows, total };
  }
  const inputToValues = (inp) => Object.fromEntries((inp?.rows || []).map((r) => [r.key, r]));

  // ------------------------------------------------------------------ layout
  const NAV = [
    ['dashboard', 'Dashboard', 'home'],
    ['dpa', 'DPA', 'dpa'],
    ['bku', 'BKU', 'bku'],
    ['rfk', 'RFK', 'rfk'],
    ['laporan', 'Katalog Laporan', 'report'],
    ['laporan-rfk', 'Laporan RFK', 'rfkrep'],
    ['pengguna', 'Pengguna', 'users'],
  ];
  function shell(active, title, subtitle, body, right = '') {
    const u = S.session?.user || {};
    const periode = S.app?.meta?.periode || '';
    return `<div class="shell${S.collapsed ? ' collapsed' : ''}">
      <aside class="sidebar">
        <div class="brand"><img src="/logo-bengkalis.png" alt=""><div><b>e-finance</b><span>DLH Kab. Bengkalis</span></div></div>
        <div class="menu-label"><span>Menu</span><button class="icon-btn collapse-btn" data-act="toggle-nav" title="${S.collapsed ? 'Lebarkan menu' : 'Ciutkan menu'}">${ic(S.collapsed ? 'chevR' : 'chevL')}</button></div>
        <nav class="nav">${NAV.filter(([id]) => id !== 'pengguna' || isAdmin()).map(([id, label, icon]) =>
          `<a href="#/${id}" class="${id === active ? 'active' : ''}" title="${label}">${ic(icon)}<span>${label}</span></a>`).join('')}</nav>
        <div class="side-foot">
          <div class="avatar">${esc(initials(u.nama))}</div>
          <div class="who"><b>${esc(u.nama || '')}</b><span>${esc(u.roleLabel || u.role || '')}</span></div>
          <button class="icon-btn" title="Keluar" data-act="logout">${ic('logout')}</button>
        </div>
      </aside>
      <main class="main">
        <header class="topbar"><div><h1>${esc(title)}</h1><p>${subtitle}</p></div>
          <div class="toolbar">${right}${periode ? `<span class="chip">${ic('cal')} ${esc(periode)} · TA ${esc(S.app?.meta?.tahun || '')}</span>` : ''}</div></header>
        <section class="content">${body}</section>
      </main></div>`;
  }

  // ------------------------------------------------------------------ halaman: login
  function pageLogin() {
    document.title = 'Masuk · e-finance DLH Bengkalis';
    $('#app').innerHTML = `<div class="login"><div class="login-card">
      <div class="brand"><img src="/logo-bengkalis.png" alt=""><div><b>e-finance</b><span>Dinas Lingkungan Hidup Kab. Bengkalis</span></div></div>
      <h1>Masuk</h1><p>Gunakan username atau NIP yang terdaftar.</p>
      <form id="f-login">
        <div class="field"><label>Username / NIP</label><input class="input" name="identitas" autocomplete="username" required></div>
        <div class="field"><label>Kata sandi</label><input class="input" type="password" name="password" autocomplete="current-password" required></div>
        <button class="btn primary" type="submit">Masuk</button>
      </form>
      <div class="login-note">Aplikasi internal DLH Kabupaten Bengkalis — bukan aplikasi SIPD Kemendagri. Jangan gunakan kata sandi SIPD.</div>
    </div></div>`;
    $('#f-login').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const btn = $('button', e.target); btn.disabled = true;
      try {
        const r = await api('/api/auth/login', { method: 'POST', body: { identitas: fd.get('identitas'), password: fd.get('password') } });
        saveSession({ token: r.token, user: r.user }); resetData();
        location.hash = '#/dashboard';
      } catch (err) { toast(err.message, true); }
      finally { btn.disabled = false; }
    });
  }

  // ------------------------------------------------------------------ halaman: dashboard
  async function pageDashboard() {
    const d = await loadApp();
    const rk = d.ringkasan, res = d.resume || {};
    const bkuRows = (d.bku || []).filter((b) => b.uraian && (b.penerimaan || b.pengeluaran)).slice(-6).reverse();
    const progs = d.programs || [];
    const maxP = Math.max(1, ...progs.map((p) => p.pagu));
    const bw = 34, gap = 26, ch = 190, w = progs.length * (bw * 2 + 6 + gap) + 60;
    const bars = progs.map((p, i) => {
      const x = 50 + i * (bw * 2 + 6 + gap);
      const hp = (p.pagu / maxP) * ch, hr = (p.sd / maxP) * ch;
      return `<g><rect x="${x}" y="${20 + ch - hp}" width="${bw}" height="${hp}" rx="6" fill="#D9E1EC"><title>${esc(p.nama)} — Pagu Rp ${rp(p.pagu)}</title></rect>
        <rect x="${x + bw + 6}" y="${20 + ch - hr}" width="${bw}" height="${hr}" rx="6" fill="#22A06B"><title>${esc(p.nama)} — Realisasi Rp ${rp(p.sd)} (${pc(p.persen)}%)</title></rect>
        <text x="${x + bw + 3}" y="${20 + ch + 20}" text-anchor="middle" font-size="14" fill="#8A94A6">${esc(p.kode.split('.').pop())}</text></g>`;
    }).join('');
    const grid = [0, .25, .5, .75, 1].map((t) => `<line x1="40" x2="${w}" y1="${20 + ch - t * ch}" y2="${20 + ch - t * ch}" stroke="#EEF1F5"/><text x="0" y="${24 + ch - t * ch}" font-size="13" fill="#8A94A6">${t ? (maxP * t / 1e9).toFixed(0) + ' M' : '0'}</text>`).join('');
    const bidang = (d.bidang || []).slice().sort((a, b) => b.pagu - a.pagu);

    $('#app').innerHTML = shell('dashboard', 'Ringkasan', `Selamat datang kembali, ${esc(S.session.user.nama)}!`, `
      <div class="grid-2">
        <div class="card">
          <div class="card-h"><h2>Pagu Anggaran ${esc(d.meta.opd)}</h2></div>
          <div class="big">Rp ${rp(rk.pagu)} <span class="pill up">${pc(rk.persen)}%</span><small>terealisasi (SPJ)</small></div>
          <div class="actions-2">
            <a class="btn-soft" href="#/bku">${ic('up')} Input BKU</a>
            <a class="btn-soft" href="#/rfk">${ic('down')} Input RFK</a>
          </div>
          <div class="card-h"><h2>Posisi Anggaran & Kas</h2><a class="link-btn" href="#/laporan">${ic('report')} Katalog Laporan</a></div>
          <div class="tiles">
            ${tile('coins', '#22A06B', 'Realisasi s.d. bulan ini', rk.realSd)}
            ${tile('wallet', '#006EFF', 'Sisa Anggaran', rk.sisa)}
            ${tile('bku', '#13B7FF', 'Saldo Kas (BKU)', res.Saldo?.sd)}
            ${tile('target', '#D97706', 'Saldo Panjar', res['Saldo Panjar']?.sd)}
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:20px;min-width:0">
          <div class="card">
            <div class="card-h"><h2>Realisasi RFK</h2><a class="link-btn" href="#/laporan-rfk">${ic('rfkrep')} Laporan RFK</a></div>
            <div class="money-cards" id="rfk-cards">
              <div class="mcard primary"><div class="top">e-finance<span class="rings"><i></i><i></i></span></div><div><div class="lbl">Realisasi keuangan</div><div class="val">…</div></div></div>
              <div class="mcard silver"><div class="top">e-finance<span class="rings"><i></i><i></i></span></div><div><div class="lbl">Realisasi fisik</div><div class="val">…</div></div></div>
            </div>
          </div>
          <div class="card chart">
            <div class="card-h"><div class="legend"><div><span style="--c:#22A06B">Realisasi</span><b>Rp ${rp(rk.realSd)}</b></div><div><span style="--c:#C9D2DE">Pagu</span><b>Rp ${rp(rk.pagu)}</b></div></div><span class="chip">Per program · Rp miliar</span></div>
            <svg viewBox="0 0 ${w} ${ch + 50}">${grid}${bars}</svg>
          </div>
        </div>
      </div>
      <div class="grid-2">
        <div class="card">
          <div class="card-h"><h2>Realisasi per Bidang</h2><span class="muted small">pagu · % SPJ</span></div>
          ${bidang.map((b) => `<div class="bar-row"><div class="nm" title="${esc(b.nama)}">${esc(b.nama)}</div><div class="progress"><i style="width:${Math.min(100, b.persen).toFixed(1)}%"></i></div><div class="num small">${pc(b.persen)}%</div></div>`).join('')}
        </div>
        <div class="card">
          <div class="card-h"><h2>Transaksi BKU Terakhir</h2><a class="link-btn" href="#/bku">Lihat semua ↗</a></div>
          ${bkuRows.map((b) => `<div class="tx"><div class="avatar">${esc(initials(b.uraian))}</div><div class="info"><b>${esc(b.uraian)}</b><span>${esc(fmtTgl(b.tanggal))} · ${b.penerimaan ? 'Penerimaan' : 'Pengeluaran'}</span></div>
            <div class="amt ${b.penerimaan ? 'in' : 'out'}">${b.penerimaan ? '+' : '−'}Rp ${rp(b.penerimaan || b.pengeluaran)}</div></div>`).join('') || '<div class="empty">Belum ada transaksi.</div>'}
        </div>
      </div>`);
    loadRfk().then((r) => {
      const g = r.resume?.groups?.total || {};
      const el = $('#rfk-cards'); if (!el) return;
      el.innerHTML = `
        <div class="mcard primary"><div class="top">e-finance<span class="rings"><i></i><i></i></span></div><div><div class="lbl">Realisasi keuangan · ${esc(r.meta?.periode || '')}</div><div class="val">${pc(g.keuangan)}%</div><div class="small" style="opacity:.85;margin-top:2px">Rp ${rp(g.realisasi)}</div></div></div>
        <div class="mcard silver"><div class="top">e-finance<span class="rings"><i></i><i></i></span></div><div><div class="lbl">Realisasi fisik</div><div class="val">${pc(g.fisik)}%</div></div></div>`;
    }).catch(() => {});
  }
  const tile = (icon, color, label, v) => `<div class="tile"><div class="ic" style="color:${color}">${ic(icon)}</div><div><span>${label}</span><b>Rp ${rp(v)}</b></div></div>`;

  // ------------------------------------------------------------------ halaman: DPA
  async function pageDpa() {
    const d = await loadApp();
    const q = (S.dpaQ || '').toLowerCase();
    const open = S.dpaOpen || (S.dpaOpen = new Set());
    const rows = [];
    for (const p of d.programs) {
      const subs = d.subkegiatan.filter((s) => s.programKode === p.kode && (!q || (s.kode + s.nama + s.pptk).toLowerCase().includes(q)));
      if (!subs.length) continue;
      rows.push(`<tr class="lv-P"><td>${esc(p.kode)}</td><td colspan="2">${esc(p.nama)}</td><td class="num">${rp(p.pagu)}</td><td class="num">${rp(p.sd)}</td><td class="num">${rp(p.pagu - p.sd)}</td><td class="num">${pc(p.persen)}</td><td></td></tr>`);
      for (const s of subs) {
        const o = open.has(s.kode);
        rows.push(`<tr><td><button class="link-btn" data-act="toggle" data-kode="${esc(s.kode)}">${o ? '▾' : '▸'} ${esc(s.kode)}</button></td>
          <td>${esc(s.nama)} ${s.manual ? '<span class="tag">manual</span>' : ''}</td><td class="small muted">${esc(s.pptk)}</td>
          <td class="num">${rp(s.pagu)}</td><td class="num">${rp(s.realSpj)}</td><td class="num">${rp(s.pagu - s.realSpj)}</td><td class="num">${pc(s.persen)}</td>
          <td><div class="row-actions">${canWrite() ? `<button class="icon-btn" title="Tambah rekening" data-act="add-rek" data-kode="${esc(s.kode)}">${ic('plus')}</button>` : ''}
          ${canWrite() && s.manual ? `<button class="icon-btn" title="Hapus sub kegiatan" data-act="del-sub" data-kode="${esc(s.kode)}">${ic('trash')}</button>` : ''}</div></td></tr>`);
        if (o) for (const b of s.belanja) rows.push(`<tr class="small"><td class="muted" style="padding-left:34px">${esc(b.kode)}</td><td colspan="2">${esc(b.nama)} ${b.manual ? '<span class="tag">manual</span>' : ''}</td>
          <td class="num">${rp(b.pagu)}</td><td class="num">${rp(b.realSpj)}</td><td class="num">${rp(b.pagu - b.realSpj)}</td><td class="num">${pc(pct(b.realSpj, b.pagu))}</td>
          <td><div class="row-actions">${canWrite() && b.manual ? `<button class="icon-btn" title="Hapus rekening" data-act="del-rek" data-kode="${esc(s.kode)}" data-rek="${esc(b.kode)}">${ic('trash')}</button>` : ''}</div></td></tr>`);
      }
    }
    const rk = d.ringkasan;
    $('#app').innerHTML = shell('dpa', 'Dokumen Pelaksanaan Anggaran', `${esc(d.meta.jenisDokumen || '')}`, `
      <div class="toolbar"><div class="search">${ic('search')}<input class="input" id="dpa-q" placeholder="Cari kode, sub kegiatan, PPTK…" value="${esc(S.dpaQ || '')}"></div>
        <div class="grow"></div>${canWrite() ? `<button class="btn primary" data-act="add-sub">${ic('plus')} Sub Kegiatan</button>` : ''}</div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Kode</th><th>Program / Sub Kegiatan / Rekening</th><th>PPTK</th><th class="num">Pagu (Rp)</th><th class="num">Realisasi SPJ (Rp)</th><th class="num">Sisa (Rp)</th><th class="num">%</th><th></th></tr></thead>
      <tbody>${rows.join('') || '<tr><td colspan="8" class="empty">Tidak ada data.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="3">Jumlah</td><td class="num">${rp(rk.pagu)}</td><td class="num">${rp(rk.realSd)}</td><td class="num">${rp(rk.pagu - rk.realSd)}</td><td class="num">${pc(rk.persen)}</td><td></td></tr></tfoot></table></div>`);
    const qi = $('#dpa-q');
    qi.addEventListener('input', () => { S.dpaQ = qi.value; clearTimeout(S.dpaT); S.dpaT = setTimeout(() => { render(); setTimeout(() => { const n = $('#dpa-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); });
  }
  const rekFields = (prefix = '') => `<div class="form-grid">
      <div class="field"><label>Kode rekening</label><input class="input" name="${prefix}kode" placeholder="5.1.02.01.001.00024" required></div>
      <div class="field"><label>Pagu (Rp)</label><input class="input num" name="${prefix}pagu" inputmode="numeric" required></div>
      <div class="field full"><label>Uraian rekening</label><input class="input" name="${prefix}nama" required></div></div>`;
  function dpaAddSub() {
    const d = S.app;
    modal('Tambah Sub Kegiatan', `
      <div class="field"><label>Program</label><select class="input" name="programKode">${d.programs.map((p) => `<option value="${esc(p.kode)}">${esc(p.kode)} — ${esc(p.nama)}</option>`).join('')}</select></div>
      <div class="field"><label>Kode sub kegiatan</label><input class="input" name="kode" placeholder="2.11.03.2.01.0005" required></div>
      <div class="field"><label>Nama sub kegiatan</label><input class="input" name="nama" required></div>
      <div class="form-grid"><div class="field"><label>Bidang</label><input class="input" name="bidang" list="dl-bidang" required></div>
      <div class="field"><label>PPTK</label><input class="input" name="pptk" list="dl-pptk" required></div></div>
      <datalist id="dl-bidang">${d.bidang.map((b) => `<option value="${esc(b.nama)}">`).join('')}</datalist>
      <datalist id="dl-pptk">${d.pptk.map((p) => `<option value="${esc(p.nama)}">`).join('')}</datalist>
      <div class="muted small">Rekening belanja pertama:</div>${rekFields('r_')}`, async (fd) => {
      await api('/api/penganggaran/dpa', { method: 'POST', body: {
        kode: fd.get('kode'), nama: fd.get('nama'), programKode: fd.get('programKode'), bidang: fd.get('bidang'), pptk: fd.get('pptk'),
        rekening: [{ kode: fd.get('r_kode'), nama: fd.get('r_nama'), pagu: parseNum(fd.get('r_pagu')) }] } });
      toast('Sub kegiatan ditambahkan.'); await loadApp(true); render();
    });
  }

  // ------------------------------------------------------------------ halaman: BKU (tabel input)
  async function pageBku() {
    const d = await loadApp();
    const q = (S.bkuQ || '').toLowerCase();
    const all = (d.bku || []).filter((b) => b.uraian || b.penerimaan || b.pengeluaran);
    const list = q ? all.filter((b) => (b.noBku + b.uraian + b.kode + b.tanggal).toLowerCase().includes(q)) : all;
    const edit = S.bkuEdit;
    const today = new Date().toISOString().slice(0, 10);
    const inRow = (b, cls, keyAttr) => `<tr class="${cls}" ${keyAttr}>
      <td class="muted small">${b ? esc(String(b.noBku).split('/').pop()) : 'Baru'}</td>
      <td><input class="input" type="date" name="tanggal" value="${esc(b ? toIso(b.tanggal) : today)}"></td>
      <td><input class="input" name="uraian" value="${esc(b?.uraian || '')}" placeholder="Uraian transaksi"></td>
      <td><input class="input" name="kode" value="${esc(b?.kode || '')}" placeholder="Kode rekening / keterangan"></td>
      <td><input class="input num" name="penerimaan" inputmode="numeric" value="${b?.penerimaan ? rp(b.penerimaan) : ''}" placeholder="0"></td>
      <td><input class="input num" name="pengeluaran" inputmode="numeric" value="${b?.pengeluaran ? rp(b.pengeluaran) : ''}" placeholder="0"></td>
      <td class="num muted">${b ? rp(b.saldo) : '—'}</td>
      <td><div class="row-actions"><button class="icon-btn" title="Simpan" data-act="${b ? 'bku-save' : 'bku-add'}">${ic('check')}</button>
        ${b ? `<button class="icon-btn" title="Batal" data-act="bku-cancel">${ic('x')}</button>` : ''}</div></td></tr>`;
    const body = list.map((b) => {
      if (edit === b.id) return inRow(b, 'editing', `data-key="${esc(b.id)}"`);
      return `<tr data-key="${esc(b.id)}"><td class="small" title="${esc(b.noBku)}" style="white-space:nowrap">${esc(String(b.noBku).split('/').pop())} ${b.manual ? '<span class="tag">manual</span>' : b.edited ? '<span class="tag grey">diubah</span>' : ''}</td>
        <td class="small" style="white-space:nowrap">${esc(fmtTgl(b.tanggal))}</td><td>${esc(b.uraian)}</td><td class="small muted" style="word-break:break-word">${esc(b.kode)}</td>
        <td class="num">${b.penerimaan ? rp(b.penerimaan) : ''}</td><td class="num">${b.pengeluaran ? rp(b.pengeluaran) : ''}</td><td class="num">${rp(b.saldo)}</td>
        <td><div class="row-actions">${canWrite() ? `<button class="icon-btn" title="Ubah" data-act="bku-edit">${ic('edit')}</button><button class="icon-btn" title="Hapus" data-act="bku-del">${ic('trash')}</button>` : ''}</div></td></tr>`;
    }).join('');
    $('#app').innerHTML = shell('bku', 'Buku Kas Umum', 'Tabel input transaksi penerimaan dan pengeluaran bendahara', `
      <div class="toolbar"><div class="search">${ic('search')}<input class="input" id="bku-q" placeholder="Cari no. BKU, uraian, kode…" value="${esc(S.bkuQ || '')}"></div>
        <div class="grow"></div><span class="muted small">${list.length} transaksi</span>
        <a class="btn" href="#/cetak/bku">${ic('print')} Cetak BKU</a></div>
      <div class="table-wrap"><table class="data" id="bku-table"><thead><tr><th style="width:70px">No.</th><th style="width:140px">Tanggal</th><th>Uraian</th><th style="width:180px">Kode / Keterangan</th>
        <th class="num" style="width:128px">Penerimaan (Rp)</th><th class="num" style="width:128px">Pengeluaran (Rp)</th><th class="num" style="width:124px">Saldo (Rp)</th><th style="width:80px"></th></tr></thead>
      <tbody>${canWrite() && !q ? inRow(null, 'new', 'data-new="1"') : ''}${body || '<tr><td colspan="8" class="empty">Tidak ada transaksi.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="4">Jumlah</td><td class="num">${rp(sum(list, (b) => b.penerimaan))}</td><td class="num">${rp(sum(list, (b) => b.pengeluaran))}</td><td class="num">${rp(all.at(-1)?.saldo)}</td><td></td></tr></tfoot></table></div>`);
    const qi = $('#bku-q');
    qi.addEventListener('input', () => { S.bkuQ = qi.value; clearTimeout(S.bkuT); S.bkuT = setTimeout(() => { render(); setTimeout(() => { const n = $('#bku-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); });
    $('#bku-table').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('[data-act^="bku-s"],[data-act="bku-add"]', e.target.closest('tr'))?.click(); } });
  }
  const bkuRowData = (tr) => ({
    tanggal: $('[name=tanggal]', tr).value, uraian: $('[name=uraian]', tr).value.trim(), kode: $('[name=kode]', tr).value.trim(),
    penerimaan: parseNum($('[name=penerimaan]', tr).value), pengeluaran: parseNum($('[name=pengeluaran]', tr).value),
  });

  // ------------------------------------------------------------------ halaman: RFK (tabel input)
  async function pageRfk() {
    const r = await loadRfk();
    const master = rfkMaster(r);
    if (!S.rfkBulan) S.rfkBulan = rfkBulanDok(r);
    const b = S.rfkBulan;
    const inp = await loadRfkInput(b);
    let values = inputToValues(inp), prefilled = false;
    if (!inp.rows.length && b === rfkBulanDok(r)) {
      values = Object.fromEntries(master.filter((x) => x.lv === 'S').map((x) => [x.key, { target: x.target, fisik: x.fisik, keuangan: x.keuangan, keterangan: '' }]));
      prefilled = true;
    }
    if (S.rfkDraft && S.rfkDraft.bulan === b) values = S.rfkDraft.values;
    S.rfkVals = { bulan: b, values: structuredClone(values), master };
    const lastSaved = inp.rows.reduce((a, x) => (x.diubah > (a?.diubah || '') ? x : a), null);
    const ro = !canRfk();
    $('#app').innerHTML = shell('rfk', 'Realisasi Fisik & Keuangan', 'Tabel input realisasi kumulatif s.d. akhir bulan per sub kegiatan', `
      <div class="toolbar">
        <div class="field" style="flex-direction:row;align-items:center;gap:10px"><label>Bulan</label>
          <select class="input" id="rfk-bulan" style="width:170px">${BULAN.map((n, i) => `<option value="${i + 1}" ${i + 1 === b ? 'selected' : ''}>${n} ${esc(r.meta?.tahun || '')}</option>`).join('')}</select></div>
        <div class="grow"></div>
        ${lastSaved ? `<span class="muted small">Tersimpan ${new Date(lastSaved.diubah).toLocaleString('id-ID')}${lastSaved.oleh ? ' oleh ' + esc(lastSaved.oleh) : ''}</span>` : ''}
        ${ro ? '' : `<button class="btn" data-act="rfk-copy" ${b === 1 ? 'disabled' : ''}>${ic('copy')} Salin bulan sebelumnya</button>
        <button class="btn primary" data-act="rfk-save">${ic('save')} Simpan</button>`}
        <a class="btn" href="#/cetak/rfk-input?bulan=${b}">${ic('print')} Cetak</a>
      </div>
      ${prefilled ? `<div class="notice blue">Nilai awal diambil dari dokumen RFK impor (${esc(r.meta?.periode || '')}). Periksa lalu klik <b>Simpan</b> untuk menyimpannya sebagai data bulan ${BULAN[b - 1]}.</div>` : ''}
      ${!inp.rows.length && !prefilled ? `<div class="notice">Belum ada data untuk ${BULAN[b - 1]}. Isi tabel atau salin dari bulan sebelumnya.</div>` : ''}
      <div class="table-wrap"><table class="data" id="rfk-table"><thead><tr><th style="width:48px">No</th><th style="min-width:260px">Program / Kegiatan / Sub Kegiatan</th><th class="num">Pagu (Rp)</th>
        <th class="num" style="width:110px">Target Fisik (%)</th><th class="num" style="width:110px">Realisasi Fisik (%)</th><th class="num" style="width:160px">Realisasi Keuangan (Rp)</th>
        <th class="num" style="width:90px">Keu. (%)</th><th class="num">Sisa (Rp)</th><th style="width:150px">Keterangan</th></tr></thead>
        <tbody id="rfk-body"></tbody><tfoot id="rfk-foot"></tfoot></table></div>`);
    drawRfkRows(ro);
    $('#rfk-bulan').addEventListener('change', (e) => { S.rfkBulan = Number(e.target.value); S.rfkDraft = null; render(); });
    $('#rfk-table').addEventListener('input', (e) => {
      const tr = e.target.closest('tr[data-key]'); if (!tr) return;
      const v = S.rfkVals.values[tr.dataset.key] || (S.rfkVals.values[tr.dataset.key] = { target: 0, fisik: 0, keuangan: 0, keterangan: '' });
      const n = e.target.name;
      v[n] = n === 'keterangan' ? e.target.value : parseNum(e.target.value);
      S.rfkDraft = { bulan: S.rfkVals.bulan, values: S.rfkVals.values };
      clearTimeout(S.rfkT); S.rfkT = setTimeout(() => updateRfkAgg(), 150);
    });
  }
  function drawRfkRows(ro) {
    const { rows, total } = rfkCompute(S.rfkVals.master, S.rfkVals.values);
    let no = 0;
    $('#rfk-body').innerHTML = rows.map((x, i) => {
      if (x.lv !== 'S') return `<tr class="lv-${x.lv}" data-agg="${i}"><td></td><td>${esc(x.nama)}</td><td class="num">${rp(x.pagu)}</td><td class="num" data-f="target">${pc(x.target)}</td><td class="num" data-f="fisik">${pc(x.fisik)}</td>
        <td class="num" data-f="keuangan">${rp(x.keuangan)}</td><td class="num" data-f="kp">${pc(pct(x.keuangan, x.pagu))}</td><td class="num" data-f="sisa">${rp(x.pagu - x.keuangan)}</td><td></td></tr>`;
      no++;
      const inpt = (name, val, cls = 'num') => ro ? `<span>${cls === 'num' ? (name === 'keuangan' ? rp(val) : pc(val)) : esc(val)}</span>` : `<input class="input ${cls}" name="${name}" value="${name === 'keterangan' ? esc(val || '') : name === 'keuangan' ? rp(val) : pc(val)}" ${cls === 'num' ? 'inputmode="decimal"' : ''}>`;
      return `<tr data-key="${x.key}" data-i="${i}"><td class="muted">${no}</td><td>${esc(x.nama)}<div class="small muted">${esc(x.pptk || '')}</div></td><td class="num">${rp(x.pagu)}</td>
        <td>${inpt('target', x.target)}</td><td>${inpt('fisik', x.fisik)}</td><td>${inpt('keuangan', x.keuangan)}</td>
        <td class="num" data-f="kp">${pc(pct(x.keuangan, x.pagu))}</td><td class="num" data-f="sisa">${rp(x.pagu - x.keuangan)}</td><td>${inpt('keterangan', x.keterangan, '')}</td></tr>`;
    }).join('');
    $('#rfk-foot').innerHTML = rfkFoot(total);
  }
  const rfkFoot = (t) => `<tr><td></td><td>Jumlah</td><td class="num">${rp(t.pagu)}</td><td class="num">${pc(t.target)}</td><td class="num">${pc(t.fisik)}</td><td class="num">${rp(t.keuangan)}</td><td class="num">${pc(pct(t.keuangan, t.pagu))}</td><td class="num">${rp(t.pagu - t.keuangan)}</td><td></td></tr>`;
  function updateRfkAgg() {
    const { rows, total } = rfkCompute(S.rfkVals.master, S.rfkVals.values);
    $$('#rfk-body tr').forEach((tr) => {
      const i = Number(tr.dataset.agg ?? tr.dataset.i); const x = rows[i]; if (!x) return;
      const set = (f, v) => { const c = $(`[data-f="${f}"]`, tr); if (c) c.textContent = v; };
      if (x.lv !== 'S') { set('target', pc(x.target)); set('fisik', pc(x.fisik)); set('keuangan', rp(x.keuangan)); }
      set('kp', pc(pct(x.keuangan, x.pagu))); set('sisa', rp(x.pagu - x.keuangan));
    });
    $('#rfk-foot').innerHTML = rfkFoot(total);
  }

  // ------------------------------------------------------------------ halaman: pengguna
  async function pageUsers() {
    if (!isAdmin()) { location.hash = '#/dashboard'; return; }
    await loadApp();
    const r = await api('/api/admin/users');
    S.users = r.users;
    $('#app').innerHTML = shell('pengguna', 'Manajemen Pengguna', 'Akun operator e-finance, peran, dan status', `
      <div class="toolbar"><div class="grow"></div><button class="btn primary" data-act="user-add">${ic('plus')} Pengguna</button></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Nama</th><th>Username</th><th>NIP</th><th>Jabatan</th><th>Peran</th><th>Status</th><th>Terakhir masuk</th><th></th></tr></thead>
      <tbody>${r.users.map((u) => `<tr data-id="${u.id}"><td><b>${esc(u.nama)}</b></td><td>${esc(u.username)}</td><td class="small">${esc(u.nip)}</td><td class="small">${esc(u.jabatan)}</td>
        <td><span class="tag">${esc(u.roleLabel)}</span></td><td>${u.aktif ? '<span class="pill up">Aktif</span>' : '<span class="pill grey">Nonaktif</span>'}</td>
        <td class="small muted">${u.terakhirMasuk ? new Date(u.terakhirMasuk).toLocaleString('id-ID') : '—'}</td>
        <td><div class="row-actions"><button class="icon-btn" title="Ubah" data-act="user-edit">${ic('edit')}</button><button class="icon-btn" title="Atur ulang kata sandi" data-act="user-pass">${ic('key')}</button>
        ${u.id !== S.session.user.id ? `<button class="icon-btn" title="Hapus" data-act="user-del">${ic('trash')}</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`);
  }
  const ROLES = [['admin', 'Administrator'], ['bendahara', 'Bendahara Pengeluaran'], ['pptk', 'PPTK'], ['viewer', 'Pimpinan / Viewer']];
  function userForm(u) {
    const isNew = !u;
    modal(isNew ? 'Tambah Pengguna' : 'Ubah Pengguna', `
      <div class="field"><label>Nama lengkap</label><input class="input" name="nama" value="${esc(u?.nama || '')}" required></div>
      <div class="form-grid"><div class="field"><label>Username</label><input class="input" name="username" value="${esc(u?.username || '')}" required></div>
      <div class="field"><label>NIP</label><input class="input" name="nip" value="${esc(u?.nip || '')}"></div></div>
      <div class="field"><label>Jabatan</label><input class="input" name="jabatan" value="${esc(u?.jabatan || '')}"></div>
      <div class="form-grid"><div class="field"><label>Peran</label><select class="input" name="role">${ROLES.map(([v, l]) => `<option value="${v}" ${u?.role === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><select class="input" name="aktif"><option value="1">Aktif</option><option value="0" ${u && !u.aktif ? 'selected' : ''}>Nonaktif</option></select></div></div>
      ${isNew ? '<div class="field"><label>Kata sandi awal (min. 8 karakter)</label><input class="input" type="password" name="password" autocomplete="new-password" required></div>' : ''}`,
    async (fd) => {
      const body = { nama: fd.get('nama'), username: fd.get('username'), nip: fd.get('nip'), jabatan: fd.get('jabatan'), role: fd.get('role'), aktif: fd.get('aktif') === '1', opd: 'Dinas Lingkungan Hidup' };
      if (isNew) await api('/api/admin/users', { method: 'POST', body: { ...body, password: fd.get('password') } });
      else await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body });
      toast('Data pengguna disimpan.'); render();
    });
  }

  // ------------------------------------------------------------------ laporan: definisi
  const KOP = () => `<div class="kop"><img src="/logo-bengkalis.png" alt=""><div><div class="l1">PEMERINTAH KABUPATEN BENGKALIS</div><div class="l2">DINAS LINGKUNGAN HIDUP</div><div class="l3">Tahun Anggaran ${esc(S.app?.meta?.tahun || '')}</div></div><div style="width:58px"></div></div>`;
  const ttd = (left, right, tgl) => `<div class="ttd">
    <div>${left ? `${esc(left.ket || 'Mengetahui,')}<br>${esc(left.jabatan)}<div class="sp"></div><b>${esc(left.nama)}</b><br>NIP. ${esc(left.nip)}` : ''}</div>
    <div>${right ? `Bengkalis, ${esc(tgl || '')}<br>${esc(right.jabatan)}<div class="sp"></div><b>${esc(right.nama)}</b><br>NIP. ${esc(right.nip)}` : ''}</div></div>`;
  const pa = () => ({ ...S.app.meta.pa, jabatan: 'Pengguna Anggaran', ket: 'Mengetahui,' });
  const bp = () => S.app.meta.bp;
  const paRight = () => ({ ...S.app.meta.pa, jabatan: `${S.app.meta.pa.jabatan}\nSelaku Pengguna Anggaran` });
  const th = (cols) => `<thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead>`;

  function rfkFlatTable(flat, opts = {}) {
    let no = 0;
    const body = flat.map((f) => {
      const n = f.level === 'S' ? ++no : '';
      const nm = f.level === 'B' ? `${esc(f.kode || '')} ${esc(f.nama)}` : esc(f.nama);
      const pad = (f.depth || 0) * 10;
      return `<tr class="lv-${f.level}"><td class="c">${n}</td><td style="padding-left:${4 + pad}px">${nm}</td><td class="num">${rp(f.pagu)}</td><td class="num">${pc(f.target)}</td><td class="num">${pc(f.fisik)}</td><td class="num">${rp(f.realisasi)}</td><td class="num">${pc(f.keuangan)}</td><td class="num">${rp(f.sisa)}</td></tr>`;
    }).join('');
    const s = opts.summary;
    return `<table class="rpt">${th(['No', 'Program / Kegiatan / Sub Kegiatan / Rekening', 'Pagu (Rp)', 'Target Fisik (%)', 'Realisasi Fisik (%)', 'Realisasi Keuangan (Rp)', 'Keuangan (%)', 'Sisa (Rp)'])}
      <tbody>${body}</tbody>${s ? `<tbody><tr class="tot"><td></td><td>JUMLAH</td><td class="num">${rp(s.pagu)}</td><td></td><td class="num">${opts.fisik != null ? pc(opts.fisik) : ''}</td><td class="num">${rp(s.realisasi)}</td><td class="num">${pc(pct(s.realisasi, s.pagu))}</td><td class="num">${rp(s.sisa)}</td></tr></tbody>` : ''}</table>`;
  }
  const rfkHeader = (meta) => {
    const lines = Object.entries(meta || {}).filter(([k]) => /^r(7|8|9|10|11)$/.test(k)).map(([, v]) => v).filter(Boolean);
    return `<div class="doc-title">${esc(meta?.r3 || 'LAPORAN REALISASI FISIK DAN KEUANGAN')}</div><div class="doc-sub">${esc(meta?.r4 || '')}<br>${esc(meta?.r5 || '')} — ${esc(meta?.r6 || '')}</div>
      <table class="doc-meta">${lines.map((l) => { const [a, ...b] = l.split(':'); return `<tr><td>${esc(a.trim())}</td><td>: ${esc(b.join(':').trim())}</td></tr>`; }).join('')}</table>`;
  };
  const rfkTgl = () => { const p = S.rfk?.meta?.periode || ''; return p ? p.charAt(0) + p.slice(1).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : ''; };

  const REPORTS = [
    // --- Katalog Laporan (sumber: dokumen anggaran & BKU)
    { id: 'dpa-rincian', grp: 'Penganggaran', judul: 'Rincian Anggaran & Realisasi per Sub Kegiatan dan Rekening', desc: 'Pagu DPA, realisasi SPJ, dan sisa sampai rekening belanja', o: 'landscape',
      body: (d) => {
        const rows = [];
        for (const p of d.programs) {
          rows.push(`<tr class="lv-P"><td>${esc(p.kode)}</td><td>${esc(p.nama)}</td><td class="num">${rp(p.pagu)}</td><td class="num">${rp(p.sd)}</td><td class="num">${rp(p.pagu - p.sd)}</td><td class="num">${pc(p.persen)}</td></tr>`);
          for (const s of d.subkegiatan.filter((x) => x.programKode === p.kode)) {
            rows.push(`<tr class="lv-K"><td>${esc(s.kode)}</td><td>${esc(s.nama)}<br><span style="font-weight:normal">PPTK: ${esc(s.pptk)}</span></td><td class="num">${rp(s.pagu)}</td><td class="num">${rp(s.realSpj)}</td><td class="num">${rp(s.pagu - s.realSpj)}</td><td class="num">${pc(s.persen)}</td></tr>`);
            for (const b of s.belanja) rows.push(`<tr><td>${esc(b.kode)}</td><td style="padding-left:14px">${esc(b.nama)}</td><td class="num">${rp(b.pagu)}</td><td class="num">${rp(b.realSpj)}</td><td class="num">${rp(b.pagu - b.realSpj)}</td><td class="num">${pc(pct(b.realSpj, b.pagu))}</td></tr>`);
          }
        }
        const r = d.ringkasan;
        return `<table class="rpt">${th(['Kode', 'Uraian', 'Pagu (Rp)', 'Realisasi SPJ (Rp)', 'Sisa (Rp)', '%'])}<tbody>${rows.join('')}<tr class="tot"><td></td><td>JUMLAH</td><td class="num">${rp(r.pagu)}</td><td class="num">${rp(r.realSd)}</td><td class="num">${rp(r.pagu - r.realSd)}</td><td class="num">${pc(r.persen)}</td></tr></tbody></table>`;
      }, ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'dpa-program', grp: 'Penganggaran', judul: 'Rekapitulasi Anggaran per Program', desc: 'Pagu, realisasi bulan lalu, bulan ini, s.d. bulan ini, panjar, dan sisa per program', o: 'landscape',
      body: (d) => `<table class="rpt">${th(['Kode', 'Program', 'Sub Keg.', 'Pagu (Rp)', 's.d. Bulan Lalu (Rp)', 'Bulan Ini (Rp)', 's.d. Bulan Ini (Rp)', 'Panjar (Rp)', 'Sisa (Rp)', '%'])}<tbody>
        ${d.programs.map((p) => `<tr><td>${esc(p.kode)}</td><td>${esc(p.nama)}</td><td class="c">${p.jumlahSub}</td><td class="num">${rp(p.pagu)}</td><td class="num">${rp(p.lalu)}</td><td class="num">${rp(p.ini)}</td><td class="num">${rp(p.sd)}</td><td class="num">${rp(p.panjar)}</td><td class="num">${rp(p.sisa)}</td><td class="num">${pc(p.persen)}</td></tr>`).join('')}
        <tr class="tot"><td></td><td>JUMLAH</td><td class="c">${d.ringkasan.jumlahSub}</td><td class="num">${rp(d.ringkasan.pagu)}</td><td class="num">${rp(d.ringkasan.realLalu)}</td><td class="num">${rp(d.ringkasan.realIni)}</td><td class="num">${rp(d.ringkasan.realSd)}</td><td class="num">${rp(d.ringkasan.panjarGu + d.ringkasan.panjarTu)}</td><td class="num">${rp(d.ringkasan.sisa)}</td><td class="num">${pc(d.ringkasan.persen)}</td></tr></tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'bidang', grp: 'Penganggaran', judul: 'Realisasi Anggaran per Bidang', desc: 'Rekap pagu dan realisasi menurut bidang pelaksana', o: 'portrait',
      body: (d) => `<table class="rpt">${th(['No', 'Bidang', 'Sub Keg.', 'Pagu (Rp)', 'Realisasi (Rp)', 'Sisa (Rp)', '%'])}<tbody>${d.bidang.map((b, i) => `<tr><td class="c">${i + 1}</td><td>${esc(b.nama)}</td><td class="c">${b.jumlahSub}</td><td class="num">${rp(b.pagu)}</td><td class="num">${rp(b.sd)}</td><td class="num">${rp(b.sisa)}</td><td class="num">${pc(b.persen)}</td></tr>`).join('')}
        <tr class="tot"><td></td><td>JUMLAH</td><td class="c">${d.ringkasan.jumlahSub}</td><td class="num">${rp(d.ringkasan.pagu)}</td><td class="num">${rp(d.ringkasan.realSd)}</td><td class="num">${rp(d.ringkasan.sisa)}</td><td class="num">${pc(d.ringkasan.persen)}</td></tr></tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'pptk', grp: 'Penganggaran', judul: 'Realisasi Anggaran per PPTK', desc: 'Sub kegiatan yang dikelola tiap PPTK beserta realisasinya', o: 'portrait',
      body: (d) => `<table class="rpt">${th(['No', 'PPTK / Sub Kegiatan', 'Pagu (Rp)', 'Realisasi (Rp)', 'Sisa (Rp)', '%'])}<tbody>${d.pptk.map((p, i) => `<tr class="lv-K"><td class="c">${i + 1}</td><td>${esc(p.nama)}${p.bidang ? ` — ${esc(p.bidang)}` : ''}</td><td class="num">${rp(p.pagu)}</td><td class="num">${rp(p.sd)}</td><td class="num">${rp(p.sisa)}</td><td class="num">${pc(p.persen)}</td></tr>
        ${p.subKegiatan.map((s) => `<tr><td></td><td style="padding-left:14px">${esc(s.kode || '')} ${esc(s.nama)}</td><td class="num">${rp(s.pagu)}</td><td class="num">${rp(s.real)}</td><td class="num">${rp(s.pagu - s.real)}</td><td class="num">${pc(pct(s.real, s.pagu))}</td></tr>`).join('')}`).join('')}</tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },

    { id: 'bku', grp: 'Penatausahaan & Pembukuan', judul: 'Buku Kas Umum (BKU)', desc: 'Seluruh transaksi penerimaan dan pengeluaran beserta saldo berjalan', o: 'landscape',
      body: (d) => {
        const rows = d.bku.filter((b) => b.uraian || b.penerimaan || b.pengeluaran);
        return `<table class="doc-meta"><tr><td>Saldo awal</td><td>: Rp ${rp(d.bkuSaldoAwal)}</td></tr></table><table class="rpt">${th(['No', 'No. BKU', 'Tanggal', 'Uraian', 'Kode / Keterangan', 'Penerimaan (Rp)', 'Pengeluaran (Rp)', 'Saldo (Rp)'])}<tbody>
          ${rows.map((b, i) => `<tr><td class="c">${i + 1}</td><td>${esc(b.noBku)}</td><td>${esc(fmtTgl(b.tanggal))}</td><td>${esc(b.uraian)}</td><td>${esc(b.kode)}</td><td class="num">${b.penerimaan ? rp(b.penerimaan) : ''}</td><td class="num">${b.pengeluaran ? rp(b.pengeluaran) : ''}</td><td class="num">${rp(b.saldo)}</td></tr>`).join('')}
          <tr class="tot"><td></td><td colspan="4">JUMLAH</td><td class="num">${rp(sum(rows, (b) => b.penerimaan))}</td><td class="num">${rp(sum(rows, (b) => b.pengeluaran))}</td><td class="num">${rp(rows.at(-1)?.saldo)}</td></tr></tbody></table>`;
      }, ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'resume-kas', grp: 'Penatausahaan & Pembukuan', judul: 'Ringkasan Penerimaan, Pengeluaran & Saldo Kas', desc: 'Resume BKU: s.d. bulan lalu, bulan ini, s.d. bulan ini; saldo tunai, bank, dan panjar', o: 'portrait',
      body: (d) => `<table class="rpt">${th(['Uraian', 's.d. Bulan Lalu (Rp)', 'Bulan Ini (Rp)', 's.d. Bulan Ini (Rp)'])}<tbody>${Object.entries(d.resume || {}).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${rp(v.lalu)}</td><td class="num">${rp(v.ini)}</td><td class="num">${rp(v.sd)}</td></tr>`).join('')}</tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'panjar', grp: 'Penatausahaan & Pembukuan', judul: 'Buku Pembantu Panjar (UP/GU & TU)', desc: 'Panjar, SPJ, pengembalian, setor kasda, dan sisa per sub kegiatan', o: 'landscape',
      body: (d) => {
        const subs = d.subkegiatan;
        const row = (s, t) => { const p = d.panjar?.[s.kode]?.[t] || {}; return [p.panjar, p.spj, p.kembali, p.kasda, p.sisa]; };
        const rows = subs.map((s) => ({ s, gu: row(s, 'gu'), tu: row(s, 'tu') })).filter((r) => [...r.gu, ...r.tu].some(Boolean));
        const tot = (t, i) => sum(rows, (r) => r[t][i]);
        return `<table class="rpt"><thead><tr><th rowspan="2">Kode</th><th rowspan="2">Sub Kegiatan</th><th colspan="5">UP / GU (Rp)</th><th colspan="5">TU (Rp)</th></tr><tr>${['Panjar', 'SPJ', 'Kembali', 'Kasda', 'Sisa', 'Panjar', 'SPJ', 'Kembali', 'Kasda', 'Sisa'].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>
          ${rows.map((r) => `<tr><td>${esc(r.s.kode)}</td><td>${esc(r.s.nama)}</td>${[...r.gu, ...r.tu].map((v) => `<td class="num">${rp(v)}</td>`).join('')}</tr>`).join('')}
          <tr class="tot"><td></td><td>JUMLAH</td>${[0, 1, 2, 3, 4].map((i) => `<td class="num">${rp(tot('gu', i))}</td>`).join('')}${[0, 1, 2, 3, 4].map((i) => `<td class="num">${rp(tot('tu', i))}</td>`).join('')}</tr></tbody></table>`;
      }, ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'spm', grp: 'Penatausahaan & Pembukuan', judul: 'Register SPM / SP2D', desc: 'Daftar SPM dan SP2D yang diterbitkan pada periode laporan', o: 'landscape',
      body: (d) => `<table class="rpt">${th(['No', 'Tgl SPM', 'No. SPM', 'Tgl SP2D', 'No. SP2D', 'Jenis', 'Uraian', 'Jumlah (Rp)'])}<tbody>${(d.spm || []).map((s, i) => `<tr><td class="c">${i + 1}</td><td>${esc(s.tglSpm)}</td><td>${esc(s.noSpm)}</td><td>${esc(s.tglSp2d)}</td><td>${esc(s.noSp2d)}</td><td class="c">${esc(s.jenis)}</td><td>${esc(s.uraian)}</td><td class="num">${rp(s.jumlah)}</td></tr>`).join('')}
        <tr class="tot"><td></td><td colspan="6">JUMLAH</td><td class="num">${rp(sum(d.spm || [], (s) => s.jumlah))}</td></tr></tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'rekening', grp: 'Penatausahaan & Pembukuan', judul: 'Buku Pembantu Rincian Objek Belanja', desc: 'Gabungan pagu dan realisasi per kode rekening belanja', o: 'portrait',
      body: (d) => `<table class="rpt">${th(['No', 'Kode Rekening', 'Uraian', 'Pagu (Rp)', 'Realisasi (Rp)', 'Sisa (Rp)', '%'])}<tbody>${(d.rekening || []).slice().sort((a, b) => a.kode.localeCompare(b.kode, 'en', { numeric: true })).map((r, i) => `<tr><td class="c">${i + 1}</td><td>${esc(r.kode)}</td><td>${esc(r.nama)}</td><td class="num">${rp(r.pagu)}</td><td class="num">${rp(r.real)}</td><td class="num">${rp(r.pagu - r.real)}</td><td class="num">${pc(pct(r.real, r.pagu))}</td></tr>`).join('')}
        <tr class="tot"><td></td><td colspan="2">JUMLAH</td><td class="num">${rp(sum(d.rekening || [], (r) => r.pagu))}</td><td class="num">${rp(sum(d.rekening || [], (r) => r.real))}</td><td class="num">${rp(sum(d.rekening || [], (r) => r.pagu - r.real))}</td><td></td></tr></tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },

    { id: 'jurnal-kas', grp: 'Jurnal & Laporan Keuangan', judul: 'Jurnal Penerimaan & Pengeluaran Kas', desc: 'Transaksi BKU dalam format jurnal: debet (penerimaan) dan kredit (pengeluaran)', o: 'landscape',
      body: (d) => {
        const rows = d.bku.filter((b) => b.penerimaan || b.pengeluaran);
        return `<table class="rpt">${th(['No', 'Tanggal', 'No. Bukti', 'Uraian', 'Akun / Keterangan', 'Debet (Rp)', 'Kredit (Rp)'])}<tbody>
          ${rows.map((b, i) => `<tr><td class="c">${i + 1}</td><td>${esc(fmtTgl(b.tanggal))}</td><td>${esc(b.noBku)}</td><td>${esc(b.uraian)}</td><td>${esc(b.kode)}</td><td class="num">${b.penerimaan ? rp(b.penerimaan) : ''}</td><td class="num">${b.pengeluaran ? rp(b.pengeluaran) : ''}</td></tr>`).join('')}
          <tr class="tot"><td></td><td colspan="4">JUMLAH</td><td class="num">${rp(sum(rows, (b) => b.penerimaan))}</td><td class="num">${rp(sum(rows, (b) => b.pengeluaran))}</td></tr></tbody></table>`;
      }, ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'jenis', grp: 'Jurnal & Laporan Keuangan', judul: 'Rekapitulasi Pengeluaran per Jenis Pembayaran', desc: 'LS Gaji, LS Barang & Jasa, UP/GU, dan TU: s.d. bulan lalu, bulan ini, s.d. bulan ini', o: 'portrait',
      body: (d) => `<table class="rpt">${th(['No', 'Jenis Pembayaran', 's.d. Bulan Lalu (Rp)', 'Bulan Ini (Rp)', 's.d. Bulan Ini (Rp)'])}<tbody>${(d.jenisBelanja || []).map((j, i) => `<tr><td class="c">${i + 1}</td><td>${esc(j.nama)}</td><td class="num">${rp(j.lalu)}</td><td class="num">${rp(j.ini)}</td><td class="num">${rp(j.sd)}</td></tr>`).join('')}
        <tr class="tot"><td></td><td>JUMLAH</td><td class="num">${rp(sum(d.jenisBelanja || [], (j) => j.lalu))}</td><td class="num">${rp(sum(d.jenisBelanja || [], (j) => j.ini))}</td><td class="num">${rp(sum(d.jenisBelanja || [], (j) => j.sd))}</td></tr></tbody></table>`,
      ttd: () => ttd(pa(), bp(), S.app.meta.tanggalLaporan) },
    { id: 'lra', grp: 'Jurnal & Laporan Keuangan', judul: 'Laporan Realisasi Anggaran (LRA)', desc: 'Anggaran dan realisasi belanja per akun, kelompok, dan jenis', o: 'portrait',
      body: (d) => `<table class="rpt">${th(['Kode', 'Uraian', 'Anggaran (Rp)', 'Realisasi (Rp)', 'Lebih/(Kurang) (Rp)', '%'])}<tbody>${(d.lra || []).map((l) => `<tr class="${l.kode.split('.').length < 3 ? 'lv-P' : ''}"><td>${esc(l.kode)}</td><td style="padding-left:${(l.kode.split('.').length - 1) * 10 + 4}px">${esc(l.nama)}</td><td class="num">${rp(l.pagu)}</td><td class="num">${rp(l.real)}</td><td class="num">${rp(l.pagu - l.real)}</td><td class="num">${pc(l.persen)}</td></tr>`).join('')}</tbody></table>`,
      ttd: () => ttd(null, paRight(), S.app.meta.tanggalLaporan) },

    // --- Laporan RFK (sumber: dokumen RFK & tabel input RFK)
    { id: 'rfk-input', rfk: true, grp: 'Tabel Input RFK', judul: 'RFK Bulanan (dari Tabel Input)', desc: 'Realisasi fisik & keuangan per sub kegiatan hasil input menu RFK', o: 'landscape', bulan: true,
      body: (d, ctx) => {
        const { rows, total } = rfkCompute(rfkMaster(S.rfk), ctx.values);
        let no = 0;
        return `<div class="doc-title">LAPORAN REALISASI FISIK DAN KEUANGAN</div><div class="doc-sub">BELANJA SUB KEGIATAN APBD KABUPATEN BENGKALIS TAHUN ANGGARAN ${esc(S.rfk.meta?.tahun || '')}<br>UNIT KERJA : DINAS LINGKUNGAN HIDUP — KONDISI S.D. AKHIR ${BULAN[ctx.bulan - 1].toUpperCase()} ${esc(S.rfk.meta?.tahun || '')}</div>
          ${ctx.empty ? '<p style="color:#b00">Belum ada data tersimpan untuk bulan ini.</p>' : ''}
          <table class="rpt">${th(['No', 'Program / Kegiatan / Sub Kegiatan', 'Pagu (Rp)', 'Target Fisik (%)', 'Realisasi Fisik (%)', 'Realisasi Keuangan (Rp)', 'Keuangan (%)', 'Sisa (Rp)', 'Keterangan'])}<tbody>
          ${rows.map((x) => `<tr class="lv-${x.lv}"><td class="c">${x.lv === 'S' ? ++no : ''}</td><td>${esc(x.nama)}</td><td class="num">${rp(x.pagu)}</td><td class="num">${pc(x.target)}</td><td class="num">${pc(x.fisik)}</td><td class="num">${rp(x.keuangan)}</td><td class="num">${pc(pct(x.keuangan, x.pagu))}</td><td class="num">${rp(x.pagu - x.keuangan)}</td><td>${esc(x.keterangan || '')}</td></tr>`).join('')}
          <tr class="tot"><td></td><td>JUMLAH</td><td class="num">${rp(total.pagu)}</td><td class="num">${pc(total.target)}</td><td class="num">${pc(total.fisik)}</td><td class="num">${rp(total.keuangan)}</td><td class="num">${pc(pct(total.keuangan, total.pagu))}</td><td class="num">${rp(total.pagu - total.keuangan)}</td><td></td></tr></tbody></table>`;
      }, ttd: (ctx) => ttd(null, paRight(), `${new Date(S.rfk.meta?.tahun || 2026, ctx.bulan, 0).getDate()} ${BULAN[ctx.bulan - 1]} ${S.rfk.meta?.tahun || ''}`), noTitle: true },
    { id: 'rfk-utama', rfk: true, grp: 'Format Cetak RFK', judul: 'RFK Utama (termasuk Gaji & TPP)', desc: 'Seluruh program, kegiatan, sub kegiatan, dan rekening', o: 'landscape',
      body: () => rfkHeader(S.rfk.rfk.meta) + rfkFlatTable(S.rfk.rfk.flat, { summary: S.rfk.rfk.summary, fisik: S.rfk.resume?.groups?.total?.fisik }), ttd: () => ttd(null, paRight(), rfkTgl()), noTitle: true },
    { id: 'rfk-tanpa-gaji', rfk: true, grp: 'Format Cetak RFK', judul: 'RFK di Luar Gaji & TPP', desc: 'Belanja program/kegiatan/sub kegiatan tanpa gaji dan TPP', o: 'landscape',
      body: () => rfkHeader(S.rfk.rfkTanpaGaji.meta) + rfkFlatTable(S.rfk.rfkTanpaGaji.flat, { summary: S.rfk.rfkTanpaGaji.summary, fisik: S.rfk.resume?.groups?.nonGaji?.fisik }), ttd: () => ttd(null, paRight(), rfkTgl()), noTitle: true },
    { id: 'rfk-gaji', rfk: true, grp: 'Format Cetak RFK', judul: 'RFK Gaji & Tunjangan ASN', desc: 'Sub kegiatan penyediaan gaji dan tunjangan ASN', o: 'landscape',
      body: () => rfkHeader(S.rfk.gaji.meta) + rfkFlatTable(S.rfk.gaji.flat, { summary: S.rfk.gaji.summary, fisik: S.rfk.resume?.groups?.gaji?.fisik }), ttd: () => ttd(null, paRight(), rfkTgl()), noTitle: true },
    { id: 'rfk-rekap-jenis', rfk: true, grp: 'Format Cetak RFK', judul: 'Rekap Realisasi per Jenis Belanja', desc: 'Bobot, fisik tertimbang, dan keuangan per jenis belanja', o: 'portrait',
      body: () => { const r = S.rfk.rekapJenis; return `<div class="doc-sub">Kondisi s.d. ${esc(rfkTgl())}</div><table class="rpt">${th(['No', 'Jenis Belanja', 'Pagu (Rp)', 'Bobot (%)', 'Fisik (%)', 'Tertimbang (%)', 'Keuangan (%)', 'Realisasi (Rp)'])}<tbody>
        ${r.rows.map((x) => `<tr><td class="c">${esc(x.no)}</td><td>${esc(x.nama)}</td><td class="num">${rp(x.pagu)}</td><td class="num">${pc(x.bobot)}</td><td class="num">${pc(x.fisik)}</td><td class="num">${pc(x.tertimbang)}</td><td class="num">${pc(x.keuangan)}</td><td class="num">${rp(x.realisasi)}</td></tr>`).join('')}
        <tr class="tot"><td></td><td>JUMLAH</td><td class="num">${rp(r.total.pagu)}</td><td class="num">${pc(r.total.bobot)}</td><td class="num">${pc(r.total.fisik)}</td><td class="num">${pc(r.total.tertimbang)}</td><td class="num">${pc(r.total.keuangan)}</td><td class="num">${rp(r.total.realisasi)}</td></tr></tbody></table>`; },
      ttd: () => ttd(null, paRight(), rfkTgl()) },
    { id: 'rfk-resume', rfk: true, grp: 'Format Cetak RFK', judul: 'Resume Laporan RFK', desc: 'Ringkasan pagu, realisasi fisik & keuangan, dan status paket pengadaan', o: 'portrait',
      body: () => { const r = S.rfk.resume; const g = r.groups || {}; const pg = r.pengadaan || {};
        return `<div class="doc-sub">${esc(r.opd)} — Kondisi s.d. ${esc(r.periode)}</div>
        <table class="rpt">${th(['Uraian', 'Pagu (Rp)'])}<tbody><tr><td>Belanja Gaji dan TPP</td><td class="num">${rp(r.pagu?.gaji)}</td></tr><tr><td>Belanja Program/Kegiatan/Sub Kegiatan</td><td class="num">${rp(r.pagu?.program)}</td></tr><tr class="tot"><td>Jumlah (${esc(r.pagu?.keterangan || '')})</td><td class="num">${rp(r.pagu?.total)}</td></tr></tbody></table><br>
        <table class="rpt">${th(['Kelompok Belanja', 'Fisik (%)', 'Keuangan (%)', 'Realisasi (Rp)', 'Sisa (Rp)'])}<tbody>${['nonGaji', 'gaji', 'total'].map((k) => g[k] ? `<tr class="${k === 'total' ? 'tot' : ''}"><td>${esc(g[k].label)}</td><td class="num">${pc(g[k].fisik)}</td><td class="num">${pc(g[k].keuangan)}</td><td class="num">${rp(g[k].realisasi)}</td><td class="num">${rp(g[k].sisa)}</td></tr>` : '').join('')}</tbody></table><br>
        <table class="rpt">${th(['Paket Pengadaan', 'Jumlah'])}<tbody><tr><td>Paket penyedia diumumkan</td><td class="c">${pg.paket ?? ''}</td></tr><tr><td>Terlaksana</td><td class="c">${pg.terlaksana ?? ''}</td></tr><tr><td>Selesai</td><td class="c">${pg.selesai ?? ''}</td></tr><tr><td>Sedang berjalan</td><td class="c">${pg.sedang ?? ''}</td></tr><tr><td>Belum terlaksana</td><td class="c">${pg.belum ?? ''}</td></tr></tbody></table>
        ${pg.catatan ? `<div class="page-note">${esc(pg.catatan)}</div>` : ''}`; },
      ttd: () => ttd(null, paRight(), rfkTgl()) },
    { id: 'rfk-rencana', rfk: true, grp: 'Format Cetak RFK', judul: 'Rencana Pelaksanaan Kegiatan / Sub Kegiatan', desc: 'Jadwal pelaksanaan per bulan (Januari–Desember)', o: 'landscape',
      body: () => { const r = S.rfk.rencana; return `<div class="doc-sub">${esc(r.opd)}</div><table class="rpt"><thead><tr><th>No</th><th>Program / Kegiatan / Sub Kegiatan</th>${r.months.map((m) => `<th>${esc(m)}</th>`).join('')}<th>Keterangan</th></tr></thead><tbody>
        ${r.rows.map((x) => `<tr class="lv-${x.level}"><td class="c">${esc(x.no ?? '')}</td><td>${esc(x.nama)}</td>${x.bulan.map((v) => `<td class="ck">${v ? '■' : ''}</td>`).join('')}<td>${esc(x.keterangan)}</td></tr>`).join('')}</tbody></table>`; },
      title: () => S.rfk.rencana.judul, ttd: () => ttd(null, paRight(), rfkTgl()) },
    { id: 'rfk-form', rfk: true, grp: 'Format Cetak RFK', judul: 'Rincian Pagu APBD vs SPJ per Rekening', desc: 'Realisasi SPJ per rekening per bulan (form lampiran RFK)', o: 'landscape', paper: 'F4',
      body: () => { const f = S.rfk.form; const rows = [];
        for (const p of f.programs) { rows.push(`<tr class="lv-P"><td>${esc(p.kode)}</td><td colspan="${f.bulan.length + 5}">${esc(p.nama)}</td></tr>`);
          for (const k of p.kegiatan) { rows.push(`<tr class="lv-K"><td>${esc(k.kode)}</td><td colspan="${f.bulan.length + 5}">${esc(k.nama)}</td></tr>`);
            for (const s of k.subkegiatan) { rows.push(`<tr class="lv-K"><td>${esc(s.kode)}</td><td>${esc(s.nama)}</td><td></td><td class="num">${rp(s.pagu)}</td>${f.bulan.map(() => '<td></td>').join('')}<td class="num">${rp(s.totalSpj)}</td><td class="num">${rp(s.sisa)}</td></tr>`);
              for (const it of s.items) rows.push(`<tr><td>${esc(it.kode)}</td><td>${esc(it.nama)}</td><td>${esc(it.satuan || '')}</td><td class="num">${rp(it.pagu)}</td>${it.bulan.map((b) => `<td class="num">${b.nilai ? rp(b.nilai) : ''}</td>`).join('')}<td class="num">${rp(it.totalSpj)}</td><td class="num">${rp(it.sisa)}</td></tr>`); } } }
        return `<div class="doc-sub">Kondisi s.d. ${esc(rfkTgl())}</div><table class="rpt" style="font-size:7pt"><thead><tr><th>Kode</th><th>Uraian</th><th>Sat.</th><th>Pagu (Rp)</th>${f.bulan.map((b) => `<th>${esc(b.slice(0, 3))}</th>`).join('')}<th>Total SPJ (Rp)</th><th>Sisa (Rp)</th></tr></thead><tbody>${rows.join('')}</tbody></table>`; },
      ttd: () => ttd(null, paRight(), rfkTgl()) },
  ];

  // ------------------------------------------------------------------ halaman: katalog laporan & laporan RFK
  async function pageCatalog(rfkMode) {
    const d = await loadApp();
    let rfkDoc = null;
    if (rfkMode) { rfkDoc = await loadRfk(); if (!S.rfkInputList) S.rfkInputList = (await api('/api/rfk/input')).bulan; }
    const list = REPORTS.filter((r) => !!r.rfk === !!rfkMode);
    const groups = [...new Set(list.map((r) => r.grp))];
    const bulanDok = rfkDoc ? rfkBulanDok(rfkDoc) : 0;
    const saved = new Set((S.rfkInputList || []).map((x) => x.bulan));
    const defBulan = S.rfkBulan || (saved.size ? Math.max(...saved) : bulanDok);
    const meta = (r) => r.rfk ? (r.bulan ? 'Tabel input RFK' : `Dokumen RFK · ${esc(rfkDoc?.meta?.periode || '')}`) : `Periode ${esc(d.meta.periode)}`;
    const body = groups.map((g) => `<div class="rep-group"><h3>${esc(g)}</h3><div class="rep-list">${list.filter((r) => r.grp === g).map((r) => `
      <div class="rep" data-rep="${r.id}"><div class="ic">${ic(r.rfk ? 'rfkrep' : 'doc')}</div>
        <div><b>${esc(r.judul)}</b><p>${esc(r.desc)}</p></div>
        <div class="meta">${meta(r)}<span>${r.paper || 'A4'} · ${r.o === 'portrait' ? 'tegak' : 'mendatar'}</span></div>
        <div class="acts">${r.bulan ? `<select class="input" data-bulan style="width:150px;height:36px">${BULAN.map((n, i) => `<option value="${i + 1}" ${i + 1 === defBulan ? 'selected' : ''}>${n}${saved.has(i + 1) ? ' ✓' : ''}</option>`).join('')}</select>` : ''}
          <button class="btn sm" data-act="rep-view">${ic('eye')} Pratinjau</button><button class="btn sm primary" data-act="rep-print">${ic('print')} Cetak</button></div></div>`).join('')}</div></div>`).join('');
    $('#app').innerHTML = shell(rfkMode ? 'laporan-rfk' : 'laporan', rfkMode ? 'Laporan RFK' : 'Katalog Laporan',
      rfkMode ? 'Format cetak Laporan Realisasi Fisik dan Keuangan' : 'Laporan, buku pembantu, dan jurnal siap cetak', body);
  }
  const repUrl = (row, auto) => { const id = row.dataset.rep; const b = $('[data-bulan]', row)?.value; return `#/cetak/${id}?${b ? `bulan=${b}&` : ''}${auto ? 'auto=1' : ''}`; };

  // ------------------------------------------------------------------ halaman: cetak
  async function pageCetak(id, params) {
    const rep = REPORTS.find((r) => r.id === id);
    if (!rep) { location.hash = '#/laporan'; return; }
    const d = await loadApp();
    const ctx = {};
    if (rep.rfk) await loadRfk();
    if (rep.bulan) {
      ctx.bulan = Math.min(12, Math.max(1, Number(params.get('bulan')) || rfkBulanDok(S.rfk)));
      const inp = await loadRfkInput(ctx.bulan);
      ctx.values = inputToValues(inp); ctx.empty = !inp.rows.length;
    }
    const paper = params.get('kertas') || rep.paper || 'A4';
    const orient = params.get('o') || rep.o || 'landscape';
    document.title = `${rep.judul} · e-finance`;
    const back = rep.rfk ? '#/laporan-rfk' : '#/laporan';
    const title = rep.noTitle ? '' : `<div class="doc-title">${esc(rep.title ? rep.title() : rep.judul)}</div><div class="doc-sub">${esc(d.meta.opd.toUpperCase())} — ${rep.rfk ? `Kondisi s.d. ${esc(rfkTgl())}` : `Periode ${esc(d.meta.periode)}`}</div>`;
    $('#app').innerHTML = `<div class="print-page">
      <div class="print-bar"><a class="btn" href="${back}">${ic('back')} Kembali</a><b>${esc(rep.judul)}</b><div class="grow"></div>
        <label class="small muted">Kertas</label><select class="input" id="pp-paper" style="width:90px;height:36px"><option ${paper === 'A4' ? 'selected' : ''}>A4</option><option ${paper === 'F4' ? 'selected' : ''}>F4</option></select>
        <select class="input" id="pp-o" style="width:130px;height:36px"><option value="landscape" ${orient === 'landscape' ? 'selected' : ''}>Mendatar</option><option value="portrait" ${orient === 'portrait' ? 'selected' : ''}>Tegak</option></select>
        <button class="btn primary" data-act="do-print">${ic('print')} Cetak / Simpan PDF</button></div>
      <style id="page-style">@page { size: ${paper === 'F4' ? '215mm 330mm' : 'A4'} ${orient}; margin: 12mm 10mm; }</style>
      <div class="paper ${orient} ${paper}">${KOP()}${title}${rep.body(d, ctx)}${rep.ttd ? rep.ttd(ctx) : ''}
        <div class="page-note">Dicetak dari e-finance DLH Kabupaten Bengkalis · ${new Date().toLocaleString('id-ID')}</div></div></div>`;
    const upd = () => { const q = new URLSearchParams(params); q.set('kertas', $('#pp-paper').value); q.set('o', $('#pp-o').value); q.delete('auto'); location.hash = `#/cetak/${id}?${q}`; };
    $('#pp-paper').addEventListener('change', upd); $('#pp-o').addEventListener('change', upd);
    if (params.get('auto')) setTimeout(() => window.print(), 400);
  }

  // ------------------------------------------------------------------ aksi (delegasi klik)
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    const tr = a.closest('tr');
    try {
      if (act === 'toggle-nav') {
        S.collapsed = !S.collapsed;
        try { localStorage.setItem('efinance.nav.collapsed', S.collapsed ? '1' : '0'); } catch { /* abaikan */ }
        $('.shell')?.classList.toggle('collapsed', S.collapsed);
        a.title = S.collapsed ? 'Lebarkan menu' : 'Ciutkan menu'; a.innerHTML = ic(S.collapsed ? 'chevR' : 'chevL');
        return;
      }
      if (act === 'logout') { try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* abaikan */ } saveSession(null); resetData(); location.hash = '#/login'; return; }
      if (act === 'toggle') { const k = a.dataset.kode; S.dpaOpen.has(k) ? S.dpaOpen.delete(k) : S.dpaOpen.add(k); render(); return; }
      if (act === 'add-sub') return dpaAddSub();
      if (act === 'add-rek') {
        const kode = a.dataset.kode;
        return modal(`Tambah Rekening — ${kode}`, rekFields(), async (fd) => {
          await api(`/api/penganggaran/dpa/${encodeURIComponent(kode)}/rekening`, { method: 'POST', body: { kode: fd.get('kode'), nama: fd.get('nama'), pagu: parseNum(fd.get('pagu')) } });
          toast('Rekening ditambahkan.'); S.dpaOpen.add(kode); await loadApp(true); render();
        });
      }
      if (act === 'del-sub') { if (!confirm(`Hapus sub kegiatan manual ${a.dataset.kode} beserta rekeningnya?`)) return; await api(`/api/penganggaran/dpa/${encodeURIComponent(a.dataset.kode)}`, { method: 'DELETE' }); toast('Sub kegiatan dihapus.'); await loadApp(true); render(); return; }
      if (act === 'del-rek') { if (!confirm(`Hapus rekening ${a.dataset.rek}?`)) return; await api(`/api/penganggaran/dpa/${encodeURIComponent(a.dataset.kode)}/rekening/${encodeURIComponent(a.dataset.rek)}`, { method: 'DELETE' }); toast('Rekening dihapus.'); await loadApp(true); render(); return; }

      if (act === 'bku-add') { a.disabled = true; await api('/api/penatausahaan/bku', { method: 'POST', body: bkuRowData(tr) }); toast('Transaksi ditambahkan.'); await loadApp(true); render(); return; }
      if (act === 'bku-edit') { S.bkuEdit = tr.dataset.key; render(); return; }
      if (act === 'bku-cancel') { S.bkuEdit = null; render(); return; }
      if (act === 'bku-save') { a.disabled = true; await api(`/api/penatausahaan/bku/${encodeURIComponent(tr.dataset.key)}`, { method: 'PUT', body: bkuRowData(tr) }); S.bkuEdit = null; toast('Transaksi diperbarui.'); await loadApp(true); render(); return; }
      if (act === 'bku-del') { if (!confirm('Hapus transaksi ini dari BKU?')) return; await api(`/api/penatausahaan/bku/${encodeURIComponent(tr.dataset.key)}`, { method: 'DELETE' }); toast('Transaksi dihapus.'); await loadApp(true); render(); return; }

      if (act === 'rfk-save') {
        a.disabled = true;
        const rows = S.rfkVals.master.filter((x) => x.lv === 'S').map((x) => { const v = S.rfkVals.values[x.key] || {}; return { key: x.key, nama: x.nama, target: v.target || 0, fisik: v.fisik || 0, keuangan: v.keuangan || 0, keterangan: v.keterangan || '' }; });
        await api(`/api/rfk/input/${S.rfkVals.bulan}`, { method: 'PUT', body: { rows } });
        S.rfkDraft = null; S.rfkInputList = null; await loadRfkInput(S.rfkVals.bulan, true);
        toast(`RFK ${BULAN[S.rfkVals.bulan - 1]} tersimpan.`); render(); return;
      }
      if (act === 'rfk-copy') {
        const prev = await loadRfkInput(S.rfkVals.bulan - 1, true);
        if (!prev.rows.length) { toast(`Belum ada data tersimpan untuk ${BULAN[S.rfkVals.bulan - 2]}.`, true); return; }
        S.rfkDraft = { bulan: S.rfkVals.bulan, values: inputToValues(prev) };
        toast('Nilai bulan sebelumnya disalin. Sesuaikan lalu klik Simpan.'); render(); return;
      }

      if (act === 'user-add') return userForm(null);
      if (act === 'user-edit') return userForm(S.users.find((u) => String(u.id) === tr.dataset.id));
      if (act === 'user-pass') {
        const u = S.users.find((x) => String(x.id) === tr.dataset.id);
        return modal(`Atur Ulang Kata Sandi — ${u.username}`, '<div class="field"><label>Kata sandi baru (min. 8 karakter)</label><input class="input" type="password" name="password" autocomplete="new-password" required></div>', async (fd) => {
          await api(`/api/admin/users/${u.id}/password`, { method: 'POST', body: { password: fd.get('password') } }); toast('Kata sandi diperbarui.');
        });
      }
      if (act === 'user-del') { const u = S.users.find((x) => String(x.id) === tr.dataset.id); if (!confirm(`Hapus akun ${u.username}?`)) return; await api(`/api/admin/users/${u.id}`, { method: 'DELETE' }); toast('Akun dihapus.'); render(); return; }

      if (act === 'rep-view') { location.hash = repUrl(a.closest('.rep'), false); return; }
      if (act === 'rep-print') { location.hash = repUrl(a.closest('.rep'), true); return; }
      if (act === 'do-print') { window.print(); return; }
    } catch (err) { toast(err.message, true); a.disabled = false; }
  });

  // ------------------------------------------------------------------ router
  async function render() {
    const h = location.hash.replace(/^#\/?/, '') || 'dashboard';
    const [path, qs] = h.split('?');
    const [page, arg] = path.split('/');
    if (!S.session?.token) { if (page !== 'login') { location.hash = '#/login'; return; } return pageLogin(); }
    if (page === 'login') { location.hash = '#/dashboard'; return; }
    if (page !== 'cetak') document.title = 'e-finance · DLH Kabupaten Bengkalis';
    if (!S.app) $('#app').innerHTML = '<div class="loading">Memuat data…</div>';
    try {
      if (page === 'dashboard') await pageDashboard();
      else if (page === 'dpa') await pageDpa();
      else if (page === 'bku') await pageBku();
      else if (page === 'rfk') await pageRfk();
      else if (page === 'laporan') await pageCatalog(false);
      else if (page === 'laporan-rfk') await pageCatalog(true);
      else if (page === 'pengguna') await pageUsers();
      else if (page === 'cetak') await pageCetak(arg, new URLSearchParams(qs || ''));
      else location.hash = '#/dashboard';
    } catch (err) {
      if (!S.session) return;
      $('#app').innerHTML = `<div class="loading"><p>${esc(err.message)}</p><button class="btn" onclick="location.reload()">${ic('refresh')} Muat ulang</button></div>`;
    }
  }
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/bku')) S.bkuEdit = null; render(); });
  // jalur lama tanpa hash (mis. /login dari versi sebelumnya) → arahkan ke hash
  if (location.pathname !== '/' && !location.hash) history.replaceState(null, '', '/#/' + location.pathname.replace(/^\/+/, ''));
  render();
})();
