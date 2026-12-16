/* e-keuangan DLH Kabupaten Bengkalis — aplikasi web (tanpa build step).
 * Backend: Supabase Edge Function "ekeuangan-api" (window.EKEUANGAN_API_BASE).
 * Menu: Dashboard, DPA, BKU (tabel input), RFK (input per rekening per triwulan), Laporan BP/BPP, Laporan RFK, Pengguna.
 */
(() => {
  'use strict';

  // ------------------------------------------------------------------ util
  const BASE = String(window.EKEUANGAN_API_BASE || '').replace(/\/+$/, '');
  const SKEY = 'efinance.session';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rp = (v) => nf0.format(Math.round((Number(v) || 0) * 100) / 100);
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
    bank: '<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M3 10h18"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    dpa: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    bku: '<path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/>',
    barchart: '<path d="M5 20V11M12 20V4M19 20v-7"/>',
    rfk: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    report: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    rfkrep: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 16v-4M12 16V8M17 16v-6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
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
    plane: '<path d="M10.5 13.5 3 11l1.5-2 8 1.5L18 5a2 2 0 0 1 3 3l-5.5 5.5 1.5 8-2 1.5-2.5-7.5L9 19l-1-1z"/>',
    banknote: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    bookopen: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    clipcheck: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    coins: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    chevL: '<path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/>',
    chevR: '<path d="M13 17l5-5-5-5M6 17l5-5-5-5"/>',
  };
  const ic = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

  // ------------------------------------------------------------------ sesi & API
  const S = { session: null, app: null, rfk2: null, rfkDrafts: {}, users: null, bulan: null, buku: 'BP', sppd: null, ibku: null };
  // sesi disimpan permanen (localStorage) agar aplikasi tidak keluar saat ditutup; hanya menu Keluar yang menghapusnya
  try {
    S.session = JSON.parse(localStorage.getItem(SKEY) || 'null');
    if (!S.session) { // pindahkan sesi lama (sessionStorage) bila ada
      S.session = JSON.parse(sessionStorage.getItem(SKEY) || 'null');
      if (S.session) localStorage.setItem(SKEY, JSON.stringify(S.session));
    }
  } catch { S.session = null; }
  try { S.ta = localStorage.getItem('efinance.ta') || null; } catch { S.ta = null; }
  try { S.collapsed = localStorage.getItem('efinance.nav.collapsed') === '1'; } catch { S.collapsed = false; }
  const saveSession = (s) => { S.session = s; try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else { localStorage.removeItem(SKEY); sessionStorage.removeItem(SKEY); } } catch { /* abaikan */ } };

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (S.session?.token) headers['X-Ekeuangan-Session'] = S.session.token;
    let res;
    try {
      if (S.ta && path.startsWith('/api/penganggaran')) path += `${path.includes('?') ? '&' : '?'}ta=${encodeURIComponent(S.ta)}`;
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
  const resetData = () => { S.app = null; S.rfk2 = null; S.rfkDrafts = {}; S.users = null; S.ibku = null; S.sppd = null; S.setM = null; S.bulan = null; S.buku = 'BP'; };
  const taNow = () => (location.hash.startsWith('#/dpa') && S.ta) ? String(S.ta) : '';
  const setTa = (v) => { S.ta = v ? String(v) : null; try { v ? localStorage.setItem('efinance.ta', String(v)) : localStorage.removeItem('efinance.ta'); } catch { /* abaikan */ } S.app = null; };
  const loadApp = async (force) => {
    if (force) { S.rfk2 = null; S.ibku = null; } // RFK dan BKU mengikuti DPA: muat ulang setelah DPA berubah
    if (!S.app || force || (S.appTa || '') !== taNow()) {
      const q = new URLSearchParams({ buku: bukuEff() }); if (S.bulan) q.set('bulan', S.bulan); if (taNow()) q.set('ta', taNow());
      S.app = await api(`/api/app?${q}`); S.appTa = taNow();
      if (taNow() && S.app.taAktif && String(S.app.taAktif) !== taNow()) setTa(null);
    }
    return S.app;
  };

  const role = () => S.session?.user?.role || '';
  const canWrite = () => ['admin', 'bendahara', 'bpp'].includes(role());
  const canRfk = () => ['admin', 'bendahara', 'bpp', 'pptk'].includes(role());
  const isAdmin = () => role() === 'admin';
  // akun Kadis = peran "Pimpinan / Viewer"; tampilan ringkas khusus di layar ponsel
  const isMob = () => matchMedia('(max-width: 932px)').matches;
  const kadisM = () => role() === 'viewer' && isMob();
  const canApprove = () => isAdmin() || role() === 'viewer'; // persetujuan SPT: Kadis & Administrator
  const BID_SINGKAT = [['sekretariat', 'Sekretariat'], ['bendahara pengeluaran', 'Sekretariat'], ['tata lingkungan', 'Taling'], ['sampah', 'PSLB3'], ['penaatan', 'TPKLH'], ['pengendalian pencemaran', 'PPKLH']];
  const bidSingkat = (n) => { const t = String(n || '').toLowerCase(); return (BID_SINGKAT.find(([k]) => t.includes(k)) || [0, n])[1]; };
  matchMedia('(max-width: 932px)').addEventListener?.('change', () => { if (role() === 'viewer' && S.session?.token) render(); });
  // BPP: buku dan penulisan BKU dibatasi pada bidangnya sendiri (users.bagian = nama bagian pada master BP/BPP)
  const myBagian = () => (role() === 'bpp' ? String(S.session?.user?.bagian || '') : '');
  const bukuEff = () => myBagian() || S.buku || 'BP';

  // ------------------------------------------------------------------ toast & modal
  let toastT;
  function toast(msg, err) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.toggle('err', !!err); t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, err ? 6000 : 3000);
  }
  // judul kolom dipindah ke dalam kolom (teks petunjuk) seperti form SPT
  function inlineLabels(root) {
    root.querySelectorAll('div.field').forEach((f) => {
      const lb = f.querySelector(':scope > label'), c = f.querySelector(':scope > input, :scope > select, :scope > textarea');
      if (!lb || !c || c.type === 'hidden' || c.type === 'checkbox') return;
      const txt = lb.textContent.trim(); lb.remove(); c.setAttribute('aria-label', txt);
      if (c.tagName === 'SELECT') { if (c.name !== 'subKode') [...c.options].forEach((o) => { if (!o.text.startsWith(txt)) { const v = o.value; o.text = `${txt}: ${o.text}`; o.value = v; } }); return; }
      if (c.type === 'date') { f.classList.add('dtw'); const sp = document.createElement('span'); sp.className = 'ph'; sp.textContent = txt; f.append(sp); const t = () => f.classList.toggle('has', !!c.value); c.addEventListener('input', t); c.addEventListener('change', t); t(); return; }
      if (/\(Rp\)/.test(txt)) { f.classList.add('pf'); const sp = document.createElement('span'); sp.className = 'pfx'; sp.textContent = txt; f.prepend(sp); return; }
      c.placeholder = txt;
    });
  }
  // ---- unduh aplikasi (APK Android / pasang PWA)
  let pwaPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pwaPrompt = e; });
  const APK_URL = 'https://github.com/dlhbengkalis/ekeuangan/releases/download/apk-latest/ekeuangan.apk';
  function appDownload() {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) {
      modal('Pasang di iPhone / iPad', `<div class="app-dl"><p class="muted">${standalone ? 'Aplikasi ini sudah berjalan sebagai aplikasi terpasang.' : 'iOS tidak memakai APK. Pasang lewat <b>Safari</b> (bukan Chrome):'}</p>
        ${standalone ? '' : '<ol><li>Buka <b>ekeuangan.dlhbengkalis.id</b> di Safari.</li><li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas).</li><li>Pilih <b>Tambah ke Layar Utama</b>, lalu <b>Tambah</b>.</li></ol><p class="muted">Ikon e-keuangan muncul di layar utama dan terbuka layar penuh, dengan tampilan yang sama seperti di Android.</p>'}</div>`, () => {}, 'Tutup');
      return;
    }
    const bg = modal('Unduh aplikasi', `<div class="app-dl">
      <p><b>Android (APK)</b><br><span class="muted">Unduh, lalu buka berkasnya dan izinkan "Instal dari sumber tidak dikenal". Isi aplikasi selalu mengikuti versi web terbaru.</span></p>
      <p><b>Pasang dari browser (disarankan)</b><br><span class="muted">${standalone ? 'Aplikasi ini sudah berjalan sebagai aplikasi terpasang.' : pwaPrompt ? 'Pasang e-keuangan ke layar utama tanpa APK.' : 'Chrome Android: menu ⋮ → Instal aplikasi. Tombol di bawah aktif jika browser mendukung.'}</span></p>
      <button type="button" class="btn" data-pwa ${pwaPrompt && !standalone ? '' : 'disabled'}>Pasang dari browser</button>
      <p class="muted" style="margin-top:12px">iPhone/iPad: buka situs ini di Safari → Bagikan → Tambah ke Layar Utama.</p></div>`,
      () => { const a = document.createElement('a'); a.href = APK_URL; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }, 'Unduh APK');
    $('[data-pwa]', bg)?.addEventListener('click', async () => { if (!pwaPrompt) return; pwaPrompt.prompt(); try { await pwaPrompt.userChoice; } catch {} pwaPrompt = null; bg.remove(); });
  }

  function modal(title, bodyHtml, onSubmit, submitLabel = 'Simpan') {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal" novalidate>
      <div class="modal-h"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close>${ic('x')}</button></div>
      ${bodyHtml}
      <button class="btn primary" type="submit">${esc(submitLabel)}</button></form>`;
    { const sb = $('button[type=submit]', bg), cb = $('[data-close]', bg), box = document.createElement('div'); box.className = 'hd-act'; cb.parentNode.insertBefore(box, cb); box.append(sb, cb); }
    if (S.flModal) { inlineLabels($('form', bg)); S.flModal = false; }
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

  // ------------------------------------------------------------------ RFK v2 (format Excel RFK APBD; rumus di rfk-core.js)
  const RC = window.RFKCORE;
  const loadRfk2 = async (force) => {
    if (!S.rfk2 || force) { const r = await api('/api/rfk/v2'); r.idx = RC.indexReal(r.real); r.idxMan = RC.indexReal(r.realManual || r.real); r.bkuSet = new Set((r.bku || []).map(([k, m]) => `${k}|${m}`)); S.rfk2 = r; }
    return S.rfk2;
  };
  const ROMAWI = ['I', 'II', 'III', 'IV'];
  const lastBulan = (r) => RC.lastMonth(r.real) || new Date().getMonth() + 1;
  const fmtNum = (v, d = 0) => { const n = Number(v) || 0; return Math.abs(n) < (d ? 0.005 : 0.5) ? '-' : n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }); };
  const fmtVol = (v) => { const n = Number(v) || 0; return n ? n.toLocaleString('id-ID', { maximumFractionDigits: 4 }) : '-'; };
  const fmtIn = (v, money) => { const n = Number(v) || 0; return n ? n.toLocaleString('id-ID', { maximumFractionDigits: money ? 0 : 4 }) : ''; };
  const tglAkhir = (tahun, b) => `${new Date(tahun, b, 0).getDate()} ${BULAN[b - 1]} ${tahun}`;

  // ------------------------------------------------------------------ layout
  const NAV = [
    ['dashboard', 'Beranda', 'home'],
    ['dpa', 'DPA', 'banknote'],
    ['bku', 'BKU', 'bookopen'],
    ['laporan', 'Laporan BP/BPP', 'clipcheck'],
    ['rfk', 'RFK', 'rfk'],
    ['laporan-rfk', 'Laporan RFK', 'rfkrep'],
    ['sppd', 'SPD', 'car'],
  ];
  // judul menu laporan mengikuti peran: BP -> Laporan BP, BPP -> Laporan BPP, lainnya -> Laporan BP/BPP
  const lapLabel = () => (role() === 'bpp' ? 'Laporan BPP' : role() === 'bendahara' ? 'Laporan BP' : 'Laporan BP/BPP');
  const dpaJenis = () => {
    const a = S.app, t = (a?.tahunList || []).find((x) => String(x.tahun) === String(a?.taAktif));
    const j = String(t?.jenis || a?.meta?.jenisDokumen || '').toUpperCase();
    return /PERGESERAN/.test(j) ? 'DPA Pergeseran' : /DPPA|PERUBAHAN/.test(j) ? 'DPPA' : 'DPA';
  };
  const dpaNamaLengkap = (j) => (j === 'DPPA' ? 'Dokumen Pelaksanaan Perubahan Anggaran' : j === 'DPA Pergeseran' ? 'Dokumen Pelaksanaan Anggaran (Pergeseran)' : 'Dokumen Pelaksanaan Anggaran');
  const NAV_BAWAH = [['pengaturan', 'Pengaturan Data', 'settings'], ['pengguna', 'Pengguna', 'users']];
  const avatarHtml = (u) => `<div class="avatar">${u?.foto ? `<img src="${esc(u.foto)}" alt="">` : esc(initials(u?.nama))}</div>`;
  const taPicker = () => {
    const L = S.app.tahunList, cur = S.app.taAktif, c = L.find((x) => x.tahun === cur);
    return `<span class="ta-pick">${ic('cal')}<select class="input" id="ta-sel" title="Tahun anggaran / periode DPA">${L.map((x) => `<option value="${x.tahun}" ${x.tahun === cur ? 'selected' : ''}>TA ${x.tahun} — ${x.dasar ? 'Dokumen dasar' : esc(x.jenis)}</option>`).join('')}</select>
      ${canWrite() ? `<button class="btn btn-xs" data-act="add-ta" title="Tambah periode tahun anggaran">${ic('plus')} Periode</button>${c && !c.dasar ? `<button class="icon-btn" data-act="del-ta" title="Hapus periode ini">${ic('trash')}</button>` : ''}` : ''}</span>`;
  };
  // ---- tampilan ponsel: bilah navigasi bawah + lembar "Lainnya" (hanya tampil di layar sempit, lihat css)
  const MOB_TABS = [['dashboard', 'Beranda', 'home'], ['dpa', 'DPA', 'banknote'], ['bku', 'BKU', 'bookopen'], ['sppd', 'SPD', 'car']];
  function mobBar(active) {
    const tabs = kadisM() ? [MOB_TABS[0], ['laporan-rfk', 'RFK', 'rfkrep'], ['pptk', 'PPTK', 'users'], MOB_TABS[3]] : MOB_TABS;
    const more = !tabs.some((t) => t[0] === active);
    return `<nav class="mbar" style="--n:${tabs.length + 1}">${tabs.map(([id, l, i]) => `<a href="#/${id}" class="${id === active ? 'on' : ''}">${ic(i)}<span>${id === 'dpa' ? dpaJenis() : l}</span></a>`).join('')}<button type="button" data-act="mbar-more" class="${more ? 'on' : ''}">${ic('menu')}<span>Lainnya</span></button></nav>`;
  }
  function mobMore() {
    const u = S.session?.user || {};
    const items = kadisM() ? [['profil', 'Profil saya', 'users']] : [['laporan', lapLabel(), 'clipcheck'], ['rfk', 'RFK', 'rfk'], ['laporan-rfk', 'Laporan RFK', 'rfkrep'], ...(isAdmin() ? NAV_BAWAH : []), ['profil', 'Profil saya', 'users']];
    const bg = document.createElement('div');
    bg.className = 'msheet-bg';
    bg.innerHTML = `<div class="msheet"><div class="msheet-h">${avatarHtml(u)}<div><b>${esc(u.nama || '')}</b><span>${esc(u.roleLabel || u.role || '')}</span></div></div>
      <div class="msheet-grid">${items.map(([id, l, i]) => `<a href="#/${id}">${ic(i)}<span>${esc(l)}</span></a>`).join('')}
      <button type="button" data-m="app">${ic('download')}<span>Unduh aplikasi</span></button><button type="button" data-m="out">${ic('logout')}<span>Keluar</span></button></div></div>`;
    bg.addEventListener('click', (e) => {
      const m = e.target.closest('[data-m]')?.dataset.m;
      if (e.target === bg || e.target.closest('a') || m) bg.remove();
      if (m === 'app') appDownload();
      if (m === 'out') document.querySelector('[data-act="logout"]')?.click();
    });
    document.body.appendChild(bg);
  }
  const salam = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };

  function shell(active, title, subtitle, body, right = '') {
    const u = S.session?.user || {};
    const periode = S.app?.meta?.periode || '';
    return `<div class="shell${S.collapsed ? ' collapsed' : ''}${kadisM() ? ' kadis' : ''}">
      <aside class="sidebar">
        <div class="brand"><img src="/logo-app.png?v=1" alt="e-keuangan"><div><b>e-keuangan</b><span>DLH Kab. Bengkalis</span></div><button class="icon-btn collapse-btn" data-act="toggle-nav" title="${S.collapsed ? 'Lebarkan menu' : 'Ciutkan menu'}">${ic(S.collapsed ? 'chevR' : 'chevL')}</button></div>
        <div class="menu-label"><span>Menu</span></div>
        <nav class="nav">${NAV.map(([id, label0, icon]) => { const label = id === 'dpa' ? dpaJenis() : id === 'laporan' ? lapLabel() : label0;
          return `<a href="#/${id}" class="${id === active ? 'active' : ''}" title="${label}">${ic(icon)}<span>${label}</span></a>`; }).join('')}</nav>
        <nav class="nav nav-bottom">${isAdmin() ? NAV_BAWAH.map(([id, label, icon]) =>
          `<a href="#/${id}" class="${id === active ? 'active' : ''}" title="${label}">${ic(icon)}<span>${label}</span></a>`).join('') : ''}</nav>
        <div class="side-foot">
          <a class="who-link${active === 'profil' ? ' active' : ''}" href="#/profil" title="Lihat dan ubah profil">${avatarHtml(u)}
            <div class="who"><b>${esc(u.nama || '')}</b><span>${esc(u.roleLabel || u.role || '')}</span></div></a>
          <button class="icon-btn" title="Unduh aplikasi" data-act="get-app">${ic('download')}</button>
          <button class="icon-btn" title="Keluar" data-act="logout">${ic('logout')}</button>
        </div>
      </aside>
      <main class="main">
        <header class="topbar"><div><h1>${esc(title)}</h1><p>${subtitle}</p></div>
          <div class="toolbar">${right}${active === 'dpa' && S.app?.tahunList ? taPicker() : periode ? (true ? `<span class="chip chip-per">${ic('cal')} ${esc(periode.replace(/\s+\d{4}$/, ''))} · TA ${esc(S.app?.meta?.tahun || '')}</span>` : `<span class="chip">${ic('cal')} ${esc(periode)} · TA ${esc(S.app?.meta?.tahun || '')}</span>`) : ''}</div></header>
        <section class="content">${body}</section>
      </main>${mobBar(active)}</div>`;
  }

  // ------------------------------------------------------------------ halaman: login
  function pageLogin() {
    document.title = 'Masuk · e-keuangan';
    const EYE = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.6 10.6 0 0 1 12 19C5.6 19 2 12 2 12a18.6 18.6 0 0 1 5.1-5.9M9.9 5.2A9.9 9.9 0 0 1 12 5c6.4 0 10 7 10 7a18.7 18.7 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2M2 2l20 20"/></svg>';
    $('#app').innerHTML = `<div class="login"><div class="login-bg"><i class="b1"></i><i class="b2"></i><i class="b3"></i></div><div class="login-card">
      <div class="brand"><img src="/logo-app.png?v=1" alt="e-keuangan"><div><b>e-keuangan</b><span>Dinas Lingkungan Hidup Kab. Bengkalis</span></div></div>
      <h1>Masuk</h1><p>Gunakan username atau NIP yang terdaftar.</p>
      <form id="f-login">
        <div class="field"><label>Username / NIP</label><div class="lg-in"><svg class="lg-ic" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg><input class="input" name="identitas" autocomplete="username" required></div></div>
        <div class="field"><label>Kata sandi</label><div class="lg-in"><input class="input pw" type="password" name="password" autocomplete="current-password" required><button type="button" class="lg-eye" aria-label="Tampilkan kata sandi" title="Tampilkan kata sandi">${EYE_OFF}</button></div></div>
        <button class="btn primary" type="submit">Masuk</button>
      </form>
    </div></div>`;
    $('.lg-eye').addEventListener('click', (e) => {
      const inp = $('input[name=password]'), show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      e.currentTarget.innerHTML = show ? EYE : EYE_OFF;
      e.currentTarget.title = show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
      inp.focus();
    });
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
  const rfkCards = (bln, keu, fisik) => `
    <div class="mcard green"><span class="mic">${ic('coins')}</span><div class="mtx"><div class="top">Keuangan</div><div class="lbl">s.d. ${bln}</div></div><div class="val">${keu}</div></div>
    <div class="mcard primary"><span class="mic">${ic('clipcheck')}</span><div class="mtx"><div class="top">Fisik</div><div class="lbl">s.d. ${bln}</div></div><div class="val">${fisik}</div></div>`;
  async function pageDashboard() {
    const d = await loadApp();
    let rk = d.ringkasan, res = d.resume || {};
    const mb = myBagian(); // akun BPP: dashboard hanya untuk bidangnya
    if (mb) {
      const bd = (d.bidang || []).find((b) => normS(b.nama) === normS(mb)) || {};
      rk = { pagu: bd.pagu || 0, realSd: bd.sd || 0, sisa: bd.sisa || 0, persen: bd.persen || 0 };
      res = { Saldo: { sd: d.bukuSaldo?.saldo || 0 }, 'Saldo Panjar': { sd: d.bukuSaldo?.panjar || 0 } };
    }
    const mp = role() === 'pptk' ? String(S.session?.user?.bagian || '') : ''; // akun PPTK: hanya sub kegiatannya (disaring server)
    const bidNm = (n) => (kadisM() ? bidSingkat(n) : /bendahara pengeluaran/i.test(String(n || '')) ? 'Sekretariat' : n);
    const BID_ORD = ['sekretariat', 'tata lingkungan', 'sampah', 'penaatan', 'pengendalian pencemaran'];
    const bidRank = (n) => { const i = BID_ORD.findIndex((k) => String(bidNm(n) || '').toLowerCase().includes(k)); return i < 0 ? 99 : i; };
    const bidang = (d.bidang || []).filter((b) => !mb || normS(b.nama) === normS(mb)).slice().sort((a, b) => bidRank(a.nama) - bidRank(b.nama) || b.pagu - a.pagu);

    const ibi = d.ibku;
    let periodeCtl = '';
    if (ibi && ibi.periode && (ibi.bulan || []).length) {
      const [cY, cM] = String(ibi.periode).split('-');
      const tahunL = [...new Set(ibi.bulan.map((b) => b.slice(0, 4)))];
      const bulanL = ibi.bulan.filter((b) => b.startsWith(cY)).map((b) => b.slice(5));
      periodeCtl = `<select class="input" id="db-bln" style="width:130px" title="Bulan BKU">${bulanL.map((m) => `<option value="${m}" ${m === cM ? 'selected' : ''}>${BULAN[Number(m) - 1]}</option>`).join('')}</select>
        <select class="input" id="db-thn" style="width:92px" title="Tahun BKU">${tahunL.map((y) => `<option value="${y}" ${y === cY ? 'selected' : ''}>${y}</option>`).join('')}</select>
        ${canWrite() ? `<button class="btn btn-xs" data-act="ibku-per-add" title="Tambah periode BKU">${ic('plus')} Periode</button>` : ''}`;
    }
    const perPill = `<span class="per-pill">${ic('cal')} ${esc(ibi?.periode ? BULAN[Number(String(ibi.periode).split('-')[1]) - 1] : '')} · TA ${esc(String(ibi?.periode || '').slice(0, 4))}</span>`;
    $('#app').innerHTML = shell('dashboard', 'Ringkasan', `Selamat datang kembali, ${esc(S.session.user.nama)}!`, `
      <div class="mgreet"><div>${kadisM() ? `<h2>${salam().replace(/ (\w)/, (m, c) => ' ' + c.toUpperCase())}, Pak Kadis</h2>` : `<h2>Halo, ${esc(String(S.session.user.nama || '').split(' ')[0])}!</h2><span>${salam()} · ${esc(S.session.user.roleLabel || S.session.user.role || '')}</span>`}</div>${kadisM() ? '' : avatarHtml(S.session.user)}</div>
      <div class="dash2">
        <div class="dcol">
          <div class="card dpagu">
            <div class="dpagu-top"><span class="dico green">${ic('bank')}</span><div><div class="dt">Pagu Anggaran ${esc(mb || (mp ? 'PPTK ' + mp : d.meta.opd))}</div><div class="big">Rp ${rp(rk.pagu)}</div></div></div>
            <div class="real-grid">
              <span>Terealisasi (SPJ)</span><b>Rp ${rp(rk.realSd)}</b><span class="pill up">${pc(rk.persen)}%</span>
              <span>Sisa Anggaran</span><b>Rp ${rp(rk.sisa)}</b><span></span>
            </div>
            <div class="actions-2">
              <a class="btn-soft" href="#/bku">${ic('up')} Input BKU</a>
              <a class="btn-soft" href="#/rfk">${ic('down')} Input RFK</a>
            </div>
          </div>
          <div class="card dk-kondisi">
            <div class="card-h"><h2><span class="hic green">${ic('wallet')}</span>Kondisi Keuangan s.d ${esc(d.meta.periode || '')}</h2></div>
            <div class="tiles">
              ${tile('coins', '#22A06B', 'Realisasi s.d. bulan ini', rk.realSd)}
              ${tile('wallet', '#006EFF', 'Sisa Anggaran', rk.sisa)}
              ${mp ? '' : tile('bku', '#13B7FF', 'Saldo Kas (BKU)', res.Saldo?.sd)}
              ${mp ? '' : tile('target', '#D97706', 'Saldo Panjar', res['Saldo Panjar']?.sd)}
            </div>
          </div>
          <div class="card dash-bidang">
            <div class="card-h"><h2><span class="hic blue">${ic('barchart')}</span>Realisasi per Bidang</h2><span class="muted small">pagu · % SPJ</span></div>
            <div class="bidang-list">${bidang.map((b) => `<div class="bar-row"><div class="nm" title="${esc(bidNm(b.nama))}">${esc(bidNm(b.nama))}</div><div class="progress"><i style="width:${Math.min(100, b.persen).toFixed(1)}%"></i></div><div class="num small">${pc(b.persen)}%</div></div>`).join('')}</div>
          </div>
        </div>
        <div class="dcol">
          <div class="card dk-rfk">
            <div class="card-h"><h2><span class="hic green">${ic('barchart')}</span>Realisasi RFK</h2><a class="link-btn" href="#/${kadisM() ? 'laporan-rfk' : 'cetak/rfk-lengkap'}">${ic('rfkrep')} Laporan RFK</a></div>
            <div class="money-cards" id="rfk-cards">${rfkCards('', '…', '…')}</div>
          </div>
          <div class="card" id="rfk-cocok" style="display:none"></div>
        </div>
      </div>`, periodeCtl + perPill);
    if (periodeCtl) {
      const pick = (ym) => { S.bulan = ym; S.app = null; render(); };
      const [cY, cM] = String(ibi.periode).split('-');
      $('#db-bln').addEventListener('change', (e) => pick(`${cY}-${e.target.value}`));
      $('#db-thn').addEventListener('change', (e) => { const y = e.target.value; const ms = ibi.bulan.filter((b) => b.startsWith(y)); pick(ms.includes(`${y}-${cM}`) ? `${y}-${cM}` : ms[ms.length - 1]); });
    }
    loadRfk2().then((r) => {
      const b = lastBulan(r);
      const kodeBid = mb ? new Set((d.subkegiatan || []).filter((x) => normS(x.bidang) === normS(mb)).map((x) => x.kode)) : mp ? new Set((d.subkegiatan || []).map((x) => x.kode)) : null;
      const t = RC.compute(r.master, r.idx, b, kodeBid ? { filter: (s) => kodeBid.has(s.kode) } : {});
      const el = $('#rfk-cards'); if (!el) return;
      el.innerHTML = rfkCards(BULAN[b - 1], pc(t.keu) + '%', pc(t.fisik) + '%');
      if (!mp) renderCocokBku(r);
    }).catch(() => {});
  }
  // Pemberitahuan kecocokan Realisasi Fisik dan Keuangan (RFK) dengan BKU s.d. periode BKU terakhir
  function renderCocokBku(r) {
    const el = $('#rfk-cocok'); if (!el || !Array.isArray(r.bkuBulan)) return; // API lama belum mengirim data pembanding BKU
    const c = RC.cocokBku(r);
    el.style.display = '';
    if (!c.ada) {
      el.innerHTML = `<div class="card-h"><h2>Kecocokan RFK dengan BKU</h2><span class="pill grey">Belum ada BKU</span></div>
        <div class="notice blue">Belum ada baris BKU pada tahun ini, jadi realisasi RFK belum bisa dibandingkan.</div>`;
      return;
    }
    const per = BULAN[c.upto - 1];
    const sel = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${rp(Math.abs(v))}`;
    const ok = c.cocok;
    const rows = c.bulan.map((x) => `<tr><td>${BULAN[x.bulan - 1]}</td><td class="num">${rp(x.rfk)}</td><td class="num">${rp(x.bku)}</td><td class="num">${x.cocok ? '0' : sel(x.selisih)}</td><td>${x.cocok ? '<span class="pill up">Cocok</span>' : '<span class="pill red">Belum cocok</span>'}</td></tr>`).join('');
    const notes = [];
    if (c.tak > 1) notes.push(`Belanja BKU Rp ${rp(c.tak)} belum terpetakan ke rekening RFK (kode DPA atau kode belanja tidak ditemukan di RFK).`);
    if (c.tanpaBku.length) notes.push(`${c.tanpaBku.map((m) => BULAN[m - 1]).join(', ')} belum memiliki data BKU di aplikasi, sehingga tidak dibandingkan.`);
    if (c.fisik.keuanganTanpaFisik) notes.push(`${c.fisik.keuanganTanpaFisik} rekening sudah ada realisasi keuangan tetapi realisasi fisiknya masih 0.`);
    if (c.fisik.fisikTanpaKeuangan) notes.push(`${c.fisik.fisikTanpaKeuangan} rekening sudah ada realisasi fisik tetapi realisasi keuangannya masih 0.`);
    if (c.fisik.lebih100) notes.push(`${c.fisik.lebih100} rekening memiliki output fisik melebihi volume DPA.`);
    const top = c.rinci.slice(0, 8).map((x) => `<tr><td>${BULAN[x.bulan - 1]}</td><td title="${esc(x.subNama)}">${esc(x.nama)}</td><td class="num">${rp(x.rfk)}</td><td class="num">${rp(x.bku)}</td><td class="num">${sel(x.selisih)}</td></tr>`).join('');
    el.innerHTML = `
      <div class="card-h"><h2><span class="hic green">${ic('check')}</span>Kecocokan RFK dengan BKU</h2>${ok ? '<span class="pill up">Cocok</span>' : '<span class="pill red">Belum cocok</span>'}</div>
      <div class="${ok ? 'notice blue' : 'notice'}" style="margin-bottom:10px">${ok
        ? `Realisasi keuangan RFK sama dengan belanja BKU s.d. ${per}.`
        : `Realisasi keuangan RFK <b>belum cocok</b> dengan BKU s.d. ${per}: RFK Rp ${rp(c.totalRfk)}, BKU Rp ${rp(c.totalBku)}, selisih ${sel(c.selisih)}.`}
        <span class="muted small"> Realisasi fisik tidak punya pembanding di BKU; yang diperiksa kewajarannya terhadap keuangan.</span></div>
      <div class="table-wrap cocok-tb"><table class="data"><thead><tr><th>Bulan</th><th class="num">RFK (Rp)</th><th class="num">BKU (Rp)</th><th class="num">Selisih</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${!ok && canWrite() ? `<div style="margin-top:12px"><button class="btn-soft" data-act="rfk-sinkron-bku" title="Isi keuangan RFK bulan ber-BKU dengan belanja BKU (fisik tidak diubah)">Sesuaikan RFK dengan BKU</button> <span class="muted small">Mengganti realisasi keuangan RFK s.d. ${per} dengan belanja BKU; cadangan data lama disimpan.</span></div>` : ''}
      ${notes.length ? `<ul class="small" style="margin:10px 0 0 18px;padding:0">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      ${c.rinci.length ? `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">Rekening dengan selisih (${c.rinci.length}${c.rinci.length > 8 ? ', 8 terbesar' : ''})</summary>
        <div class="table-wrap cocok-tb"><table class="data"><thead><tr><th>Bulan</th><th>Rekening</th><th class="num">RFK (Rp)</th><th class="num">BKU (Rp)</th><th class="num">Selisih</th></tr></thead><tbody>${top}</tbody></table></div></details>` : ''}`;
  }
  const tile = (icon, color, label, v) => `<div class="tile"><div class="ic" style="color:${color}">${ic(icon)}</div><div><span>${label}</span><b>Rp ${rp(v)}</b></div></div>`;

  // ------------------------------------------------------------------ halaman: DPA
  const fmtKoef = (v) => (Number(v) || 0).toLocaleString('id-ID', { maximumFractionDigits: 4 });
  const parseKoef = (v) => { const t = String(v || '').trim(); return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/\./g, '')); };
  const kodeAct = (acts) => canWrite() ? `<span class="kode-act">${acts}</span>` : '';
  const actCell = (acts) => `<td class="act-col">${canWrite() ? `<div class="kode-act">${acts}</div>` : ''}</td>`;
  const abtn = (title, act, icon, data) => `<button class="icon-btn" title="${title}" data-act="${act}" ${data}>${ic(icon)}</button>`;
  async function pageDpa() {
    const d = await loadApp();
    const q = (S.dpaQ || '').toLowerCase();
    const open = S.dpaOpen || (S.dpaOpen = new Set());
    const openRek = S.dpaOpenRek || (S.dpaOpenRek = new Set());
    const rows = [], hit = [];
    for (const p of d.programs) {
      const subs = d.subkegiatan.filter((s) => s.programKode === p.kode && (!q || (`${s.kode} ${s.nama} ${s.pptk || ''} ${s.bidang || ''}`).toLowerCase().includes(q)));
      if (!subs.length && q) continue;
      hit.push(...subs);
      const pClosed = (S.dpaClosedProg || (S.dpaClosedProg = new Set())).has(p.kode);
      if (!q) rows.push(`<tr class="lv-P"><td><div class="kode-cell"><button class="arr" data-act="toggle-prog" data-prog="${esc(p.kode)}" title="${pClosed ? 'Buka' : 'Tutup'} sub kegiatan">${pClosed ? '▸' : '▾'}</button><span>${esc(p.kode)}</span></div></td><td>${esc(p.nama)}</td><td></td><td></td><td></td><td class="num">${rp(p.pagu)}</td>${actCell(abtn('Tambah sub kegiatan', 'add-sub', 'plus', `data-prog="${esc(p.kode)}"`) + abtn('Ubah program', 'edit-prog', 'edit', `data-prog="${esc(p.kode)}"`) + abtn('Hapus program', 'del-prog', 'trash', `data-prog="${esc(p.kode)}"`))}</tr>`);
      if (pClosed && !q) continue;
      for (const s of subs) {
        const o = open.has(s.kode), ds = `data-kode="${esc(s.kode)}"`;
        rows.push(`<tr><td><div class="kode-cell"><button class="arr" data-act="toggle" ${ds} title="${o ? 'Tutup' : 'Buka'} rekening">${o ? '▾' : '▸'}</button><span>${esc(s.kode)}</span></div></td>
          <td>${esc(s.nama)}</td>
          <td></td><td></td><td></td><td class="num">${rp(s.pagu)}</td>${actCell(abtn('Tambah rekening', 'add-rek', 'plus', ds) + abtn('Ubah sub kegiatan', 'edit-sub', 'edit', ds) + abtn('Hapus sub kegiatan', 'del-sub', 'trash', ds))}</tr>`);
        if (!o) continue;
        for (const b of s.belanja) {
          const key = `${s.kode}|${b.kode}`, orek = openRek.has(key), dr = `data-kode="${esc(s.kode)}" data-rek="${esc(b.kode)}"`, rin = b.rincian || [];
          rows.push(`<tr class="rek"><td><div class="kode-cell" style="padding-left:22px"><button class="arr" data-act="toggle-rek" ${dr} title="${orek ? 'Tutup' : 'Buka'} rincian objek belanja">${orek ? '▾' : '▸'}</button><span class="muted">${esc(b.kode)}</span></div></td>
            <td>${esc(b.nama)}</td>
            <td class="num dpa-v">${b.volume ? fmtKoef(b.volume) : '<span class="muted">-</span>'}</td><td class="dpa-s">${esc(b.satuan || '') || '<span class="muted">-</span>'}</td><td></td><td class="num">${rp(b.pagu)}</td>${actCell(abtn('Tambah rincian objek belanja', 'add-rinc', 'plus', dr) + abtn('Ubah rekening', 'edit-rek', 'edit', dr) + abtn('Hapus rekening', 'del-rek', 'trash', dr))}</tr>`);
          if (!orek) continue;
          const tot = rin.reduce((t, x) => t + x.total, 0), sel = b.pagu - tot, klp = b.kelompok || [];
          // rincian ikut kolom tabel utama agar Pagu/Total, Koefisien, dan Satuan sejajar dengan sub kegiatan & rekening
          const item = (x) => `<tr class="ri" data-rid="${esc(x.id)}"><td></td><td style="padding-left:46px">${esc(x.uraian)}${x.spesifikasi ? `<div class="muted spek">Spesifikasi: ${esc(x.spesifikasi)}</div>` : ''}</td><td class="num ri-k">${fmtKoef(x.koefisien)}</td><td class="ri-s">${esc(x.satuan)}</td><td class="num ri-h">${rp(x.hargaSatuan)}</td><td class="num">${rp(x.total)}</td>${actCell(abtn('Ubah rincian', 'edit-rinc', 'edit', `${dr} data-id="${esc(x.id)}"`) + abtn('Hapus rincian', 'del-rinc', 'trash', `${dr} data-id="${esc(x.id)}"`))}</tr>`;
          const kosong = (t) => `<tr class="ri"><td></td><td colspan="6" class="empty">${t}</td></tr>`;
          const grp = klp.map((k) => `<tr class="klp"><td></td><td style="padding-left:30px"><b>${esc(k.nama)}</b></td><td></td><td></td><td></td><td class="num"><b>${rp(k.total)}</b></td>${actCell(abtn('Tambah rincian objek belanja', 'add-rinc', 'plus', `${dr} data-klp="${esc(k.id)}"`) + abtn('Ubah rincian belanja', 'edit-klp', 'edit', `${dr} data-id="${esc(k.id)}"`) + abtn('Hapus rincian belanja', 'del-klp', 'trash', `${dr} data-id="${esc(k.id)}"`))}</tr>`
            + (rin.filter((x) => x.kelompokId === k.id).map(item).join('') || kosong('Belum ada rincian objek belanja.'))).join('');
          const lepas = rin.filter((x) => !x.kelompokId || !klp.some((k) => k.id === x.kelompokId));
          rows.push(`<tr class="rinc-h"><td></td><td style="padding-left:30px"><span class="muted">Rincian Belanja / Rincian Objek Belanja</span></td><td></td><td></td><td></td><td></td>${actCell(abtn('Tambah rincian belanja', 'add-klp', 'plus', dr))}</tr>`
            + grp + (lepas.length ? `${klp.length ? '<tr class="klp"><td></td><td style="padding-left:30px" colspan="6"><b>Tanpa rincian belanja</b></td></tr>' : ''}${lepas.map(item).join('')}` : '')
            + (!klp.length && !lepas.length ? kosong('Belum ada rincian belanja.') : '')
            + (rin.length ? `<tr class="rinc-f"><td></td><td style="padding-left:30px">Jumlah rincian</td><td></td><td></td><td></td><td class="num">${rp(tot)}</td><td></td></tr>
              <tr class="rinc-f"><td></td><td style="padding-left:30px">Selisih terhadap pagu rekening (${rp(b.pagu)})</td><td></td><td></td><td></td><td class="num" style="color:${sel === 0 ? 'inherit' : 'var(--red)'}">${rp(sel)}</td><td></td></tr>` : ''));
        }
      }
    }
    const rk = q ? (() => { const pagu = hit.reduce((t, x) => t + (x.pagu || 0), 0), realSd = hit.reduce((t, x) => t + (x.realSpj || 0), 0); return { pagu, realSd, persen: pct(realSd, pagu) }; })() : d.ringkasan;
    $('#app').innerHTML = shell('dpa', dpaNamaLengkap(dpaJenis()), `${esc(d.meta.jenisDokumen || '')}`, `
      <div class="toolbar tb-sm"><div class="search">${ic('search')}<input class="input" id="dpa-q" placeholder="Cari Sub Kegiatan, Bidang, PPTK" value="${esc(S.dpaQ || '')}"></div>
        <div class="grow"></div>${canWrite() ? `<button class="btn primary btn-xs" data-act="add-prog">${ic('plus')} Program</button>` : ''}</div>
      <div class="table-wrap"><table class="data" id="dpa-table"><thead><tr><th>Kode</th><th>Program / Sub Kegiatan / Rekening/Rincian Belanja</th><th class="num" title="Koefisien (volume) — dasar fisik RFK">Koefisien</th><th>Satuan</th><th class="num">Harga Satuan (Rp)</th><th class="num">Pagu / Total (Rp)</th><th class="act-col"></th></tr></thead>
      <tbody>${rows.join('') || '<tr><td colspan="7" class="empty">Tidak ada data.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="2">Jumlah</td><td></td><td></td><td></td><td class="num">${rp(rk.pagu)}</td><td></td></tr></tfoot></table></div>`);
    $('#ta-sel')?.addEventListener('change', (e) => { setTa(e.target.value); render(); });
    const qi = $('#dpa-q');
    qi.addEventListener('input', () => { S.dpaQ = qi.value; clearTimeout(S.dpaT); S.dpaT = setTimeout(() => { render(); setTimeout(() => { const n = $('#dpa-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); });
  }
  const dpaUrl = (k, r, extra = '') => `/api/penganggaran/dpa/${encodeURIComponent(k)}${r ? `/rekening/${encodeURIComponent(r)}` : ''}${extra}`;
  const findSub = (k) => S.app.subkegiatan.find((x) => x.kode === k);
  const findRek = (k, r) => findSub(k)?.belanja.find((x) => x.kode === r);
  const dpaDone = async (msg) => { toast(msg); await loadApp(true); render(); };
  // Pilihan Bidang & PPTK dari Pengaturan Data (nilai saat ini tetap tampil bila belum ada di daftar)
  const dpaSel = (name, list, cur, ph) => {
    const opts = [...new Set((list || []).map((x) => String(x || '').trim()).filter(Boolean))];
    if (cur && !opts.includes(cur)) opts.unshift(cur);
    return `<select class="input" name="${name}" required><option value="" ${cur ? '' : 'selected'} disabled>${ph}</option>${opts.map((o) => `<option value="${esc(o)}" ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  };
  const dpaBidOpts = (d) => (d.refs?.pejabat || []).map((x) => x.bagian);
  const dpaPptkOpts = (d) => (d.refs?.pptk || []).map((x) => x.nama);
  function dpaEditSub(k) {
    const sub = findSub(k), d = S.app;
    modal(`Ubah Sub Kegiatan — ${k}`, `
      <div class="field"><label>Program</label><select class="input" name="programKode">${d.programs.map((p) => `<option value="${esc(p.kode)}" ${p.kode === sub.programKode ? 'selected' : ''}>${esc(p.kode)} — ${esc(p.nama)}</option>`).join('')}</select></div>
      <div class="field"><label>Kode sub kegiatan</label><input class="input" value="${esc(k)}" disabled></div>
      <div class="field"><label>Nama sub kegiatan</label><input class="input" name="nama" value="${esc(sub.nama)}" required></div>
      <div class="form-grid"><div class="field"><label>Bidang</label>${dpaSel('bidang', dpaBidOpts(d), sub.bidang || '', 'Pilih bidang')}</div>
      <div class="field"><label>PPTK</label>${dpaSel('pptk', dpaPptkOpts(d), sub.pptk || '', 'Pilih PPTK')}</div></div>`,
      async (fd) => { await api(dpaUrl(k), { method: 'PUT', body: { nama: fd.get('nama'), bidang: fd.get('bidang'), pptk: fd.get('pptk'), programKode: fd.get('programKode') } }); await dpaDone('Sub kegiatan diubah.'); });
  }
  // Edit langsung di tabel (tanpa form): ikon pensil mengaktifkan kolom untuk diedit, ✓ menyimpan, ✕ membatalkan, Enter/Esc juga bisa
  const dpaActBtns = (dr, extra = '') => `<div class="kode-act ed-act">${abtn('Simpan', 'rek-ok', 'check', `${dr} ${extra}`)}${abtn('Batal', 'edit-cancel', 'x', `${dr} ${extra}`)}</div>`;
  const dpaKeys = (tr, a) => tr.querySelectorAll('input').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('[data-act="rek-ok"]', tr).click(); } else if (e.key === 'Escape') { $('[data-act="edit-cancel"]', tr).click(); } }));
  function dpaInlineRek(a) {
    const tr = a.closest('tr'), k = a.dataset.kode, r = a.dataset.rek, b = findRek(k, r); if (!b || tr.classList.contains('editing')) return;
    tr.classList.add('editing'); tr.dataset.edit = 'rek';
    $('.dpa-v', tr).innerHTML = `<input class="input num dpa-vol" inputmode="decimal" autocomplete="off" placeholder="0" value="${b.volume ? fmtKoef(b.volume) : ''}">`;
    $('.dpa-s', tr).innerHTML = `<input class="input dpa-sat" autocomplete="off" placeholder="satuan" value="${esc(b.satuan || '')}">`;
    $('.act-col', tr).innerHTML = dpaActBtns(`data-kode="${esc(k)}" data-rek="${esc(r)}"`);
    dpaKeys(tr); $('.dpa-vol', tr).focus(); $('.dpa-vol', tr).select();
  }
  function dpaInlineRinc(a) {
    const tr = a.closest('tr'), k = a.dataset.kode, r = a.dataset.rek, x = findRek(k, r)?.rincian?.find((y) => y.id === a.dataset.id); if (!x || tr.classList.contains('editing')) return;
    tr.classList.add('editing'); tr.dataset.edit = 'rinc';
    $('.ri-k', tr).innerHTML = `<input class="input num ri-in" name="koef" inputmode="decimal" autocomplete="off" value="${fmtKoef(x.koefisien)}">`;
    $('.ri-s', tr).innerHTML = `<input class="input ri-in" name="sat" autocomplete="off" value="${esc(x.satuan)}">`;
    $('.ri-h', tr).innerHTML = `<input class="input num ri-in" name="harga" inputmode="numeric" autocomplete="off" value="${rp(x.hargaSatuan)}">`;
    tr.lastElementChild.innerHTML = dpaActBtns(`data-kode="${esc(k)}" data-rek="${esc(r)}"`, `data-id="${esc(x.id)}"`);
    dpaKeys(tr); $('.ri-k input', tr).focus(); $('.ri-k input', tr).select();
  }
  async function dpaInlineDone(a, ok) {
    const tr = a.closest('tr'), k = a.dataset.kode, r = a.dataset.rek;
    if (!ok) return render();
    try {
      if (tr.dataset.edit === 'rek') {
        const b = findRek(k, r), volEl = $('.dpa-vol', tr), sat = $('.dpa-sat', tr).value.trim();
        const vol = volEl.value.trim() ? parseKoef(volEl.value) : 0;
        if (!Number.isFinite(vol) || vol < 0) return toast('Koefisien harus berupa angka ≥ 0.', true);
        try { await api(dpaUrl(k, r), { method: 'PUT', body: { vol, sat } }); }
        catch (er) { if (!/wajib diisi/i.test(er.message || '')) throw er; await api(dpaUrl(k, r), { method: 'PUT', body: { nama: b.nama, pagu: b.pagu, vol, sat } }); }
        b.volume = vol; b.satuan = sat; b.volDpa = true; S.rfk2 = null;
        toast('Koefisien & satuan tersimpan; RFK mengikuti.'); render();
      } else {
        const x = findRek(k, r)?.rincian?.find((y) => y.id === a.dataset.id);
        const koef = parseKoef($('[name="koef"]', tr).value), sat = $('[name="sat"]', tr).value.trim(), harga = parseNum($('[name="harga"]', tr).value);
        if (!Number.isFinite(koef) || koef < 0 || !sat || !(harga >= 0)) return toast('Koefisien, satuan, dan harga satuan harus diisi dengan benar.', true);
        await api(dpaUrl(k, r, `/rincian/${encodeURIComponent(x.id)}`), { method: 'PUT', body: { kelompokId: x.kelompokId || null, uraian: x.uraian, spesifikasi: x.spesifikasi || '', koefisien: koef, satuan: sat, hargaSatuan: harga } });
        S.dpaOpen.add(k); S.dpaOpenRek.add(`${k}|${r}`); await dpaDone('Rincian diubah.');
      }
    } catch (er) { toast(er.message || 'Gagal menyimpan.', true); }
  }
  function dpaEditRek(k, r) {
    const b = findRek(k, r);
    modal(`Ubah Rekening — ${r}`, `<div class="field"><label>Kode rekening</label><input class="input" value="${esc(r)}" disabled></div>
      <div class="field"><label>Uraian rekening</label><input class="input" name="nama" value="${esc(b.nama)}" required></div>
      <div class="field"><label>Pagu (Rp)</label><input class="input num" name="pagu" inputmode="numeric" value="${rp(b.pagu)}" required></div>
      <div class="form-grid"><div class="field"><label>Volume</label><input class="input num" name="vol" inputmode="decimal" value="${b.volume ? fmtKoef(b.volume) : ''}"></div>
      <div class="field"><label>Satuan</label><input class="input" name="sat" value="${esc(b.satuan || '')}"></div></div>
      <div class="muted small">${b.volDpa ? 'Volume & satuan mengikuti DPA; perubahan ikut diterapkan pada RFK.' : 'Nilai awal disalin dari RFK; setelah disimpan, RFK mengikuti DPA.'}</div>`,
      async (fd) => { await api(dpaUrl(k, r), { method: 'PUT', body: { nama: fd.get('nama'), pagu: parseNum(fd.get('pagu')), vol: parseKoef(fd.get('vol')) || 0, sat: String(fd.get('sat') || '').trim() } }); await dpaDone('Rekening diubah; volume & satuan RFK ikut berubah.'); });
  }
  function dpaKlpForm(k, r, klp) {
    modal(`${klp ? 'Ubah' : 'Tambah'} Rincian Belanja — ${r}`, `<div class="field"><label>Nama rincian belanja</label><input class="input" name="nama" placeholder="mis. Belanja Alat Tulis Kantor" value="${esc(klp?.nama || '')}" required></div>`,
      async (fd) => {
        await api(dpaUrl(k, r, `/kelompok${klp ? `/${encodeURIComponent(klp.id)}` : ''}`), { method: klp ? 'PUT' : 'POST', body: { nama: fd.get('nama') } });
        S.dpaOpen.add(k); S.dpaOpenRek.add(`${k}|${r}`); await dpaDone(klp ? 'Rincian belanja diubah.' : 'Rincian belanja ditambahkan.');
      });
  }
  function dpaRincForm(k, r, item, klpId) {
    const klpList = findRek(k, r)?.kelompok || [], curK = item ? item.kelompokId : klpId;
    modal(`${item ? 'Ubah' : 'Tambah'} Rincian Objek Belanja — ${r}`, `
      <div class="field"><label>Rincian belanja</label><select class="input" name="kelompokId"><option value="">— tanpa rincian belanja —</option>${klpList.map((g) => `<option value="${esc(g.id)}" ${g.id === curK ? 'selected' : ''}>${esc(g.nama)}</option>`).join('')}</select></div>
      <div class="field"><label>Uraian rincian objek belanja</label><input class="input" name="uraian" value="${esc(item?.uraian || '')}" required></div>
      <div class="field"><label>Spesifikasi</label><textarea class="input" name="spesifikasi" rows="2" placeholder="mis. merek, ukuran, mutu, spesifikasi teknis">${esc(item?.spesifikasi || '')}</textarea></div>
      <div class="form-grid"><div class="field"><label>Koefisien</label><input class="input num" name="koefisien" inputmode="decimal" placeholder="mis. 2,5" value="${item ? fmtKoef(item.koefisien) : ''}" required></div>
      <div class="field"><label>Satuan</label><input class="input" name="satuan" placeholder="paket, rim, OH, …" value="${esc(item?.satuan || '')}" required></div>
      <div class="field"><label>Harga satuan (Rp)</label><input class="input num" name="hargaSatuan" inputmode="numeric" value="${item ? rp(item.hargaSatuan) : ''}" required></div></div>
      <div class="muted small">Total = koefisien × harga satuan (dihitung otomatis). Gunakan koma untuk desimal.</div>`,
      async (fd) => {
        const body = { kelompokId: fd.get('kelompokId') || null, uraian: fd.get('uraian'), spesifikasi: fd.get('spesifikasi'), koefisien: parseKoef(fd.get('koefisien')), satuan: fd.get('satuan'), hargaSatuan: parseNum(fd.get('hargaSatuan')) };
        await api(dpaUrl(k, r, `/rincian${item ? `/${encodeURIComponent(item.id)}` : ''}`), { method: item ? 'PUT' : 'POST', body });
        S.dpaOpen.add(k); S.dpaOpenRek.add(`${k}|${r}`); await dpaDone(item ? 'Rincian diubah.' : 'Rincian ditambahkan.');
      });
  }
  const rekFields = (prefix = '') => `<div class="form-grid">
      <div class="field"><label>Kode rekening</label><input class="input" name="${prefix}kode" placeholder="5.1.02.01.001.00024" required></div>
      <div class="field"><label>Pagu (Rp)</label><input class="input num" name="${prefix}pagu" inputmode="numeric" required></div>
      <div class="field"><label>Volume</label><input class="input num" name="${prefix}vol" inputmode="decimal" placeholder="0"></div>
      <div class="field"><label>Satuan</label><input class="input" name="${prefix}sat" placeholder="unit, paket, bulan…"></div>
      <div class="field full"><label>Uraian rekening</label><input class="input" name="${prefix}nama" required></div></div>`;
  function dpaProgForm(p) {
    modal(`${p ? 'Ubah' : 'Tambah'} Program`, `
      <div class="field"><label>Kode program</label><input class="input" name="kode" placeholder="2.11.12" value="${esc(p?.kode || '')}" ${p ? 'disabled' : 'required'}></div>
      <div class="field"><label>Nama program</label><input class="input" name="nama" value="${esc(p?.nama || '')}" required></div>`,
      async (fd) => {
        if (p) await api(`/api/penganggaran/program/${encodeURIComponent(p.kode)}`, { method: 'PUT', body: { nama: fd.get('nama') } });
        else await api('/api/penganggaran/program', { method: 'POST', body: { kode: fd.get('kode'), nama: fd.get('nama') } });
        await dpaDone(p ? 'Program diubah.' : 'Program ditambahkan.');
      });
  }
  function dpaAddSub(progKode = '') {
    const d = S.app;
    modal('Tambah Sub Kegiatan', `
      <div class="field"><label>Program</label><select class="input" name="programKode">${d.programs.map((p) => `<option value="${esc(p.kode)}" ${p.kode === progKode ? 'selected' : ''}>${esc(p.kode)} — ${esc(p.nama)}</option>`).join('')}</select></div>
      <div class="field"><label>Kode sub kegiatan</label><input class="input" name="kode" placeholder="2.11.03.2.01.0005" required></div>
      <div class="field"><label>Nama sub kegiatan</label><input class="input" name="nama" required></div>
      <div class="form-grid"><div class="field"><label>Bidang</label>${dpaSel('bidang', dpaBidOpts(d), '', 'Pilih bidang')}</div>
      <div class="field"><label>PPTK</label>${dpaSel('pptk', dpaPptkOpts(d), '', 'Pilih PPTK')}</div></div>
      <div class="muted small">Rekening belanja pertama:</div>${rekFields('r_')}`, async (fd) => {
      await api('/api/penganggaran/dpa', { method: 'POST', body: {
        kode: fd.get('kode'), nama: fd.get('nama'), programKode: fd.get('programKode'), bidang: fd.get('bidang'), pptk: fd.get('pptk'),
        rekening: [{ kode: fd.get('r_kode'), nama: fd.get('r_nama'), pagu: parseNum(fd.get('r_pagu')), vol: parseKoef(fd.get('r_vol')) || 0, sat: String(fd.get('r_sat') || '').trim() }] } });
      toast('Sub kegiatan ditambahkan.'); await loadApp(true); render();
    });
  }

  // ------------------------------------------------------------------ halaman: BKU (tabel input)
  async function pageBkuLegacy(d) {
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
  async function pageBku() { const d = await loadApp(); return d.ibku ? pageIbku() : pageBkuLegacy(d); }
  const bkuRowData = (tr) => ({
    tanggal: $('[name=tanggal]', tr).value, uraian: $('[name=uraian]', tr).value.trim(), kode: $('[name=kode]', tr).value.trim(),
    penerimaan: parseNum($('[name=penerimaan]', tr).value), pengeluaran: parseNum($('[name=pengeluaran]', tr).value),
  });

  // ------------------------------------------------------------------ halaman: BKU — input per baris (IBKU, sama dengan sheet IBKU Excel)
  const IBKU_JENIS = ['UP/GU', 'TU', 'LSG', 'LSB SKPD', 'LSB'];
  const IBKU_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh Final', 'Pajak Restoran/Daerah', 'Pajak Hotel/Daerah', 'Iuran Wajib Pajak (IWP 1%)', 'Iuran Wajib Pajak (IWP 8%)', 'Iuran Jaminan Kesehatan', 'Iuran Jaminan Kecelakaan Kerja', 'Iuran Jaminan Kematian', 'Tabungan Perumahan', 'Zakat'];
  const IBKU_KAT = ['S P 2 D', 'JASA GIRO', 'Pelimpahan UP/GU', 'Pelimpahan Kas', 'Pergeseran Uang diBank', 'Panjar', 'Pengembalian Panjar', 'Transaksi Tunai', 'Transaksi Non Tunai', 'Transaksi Belanja', ...IBKU_PAJAK];
  const IBKU_MK = { 'S P 2 D': 'M', 'JASA GIRO': 'M', 'Pelimpahan UP/GU': 'K', 'Pelimpahan Kas': 'K', 'Pergeseran Uang diBank': 'M', Panjar: 'M', 'Pengembalian Panjar': 'K', 'Transaksi Tunai': 'K', 'Transaksi Non Tunai': 'K', 'Transaksi Belanja': 'K' };
  const BP_NAME = 'Bendahara Pengeluaran';
  const pencatatSingkat = (n) => {
    const x = String(n || '').toLowerCase();
    for (const pj of S.app?.refs?.pejabat || []) { const bg = String(pj.bagian || '').trim().toLowerCase(); if (pj.bpSingkat && bg && bg !== 'bendahara pengeluaran' && (x.includes(bg) || (pj.bpNama && x.includes(String(pj.bpNama).toLowerCase())))) return pj.bpSingkat; }
    if (!x || x.includes('bendahara pengeluaran')) return 'BP';
    if (x.includes('penaatan')) return 'BPP TPKLH';
    if (x.includes('sampah')) return 'BPP PSLB3';
    if (x.includes('pencemaran')) return 'BPP PPKLH';
    if (x.includes('tata lingkungan')) return 'BPP Taling';
    return n;
  };
  const ymLabel = (ym) => { const [y, m] = String(ym).split('-'); return `${BULAN[Number(m) - 1] || ''} ${y}`; };
  const bukuLabel = (b) => (b === 'BP' ? 'Sekretariat' : b === 'ALL' ? 'Bendahara Pengeluaran (BP)' : b);
  const loadIbku = async () => {
    const q = new URLSearchParams({ pencatat: bukuEff() }); if (S.bulan) q.set('bulan', S.bulan);
    S.ibku = await api(`/api/penatausahaan/ibku?${q}`); return S.ibku;
  };
  async function pageIbku() {
    const d = await loadApp();
    const ib = await loadIbku();
    const info = d.ibku;
    const q = (S.bkuQ || '').toLowerCase();
    const rows = ib.lines.filter((l) => !q || [l.noBku, l.uraian, l.kategori, l.kodeDpa, l.kodeBelanja, l.rekanan, l.pencatat].join(' ').toLowerCase().includes(q));
    const PEN_ORD = ['tata lingkungan', 'sampah', 'penaatan', 'pengendalian pencemaran'];
    const penRank = (n) => { const i = PEN_ORD.findIndex((k) => String(n).toLowerCase().includes(k)); return i < 0 ? 99 : i; };
    const bukuOpts = myBagian() ? [myBagian()] : ['ALL', 'BP', ...ib.pencatat.filter((p) => p !== BP_NAME).sort((a, b) => penRank(a) - penRank(b) || String(a).localeCompare(String(b)))];
    const warn = [...(info.peringatan || [])];
    const unm = (info.tidakTerpetakan || []).slice(0, 5).map((u) => `${esc(u.kode)} (${esc((u.noBku || []).join(', '))})`);
    const body = rows.map((l) => `<tr data-key="${esc(l.id)}">
      <td class="stk" style="white-space:nowrap"><b>${esc(l.noBku)}</b><span class="muted">${esc(fmtTgl(l.tanggal))}</span></td>
      <td class="stk"><span>${esc(l.kodeDpa) || '<i class="muted">—</i>'}</span><span class="muted">${esc(l.kodeBelanja) || '—'}</span></td>
      <td class="stk"><span>${esc(l.uraian)}</span>${l.rekanan ? `<span class="muted">${esc(l.rekanan)}</span>` : ''}</td>
      <td class="stk num" style="white-space:nowrap"><b>${rp(l.jumlah)}</b><span class="muted">${esc(l.jenisDana) || '—'}</span></td>
      <td class="stk" style="white-space:nowrap"><span><span class="tag ${l.mk === 'M' ? '' : 'grey'}">${l.mk === 'M' ? 'Penerimaan' : 'Pengeluaran'}</span></span><span><span class="tag grey">${esc(l.kategori)}</span></span></td>
      <td class="stk"><span>${esc(pencatatSingkat(l.pencatat))}</span>${canWrite() ? `<span class="row-actions"><button class="icon-btn" title="Ubah" data-act="ibku-edit">${ic('edit')}</button><button class="icon-btn" title="Hapus" data-act="ibku-del">${ic('trash')}</button></span>` : ''}</td></tr>`).join('');
    const [curY, curM] = String(ib.periode).split('-');
    const perTahun = [...new Set(ib.bulan.map((b) => b.slice(0, 4)))];
    const perBulan = ib.bulan.filter((b) => b.startsWith(curY)).map((b) => b.slice(5));
    const periodeKosong = (ib.periodeKosong || []).includes(ib.periode) && !rows.length;
    $('#app').innerHTML = shell('bku', 'Buku Kas Umum (BKU)', '', `
      ${warn.length || unm.length ? `<div class="note warn">${warn.map(esc).join('<br>')}${unm.length ? `<br>Tidak ada di DPA: ${unm.join('; ')}` : ''}</div>` : ''}
      <div class="toolbar tb-sm">
        <select class="input" id="ib-buku" style="width:260px${myBagian() ? ';display:none' : ''}">${bukuOpts.map((b) => `<option value="${esc(b)}" ${b === (bukuEff()) ? 'selected' : ''}>${esc(bukuLabel(b))}</option>`).join('')}</select>
        <div class="search">${ic('search')}<input class="input" id="bku-q" placeholder="Cari no. BKU, uraian, kode, rekanan…" value="${esc(S.bkuQ || '')}"></div>
        <div class="grow"></div>${(() => { const bk = (S.app?.bku || []).filter((x) => x.penerimaan || x.pengeluaran); const sld = bk.length ? Number(bk[bk.length - 1].saldo) || 0 : Number(S.app?.bkuSaldoAwal) || 0; return `<span class="small" style="color:${sld < 0 ? '#dc2626' : '#1d4ed8'};font-weight:700">Saldo Rp. ${rp(sld)},00</span>`; })()}
        ${canWrite() ? `<button class="btn primary btn-xs" data-act="ibku-add">${ic('plus')} Tambah baris</button>` : ''}</div>
      <div class="table-wrap"><table class="data" id="bku-table"><thead><tr><th>No. BKU<br><span class="muted">Tanggal</span></th><th>Kode DPA<br><span class="muted">Kode Belanja</span></th><th>Uraian<br><span class="muted">Rekanan</span></th><th class="num">Jumlah (Rp)<br><span class="muted">LS/UP/GU/TU</span></th><th>Penerimaan/Pengeluaran<br><span class="muted">Kategori</span></th><th>Pencatat</th></tr></thead>
      <tbody>${body || '<tr><td colspan="6" class="empty">Tidak ada baris pada periode/buku ini.</td></tr>'}</tbody></table></div>`, `<select class="input" id="ib-bln" style="width:130px" title="Bulan">${perBulan.map((m) => `<option value="${m}" ${m === curM ? 'selected' : ''}>${BULAN[Number(m) - 1]}</option>`).join('')}</select><select class="input" id="ib-thn" style="width:92px" title="Tahun">${perTahun.map((y) => `<option value="${y}" ${y === curY ? 'selected' : ''}>${y}</option>`).join('')}</select>${canWrite() ? `${periodeKosong ? `<button class="icon-btn" data-act="ibku-per-del" title="Hapus periode kosong ini">${ic('trash')}</button>` : ''}<button class="btn btn-xs" data-act="ibku-per-add" title="Tambah periode BKU">${ic('plus')} Periode</button>` : ''}`);
    const pickPeriode = (ym) => { S.bulan = ym; S.app = null; render(); };
    $('#ib-bln').addEventListener('change', (e) => pickPeriode(`${curY}-${e.target.value}`));
    $('#ib-thn').addEventListener('change', (e) => { const y = e.target.value; const ms = ib.bulan.filter((b) => b.startsWith(y)); pickPeriode(ms.includes(`${y}-${curM}`) ? `${y}-${curM}` : ms[ms.length - 1]); });
    $('#ib-buku').addEventListener('change', async (e) => { S.buku = e.target.value; S.app = null; render(); });
    const qi = $('#bku-q');
    qi.addEventListener('input', () => { S.bkuQ = qi.value; clearTimeout(S.bkuT); S.bkuT = setTimeout(() => { render(); setTimeout(() => { const n = $('#bku-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); });
  }
  function ibkuForm(l, after) {
    const d = S.app; const edit = !!l?.id;
    const v = (k, def = '') => esc(l?.[k] ?? def);
    const today = new Date().toISOString().slice(0, 10);
    const pencatat = [...new Set([BP_NAME, ...(S.ibku?.pencatat || [])])];
    const subOpts = d.subkegiatan.map((s) => `<option value="${esc(s.kode)}" ${s.kode === l?.kodeDpa ? 'selected' : ''}>${esc(s.kode)} — ${esc(s.nama.slice(0, 90))}</option>`).join('');
    const rekOpts = (sk, sel) => `<option value="">—</option>${(d.subkegiatan.find((s) => s.kode === sk)?.belanja || []).map((b) => `<option value="${esc(b.kode)}" ${b.kode === sel ? 'selected' : ''}>${esc(b.kode)} — ${esc((b.nama || '').slice(0, 80))}</option>`).join('')}`;
    const fld = (label, name, extra = '', cls = '') => `<div class="field ${cls}"><label>${label}</label><input class="input" name="${name}" ${extra}></div>`;
    const sec = (t) => `<div class="ibku-sec">${t}</div>`;
    const mkCol = (l?.mk || 'K') === 'M' ? '#16a34a' : '#dc2626';
    const html = `<div class="grid2 ibku-form">
      ${fld('Tanggal', 'tanggal', `type="date" value="${v('tanggal', today)}" required`)}
      ${fld('No. BKU (kosong = otomatis)', 'noBku', `value="${v('noBku')}"`)}
      <div class="field"><label>Penerimaan / Pengeluaran</label><select class="input" name="mk" style="font-weight:700;color:${mkCol}" onchange="var m=this.value==='M';this.style.color=m?'#16a34a':'#dc2626';this.form.jumlah.style.background=m?'#dcfce7':'#fee2e2'"><option value="M" style="color:#16a34a;font-weight:700" ${l?.mk === 'M' ? 'selected' : ''}>Penerimaan</option><option value="K" style="color:#dc2626;font-weight:700" ${(l?.mk || 'K') === 'K' ? 'selected' : ''}>Pengeluaran</option></select></div>
      ${sec('TRANSAKSI')}
      <div class="field"><label>Kategori transaksi</label><select class="input" name="kategori">${IBKU_KAT.map((k) => `<option ${k === (l?.kategori || 'Transaksi Non Tunai') ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
      <div class="field c2"><label>LS atau UP/GU/TU</label><select class="input" name="jenisDana"><option value="">—</option>${IBKU_JENIS.map((j) => `<option ${j === l?.jenisDana ? 'selected' : ''}>${j}</option>`).join('')}</select></div>
      <div class="field c6"><label>Pencatatan dilakukan oleh (otomatis)</label><input class="input" name="pencatat" list="ib-pen" ${myBagian() ? 'readonly title="Dikunci sesuai bidang Anda"' : ''} value="${myBagian() ? esc(myBagian()) : v('pencatat', S.buku && !['BP', 'ALL'].includes(S.buku) ? S.buku : BP_NAME)}"><datalist id="ib-pen">${pencatat.map((p) => `<option value="${esc(p)}">`).join('')}</datalist></div>
      <div class="field"><label>Kode DPA (sub kegiatan)</label><select class="input" name="kodeDpa"><option value="">—</option>${subOpts}</select></div>
      <div class="field"><label>Kode belanja</label><select class="input" name="kodeBelanja">${rekOpts(l?.kodeDpa, l?.kodeBelanja)}</select></div>
      ${fld('Nama rekanan / penyedia / wajib pajak', 'rekanan', `value="${v('rekanan')}"`)}
      <div class="field c9"><label>Uraian</label><textarea class="input" name="uraian" rows="1" required>${v('uraian')}</textarea></div>
      ${fld('Jumlah (Rp)', 'jumlah', `inputmode="numeric" style="text-align:right;background:${mkCol === '#16a34a' ? '#dcfce7' : '#fee2e2'}" value="${l ? rp(l.jumlah) : ''}" required`, 'c3')}
      ${sec('PAJAK')}
      ${fld('Nilai SPJ dari timbul pajak (Rp)', 'nilaiSpjPajak', `inputmode="numeric" style="text-align:right" value="${l?.nilaiSpjPajak ? rp(l.nilaiSpjPajak) : ''}"`)}
      ${fld('Kode akun', 'kodeAkun', `value="${v('kodeAkun')}"`)}
      ${fld('Kode Jenis Pajak', 'kodeJenisPajak', `value="${v('kodeJenisPajak')}"`)}
      ${fld('NPWP', 'npwp', `value="${v('npwp')}"`)}
      ${fld('Kode NTPN (16 digit)', 'ntpn', `value="${v('ntpn')}"`)}
      ${fld('Kode billing / ID billing', 'billing', `value="${v('billing')}"`)}
      ${sec('SPM DAN SP2D')}
      ${fld('No. SPM', 'spmNo', `value="${v('spmNo')}"`, 'c5')}
      ${fld('Tanggal SPM', 'spmTgl', `type="date" value="${v('spmTgl')}"`, 'c3')}
      ${fld('No. Cek/Giro / No. STS (Kasda)', 'noCek', `value="${v('noCek')}"`, 'c4')}
      ${fld('No. SP2D', 'sp2dNo', `value="${v('sp2dNo')}"`, 'c5')}
      ${fld('Tanggal SP2D', 'sp2dTgl', `type="date" value="${v('sp2dTgl')}"`, 'c3')}
      ${fld('Nilai SP2D (Rp)', 'nilaiSp2d', `inputmode="numeric" style="text-align:right" value="${l?.nilaiSp2d ? rp(l.nilaiSp2d) : ''}"`, 'c4')}
    </div>`;
    const bg = modal(edit ? 'Ubah Baris BKU' : 'Tambah Baris BKU', html, async (fd) => {
      const body = Object.fromEntries(fd.entries());
      body.jumlah = parseNum(body.jumlah); body.nilaiSp2d = parseNum(body.nilaiSp2d); body.nilaiSpjPajak = parseNum(body.nilaiSpjPajak);
      if (edit) await api(`/api/penatausahaan/ibku/${encodeURIComponent(l.id)}`, { method: 'PUT', body });
      else await api('/api/penatausahaan/ibku', { method: 'POST', body });
      toast(edit ? 'Baris diperbarui.' : 'Baris ditambahkan.'); S.app = null; await loadApp(true); if (after) after(); else render();
    });
    const f = $('form', bg);
    f.classList.add('wide');
    // dropdown: daftar menampilkan "kode — nama", kolom terisi hanya menampilkan kode
    const kodeOnly = (sel) => { for (const o of sel.options) { if (o.dataset.full === undefined) o.dataset.full = o.textContent; o.textContent = o.value && o === sel.selectedOptions[0] ? o.value : o.dataset.full; } };
    const fullList = (sel) => { for (const o of sel.options) if (o.dataset.full !== undefined) o.textContent = o.dataset.full; };
    const wire = (sel) => { sel.addEventListener('mousedown', () => fullList(sel)); sel.addEventListener('focus', () => fullList(sel)); sel.addEventListener('change', () => kodeOnly(sel)); sel.addEventListener('blur', () => kodeOnly(sel)); kodeOnly(sel); };
    wire(f.kodeDpa); wire(f.kodeBelanja);
    // kolom Rp: pemisah ribuan otomatis + dua digit desimal (,00)
    const rpLive = (el) => { const raw = el.value.replace(/[^\d,]/g, ''); const k = raw.indexOf(','); const ip = (k < 0 ? raw : raw.slice(0, k)).replace(/^0+(?=\d)/, ''); const dec = k < 0 ? null : raw.slice(k + 1).replace(/,/g, '').slice(0, 2); el.value = ip.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec === null ? '' : ',' + dec); };
    const rpBlur = (el) => { rpLive(el); if (!el.value) return; const k = el.value.indexOf(','); if (k >= 0) el.value = el.value.slice(0, k); };
    for (const n of ['jumlah', 'nilaiSpjPajak', 'nilaiSp2d']) { f[n].addEventListener('input', () => rpLive(f[n])); f[n].addEventListener('blur', () => rpBlur(f[n])); if (f[n].value) rpBlur(f[n]); }
    f.kodeDpa.addEventListener('change', () => { f.kodeBelanja.innerHTML = rekOpts(f.kodeDpa.value, ''); kodeOnly(f.kodeBelanja); });
    if (!edit) f.kategori.addEventListener('change', () => { if (IBKU_MK[f.kategori.value]) f.mk.value = IBKU_MK[f.kategori.value]; else f.mk.value = 'M'; });
  }

  // ------------------------------------------------------------------ halaman: Perjalanan Dinas (master SPD, terpisah dari input BKU)
  const dayDiff = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 86400000) : 0);
  const sppdTotal = (x) => {
    const hari = x.berangkat && x.kembali ? dayDiff(x.berangkat, x.kembali) + 1 : 0;
    const lumsum = x.uangHarian * hari;
    const malam = x.hotel?.checkin && x.hotel?.checkout ? Math.max(0, dayDiff(x.hotel.checkin, x.hotel.checkout)) : 0;
    const hotel = parseNum(x.hotel?.perMalam) * malam * (x.bayar30 ? 0.3 : 1);
    const tiket = parseNum(x.tiket?.pergi?.harga) + parseNum(x.tiket?.pulang?.harga);
    return { hari, lumsum, hotel, tiket, total: lumsum + hotel + tiket + x.transportDarat + x.transportLaut + x.transportTaksi + x.kontribusi + x.representasi };
  };
  // Baris SPD otomatis dari BKU: pengeluaran (K) dengan kode belanja 5.1.02.04.001*; uraian diekstrak
  const SPPD_KB = '5.1.02.04.001';
  // nama pegawai: huruf besar semua, kecuali gelar (gelar depan seperti Hj./Drs. dan gelar belakang setelah koma dipertahankan)
  const fmtNama = (v) => {
    const t = String(v || '').replace(/\s+/g, ' ').trim(); if (!t) return '';
    const i = t.indexOf(','), head = i < 0 ? t : t.slice(0, i), tail = i < 0 ? '' : t.slice(i);
    const m = head.match(/^((?:(?:Hj|H|Drs|Dra|Dr|Ir|Prof|drg|dr)\.?\s+)*)(.*)$/i);
    return (m[1] || '') + m[2].toUpperCase() + tail;
  };
  const parseSppdUraian = (u) => {
    const t = String(u || '').replace(/\s+/g, ' ').trim();
    const nama = (t.match(/\bAn\.?\s*(.+?)\s+dalam rangka\b/i) || [])[1] || '';
    let maksud = (t.match(/dalam rangka\s+(.+?)(?:\s+dasar\s+SPD\b|\s*$)/i) || [])[1] || '';
    const kec = (t.match(/Kecamatan\s+(.+?)(?=\s+(?:Kabupaten|Kab\.|dasar)\b|$)/i) || [])[1] || '';
    maksud = maksud.replace(/\s*(?:di\s+)?Kecamatan\s+.*$/i, '').trim();
    if (!maksud && !nama) maksud = t.replace(/^(?:Di\s*bayarkan|Pembayaran)\s+(?:biaya\s+)?(?:belanja\s+)?/i, '');
    const sppdNo = (t.match(/SPD\s*Nomor\s*:?\s*(\S+)/i) || [])[1] || '';
    return { nama: nama.trim(), maksud, kec: kec.trim(), sppdNo };
  };
  // ---- Perjalanan Dinas: SPT, SPD, biaya & pembayaran, data master
  const spPill = (t) => `<span class="pill ${{ Menunggu: 'amber', Disetujui: 'up', Ditolak: 'red', Dibayar: 'blue', Belum: 'grey' }[t] || 'grey'}" style="font-size:11px;padding:1px 8px">${esc(t)}</span>`;
  const BIAYA_K = [
    ['transport', 'Biaya Transport', 'Tujuan / Kota', 'Moda / Uraian', 'Tarif pergi-pulang (Rp)'],
    ['penginapan', 'Biaya Penginapan', 'Tujuan / Kota', 'Tingkat / Golongan', 'Tarif per malam (Rp)'],
    ['harian', 'Uang Harian', 'Tujuan / Provinsi', 'Tingkat / Golongan', 'Tarif per hari (Rp)'],
    ['representatif', 'Representatif', 'Tujuan / Kota', 'Tingkat / Jabatan', 'Tarif per hari (Rp)'],
    ['tiket', 'Tiket Pesawat', 'Tujuan', 'Kelas', 'Tarif pergi-pulang (Rp)'],
    ['batas', 'Batas Lama', 'Tujuan', 'Tingkat (kosong = semua)', 'Maks. hari perjalanan'],
  ];
  const TINGKAT = ['Eselon II', 'Eselon III / Gol. IV', 'Eselon IV / Gol. III, II, I'];
  // tingkat biaya pegawai: Kepala Dinas = Eselon II; Kabid/Sekretaris atau Gol. IV = Eselon III; selain itu Eselon IV / Gol. III ke bawah (PPPK/PW/outsourcing ikut tingkat terendah)
  const tingkatOf = (p) => {
    const j = String(p?.jabatan || '').trim(), g = String(p?.golongan || '').trim().toUpperCase();
    if (/^kepala dinas\b/i.test(j)) return TINGKAT[0];
    if (/^(kepala bidang|sekretaris)\b/i.test(j) || /^IV\b/.test(g)) return TINGKAT[1];
    return TINGKAT[2];
  };
  // Standar Biaya (tanpa form): hitung isian biaya SPD menurut tingkat pegawai, tujuan dan lama hari; null bila tujuan tidak punya tarif di master
  const stdBiaya = (nama, tujStr, ber, kem) => {
    const spm = S.spm; if (!spm) return null;
    const kts = splitTuj(tujStr).map((x) => x.toLowerCase());
    const rows = (k) => (spm[k] || []).filter((r) => kts.includes((r.tujuan || '').toLowerCase()));
    const mx = (a) => a.reduce((b, r) => (!b || Number(r.nilai) > Number(b.nilai) ? r : b), null);
    const peg = pegFind(nama), tk = peg ? tingkatOf(peg) : '';
    const pick = (k) => { const a = rows(k); const x = a.filter((r) => r.tingkat === tk); return mx(x.length ? x : a.filter((r) => !r.tingkat)); };
    if (!rows('harian').length && !rows('penginapan').length && !rows('transport').length && !rows('tiket').length) return null;
    const hari = ber && kem ? dayDiff(ber, kem) + 1 : 0;
    const hr = pick('harian'), pg = pick('penginapan'), rep = pick('representatif');
    const dr = mx(rows('transport').filter((r) => r.tingkat === 'Darat')), tx = mx(rows('transport').filter((r) => r.tingkat === 'Taksi')), tt = mx(rows('tiket'));
    const half = tt ? Math.round(tt.nilai / 2) : 0, tj = String(tujStr || '').trim();
    return { uangHarian: hr ? Number(hr.nilai) : 0, representasi: rep && hari ? Number(rep.nilai) * hari : 0, transportDarat: dr ? Number(dr.nilai) : 0, transportTaksi: tx ? Number(tx.nilai) : 0,
      hotel: { perMalam: pg ? String(pg.nilai) : '', checkin: hari > 1 ? ber : '', checkout: hari > 1 ? kem : '' },
      tiket: tt ? { pergi: { tanggal: ber, asal: 'Pekanbaru', tujuan: tj, harga: String(half) }, pulang: { tanggal: kem, asal: tj, tujuan: 'Pekanbaru', harga: String(tt.nilai - half) } } : null };
  };
  async function loadSpm() {
    if (S.spm) return;
    const g = (p) => api(p).then((r) => r.rows).catch(() => []);
    const ks = ['pegawai', 'tujuan', 'ttd', ...BIAYA_K.map((b) => b[0])];
    const res = await Promise.all(ks.map((k) => g('/api/penatausahaan/sppd-master/' + k)));
    S.spm = Object.fromEntries(ks.map((k, i) => [k, res[i]]));
  }
  const spKeep = () => { S.sppdKeep = true; };
  const spDirty = () => { S.sppdBase = null; S.spm = null; };
  async function sppdEnsure(it) {
    if (it.m) return it.m.id;
    const r = await api('/api/penatausahaan/sppd', { method: 'POST', body: { jenis: it.jns === 'biasa' ? 'luar' : 'dalam', noBku: it.noBku, namaPegawai: fmtNama(it.nama) || '(tanpa nama)', keperluan: it.maksud, kotaTujuan: it.tujuan, sppdNo: it.sppdNo, hotel: {}, tiket: { pergi: {}, pulang: {} } } });
    return r.id;
  }
  // ------------------------------------------------------------------ SPD: Verifikasi & Persetujuan, Laporan & Rekap
  const SPV_PILL = { Menunggu: 'amber', Disetujui: 'up', Ditolak: 'red' };
  const spvJt = (n) => (Math.abs(n) >= 1e6 ? `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt` : `Rp ${rp(n).replace(/,00$/, '')}`);
  const spvN = (n) => rp(n).replace(/,00$/, '');
  const spvRp = (n) => `Rp ${rp(n).replace(/,00$/, '')}`;
  // data SPD (master) + realisasi dari BKU, dipakai kedua halaman; sudah dibatasi server sesuai peran (BPP/PPTK)
  async function spvLoad() {
    if (!S.sppdBase) {
      const [r, ibm] = await Promise.all([api('/api/penatausahaan/sppd'), api('/api/penatausahaan/ibku?pencatat=ALL')]);
      const parts = await Promise.all((ibm.bulan || []).map((b) => (b === ibm.periode ? Promise.resolve(ibm) : api(`/api/penatausahaan/ibku?pencatat=ALL&bulan=${b}`))));
      S.sppdBase = { r, ibm, parts }; S.spm = null;
    }
    const d = await loadApp();
    const { r, parts } = S.sppdBase;
    const uniq = new Map(parts.flatMap((p) => p.lines || []).filter((l) => l.mk === 'K' && l.noBku && String(l.kodeBelanja || '').startsWith(SPPD_KB)).map((l) => [l.id || l.noBku, l]));
    const kw = new Map(), dpa = new Map();
    for (const l of uniq.values()) { kw.set(l.noBku, (kw.get(l.noBku) || 0) + (Number(l.jumlah) || 0)); if (l.kodeDpa) dpa.set(l.noBku, l.kodeDpa); }
    const bid = new Map((d.subkegiatan || []).map((s) => [String(s.kode), s.bidang]));
    return r.rows.map((m) => {
      const t = sppdTotal(m), tgl = m.berangkat || m.sptTgl || '', sub = m.laporan?.subKode || dpa.get(m.noBku) || '';
      const dibayar = !!m.noBku && kw.has(m.noBku);
      return { m, id: m.id, noBku: m.noBku || '', nama: fmtNama(m.namaPegawai), sppdNo: m.sppdNo || '', sptNo: m.sptNo || '', tujuan: m.kotaTujuan || '', instansi: m.instansiTujuan || '',
        maksud: m.keperluan || '', berangkat: m.berangkat || '', kembali: m.kembali || '', tgl, thn: String(tgl).slice(0, 4), bln: Number(String(tgl).slice(5, 7)) || 0, hari: t.hari, t, total: t.total,
        status: m.status || 'Menunggu', bayar: dibayar ? 'Dibayar' : (m.statusBayar || 'Belum'), kw: dibayar ? kw.get(m.noBku) : 0, unit: bid.get(sub) || 'Tanpa bidang', sub, catatan: m.catatanStatus || '' };
    }).sort((a, b) => String(b.tgl).localeCompare(String(a.tgl)));
  }
  const spvPager = (list, st) => {
    const size = st.size || 10, pages = Math.max(1, Math.ceil(list.length / size)); st.page = Math.min(Math.max(1, st.page || 1), pages);
    const from = (st.page - 1) * size;
    return { rows: list.slice(from, from + size), from, pages, total: list.length, size, page: st.page };
  };
  const spvFoot = (p) => `<div class="spv-foot"><span class="muted small">${p.total ? `Menampilkan ${p.from + 1}–${Math.min(p.from + p.size, p.total)} dari ${p.total} data` : 'Tidak ada data'}</span><span class="grow"></span>
    <label class="small muted">Baris</label><select class="input" data-spv="size" style="width:84px;height:34px">${[10, 25, 50, 100].map((n) => `<option ${n === p.size ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <button class="btn btn-xs" data-spv="prev" ${p.page <= 1 ? 'disabled' : ''}>‹</button><span class="small">${p.page} / ${p.pages}</span><button class="btn btn-xs" data-spv="next" ${p.page >= p.pages ? 'disabled' : ''}>›</button></div>`;
  // pasang pager (ukuran/halaman) pada state st lalu panggil redraw
  const spvBindPager = (st, redraw) => {
    $('[data-spv="size"]')?.addEventListener('change', (e) => { st.size = Number(e.target.value); st.page = 1; redraw(); });
    $('[data-spv="prev"]')?.addEventListener('click', () => { st.page--; redraw(); });
    $('[data-spv="next"]')?.addEventListener('click', () => { st.page++; redraw(); });
  };
  // persetujuan dilakukan per SPT: SPD satu nomor SPT digabung, keputusan berlaku untuk semua pegawai di SPT itu
  const spvGroups = (rows) => {
    const mp = new Map();
    for (const x of rows) { const k = x.sptNo ? 'spt:' + x.sptNo.trim().toLowerCase() : 'id:' + x.id; if (!mp.has(k)) mp.set(k, []); mp.get(k).push(x); }
    return [...mp.values()].map((ms) => {
      const f = ms[0], all = (v) => ms.every((y) => y.status === v), sum = (k) => ms.reduce((t, y) => t + (Number(y[k]) || 0), 0);
      return { id: f.id, ms, n: ms.length, sptNo: f.sptNo, sptTgl: f.m?.sptTgl || '', nama: ms.map((y) => y.nama).filter(Boolean).join(', '), unit: [...new Set(ms.map((y) => y.unit))].join(', '),
        tujuan: f.tujuan, instansi: f.instansi, maksud: f.maksud, berangkat: f.berangkat, kembali: f.kembali, hari: f.hari, tgl: f.tgl, total: sum('total'), kw: sum('kw'), sub: f.sub,
        status: all('Disetujui') ? 'Disetujui' : all('Ditolak') ? 'Ditolak' : 'Menunggu', bayar: ms.every((y) => y.bayar === 'Dibayar') ? 'Dibayar' : 'Belum', catatan: ms.find((y) => y.catatan)?.catatan || '' };
    }).sort((p, q) => String(q.tgl).localeCompare(String(p.tgl)));
  };
  const spvSetStatus = async (g, status, catatan) => {
    for (const x of g.ms) await api(`/api/penatausahaan/sppd/${encodeURIComponent(x.id)}/status`, { method: 'PUT', body: { status, catatan: catatan || '' } });
    spDirty();
  };
  const spvTinjau = (g) => {
    const sel = g.kw ? g.kw - g.total : null;
    modal(`Tinjau SPT — ${g.sptNo || 'tanpa nomor'}`, `<div class="spv-tj">
      <div class="spv-kv"><span>No. SPT</span><b>${esc(g.sptNo) || '—'}</b><span>Tujuan</span><b>${esc(g.tujuan)}${g.instansi ? ' · ' + esc(g.instansi) : ''}</b>
        <span>Waktu</span><b>${g.berangkat ? esc(fmtTgl(g.berangkat)) + (g.kembali ? ' s.d. ' + esc(fmtTgl(g.kembali)) : '') + ` (${g.hari} hari)` : '—'}</b><span>Bidang</span><b>${esc(g.unit)}</b>
        <span>Sub kegiatan</span><b>${esc(g.sub) || '—'}</b><span>Keperluan</span><b>${esc(g.maksud) || '—'}</b></div>
      <table class="data spv-rb"><thead><tr><th>Pegawai</th><th>No. SPD</th><th class="num">Biaya (Rp)</th></tr></thead><tbody>${g.ms.map((y) => `<tr><td>${esc(y.nama) || '—'}</td><td class="muted">${esc(y.sppdNo) || '—'}</td><td class="num">${spvN(y.total)}</td></tr>`).join('')}
        <tr><td colspan="2"><b>Total biaya SPT (${g.n} pegawai)</b></td><td class="num"><b>${spvN(g.total)}</b></td></tr>
        <tr><td colspan="2">Nilai kwitansi (BKU)</td><td class="num">${g.kw ? spvN(g.kw) : '—'}</td></tr>
        ${sel === null ? '' : `<tr><td colspan="2">Selisih (kwitansi − SPD)</td><td class="num" style="color:${Math.abs(sel) < 1 ? 'inherit' : '#b91c1c'}">${spvN(sel)}</td></tr>`}</tbody></table>
      <p class="small">Status: <span class="pill ${SPV_PILL[g.status] || 'grey'}">${esc(g.status)}</span> <span class="pill ${g.bayar === 'Dibayar' ? 'up' : 'red'}">${g.bayar === 'Dibayar' ? 'Sudah dibayar' : 'Belum dibayar'}</span>${g.catatan ? `<br><span class="muted">Catatan: ${esc(g.catatan)}</span>` : ''}</p></div>`, () => true, 'Tutup');
  };
  const spvAksi = (g, status, redraw) => {
    const judul = status === 'Disetujui' ? 'Setujui SPT' : status === 'Ditolak' ? 'Tolak SPT' : 'Kembalikan ke Menunggu';
    modal(judul, `<p class="small">${esc(g.sptNo || 'SPT tanpa nomor')} — ${g.n} pegawai · ${esc(g.tujuan)} · ${spvRp(g.total)}<br><span class="muted">Keputusan berlaku untuk seluruh pegawai pada SPT ini.</span></p>
      <div class="field"><label>Catatan${status === 'Ditolak' ? ' (wajib diisi)' : ' (opsional)'}</label><textarea class="input" name="catatan" rows="3" maxlength="500">${esc(g.catatan)}</textarea></div>`, async (f) => {
      const c = String(f.get('catatan') || '').trim();
      if (status === 'Ditolak' && !c) { toast('Isi alasan penolakan pada catatan.', true); return false; }
      await spvSetStatus(g, status, c); toast(status === 'Disetujui' ? 'SPT disetujui.' : status === 'Ditolak' ? 'SPT ditolak.' : 'Status dikembalikan ke Menunggu.'); redraw();
    }, judul);
  };

  // unduhan tabel: CSV (titik koma, BOM agar terbaca Excel) atau "Excel" (tabel HTML .xls)
  const spvDownload = (nama, kepala, baris, excel) => {
    const cell = (v) => (v == null ? '' : v);
    let txt, mime, ext;
    if (excel) {
      txt = `<html><head><meta charset="utf-8"></head><body><table border="1"><tr>${kepala.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${baris.map((r) => `<tr>${r.map((v) => `<td>${esc(String(cell(v)))}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
      mime = 'application/vnd.ms-excel;charset=utf-8'; ext = 'xls';
    } else {
      const q = (v) => { const s = String(cell(v)); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      txt = [kepala, ...baris].map((r) => r.map(q).join(';')).join('\r\n'); mime = 'text/csv;charset=utf-8'; ext = 'csv';
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿', txt], { type: mime })); a.download = `${nama}.${ext}`; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  async function pageSpLap() {
    const all = await spvLoad();
    const st = S.spl = S.spl || { tab: 'rekap', thn: undefined, unit: '', st: '', by: '', page: 1, size: 10 };
    const tahunL = [...new Set(all.map((x) => x.thn).filter(Boolean))].sort().reverse();
    if (st.thn === undefined) st.thn = tahunL[0] || '';
    const unitL = [...new Set(all.map((x) => x.unit))].sort();
    const f = all.filter((x) => (!st.thn || x.thn === st.thn) && (!st.unit || x.unit === st.unit) && (!st.st || x.status === st.st) && (!st.by || x.bayar === st.by));
    const sel = (id, label, opts, val) => `<div class="spv-f"><label class="small muted">${label}</label><select class="input" id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    const spj = f.filter((x) => x.bayar === 'Dibayar' && x.kw > 0);
    const tabs = `<div class="seg sp-tabs">${[['rekap', 'Rekap Anggaran'], ['spj', 'Laporan SPJ']].map(([k, l]) => `<button class="${k === st.tab ? 'on' : ''}" data-spl-tab="${k}">${l}</button>`).join('')}</div>`;
    const filt = `<div class="card spv-top">${tabs}<div class="spv-fl">${sel('spl-thn', 'Tahun', tahunL.map((y) => [y, y]), st.thn)}${sel('spl-unit', 'Bidang', [['', 'Semua bidang'], ...unitL.map((u) => [u, u])], st.unit)}
      ${st.tab === 'rekap' ? sel('spl-st', 'Status', [['', 'Semua status'], ['Menunggu', 'Menunggu'], ['Disetujui', 'Disetujui'], ['Ditolak', 'Ditolak']], st.st) + sel('spl-by', 'Pembayaran', [['', 'Semua'], ['Belum', 'Belum dibayar'], ['Dibayar', 'Sudah dibayar']], st.by) : ''}
      <button class="btn btn-xs" id="spl-reset">Reset</button></div></div>`;
    const kpi = (jdl, nilai, sub, cls = '') => `<div class="card spv-kpi"><span class="muted small">${jdl}</span><b class="${cls}">${nilai}</b><span class="muted small">${sub}</span></div>`;
    let isi = '';
    const periode = (x) => (x.berangkat ? `${fmtTgl(x.berangkat)}${x.kembali ? ' s.d. ' + fmtTgl(x.kembali) : ''}` : '');
    if (st.tab === 'rekap') {
      const tot = f.reduce((s, x) => s + x.total, 0), byr = f.filter((x) => x.kw > 0), real = byr.reduce((s, x) => s + x.kw, 0), rabByr = byr.reduce((s, x) => s + x.total, 0);
      const bulanN = Array.from({ length: 12 }, (_, i) => f.filter((x) => x.bln === i + 1).length), mx = Math.max(1, ...bulanN);
      const SC = [['Menunggu', '#d97706'], ['Disetujui', '#16a34a'], ['Ditolak', '#dc2626']];
      const stN = SC.map(([k, c]) => [k, c, f.filter((x) => x.status === k).length]), byN = [['Belum dibayar', '#dc2626', f.filter((x) => x.bayar !== 'Dibayar').length], ['Sudah dibayar', '#16a34a', f.filter((x) => x.bayar === 'Dibayar').length]];
      const grp = [...new Map(f.map((x) => [x.unit, 0])).keys()].map((u) => { const g = f.filter((x) => x.unit === u); return { u, n: g.length, total: g.reduce((s, x) => s + x.total, 0), real: g.reduce((s, x) => s + x.kw, 0) }; }).sort((a, b) => b.total - a.total);
      const bar = (rows, total) => `<div class="spv-bars">${rows.map(([l, c, n]) => `<div class="spv-br"><span>${l}</span><div class="spv-track"><i style="width:${total ? (n / total * 100).toFixed(1) : 0}%;background:${c}"></i></div><b>${n}</b></div>`).join('')}</div>`;
      isi = `<div class="spv-kpis">${kpi('Total SPD', f.length, `${f.filter((x) => x.status === 'Menunggu').length} menunggu persetujuan`)}${kpi('Total Biaya SPD', spvJt(tot), 'Total rincian biaya seluruh SPD')}
        ${kpi('Realisasi (Kwitansi BKU)', spvJt(real), `${byr.length} SPD sudah dibayar`)}${kpi('Selisih Biaya vs Kwitansi', `${real - rabByr < 0 ? '−' : ''}${spvJt(Math.abs(real - rabByr))}`, real - rabByr < 0 ? 'Kwitansi lebih hemat' : real - rabByr > 0 ? 'Kwitansi melebihi rincian' : 'Sama', real - rabByr < 0 ? 'ok' : real - rabByr > 0 ? 'bad' : '')}</div>
        <div class="spv-2"><div class="card"><div class="card-h"><h2>Rekap Bulanan</h2></div><p class="muted small" style="margin:-8px 0 8px">Jumlah SPD per bulan (menurut tanggal berangkat)</p>
          <div class="spv-chart">${bulanN.map((n, i) => `<div class="spv-col"><span class="small">${n || ''}</span><i style="height:${(n / mx * 100).toFixed(1)}%"></i><em>${BULAN[i].slice(0, 3)}</em></div>`).join('')}</div></div>
        <div class="card"><div class="card-h"><h2>Rekap Status</h2></div><p class="muted small" style="margin:-8px 0 8px">Persetujuan</p>${bar(stN, f.length)}<p class="muted small" style="margin:14px 0 8px">Pembayaran</p>${bar(byN, f.length)}</div></div>
        <div class="card" style="margin-top:14px"><div class="card-h"><h2>Rekap per Bidang</h2></div><div class="table-wrap" style="max-height:none"><table class="data"><thead><tr><th>Bidang</th><th class="num">Jumlah SPD</th><th class="num">Total Biaya</th><th class="num">Realisasi</th><th class="num">Porsi</th><th style="width:22%">Proporsi Biaya</th></tr></thead>
          <tbody>${grp.map((g) => `<tr><td><b>${esc(g.u)}</b></td><td class="num">${g.n}</td><td class="num">${spvRp(g.total)}</td><td class="num">${spvRp(g.real)}</td><td class="num">${tot ? (g.total / tot * 100).toFixed(1).replace('.', ',') : '0,0'}%</td><td><div class="spv-track"><i style="width:${tot ? (g.total / tot * 100).toFixed(1) : 0}%;background:#2563eb"></i></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Tidak ada data pada filter ini.</td></tr>'}</tbody></table></div></div>`;
      st._ex = { grp, f };
    } else {
      const p = spvPager(spj, st), rab = spj.reduce((s, x) => s + x.total, 0), real = spj.reduce((s, x) => s + x.kw, 0);
      isi = `<div class="spv-kpis spv-k3">${kpi('Jumlah Laporan SPJ', spj.length, 'SPD yang sudah dibayar (tercatat di BKU)')}${kpi('Total Biaya SPD', spvJt(rab), 'Total rincian biaya')}${kpi('Total Realisasi', spvJt(real), `Selisih ${real - rab < 0 ? '−' : ''}${spvJt(Math.abs(real - rab))}`)}</div>
        <div class="table-wrap" style="margin-top:14px"><table class="data"><thead><tr><th>Nomor &amp; BKU</th><th>Pegawai</th><th>Tujuan</th><th>Periode</th><th class="num">Total Biaya</th><th class="num">Realisasi</th><th class="num">Selisih</th></tr></thead>
        <tbody>${p.rows.map((x) => { const s = x.kw - x.total; return `<tr><td class="stk"><span><b>${esc(x.sppdNo || x.sptNo || '—')}</b></span><span class="muted">BKU ${esc(x.noBku)}</span></td><td class="stk"><span><b>${esc(x.nama)}</b></span><span class="muted">${esc(x.unit)}</span></td>
          <td class="stk"><span>${esc(x.tujuan)}</span><span class="muted">${esc(x.instansi)}</span></td><td class="stk"><span>${esc(periode(x))}</span></td><td class="num">${spvRp(x.total)}</td><td class="num">${spvRp(x.kw)}</td><td class="num" style="color:${Math.abs(s) < 1 ? 'inherit' : s < 0 ? '#15803d' : '#b91c1c'}">${s < 0 ? '−' : ''}${spvRp(Math.abs(s))}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Belum ada SPD yang dibayar pada filter ini.</td></tr>'}</tbody></table></div>${spvFoot(p)}`;
    }
    const exp = st.tab === 'rekap'
      ? `<button class="btn btn-xs" data-spl-ex="rekap-csv">Rekap CSV</button><button class="btn btn-xs" data-spl-ex="rekap-xls">Rekap Excel</button><button class="btn btn-xs" data-spl-ex="rinci-csv">Rincian CSV</button><button class="btn btn-xs" data-spl-ex="rinci-xls">Rincian Excel</button>`
      : `<button class="btn btn-xs" data-spl-ex="spj-csv">SPJ CSV</button><button class="btn btn-xs" data-spl-ex="spj-xls">SPJ Excel</button>`;
    $('#app').innerHTML = shell('sppd', 'Laporan SPD', '', `<div class="spv"><div class="seg sp-tabs" style="margin-bottom:12px">${[['spt', 'SPT'], ['sppd', 'SPD'], ['lap', 'Laporan SPD'], ['master', 'Data Master']].map(([k, l]) => `<button class="${k === 'lap' ? 'on' : ''}" data-sp-main="${k}">${l}</button>`).join('')}</div><p class="muted" style="margin:0 0 12px">Pantau serapan anggaran perjalanan dinas per bidang, status, dan bulan. Unduh rekap atau laporan SPJ yang telah dibayarkan.</p>${filt}
      <div class="spv-ex">${exp}</div>${isi}</div>`);
    const redraw = () => pageSpLap();
    $$('[data-sp-main]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.spMain === 'lap') return; S.sppdTab = b.dataset.spMain; S.sppdQ = ''; location.hash = '#/sppd'; }));
    $$('[data-spl-tab]').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.splTab; st.page = 1; redraw(); }));
    [['#spl-thn', 'thn'], ['#spl-unit', 'unit'], ['#spl-st', 'st'], ['#spl-by', 'by']].forEach(([id, k]) => $(id)?.addEventListener('change', (e) => { st[k] = e.target.value; st.page = 1; redraw(); }));
    $('#spl-reset').addEventListener('click', () => { st.thn = tahunL[0] || ''; st.unit = ''; st.st = ''; st.by = ''; st.page = 1; redraw(); });
    spvBindPager(st, redraw);
    const nm = (k) => `${k}-sppd-${st.thn || 'semua-tahun'}`;
    const rinciK = ['No. SPD', 'No. SPT', 'Pegawai', 'Bidang', 'Tujuan', 'Instansi', 'Berangkat', 'Kembali', 'Hari', 'Total Biaya', 'Kwitansi BKU', 'No. BKU', 'Status', 'Pembayaran'];
    const rinci = (a) => a.map((x) => [x.sppdNo, x.sptNo, x.nama, x.unit, x.tujuan, x.instansi, x.berangkat, x.kembali, x.hari, Math.round(x.total), Math.round(x.kw), x.noBku, x.status, x.bayar]);
    $$('[data-spl-ex]').forEach((b) => b.addEventListener('click', () => {
      const [k, fmt] = b.dataset.splEx.split('-'), xl = fmt === 'xls';
      if (k === 'rekap') { const t = f.reduce((s, x) => s + x.total, 0); spvDownload(nm('rekap'), ['Bidang', 'Jumlah SPD', 'Total Biaya', 'Realisasi', 'Porsi (%)'], (st._ex?.grp || []).map((g) => [g.u, g.n, Math.round(g.total), Math.round(g.real), t ? Number((g.total / t * 100).toFixed(1)) : 0]), xl); }
      else if (k === 'rinci') spvDownload(nm('rincian'), rinciK, rinci(f), xl);
      else spvDownload(nm('spj'), [...rinciK.slice(0, 2), 'Pegawai', 'Bidang', 'Tujuan', 'Periode', 'Total Biaya', 'Realisasi', 'Selisih', 'No. BKU'], spj.map((x) => [x.sppdNo, x.sptNo, x.nama, x.unit, x.tujuan, periode(x), Math.round(x.total), Math.round(x.kw), Math.round(x.kw - x.total), x.noBku]), xl);
    }));
  }

  async function pageSppd() {
    if (!S.sppdKeep || !S.sppdBase) {
      const [r, ibm] = await Promise.all([api('/api/penatausahaan/sppd'), api('/api/penatausahaan/ibku?pencatat=ALL')]);
      const bl = ibm.bulan || [];
      const parts = await Promise.all(bl.map((b) => (b === ibm.periode ? Promise.resolve(ibm) : api(`/api/penatausahaan/ibku?pencatat=ALL&bulan=${b}`))));
      S.sppdBase = { r, ibm, parts }; S.spm = null;
    }
    S.sppdKeep = false;
    await loadSpm();
    const { r, ibm, parts } = S.sppdBase;
    S.sppd = r.rows;
    const bulan = ibm.bulan || [];
    const tab = kadisM() ? 'spt' : ['spt', 'sppd', 'master'].includes(S.sppdTab) ? S.sppdTab : 'spt';
    const lines = parts.flatMap((p) => p.lines || []).filter((l) => l.mk === 'K' && String(l.kodeBelanja || '').startsWith(SPPD_KB));
    const uniq = new Map(lines.map((l) => [l.id || l.noBku, l]));
    const master = new Map(S.sppd.filter((x) => x.noBku).map((x) => [x.noBku, x]));
    const jnsOf = (x) => { const k = String(x.bku?.kodeBelanja || ''); if (k.endsWith('00001')) return 'biasa'; if (k.endsWith('00003')) return 'kota'; return x.m?.jenis === 'luar' ? 'biasa' : x.m ? 'kota' : ''; };
    const fin = (x) => { x.jns = jnsOf(x); x.status = x.m?.status || 'Menunggu'; x.bayar = x.bku ? 'Dibayar' : (x.m?.statusBayar || 'Belum'); x.total = x.m ? sppdTotal(x.m).total : 0; return x; };
    const items = [...uniq.values()].map((l) => {
      const p = parseSppdUraian(l.uraian), m = master.get(l.noBku);
      return fin({ dibuat: (m?.dibuat || l.dibuat || ''), key: m ? m.id : '', bku: l, m, noBku: l.noBku, tglBku: l.tanggal, sptNo: m?.sptNo || '', sptTgl: m?.sptTgl || '',
        nama: fmtNama(m?.namaPegawai || p.nama), sppdNo: m?.sppdNo || p.sppdNo, tujuan: m?.kotaTujuan || p.kec, maksud: m?.keperluan || p.maksud, nilai: Number(l.jumlah) || 0, p });
    });
    const bkuNos = new Set(items.map((x) => x.noBku));
    for (const m of S.sppd) if (!m.noBku || !bkuNos.has(m.noBku)) items.push(fin({ dibuat: m.dibuat || '', key: m.id, m, noBku: m.noBku || '', tglBku: '', sptNo: m.sptNo, sptTgl: m.sptTgl, nama: fmtNama(m.namaPegawai), sppdNo: m.sppdNo, tujuan: m.kotaTujuan, maksud: m.keperluan, nilai: sppdTotal(m).total, manual: true }));
    // terbaru dientri di atas (waktu entri); bila sama, nomor BKU terbesar dulu
    items.sort((a, b) => String(b.dibuat || '').localeCompare(String(a.dibuat || '')) || String(b.noBku).localeCompare(String(a.noBku), 'en', { numeric: true }));
    S.sppdItems = items;
    S.sppdTarik = null;
    const q = (S.sppdQ || '').toLowerCase();
    const tahunL = [...new Set(bulan.map((b) => b.slice(0, 4)))];
    if (S.sppdThn === undefined) { const cy = String(new Date().getFullYear()); S.sppdThn = tahunL.includes(cy) ? cy : (tahunL[tahunL.length - 1] || ''); S.sppdBln = ''; }
    if (S.sppdThn && !tahunL.includes(S.sppdThn)) { S.sppdThn = ''; S.sppdBln = ''; }
    const bulanL = bulan.filter((b) => b.startsWith(S.sppdThn)).map((b) => b.slice(5));
    if (S.sppdBln && !bulanL.includes(S.sppdBln)) S.sppdBln = '';
    const ymSel = S.sppdThn ? `${S.sppdThn}${S.sppdBln ? '-' + S.sppdBln : ''}` : '';
    const list = items.filter((x) => (!S.sppdJns || x.jns === S.sppdJns) && (!ymSel || (() => { const t = x.tglBku || x.m?.berangkat || x.m?.sptTgl || x.m?.sptTgl || ''; return !t || String(t).startsWith(ymSel); })()) && (!q || (kadisM() ? [x.nama, x.tujuan] : [x.noBku, x.sptNo, x.nama, x.sppdNo, x.tujuan, x.maksud]).join(' ').toLowerCase().includes(q)));
    const filterCtl = `<select class="input" id="sp-bln" style="width:130px" title="Bulan"><option value="">Semua bulan</option>${bulanL.map((m) => `<option value="${m}" ${m === S.sppdBln ? 'selected' : ''}>${BULAN[Number(m) - 1]}</option>`).join('')}</select><select class="input" id="sp-thn" style="width:104px" title="Tahun"><option value="">Semua</option>${tahunL.map((y) => `<option value="${y}" ${y === S.sppdThn ? 'selected' : ''}>${y}</option>`).join('')}</select>`;
    S.sppdTarik = list.filter((x) => x.bku && !x.m);
    const W = canWrite();
    const ix = (x) => items.indexOf(x);
    const tabs = `<div class="seg sp-tabs">${[['spt', 'SPT'], ['sppd', 'SPD'], ['lap', 'Laporan SPD'], ['master', 'Data Master']].map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="sp-tab" data-tab="${k}">${l}</button>`).join('')}</div>`;
    const searchBox = `<div class="search">${ic('search')}<input class="input" id="sppd-q" placeholder="${kadisM() ? 'Cari nama atau tujuan…' : 'Cari BKU, SPT, nama, SPD, tujuan…'}" value="${esc(S.sppdQ || '')}"></div>`;
    const stk = (a, b) => `<td class="stk"><span>${a || '<i class="muted">—</i>'}</span><span class="muted">${b || ''}</span></td>`;
    const waktu = (m) => (m?.berangkat ? `${esc(fmtTgl(m.berangkat))}${m.kembali ? ' s.d. ' + esc(fmtTgl(m.kembali)) : ''}` : '');
    const lama = (m) => (m?.berangkat && m?.kembali ? `${dayDiff(m.berangkat, m.kembali) + 1} hari` : '');
    let content = '';
    if (tab === 'spt') {
      const gmap = new Map(), groups = [];
      for (const x of list) {
        const mk = `${String(x.maksud || '').trim().toLowerCase()}|${String(x.tujuan || '').trim().toLowerCase()}|${x.m?.berangkat || ''}`;
        const k = x.sptNo ? `n:${x.sptNo}` : (String(x.maksud || '').trim() ? `m:${mk}` : `i:${ix(x)}`);
        if (!gmap.has(k)) { const o = { sptNo: x.sptNo, sptTgl: x.sptTgl, members: [] }; gmap.set(k, o); groups.push(o); }
        gmap.get(k).members.push(x);
      }
      for (const g of groups) { g.members = g.members.map((y, i) => [y, i]).sort((a, b) => ((a[0].m?.laporan?.pegUrut) || 1e6) - ((b[0].m?.laporan?.pegUrut) || 1e6) || a[1] - b[1]).map((a) => a[0]); g.first = g.members.find((y) => y.m) || g.members[0]; }
      S.sptGroups = groups;
      // persetujuan per SPT: status gabungan seluruh pegawai pada SPT, keputusan berlaku untuk semuanya
      const apvCell = (g) => {
        const ms = g.members.filter((y) => y.m);
        if (!ms.length) return '<td class="stk"><span class="muted">Belum ada data SPD</span></td>';
        const all = (v) => ms.every((y) => y.m.status === v), st = all('Disetujui') ? 'Disetujui' : all('Ditolak') ? 'Ditolak' : 'Menunggu';
        const cat = ms.find((y) => y.m.catatanStatus)?.m.catatanStatus || '';
        const bt = !canApprove() ? '' : st === 'Menunggu' ? `<button class="btn primary btn-xs" data-act="spt-ok">Setujui</button><button class="btn btn-xs spv-no" data-act="spt-no">Tolak</button>` : `<button class="btn btn-xs" data-act="spt-reset" title="Kembalikan status ke Menunggu">Batalkan</button>`;
        return `<td class="stk"><span>${spPill(st)}</span>${cat ? `<span class="muted small spv-cat" title="${esc(cat)}">${esc(cat)}</span>` : ''}<span class="spv-act" style="margin-top:4px"><button class="btn btn-xs" data-act="spt-tinjau">Tinjau</button>${bt}</span></td>`;
      };
      const body = groups.map((g, gi) => { const f = g.first, mm = f.m; return `<tr data-gi="${gi}">
        ${stk(esc(g.sptNo), esc(g.sptTgl ? fmtTgl(g.sptTgl) : ''))}
        <td class="stk">${g.members.map((y, i) => `<span>${g.members.length > 1 ? i + 1 + '. ' : ''}<b class="lnk" data-act="sp-bku" data-mi="${i}" title="Klik untuk mengedit transaksi BKU">${esc(y.nama) || '<i class="muted">—</i>'}</b></span>`).join('')}</td>
        ${stk(esc(f.tujuan), esc(mm?.instansiTujuan || ''))}
        <td class="stk"><span class="clip" style="max-width:380px">${esc(f.maksud) || '<i class="muted">—</i>'}</span></td>
        ${stk(waktu(mm), lama(mm))}
        ${apvCell(g)}
        <td><div class="row-actions"><button class="icon-btn" title="Pratinjau Nota Dinas" data-act="sp-print-nd"><b class="sp-lbl">Nota Dinas</b></button><button class="icon-btn" title="Pratinjau SPT" data-act="sp-print-spt"><b class="sp-lbl">SPT</b></button>${W ? `<button class="icon-btn" title="Ubah SPT" data-act="spt-edit">${ic('edit')}</button><button class="icon-btn" title="Hapus SPT" data-act="spt-del">${ic('trash')}</button>` : ''}</div></td></tr>`; }).join('');
      content = `<div class="table-wrap"><table class="data" id="sppd-table"><thead><tr><th>SPT<br><span class="muted">Nomor · Tanggal</span></th><th>Pegawai<br><span class="muted">Nama</span></th><th>Tujuan<br><span class="muted">Kota · Instansi</span></th><th>Maksud / Keperluan</th><th>Waktu Pelaksanaan<br><span class="muted">Tanggal · Lama</span></th><th>Persetujuan<br><span class="muted">Status per SPT</span></th><th></th></tr></thead>
        <tbody>${body || '<tr><td colspan="7" class="empty">Tidak ada data pada periode ini.</td></tr>'}</tbody></table></div>`;
    } else if (tab === 'sppd') {
      const bkuNo = (x) => x.bku
        ? `<span class="bku-t ok lnk" data-act="sppd-bkuedit" title="Ada di BKU — klik untuk mengedit transaksi BKU">${esc(x.noBku)}</span>`
        : `<span class="bku-t no${W && x.m ? ' lnk' : ''}"${W && x.m ? ' data-act="sppd-tobku"' : ''} title="Belum ada di BKU${W && x.m ? ' — klik untuk menambahkan ke BKU' : ''}">${esc(x.noBku) || 'Belum di BKU'}</span>`;
      const lsp = list.filter((x) => x.status === 'Disetujui' || x.bku), nTunda = list.length - lsp.length; const body = lsp.map((x) => `<tr class="${x.bku ? 'bku-ok' : 'bku-no'}" data-idx="${ix(x)}"${x.key ? ` data-key="${esc(x.key)}"` : ''}>
        ${stk(bkuNo(x), esc(x.tglBku ? fmtTgl(x.tglBku) : ''))}
        ${stk(esc(x.sptNo), esc(x.sptTgl ? fmtTgl(x.sptTgl) : ''))}
        ${stk(`<b>${esc(x.nama) || '<i class="muted">—</i>'}</b>`, esc(x.sppdNo))}
        ${stk(esc(x.tujuan), esc(x.maksud))}
        <td class="num" style="white-space:nowrap"><b>${x.m ? rp(sppdTotal(x.m).total) : '<span class="muted">—</span>'}</b></td>
        <td class="num" style="white-space:nowrap"><b>${rp(x.nilai)}</b></td>
        <td><div class="row-actions"><button class="icon-btn" title="Cetak SPD (Surat Perjalanan Dinas)" data-act="sppd-spd"><b class="sp-lbl">SPD</b></button><button class="icon-btn" title="Cetak Kwitansi" data-act="sppd-kw"><b class="sp-lbl">Kwitansi</b></button>${W ? `<button class="icon-btn" title="Ubah / lengkapi SPT & SPD" data-act="sppd-edit">${ic('edit')}</button><button class="icon-btn" title="Hapus data SPD" data-act="sppd-del">${ic('trash')}</button>` : ''}</div></td></tr>`).join('');
      content = `${nTunda ? `<p class="muted small" style="margin:0 0 8px">${nTunda} SPD belum tampil karena SPT-nya belum disetujui Kepala Dinas (lihat tab SPT).</p>` : ''}<div class="table-wrap"><table class="data" id="sppd-table"><thead><tr><th>BKU<br><span class="muted">No. · Tanggal</span></th><th>SPT<br><span class="muted">Nomor · Tanggal</span></th><th>Pegawai<br><span class="muted">Nama · No. SPD</span></th><th>SPD<br><span class="muted">Nama tujuan · Maksud</span></th><th class="num">Total Biaya SPD (Rp)</th><th class="num">Nilai Kwitansi (Rp)</th><th></th></tr></thead>
        <tbody>${body || '<tr><td colspan="7" class="empty">Tidak ada perjalanan dinas pada periode ini.</td></tr>'}</tbody></table></div>`;
    } else {
      const kind = S.spmKind || 'pegawai';
      const bk = BIAYA_K.find((b) => b[0] === kind);
      const cols = bk ? [bk[2], 'Jenis', bk[3], bk[4]] : { pegawai: ['No.', 'Nama', 'NIP / NIR', 'Pangkat / Gol.', 'Jabatan', 'Status'], tujuan: ['Nama Tujuan', 'Jenis', 'Provinsi'], ttd: ['No.', 'Nama', 'NIP', 'Pangkat / Gol.', 'Jabatan (baris 1)', 'Jabatan (baris 2)'], }[kind];
      const jl = (j) => (j === 'luar' ? 'Luar daerah' : 'Dalam daerah');
      const cell = bk ? (r) => [`<b>${esc(r.tujuan)}</b>`, jl(r.jenis), esc(r.tingkat), kind === 'batas' ? `${r.nilai} hari` : rp(r.nilai)] : { pegawai: (r) => [esc(r.urut || ''), `<b>${esc(r.nama)}</b>`, esc(r.nip), esc(r.pangkat && r.golongan ? `${r.pangkat} (${r.golongan})` : (r.pangkat || r.golongan || '')), esc(r.jabatan), ['ASN', 'PPPK', 'PPPK PW', 'Outsourcing'].includes(r.unit) ? r.unit : 'ASN'], tujuan: (r) => [`<b>${esc(r.nama)}</b>`, jl(r.jenis), esc(r.provinsi)], ttd: (r) => [esc(r.urut || ''), `<b>${esc(r.nama)}</b>`, esc(r.nip), esc(r.pangkat), esc(r.jabatan1), esc(r.jabatan2)]}[kind];
      const rows = (S.spm[kind] || []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));
      const numc = bk ? [3] : [];
      content = `<div class="seg sp-tabs" style="margin-bottom:10px;max-width:100%;overflow-x:auto">${[['pegawai', 'Pegawai'], ['tujuan', 'Tujuan Perjalanan'], ['ttd', 'Penandatangan'], ...BIAYA_K.map((b) => [b[0], b[1]])].map(([k, l]) => `<button class="${k === kind ? 'on' : ''}" data-act="sp-kind" data-kind="${k}">${l}</button>`).join('')}</div>
        <div class="table-wrap"><table class="data${kind === 'pegawai' ? ' sp-peg-tbl' : ''}"><thead><tr>${cols.map((c, i) => `<th${numc.includes(i) ? ' class="num"' : ''}>${c}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r) => `<tr data-mid="${r.id}">${cell(r).map((c, i) => `<td${numc.includes(i) ? ' class="num"' : ''}>${c}</td>`).join('')}<td><div class="row-actions">${W ? `<button class="icon-btn" title="Ubah" data-act="sp-m-edit">${ic('edit')}</button><button class="icon-btn" title="Hapus" data-act="sp-m-del">${ic('trash')}</button>` : ''}</div></td></tr>`).join('') || `<tr><td colspan="${cols.length + 1}" class="empty">Belum ada data.</td></tr>`}</tbody></table></div>
        ${bk && ['transport', 'penginapan', 'harian', 'representatif', 'tiket', 'batas'].includes(kind) ? '<p class="muted small">Tarif ini mengisi otomatis kolom terkait pada form perjalanan (Edit/Tambah Perjalanan Dinas) bila Nama Pegawai (menentukan tingkat) dan Tujuan cocok dengan data master, serta mengikuti lama hari. Tingkat: Eselon II, Eselon III / Gol. IV, Eselon IV / Gol. III, II, I; kosong = berlaku untuk semua tingkat. Sesuaikan dengan Peraturan Bupati / SBU yang berlaku (verifikasi ke regulasi terbaru).</p>' : ''}`;
    }
    const addBtn = !W ? '' : tab === 'master' ? `<button class="btn primary btn-xs" data-act="sp-m-add">${ic('plus')} Tambah</button>` : (tab === 'spt' ? `<button class="btn primary btn-xs" data-act="spt-add">${ic('plus')} Tambah SPT</button>` : `<button class="btn primary btn-xs" data-act="sppd-add">${ic('plus')} Tambah SPD</button>`);
    const pullBtn = W && tab === 'spt' ? `<button class="btn btn-xs" data-act="spt-pull" title="Buat data SPD dari transaksi perjalanan dinas pada BKU (periode & jenis yang sedang ditampilkan) yang belum punya data SPD">${ic('refresh')} Tarik dari BKU</button>` : '';
    const jnsSel = tab !== 'master' ? `<select class="input" id="sp-jns" style="width:210px"><option value="">Semua Perjalanan Dinas</option><option value="biasa" ${S.sppdJns === 'biasa' ? 'selected' : ''}>Perjalanan Dinas Biasa</option><option value="kota" ${S.sppdJns === 'kota' ? 'selected' : ''}>Perjalanan Dinas Dalam Kota</option></select>` : '';
    const stSel = '';
    $('#app').innerHTML = shell('sppd', 'SPD', '', `
      <div class="toolbar tb-sm">${searchBox}<div class="grow"></div>${tabs}${addBtn}</div>${content}`, tab === 'master' ? '' : jnsSel + filterCtl + pullBtn);
    $('#sp-jns')?.addEventListener('change', (e) => { S.sppdJns = e.target.value; spKeep(); render(); });
    $('#sp-bln')?.addEventListener('change', (e) => { S.sppdBln = e.target.value; spKeep(); render(); });
    $('#sp-thn')?.addEventListener('change', (e) => { S.sppdThn = e.target.value; S.sppdBln = ''; spKeep(); render(); });
    if (tab === 'spt') spResize($('#sppd-table'));
    else if (tab === 'sppd') spResize($('#sppd-table'), SPPD_W, 'sppdColW');
    const qi = $('#sppd-q');
    qi.addEventListener('input', () => { S.sppdQ = qi.value; clearTimeout(S.sppdT); S.sppdT = setTimeout(() => { spKeep(); render(); setTimeout(() => { const n = $('#sppd-q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); });
  }
  // lebar kolom tabel SPT dapat digeser (disimpan di perangkat); klik ganda pada pegangan = kembalikan ke bawaan
  const SPT_W = [150, 190, 160, 250, 140, 230, 340];
  const SPPD_W = [190, 170, 240, 320, 150, 150, 200];
  function spResize(tb, DEF = SPT_W, key = 'sptColW') {
    if (!tb) return;
    let w; try { w = JSON.parse(localStorage.getItem(key) || 'null'); } catch { w = null; }
    if (!Array.isArray(w) || w.length !== DEF.length) w = DEF.slice();
    w[w.length - 1] = DEF[DEF.length - 1];
    const ths = [...tb.querySelectorAll('thead th')];
    if (ths.length !== DEF.length) return;
    const cg = document.createElement('colgroup');
    ths.forEach(() => cg.appendChild(document.createElement('col')));
    tb.insertBefore(cg, tb.firstChild);
    tb.classList.add('rsz');
    const apply = () => { [...cg.children].forEach((c, i) => { c.style.width = w[i] + 'px'; }); tb.style.width = w.reduce((x, y) => x + y, 0) + 'px'; };
    const save = () => { try { localStorage.setItem(key, JSON.stringify(w)); } catch {} };
    // kolom aksi: lebar mengikuti isi tombol (pas dengan "Nota Dinas")
    const fitAct = () => {
      const ra = [...tb.querySelectorAll('tbody td:last-child .row-actions')]; if (!ra.length) return;
      ra.forEach((r) => { r.style.width = 'max-content'; });
      const need = Math.max(...ra.map((r) => r.getBoundingClientRect().width)) + 20;
      ra.forEach((r) => { r.style.width = ''; });
      if (need > 60) { w[w.length - 1] = Math.ceil(need); apply(); }
    };
    apply(); fitAct(); if (document.fonts?.ready) document.fonts.ready.then(fitAct);
    ths.slice(0, -1).forEach((th, i) => {
      const h = document.createElement('span'); h.className = 'col-rz'; h.title = 'Geser untuk mengubah lebar kolom (klik ganda = bawaan)';
      th.appendChild(h);
      h.addEventListener('dblclick', () => { w[i] = DEF[i]; apply(); save(); });
      h.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId);
        const x0 = e.clientX, w0 = w[i]; h.classList.add('on');
        const mv = (ev) => { w[i] = Math.max(70, Math.round(w0 + ev.clientX - x0)); apply(); };
        const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); h.classList.remove('on'); save(); };
        h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
      });
    });
  }
  const splitTuj = (v) => String(v || '').split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean);
  const spDone = (msg) => { toast(msg); spDirty(); render(); };
  // ---- pratinjau SPT & SPD (halaman pratinjau seperti Laporan BP/BPP)
  const TGL_PJG = (d) => { if (!d) return '……………'; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${Number(dd)} ${BULAN[Number(m) - 1]} ${y}`; };
  const SP_KOP = `<div class="kop2"><img src="/logo-bengkalis.png" alt=""><div><div class="k1">PEMERINTAH KABUPATEN BENGKALIS</div><div class="k2">DINAS LINGKUNGAN HIDUP</div><div class="k3">Jalan Pertanian, Desa Senggoro, Bengkalis, Riau 28714,<br>Telepon (0766), 21582 Faksimile (0766) 21582<br>Laman www.dlh.bengkaliskab.go.id, Pos-el dlh_kab_bengkalis@sanapati.net</div></div></div>`;
  const SATKER = 'Dinas Lingkungan Hidup Kabupaten Bengkalis';
  // cocokkan nama pegawai dengan master: abaikan huruf besar/kecil, titik, spasi ganda, dan gelar setelah koma
  const nmKey = (v) => String(v || '').split(',')[0].replace(/\./g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const pegFind = (nama) => { const L = S.spm?.pegawai || []; const k = String(nama || '').trim().toLowerCase(); return L.find((p) => String(p.nama).trim().toLowerCase() === k) || L.find((p) => nmKey(p.nama) === nmKey(nama)); };
  const spPegBlok = (g, withSatker) => g.members.map((y, i) => {
    const q = pegFind(y.nama) || {};
    const out = q.unit === 'Outsourcing';
    const pg = q.pangkat && q.golongan ? `${q.pangkat} (${q.golongan})` : (q.pangkat || q.golongan || '-');
    const r = (l, v, b) => `<tr><td class="l">${l}</td><td class="c0">:</td><td>${b ? `<b>${v}</b>` : v}</td></tr>`;
    return `<div class="pb-item"><span class="no">${g.members.length > 1 || true ? i + 1 + '.' : ''}</span><table class="pt">${r('Nama', esc(y.nama), true)}${out ? '' : r('NIP', esc(q.nip || '-')) + r(withSatker ? 'Pangkat/Golongan' : 'Pangkat/Gol', esc(pg))}${r('Jabatan', esc(q.jabatan || '-'))}${withSatker ? r('Satuan Kerja', SATKER) : ''}</table></div>`;
  }).join('');
  const spInfo = (g) => {
    const f = g.first, m = f.m || {}, lap = m.laporan || {};
    const sub = (S.app?.subkegiatan || []).find((x) => x.kode === lap.subKode);
    const tahun = S.app?.meta?.tahun || new Date().getFullYear();
    const hari = m.berangkat && m.kembali ? dayDiff(m.berangkat, m.kembali) + 1 : 0;
    const maksud = String(m.keperluan || f.maksud || '').replace(/^melaksanakan tugas\s+/i, '').replace(/^dalam rangka\s+/i, '');
    const tj = String(m.kotaTujuan || f.tujuan || '').trim();
    const hal = tj ? (/^(kecamatan|kota|kabupaten|provinsi)/i.test(tj) ? tj : 'Kecamatan ' + tj) : '';
    const terbilang = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas', 'tiga belas', 'empat belas', 'lima belas'];
    return { m, lap, sub, tahun, hari, maksud, hal, hariTxt: hari ? `${hari} (${terbilang[hari] || hari}) hari` : '……… hari', tgl: m.berangkat ? `${TGL_PJG(m.berangkat)}${m.kembali && m.kembali !== m.berangkat ? ' s/d ' + TGL_PJG(m.kembali) : ''}` : '……………', instansi: m.instansiTujuan || '' };
  };
  const TERB = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas', 'tiga belas', 'empat belas', 'lima belas', 'enam belas', 'tujuh belas', 'delapan belas', 'sembilan belas', 'dua puluh', 'dua puluh satu', 'dua puluh dua', 'dua puluh tiga', 'dua puluh empat', 'dua puluh lima', 'dua puluh enam', 'dua puluh tujuh', 'dua puluh delapan', 'dua puluh sembilan', 'tiga puluh', 'tiga puluh satu'];
  const spLama = (m) => { const n = m?.berangkat && m?.kembali ? dayDiff(m.berangkat, m.kembali) + 1 : 0; return n ? `${n} (${TERB[n] || n}) hari` : '… (…) hari'; };
  const spRentang = (m) => {
    if (!m?.berangkat) return '……………';
    const [y1, m1, d1] = m.berangkat.split('-').map(Number);
    if (!m.kembali) return `${d1} ${BULAN[m1 - 1]} ${y1}`;
    const [y2, m2, d2] = m.kembali.split('-').map(Number);
    return `${d1} ${BULAN[m1 - 1]}${y1 !== y2 ? ' ' + y1 : ''} s/d ${d2} ${BULAN[m2 - 1]} ${y2}`;
  };
  const spKop = () => `<img class="sp-kop-img" src="/kop-dlh.png" alt="Kop surat Dinas Lingkungan Hidup Kabupaten Bengkalis">`;
  const spPeg = (y, withSatker) => {
    const q = pegFind(y.nama) || {};
    const out = q.unit === 'Outsourcing';
    const jab = q.jabatan || '-';
    return { nama: y.nama, idLbl: out ? 'NIR' : 'NIP', id: q.nip || '-', pg: q.pangkat ? q.pangkat + (q.golongan ? ` (${q.golongan})` : '') : (q.golongan || '-'), jab: withSatker ? jab.replace(/Kabupaten/g, 'Kab.') : jab, out };
  };
  const spTujuanFull = (t) => { const x = String(t || '').trim(); return !x ? '……' : /^(kecamatan|kota|kabupaten|provinsi)\b/i.test(x) ? x : `Kecamatan ${x}`; };
  function spDocHtml(kind, g, kp, pil) {
    const it = pil || g.first;
    if (kind === 'spt') { const tid = String(((g.first.m || {}).laporan || {}).ttdSpt || ''); const q = tid && (S.spm?.ttd || []).find((p) => String(p.id) === tid); if (q) kp = { nama: q.nama, nip: q.nip, pangkat: q.pangkat, jabatan1: q.jabatan1, jabatan2: q.jabatan2 || ' ' }; }
    const m = it.m || {};
    const lap = m.laporan || {};
    const dasar = [...(lap.dasar || [])];
    if (lap.notaNo && !dasar.some((x) => String(x).includes(String(lap.notaNo)))) dasar.push(`Sekretaris Dinas Lingkungan Hidup Kabupaten Bengkalis Nomor : ${lap.notaNo}${lap.notaTgl ? ' tanggal ' + TGL_PJG(lap.notaTgl) : ''}.`);
    const keperluan = esc(m.keperluan || it.maksud || '');
    const tujuan = m.kotaTujuan || it.tujuan || '';
    const insTxt = String(m.instansiTujuan || '').split(/\s*;\s*/).filter(Boolean).join(', ');
    const kegTxt = `Melaksanakan tugas dalam rangka ${keperluan || '……………………'}${insTxt ? ' ke ' + esc(insTxt) : ''}${tujuan ? ' di ' + esc(spTujuanFull(tujuan)) : ''}`;
    if (kind === 'nd') {
      const tq = (S.spm?.ttd || []).find((p) => String(p.id) === String(lap.ttdNd || ''));
      const ndTtd = tq && lap.ttdJenis !== 'tte' ? `<div class="sp-ttd" style="margin-top:14px">${esc(tq.jabatan1)}<br>${esc(tq.jabatan2)}<div class="sp"></div><b><u>${esc(tq.nama)}</u></b><br>${esc(tq.pangkat)}<br>NIP. ${esc(tq.nip || '………………')}</div>` : '';
      const d0 = String((lap.dasar || [])[0] || '').replace(/[.\s]+$/, '');
      const mem = g.members.map((y, i) => { const p = spPeg(y, false); return `<tr><td class="nn">${i + 1}.</td><td class="nl">Nama</td><td class="nc">:</td><td class="nv"><b>${esc(p.nama)}</b></td></tr>
        ${p.out ? '' : `<tr><td></td><td class="nl">${p.idLbl}</td><td class="nc">:</td><td class="nv">${esc(p.id)}</td></tr>
        <tr><td></td><td class="nl">Pangkat/Gol</td><td class="nc">:</td><td class="nv">${esc(p.pg)}</td></tr>`}
        <tr><td></td><td class="nl">Jabatan</td><td class="nc">:</td><td class="nv">${esc(p.jab)}</td></tr><tr><td colspan="4" style="height:12px"></td></tr>`; }).join('');
      return `${spKop()}<div class="nd-title">NOTA DINAS</div>
        <table class="nd-h">
        <tr><td>Kepada</td><td>:</td><td>Kepala Dinas Lingkungan Hidup Kabupaten Bengkalis</td></tr>
        <tr><td>Dari</td><td>:</td><td>Sekretaris Dinas Lingkungan Hidup Kabupaten Bengkalis</td></tr>
        <tr><td>Tanggal</td><td>:</td><td>${esc(TGL_PJG(lap.notaTgl))}</td></tr>
        <tr><td>Nomor</td><td>:</td><td>${esc(lap.notaNo || '……………………')}</td></tr>
        <tr><td>Sifat</td><td>:</td><td>Biasa</td></tr>
        <tr><td>Lampiran</td><td>:</td><td>1 (satu) eksamplar</td></tr>
        <tr><td>Hal</td><td>:</td><td>Mohon persetujuan penerbitan ST dan SPD Ke ${esc(spTujuanFull(tujuan))}</td></tr></table>
        <hr class="nd-hr">
        <p class="ind j">Berdasarkan ${esc(d0 || '……………………')}, ${kegTxt}.</p>
        <p class="ind j">Sehubungan hal tersebut mohon kiranya Bapak berkenan menerbitkan Surat Tugas (ST) dan Surat Perjalanan Dinas (SPD) untuk kegiatan dimaksud sebagai berikut:</p>
        <table class="nd-m">${mem}</table>
        <p class="ind j">Adapun perjalanan dinas biasa yang bersangkutan selama ${esc(spLama(m))} terhitung dari tanggal ${esc(spRentang(m))}.</p>
        <p class="ind j">Demikian disampaikan, atas perkenan Bapak diucapkan terima kasih.</p>${ndTtd}`;
    }
    if (kind === 'spt') {
      const mem = g.members.map((y, i) => { const p = spPeg(y, true); return `<tr><td class="nn">${i + 1}.</td><td class="nl">Nama</td><td class="nc">:</td><td class="nv"><b>${esc(p.nama)}</b></td></tr>
        ${p.out ? '' : `<tr><td></td><td class="nl">${p.idLbl}</td><td class="nc">:</td><td class="nv">${esc(p.id)}</td></tr>
        <tr><td></td><td class="nl">Pangkat/Golongan</td><td class="nc">:</td><td class="nv">${esc(p.pg)}</td></tr>`}
        <tr><td></td><td class="nl">Jabatan</td><td class="nc">:</td><td class="nv">${esc(p.jab)}</td></tr>
        <tr><td></td><td class="nl">Satuan Kerja</td><td class="nc">:</td><td class="nv">Dinas Lingkungan Hidup Kabupaten Bengkalis</td></tr>`; }).join('');
      const olist = (arr) => `<table class="spt-n">${arr.map((t, i) => `<tr><td class="nn">${i + 1}.</td><td class="j">${t}</td></tr>`).join('')}</table>`;
      const untuk = [kegTxt + '.', `Lamanya Perjalanan Dinas : ${esc(spLama(m))} dari tanggal ${esc(spRentang(m))}.`, 'Setelah melaksanakan tugas paling lama 5 (lima) hari menyampaikan laporan tertulis kepada pimpinan.', 'Biaya pelaksanaan perjalanan dinas ini dibebankan pada SKPD Dinas Lingkungan Hidup Kabupaten Bengkalis.'];
      return `${spKop()}<div class="nd-title" style="margin-bottom:2px">SURAT TUGAS</div><div class="c">Nomor : ${esc(it.sptNo || '……………………')}</div>
        <table class="spt-r"><tr><td class="rl">Dasar</td><td class="rc">:</td><td>${dasar.length ? olist(dasar.map(esc)) : '……………………'}</td></tr></table>
        <div class="c" style="margin:10px 0 8px"><b>MEMERINTAHKAN :</b></div>
        <table class="spt-r"><tr><td class="rl">Kepada</td><td class="rc">:</td><td><table class="nd-m spt-m">${mem}</table></td></tr>
        <tr><td class="rl">Untuk</td><td class="rc">:</td><td>${olist(untuk)}</td></tr></table>
        <div class="spt-tp">Ditetapkan di : Bengkalis<br>Pada Tanggal : ${esc(TGL_PJG(it.sptTgl))}</div>
        ${lap.ttdJenisSpt === 'tte' ? '' : `<div class="sp-ttd" style="margin-top:6px">${esc(kp.jabatan1 || 'KEPALA DINAS LINGKUNGAN HIDUP')}<br>${esc(kp.jabatan2 || 'KABUPATEN BENGKALIS')}<div class="sp"></div><b><u>${esc(kp.nama || '………………………')}</u></b><br>${esc(kp.pangkat || '')}<br>NIP. ${esc(kp.nip || '………………')}</div>`}`;
    }
    const pg = (S.spm?.pegawai || []).find((p) => p.nama.toLowerCase() === String(it.nama).toLowerCase()) || {};
    const hari = m.berangkat && m.kembali ? dayDiff(m.berangkat, m.kembali) + 1 : 0;
    const kop = spKop();
    const ttd = `<div class="sp-ttd">Bengkalis, ${esc(TGL_PJG(m.sptTgl || it.sptTgl))}<br>${esc(kp.jabatan1 || 'KEPALA DINAS LINGKUNGAN HIDUP')}<br>${esc(kp.jabatan2 || 'KABUPATEN BENGKALIS')}<div class="sp"></div><b><u>${esc(kp.nama || '………………………')}</u></b><br>${esc(kp.pangkat || '')}<br>NIP. ${esc(kp.nip || '………………')}</div>`;
    const tujuanS = esc([m.kotaTujuan || it.tujuan, m.instansiTujuan].filter(Boolean).join(' — '));
    const row = (n, a, b) => `<tr><td class="n">${n}</td><td>${a}</td><td>${b}</td></tr>`;
    return `${kop}<h2 style="margin-bottom:2px">SURAT PERJALANAN DINAS (SPD)</h2><p class="c">Nomor : ${esc(it.sppdNo || '……………………')}</p>
      <table class="tb">
      ${row(1, 'Pengguna Anggaran / Kuasa Pengguna Anggaran', esc(kp.jabatan1 || 'Kepala Dinas Lingkungan Hidup Kabupaten Bengkalis'))}
      ${row(2, 'Nama / NIP Pegawai yang melaksanakan perjalanan dinas', `<b>${esc(it.nama)}</b>${pg.nip ? '<br>' + (pg.unit === 'Outsourcing' ? 'NIR. ' : 'NIP. ') + esc(pg.nip) : ''}`)}
      ${row(3, 'a. Pangkat dan golongan<br>b. Jabatan / instansi', `${esc([pg.pangkat, pg.golongan].filter(Boolean).join(' / ')) || '……'}<br>${esc(pg.jabatan || '……')}`)}
      ${row(4, 'Maksud perjalanan dinas', keperluan || '……')}
      ${row(5, 'Alat angkut yang dipergunakan', m.tiket?.pergi?.maskapai ? 'Pesawat udara' : (m.transportLaut ? 'Kapal laut' : 'Kendaraan darat / dinas'))}
      ${row(6, 'a. Tempat berangkat<br>b. Tempat tujuan', `Bengkalis<br>${esc(m.kotaTujuan || it.tujuan || '……')}`)}
      ${row(7, 'a. Lamanya perjalanan dinas<br>b. Tanggal berangkat<br>c. Tanggal harus kembali', `${hari ? hari + ' (' + hari + ') hari' : '……'}<br>${esc(TGL_PJG(m.berangkat))}<br>${esc(TGL_PJG(m.kembali))}`)}
      ${row(8, 'Pengikut', '—')}
      ${row(9, 'Pembebanan anggaran<br>a. Instansi<br>b. Akun', `<br>Dinas Lingkungan Hidup Kabupaten Bengkalis<br>${esc(it.bku?.kodeBelanja || '……')}`)}
      ${row(10, 'Keterangan lain-lain', `Nomor SPT: ${esc(it.sptNo || '……')}${it.noBku ? '<br>BKU: ' + esc(it.noBku) : ''}`)}
      </table>${ttd}`;
  }

  // Sub kegiatan perjalanan dinas: dasar PA/KPA, PPTK, bendahara dan kode anggaran pada cetak SPD/Kwitansi
  const subCtx = (it) => {
    const lap = it.m?.laporan || {}, kode = lap.subKode || it.bku?.kodeDpa || '';
    const sub = (S.app?.subkegiatan || []).find((x) => x.kode === kode) || null;
    const r = S.app?.refs, n = (v) => String(v || '').trim().toLowerCase();
    let pj = null;
    if (sub && r) { const pk = (r.pptk || []).find((p) => n(p.nama) === n(sub.pptk) || (p.asal && n(p.asal) === n(sub.pptk))); pj = pk && (r.pejabat || []).find((x) => n(x.bagian) === n(pk.bidang)); }
    const bpj = pj?.bpNama ? pj : (r?.pejabat || []).find((x) => /bendahara pengeluaran/i.test(String(x.bagian || '')) && x.bpNama);
    const pn = sub?.pptk ? pptkNama(sub.pptk) : '';
    const pg = pn ? pegFind(pn) : null;
    const pgk = (q) => (q ? [q.pangkat, q.golongan ? `(${q.golongan})` : ''].filter(Boolean).join(' ') : '');
    const paPeg = pj?.paNama ? pegFind(pj.paNama) : null;
    return { sub, kode,
      pa: pj?.paNama ? { nama: pj.paNama, nip: pj.paNip || paPeg?.nip || '', pg: pgk(paPeg), jab: pj.paJab || '' } : null,
      bp: bpj ? { nama: bpj.bpNama, nip: bpj.bpNip || '', jab: bpj.bpJab || '' } : null,
      pptk: pn ? { nama: fmtNama(pg?.nama || pn), nip: pg?.nip || '', pg: pgk(pg) } : null };
  };
  // isi pilihan sub kegiatan pada form (data DPA dimuat belakangan)
  const fillSubSel = (root, cur) => {
    const sel = $('select[name=subKode]', root); if (!sel) return;
    loadApp().then(() => {
      const all = S.app?.subkegiatan || [];
      let l = all.filter((x) => (x.belanja || []).some((b) => String(b.kode).startsWith(SPPD_KB)) || x.kode === cur);
      if (!l.length) l = all;
      sel.innerHTML = `<option value="">Sub Kegiatan: pilih</option>${l.map((x) => `<option value="${esc(x.kode)}" ${x.kode === cur ? 'selected' : ''}>${esc(x.kode)} — ${esc(String(x.nama || ''))}</option>`).join('')}`;
    }).catch(() => {});
  };
  // ---- cetak SPD (Surat Perjalanan Dinas) dan Kwitansi — mengikuti format berkas contoh dinas
  const spdKv = (l, v, w) => `<div class="kv" style="--lw:${w || 70}pt"><span>${l}</span><span>:</span><span>${v || ''}</span></div>`;
  const spdPjb = (o) => `<div class="pj"><span class="ln">${esc(o.nama || '[……………………………]')}</span>${o.pg !== undefined ? `<br>${esc(o.pg || 'Pangkat/Golongan')}` : ''}<br>NIP.${o.nip ? ' ' + esc(o.nip) : ''}</div>`;
  const spdInfo = (it) => {
    const m = it.m || {}, pg = pegFind(it.nama) || {};
    const out = pg.unit === 'Outsourcing';
    return { m, pg, out, hari: m.berangkat && m.kembali ? dayDiff(m.berangkat, m.kembali) + 1 : 0, tujuan: m.kotaTujuan || it.tujuan || '', tk: pg.nama ? tingkatOf(pg) : '' };
  };
  function spdHtml(it, kp) {
    const { m, pg, out, hari, tujuan, tk } = spdInfo(it);
    const sc = subCtx(it);
    const pa = sc.pa ? { nama: sc.pa.nama, nip: sc.pa.nip, pangkat: sc.pa.pg } : { nama: kp.nama, nip: kp.nip, pangkat: kp.pangkat };
    const pptk = sc.pptk || { nama: '', nip: '', pg: '' };
    const pkt = [pg.pangkat, pg.golongan ? `(${pg.golongan})` : ''].filter(Boolean).join(' ');
    const sub = (a, t) => `<div class="sub"><span>${a}</span><span>${t}</span></div>`;
    const row = (n, l, r) => `<tr><td>${n}</td><td>${l}</td><td>${r}</td></tr>`;
    // baris bertingkat (a./b./c.): sisi kiri dan kanan selaras per butir meskipun salah satu sisi turun baris
    const grp = (n, pairs) => pairs.map(([l, r], i) => `<tr class="${i === 0 ? 'g1' : i === pairs.length - 1 ? 'gl' : 'gm'}">${i === 0 ? `<td rowspan="${pairs.length}">${n}</td>` : ''}<td>${l}</td><td>${r}</td></tr>`).join('');
    const ro = (a, t) => `<div class="sub"><span>${a}</span><span>${t || ''}</span></div>`;
    const alat = m.tiket?.pergi?.maskapai || Number(m.tiket?.pergi?.harga) ? 'Pesawat udara' : (m.transportLaut ? 'Kapal laut' : 'Kendaraan darat / dinas');
    const kb = it.bku?.kodeBelanja || (SPPD_KB + (m.jenis === 'luar' ? '.00001' : '.00003'));
    const kode = sc.kode ? `${sc.kode}.${kb}` : (it.bku?.kodeBelanja || '');
    const blok = (no, tl, tr_) => `<tr><td>${no}</td><td>${tl}</td><td class="pr">${tr_}</td></tr>`;
    const dari = (head) => `${spdKv(head, '', 74)}${spdKv('Ke', '', 74)}${spdKv('Pada Tanggal', '', 74)}${spdKv('Kepala', '', 74)}<div class="gap"></div><div class="pj"><span class="ln">[…………………………]</span><br>NIP.</div>`;
    const tiba = (head) => `${spdKv(head, '', 56)}${spdKv('Ke', '', 56)}${spdKv('Pada Tanggal', '', 56)}${spdKv('Kepala', '', 56)}<div class="gap"></div><div class="pj"><span class="ln">[…………………………]</span><br>NIP.</div>`;
    const p1 = `${spKop()}
      <div class="hd">Lembar ke<br>Kode No<br>Nomor${it.sppdNo ? ' : ' + esc(it.sppdNo) : ''}</div>
      <div class="ttl">SURAT PERJALANAN DINAS (SPD)</div>
      <table class="spd-t"><colgroup><col style="width:4.3%"><col style="width:43.7%"><col style="width:52%"></colgroup>
      ${row('1.', 'Pejabat Pembuat Komitmen / PA / KPA', sc.pa?.jab ? esc(sc.pa.jab) : esc(kp.jabatan1 ? `${kp.jabatan1} ${kp.jabatan2 || ''}`.trim() : 'Kepala Dinas Lingkungan Hidup Kabupaten Bengkalis').replace(/\b(\w)(\w*)/g, (x, a, b) => a + b.toLowerCase()).replace(/\bDinas Lingkungan Hidup Kabupaten Bengkalis\b/i, 'Dinas Lingkungan Hidup Kabupaten Bengkalis'))}
      ${row('2.', 'Nama/NIP Pegawai yang melaksanakan<br>Perjalanan Dinas', `<b>${esc(it.nama)}</b>${pg.nip ? `<br>${out ? 'NIR' : 'NIP'}. ${esc(pg.nip)}` : ''}`)}
      ${grp('3.', [[sub('a.', 'Pangkat dan Golongan'), ro('a.', out ? '-' : esc(pkt))], [sub('b.', 'Jabatan dan Instansi'), ro('b.', [pg.jabatan, SATKER].filter(Boolean).map(esc).join('<br>'))], [sub('c.', 'Tingkat Biaya Perjalanan Dinas'), ro('c.', esc(tk))]])}
      ${row('4.', 'Maksud Perjalanan Dinas', `<div style="min-height:24pt">${esc(['Melaksanakan tugas dalam rangka', m.keperluan || it.maksud || '', (String(m.instansiTujuan || '').split(/\s*;\s*/).filter(Boolean).join(', ')) ? 'ke ' + String(m.instansiTujuan).split(/\s*;\s*/).filter(Boolean).join(', ') : (m.kotaTujuan || it.tujuan) ? 'ke ' + spTujuanFull(m.kotaTujuan || it.tujuan) : ''].filter(Boolean).join(' '))}</div>`)}
      ${row('5.', 'Alat Angkut yang dipergunakan', esc(alat))}
      ${grp('6.', [[sub('a.', 'Tempat Berangkat'), ro('a.', 'Bengkalis')], [sub('b.', 'Tempat Tujuan'), ro('b.', esc(tujuan))]])}
      ${grp('7.', [[sub('a.', 'Lamanya Perjalanan Dinas'), ro('a.', hari ? `${hari} (${TERB[hari] || hari}) hari` : '')], [sub('b.', 'Tanggal berangkat'), ro('b.', m.berangkat ? esc(TGL_PJG(m.berangkat)) : '')], [sub('c.', 'Tanggal harus kembali'), ro('c.', m.kembali ? esc(TGL_PJG(m.kembali)) : '')]])}
      <tr><td>8.</td><td>Pengikut : Nama</td><td class="p0"><div class="two"><span style="text-align:center">Tanggal Lahir</span><span style="text-align:center">Keterangan</span></div></td></tr>
      <tr class="pk"><td></td><td><div class="sub"><span>1.</span><span></span></div><div class="sub"><span>2.</span><span></span></div><div class="sub"><span>3.</span><span></span></div></td><td class="p0"><div class="two" style="height:100%"><span></span><span></span></div></td></tr>
      ${grp('9.', [['Pembebanan Anggaran', ''], [sub('a.', 'Instansi'), ro('a.', esc(SATKER))], [sub('b.', 'Kode Mata Anggaran Akun'), ro('b.', esc(kode))]])}
      ${row('10.', 'Keterangan lain-lain', '')}
      <tr><td colspan="3" class="sg"><div class="sgb">Dikeluarkan di Bengkalis<br>Tanggal ${esc(TGL_PJG(m.sptTgl || it.sptTgl))}<br><br>Pengguna Anggaran/Kuasa Pengguna Anggaran<div class="gap2"></div>${esc(pa.nama || '[Nama PA/KPA]')}<br>NIP. ${esc(pa.nip || '000000 000000 0 000')}</div></td></tr>
      </table>`;
    const p2 = `<table class="spd-t"><colgroup><col style="width:4.3%"><col style="width:43.7%"><col style="width:52%"></colgroup>
      <tr><td></td><td></td><td class="pr"><div style="display:flex"><span style="width:16pt">I.</span><div style="flex:1">${spdKv('Berangkat dari', 'Bengkalis', 78)}<div>(Tempat Kedudukan)</div>${spdKv('Ke', esc(tujuan), 78)}${spdKv('Pada Tanggal', m.berangkat ? esc(TGL_PJG(m.berangkat)) : '', 78)}<div style="margin-top:2pt">Pejabat Pelaksana Teknis Kegiatan</div><div class="gap"></div><div class="pj"><span class="ln">${esc(pptk.nama || '[…………………………]')}</span><br>${esc(pptk.pg || 'Pangkat/Golongan')}<br>NIP.${pptk.nip ? ' ' + esc(pptk.nip) : ' 000000 000000 0 000'}</div></div></div></td></tr>
      ${['II.', 'III.', 'IV.', 'V.'].map((n) => `<tr><td>${n}</td><td>${tiba('Tiba di')}</td><td class="pr">${dari('Berangkat dari')}</td></tr>`).join('')}
      <tr><td>VI.</td><td>${spdKv('Tiba di', 'Bengkalis', 56)}${spdKv('Ke', '', 56)}${spdKv('Pada Tanggal', m.kembali ? esc(TGL_PJG(m.kembali)) : '', 56)}<div style="margin-top:12pt">Pejabat Pembuat Komitmen/PA/KPA</div><div class="gap"></div>${spdPjb({ nama: pa.nama, pg: pa.pangkat || '', nip: pa.nip })}</td>
        <td class="pr"><div class="j">Telah diperiksa, dengan keterangan bahwa perjalanan tersebut diatas benar dilakukan atas perintahnya dan semata-mata untuk kepentingan jabatan dalam waktu yang sesingkat-singkatnya</div><div style="margin-top:4pt">Pejabat Pembuat Komitmen/PA/KPA</div><div class="gap"></div>${spdPjb({ nama: pa.nama, pg: pa.pangkat || '', nip: pa.nip })}</td></tr>
      <tr><td>VII.</td><td colspan="2">Catatan Lain-Lain<div style="height:8pt"></div></td></tr>
      <tr><td>VIII.</td><td colspan="2">PERHATIAN :<div class="j">PPK yang menerbitkan SPD, pegawai yang melakukan perjalanan dinas, para pejabat yang mengesahkan tanggal berangkat/tiba, serta Bendahara Pengeluaran bertanggung jawab berdasarkan peraturan-peraturan Keuangan Negara apabila negara menderita rugi akibat kesalahan, kelalaian, dan kealpaannya.</div></td></tr>
      </table>`;
    return `<div class="spd"><div class="spd-pg">${p1}</div><div class="spd-pg">${p2}</div></div>`;
  }
  function kwHtml(it, kp, bp, tgl) {
    const m = it.m || {}, pg = pegFind(it.nama) || {}, out = pg.unit === 'Outsourcing';
    const t = it.m ? sppdTotal(it.m) : null;
    const jml = it.m ? t.total : Number(it.nilai) || 0;
    const bayar = it.bku ? Number(it.nilai) || 0 : 0;
    const thn = String(m.berangkat || it.tglBku || it.sptTgl || '').slice(0, 4) || String(new Date().getFullYear());
    const tuj = m.kotaTujuan || it.tujuan || '';
    const insK = String(m.instansiTujuan || '').split(/\s*;\s*/).filter(Boolean).join(', ');
    const uraian = `Pembayaran biaya perjalanan dinas An. ${it.nama || ''} dalam rangka melaksanakan ${m.keperluan || it.maksud || ''}${insK ? ' ke ' + insK : ''}${tuj ? ' di ' + spTujuanFull(tuj) : ''}`.replace(/\s+/g, ' ').trim();
    const tb = window.LapBP?.terbilang ? `${window.LapBP.terbilang(Math.floor(jml))} Rupiah` : '';
    const rk = (v) => Math.round(Number(v) || 0).toLocaleString('id-ID');
    const rz = (v) => (Math.abs(Number(v) || 0) < 0.5 ? '-' : rk(v));
    const cell = (v) => `<td class="rp"><span>Rp.</span><span>${rz(v)}</span></td>`;
    const sama = bayar && Math.abs(bayar - jml) < 0.5;
    const line = (n, lbl, v, cls = 'c') => `<tr><td class="${cls}">${n}</td><td>${lbl}</td>${cell(sama ? v : 0)}${cell(v)}${cell(sama ? 0 : v)}</tr>`;
    const SP = '<tr class="sp"><td></td><td></td><td></td><td></td><td></td></tr>';
    const A = t ? [['Laut', m.transportLaut], ['Darat', m.transportDarat], ['Darat/Roro', 0], ['Udara', t.tiket], ['Taksi', m.transportTaksi]] : [['Laut', 0], ['Darat', 0], ['Darat/Roro', 0], ['Udara', 0], ['Taksi', 0]];
    const body = `${SP}<tr><td class="c">1.</td><td>Transportasi</td><td></td><td></td><td></td></tr>${A.map(([l, v]) => line('', '— ' + l, Number(v) || 0)).join('')}${SP}
      ${line('2.', 'Penginapan', t ? t.hotel : 0)}${SP}${line('3.', 'Uang Harian', t ? t.lumsum : 0)}${SP}${line('4.', 'Representasi', m.representasi || 0)}${SP}
      ${Number(m.kontribusi) ? `${line('5.', 'Kontribusi', m.kontribusi)}${SP}` : ''}`;
    const sc = subCtx(it);
    const pa = sc.pa ? { nama: sc.pa.nama, nip: sc.pa.nip, jab: sc.pa.jab } : { nama: kp.nama, nip: kp.nip, jab: '' };
    bp = sc.bp || bp;
    const pptk = sc.pptk || { nama: '', nip: '' };
    const R = (s = '', ab = '') => `<div class="r">${ab ? `<b class="ab">${ab}</b>` : ''}${s}</div>`;
    const kode = it.bku?.kodeBelanja ? (sc.kode ? sc.kode + '.' : '') + it.bku.kodeBelanja : (sc.kode || '……………………………….');
    const P = (l, tp, s, cls = '') => `<div class="a ${cls}" style="left:${l}pt;top:${tp}pt">${s}</div>`;
    const HG = (l, tp, s) => `<div class="a hg" style="left:${l}pt;top:${tp}pt"><i>:</i>${s}</div>`;
    const nm = (v) => (v ? `<b>${esc(v)}</b>` : '');
    const nipx = (lbl, v) => (v ? `${lbl}. ${esc(v)}` : '');
    const tglTxt = tgl ? TGL_PJG(tgl) : '';
    const kpa = /kuasa/i.test(pa.jab || sc.pa?.jab || '');
    const paLbl = kpa ? 'KUASA PENGGUNA ANGGARAN' : 'PENGGUNA ANGGARAN';
    const bpp = /pembantu/i.test(bp.jab || '');
    const blkA = [R(), R(), R(), R('PEMBAYARAN TAHUN DINAS', 'A.'), R(), R(`TAHUN ANGGARAN ${esc(thn)}`), R('KODE REKENING'), R(), R(esc(kode)), R(), R(), R()].join('');
    const blkB = [R(), R('SETUJU BAYAR', 'B.'), R(paLbl), R(), R(), R(), R(), R(), R(), R(nm(pa.nama)), R(nipx('NIP', pa.nip)), R()].join('');
    const blkC = [R(), R('LUNAS DIBAYAR', 'C.'), (tglTxt ? R(`PADA TGL. ${esc(tglTxt.toUpperCase())}`) : '<div class="r lt">PADA TGL.</div>'), R('BENDAHARA PENGELUARAN'), R(bpp ? 'PEMBANTU' : ''), R(), R(), R(), R(), R(), R(), R(nm(bp.nama)), R(nipx('NIP', bp.nip)), R(), R()].join('');
    const rr = (s = '') => `<div class="r">${s}</div>`;
    const fill = (m) => Array.from({ length: 19 }, (_, k) => rr(m[k] || '')).join('');
    const fl = fill({ 6: 'Mengetahui:', 7: 'Pejabat Pelaksana Teknis Kegiatan', 15: nm(pptk.nama), 16: nipx('NIP', pptk.nip) });
    const fr = fill({ 5: `Bengkalis, ${tglTxt ? esc(tglTxt) : '……………………………'}`, 6: 'Dihitung Oleh:', 7: bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran', 15: nm(bp.nama), 16: nipx('NIP', bp.nip) });
    return `<div class="kw">
      <div class="kw-top">
        ${P(362.1, 4.6, 'Kas No.')}${P(189.7, 24.4, 'KWITANSI', 'jd')}
        <div class="kw-l"><div class="blk">${blkA}</div><div class="blk">${blkB}</div><div class="blk">${blkC}</div></div>
        ${P(189.7, 56.3, 'SUDAH TERIMA DARI')}${HG(293.1, 56.3, paLbl)}
        ${P(189.7, 84.5, 'UANG SEBESAR')}${HG(293.1, 84.5, `Rp. ${rk(jml)}<br>(${esc(tb || 'terbilang')})`)}
        ${P(189.7, 122.5, 'YAITU')}${HG(293.1, 122.5, esc(uraian))}
        ${P(293.1, 216.4, 'Nomor')}${P(340.8, 216.4, `: ${esc(it.sppdNo || '')}`)}
        ${P(293.1, 226.3, 'Tanggal')}${P(340.8, 226.3, `: ${esc(it.sptTgl ? TGL_PJG(it.sptTgl) : '')}`)}
        ${P(268.4, 268.6, 'Yang Terima', 'yt')}${P(268.4, 329.6, nm(it.nama), 'yt')}${P(268.4, 339.0, nipx(out ? 'NIR' : 'NIP', pg.nip), 'yt')}
      </div>
      <div class="kw-h">PERHITUNGAN SPD RAMPUNG</div>
      <table class="kw-t"><colgroup><col style="width:23.5pt"><col style="width:160.8pt"><col style="width:115.5pt"><col style="width:104.4pt"><col style="width:105.4pt"></colgroup>
        <thead><tr class="h1"><th>No.</th><th>Uraian</th><th>Uang Muka</th><th>Jumlah Ditetapkan</th><th>Lebih (Kurang)</th></tr><tr class="nm"><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th></tr></thead>
        <tbody>${body}<tr class="jm"><td></td><td class="ct">JUMLAH</td><td class="rp"><span>Rp.</span><span>${rz(sama ? jml : 0)}</span></td><td class="rp"><span>Rp.</span><span>${rz(jml)}</span></td><td class="rp"><span>Rp.</span><span>${rz(sama ? 0 : jml)}</span></td></tr></tbody></table>
      <div class="kw-f"><div>${fl}</div><div>${fr}</div></div></div>`;
  }
  async function pageCetakSpdKw(kind) {
    const it = S.sppdPrintOne;
    if (!it) { location.hash = '#/sppd'; return; }
    await loadSpm();
    let kp = {};
    try { kp = (await loadRfk2()).master.kepala || {}; } catch { /* abaikan */ }
    try { await loadApp(); } catch { /* abaikan */ }
    const bpj = (S.app?.refs?.pejabat || []).find((x) => /bendahara pengeluaran/i.test(String(x.bagian || '')) && x.bpNama) || {};
    const bp = { nama: bpj.bpNama || '', nip: bpj.bpNip || '', jab: bpj.bpJab || '' };
    const judul = `${kind === 'spd' ? 'SPD' : 'Kwitansi'} — ${it.nama || ''}`;
    document.title = `${judul} · e-keuangan`;
    $('#app').innerHTML = `<div class="print-page">
      <div class="print-bar"><a class="btn btn-xs" href="#/sppd">${ic('back')} Kembali</a><b>${esc(judul)}</b><div class="grow"></div>
        ${kind === 'kw' ? `<label class="kw-tgl">Tanggal kwitansi <input type="date" class="input" id="kw-tgl" value="${esc(it.tglBku || '')}"><button type="button" class="btn btn-xs" id="kw-tgl0" title="Kosongkan tanggal">-</button></label>` : ''}
        <button class="btn primary btn-xs" data-act="do-print">${ic('print')} Cetak / Simpan PDF</button></div>
      <style id="page-style">@page { size: A4 portrait; margin: ${kind === 'spd' ? '10mm 13mm 10mm' : '15mm 15mm 10mm'}; }</style>
      <div class="paper portrait A4 ${kind === 'spd' ? 'spd-paper' : 'kw-paper'}">${kind === 'spd' ? spdHtml(it, kp) : kwHtml(it, kp, bp, it.tglBku || '')}</div></div>`;
    if (kind === 'kw') {
      const upd = () => { $('.kw-paper').innerHTML = kwHtml(it, kp, bp, $('#kw-tgl').value); };
      $('#kw-tgl').addEventListener('input', upd);
      $('#kw-tgl0').addEventListener('click', () => { $('#kw-tgl').value = ''; upd(); });
    }
  }
  async function pageCetakSppd(kind, params) {
    if (kind === 'spd' || kind === 'kw') return pageCetakSpdKw(kind);
    const it = S.sppdPrint;
    if (!it || !['nd', 'spt', 'sppd'].includes(kind)) { location.hash = '#/sppd'; return; }
    await loadSpm();
    let kp = {};
    try { kp = (await loadRfk2()).master.kepala || {}; } catch { /* abaikan */ }
    const paper = 'A4';
    const judul = `${kind === 'nd' ? 'Nota Dinas' : kind === 'spt' ? 'Surat Tugas (SPT)' : 'Surat Perjalanan Dinas (SPD)'} — ${it.sptNo || it.first.nama}`;
    document.title = `${judul} · e-keuangan`;
    $('#app').innerHTML = `<div class="print-page">
      <div class="print-bar"><a class="btn" href="#/sppd">${ic('back')} Kembali</a><b>${esc(judul)}</b><div class="grow"></div>
        <input type="hidden" id="pp-paper" value="A4">
        <button class="btn primary" data-act="do-print">${ic('print')} Cetak / Simpan PDF</button></div>
      <style id="page-style">@page { size: ${paper === 'F4' ? '215mm 330mm' : 'A4'} portrait; margin: 12.4mm 24.3mm 12mm; }</style>
      <div class="paper portrait ${paper} sp-doc">${kind !== 'sppd' ? spDocHtml(kind, it, kp) : it.members.map((y) => `<div class="sp-pb">${spDocHtml('sppd', it, kp, y)}</div>`).join('')}</div></div>`;
    $('#pp-paper').addEventListener('change', (e) => { location.hash = `#/cetak-sppd/${kind}?kertas=${e.target.value}`; });
  }
  async function sppdAct(act, a, tr) {
    const it = tr?.dataset.idx !== undefined ? S.sppdItems?.[Number(tr.dataset.idx)] : null;
    const base = '/api/penatausahaan';
    if (act === 'sp-tab' && a.dataset.tab === 'lap') { location.hash = '#/sppd-lap'; return; }
    if (act === 'sp-tab') { S.sppdTab = a.dataset.tab; S.sppdQ = ''; spKeep(); return render(); }
    if (act === 'sp-kind') { S.spmKind = a.dataset.kind; S.sppdQ = ''; spKeep(); return render(); }
    const gr = tr?.dataset.gi !== undefined ? S.sptGroups?.[Number(tr.dataset.gi)] : null;
    if ((act === 'sppd-spd' || act === 'sppd-kw') && it) { S.sppdPrintOne = it; location.hash = '#/cetak-sppd/' + (act === 'sppd-spd' ? 'spd' : 'kw'); return; }
    if (act === 'sp-print-nd' && gr) { S.sppdPrint = gr; location.hash = '#/cetak-sppd/nd'; return; }
    if (['spt-tinjau', 'spt-ok', 'spt-no', 'spt-reset'].includes(act) && gr) {
      const ids = new Set(gr.members.filter((y) => y.m).map((y) => String(y.m.id)));
      const rs = (await spvLoad()).filter((y) => ids.has(String(y.id))).map((y) => ({ ...y, sptNo: gr.sptNo || '(tanpa nomor)' }));
      const vg = spvGroups(rs)[0];
      if (!vg) return toast('Data SPD untuk SPT ini belum ada.', true);
      if (!gr.sptNo) vg.sptNo = '';
      const redraw = () => { render(); };
      if (act === 'spt-tinjau') return spvTinjau(vg);
      return spvAksi(vg, act === 'spt-ok' ? 'Disetujui' : act === 'spt-no' ? 'Ditolak' : 'Menunggu', redraw);
    }
    if (act === 'sp-print-spt' && gr) { S.sppdPrint = gr; location.hash = '#/cetak-sppd/spt'; return; }
    if (act === 'sp-print-sppd' && gr) { S.sppdPrint = gr; location.hash = '#/cetak-sppd/sppd'; return; }
    if (act === 'spt-pull') {
      const todo = S.sppdTarik || [];
      if (!todo.length) return toast('Semua transaksi perjalanan dinas BKU pada periode ini sudah punya data SPD.');
      if (!confirm(`Tarik ${todo.length} transaksi perjalanan dinas dari BKU menjadi data SPD/SPT? Nama, tujuan, dan maksud diambil dari uraian BKU; lengkapi tanggal dan nomor SPT lewat tombol Ubah.`)) return;
      a.disabled = true; let ok = 0;
      try { for (const x of todo) { await sppdEnsure(x); ok++; } } catch (err) { toast(`Berhenti setelah ${ok} data: ${err.message}`, true); }
      return spDone(`${ok} data ditarik dari BKU.`);
    }
    const bkuEdit = async (line) => {
      if (!line) return toast('Belum ada transaksi BKU untuk data ini. Gunakan tombol "Belum di BKU · Tambahkan" pada tab SPD.', true);
      await loadApp(); ibkuForm(line, () => { spDirty(); render(); });
    };
    if (act === 'sppd-bkuedit') return bkuEdit(it?.bku);
    if (act === 'sp-bku' && gr) {
      const mi = Number(a.dataset.mi);
      return bkuEdit(mi >= 0 ? gr.members[mi]?.bku : (gr.first?.bku || gr.members.find((y) => y.bku)?.bku));
    }
    if (act === 'sppd-tobku' && it?.m) {
      await loadApp();
      const d = S.app, mm = it.m;
      const today = new Date().toISOString().slice(0, 10);
      const subs = d.subkegiatan.filter((x) => (x.belanja || []).some((b) => String(b.kode).startsWith(SPPD_KB)));
      const kb0 = SPPD_KB + (mm.jenis === 'luar' ? '.00001' : '.00003');
      const rekOpts = (sk, sel) => `<option value="">—</option>${(d.subkegiatan.find((x) => x.kode === sk)?.belanja || []).filter((b) => String(b.kode).startsWith(SPPD_KB)).map((b) => `<option value="${esc(b.kode)}" ${b.kode === sel ? 'selected' : ''}>${esc(b.kode)} — ${esc((b.nama || '').slice(0, 80))}</option>`).join('')}`;
      const uraian = `Pembayaran biaya perjalanan dinas An. ${mm.namaPegawai || ''} dalam rangka ${mm.keperluan || ''}${mm.kotaTujuan ? ' Kecamatan ' + mm.kotaTujuan : ''}${mm.sppdNo ? ' dasar SPD Nomor : ' + mm.sppdNo : ''}`.replace(/\s+/g, ' ').trim();
      const total = sppdTotal(mm).total;
      const pen0 = esc(myBagian() || (S.buku && !['BP', 'ALL'].includes(S.buku) ? S.buku : BP_NAME));
      const html = `<div class="grid2 ibku-form">
        <div class="field c3"><label>Nomor BKU</label><input class="input" name="noBku" value="${esc(mm.noBku || '')}" autofocus></div>
        <div class="field c3"><label>LS atau UP/GU/TU</label><select class="input" name="jenisDana">${IBKU_JENIS.map((j) => `<option ${j === 'UP/GU' ? 'selected' : ''}>${j}</option>`).join('')}</select></div>
        <div class="field c3"><label>Tanggal</label><input class="input" type="date" name="tanggal" value="${esc(mm.kembali || today)}" required></div>
        <div class="field c3"><label>Kategori transaksi</label><select class="input" name="kategori">${['Transaksi Belanja', 'Transaksi Tunai', 'Transaksi Non Tunai'].map((k) => `<option>${k}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:1/-1"><label>Kode DPA (sub kegiatan)</label><select class="input" name="kodeDpa"><option value="">—</option>${subs.map((x) => `<option value="${esc(x.kode)}">${esc(x.kode)} — ${esc(x.nama)}</option>`).join('')}</select></div>
        <div class="field c6"><label>Kode belanja</label><select class="input" name="kodeBelanja">${rekOpts('', '')}</select></div>
        <div class="field c3"><label>Jumlah (Rp)</label><input class="input" name="jumlah" inputmode="numeric" style="text-align:right" value="${rp(total || 0)}"></div>
        <div class="field c3"><label>Pencatatan oleh</label><input class="input" name="pencatat" value="${pen0}" readonly title="Otomatis sesuai sub kegiatan"></div>
        <div class="field" style="grid-column:1/-1"><label>Uraian</label><textarea class="input" name="uraian" rows="2" required>${esc(uraian)}</textarea></div></div>`;
      const bgx = modal('Tambah ke BKU', html, async (fd) => {
        const body = Object.fromEntries(fd.entries());
        body.mk = 'K'; body.jumlah = Math.round(parseNum(body.jumlah)); body.rekanan = mm.namaPegawai || ''; body.sppdId = mm.id;
        if (!body.kodeDpa || !body.kodeBelanja) throw new Error('Pilih Kode DPA dan Kode belanja.');
        if (!(body.jumlah >= 0)) body.jumlah = 0;
        const r = await api(`${base}/ibku`, { method: 'POST', body });
        const no = r.rows?.[0]?.noBku || body.noBku;
        await api(`${base}/sppd/${encodeURIComponent(mm.id)}`, { method: 'PUT', body: { jenis: mm.jenis, noBku: no, namaPegawai: mm.namaPegawai, keperluan: mm.keperluan, instansiTujuan: mm.instansiTujuan, kotaTujuan: mm.kotaTujuan, sptNo: mm.sptNo, sptTgl: mm.sptTgl, sppdNo: mm.sppdNo, berangkat: mm.berangkat, kembali: mm.kembali,
          uangHarian: mm.uangHarian, bayar30: mm.bayar30, transportDarat: mm.transportDarat, transportLaut: mm.transportLaut, transportTaksi: mm.transportTaksi, kontribusi: mm.kontribusi, representasi: mm.representasi, hotel: mm.hotel || {}, tiket: mm.tiket || { pergi: {}, pulang: {} } } });
        S.app = null; spDone(`Ditambahkan ke BKU dengan nomor ${no}.`);
      });
      const f = $('form', bgx); f.classList.add('wide');
      f.kodeDpa.addEventListener('change', () => { f.kodeBelanja.innerHTML = rekOpts(f.kodeDpa.value, kb0); if (!myBagian()) f.pencatat.value = subCtx({ bku: { kodeDpa: f.kodeDpa.value } }).bp?.nama || pen0; });
      if (subs.length === 1) { f.kodeDpa.value = subs[0].kode; f.kodeDpa.dispatchEvent(new Event('change')); }
      return;
    }
    if (act === 'spt-add') return sptForm(null);
    if (act === 'spt-edit' && gr) return sptForm(gr);
    if (act === 'spt-del' && gr) {
      const ms = gr.members.filter((y) => y.m);
      if (!ms.length) return toast('SPT ini belum tersimpan sebagai data SPD (berasal dari BKU), tidak ada yang dihapus.', true);
      if (!confirm(`Hapus SPT ${gr.sptNo || '(tanpa nomor)'} beserta data SPD ${ms.length} pegawai (${ms.map((y) => y.nama).join(', ')})? Tindakan ini tidak dapat dibatalkan; transaksi BKU tidak ikut terhapus.`)) return;
      for (const y of ms) await api(`${base}/sppd/${encodeURIComponent(y.m.id)}`, { method: 'DELETE' });
      return spDone('SPT dan data SPD terkait dihapus.');
    }
    if (act === 'sp-m-add' || act === 'sp-m-edit') return spMasterForm(S.spmKind || 'pegawai', act === 'sp-m-edit' ? (S.spm[S.spmKind || 'pegawai'] || []).find((r) => String(r.id) === tr.dataset.mid) : null);
    if (act === 'sp-m-del') { if (!confirm('Hapus data master ini? Tindakan ini tidak dapat dibatalkan.')) return; await api(`${base}/sppd-master/${S.spmKind || 'pegawai'}/${encodeURIComponent(tr.dataset.mid)}`, { method: 'DELETE' }); return spDone('Data dihapus.'); }
  }
  function sptForm(g) {
    const edit = !!g; const f = g?.first || {}; const m = f.m || {};
    const jns = m.jenis || (f.jns === 'biasa' ? 'luar' : 'dalam');
    const spm = S.spm || { pegawai: [], tujuan: [] };
    const tuj = [...new Set([...spm.tujuan.map((r) => r.nama)])];
    const names = g ? g.members.map((y) => (pegFind(y.nama) || {}).nama || y.nama) : [''];
    const pegOpts = (v) => { v = fmtNama(v); const L = spm.pegawai.map((r) => fmtNama(r.nama)); if (v && !L.includes(v)) L.unshift(v); return `<option value="">— pilih pegawai —</option>${L.map((n) => `<option ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}`; };
    const pegRow = (v) => `<div class="peg-row"><span class="peg-grip" data-peg-grip title="Tarik untuk mengubah urutan" aria-label="Geser urutan"><svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l4-4 4 4M3 12l4 4 4-4"/></svg></span><select class="input" name="peg">${pegOpts(v)}</select><button type="button" class="icon-btn" data-peg-del title="Hapus pegawai">${ic('x')}</button></div>`;
    const dasarRow = (v) => `<div class="peg-row"><textarea class="input dasar-ta" name="dasar" rows="1" placeholder="Dasar SPT (peraturan / surat / nota dinas)" style="text-align:left;padding:10px 14px;line-height:1.5;min-height:0;height:auto;resize:vertical;overflow:hidden">${esc(v)}</textarea><button type="button" class="icon-btn" data-peg-del title="Hapus dasar">${ic('x')}</button></div>`;
    const dasar0 = (m.laporan?.dasar || []);
    const tuj0L = splitTuj(m.kotaTujuan || f.tujuan || ''); const tujL = [...tuj]; tuj0L.forEach((t) => { if (!tujL.includes(t)) tujL.unshift(t); });
    const tujOpts = (v) => `<option value="">Tujuan (boleh lebih dari satu)</option>${tujL.map((n) => `<option ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}`;
    const tujRow = (v) => `<div class="peg-row"><select class="input" name="tujuan">${tujOpts(v)}</select><button type="button" class="icon-btn" data-peg-del title="Hapus tujuan">${ic('x')}</button></div>`;
    const insL = String(m.instansiTujuan || '').split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean);
    const insRow = (v) => `<div class="peg-row"><input class="input" name="instansi" placeholder="Lembaga / Instansi (Visum)" aria-label="Lembaga / Instansi (Visum)" value="${esc(v)}"><button type="button" class="icon-btn" data-peg-del title="Hapus lembaga">${ic('x')}</button></div>`;
    const ttd0 = String(m.laporan?.ttdSpt || '');
    const ttdL = spm.ttd || [];
    const ttdN = String(m.laporan?.ttdNd || '');
    const subCur = String(m.laporan?.subKode || (g?.members || []).map((y) => y.bku?.kodeDpa).find(Boolean) || '');
    const ttdOpt = (sel, kosong) => `<option value="">${kosong}</option>${ttdL.map((r) => `<option value="${r.id}" ${String(r.id) === sel ? 'selected' : ''}>${esc(r.nama)}${r.jabatan2 || r.jabatan1 ? ' — ' + esc(r.jabatan2 || r.jabatan1) : ''}</option>`).join('')}`;
    const html = `<div class="grid2 sppd-form">
      <div class="field" style="grid-column:1/-1"><select class="input" name="jenis" aria-label="Jenis"><option value="dalam" ${jns !== 'luar' ? 'selected' : ''}>Jenis: Perjalanan dinas dalam daerah</option><option value="luar" ${jns === 'luar' ? 'selected' : ''}>Jenis: Perjalanan dinas luar daerah</option></select></div>
      <div class="field" style="grid-column:1/-1"><select class="input" name="subKode" aria-label="Sub Kegiatan"><option value="">Sub Kegiatan: pilih</option>${subCur ? `<option value="${esc(subCur)}" selected>${esc(subCur)}</option>` : ''}</select></div>
      <h3 class="sp-h">Nota Dinas</h3>
      <div class="field" style="grid-column:span 3"><input class="input" name="notaNo" placeholder="Nomor Nota Dinas" aria-label="Nomor Nota Dinas" value="${esc(m.laporan?.notaNo || '')}"></div>
      <div class="field dtw" style="grid-column:span 3"><input class="input" type="date" name="notaTgl" aria-label="Tgl. Nota Dinas" value="${esc(m.laporan?.notaTgl || '')}"><span class="ph">Tgl. Nota Dinas</span></div>
      <div class="field" style="grid-column:span 4"><select class="input" name="ttdNd" aria-label="Pejabat Penandatangan Nota Dinas">${ttdOpt(ttdN, 'Penandatangan Nota Dinas: pilih')}</select></div>
      <div class="field" style="grid-column:span 2"><select class="input" name="ttdJenis" aria-label="Jenis tanda tangan Nota Dinas"><option value="basah" ${m.laporan?.ttdJenis !== 'tte' ? 'selected' : ''}>TTD Basah</option><option value="tte" ${m.laporan?.ttdJenis === 'tte' ? 'selected' : ''}>TTE</option></select></div>
      <h3 class="sp-h">SPT</h3>
      <div class="field" style="grid-column:span 3"><input class="input" name="sptNo" placeholder="Nomor SPT" aria-label="Nomor SPT" value="${esc(g?.sptNo || '')}"></div>
      <div class="field dtw" style="grid-column:span 3"><input class="input" type="date" name="sptTgl" aria-label="Tgl. SPT" value="${esc(g?.sptTgl || '')}"><span class="ph">Tgl. SPT</span></div>
      <div class="field" style="grid-column:span 4"><select class="input" name="ttdSpt" aria-label="Pejabat Penandatangan SPT">${ttdOpt(ttd0, 'Penandatangan SPT: Kepala Dinas (bawaan)')}</select></div>
      <div class="field" style="grid-column:span 2"><select class="input" name="ttdJenisSpt" aria-label="Jenis tanda tangan SPT"><option value="basah" ${m.laporan?.ttdJenisSpt !== 'tte' ? 'selected' : ''}>TTD Basah</option><option value="tte" ${m.laporan?.ttdJenisSpt === 'tte' ? 'selected' : ''}>TTE</option></select></div>
      <h3 class="sp-h">Dasar SPT</h3>
      <div id="dasar-list" style="grid-column:1/-1">${(dasar0.length ? dasar0 : ['']).map(dasarRow).join('')}</div>
      <div style="grid-column:1/-1"><button type="button" class="btn btn-xs" id="dasar-add">${ic('plus')} Tambah dasar</button></div>
      <div class="field" style="grid-column:1/-1"><textarea class="input" name="keperluan" rows="1" placeholder="Maksud / Keperluan" aria-label="Maksud / Keperluan" style="text-align:left;padding:10px 14px;line-height:1.5;min-height:0;height:auto;resize:vertical;overflow:hidden">${esc(m.keperluan || f.maksud || '')}</textarea></div>
      <h3 class="sp-h">Pelaksanaan</h3>
      <div class="field dtw" style="grid-column:span 6"><input class="input" type="date" name="berangkat" aria-label="Tgl. Berangkat" value="${esc(m.berangkat || '')}"><span class="ph">Tgl. Berangkat</span></div>
      <div class="field dtw" style="grid-column:span 6"><input class="input" type="date" name="kembali" aria-label="Tgl. Kembali" value="${esc(m.kembali || '')}"><span class="ph">Tgl. Kembali</span></div>
      <div class="field" style="grid-column:span 6"><div id="tuj-list">${(tuj0L.length ? tuj0L : ['']).map(tujRow).join('')}</div><div><button type="button" class="btn btn-xs" id="tuj-add">${ic('plus')} Tambah tujuan</button></div></div>
      <div class="field" style="grid-column:span 6"><div id="ins-list">${(insL.length ? insL : ['']).map(insRow).join('')}</div><div><button type="button" class="btn btn-xs" id="ins-add">${ic('plus')} Tambah lembaga / instansi</button></div></div>
      <h3 class="sp-h">Pegawai yang ditugaskan</h3>
      <div id="peg-list" style="grid-column:1/-1">${names.map(pegRow).join('')}</div>
      <div style="grid-column:1/-1"><button type="button" class="btn btn-xs" id="peg-add">${ic('plus')} Tambah pegawai</button></div></div>`;
    const bg = modal(edit ? 'Edit SPT' : 'Tambah SPT', html, async (fd) => {
      const names2 = [...new Set(fd.getAll('peg').map((v) => fmtNama(v)).filter(Boolean))];
      if (!names2.length) throw new Error('Isi minimal satu nama pegawai.');
      const sv = (k) => String(fd.get(k) || '');
      const common = { sptNo: sv('sptNo'), sptTgl: sv('sptTgl'), keperluan: sv('keperluan'), kotaTujuan: [...new Set(fd.getAll('tujuan').map((v) => String(v).trim()).filter(Boolean))].join(', '), instansiTujuan: [...new Set(fd.getAll('instansi').map((v) => String(v).trim()).filter(Boolean))].join('; '), berangkat: sv('berangkat'), kembali: sv('kembali') };
      const full = (mm) => ({ jenis: mm.jenis, noBku: mm.noBku, namaPegawai: mm.namaPegawai, keperluan: mm.keperluan, instansiTujuan: mm.instansiTujuan, kotaTujuan: mm.kotaTujuan, sptNo: mm.sptNo, sptTgl: mm.sptTgl, sppdNo: mm.sppdNo, berangkat: mm.berangkat, kembali: mm.kembali,
        uangHarian: mm.uangHarian, bayar30: mm.bayar30, transportDarat: mm.transportDarat, transportLaut: mm.transportLaut, transportTaksi: mm.transportTaksi, kontribusi: mm.kontribusi, representasi: mm.representasi, hotel: mm.hotel || {}, tiket: mm.tiket || { pergi: {}, pulang: {} } });
      const empty = { uangHarian: 0, bayar30: false, transportDarat: 0, transportLaut: 0, transportTaksi: 0, kontribusi: 0, representasi: 0, hotel: {}, tiket: { pergi: {}, pulang: {} } };
      const exist = g ? g.members : [];
      const dasar = fd.getAll('dasar').map((v) => String(v).trim()).filter(Boolean);
      for (const [pi, n] of names2.entries()) {
        const mem = exist.find((y) => y.nama === n) || exist.find((y) => nmKey(y.nama) === nmKey(n));
        const sd = stdBiaya(n, common.kotaTujuan, common.berangkat, common.kembali);
        const kosongB = (mm) => !mm || !(Number(mm.uangHarian) || Number(mm.transportDarat) || Number(mm.transportLaut) || Number(mm.transportTaksi) || Number(mm.kontribusi) || Number(mm.representasi) || Number(mm.hotel?.perMalam) || Number(mm.tiket?.pergi?.harga) || Number(mm.tiket?.pulang?.harga));
        const stdF = (mm) => (sd && kosongB(mm) ? { uangHarian: sd.uangHarian, representasi: sd.representasi, transportDarat: sd.transportDarat, transportTaksi: sd.transportTaksi, hotel: { ...(mm?.hotel || {}), ...sd.hotel, menginap: n }, tiket: sd.tiket || mm?.tiket || { pergi: {}, pulang: {} } } : {});
        let id = mem?.m?.id;
        if (id) await api(`/api/penatausahaan/sppd/${encodeURIComponent(id)}`, { method: 'PUT', body: { ...full(mem.m), ...stdF(mem.m), ...common, namaPegawai: n } });
        else id = (await api('/api/penatausahaan/sppd', { method: 'POST', body: { ...empty, ...stdF(null), jenis: mem ? (mem.jns === 'biasa' ? 'luar' : 'dalam') : sv('jenis'), noBku: mem?.noBku || '', sppdNo: mem?.sppdNo || '', namaPegawai: n, ...common } })).id;
        await api(`/api/penatausahaan/sppd/${encodeURIComponent(id)}/laporan`, { method: 'PUT', body: { ...(mem?.m?.laporan || {}), dasar, notaNo: sv('notaNo'), notaTgl: sv('notaTgl'), ttdSpt: sv('ttdSpt'), ttdNd: sv('ttdNd'), subKode: sv('subKode'), ttdJenis: sv('ttdJenis') === 'tte' ? 'tte' : 'basah', ttdJenisSpt: sv('ttdJenisSpt') === 'tte' ? 'tte' : 'basah', pegUrut: pi + 1 } });
      }
      for (const mem of exist) if (!names2.some((n) => n === mem.nama || nmKey(n) === nmKey(mem.nama)) && mem.m) await api(`/api/penatausahaan/sppd/${encodeURIComponent(mem.m.id)}`, { method: 'PUT', body: { ...full(mem.m), sptNo: '', sptTgl: '' } });
      spDone(edit ? 'SPT diperbarui.' : 'SPT ditambahkan.');
    });
    const f2 = $('form', bg); f2.classList.add('wide'); fillSubSel(bg, subCur);
    const lst = $('#peg-list', bg);
    $('#peg-add', bg).addEventListener('click', () => { lst.insertAdjacentHTML('beforeend', pegRow('')); lst.lastElementChild.querySelector('select').focus(); });
    const delRow = (e) => { const d = e.target.closest('[data-peg-del]'); if (d) { const l = d.closest('.peg-row').parentNode; if (l.children.length > 1) d.closest('.peg-row').remove(); else d.closest('.peg-row').querySelector('input,select,textarea').value = ''; } };
    const kep = bg.querySelector('textarea[name=keperluan]'); if (kep) { const fit = () => { kep.style.height = 'auto'; kep.style.height = kep.scrollHeight + 2 + 'px'; }; kep.addEventListener('input', fit); setTimeout(fit, 30); }
    bg.querySelectorAll('.dtw input').forEach((i) => { const t = () => i.parentNode.classList.toggle('has', !!i.value); i.addEventListener('input', t); i.addEventListener('change', t); t(); });
    const il = $('#ins-list', bg); $('#ins-add', bg).addEventListener('click', () => { il.insertAdjacentHTML('beforeend', insRow('')); il.lastElementChild.querySelector('input').focus(); });
    const tl = $('#tuj-list', bg); $('#tuj-add', bg).addEventListener('click', () => { tl.insertAdjacentHTML('beforeend', tujRow('')); tl.lastElementChild.querySelector('select').focus(); }); tl.addEventListener('click', delRow); il.addEventListener('click', delRow);
    lst.addEventListener('click', delRow);
    lst.addEventListener('pointerdown', (e) => {
      const g = e.target.closest('[data-peg-grip]'); if (!g || (e.button && e.button !== 0)) return;
      e.preventDefault(); const row = g.closest('.peg-row'); row.classList.add('dragging');
      const mv = (ev) => {
        const y = ev.clientY; const rows = [...lst.children];
        const first = rows[0].getBoundingClientRect(), last = rows[rows.length - 1].getBoundingClientRect();
        if (y < first.top + first.height / 2 && rows[0] !== row) { lst.insertBefore(row, rows[0]); return; }
        if (y > last.top + last.height / 2 && rows[rows.length - 1] !== row) { lst.appendChild(row); return; }
        for (const r of rows) { if (r === row) continue; const bb = r.getBoundingClientRect(); if (y >= bb.top && y <= bb.bottom) { const idx = rows.indexOf(r), me = rows.indexOf(row); if (me < idx && y > bb.top + bb.height / 2) lst.insertBefore(row, r.nextSibling); else if (me > idx && y < bb.top + bb.height / 2) lst.insertBefore(row, r); break; } }
      };
      const up = () => { row.classList.remove('dragging'); document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    });
    const dl = $('#dasar-list', bg); dl.addEventListener('click', delRow);
    const fitTa = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
    dl.addEventListener('input', (e) => { if (e.target.matches('textarea')) fitTa(e.target); });
    setTimeout(() => dl.querySelectorAll('textarea').forEach(fitTa), 30);
    $('#dasar-add', bg).addEventListener('click', () => { dl.insertAdjacentHTML('beforeend', dasarRow('')); dl.lastElementChild.querySelector('textarea').focus(); });
  }
  function spMasterForm(kind, r) {
    const edit = !!r;
    const t = (n, lbl, c = 1) => `<div class="field" style="grid-column:span ${c}"><label>${lbl}</label><input class="input" name="${n}" value="${esc(r?.[n] ?? '')}"></div>`;
    const m = (n, lbl, c = 1) => `<div class="field" style="grid-column:span ${c}"><label>${lbl}</label><input class="input" name="${n}" inputmode="numeric" style="text-align:right" value="${r?.[n] ? rp(r[n]) : ''}"></div>`;
    const jn = `<div class="field"><label>Jenis</label><select class="input" name="jenis"><option value="dalam" ${r?.jenis !== 'luar' ? 'selected' : ''}>Dalam daerah</option><option value="luar" ${r?.jenis === 'luar' ? 'selected' : ''}>Luar daerah</option></select></div>`;
    const ST = ['ASN', 'PPPK', 'PPPK PW', 'Outsourcing'];
    const st0 = ST.includes(r?.unit) ? r.unit : 'ASN';
    const out0 = st0 === 'Outsourcing';
    const sp = (n, lbl, c, extra = '') => `<div class="field" style="grid-column:span ${c}"><label${n === 'nip' ? ' id="lbl-nip"' : ''}>${lbl}</label><input class="input" name="${n}" value="${esc(r?.[n] ?? '')}" ${extra}></div>`;
    const html = { pegawai: `<div class="grid2 sppd-form peg-form"><div class="field" style="grid-column:span 3"><label>No.</label><input class="input" name="urut" inputmode="numeric" value="${esc(r?.urut || '')}" placeholder="otomatis"></div>${sp('nama', 'Nama', 9)}
      <div class="field" style="grid-column:span 5"><label>Status</label><select class="input" name="status">${ST.map((o) => `<option ${o === st0 ? 'selected' : ''}>${o}</option>`).join('')}</select></div>${sp('nip', out0 ? 'NIR' : 'NIP', 7)}
      ${sp('pangkat', 'Pangkat', 7, out0 ? 'disabled' : '')}${sp('golongan', 'Golongan', 5, out0 ? 'disabled' : '')}
      ${sp('jabatan', 'Jabatan', 12)}</div>`,
      tujuan: `<div class="form-grid" style="grid-template-columns:1fr 1fr">${t('nama', 'Nama tujuan', 2)}${jn}${t('provinsi', 'Provinsi')}</div>`,
      ttd: `<div class="grid2 sppd-form"><div class="field" style="grid-column:span 3"><label>No.</label><input class="input" name="urut" inputmode="numeric" value="${esc(r?.urut || '')}" placeholder="otomatis"></div>${sp('nama', 'Nama', 9)}${sp('nip', 'NIP', 5)}${sp('pangkat', 'Pangkat / Golongan', 7)}${sp('jabatan1', 'Jabatan baris 1 (mis. a.n. KEPALA DINAS LINGKUNGAN HIDUP)', 12)}${sp('jabatan2', 'Jabatan baris 2 (mis. SEKRETARIS)', 12)}</div>`,
      }[kind] || (() => { const bk = BIAYA_K.find((b) => b[0] === kind); return `<div class="form-grid" style="grid-template-columns:1fr 1fr">${t('tujuan', bk[2], 2)}${jn}${t('tingkat', bk[3])}${m('nilai', bk[4], 2)}</div>`; })();
    const ttl = { pegawai: 'Pegawai', tujuan: 'Tujuan Perjalanan', ttd: 'Penandatangan' }[kind] || BIAYA_K.find((b) => b[0] === kind)[1];
    const bgm = modal(`${edit ? 'Ubah' : 'Tambah'} ${ttl}`, html, async (fd) => {
      const body = Object.fromEntries(fd.entries());
      if (kind === 'pegawai') { body.nama = fmtNama(body.nama); const out = body.status === 'Outsourcing'; body.unit = body.status; if (out) { body.pangkat = ''; body.golongan = ''; } delete body.status; }
      if ('nilai' in body) body.nilai = parseNum(body.nilai);
      if ('urut' in body) body.urut = parseNum(body.urut) || 0;
      await api(`/api/penatausahaan/sppd-master/${kind}${edit ? '/' + r.id : ''}`, { method: edit ? 'PUT' : 'POST', body });
      spDone('Data disimpan.');
    });
    if (edit) {
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'btn'; del.textContent = 'Hapus'; del.style.cssText = 'color:#dc2626;border-color:#f8c7c8;height:32px;min-height:32px;font-size:14px;font-weight:600;border-radius:10px';
      $('button[type=submit]', bgm).after(del);
      del.addEventListener('click', async () => {
        if (!confirm('Hapus data master ini? Tindakan ini tidak dapat dibatalkan.')) return;
        try { await api(`/api/penatausahaan/sppd-master/${kind}/${encodeURIComponent(r.id)}`, { method: 'DELETE' }); bgm.remove(); spDone('Data dihapus.'); } catch (err) { toast(err.message, true); }
      });
    }
    if (kind === 'pegawai') {
      const f3 = $('form', bgm);
      f3.status.addEventListener('change', () => { const o = f3.status.value === 'Outsourcing'; $('#lbl-nip', bgm).textContent = o ? 'NIR' : 'NIP'; f3.pangkat.disabled = o; f3.golongan.disabled = o; });
    }
  }
  function sppdForm(x, fromList) {
    const rp = (v) => Math.round(Number(v) || 0).toLocaleString('id-ID');
    const edit = !!x?.id; const v = (k, def = '') => esc(x?.[k] ?? def);
    const h = (k) => esc(x?.hotel?.[k] ?? ''); const t = (w, k) => esc(x?.tiket?.[w]?.[k] ?? '');
    const fld = (label, name, extra = '', c = 3, rpf = false) => `<div class="field" style="grid-column:span ${c}"><label>${label}</label><input class="input${rpf ? ' rp-in' : ''}" name="${name}" ${rpf ? 'inputmode="numeric" style="text-align:right" ' : ''}${extra}></div>`;
    const rpv = (val) => (Number(String(val ?? '').replace(/\./g, '').replace(',', '.')) ? rp(parseNum(val)) : '');
    const money = (label, name, val, c = 4) => fld(label, name, `value="${rpv(val)}"`, c, true);
    const sec = (ttl) => `<h3 class="sp-h">${ttl}</h3>`;
    const flight = (w, ttl) => `${sec(ttl)}
      ${fld('Tanggal', `${w}_tanggal`, `type="date" value="${t(w, 'tanggal')}"`, 3)}${fld('Asal Keberangkatan', `${w}_asal`, `value="${t(w, 'asal')}"`, 3)}${fld('Tujuan Keberangkatan', `${w}_tujuan`, `value="${t(w, 'tujuan')}"`, 3)}${fld('Harga Tiket (Rp)', `${w}_harga`, `value="${rpv(x?.tiket?.[w]?.harga)}"`, 3, true)}
      ${fld('No. Tiket', `${w}_noTiket`, `value="${t(w, 'noTiket')}"`, 3)}${fld('Kode Booking', `${w}_booking`, `value="${t(w, 'booking')}"`, 2)}${fld('Nomor Kursi', `${w}_kursi`, `value="${t(w, 'kursi')}"`, 2)}${fld('Maskapai', `${w}_maskapai`, `value="${t(w, 'maskapai')}"`, 2)}${fld('Kode Penerbangan', `${w}_kode`, `value="${t(w, 'kode')}"`, 3)}`;
    const subCur2 = String(x?.laporan?.subKode || x?.bkuDpa || '');
    const spm = S.spm || { pegawai: [], tujuan: [] };
    const tujNames = [...new Set([...spm.tujuan.map((r) => r.nama)])];
    const html = `<div class="grid2 sppd-form"><datalist id="dl-peg">${spm.pegawai.map((r) => `<option value="${esc(r.nama)}">${esc(r.nip || r.jabatan)}</option>`).join('')}</datalist><datalist id="dl-tuj">${tujNames.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <input type="hidden" name="h_menginap" value="${h('menginap')}">
      ${fld('No. BKU', 'noBku', `value="${v('noBku')}"`, 3)}${fld('Tgl. BKU', 'tglBku', `type="date" value="${esc(String(x?.tglBku || '').slice(0, 10))}" readonly style="pointer-events:none"`, 2)}${fld('No. SPT', 'sptNo', `value="${v('sptNo')}"`, 3)}${fld('Tgl. SPT', 'sptTgl', `type="date" value="${v('sptTgl')}"`, 2)}
      <div class="field" style="grid-column:span 2"><label>Jenis</label><select class="input" name="jenis"><option value="dalam" ${x?.jenis !== 'luar' ? 'selected' : ''}>Dalam daerah</option><option value="luar" ${x?.jenis === 'luar' ? 'selected' : ''}>Luar daerah</option></select></div>
      <div class="field" style="grid-column:1/-1"><label>Sub Kegiatan</label><select class="input" name="subKode"><option value="">Sub Kegiatan: pilih</option>${subCur2 ? `<option value="${esc(subCur2)}" selected>${esc(subCur2)}</option>` : ''}</select></div>
      ${sec('SPD')}
      ${fld('No. SPD', 'sppdNo', `value="${v('sppdNo')}"`, 2)}${fld('Nama Pegawai', 'namaPegawai', `value="${v('namaPegawai')}" list="dl-peg" required`, 3)}${fld('Tujuan', 'kotaTujuan', `value="${v('kotaTujuan')}" list="dl-tuj"`, 3)}${fld('Tgl. Berangkat', 'berangkat', `type="date" value="${v('berangkat')}"`, 2)}${fld('Tgl. Kembali', 'kembali', `type="date" value="${v('kembali')}"`, 2)}
      ${fld('Maksud / Keperluan', 'keperluan', `value="${v('keperluan')}"`, 12)}
      ${fld('Lembaga / Instansi (Visum)', 'instansiTujuan', `value="${v('instansiTujuan')}"`, 12)}
      <div class="field" style="grid-column:span 4"><label>Nilai Kwitansi (Rp)</label><input class="input" id="sp-kw" readonly value="${rp(x?.nilaiKw || 0)}" style="text-align:right;font-weight:700"></div>
      <div class="field" style="grid-column:span 4"><label>Total Biaya SPD (Rp)</label><input class="input" id="sp-total" readonly style="text-align:right;font-weight:700"></div>
      <div class="field" style="grid-column:span 4"><label>Selisih (Rp)</label><input class="input" id="sp-sel" readonly style="text-align:right;font-weight:700"></div>
      ${sec('Transportasi')}
      ${money('Darat (Rp)', 'transportDarat', x?.transportDarat)}${money('Laut (Rp)', 'transportLaut', x?.transportLaut)}${money('Taksi (Rp)', 'transportTaksi', x?.transportTaksi)}
      ${money('Uang Harian (Rp)', 'uangHarian', x?.uangHarian, 3)}<div class="field" style="grid-column:span 3"><label>Total Uang Harian (Rp)</label><input class="input" id="sp-utot" readonly style="text-align:right;font-weight:700"></div>${money('Representasi (Rp)', 'representasi', x?.representasi, 3)}${money('Kontribusi (Rp)', 'kontribusi', x?.kontribusi, 3)}
      ${sec('Hotel')}
      ${fld('Nomor Kamar', 'h_kamar', `value="${h('kamar')}"`, 4)}${fld('Nama Hotel', 'h_nama', `value="${h('nama')}"`, 4)}${fld('Alamat Hotel', 'h_alamat', `value="${h('alamat')}"`, 4)}
      ${fld('Check In', 'h_checkin', `type="date" value="${h('checkin')}"`, 2)}${fld('Check Out', 'h_checkout', `type="date" value="${h('checkout')}"`, 2)}${fld('Biaya Hotel per Malam (Rp)', 'h_perMalam', `value="${rpv(x?.hotel?.perMalam)}"`, 4, true)}
      <div class="field" style="grid-column:span 4"><label>Total Biaya Hotel (Rp)</label><input class="input" id="sp-htot" readonly style="text-align:right;font-weight:700"></div>
      <label class="field sp-chk" style="grid-column:1/-1;display:flex;flex-direction:row;gap:8px;align-items:center;padding:2px 0"><input type="checkbox" name="bayar30" ${x?.bayar30 ? 'checked' : ''}> Tanpa Menginap (biaya hotel dibayarkan 30% dari biaya per malam)</label>
      <label class="field sp-chk" style="grid-column:1/-1;display:flex;flex-direction:row;gap:8px;align-items:center;padding:4px 0"><input type="checkbox" id="use-flight"> Perjalanan menggunakan pesawat (tampilkan isian tiket)</label>
      <div id="flight-blok" style="display:none">${flight('pergi', 'Tiket Pesawat — Berangkat')}${flight('pulang', 'Tiket Pesawat — Kembali')}</div>
      <div class="field" style="grid-column:span 6"><label>Status Persetujuan</label><select class="input" name="status" ${canApprove() ? '' : 'disabled title="Disetujui/ditolak oleh Kepala Dinas"'}>${['Menunggu', 'Disetujui', 'Ditolak'].map((o) => `<option ${o === (x?.status || 'Menunggu') ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
      <div class="field" style="grid-column:span 6"><label>Status Pembayaran</label><select class="input" name="statusBayar" ${x?.nilaiKw > 0 ? 'disabled title="Otomatis Dibayar (tercatat di BKU)"' : ''}>${['Belum', 'Dibayar'].map((o) => `<option value="${o}" ${o === (x?.nilaiKw > 0 ? 'Dibayar' : x?.statusBayar || 'Belum') ? 'selected' : ''}>${o === 'Dibayar' ? 'Sudah' : o}</option>`).join('')}</select></div></div>`;
    S.flModal = true;
    const bg = modal(edit || fromList ? 'Edit Perjalanan Dinas' : 'Tambah Perjalanan Dinas', html, async (fd) => {
      const g = (k) => String(fd.get(k) || '');
      const fl = (w) => Object.fromEntries(['asal', 'tujuan', 'harga', 'tanggal', 'maskapai', 'kode', 'kursi', 'booking', 'noTiket'].map((k) => [k, g(`${w}_${k}`)]));
      const body = { jenis: g('jenis'), noBku: g('noBku'), namaPegawai: fmtNama(g('namaPegawai')), keperluan: g('keperluan'), instansiTujuan: g('instansiTujuan'), kotaTujuan: g('kotaTujuan'),
        sptNo: g('sptNo'), sptTgl: g('sptTgl'), sppdNo: g('sppdNo'), berangkat: g('berangkat'), kembali: g('kembali'), uangHarian: parseNum(g('uangHarian')), bayar30: fd.get('bayar30') === 'on',
        transportDarat: parseNum(g('transportDarat')), transportLaut: parseNum(g('transportLaut')), transportTaksi: parseNum(g('transportTaksi')), kontribusi: parseNum(g('kontribusi')), representasi: parseNum(g('representasi')),
        hotel: { menginap: g('h_menginap') || g('namaPegawai'), nama: g('h_nama'), alamat: g('h_alamat'), kamar: g('h_kamar'), checkin: g('h_checkin'), checkout: g('h_checkout'), perMalam: String(parseNum(g('h_perMalam')) || '') },
        tiket: { pergi: { ...fl('pergi'), harga: String(parseNum(g('pergi_harga')) || '') }, pulang: { ...fl('pulang'), harga: String(parseNum(g('pulang_harga')) || '') } } };
      let sid = x?.id;
      if (edit) await api(`/api/penatausahaan/sppd/${encodeURIComponent(x.id)}`, { method: 'PUT', body });
      else sid = (await api('/api/penatausahaan/sppd', { method: 'POST', body })).id;
      if (g('subKode') !== String(x?.laporan?.subKode || '')) await api(`/api/penatausahaan/sppd/${encodeURIComponent(sid)}/laporan`, { method: 'PUT', body: { ...(x?.laporan || {}), subKode: g('subKode') } });
      await api(`/api/penatausahaan/sppd/${encodeURIComponent(sid)}/status`, { method: 'PUT', body: { status: canApprove() ? g('status') : undefined, statusBayar: x?.nilaiKw > 0 ? undefined : g('statusBayar'), catatan: x?.catatanStatus || '' } });
      toast(edit || fromList ? 'Perjalanan dinas diperbarui.' : (canApprove() && g('status') === 'Disetujui') ? 'Perjalanan dinas ditambahkan.' : 'Perjalanan dinas ditambahkan; tampil di tab SPD setelah SPT disetujui Kepala Dinas.'); spDirty(); render();
    });
    const f = $('form', bg);
    f.classList.add('wide'); fillSubSel(bg, subCur2);
    const WARNA = { Menunggu: ['#fef9c3', '#a16207'], Disetujui: ['#dcfce7', '#15803d'], Ditolak: ['#fee2e2', '#b91c1c'], Belum: ['#fee2e2', '#b91c1c'], Dibayar: ['#dcfce7', '#15803d'] };
    const warnai = (el) => { if (!el) return; const w = WARNA[el.value] || ['', '']; el.style.background = w[0]; el.style.color = w[1]; el.style.fontWeight = '700'; };
    ['status', 'statusBayar'].forEach((n) => { warnai(f[n]); f[n]?.addEventListener('change', () => warnai(f[n])); });
    // kolom Rp: pemisah ribuan otomatis + ,00; rata kanan
    const rpLive = (el) => { const raw = el.value.replace(/[^\d,]/g, ''); const k = raw.indexOf(','); const ip = (k < 0 ? raw : raw.slice(0, k)).replace(/^0+(?=\d)/, ''); const dec = k < 0 ? null : raw.slice(k + 1).replace(/,/g, '').slice(0, 2); el.value = ip.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec === null ? '' : ',' + dec); };
    const rpBlur = (el) => { rpLive(el); if (!el.value) return; const k = el.value.indexOf(','); if (k >= 0) el.value = el.value.slice(0, k); };
    const total = () => {
      const n = (k) => parseNum(f[k]?.value);
      const hari = f.berangkat.value && f.kembali.value ? dayDiff(f.berangkat.value, f.kembali.value) + 1 : 0;
      const tanpa = f.bayar30.checked;
      const malam = f.h_checkin.value && f.h_checkout.value ? Math.max(0, dayDiff(f.h_checkin.value, f.h_checkout.value)) : 0;
      const utot = n('uangHarian') * hari, htot = n('h_perMalam') * malam * (tanpa ? 0.3 : 1);
      const sum_ = utot + n('transportDarat') + n('transportLaut') + n('transportTaksi') + n('representasi') + n('kontribusi') + htot + n('pergi_harga') + n('pulang_harga');
      $('#sp-utot').value = rp(utot); $('#sp-htot').value = rp(htot);
      $('#sp-total').value = rp(sum_);
      const sel = Math.round((sum_ - (Number(x?.nilaiKw) || 0)) * 100) / 100, el = $('#sp-sel');
      el.value = rp(sel); el.style.color = sel < 0 ? '#dc2626' : sel > 0 ? '#16a34a' : '#1d4ed8';
    };
    $$('.rp-in', f).forEach((el) => { el.addEventListener('input', () => { rpLive(el); total(); }); el.addEventListener('blur', () => rpBlur(el)); });
    ['berangkat', 'kembali', 'h_checkin', 'h_checkout'].forEach((n) => f[n].addEventListener('change', total));
    f.bayar30.addEventListener('change', total);
    // Standar Biaya: isi otomatis uang harian, penginapan, representasi, transport, taksi, tiket menurut tingkat pegawai, tujuan dan lama hari
    const hint = document.createElement('div'); hint.className = 'muted small'; hint.style.cssText = 'grid-column:1/-1;margin-top:-4px;display:none'; f.kotaTujuan.closest('.field').parentNode.insertBefore(hint, f.kotaTujuan.closest('.field').nextSibling); hint.remove();
    const AUTO = ['uangHarian', 'representasi', 'transportDarat', 'transportTaksi', 'h_perMalam', 'pergi_harga', 'pulang_harga', 'h_checkin', 'h_checkout', 'pergi_tanggal', 'pulang_tanggal', 'pergi_asal', 'pergi_tujuan', 'pulang_asal', 'pulang_tujuan'];
    // kolom yang diisi manual oleh pengguna tidak ditimpa; kolom hasil isi otomatis ikut diperbarui
    AUTO.forEach((n) => { if (f[n]) f[n].addEventListener('input', (e) => { if (e.isTrusted) delete f[n].dataset.auto; }); });
    // blok tiket pesawat hanya tampil bila tujuan punya tarif tiket di master (mis. Jakarta), sudah ada isian tiket, atau dicentang manual
    const uf = $('#use-flight', bg), fb = $('#flight-blok', bg);
    fb.style.cssText = 'display:contents';
    const flightFilled = () => [...fb.querySelectorAll('input')].some((i) => String(i.value || '').trim());
    const tiketDi = () => { const ks = splitTuj(f.kotaTujuan.value).map((v) => v.toLowerCase()); return (spm.tiket || []).some((r) => ks.includes(String(r.tujuan || '').toLowerCase())); };
    const showF = () => { fb.style.display = uf.checked ? 'contents' : 'none'; };
    const syncFlight = () => { if (uf.dataset.manual) return; uf.checked = tiketDi() || flightFilled(); showF(); };
    uf.addEventListener('change', () => { uf.dataset.manual = '1'; if (!uf.checked) { fb.querySelectorAll('input').forEach((i) => { i.value = ''; delete i.dataset.auto; }); total(); } showF(); });
    syncFlight();
    const applyStd = () => {
      syncFlight();
      const kts = splitTuj(f.kotaTujuan.value).map((x) => x.toLowerCase()), kt = kts[0] || '';
      const rows = (k) => (spm[k] || []).filter((r) => kts.includes((r.tujuan || '').toLowerCase()));
      const mx = (a) => a.reduce((b, r) => (!b || Number(r.nilai) > Number(b.nilai) ? r : b), null);
      const peg = pegFind(f.namaPegawai.value);
      const tk = peg ? tingkatOf(peg) : '';
      const pick = (k) => { const a = rows(k); const x = a.filter((r) => r.tingkat === tk); return mx(x.length ? x : a.filter((r) => !r.tingkat)); };
      const nil = (k, tg) => mx(rows(k).filter((r) => r.tingkat === tg));
      if (!rows('harian').length && !rows('penginapan').length && !rows('transport').length && !rows('tiket').length) { hint.style.display = 'none'; return; }
      const hari = f.berangkat.value && f.kembali.value ? dayDiff(f.berangkat.value, f.kembali.value) + 1 : 0;
      const put = (n, val) => { const el = f[n]; if (!el || val == null) return; const kosong = typeof val === 'number' ? !parseNum(el.value) : !String(el.value).trim(); if (!kosong && !el.dataset.auto) return; el.value = typeof val === 'number' ? (val ? `${rp(val)}` : '') : val; if (el.value) el.dataset.auto = '1'; else delete el.dataset.auto; };
      const hr = pick('harian'), pg = pick('penginapan'), rep = pick('representatif');
      const dr = nil('transport', 'Darat'), tx = nil('transport', 'Taksi'), tt = mx(rows('tiket'));
      if (hr) put('uangHarian', hr.nilai);
      if (pg) put('h_perMalam', pg.nilai); else put('h_perMalam', 0);
      put('representasi', rep && hari ? rep.nilai * hari : 0);
      put('transportDarat', dr ? dr.nilai : 0); put('transportTaksi', tx ? tx.nilai : 0);
      if (tt) { put('pergi_harga', Math.round(tt.nilai / 2)); put('pulang_harga', tt.nilai - Math.round(tt.nilai / 2));
        put('pergi_tanggal', f.berangkat.value); put('pulang_tanggal', f.kembali.value); put('pergi_asal', 'Pekanbaru'); put('pergi_tujuan', f.kotaTujuan.value.trim()); put('pulang_asal', f.kotaTujuan.value.trim()); put('pulang_tujuan', 'Pekanbaru'); }
      if (!tt) { ['pergi_harga', 'pulang_harga'].forEach((n) => put(n, 0)); ['pergi_tanggal', 'pulang_tanggal', 'pergi_asal', 'pergi_tujuan', 'pulang_asal', 'pulang_tujuan'].forEach((n) => { if (f[n] && f[n].dataset.auto) put(n, ''); }); }
      if (f.berangkat.value && f.kembali.value && hari > 1) { put('h_checkin', f.berangkat.value); put('h_checkout', f.kembali.value); }
      f.jenis.value = (hr || pg || dr || tt)?.jenis || f.jenis.value;
      const bt = mx(rows('batas').filter((r) => !r.tingkat || r.tingkat === tk));
      const over = bt && hari > bt.nilai;
      hint.style.display = ''; hint.style.color = over ? '#dc2626' : '';
      hint.textContent = `Standar biaya ${f.kotaTujuan.value.trim()}${kts.length > 1 ? ' (tarif tertinggi dari tujuan terpilih)' : ''}${tk ? ` · ${tk}` : ' · pilih Nama Pegawai dari daftar agar tingkat terbaca'}: uang harian Rp ${rp(hr?.nilai || 0)}/hari · penginapan Rp ${rp(pg?.nilai || 0)}/malam · representasi Rp ${rp(rep?.nilai || 0)}/hari · transport Rp ${rp(dr?.nilai || 0)} · taksi Rp ${rp(tx?.nilai || 0)}${tt ? ` · tiket Rp ${rp(tt.nilai)} (PP)` : ''}. Lama ${hari || '-'} hari${bt ? ` (maks. ${bt.nilai} hari${over ? ' — MELEBIHI BATAS' : ''})` : ''}. Kolom yang sudah diisi manual tidak ditimpa.`;
      total();
    };
    ['kotaTujuan', 'namaPegawai', 'berangkat', 'kembali'].forEach((n) => { f[n].addEventListener('change', applyStd); });
    f.namaPegawai.addEventListener('input', () => { if (spm.pegawai.some((r) => r.nama === f.namaPegawai.value)) applyStd(); });
    f.kotaTujuan.addEventListener('input', () => { if (tujNames.includes(f.kotaTujuan.value)) applyStd(); });
    if (edit && !parseNum(f.uangHarian.value) && !parseNum(f.transportDarat.value) && !parseNum(f.h_perMalam.value) && !parseNum(f.pergi_harga.value)) applyStd();
    total();
  }

  // ------------------------------------------------------------------ halaman: RFK — input realisasi per rekening per triwulan
  async function pageRfk() {
    const r = await loadRfk2();
    const M = r.master;
    const subs = M.items.filter((x) => x.lv === 'S');
    const ctx = {};
    let P = null, K = null;
    for (const it of M.items) { if (it.lv === 'P') P = it; else if (it.lv === 'K') K = it; else if (it.lv === 'S') ctx[it.key] = { P, K }; }
    const hasRek = (s) => M.items.some((x) => x.lv === 'R' && x.sub === s.key);
    if (!S.rfkSub || !subs.some((s) => s.key === S.rfkSub)) S.rfkSub = (subs.find(hasRek) || subs[0])?.key;
    if (!S.rfkBln) S.rfkBln = lastBulan(r) || 1;
    const bln = S.rfkBln;
    const sub = subs.find((s) => s.key === S.rfkSub);
    const reks = M.items.filter((x) => x.lv === 'R' && x.sub === sub.key);
    const ro = !canRfk();
    const si = subs.findIndex((s) => s.key === sub.key);
    const c = ctx[sub.key];
    // daftar sub kegiatan dikelompokkan per kegiatan
    let opts = '', lastK = null;
    for (const s of subs) {
      const k = ctx[s.key].K;
      if (k !== lastK) { opts += `<div class="dd-grp">${esc(k?.nama || '')}</div>`; lastK = k; }
      opts += `<div class="dd-opt${s.key === sub.key ? ' on' : ''}" role="option" data-v="${esc(s.key)}">${esc(s.nama)}${hasRek(s) ? '' : ' <span class="muted">(tanpa rekening)</span>'}</div>`;
    }
    const pagu = sum(reks, (x) => x.pagu);
    // angka per rekening: bulan terpilih dan kumulatif s.d. bulan terpilih
    const calc = (x) => {
      const g = r.idx.get(x.key);
      let f = 0, k = 0;
      for (let m = 1; m <= bln; m++) { f += g ? g.f[m - 1] : 0; k += g ? g.k[m - 1] : 0; }
      return { fb: g ? g.f[bln - 1] : 0, kb: g ? g.k[bln - 1] : 0, f, k, fp: x.vol > 0 ? (f / x.vol) * 100 : 0, kp: x.pagu > 0 ? (k / x.pagu) * 100 : 0, sisa: x.pagu - k };
    };
    const bar = (v) => `<div class="pbar ${v > 100.0000001 ? 'over' : v >= 80 ? 'hi' : v >= 50 ? 'mid' : 'lo'}"><i style="width:${Math.max(0, Math.min(100, v)).toFixed(1)}%"></i></div>`;
    const rows = reks.map((x, i) => {
      const q = calc(x);
      return `<tr data-key="${esc(x.key)}"><td class="muted">${i + 1}</td>
        <td><div class="rk-nama">${esc(x.nama)}</div><div class="kode">${esc(x.kode)}${x.bm ? ' <span class="tag">Modal</span>' : ''}${x.baru ? ' <span class="tag" title="Rekening baru dari DPA">Baru DPA</span>' : ''}</div></td>
        <td class="num">${rp(x.pagu)}</td><td class="num">${q.k ? rp(q.k) : '<span class="muted">-</span>'}</td><td class="num ${q.sisa < -0.5 ? 'warn' : ''}">${rp(q.sisa)}</td>
        <td class="num nowrap">${fmtVol(x.vol)}<div class="sat2">${esc(x.sat)}</div></td>
        <td class="num nowrap">${q.f ? `${fmtVol(q.f)}<div class="sat2">${esc(x.sat)}</div>` : '<span class="muted">-</span>'}</td>
        <td class="num nowrap ${x.vol > 0 && q.f > x.vol + 1e-9 ? 'warn' : ''}">${x.vol > 0 ? `${fmtVol(x.vol - q.f)}<div class="sat2">${esc(x.sat)}</div>` : '<span class="muted">-</span>'}</td>
        <td class="num sd"><b class="${q.fp > 100.0000001 ? 'warn' : ''}">${pc(q.fp)}%</b>${bar(q.fp)}</td>
        <td class="num sd"><b class="${q.kp > 100.0000001 ? 'warn' : ''}">${pc(q.kp)}%</b>${bar(q.kp)}</td>
        <td class="act-col"><div class="kode-act"><button class="icon-btn rfk-eb${(x.pekerjaan || []).length ? ' has-pk' : ''}" title="${ro ? 'Lihat' : 'Ubah'} realisasi fisik dan keuangan${(x.pekerjaan || []).length ? ` (${x.pekerjaan.length} pekerjaan)` : ''}" data-act="rfk-edit">${ic('edit')}</button></div></td></tr>`;
    }).join('');
    const tk = sum(reks, (x) => calc(x).k);
    const fw = pagu ? sum(reks, (x) => calc(x).fp * x.pagu) / pagu : 0;
    $('#app').innerHTML = shell('rfk', 'Realisasi Fisik dan Keuangan', '', `
      <div class="toolbar rfk-tools">
        <button class="icon-btn" data-act="rfk-prev" title="Sub kegiatan sebelumnya" ${si <= 0 ? 'disabled' : ''}>${ic('back')}</button>
        <div class="dd" id="rfk-dd" style="flex:1 1 0;min-width:220px"><button type="button" class="input dd-btn" title="${esc(sub.nama)}">${esc(sub.nama)}</button><div class="dd-list" role="listbox">${opts}</div></div>
        <button class="icon-btn" data-act="rfk-next" title="Sub kegiatan berikutnya" ${si >= subs.length - 1 ? 'disabled' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></button>
        <label class="small muted" for="rfk-bln">Posisi s.d. bulan</label>
        <div class="dd" id="rfk-bln" style="width:140px"><button type="button" class="input dd-btn">${BULAN[bln - 1]}</button><div class="dd-list" role="listbox">${BULAN.map((n, i) => `<div class="dd-opt${i + 1 === bln ? ' on' : ''}" role="option" data-v="${i + 1}">${n}</div>`).join('')}</div></div>
      </div>
      ${reks.length ? `<div class="table-wrap"><table class="data rfk-in" id="rfk-table">
        <thead>
          <tr><th rowspan="2" style="width:36px">No.</th><th rowspan="2" style="min-width:230px">Kode Rekening / Uraian</th><th colspan="3" class="grp">Keuangan</th><th colspan="3" class="grp">Fisik</th><th colspan="2" class="grp sd">Realisasi (%)</th><th rowspan="2" class="act-col"></th></tr>
          <tr><th class="num">Anggaran</th><th class="num">Realisasi</th><th class="num">Sisa Anggaran</th><th class="num">Volume</th><th class="num">Realisasi</th><th class="num">Sisa Volume</th><th class="sd">Fisik</th><th class="sd">Keuangan</th></tr>
        </thead>
        <tbody id="rfk-body">${rows}</tbody>
        <tfoot><tr><td></td><td>Jumlah sub kegiatan</td><td class="num">${rp(pagu)}</td><td class="num">${rp(tk)}</td><td class="num">${rp(pagu - tk)}</td><td></td><td></td><td></td><td class="num sd"><b>${pc(fw)}%</b>${bar(fw)}</td><td class="num sd"><b>${pc(pct(tk, pagu))}%</b>${bar(pct(tk, pagu))}</td><td></td></tr></tfoot></table></div>
        <p class="muted small">Klik tombol ubah pada baris rekening untuk mengisi realisasi fisik (satuan volume) dan keuangan (rupiah) <b>per bulan</b>, Januari s.d. Desember.</p>`
      : '<div class="notice">Sub kegiatan ini belum memiliki rekening belanja pada master RFK.</div>'}`);
    const dd = $('#rfk-dd');
    $('.dd-btn', dd).addEventListener('click', () => {
      dd.classList.toggle('open');
      if (dd.classList.contains('open')) $('.dd-opt.on', dd)?.scrollIntoView({ block: 'center' });
    });
    $('.dd-list', dd).addEventListener('click', (e) => {
      const o = e.target.closest('.dd-opt'); if (!o) return;
      dd.classList.remove('open');
      if (o.dataset.v !== S.rfkSub) { S.rfkSub = o.dataset.v; render(); }
    });
    const bd = $('#rfk-bln');
    $('.dd-btn', bd).addEventListener('click', () => { bd.classList.toggle('open'); if (bd.classList.contains('open')) $('.dd-opt.on', bd)?.scrollIntoView({ block: 'center' }); });
    $('.dd-list', bd).addEventListener('click', (e) => {
      const o = e.target.closest('.dd-opt'); if (!o) return;
      bd.classList.remove('open');
      if (Number(o.dataset.v) !== S.rfkBln) { S.rfkBln = Number(o.dataset.v); render(); }
    });
    if (!S.rfkDdInit) {
      S.rfkDdInit = true;
      document.addEventListener('mousedown', (e) => { for (const d of document.querySelectorAll('#rfk-dd, #rfk-bln')) if (!d.contains(e.target)) d.classList.remove('open'); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('#rfk-dd, #rfk-bln').forEach((d) => d.classList.remove('open')); });
    }
  }
  // ------------------------------------------------------------------ halaman: Master RFK — edit item (volume, satuan, lokasi, PA) per sub kegiatan
  async function pageRfkMaster() {
    const r = await loadRfk2();
    const M = r.master, W = canWrite();
    const subs = M.items.filter((x) => x.lv === 'S');
    const ctx = {};
    let P = null, K = null;
    for (const it of M.items) { if (it.lv === 'P') P = it; else if (it.lv === 'K') K = it; else if (it.lv === 'S') ctx[it.key] = { P, K }; }
    const hasRek = (s) => M.items.some((x) => x.lv === 'R' && x.sub === s.key);
    if (!S.rfkSub || !subs.some((s) => s.key === S.rfkSub)) S.rfkSub = (subs.find(hasRek) || subs[0])?.key;
    const sub = subs.find((s) => s.key === S.rfkSub);
    if (!sub) { $('#app').innerHTML = shell('rfk', 'Master RFK', '', '<div class="notice">Belum ada sub kegiatan pada master RFK.</div>'); return; }
    const reks = M.items.filter((x) => x.lv === 'R' && x.sub === sub.key);
    const allowPK = W && !myBagian() && role() !== 'pptk'; // Program & Kegiatan: admin/bendahara
    const dis = W ? '' : 'disabled';
    const opt = (s) => `<option value="${esc(s.key)}" ${s.key === sub.key ? 'selected' : ''}>${esc(s.kode)} — ${esc(s.nama)}${hasRek(s) ? '' : ' (tanpa rekening)'}</option>`;
    const pa = sub.pa || {};
    const inp = (lv, key, f, v, cls = '', ph = '') => `<input class="input ${cls}" data-lv="${lv}" data-key="${esc(key)}" data-f="${f}" value="${esc(v)}" placeholder="${ph}" ${dis} autocomplete="off">`;
    const rekRows = reks.map((x, i) => `<tr>
      <td class="muted">${i + 1}</td>
      <td><div class="rk-nama">${esc(x.nama)}</div><div class="kode">${esc(x.kode)}${x.bm ? ' <span class="tag">Modal</span>' : ''}${x.baru ? ' <span class="tag" title="Rekening baru dari DPA">Baru DPA</span>' : ''}</div></td>
      <td class="num">${rp(x.pagu)}</td>
      <td style="width:150px">${inp('R', x.key, 'vol', fmtIn(x.vol, false), 'num', '0')}</td>
      <td style="width:130px">${inp('R', x.key, 'sat', x.sat || '', '', 'satuan')}</td>
      <td class="num">${(x.pekerjaan || []).length ? `<span class="tag">${x.pekerjaan.length} pekerjaan</span>` : '<span class="muted">-</span>'}</td>
      <td class="act-col"><div class="kode-act"><button class="icon-btn" title="Pekerjaan dan realisasi rekening ini" data-mrk-pk="${esc(x.key)}">${ic('edit')}</button></div></td></tr>`).join('');
    const pkRows = !allowPK ? '' : M.items.filter((x) => x.lv === 'P' || x.lv === 'K').map((x) => `<tr>
      <td><span class="tag">${x.lv === 'P' ? 'Program' : 'Kegiatan'}</span></td><td class="kode">${esc(x.kode)}</td>
      <td>${x.lv === 'K' ? inp('K', x.kode, 'nama', x.nama) : `<div class="rk-nama">${esc(x.nama)}</div>`}</td>
      <td style="width:130px">${inp(x.lv, x.kode, 'vol', fmtIn(x.vol, false), 'num', '0')}</td><td style="width:110px">${inp(x.lv, x.kode, 'sat', x.sat || '', '', 'satuan')}</td></tr>`).join('');
    $('#app').innerHTML = shell('rfk', 'Master RFK', '', `
      <div class="toolbar rfk-tools"><a class="btn btn-xs" href="#/rfk">${ic('back')} Kembali ke RFK</a>
        <select class="input" id="mrk-sub" style="flex:1 1 0;min-width:240px">${subs.map(opt).join('')}</select>
        ${W ? `<button class="btn primary" id="mrk-save">Simpan perubahan</button>` : ''}</div>
      <p class="muted small" style="margin:0 0 12px">Edit item master RFK. Pagu, kode, dan nama rekening mengikuti DPA (tidak diubah di sini). Volume &amp; satuan rekening disimpan sebagai volume DPA yang menjadi sumber utama RFK.${W ? '' : ' Peran Anda hanya dapat melihat.'}</p>
      <div class="card" style="margin-bottom:14px"><div class="card-h"><h2>Sub Kegiatan</h2></div>
        <p class="small muted" style="margin:-6px 0 10px">${esc(ctx[sub.key].P?.nama || '')} › ${esc(ctx[sub.key].K?.nama || '')}<br><b>${esc(sub.nama)}</b> · ${esc(sub.kode)}${sub.pptk ? ' · PPTK: ' + esc(sub.pptk) : ''}</p>
        <div class="grid" style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px">
          <div class="field" style="grid-column:span 3"><label>Lokasi</label>${inp('S', sub.key, 'lokasi', sub.lokasi || '')}</div>
          <div class="field" style="grid-column:span 2"><label>Volume sub kegiatan</label>${inp('S', sub.key, 'vol', fmtIn(sub.vol, false), 'num', '0')}</div>
          <div class="field"><label>Satuan</label>${inp('S', sub.key, 'sat', sub.sat || '')}</div>
          <div class="field" style="grid-column:span 2"><label>Jabatan penandatangan</label>${inp('S', sub.key, 'paLabel', pa.label || 'PA', '', 'PA / KPA')}</div>
          <div class="field" style="grid-column:span 4"><label>Nama PA / KPA</label>${inp('S', sub.key, 'paNama', pa.nama || '')}</div></div></div>
      <div class="table-wrap"><table class="data"><thead><tr><th style="width:36px">No.</th><th style="min-width:230px">Kode Rekening / Uraian</th><th class="num">Anggaran (DPA)</th><th>Volume</th><th>Satuan</th><th class="num">Pekerjaan</th><th class="act-col"></th></tr></thead>
        <tbody>${rekRows || '<tr><td colspan="7" class="empty">Sub kegiatan ini belum memiliki rekening belanja.</td></tr>'}</tbody></table></div>
      ${allowPK ? `<details class="card" style="margin-top:14px"><summary style="cursor:pointer;font-weight:600">Program &amp; Kegiatan (volume, satuan, nama kegiatan)</summary>
        <div class="table-wrap" style="margin-top:10px;max-height:none"><table class="data"><thead><tr><th>Tingkat</th><th>Kode</th><th>Uraian</th><th>Volume</th><th>Satuan</th></tr></thead><tbody>${pkRows}</tbody></table></div></details>` : ''}`);
    $('#mrk-sub').addEventListener('change', (e) => { S.rfkSub = e.target.value; render(); });
    $$('[data-mrk-pk]').forEach((b) => b.addEventListener('click', () => rfkEdit(b.dataset.mrkPk)));
    $('#mrk-save')?.addEventListener('click', async (e) => {
      const ch = new Map();
      for (const el of $$('[data-lv]')) {
        const k = `${el.dataset.lv}|${el.dataset.key}`;
        if (!ch.has(k)) ch.set(k, { lv: el.dataset.lv, key: el.dataset.key });
        ch.get(k)[el.dataset.f] = el.dataset.f === 'vol' ? parseNum(el.value) : el.value.trim();
      }
      const items = [...ch.values()].filter((x) => {
        const it = M.items.find((i) => i.lv === x.lv && (x.lv === 'R' ? i.key === x.key : String(i.kode) === x.key)); if (!it) return false;
        const same = (Number(x.vol) || 0) === (Number(it.vol) || 0) && (x.sat ?? '') === (it.sat || '');
        if (x.lv === 'R') return !same;
        if (x.lv === 'K') return !same || x.nama !== it.nama;
        if (x.lv === 'S') return !same || (x.lokasi ?? '') !== (it.lokasi || '') || (x.paNama ?? '') !== (it.pa?.nama || '') || (x.paLabel ?? '') !== (it.pa?.label || 'PA');
        return !same;
      });
      if (!items.length) return toast('Tidak ada perubahan untuk disimpan.');
      e.target.disabled = true;
      try { const res = await api('/api/rfk/v2/master', { method: 'PUT', body: { items } }); await loadRfk2(true); toast(`${res.jumlah} item master RFK tersimpan.`); render(); }
      catch (er) { toast(er.message || 'Gagal menyimpan.', true); e.target.disabled = false; }
    });
  }

  // form ubah realisasi satu rekening: 12 baris (Januari–Desember), tampil utuh tanpa digulir
  function rfkEdit(key) {
    const r = S.rfk2, M = r.master;
    const x = M.items.find((i) => i.lv === 'R' && i.key === key); if (!x) return;
    const sub = M.items.find((i) => i.lv === 'S' && i.key === x.sub);
    let P = null, K = null;
    for (const it of M.items) { if (it.lv === 'P') P = it; else if (it.lv === 'K') K = it; if (it === sub) break; }
    const g = r.idx.get(key), ro = !canRfk();
    const F = Array.from({ length: 12 }, (_, i) => (g ? g.f[i] : 0)), Kv = Array.from({ length: 12 }, (_, i) => (g ? g.k[i] : 0));
    const gm = r.idxMan.get(key);
    const fromBku = (t, i) => t === 'k' && r.bkuSet.has(`${key}|${i + 1}`);
    const inp = (t, i, v) => ro ? `<span>${t === 'k' ? fmtNum(v) : fmtVol(v)}</span>`
      : fromBku(t, i) ? `<input class="input num bku" name="${t}-${i}" value="${fmtIn(v, true)}" data-man="${gm ? gm.k[i] : 0}" readonly tabindex="-1" title="Otomatis dari BKU">`
      : `<input class="input num" name="${t}-${i}" value="${fmtIn(v, t === 'k')}" inputmode="decimal" autocomplete="off" placeholder="-">`;
    // masa kontrak disimpan sebagai teks "dd/mm/yyyy s.d. dd/mm/yyyy"
    const masaOf = (t) => { const m = String(t || '').match(/(\d{2}\/\d{2}\/\d{4})\D+(\d{2}\/\d{2}\/\d{4})/); return m ? [m[1], m[2]] : ['', '']; };
    const tglOk = (t) => { const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (!m) return false; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getFullYear() === +m[3] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[1]; };
    const pkCard = (p = {}) => `<div class="pk-card" data-vol="${p.vol ?? ''}" data-sat="${esc(p.sat || '')}" data-x="${esc(JSON.stringify(p.x || []))}">
        <div class="pk-r1"><textarea class="input pk-nama" rows="1" placeholder="Nama pekerjaan" ${ro ? 'readonly' : ''}>${esc(p.nama || '')}</textarea>
          <input class="input pk-nilai num" value="${fmtIn(p.nilai, true)}" inputmode="decimal" placeholder="Nilai Kontrak (Rp)" title="Nilai Kontrak (Rp)" ${ro ? 'readonly' : ''}>
          ${ro ? '' : `<button type="button" class="icon-btn" title="Hapus pekerjaan" data-pk-del>${ic('trash')}</button>`}</div>
        <div class="pk-r2"><input class="input pk-cv" value="${esc(p.cv || '')}" placeholder="Nama CV/PT" title="CV/PT" ${ro ? 'readonly' : ''}>
          <div class="pk-dt"><input class="input pk-mulai" value="${esc(masaOf(p.masa)[0])}" placeholder="dd/mm/yyyy" title="Masa Kontrak: Mulai (dd/mm/yyyy)" inputmode="numeric" maxlength="10" autocomplete="off" ${ro ? 'readonly' : ''}>${ro ? '' : '<input type="date" class="pk-dp" tabindex="-1" title="Pilih tanggal">'}</div>
          <div class="pk-dt"><input class="input pk-akhir" value="${esc(masaOf(p.masa)[1])}" placeholder="dd/mm/yyyy" title="Masa Kontrak: Selesai (dd/mm/yyyy)" inputmode="numeric" maxlength="10" autocomplete="off" ${ro ? 'readonly' : ''}>${ro ? '' : '<input type="date" class="pk-dp" tabindex="-1" title="Pilih tanggal">'}</div>
          <input class="input pk-hari num" value="${fmtIn(p.hari)}" inputmode="numeric" placeholder="Hari Kalender" title="Hari Kalender" ${ro ? 'readonly' : ''}>
          <input type="checkbox" class="pk-selesai" title="Selesai" ${p.selesai ? 'checked' : ''} ${ro ? 'disabled' : ''}></div></div>`;
    const body = `<div class="rfk-form">
      <table class="rf-t"><thead><tr><th>Bulan</th><th class="num">Realisasi Fisik${x.sat ? ` (${esc(x.sat)})` : ''}</th><th class="num">Realisasi Keuangan (Rp)</th><th class="num">Fisik (%)</th><th class="num">Keu (%)</th></tr></thead>
      <tbody>${BULAN.map((n, i) => `<tr${i + 1 === S.rfkBln ? ' class="cur" title="Periode pengisian"' : ''}><td>${n}</td><td class="in">${inp('f', i, F[i])}</td><td class="in">${inp('k', i, Kv[i])}</td><td class="num" data-c="fp-${i}"></td><td class="num" data-c="kp-${i}"></td></tr>`).join('')}</tbody>
      <tfoot><tr class="rf-a"><td>Anggaran</td><td class="num">${fmtVol(x.vol)} ${esc(x.sat)}</td><td class="num">${rp(x.pagu)}</td><td></td><td></td></tr>
        <tr class="rf-r"><td>Realisasi</td><td class="num" data-c="tf"></td><td class="num" data-c="tk"></td><td class="num" data-c="tfp"></td><td class="num" data-c="tkp"></td></tr>
        <tr class="rf-s"><td>Sisa</td><td class="num" data-c="sf"></td><td class="num" data-c="sk"></td><td></td><td></td></tr></tfoot></table>
      ${ro || !r.bkuSet.size ? '' : '<div class="rf-note">Realisasi keuangan bulan yang sudah ada di BKU terisi otomatis (abu-abu, tidak dapat diubah).</div>'}
      <div class="pk-sec"><div class="pk-tr"><div class="pk-title">Pekerjaan/Kontrak</div>
        <div class="pk-tot"><span>Total Nilai</span><b data-c="pk-total"></b></div>
        <div class="pk-tot"><span>Selisih Anggaran</span><b data-c="pk-sel"></b></div></div><div class="pk-list">${(x.pekerjaan || []).map(pkCard).join('')}</div>
        ${ro ? '' : `<button type="button" class="btn" data-pk-add>${ic('plus')} Tambah pekerjaan</button>`}</div></div>`;
    const bg = modal(`Realisasi Fisik dan Keuangan`, body, async (fd) => {
      if (ro) return;
      const val = (t, i) => { const el = bg.querySelector(`input[name="${t}-${i}"]`); return el && el.dataset.man !== undefined ? Number(el.dataset.man) || 0 : parseNum(fd.get(`${t}-${i}`)); };
      for (let tw = 0; tw < 4; tw++) {
        const f = [0, 1, 2].map((j) => val('f', tw * 3 + j)), k = [0, 1, 2].map((j) => val('k', tw * 3 + j));
        await api('/api/rfk/v2/real', { method: 'PUT', body: { sub: x.sub, triwulan: tw + 1, rows: [{ key, f, k }] } });
      }
      const pkMasa = (c) => {
        const a = c.querySelector('.pk-mulai').value.trim(), z = c.querySelector('.pk-akhir').value.trim();
        if (!a && !z) return '';
        if (!tglOk(a) || !tglOk(z)) throw new Error('Masa kontrak: isi tanggal Mulai dan Selesai dengan format dd/mm/yyyy.');
        return `${a} s.d. ${z}`;
      };
      const pekerjaan = [...bg.querySelectorAll('.pk-card')].map((c) => {
        const q = (n) => c.querySelector(n).value.trim();
        const o = { nama: q('.pk-nama'), selesai: c.querySelector('.pk-selesai').checked, cv: q('.pk-cv'), nilai: parseNum(q('.pk-nilai')), masa: pkMasa(c), hari: parseNum(q('.pk-hari')) };
        if (c.dataset.vol !== '') o.vol = Number(c.dataset.vol);
        if (c.dataset.sat) o.sat = c.dataset.sat;
        try { const xs = JSON.parse(c.dataset.x || '[]'); if (xs.length) o.x = xs; } catch { /* abaikan */ }
        return o;
      }).filter((p) => p.nama);
      await api('/api/rfk/v2/pekerjaan', { method: 'PUT', body: { key, pekerjaan } });
      await loadRfk2(true); toast('Realisasi fisik dan keuangan tersimpan.'); render();
    }, ro ? 'Tutup' : 'Simpan');
    const recalc = () => {
      const cur = (t, i) => (ro ? (t === 'f' ? F[i] : Kv[i]) : parseNum($(`input[name="${t}-${i}"]`, bg).value));
      let f = 0, k = 0;
      for (let i = 0; i < 12; i++) {
        f += cur('f', i); k += cur('k', i);
        const set = (n, t, w) => { const el = $(`[data-c="${n}"]`, bg); el.textContent = t; el.classList.toggle('warn', !!w); };
        set(`fp-${i}`, `${pc(x.vol > 0 ? (f / x.vol) * 100 : 0)}%`, x.vol > 0 && f > x.vol + 1e-9);
        set(`kp-${i}`, `${pc(x.pagu > 0 ? (k / x.pagu) * 100 : 0)}%`, k > x.pagu + 0.5);
      }
      const set = (n, t, w) => { const el = $(`[data-c="${n}"]`, bg); el.textContent = t; el.classList.toggle('warn', !!w); };
      set('tf', `${fmtVol(f)} ${x.sat}`.trim(), x.vol > 0 && f > x.vol + 1e-9); set('tk', rp(k), k > x.pagu + 0.5);
      set('sf', `${fmtVol(x.vol - f)} ${x.sat}`.trim(), x.vol > 0 && f > x.vol + 1e-9); set('sk', rp(x.pagu - k), k > x.pagu + 0.5);
      set('tfp', `${pc(x.vol > 0 ? (f / x.vol) * 100 : 0)}%`); set('tkp', `${pc(x.pagu > 0 ? (k / x.pagu) * 100 : 0)}%`);
    };
    bg.addEventListener('input', recalc);
    bg.addEventListener('focusout', (e) => { if (e.target.matches('input[name]')) { e.target.value = fmtIn(parseNum(e.target.value), e.target.name.startsWith('k')); } });
    const updPk = () => {
      let tot = 0; bg.querySelectorAll('.pk-nilai').forEach((i) => { tot += parseNum(i.value); });
      const sel = bg.querySelector('.pk-card') ? x.pagu - tot : 0, a = $('[data-c="pk-total"]', bg), b = $('[data-c="pk-sel"]', bg);
      a.textContent = rp(tot); b.textContent = rp(sel); b.classList.toggle('warn', sel < -0.5);
    };
    updPk();
    const fit = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
    bg.querySelectorAll('.pk-nama').forEach(fit);
    bg.addEventListener('change', (e) => {
      const t = e.target;
      if (!t.classList.contains('pk-dp') || !t.value) return;
      const [y, m, d] = t.value.split('-');
      t.previousElementSibling.value = `${d}/${m}/${y}`;
      t.value = '';
    });
    bg.addEventListener('input', (e) => {
      const t = e.target;
      if (t.classList.contains('pk-nama')) fit(t);
      else if (t.name && t.name.startsWith('k-') && !t.readOnly) {
        const pos = t.selectionStart, nd = t.value.slice(0, pos).replace(/\D/g, '').length;
        const d = t.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        t.value = d ? Number(d).toLocaleString('id-ID') : '';
        let c = 0, np = 0; while (np < t.value.length && c < nd) { if (/\d/.test(t.value[np])) c++; np++; }
        t.setSelectionRange(np, np);
      }
      else if (t.classList.contains('pk-nilai')) { const d = t.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); t.value = d ? Number(d).toLocaleString('id-ID') : ''; updPk(); }
      else if (t.classList.contains('pk-mulai') || t.classList.contains('pk-akhir')) {
        const d = t.value.replace(/\D/g, '').slice(0, 8);
        t.value = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
      }
    });
    bg.addEventListener('click', (e) => {
      if (e.target.closest('[data-pk-add]')) {
        const l = $('.pk-list', bg); l.insertAdjacentHTML('beforeend', pkCard({}));
        l.lastElementChild.querySelector('.pk-nama').focus();
      } else if (e.target.closest('[data-pk-del]')) { e.target.closest('.pk-card').remove(); updPk(); }
    });
    recalc();
  }

  // ------------------------------------------------------------------ halaman: pengguna
  async function pageUsers() {
    if (!isAdmin()) { location.hash = '#/dashboard'; return; }
    await loadApp();
    const r = await api('/api/admin/users');
    S.users = r.users;
    $('#app').innerHTML = shell('pengguna', 'Manajemen Pengguna', 'Akun operator e-keuangan, peran, dan status', `
      <div class="toolbar"><div class="grow"></div><button class="btn primary" data-act="user-add">${ic('plus')} Pengguna</button></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Nama</th><th>Username</th><th>NIP</th><th>Jabatan</th><th>Peran</th><th>Status</th><th>Terakhir masuk</th><th></th></tr></thead>
      <tbody>${r.users.map((u) => `<tr data-id="${u.id}"><td><b>${esc(u.nama)}</b></td><td>${esc(u.username)}</td><td class="small">${esc(u.nip)}</td><td class="small">${esc(u.jabatan)}</td>
        <td><span class="tag">${esc(u.roleLabel)}</span>${u.bagian ? `<div class="small muted">${esc(u.bagian)}</div>` : ''}</td><td>${u.aktif ? '<span class="pill up">Aktif</span>' : '<span class="pill grey">Nonaktif</span>'}</td>
        <td class="small muted">${u.terakhirMasuk ? new Date(u.terakhirMasuk).toLocaleString('id-ID') : '—'}</td>
        <td><div class="row-actions"><button class="icon-btn" title="Ubah" data-act="user-edit">${ic('edit')}</button><button class="icon-btn" title="Atur ulang kata sandi" data-act="user-pass">${ic('key')}</button>
        ${u.id !== S.session.user.id ? `<button class="icon-btn" title="Hapus" data-act="user-del">${ic('trash')}</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`);
  }
  const ROLES = [['admin', 'Administrator'], ['bendahara', 'Bendahara Pengeluaran'], ['bpp', 'Bendahara Pengeluaran Pembantu'], ['pptk', 'PPTK'], ['viewer', 'Pimpinan / Viewer']];
  function userForm(u) {
    const isNew = !u;
    const bagianBpp = [...new Set((S.app?.refs?.pejabat || []).map((x) => String(x.bagian || '').trim()).filter((b) => b && b.toLowerCase() !== 'bendahara pengeluaran'))];
    const bgU = modal(isNew ? 'Tambah Pengguna' : 'Ubah Pengguna', `
      <div class="field"><label>Nama lengkap</label><input class="input" name="nama" value="${esc(u?.nama || '')}" required></div>
      <div class="form-grid"><div class="field"><label>Username</label><input class="input" name="username" value="${esc(u?.username || '')}" required></div>
      <div class="field"><label>NIP</label><input class="input" name="nip" value="${esc(u?.nip || '')}"></div></div>
      <div class="field"><label>Jabatan</label><input class="input" name="jabatan" value="${esc(u?.jabatan || '')}"></div>
      <div class="form-grid"><div class="field"><label>Peran</label><select class="input" name="role">${ROLES.map(([v, l]) => `<option value="${v}" ${u?.role === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Status</label><select class="input" name="aktif"><option value="1">Aktif</option><option value="0" ${u && !u.aktif ? 'selected' : ''}>Nonaktif</option></select></div></div>
      <div class="field" id="usr-bagian" style="display:${u?.role === 'bpp' || u?.role === 'pptk' ? '' : 'none'}"><label id="usr-bagian-l"></label><select class="input" name="bagian"></select><span class="muted small" id="usr-bagian-h"></span></div>
      ${isNew ? '<div class="field"><label>Kata sandi awal (min. 8 karakter)</label><input class="input" type="password" name="password" autocomplete="new-password" required></div>' : ''}`,
    async (fd) => {
      const body = { nama: fd.get('nama'), username: fd.get('username'), nip: fd.get('nip'), jabatan: fd.get('jabatan'), role: fd.get('role'), bagian: ['bpp', 'pptk'].includes(fd.get('role')) ? fd.get('bagian') : '', aktif: fd.get('aktif') === '1', opd: 'Dinas Lingkungan Hidup' };
      if (['bpp', 'pptk'].includes(body.role) && !body.bagian) throw new Error(body.role === 'pptk' ? 'Pilih nama PPTK untuk akun PPTK.' : 'Pilih bidang untuk akun Bendahara Pengeluaran Pembantu.');
      if (isNew) await api('/api/admin/users', { method: 'POST', body: { ...body, password: fd.get('password') } });
      else await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body });
      toast('Data pengguna disimpan.'); render();
    });
    const pptkNames = [...new Set((S.app?.refs?.pptk || []).map((x) => String(x.nama || '').trim()).filter(Boolean))];
    const rs = $('select[name=role]', bgU), bs = $('select[name=bagian]', bgU);
    const fillBagian = () => {
      const bpp = rs.value === 'bpp', pk = rs.value === 'pptk';
      $('#usr-bagian', bgU).style.display = bpp || pk ? '' : 'none';
      $('#usr-bagian-l', bgU).textContent = pk ? 'Nama PPTK (sesuai master PPTK)' : 'Bidang / bagian (sesuai master BP/BPP)';
      $('#usr-bagian-h', bgU).textContent = pk ? 'Akun ini hanya melihat dan mengisi data sub kegiatan yang PPTK-nya sesuai nama ini.' : 'Akun ini hanya dapat melihat dan mengubah buku BKU bidang tersebut.';
      const cur = bs.dataset.cur ?? (u?.role === rs.value ? u?.bagian || '' : '');
      bs.innerHTML = `<option value="">— pilih —</option>${(pk ? pptkNames : bagianBpp).map((b) => `<option value="${esc(b)}" ${b === cur ? 'selected' : ''}>${esc(b)}</option>`).join('')}`;
      delete bs.dataset.cur;
    };
    rs.addEventListener('change', fillBagian); fillBagian();
  }


  // ------------------------------------------------------------------ halaman: pengaturan data
  const TAB_SET = [['bidang', 'Bidang'], ['pa', 'PA / KPA'], ['bp', 'BP / BPP'], ['pptk', 'PPTK']];
  const BP_BAGIAN = 'Bendahara Pengeluaran';
  const normS = (v) => String(v || '').trim().toLowerCase();
  async function pagePengaturan() {
    if (!isAdmin()) { location.hash = '#/dashboard'; return; }
    await loadApp(!S.setM);
    const r = S.app.refs;
    if (!S.setM) {
      const pej = r.pejabat.map((x) => ({ bagian: x.bagian, paNama: x.paNama || '', paNip: x.paNip || '', paJab: x.paJab || 'Kuasa Pengguna Anggaran', bpNama: x.bpNama || '', bpNip: x.bpNip || '', bpJab: x.bpJab || 'Bendahara Pengeluaran Pembantu', bpSingkat: x.bpSingkat || pencatatSingkat(x.bagian) }));
      for (const b of r.bidang) if (!pej.some((x) => normS(x.bagian) === normS(b))) pej.push({ bagian: b, paNama: '', paNip: '', paJab: 'Kuasa Pengguna Anggaran', bpNama: '', bpNip: '', bpJab: 'Bendahara Pengeluaran Pembantu', bpSingkat: pencatatSingkat(b) });
      S.setM = { pa: { nama: '', nip: '', pangkat: '', jabatan: 'Kepala Dinas Lingkungan Hidup', jabatan1: '', jabatan2: '', ...r.pa }, pejabat: pej, pptk: r.pptk.map((x) => ({ ...x, asal: x.asal || x.nama })) };
      S.setTab = S.setTab || 'bidang';
    }
    const M = S.setM, tab = S.setTab;
    const isBp = (x) => normS(x.bagian) === normS(BP_BAGIAN);
    const inp = (path, val, ph = '', cls = '') => `<input class="input ${cls}" data-p="${path}" value="${esc(val)}" placeholder="${esc(ph)}">`;
    const bidangOpts = (cur) => M.pejabat.map((x) => `<option ${normS(x.bagian) === normS(cur) ? 'selected' : ''}>${esc(x.bagian)}</option>`).join('') + (cur && !M.pejabat.some((x) => normS(x.bagian) === normS(cur)) ? `<option selected>${esc(cur)}</option>` : '');
    let body = '';
    if (tab === 'bidang') {
      body = `<div class="muted small" style="margin-bottom:10px">Daftar bagian/bidang yang dipakai pada Laporan BP/BPP. Nama harus sama dengan nama bidang pada BKU dan DPA agar BPP bidang terhubung ke pejabatnya. Bagian “${BP_BAGIAN}” bersifat tetap.</div>
        <div class="table-wrap"><table class="data"><thead><tr><th style="width:48px">No</th><th>Nama bidang / bagian</th><th>PA / KPA</th><th>BP / BPP</th><th style="width:60px"></th></tr></thead><tbody>
        ${M.pejabat.map((x, i) => `<tr><td>${i + 1}</td><td>${isBp(x) ? `<b>${esc(x.bagian)}</b>` : inp(`pejabat.${i}.bagian`, x.bagian)}</td><td class="small">${esc(isBp(x) ? M.pa.nama : x.paNama) || '—'}</td><td class="small">${esc(x.bpNama) || '—'}</td>
          <td>${isBp(x) ? '' : `<button class="icon-btn" title="Hapus" data-act="set-del" data-kind="pejabat" data-i="${i}">${ic('trash')}</button>`}</td></tr>`).join('')}</tbody></table></div>
        <div style="margin-top:12px"><button class="btn" data-act="set-add" data-kind="pejabat">${ic('plus')} Tambah bidang</button></div>`;
    } else if (tab === 'pa') {
      body = `<div class="card-h"><h2>Pengguna Anggaran (Kepala Dinas)</h2></div>
        <div class="form-grid"><div class="field"><label>Nama</label>${inp('pa.nama', M.pa.nama)}</div><div class="field"><label>NIP</label>${inp('pa.nip', M.pa.nip)}</div>
        <div class="field"><label>Pangkat / golongan</label>${inp('pa.pangkat', M.pa.pangkat, 'mis. Pembina Utama Muda / IV.c')}</div><div class="field"><label>Jabatan</label>${inp('pa.jabatan', M.pa.jabatan)}</div>
        <div class="field"><label>Jabatan baris 1 (tanda tangan SPD/RFK)</label>${inp('pa.jabatan1', M.pa.jabatan1, 'KEPALA DINAS LINGKUNGAN HIDUP')}</div><div class="field"><label>Jabatan baris 2</label>${inp('pa.jabatan2', M.pa.jabatan2, 'KABUPATEN BENGKALIS')}</div></div>
        <div class="card-h" style="margin-top:22px"><h2>Kuasa Pengguna Anggaran (KPA) per bidang</h2></div>
        <div class="table-wrap"><table class="data"><thead><tr><th>Bidang</th><th>Jabatan</th><th>Nama</th><th>NIP</th></tr></thead><tbody>
        ${M.pejabat.map((x, i) => isBp(x) ? '' : `<tr><td class="small">${esc(x.bagian)}</td><td><select class="input" data-p="pejabat.${i}.paJab"><option ${x.paJab === 'Kuasa Pengguna Anggaran' ? 'selected' : ''}>Kuasa Pengguna Anggaran</option><option ${x.paJab === 'Pengguna Anggaran' ? 'selected' : ''}>Pengguna Anggaran</option></select></td><td>${inp(`pejabat.${i}.paNama`, x.paNama)}</td><td>${inp(`pejabat.${i}.paNip`, x.paNip)}</td></tr>`).join('')}</tbody></table></div>`;
    } else if (tab === 'bp') {
      body = `<div class="table-wrap"><table class="data"><thead><tr><th>Bagian / bidang</th><th>Jabatan</th><th>Singkatan</th><th>Nama</th><th>NIP</th></tr></thead><tbody>
        ${M.pejabat.map((x, i) => `<tr><td class="small">${esc(x.bagian)}</td><td class="small">${isBp(x) ? 'Bendahara Pengeluaran (BP)' : 'Bendahara Pengeluaran Pembantu (BPP)'}</td><td>${inp(`pejabat.${i}.bpSingkat`, x.bpSingkat, 'mis. BPP PSLB3')}</td><td>${inp(`pejabat.${i}.bpNama`, x.bpNama)}</td><td>${inp(`pejabat.${i}.bpNip`, x.bpNip)}</td></tr>`).join('')}</tbody></table></div>`;
    } else {
      body = `<div class="muted small" style="margin-bottom:10px">Tarik ikon ⋮⋮ untuk mengubah urutan, atau hapus baris yang tidak dipakai. Nama bisa diubah; perubahan ikut diterapkan ke sub kegiatan pada DPA, RFK, dan laporan. Lengkapi NIP dan bidangnya, atau tambahkan PPTK baru.</div>
        <div class="table-wrap"><table class="data" id="pptk-tb"><thead><tr><th style="width:34px"></th><th style="width:48px">No</th><th>Nama PPTK</th><th>NIP</th><th>Bidang</th><th style="width:60px"></th></tr></thead><tbody>
        ${M.pptk.map((x, i) => `<tr data-i="${i}"><td class="drag" title="Tarik untuk memindahkan baris">⋮⋮</td><td>${i + 1}</td><td>${inp(`pptk.${i}.nama`, x.nama, 'Nama PPTK', 'fw600')}</td><td>${inp(`pptk.${i}.nip`, x.nip)}</td><td><select class="input" data-p="pptk.${i}.bidang"><option value="">—</option>${bidangOpts(x.bidang)}</select></td>
          <td><button class="icon-btn" title="Hapus" data-act="set-del" data-kind="pptk" data-i="${i}">${ic('trash')}</button></td></tr>`).join('')}</tbody></table></div>
        <div style="margin-top:12px"><button class="btn" data-act="set-add" data-kind="pptk">${ic('plus')} Tambah PPTK</button></div>`;
    }
    $('#app').innerHTML = shell('pengaturan', 'Pengaturan Data', 'Bidang, PA/KPA, BP/BPP, dan PPTK yang dipakai pada laporan/cetak keuangan, SPD, dan RFK', `
      <div class="toolbar"><div class="seg">${TAB_SET.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="set-tab" data-tab="${k}">${l}</button>`).join('')}</div><div class="grow"></div>
        <button class="btn" data-act="set-reset">${ic('refresh')} Batalkan perubahan</button><button class="btn primary" data-act="set-save">${ic('check')} Simpan pengaturan</button></div>
      <div class="card">${body}</div>`);
    const tb = $('#pptk-tb');
    if (tb) {
      let from = null;
      tb.querySelectorAll('td.drag').forEach((h) => {
        const tr = h.closest('tr');
        h.addEventListener('mousedown', () => { tr.draggable = true; });
        tr.addEventListener('dragstart', (e) => { from = Number(tr.dataset.i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(from)); tr.classList.add('dragging'); });
        tr.addEventListener('dragend', () => { tr.draggable = false; tr.classList.remove('dragging'); tb.querySelectorAll('.drop-above,.drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below')); });
      });
      tb.querySelectorAll('tbody tr').forEach((tr) => {
        tr.addEventListener('dragover', (e) => {
          if (from === null) return; e.preventDefault();
          const r = tr.getBoundingClientRect(), below = e.clientY > r.top + r.height / 2;
          tb.querySelectorAll('.drop-above,.drop-below').forEach((x) => x.classList.remove('drop-above', 'drop-below'));
          tr.classList.add(below ? 'drop-below' : 'drop-above');
        });
        tr.addEventListener('drop', (e) => {
          if (from === null) return; e.preventDefault();
          const r = tr.getBoundingClientRect(), below = e.clientY > r.top + r.height / 2;
          let to = Number(tr.dataset.i) + (below ? 1 : 0);
          const arr = S.setM.pptk, [it] = arr.splice(from, 1);
          if (from < to) to--;
          arr.splice(to, 0, it); from = null; render();
        });
      });
    }
    $$('[data-p]').forEach((el) => el.addEventListener('input', () => {
      const path = el.dataset.p.split('.'); let o = S.setM;
      for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
      const old = o[path[path.length - 1]], val = el.value;
      o[path[path.length - 1]] = val;
      // ganti nama bidang -> ikut ubah rujukan pada daftar PPTK
      if (path[0] === 'pejabat' && path[2] === 'bagian') for (const p of S.setM.pptk) if (normS(p.bidang) === normS(old)) p.bidang = val;
    }));
  }
  async function simpanPengaturan() {
    const M = S.setM;
    const bp = M.pejabat.find((x) => normS(x.bagian) === normS(BP_BAGIAN));
    if (bp) { bp.paNama = M.pa.nama; bp.paNip = M.pa.nip; bp.paJab = 'Pengguna Anggaran'; bp.bpJab = 'Bendahara Pengeluaran'; }
    for (const x of M.pejabat) if (!bp || x !== bp) x.bpJab = 'Bendahara Pengeluaran Pembantu';
    await api('/api/admin/pengaturan', { method: 'PUT', body: M });
    S.setM = null; resetData(); toast('Pengaturan disimpan dan diterapkan ke laporan.'); render();
  }

  // ------------------------------------------------------------------ halaman: profil akun aktif
  const fotoDariFile = (file) => new Promise((ok, no) => {
    if (!file || !/^image\//.test(file.type)) return no(new Error('Pilih berkas gambar (PNG/JPG/WEBP).'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
      const sz = Math.min(img.width, img.height), sx = (img.width - sz) / 2, sy = (img.height - sz) / 2;
      c.getContext('2d').drawImage(img, sx, sy, sz, sz, 0, 0, n, n);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => no(new Error('Gambar tidak dapat dibaca.'));
    img.src = url;
  });
  async function pageProfil() {
    const u = S.session?.user || {};
    S.fotoBaru = undefined;
    $('#app').innerHTML = shell('profil', 'Profil Saya', 'Foto dan data akun yang sedang masuk', `
      <div class="profil-grid">
        <div class="card profil-foto"><div class="avatar xl" id="pf-av">${u.foto ? `<img src="${esc(u.foto)}" alt="">` : esc(initials(u.nama))}</div>
          <b>${esc(u.nama)}</b><span class="muted small">${esc(u.roleLabel || u.role || '')}</span><span class="muted small">@${esc(u.username || '')}</span>
          <input type="file" id="pf-file" accept="image/png,image/jpeg,image/webp" hidden>
          <button class="btn" type="button" id="pf-pick">${ic('plus')} ${u.foto ? 'Ganti foto' : 'Tambah foto'}</button>
          <button class="btn" type="button" id="pf-del" ${u.foto ? '' : 'hidden'}>${ic('trash')} Hapus foto</button></div>
        <div class="card"><div class="card-h"><h2>Data profil</h2></div>
          <form id="f-profil" novalidate><div class="form-grid">
            <div class="field full"><label>Nama lengkap</label><input class="input" name="nama" value="${esc(u.nama)}" required></div>
            <div class="field"><label>NIP</label><input class="input" name="nip" value="${esc(u.nip)}"></div>
            <div class="field"><label>Pangkat / golongan</label><input class="input" name="pangkat" value="${esc(u.pangkat)}"></div>
            <div class="field full"><label>Jabatan</label><input class="input" name="jabatan" value="${esc(u.jabatan)}"></div>
            <div class="field"><label>Email</label><input class="input" type="email" name="email" value="${esc(u.email)}"></div>
            <div class="field"><label>Telepon / WhatsApp</label><input class="input" name="telepon" value="${esc(u.telepon)}"></div>
          </div><div style="margin-top:16px"><button class="btn primary" type="submit">${ic('check')} Simpan profil</button></div></form></div>
        <div class="card"><div class="card-h"><h2>Ubah kata sandi</h2></div>
          <form id="f-sandi" novalidate><div class="form-grid">
            <div class="field full"><label>Kata sandi saat ini</label><input class="input" type="password" name="lama" autocomplete="current-password"></div>
            <div class="field"><label>Kata sandi baru (min. 8 karakter)</label><input class="input" type="password" name="baru" autocomplete="new-password"></div>
            <div class="field"><label>Ulangi kata sandi baru</label><input class="input" type="password" name="ulang" autocomplete="new-password"></div>
          </div><div style="margin-top:16px"><button class="btn" type="submit">${ic('key')} Ubah kata sandi</button></div></form></div>
      </div>`);
    const av = () => { const f = S.fotoBaru === undefined ? u.foto : S.fotoBaru; $('#pf-av').innerHTML = f ? `<img src="${esc(f)}" alt="">` : esc(initials(u.nama)); $('#pf-del').hidden = !f; };
    $('#pf-pick').addEventListener('click', () => $('#pf-file').click());
    $('#pf-file').addEventListener('change', async (e) => {
      try { S.fotoBaru = await fotoDariFile(e.target.files[0]); av(); toast('Foto dipilih. Klik “Simpan profil” untuk menyimpan.'); } catch (err) { toast(err.message, true); }
    });
    $('#pf-del').addEventListener('click', () => { S.fotoBaru = ''; av(); });
    $('#f-profil').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target), body = { nama: fd.get('nama'), nip: fd.get('nip'), pangkat: fd.get('pangkat'), jabatan: fd.get('jabatan'), email: fd.get('email'), telepon: fd.get('telepon') };
      if (S.fotoBaru !== undefined) body.foto = S.fotoBaru;
      try { const r = await api('/api/auth/profile', { method: 'PATCH', body }); saveSession({ ...S.session, user: r.user }); toast('Profil disimpan.'); render(); } catch (err) { toast(err.message, true); }
    });
    $('#f-sandi').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      if (fd.get('baru') !== fd.get('ulang')) return toast('Kata sandi baru dan ulangannya tidak sama.', true);
      try { await api('/api/auth/password', { method: 'POST', body: { lama: fd.get('lama'), baru: fd.get('baru') } }); e.target.reset(); toast('Kata sandi diperbarui.'); } catch (err) { toast(err.message, true); }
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

  // ------------------------------------------------------------------ laporan RFK: tata letak lembar Excel
  // Akun BPP: unit kerja = nama bidang, penandatangan = KPA bidang (master BP/BPP); peran lain: OPD dan Kepala Dinas
  const rfkUnit = () => myBagian() ? String(myBagian()).toUpperCase() : S.rfk2.master.opd;
  const rfkKepala = () => {
    const k = S.rfk2.master.kepala || {};
    const b = myBagian();
    if (!b) return k;
    const pj = (S.app?.refs?.pejabat || []).find((x) => normS(x.bagian) === normS(b));
    if (!pj || !pj.paNama) return k;
    return { jabatan1: String(pj.paJab || 'Kuasa Pengguna Anggaran').toUpperCase(), jabatan2: String(pj.bagian).toUpperCase(), nama: pj.paNama, pangkat: '', nip: pj.paNip || '' };
  };
  const xlHead = (ctx, lines, info) => `<div class="xl-title">${lines.map((l) => `<div class="t1">${esc(l)}</div>`).join('')}
      <div class="t2">UNIT KERJA : ${esc(rfkUnit())}</div><div class="t2">KONDISI S/D TANGGAL ${esc(ctx.tgl.toUpperCase())}</div></div>
    <table class="xl-info">${info.map(([a, b]) => `<tr><td>${esc(a)}</td><td>: ${esc(b)}</td></tr>`).join('')}</table>`;
  const xlTtd = (ctx, left) => {
    const k = rfkKepala();
    return `<div class="xl-ttd${left ? ' left' : ''}"><div>Bengkalis, ${esc(ctx.tgl)}<br>${esc(k.jabatan1 || 'KEPALA DINAS LINGKUNGAN HIDUP')}<br>${esc(k.jabatan2 || 'KABUPATEN BENGKALIS')}<div class="sp"></div><b>${esc(k.nama || '')}</b>${k.pangkat ? `<br>${esc(k.pangkat)}` : ''}<br>NIP. ${esc(k.nip || '')}</div></div>`;
  };
  const xlThead = (withX) => `<thead>
    <tr><th rowspan="3" class="w-no">No</th><th rowspan="3" class="w-ur">Program / Kegiatan /  Sub Kegiatan /<br>Pekerjaan / Lokasi / Pelaksana Kegiatan</th><th rowspan="3">Jumlah<br>Anggaran</th><th rowspan="3" colspan="2">Volume</th><th rowspan="3">Bobot<br>(%)</th>
      <th colspan="6">Realisasi</th><th rowspan="2" colspan="2">Target Bulan<br>Berikutnya</th>${withX ? '<th rowspan="3" class="w-x">Nama CV/PT.<br>Nilai Kontrak (Rp.)<br>Masa Kontrak (Mulai/Akhir)<br>Waktu Pelaksanaan (HK)</th>' : ''}<th rowspan="3">Sisa<br>Anggaran</th></tr>
    <tr><th colspan="3">Fisik</th><th rowspan="2">Tertim-<br>bang<br>(%)</th><th colspan="2">Keuangan</th></tr>
    <tr><th>%</th><th colspan="2">Output</th><th>%</th><th>Rp.</th><th>Fisik (%)</th><th>Keu (%)</th></tr>
    <tr class="nums"><th>1</th><th>2</th><th>3</th><th colspan="2">4</th><th>5</th><th>6</th><th colspan="2">7</th><th>8</th><th>9</th><th>10</th><th>11</th><th>12</th>${withX ? '<th>13</th>' : ''}<th>14</th></tr></thead>`;
  /** PA/KPA sub kegiatan menurut Pengaturan Data: PPTK -> bidang -> KPA (atau PA bila bagian Bendahara Pengeluaran). */
  const paOf = (s) => {
    const r = S.app?.refs; if (!r) return s.pa;
    const n = (v) => String(v || '').trim().toLowerCase();
    const pk = r.pptk.find((p) => n(p.nama) === n(s.pptk) || (p.asal && n(p.asal) === n(s.pptk)));
    const pj = pk && r.pejabat.find((x) => n(x.bagian) === n(pk.bidang));
    if (pj?.paNama) return { label: /kuasa/i.test(pj.paJab) ? 'KPA' : 'PA', nama: pj.paNama };
    return s.pa;
  };
  const pptkNama = (nm) => { const p = (S.app?.refs?.pptk || []).find((x) => x.asal && String(x.asal).trim().toLowerCase() === String(nm || '').trim().toLowerCase()); return p ? p.nama : (nm || ''); };
  const xlLabel = (lbl, text) => lbl ? `<div class="lk"><span>${esc(lbl)}</span><span>:</span><span>${esc(text)}</span></div>` : `<div class="lr">${esc(text)}</div>`;
  // baris angka lengkap (kolom 1–14)
  const xlRow = (n, label, o = {}) => `<tr class="xl-${o.lv || 'R'}"><td class="c">${o.no ?? ''}</td><td>${label}</td><td class="num">${fmtNum(n.pagu)}</td>
    <td class="num nb-r">${fmtVol(o.vol)}</td><td class="sat">${esc(o.sat || '')}</td><td class="num">${fmtNum(o.bobot, 2)}</td><td class="num">${fmtNum(n.fisik, 2)}</td>
    <td class="num nb-r">${fmtVol(o.out)}</td><td class="sat">${esc(o.sat || '')}</td><td class="num">${fmtNum(n.tertimbang, 2)}</td><td class="num">${fmtNum(n.keu, 2)}</td><td class="num">${fmtNum(n.rp)}</td>
    <td class="num">${fmtNum(n.tFisik, 2)}</td><td class="num">${fmtNum(n.tKeu, 2)}</td>${o.withX ? `<td class="x">${o.x || ''}</td>` : ''}<td class="num">${fmtNum(n.sisa)}</td></tr>`;
  // baris keterangan (lokasi, pekerjaan, PA/PPTK) — hanya kolom uraian & volume terisi
  const xlInfo = (label, withX, o = {}) => `<tr class="xl-i"><td></td><td>${label}</td><td></td><td class="num nb-r">${o.vol ? fmtVol(o.vol) : ''}</td><td class="sat">${esc(o.sat || '')}</td><td></td><td></td><td class="nb-r"></td><td class="sat"></td>${'<td></td>'.repeat(5)}${withX ? `<td class="x">${o.x || ''}</td>` : ''}<td></td></tr>`;
  const xlTot = (t, withX) => `<tr class="xl-tot"><td></td><td>JUMLAH</td><td class="num">${fmtNum(t.pagu)}</td><td class="nb-r"></td><td class="sat"></td><td></td><td class="num">${fmtNum(t.fisik, 2)}</td><td class="nb-r"></td><td class="sat"></td><td></td>
    <td class="num">${fmtNum(t.keu, 2)}</td><td class="num">${fmtNum(t.rp)}</td><td class="num">${fmtNum(t.tFisik, 2)}</td><td class="num">${fmtNum(t.tKeu, 2)}</td>${withX ? '<td></td>' : ''}<td class="num">${fmtNum(t.sisa)}</td></tr>`;
  function rfkXlTable(t, { detail, withX }) {
    const rows = []; let grpStart = 0;
    t.programs.forEach((p, pi) => {
      rows.push(xlRow(p, detail ? xlLabel('Program', p.nama) : xlLabel(null, `Program ${p.nama}`), { lv: 'P', no: pi + 1, vol: p.vol, sat: p.sat, bobot: p.bobot, withX }));
      for (const k of p.kids) {
        rows.push(xlRow(k, detail ? xlLabel('Kegiatan', k.nama) : xlLabel(null, k.nama), { lv: 'K', vol: k.vol, sat: k.sat, bobot: k.bobot, withX }));
        for (const s of k.kids) {
          rows.push(xlRow(s, detail ? xlLabel('Sub Kegiatan', s.nama) : xlLabel(null, s.nama), { lv: 'S', vol: s.vol, sat: s.sat, bobot: s.bobot, withX }));
          if (!detail) continue;
          rows.push(xlInfo(xlLabel('Lokasi', s.lokasi || ''), withX));
          const nameIdx = rows.length; let paIdx = -1;
          rows.push(xlInfo('<div class="lr">Nama Pekerjaan</div>', withX));
          for (const r of s.kids) {
            rows.push(xlRow(r, xlLabel(null, r.nama), { vol: r.vol, sat: r.sat, out: r.output, bobot: r.bobot, withX }));
            for (const pk of r.pekerjaan || []) rows.push(xlInfo(`<div class="lr pk">${pk.selesai ? '☑' : '☐'}&nbsp; ${esc(pk.nama)}</div>`, withX, { vol: pk.vol, sat: pk.sat, x: (pk.x || []).map(esc).join('<br>') }));
          }
          { const pa = paOf(s); if (pa?.nama) { paIdx = rows.length; rows.push(xlInfo(xlLabel(pa.label || 'PA', pa.nama), withX)); } }
          rows.push(xlInfo(xlLabel('PPTK', pptkNama(s.pptk)), withX));
          rows.push(`<tr class="xl-gap">${Array.from({ length: withX ? 16 : 15 }, (_, i) => (i === 3 || i === 7 ? '<td class="nb-r"></td>' : i === 4 || i === 8 ? '<td class="sat"></td>' : '<td></td>')).join('')}</tr>`);
          grpStart = rows.length;
        }
      }
    });
    return `<table class="xl${detail ? ' detail' : ''}">${xlThead(withX)}<tbody>${rows.join('')}${xlTot(t, withX)}</tbody><tfoot><tr class="xl-end"><td colspan="${withX ? 16 : 15}"></td></tr></tfoot></table>`;
  }

  // Akun BPP tidak memakai tiga lembar RFK ini (cakupan seluruh dinas / gaji)
  const BPP_HIDE_RFK = ['rfk-tanpa-gaji', 'rfk-gaji', 'rfk-rekap-jenis'];
  const REPORTS = [
    // --- Laporan BP/BPP (sumber: dokumen anggaran & BKU)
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

    // --- Laporan RFK: format cetak sesuai lembar Excel RFK APBD (A4), dihitung dari input realisasi s.d. bulan dipilih
    { id: 'rfk-resume', rfk: true, grp: 'Format Cetak RFK', judul: 'Resume RFK', desc: 'Pagu, realisasi fisik & keuangan (di luar gaji, gaji, keseluruhan), dan progres pengadaan', o: 'portrait', bulan: true, noKop: true, cls: 'rs-paper', margin: '8mm 24mm 10mm 24mm',
      body: (d, ctx) => {
        const all = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan);
        const ng = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan, { filter: (s) => !RC.isGaji(s) });
        const g = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan, { filter: RC.isGaji });
        const bpp = !!myBagian(); // BPP: bidang tidak punya belanja gaji/TPP; paket pengadaan dihitung dari pekerjaan rekening bidangnya
        let pg = S.rfk2.master.pengadaan || {};
        if (bpp) {
          const pk = (S.rfk2.master.items || []).filter((x) => x.lv === 'R').flatMap((x) => x.pekerjaan || []);
          const sel = pk.filter((x) => x.selesai).length;
          pg = { paket: pk.length, dilaksanakan: sel, sedang: pk.length - sel, catatan: '' };
        }
        const m2 = (v) => (Number(v) || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const m0 = (v) => (Number(v) || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 });
        // baris: [huruf, uraian, nilai, satuan, kelas nilai]
        const ln = (huruf, a, b, u = '', cls = '') => `<tr><td></td><td>${huruf}</td><td>${a}</td><td class="eq">${b === null ? '' : '='}</td><td class="num${cls}">${b ?? ''}</td><td class="un">${u}</td></tr>`;
        const grp = (t, bold) => ln('', '- Realisasi Fisik (%)', pc(t.fisik), '%', bold ? ' b' : '') + ln('', '- Realisasi Keuangan (%)', pc(t.keu), '%', bold ? ' b' : '')
          + ln('', '- Realisasi Keuangan (Rp.)', bold ? m0(t.rp) : m2(t.rp), '', ` ul${bold ? ' b' : ''}`) + ln('', '- Sisa Anggaran', m2(t.sisa));
        const pkt = (a, v) => `<tr><td></td><td></td><td>${a}</td><td class="eq">=</td><td class="num pk" colspan="2"><span>${fmtVol(v)}</span><i>paket</i></td></tr>`;
        const gap = '<tr class="gap"><td colspan="6"></td></tr>';
        return `<img class="rs-kop" src="/kop-dlh.png" alt="Kop surat Dinas Lingkungan Hidup Kabupaten Bengkalis">
          <div class="rs-title"><div>RESUME LAPORAN REALISASI FISIK DAN KEUANGAN</div><div>${esc(rfkUnit())} KABUPATEN BENGKALIS</div><div>KONDISI S/D TANGGAL ${esc(ctx.tgl.toUpperCase())}</div></div>
          <table class="xl-resume"><colgroup><col style="width:7mm"><col style="width:5.5mm"><col><col style="width:6mm"><col style="width:33mm"><col style="width:6mm"></colgroup><tbody>
          <tr><td><b>1.</b></td><td colspan="5"><b>Jumlah Pagu Anggaran</b></td></tr>
          ${bpp ? '' : ln('a.', 'Jumlah Anggaran Belanja Gaji dan TPP', m2(g.pagu))}${ln(bpp ? '' : 'b.', 'Jumlah Anggaran Belanja Program/Kegiatan/Sub Kegiatan', m2(bpp ? all.pagu : ng.pagu), '', bpp ? '' : ' ul')}
          ${bpp ? '' : `<tr><td></td><td></td><td><b>Total Pagu Anggaran</b></td><td></td><td class="num b">${m2(all.pagu)}</td><td></td></tr>`}
          <tr><td></td><td></td><td colspan="4">Terdiri dari : ${all.nProgram} Program dan ${all.nKegiatan} Kegiatan / ${all.nSub} Sub Kegiatan</td></tr>
          ${gap}
          <tr><td><b>2.</b></td><td colspan="5"><b>Realisasi Fisik dan Keuangan</b></td></tr>
          ${bpp ? `<tr><td></td><td></td><td colspan="4">Belanja Program/Kegiatan/Sub Kegiatan</td></tr>${grp(all, true)}` : `<tr><td></td><td>a.</td><td colspan="4">Belanja Program/Kegiatan/Sub Kegiatan (Diluar Gaji dan TPP)</td></tr>${grp(ng)}
          ${gap}
          <tr><td></td><td>b.</td><td colspan="4">Belanja Gaji dan TPP</td></tr>${grp(g)}
          ${gap}
          <tr><td></td><td>c.</td><td colspan="4">Belanja Keseluruhan</td></tr>${grp(all, true)}`}
          ${gap}
          <tr><td><b>3.</b></td><td colspan="5"><b>Progres Pengadaan Barang/Jasa</b></td></tr>
          <tr><td></td><td>a.</td><td colspan="4">Paket Penyedia Terumumkan yang bersumber dari APBD</td></tr>
          ${pkt('- Jumlah Keseluruhan Paket Penyedia Terumumkan', pg.paket)}${pkt('- Jumlah PL yang telah dilaksanakan', pg.dilaksanakan)}${pkt('- Jumlah PL yang sedang dilaksanakan', pg.sedang)}
          ${pg.catatan ? `<tr><td></td><td></td><td colspan="4" class="note">${esc(pg.catatan)}</td></tr>` : ''}
          <tr><td></td><td>b.</td><td colspan="4">Pengadaan Langsung (PL) yang bersumber dari DAK</td></tr></tbody></table>`;
      }, ttd: (ctx) => { const k = rfkKepala(); return `<div class="rs-ttd">Bengkalis, ${esc(ctx.tgl)}<br>${myBagian() ? '' : '&nbsp;'}${esc(k.jabatan1 || 'KEPALA DINAS LINGKUNGAN HIDUP')}<br>${esc(k.jabatan2 || 'KABUPATEN BENGKALIS')}<div class="sp"></div><b>${esc(k.nama || '')}</b>${k.pangkat ? `<br>${esc(k.pangkat)}` : ''}<br>NIP. ${esc(k.nip || '')}</div>`; } },
    { id: 'rfk-lengkap', rfk: true, grp: 'Format Cetak RFK', judul: 'RFK (Program, Kegiatan, Sub Kegiatan & Rekening)', desc: 'Lembar "RFK": seluruh belanja termasuk gaji & TPP, sampai rincian rekening, pekerjaan, lokasi, PA/KPA, dan PPTK', o: 'landscape', bulan: true, noKop: true, cls: 'rfk9',
      body: (d, ctx) => {
        const t = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan);
        return xlHead(ctx, ['LAPORAN REALISASI FISIK DAN KEUANGAN', `BELANJA OPERASIONAL SUB KEGIATAN APBD KABUPATEN BENGKALIS TAHUN ANGGARAN ${S.rfk2.master.tahun}`], [
          ['Jumlah Dana DPA-SKPD', `Rp. ${rp(t.pagu)}`], ['Jumlah Kegiatan', `${t.nKegiatan} Kegiatan / ${t.nSub} Sub Kegiatan`],
          ['Realisasi Fisik', `${pc(t.fisik)} %`], ['Realisasi Keuangan', `${pc(t.keu)} %`], ['( Rp. )', `Rp. ${rp(t.rp)}`]])
          + rfkXlTable(t, { detail: true, withX: true });
      }, ttd: (ctx) => xlTtd(ctx) },
    { id: 'rfk-tanpa-gaji', rfk: true, grp: 'Format Cetak RFK', judul: 'RFK (di Luar Gaji & TPP)', desc: 'Lembar "RFK (2)": ringkas per program, kegiatan, dan sub kegiatan tanpa belanja gaji dan TPP', o: 'landscape', bulan: true, noKop: true,
      body: (d, ctx) => {
        const t = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan, { filter: (s) => !RC.isGaji(s) });
        return xlHead(ctx, ['LAPORAN REALISASI FISIK DAN KEUANGAN', `BELANJA OPERASIONAL KEGIATAN APBD KABUPATEN BENGKALIS TAHUN ANGGARAN ${S.rfk2.master.tahun}`], [
          ['Jumlah Dana DPA-SKPD', `Rp. ${rp(t.pagu)} (diluar Gaji dan TPP)`], ['Jumlah Kegiatan', `${t.nKegiatan} Kegiatan / ${t.nSub} Sub Kegiatan`],
          ['Realisasi Fisik', `${pc(t.fisik)} %`], ['Realisasi Keuangan', `${pc(t.keu)} %`], ['( Rp. )', `Rp. ${rp(t.rp)}`]])
          + rfkXlTable(t, { detail: false, withX: false });
      }, ttd: (ctx) => xlTtd(ctx) },
    { id: 'rfk-gaji', rfk: true, grp: 'Format Cetak RFK', judul: 'RFK Gaji & TPP', desc: 'Lembar "GAJI": realisasi per rekening belanja gaji dan tunjangan ASN', o: 'landscape', bulan: true, noKop: true,
      body: (d, ctx) => {
        const t = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan, { filter: RC.isGaji });
        const s = t.subs[0] || { kids: [], pagu: 0, rp: 0, fisik: 0, keu: 0, sisa: 0 };
        const rows = s.kids.map((r) => xlRow(r, xlLabel(null, r.nama), { vol: r.vol, sat: r.sat, out: r.output, bobot: r.bobot }));
        return xlHead(ctx, ['LAPORAN REALISASI FISIK DAN KEUANGAN', 'SUB KEGIATAN PENYEDIAAN GAJI DAN TUNJANGAN ASN'], [
          ['Jumlah Dana DPA-SKPD', `Rp. ${rp(s.pagu)}`], ['Realisasi Fisik', `${pc(s.fisik)} %`], ['Realisasi Keuangan', `${pc(s.keu)} %`], ['( Rp. )', `Rp. ${rp(s.rp)}`]])
          + `<table class="xl">${xlThead(false)}<tbody>${rows.join('')}${xlTot(s, false)}</tbody></table>`;
      }, ttd: (ctx) => xlTtd(ctx) },
    { id: 'rfk-rekap-jenis', rfk: true, grp: 'Format Cetak RFK', judul: 'Rekap Jenis Belanja', desc: 'Lembar "REKAP JENIS BELANJA": operasi, modal, tak terduga, dan transfer', o: 'landscape', bulan: true, noKop: true,
      body: (d, ctx) => {
        const t = RC.compute(S.rfk2.master, S.rfk2.idx, ctx.bulan);
        const j = RC.rekapJenis(t);
        return xlHead(ctx, ['REKAPITULASI REALISASI FISIK DAN KEUANGAN', 'BERDASARKAN JENIS BELANJA'], [
          ['Jumlah Dana DPA-SKPD', `Rp. ${rp(t.pagu)}`], ['Realisasi Fisik', `${pc(t.fisik)} %`], ['Realisasi Keuangan', `${pc(t.keu)} %`], ['( Rp. )', `Rp. ${rp(t.rp)}`]])
          + `<table class="xl rekap"><thead><tr><th rowspan="3">No</th><th rowspan="3">Uraian</th><th rowspan="3">Dana<br>Anggaran</th><th rowspan="3">Bobot<br>(%)</th><th colspan="4">Realisasi</th></tr>
            <tr><th>Fisik</th><th rowspan="2">Tertim-<br>bang<br>(%)</th><th colspan="2">Keuangan</th></tr><tr><th>%</th><th>%</th><th>Rp.</th></tr>
            <tr class="nums"><th>1</th><th>2</th><th>3</th><th>5</th><th>6</th><th>8</th><th>9</th><th>10</th></tr></thead><tbody>
            ${j.rows.map((x, i) => `<tr class="xl-S"><td class="c">${i + 1}</td><td>${esc(x.nama)}</td><td class="num">${fmtNum(x.pagu)}</td><td class="num">${fmtNum(x.bobot, 2)}</td><td class="num">${fmtNum(x.fisik, 2)}</td><td class="num">${fmtNum(x.tertimbang, 2)}</td><td class="num">${fmtNum(x.keu, 2)}</td><td class="num">${fmtNum(x.rp)}</td></tr>`).join('')}
            <tr class="xl-tot"><td></td><td>JUMLAH</td><td class="num">${fmtNum(j.pagu)}</td><td class="num">${fmtNum(100, 2)}</td><td class="num">${fmtNum(j.tertimbang, 2)}</td><td class="num">${fmtNum(j.tertimbang, 2)}</td><td class="num">${fmtNum(j.keu, 2)}</td><td class="num">${fmtNum(j.rp)}</td></tr></tbody></table>`;
      }, ttd: (ctx) => xlTtd(ctx) },
  ];

  // Laporan BP/BPP format baku (modul lapbp.js): diurutkan sesuai nomor pada paket format
  for (const r of (window.LapBP?.LIST || []).slice().reverse()) {
    REPORTS.unshift({ id: r.id, bp: true, grp: 'Laporan BP/BPP (format baku)', judul: r.judul, desc: r.desc, o: r.o || 'portrait', noKop: true, noTitle: true, needSppd: !!r.sppd, cls: 'bx-paper', margin: r.o === 'landscape' ? '25.9pt 47.7pt 24pt 35.7pt' : '34pt 28.4pt 28pt',
      body: (d, ctx) => r.render(d, ctx), ttd: () => '' });
  }

  // ------------------------------------------------------------------ halaman: katalog laporan & laporan RFK
  // ---- Laporan RFK untuk akun Kadis di ponsel: tampilan layar tegak (bukan pratinjau cetak/PDF)
  async function pageRfkHp(mode) {
    const d = await loadApp(), r = await loadRfk2();
    const bln = S.rfkHpBulan || S.rfkCetakBulan || lastBulan(r) || 1;
    const pptkMode = mode === 'pptk';
    const tab = pptkMode || S.rfkHpTab === 'bidang' ? 'bidang' : 'resume';
    const all = RC.compute(r.master, r.idx, bln);
    const ng = RC.compute(r.master, r.idx, bln, { filter: (x) => !RC.isGaji(x) });
    const gj = RC.compute(r.master, r.idx, bln, { filter: RC.isGaji });
    const n0 = (v) => (Number(v) || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 });
    const bar = (v, cls = '') => `<div class="rh-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, Number(v) || 0)).toFixed(1)}%"></i></div>`;
    const tgl = `s.d. ${BULAN[bln - 1]} ${esc(String(d.meta?.tahun || ''))}`;
    const blok = (judul, t, tebal) => `<div class="rh-card${tebal ? ' rh-strong' : ''}"><div class="rh-h">${judul}</div>
      <div class="rh-pagu"><span>Pagu</span><b>Rp ${n0(t.pagu)}</b></div>
      <div class="rh-row"><span>Fisik</span><b>${pc(t.fisik)}%</b></div>${bar(t.fisik, 'fis')}
      <div class="rh-row"><span>Keuangan</span><b>${pc(t.keu)}%</b></div>${bar(t.keu)}
      <div class="rh-kv"><span>Realisasi</span><b>Rp ${n0(t.rp)}</b></div><div class="rh-kv"><span>Sisa anggaran</span><b>Rp ${n0(t.sisa)}</b></div></div>`;
    const pg = r.master.pengadaan || {};
    let isi;
    if (tab === 'resume') {
      isi = `<div class="rh-card rh-strong"><div class="rh-h">Jumlah Pagu Anggaran</div>
        <div class="rh-kv"><span>Gaji dan TPP</span><b>Rp ${n0(gj.pagu)}</b></div><div class="rh-kv"><span>Program/Kegiatan/Sub Kegiatan</span><b>Rp ${n0(ng.pagu)}</b></div>
        <div class="rh-pagu"><span>Total Pagu</span><b>Rp ${n0(all.pagu)}</b></div>
        <p class="rh-note">${all.nProgram} Program · ${all.nKegiatan} Kegiatan · ${all.nSub} Sub Kegiatan</p></div>
        ${blok('Belanja Keseluruhan', all, true)}${blok('Di luar Gaji dan TPP', ng)}${blok('Belanja Gaji dan TPP', gj)}
        <div class="rh-card"><div class="rh-h">Progres Pengadaan Barang/Jasa</div>
        <div class="rh-kv"><span>Paket penyedia terumumkan</span><b>${fmtVol(pg.paket)} paket</b></div><div class="rh-kv"><span>PL telah dilaksanakan</span><b>${fmtVol(pg.dilaksanakan)} paket</b></div>
        <div class="rh-kv"><span>PL sedang dilaksanakan</span><b>${fmtVol(pg.sedang)} paket</b></div>${pg.catatan ? `<p class="rh-note">${esc(pg.catatan)}</p>` : ''}</div>`;
    } else {
      const bidOf = new Map((d.subkegiatan || []).map((x) => [x.kode, x.bidang]));
      const grp = new Map();
      for (const sb of all.subs) {
        const nm = pptkMode ? (String(sb.pptk || '').trim() || 'PPTK belum ditetapkan') : bidSingkat(bidOf.get(sb.kode) || (RC.isGaji(sb) ? 'Sekretariat' : 'Lainnya'));
        if (!grp.has(nm)) grp.set(nm, []);
        grp.get(nm).push(sb);
      }
      const ord = ['Sekretariat', 'Taling', 'PSLB3', 'TPKLH', 'PPKLH'];
      const rank = (n) => { const i = ord.indexOf(n); return i < 0 ? 99 : i; };
      const sumPagu = (e) => e[1].reduce((a, x) => a + x.pagu, 0);
      isi = [...grp.entries()].sort((a, b) => pptkMode ? sumPagu(b) - sumPagu(a) : rank(a[0]) - rank(b[0])).map(([nm, subs]) => {
        const pagu = subs.reduce((a, x) => a + x.pagu, 0), rpv = subs.reduce((a, x) => a + x.rp, 0), fis = pagu > 0 ? subs.reduce((a, x) => a + x.fisik * x.pagu, 0) / pagu : 0, keu = pagu > 0 ? rpv / pagu * 100 : 0;
        return `<details class="rh-bid"${grp.size === 1 ? ' open' : ''}><summary><div class="rh-bn"><b>${esc(nm)}</b><span>${subs.length} sub kegiatan · Rp ${n0(pagu)}</span></div>
          <div class="rh-sm"><span>Fisik ${pc(fis)}%</span>${bar(fis, 'fis')}<span>Keu ${pc(keu)}%</span>${bar(keu)}</div></summary>
          <div class="rh-subs">${subs.sort((a, b) => b.pagu - a.pagu).map((x) => `<div class="rh-sub"><div class="rh-sn">${esc(x.nama)}</div>
            <div class="rh-row"><span>Fisik</span><b>${pc(x.fisik)}%</b></div>${bar(x.fisik, 'fis')}<div class="rh-row"><span>Keuangan</span><b>${pc(x.keu)}%</b></div>${bar(x.keu)}
            <div class="rh-kv"><span>Pagu</span><b>Rp ${n0(x.pagu)}</b></div><div class="rh-kv"><span>Realisasi</span><b>Rp ${n0(x.rp)}</b></div><div class="rh-kv"><span>Sisa</span><b>Rp ${n0(x.sisa)}</b></div></div>`).join('')}</div></details>`;
      }).join('') || '<p class="rh-note">Belum ada data.</p>';
    }
    $('#app').innerHTML = shell(pptkMode ? 'pptk' : 'laporan-rfk', pptkMode ? 'PPTK' : 'Laporan RFK', `${pptkMode ? 'Realisasi fisik dan keuangan sub kegiatan per PPTK' : 'Realisasi fisik dan keuangan'} ${tgl}`, `<div class="rh">
      <div class="rh-top"><select class="input" id="rh-bln">${BULAN.map((n, i) => `<option value="${i + 1}" ${i + 1 === bln ? 'selected' : ''}>${n}</option>`).join('')}</select>
      ${pptkMode ? '' : `<div class="seg"><button class="${tab === 'resume' ? 'on' : ''}" data-rh="resume">Resume</button><button class="${tab === 'bidang' ? 'on' : ''}" data-rh="bidang">Per Bidang</button></div>`}</div>${isi}</div>`);
    $('#rh-bln').addEventListener('change', (e) => { S.rfkHpBulan = Number(e.target.value); pageRfkHp(mode); });
    $$('[data-rh]').forEach((b) => b.addEventListener('click', () => { S.rfkHpTab = b.dataset.rh; pageRfkHp(mode); }));
  }

  async function pageCatalog(rfkMode) {
    if (rfkMode && kadisM()) return pageRfkHp();
    const d = await loadApp();
    let r2 = null;
    if (rfkMode) r2 = await loadRfk2();
    const HIDE_GRP = ['Penatausahaan & Pembukuan', 'Jurnal & Laporan Keuangan'];
    const list = REPORTS.filter((r) => !!r.rfk === !!rfkMode && !HIDE_GRP.includes(r.grp) && !(myBagian() && BPP_HIDE_RFK.includes(r.id)));
    const groups = [...new Set(list.map((r) => r.grp))];
    const saved = new Set((r2?.real || []).filter((x) => x[2] || x[3]).map((x) => x[1]));
    const defBulan = r2 ? (S.rfkCetakBulan || lastBulan(r2)) : 0;
    const meta = (r) => r.rfk ? 'Realisasi s.d. bulan dipilih' : `Periode ${esc(d.meta.periode)}`;
    const body = groups.map((g) => `<div class="rep-group"><h3>${esc(g)}</h3><div class="rep-list">${list.filter((r) => r.grp === g).map((r) => `
      <div class="rep${r.rfk ? '' : ' nb'}" data-rep="${r.id}"><div class="ic clk" data-act="rep-view" title="Pratinjau">${ic(r.rfk ? 'rfkrep' : 'doc')}</div>
        <div${r.rfk ? ' class="clk" data-act="rep-view" title="Buka pratinjau"' : ''}><b>${esc(r.judul)}</b><p>${esc(r.desc)}</p></div>
        ${r.rfk ? `<div class="acts">${r.bulan ? `<select class="input" data-bulan style="width:150px;height:36px">${BULAN.map((n, i) => `<option value="${i + 1}" ${i + 1 === defBulan ? 'selected' : ''}>${n}${saved.has(i + 1) ? ' ✓' : ''}</option>`).join('')}</select>` : ''}</div>` : ''}</div>`).join('')}</div></div>`).join('');
    $('#app').innerHTML = shell(rfkMode ? 'laporan-rfk' : 'laporan', rfkMode ? 'Laporan RFK' : lapLabel(),
      rfkMode ? 'Format cetak Laporan Realisasi Fisik dan Keuangan sesuai lembar Excel RFK (A4)' : 'Laporan, buku pembantu, dan jurnal Bendahara Pengeluaran / Bendahara Pengeluaran Pembantu', body);
    { const last = S.lastRep && $(`.rep[data-rep="${S.lastRep}"]`); if (last) { last.classList.add('rep-last'); last.scrollIntoView({ block: 'center' }); } }
    $$('[data-bulan]').forEach((el) => el.addEventListener('change', (e) => { S.rfkCetakBulan = Number(e.target.value); $$('[data-bulan]').forEach((o) => { o.value = e.target.value; }); }));
  }
  const repUrl = (row, auto) => { const id = row.dataset.rep; const b = $('[data-bulan]', row)?.value; return `#/cetak/${id}?${b ? `bulan=${b}&` : ''}${auto ? 'auto=1' : ''}`; };

  // ------------------------------------------------------------------ halaman: cetak
  /** Pratinjau layar per halaman A4: tabel utama dipecah per baris (kepala tabel diulang), sama seperti hasil cetak. */
  function paginatePreview(paper, orient) {
    try {
      // beberapa blok halaman (mis. satu PPTK per halaman, laporan 32): tiap blok dipaginasi sendiri-sendiri
      const blks = [...paper.querySelectorAll(':scope > .bx-l32')];
      if (blks.length > 1) {
        let anchor = paper;
        blks.forEach((b, k) => {
          const sh = paper.cloneNode(true);
          [...sh.querySelectorAll(':scope > .bx-l32')].forEach((x, i) => { if (i !== k) x.remove(); });
          anchor.after(sh); paginatePreview(sh, orient); anchor = sh.nextElementSibling || sh;
        });
        paper.classList.add('pv-src');
        const nos = [...document.querySelectorAll('.pv-pages .pv-no')]; nos.forEach((f, i) => { f.textContent = `${i + 1}/${nos.length}`; });
        return;
      }
      const PT = 96 / 72, pageH = (orient === 'portrait' ? 841.9 : 595.3) * PT;
      const cs = getComputedStyle(paper), padT = parseFloat(cs.paddingTop), padB = parseFloat(cs.paddingBottom);
      const H = pageH - padT - padB, pr = paper.getBoundingClientRect();
      let t = null, n = 0;
      paper.querySelectorAll('table').forEach((x) => { const c = x.tBodies[0]?.rows.length || 0; if (c > n) { n = c; t = x; } });
      const padR = parseFloat(cs.paddingRight), place = (f) => { f.style.right = padR + 'px'; f.style.bottom = 'auto'; f.style.top = (pageH - padB + 2 * PT) + 'px'; };
      const sheetOf = (pg, total, keep) => {
        const c = paper.cloneNode(true); c.classList.add('pv-sheet'); c.style.height = pageH + 'px'; c.style.minHeight = '0'; c.style.margin = '14px auto';
        if (t) {
          const ct = c.querySelectorAll('table')[[...paper.querySelectorAll('table')].indexOf(t)];
          [...ct.tBodies[0].rows].forEach((r, i) => { if (i < keep[0] || i >= keep[1]) r.remove(); });
          for (let nd = ct; nd && nd !== c; nd = nd.parentElement) {
            if (pg > 0) while (nd.previousElementSibling) nd.previousElementSibling.remove();
            if (pg < total - 1 || keep.noTtd) while (nd.nextElementSibling) nd.nextElementSibling.remove();
          }
          if (pg > 0) ct.style.marginTop = '0';
        }
        const f = document.createElement('div'); f.className = 'pv-no'; f.textContent = (pg + 1) + '/' + total; place(f); c.append(f);
        return c;
      };
      const host = document.createElement('div'); host.className = 'pv-pages';
      const brk = paper.querySelector('.pgbrk');
      if (brk) {
        // halaman ditentukan tetap (penanda .pgbrk = awal halaman berikutnya)
        [0, 1].forEach((pg) => {
          const c = paper.cloneNode(true); c.classList.add('pv-sheet'); c.style.height = pageH + 'px'; c.style.minHeight = '0'; c.style.margin = '14px auto';
          const m = c.querySelector('.pgbrk');
          for (let nd = m; nd && nd !== c; nd = nd.parentElement) {
            if (pg === 1) while (nd.previousElementSibling) nd.previousElementSibling.remove();
            else { while (nd.nextElementSibling) nd.nextElementSibling.remove(); if (nd === m) nd.remove(); }
          }
          const f = document.createElement('div'); f.className = 'pv-no'; f.textContent = (pg + 1) + '/2'; place(f); c.append(f); host.append(c);
        });
      } else if (!t || paper.scrollHeight <= pageH + 2) { const c = paper.cloneNode(true); c.classList.add('pv-sheet'); c.style.height = pageH + 'px'; c.style.minHeight = '0'; c.style.margin = '14px auto'; const f = document.createElement('div'); f.className = 'pv-no'; f.textContent = '1/1'; place(f); c.append(f); host.append(c); }
      else {
        const rows = [...t.tBodies[0].rows], tr = t.getBoundingClientRect(), headH = t.tHead ? t.tHead.getBoundingClientRect().height : 0;
        const top0 = pr.top + padT;
        const rb = rows.map((r) => { const b = r.getBoundingClientRect(); return [b.top, b.bottom]; });
        const afterH = Math.max(0, pr.top + paper.scrollHeight - padB - tr.bottom);
        const ranges = []; let i = 0, start = pr.top + padT, limit = top0 + H;
        while (i < rows.length) {
          const s = i; const base = ranges.length ? rb[i][0] - headH : rb[i][0] - (rb[i][0] - tr.top) ; // posisi awal konten halaman
          const lim = ranges.length ? rb[i][0] - headH + H : top0 + H;
          while (i < rows.length && rb[i][1] <= lim + 0.5) i++;
          if (i === s) i++;
          { let j = i; while (j > s + 1 && j < rows.length && rows[j - 1].classList.contains('kt')) j--; if (j > s + 1 || (j === s + 1 && !rows[s].classList.contains('kt'))) i = j; }
          ranges.push([s, i]);
        }
        const last = ranges[ranges.length - 1], lastBottom = rb[last[1] - 1][1], lastTop = ranges.length > 1 ? rb[last[0]][0] - headH : top0;
        let extra = false; if (lastBottom + afterH > lastTop + H + 0.5) extra = true;
        const total = ranges.length + (extra ? 1 : 0);
        ranges.forEach((rg, k) => { const kp = [rg[0], rg[1]]; if (extra) kp.noTtd = true; host.append(sheetOf(k, total, kp)); });
        if (extra) { const kp = [rows.length, rows.length]; host.append(sheetOf(total - 1, total, kp)); }
      }
      paper.classList.add('pv-src'); paper.after(host);
    } catch (e) { console.warn('paginatePreview', e); }
  }

  async function pageCetak(id, params) {
    const rep = REPORTS.find((r) => r.id === id);
    S.lastRep = id;
    if (kadisM() && rep && rep.rfk) { location.hash = '#/laporan-rfk'; return; }
    if (!rep || (myBagian() && BPP_HIDE_RFK.includes(id))) { location.hash = rep && rep.rfk ? '#/laporan-rfk' : '#/laporan'; return; }
    const d = await loadApp();
    const ctx = {};
    if (rep.bp) {
      ctx.buku = bukuEff();
      ctx.tgl = params.get('tgl') || window.LapBP.tglTutupDefault(d.lap?.periode || '');
      ctx.sub = params.get('sub') || ''; ctx.rek = params.get('rek') || ''; ctx.jenis = params.get('jenis') || ''; ctx.pptk = params.get('pptk') || '';
    }
    if (rep.needSppd) {
      try {
        const [sp, pg] = await Promise.all([api('/api/penatausahaan/sppd'), api('/api/penatausahaan/sppd-master/pegawai')]);
        ctx.sppd = sp.rows || []; ctx.pegawai = pg.rows || [];
      } catch (e) { ctx.sppd = null; }
    }
    if (rep.rfk) {
      const r2 = await loadRfk2();
      ctx.bulan = Math.min(12, Math.max(1, Number(params.get('bulan')) || lastBulan(r2)));
      ctx.tgl = params.get('tgl') || tglAkhir(r2.master.tahun, ctx.bulan);
    }
    const paper = 'A4';
    const orient = params.get('o') || rep.o || 'landscape';
    document.title = rep.bp && d.lap?.periode ? `${rep.judul.replace(/^\d+[a-z]?\.\s*/i, '')} · ${BULAN[Number(d.lap.periode.slice(5, 7)) - 1]} ${d.lap.periode.slice(0, 4)}` : `${rep.judul} · e-keuangan`;
    const back = rep.rfk ? '#/laporan-rfk' : '#/laporan';
    const title = rep.noTitle || rep.noKop ? '' : `<div class="doc-title">${esc(rep.title ? rep.title() : rep.judul)}</div><div class="doc-sub">${esc(d.meta.opd.toUpperCase())} — Periode ${esc(d.meta.periode)}</div>`;
    $('#app').innerHTML = `<div class="print-page">
      <div class="print-bar"><a class="btn" href="${back}">${ic('back')} Kembali</a><b>${esc(rep.judul)}</b><div class="grow"></div>
        ${rep.bp ? `<label class="small muted"${myBagian() ? ' style="display:none"' : ''}>Akun</label><select class="input" id="pp-akun" style="width:250px;height:36px${myBagian() ? ';display:none' : ''}">${(myBagian() ? [myBagian()] : ['BP', ...(d.ibku?.pencatat || []).filter((p) => !window.LapBP.isBpBook(p)).sort()]).map((b) => `<option value="${esc(b)}" ${b === ctx.buku ? 'selected' : ''}>${esc(b === 'BP' ? 'Bendahara Pengeluaran (BP)' : b)}</option>`).join('')}</select>
          <label class="small muted">Bulan</label><select class="input" id="pp-bln" style="width:150px;height:36px">${(d.ibku?.bulan || []).map((m) => `<option value="${m}" ${m === d.lap?.periode ? 'selected' : ''}>${BULAN[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</option>`).join('')}</select>
          <label class="small muted">Tanggal tutup</label><input class="input" id="pp-tgl-bp" type="date" style="width:150px;height:36px" value="${esc(ctx.tgl)}">
          ${rep.id === 'bp-06' ? (() => { const o = window.LapBP.rincianOpts(d); return `<label class="small muted">Sub kegiatan</label><select class="input" id="pp-sub" style="width:260px;height:36px"><option value="">Semua sub kegiatan</option>${o.subs.map((x) => `<option value="${esc(x.kode)}" ${x.kode === ctx.sub ? 'selected' : ''}>${esc(x.kode)} — ${esc(x.nama)}</option>`).join('')}</select>
          <label class="small muted">Kode rekening</label><select class="input" id="pp-rek" style="width:260px;height:36px"><option value="">Semua kode rekening</option>${o.reks.filter((x) => !ctx.sub || x.sub === ctx.sub).map((x) => `<option value="${esc(x.kode)}" ${x.kode === ctx.rek ? 'selected' : ''}>${esc(x.kode)} — ${esc(x.nama)}</option>`).join('')}</select>`; })() : ''}
          ${rep.id === 'bp-07' ? `<label class="small muted">Jenis</label><select class="input" id="pp-jenis" style="width:130px;height:36px">${[['', 'Semua (TU, GU, LS)'], ['TU', 'TU'], ['GU', 'GU'], ['LS', 'LS']].map(([v, l]) => `<option value="${v}" ${v === ctx.jenis ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
          ${rep.id === 'bp-32' ? `<label class="small muted">PPTK</label><select class="input" id="pp-pptk" style="width:260px;height:36px"><option value="">Semua PPTK</option>${window.LapBP.pptkOpts(d, ctx.buku).map((n) => `<option value="${esc(n)}" ${n === ctx.pptk ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
          <button class="btn primary" data-act="do-print">${ic('print')} Cetak / Simpan PDF</button>
          <input type="hidden" id="pp-paper" value="${paper}"><input type="hidden" id="pp-o" value="${orient}">` : ''}
        ${rep.rfk ? `<label class="small muted">s.d. bulan</label><select class="input" id="pp-bulan" style="width:130px;height:36px">${BULAN.map((n, i) => `<option value="${i + 1}" ${i + 1 === ctx.bulan ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <label class="small muted">Tanggal kondisi</label><input class="input" id="pp-tgl" style="width:170px;height:36px" value="${esc(ctx.tgl)}">` : ''}
        ${rep.bp ? '' : `<input type="hidden" id="pp-paper" value="A4">
        <select class="input" id="pp-o" style="width:130px;height:36px${rep.rfk ? ";display:none" : ""}"><option value="landscape" ${orient === 'landscape' ? 'selected' : ''}>Mendatar</option><option value="portrait" ${orient === 'portrait' ? 'selected' : ''}>Tegak</option></select>
        <button class="btn primary" data-act="do-print">${ic('print')} Cetak / Simpan PDF</button>`}</div>
      <style id="page-style">@page { size: ${paper === 'F4' ? '215mm 330mm' : 'A4'} ${orient}; margin: ${rep.margin || (rep.noKop ? '10mm 8mm' : '12mm 10mm')}; @top-left{content:none} @top-center{content:none} @top-right{content:none} @bottom-left{content:none} @bottom-center{content:none} @bottom-right{content:counter(page) "/" counter(pages); font:6pt Arial,sans-serif; color:#000; vertical-align:top; padding-top:2pt} }</style>
      <div class="paper ${orient} ${paper}${rep.noKop ? ' xl-paper' : ''}${rep.cls ? ' ' + rep.cls : ''}">${rep.noKop ? '' : KOP()}${title}${rep.body(d, ctx)}${rep.ttd ? rep.ttd(ctx) : ''}</div></div>`;
    if (rep.id === 'bp-07' || rep.id === 'bp-32') {
      // satu baris: filter (Jenis/PPTK) dan tombol cetak sebaris dengan Akun, Bulan, Tanggal tutup
      const bar = $('.print-bar'); bar.classList.add('pb07');
      const left = document.createElement('div'); left.className = 'pb-left';
      left.append(bar.querySelector('a.btn'), bar.querySelector('b')); bar.prepend(left);
      bar.querySelector('.grow')?.remove();
    }
    if (rep.id === 'bp-06') {
      // tata letak dua baris: ujung kolom Sub kegiatan sejajar ujung Akun, ujung Kode rekening di tengah Tanggal tutup, tombol cetak di kanan
      const bar = $('.print-bar'), lb = [...bar.querySelectorAll('label')];
      bar.classList.add('pb06');
      const left = document.createElement('div'); left.className = 'pb-left';
      left.append(bar.querySelector('a.btn'), bar.querySelector('b')); bar.prepend(left);
      bar.querySelector('.grow')?.remove();
      ['pb-la', 'pb-lb', 'pb-lt'].forEach((c, i) => lb[i].classList.add(c));
      const wrap = (label, sel, cls) => { const w = document.createElement('div'); w.className = `pb-f ${cls}`; sel.before(w); w.append(label, sel); };
      wrap(lb[3], $('#pp-sub'), 'pb-sub'); wrap(lb[4], $('#pp-rek'), 'pb-rek');
      $('#pp-sub').style.width = ''; $('#pp-rek').style.width = '';
    }
    const upd = () => {
      const q = new URLSearchParams(params); q.set('kertas', $('#pp-paper').value); q.set('o', $('#pp-o').value); q.delete('auto');
      if (rep.rfk) {
        const nb = Number($('#pp-bulan').value);
        q.set('bulan', nb);
        const tg = $('#pp-tgl').value.trim();
        if (nb !== ctx.bulan) q.delete('tgl'); else if (tg) q.set('tgl', tg);
      }
      location.hash = `#/cetak/${id}?${q}`;
    };
    $('#pp-paper').addEventListener('change', upd); $('#pp-o').addEventListener('change', upd);
    if (rep.bp) {
      const reload = async () => { S.buku = $('#pp-akun').value; S.bulan = $('#pp-bln').value; S.app = null; const q = new URLSearchParams(params); q.delete('auto'); q.delete('tgl'); q.delete('sub'); q.delete('rek'); q.delete('pptk'); const t = $('#pp-tgl-bp').value; if (t && t.slice(0, 7) === S.bulan) q.set('tgl', t); const h = `#/cetak/${id}?${q}`; if (location.hash === h) render(); else location.hash = h; };
      const filt = () => { const q = new URLSearchParams(params); q.set('sub', $('#pp-sub').value); q.set('rek', $('#pp-rek')?.value || ''); q.delete('auto'); location.hash = `#/cetak/${id}?${q}`; };
      $('#pp-sub')?.addEventListener('change', () => { const q = new URLSearchParams(params); q.set('sub', $('#pp-sub').value); q.delete('rek'); q.delete('auto'); location.hash = `#/cetak/${id}?${q}`; });
      $('#pp-rek')?.addEventListener('change', filt);
      $('#pp-jenis')?.addEventListener('change', () => { const q = new URLSearchParams(params); q.set('jenis', $('#pp-jenis').value); q.delete('auto'); location.hash = `#/cetak/${id}?${q}`; });
      $('#pp-pptk')?.addEventListener('change', () => { const q = new URLSearchParams(params); q.set('pptk', $('#pp-pptk').value); q.delete('auto'); location.hash = `#/cetak/${id}?${q}`; });
      $('#pp-akun').addEventListener('change', reload); $('#pp-bln').addEventListener('change', reload); $('#pp-tgl-bp').addEventListener('change', reload);
    }
    if (rep.rfk) { $('#pp-bulan').addEventListener('change', upd); $('#pp-tgl').addEventListener('change', upd); }
    const pp = $('.print-page .paper'); if (pp) { const go = () => paginatePreview(pp, orient); (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(go, 60)); }
    if (params.get('auto')) setTimeout(() => window.print(), 400);
  }

  // ------------------------------------------------------------------ aksi (delegasi klik)
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    const tr = a.closest('tr');
    try {
      if (act === 'rfk-sinkron-bku') {
        if (!confirm('Sesuaikan realisasi KEUANGAN RFK dengan belanja BKU untuk bulan yang sudah memiliki BKU?\n\nRealisasi fisik tidak diubah. Data lama dicadangkan. Belanja BKU yang belum terpetakan ke rekening RFK tidak ikut masuk.')) return;
        a.disabled = true;
        try {
          const r = await api('/api/rfk/v2/sinkron-bku', { method: 'POST', body: {} });
          S.rfk2 = null;
          toast(r.sel ? `${r.sel} sel RFK disesuaikan dengan BKU (Rp ${rp(r.sebelum)} → Rp ${rp(r.sesudah)}).` : 'RFK sudah sama dengan BKU.');
          render();
        } finally { a.disabled = false; }
        return;
      }
      if (act === 'set-tab') { S.setTab = a.dataset.tab; render(); return; }
      if (act === 'set-add') {
        if (a.dataset.kind === 'pejabat') S.setM.pejabat.push({ bagian: 'Bidang baru', paNama: '', paNip: '', paJab: 'Kuasa Pengguna Anggaran', bpNama: '', bpNip: '', bpJab: 'Bendahara Pengeluaran Pembantu' });
        else S.setM.pptk.push({ nama: '', nip: '', bidang: '', baru: true });
        render(); return;
      }
      if (act === 'set-del') { if (!confirm('Hapus baris ini?')) return; S.setM[a.dataset.kind].splice(Number(a.dataset.i), 1); render(); return; }
      if (act === 'set-reset') { S.setM = null; render(); return; }
      if (act === 'set-save') { a.disabled = true; await simpanPengaturan(); return; }
      if (act === 'toggle-nav') {
        S.collapsed = !S.collapsed;
        try { localStorage.setItem('efinance.nav.collapsed', S.collapsed ? '1' : '0'); } catch { /* abaikan */ }
        $('.shell')?.classList.toggle('collapsed', S.collapsed);
        a.title = S.collapsed ? 'Lebarkan menu' : 'Ciutkan menu'; a.innerHTML = ic(S.collapsed ? 'chevR' : 'chevL');
        return;
      }
      if (act === 'get-app') { appDownload(); return; }
      if (act === 'mbar-more') { mobMore(); return; }
      if (act === 'logout') { try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* abaikan */ } saveSession(null); resetData(); location.hash = '#/login'; return; }
      if (act === 'toggle') { const k = a.dataset.kode; S.dpaOpen.has(k) ? S.dpaOpen.delete(k) : S.dpaOpen.add(k); render(); return; }
      if (act === 'toggle-prog') { const k = a.dataset.prog; S.dpaClosedProg.has(k) ? S.dpaClosedProg.delete(k) : S.dpaClosedProg.add(k); render(); return; }
      if (act === 'toggle-rek') { const k = `${a.dataset.kode}|${a.dataset.rek}`; S.dpaOpenRek.has(k) ? S.dpaOpenRek.delete(k) : S.dpaOpenRek.add(k); render(); return; }
      if (act === 'add-sub') return dpaAddSub(a.dataset.prog || '');
      if (act === 'add-prog') return dpaProgForm(null);
      if (act === 'add-ta') {
        const L = S.app.tahunList, next = Math.max(...L.map((x) => x.tahun)) + 1;
        return modal('Tambah Periode Tahun Anggaran', `
          <div class="form-grid"><div class="field"><label>Tahun anggaran</label><input class="input num" name="tahun" inputmode="numeric" value="${next}" required></div>
          <div class="field"><label>Jenis dokumen</label><select class="input" name="jenis"><option>DPA</option><option>DPPA</option><option>DPA Pergeseran</option></select></div></div>
          <div class="field"><label>Isi awal</label><select class="input" name="salin"><option value="">Kosong (input program, sub kegiatan, dan rekening dari awal)</option>${L.map((x) => `<option value="${x.tahun}" ${x.tahun === S.app.taAktif ? 'selected' : ''}>Salin program, sub kegiatan, rekening, dan rincian dari TA ${x.tahun}</option>`).join('')}</select></div>
          <div class="muted small">Periode baru hanya memuat dokumen DPA/DPPA. Realisasi dan BKU tidak ikut disalin.</div>`,
          async (fd) => {
            const tahun = Number(fd.get('tahun'));
            await api('/api/penganggaran/tahun', { method: 'POST', body: { tahun, jenis: fd.get('jenis'), salinDari: fd.get('salin') ? Number(fd.get('salin')) : 0 } });
            setTa(tahun); toast(`Periode TA ${tahun} dibuat.`); render();
          }, 'Buat periode');
      }
      if (act === 'del-ta') {
        const t = S.app.taAktif;
        if (!confirm(`Hapus seluruh data DPA TA ${t} (program, sub kegiatan, rekening, rincian)? Tidak dapat dibatalkan.`)) return;
        await api(`/api/penganggaran/tahun/${t}`, { method: 'DELETE' }); setTa(null); toast(`Periode TA ${t} dihapus.`); render(); return;
      }
      if (act === 'edit-prog') return dpaProgForm(S.app.programs.find((x) => x.kode === a.dataset.prog));
      if (act === 'del-prog') { if (!confirm(`Hapus program ${a.dataset.prog}? (hanya bisa jika tidak memiliki sub kegiatan)`)) return; await api(`/api/penganggaran/program/${encodeURIComponent(a.dataset.prog)}`, { method: 'DELETE' }); return dpaDone('Program dihapus.'); }
      if (act === 'add-rek') {
        const kode = a.dataset.kode;
        return modal(`Tambah Rekening — ${kode}`, rekFields(), async (fd) => {
          await api(`/api/penganggaran/dpa/${encodeURIComponent(kode)}/rekening`, { method: 'POST', body: { kode: fd.get('kode'), nama: fd.get('nama'), pagu: parseNum(fd.get('pagu')), vol: parseKoef(fd.get('vol')) || 0, sat: String(fd.get('sat') || '').trim() } });
          S.dpaOpen.add(kode); await dpaDone('Rekening ditambahkan.');
        });
      }
      if (act === 'edit-sub') return dpaEditSub(a.dataset.kode);
      if (act === 'edit-rek') return dpaInlineRek(a);
      if (act === 'rek-ok' || act === 'edit-cancel') return dpaInlineDone(a, act === 'rek-ok');
      if (act === 'add-rinc') return dpaRincForm(a.dataset.kode, a.dataset.rek, null, a.dataset.klp || null);
      if (act === 'add-klp') return dpaKlpForm(a.dataset.kode, a.dataset.rek, null);
      if (act === 'edit-klp') return dpaKlpForm(a.dataset.kode, a.dataset.rek, findRek(a.dataset.kode, a.dataset.rek)?.kelompok?.find((x) => x.id === a.dataset.id));
      if (act === 'del-klp') { if (!confirm('Hapus rincian belanja ini beserta seluruh rincian objek belanja di dalamnya?')) return; await api(dpaUrl(a.dataset.kode, a.dataset.rek, `/kelompok/${encodeURIComponent(a.dataset.id)}`), { method: 'DELETE' }); return dpaDone('Rincian belanja dihapus.'); }
      if (act === 'edit-rinc') return dpaInlineRinc(a);
      if (act === 'del-sub') { if (!confirm(`Hapus sub kegiatan ${a.dataset.kode} beserta seluruh rekening dan rinciannya?`)) return; await api(dpaUrl(a.dataset.kode), { method: 'DELETE' }); return dpaDone('Sub kegiatan dihapus.'); }
      if (act === 'del-rek') { if (!confirm(`Hapus rekening ${a.dataset.rek} beserta rinciannya?`)) return; await api(dpaUrl(a.dataset.kode, a.dataset.rek), { method: 'DELETE' }); return dpaDone('Rekening dihapus.'); }
      if (act === 'del-rinc') { if (!confirm('Hapus rincian objek belanja ini?')) return; await api(dpaUrl(a.dataset.kode, a.dataset.rek, `/rincian/${encodeURIComponent(a.dataset.id)}`), { method: 'DELETE' }); return dpaDone('Rincian dihapus.'); }

      if (act === 'ibku-per-add') {
        await loadApp();
        const last = (S.app?.ibku?.bulan || S.ibku?.bulan || []).slice(-1)[0];
        if (!last) return toast('Belum ada periode BKU sebagai dasar saldo awal.', true);
        const [ly, lm] = last.split('-').map(Number), ny = lm === 12 ? ly + 1 : ly, nm = lm === 12 ? 1 : lm + 1;
        return modal('Tambah Periode BKU', `<div class="form-grid"><div class="field"><label>Bulan</label><select class="input" name="bln">${BULAN.map((n, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${i + 1 === nm ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="field"><label>Tahun</label><input class="input" name="thn" inputmode="numeric" value="${ny}" required></div></div>
          <div class="muted small">Periode terakhir saat ini: ${ymLabel(last)}. Periode dibuat berurutan; saldo kas, panjar, dan realisasi s.d. bulan lalu otomatis terbawa dari bulan-bulan sebelumnya.</div>`,
        async (fd) => {
          const per = `${String(fd.get('thn')).trim()}-${fd.get('bln')}`;
          await api('/api/penatausahaan/ibku/periode', { method: 'POST', body: { periode: per } });
          S.bulan = per; S.app = null; toast(`Periode ${ymLabel(per)} dibuat.`); render();
        }, 'Buat periode');
      }
      if (act === 'ibku-per-del') {
        const per = S.ibku?.periode;
        if (!confirm(`Hapus periode kosong ${ymLabel(per)}?`)) return;
        await api(`/api/penatausahaan/ibku/periode?periode=${encodeURIComponent(per)}`, { method: 'DELETE' });
        S.bulan = null; S.app = null; toast('Periode dihapus.'); render(); return;
      }
      if (act === 'ibku-add') { await loadApp(); return ibkuForm(null); }
      if (act === 'ibku-edit') { await loadApp(); return ibkuForm(S.ibku.lines.find((l) => l.id === tr.dataset.key)); }
      if (act === 'ibku-del') { const l = S.ibku.lines.find((x) => x.id === tr.dataset.key); if (!confirm(`Hapus baris ${l?.noBku}? Laporan akan dihitung ulang.`)) return; await api(`/api/penatausahaan/ibku/${encodeURIComponent(tr.dataset.key)}`, { method: 'DELETE' }); toast('Baris dihapus.'); S.app = null; render(); return; }
      if (/^spt?-/.test(act)) return sppdAct(act, a, tr);
      if (act === 'sppd-tobku' || act === 'sppd-bkuedit' || act === 'sppd-spd' || act === 'sppd-kw') return sppdAct(act, a, tr);
      if (act === 'sppd-add') return sppdForm(null);
      if (act === 'sppd-edit') { const it = S.sppdItems?.[Number(tr.dataset.idx)]; if (it?.m) return sppdForm({ ...it.m, tglBku: it.tglBku, nilaiKw: it.bku ? it.nilai : 0, bkuDpa: it.bku?.kodeDpa || '' }, true); if (!it) return; return sppdForm({ noBku: it.noBku, tglBku: it.tglBku, nilaiKw: it.nilai, namaPegawai: it.nama, keperluan: it.maksud, kotaTujuan: it.tujuan, sppdNo: it.sppdNo, jenis: 'dalam' }, true); }
      if (act === 'sppd-del') { if (!tr.dataset.key) return toast('Baris ini berasal dari BKU dan belum punya data SPD; hapus transaksinya lewat menu BKU.', true); const x = S.sppd.find((y) => y.id === tr.dataset.key); if (!confirm(`Hapus SPD ${x?.namaPegawai}?`)) return; await api(`/api/penatausahaan/sppd/${encodeURIComponent(tr.dataset.key)}`, { method: 'DELETE' }); toast('SPD dihapus.'); render(); return; }
      if (act === 'bku-add') { a.disabled = true; await api('/api/penatausahaan/bku', { method: 'POST', body: bkuRowData(tr) }); toast('Transaksi ditambahkan.'); await loadApp(true); render(); return; }
      if (act === 'bku-edit') { S.bkuEdit = tr.dataset.key; render(); return; }
      if (act === 'bku-cancel') { S.bkuEdit = null; render(); return; }
      if (act === 'bku-save') { a.disabled = true; await api(`/api/penatausahaan/bku/${encodeURIComponent(tr.dataset.key)}`, { method: 'PUT', body: bkuRowData(tr) }); S.bkuEdit = null; toast('Transaksi diperbarui.'); await loadApp(true); render(); return; }
      if (act === 'bku-del') { if (!confirm('Hapus transaksi ini dari BKU?')) return; await api(`/api/penatausahaan/bku/${encodeURIComponent(tr.dataset.key)}`, { method: 'DELETE' }); toast('Transaksi dihapus.'); await loadApp(true); render(); return; }

      if (act === 'rfk-edit') return rfkEdit(tr.dataset.key);
      if (act === 'rfk-prev' || act === 'rfk-next') {
        const subs = S.rfk2.master.items.filter((x) => x.lv === 'S');
        const i = subs.findIndex((x) => x.key === S.rfkSub) + (act === 'rfk-next' ? 1 : -1);
        if (subs[i]) { S.rfkSub = subs[i].key; render(); }
        return;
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
    if (!page.startsWith('cetak')) document.title = 'e-keuangan';
    if (!S.app) $('#app').innerHTML = '<div class="loading">Memuat data…</div>';
    if (kadisM() && (page === 'dpa' || page === 'bku')) { location.hash = '#/dashboard'; return; }
    try {
      if (page === 'dashboard') await pageDashboard();
      else if (page === 'dpa') await pageDpa();
      else if (page === 'bku') await pageBku();
      else if (page === 'sppd') await pageSppd();
      else if (page === 'sppd-lap') await pageSpLap();
      else if (page === 'rfk') await pageRfk();
      else if (page === 'rfk-master') await pageRfkMaster();
      else if (page === 'laporan') await pageCatalog(false);
      else if (page === 'laporan-rfk') await pageCatalog(true);
      else if (page === 'pptk' && kadisM()) await pageRfkHp('pptk');
      else if (page === 'pengguna') await pageUsers();
      else if (page === 'pengaturan') await pagePengaturan();
      else if (page === 'profil') await pageProfil();
      else if (page === 'cetak') await pageCetak(arg, new URLSearchParams(qs || ''));
      else if (page === 'cetak-sppd') await pageCetakSppd(arg, new URLSearchParams(qs || ''));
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
