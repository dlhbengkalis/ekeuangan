/* Laporan BP/BPP — format baku (tata letak mengikuti file PDF "BP_BPP"; angka dari mesin IBKU: doc.bku + doc.lap).
 * Dipakai app.js lewat window.LapBP. Semua fungsi murni: (doc, ctx) -> HTML. */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];
  const BP_NAME = 'Bendahara Pengeluaran';
  const nfmt = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rp2 = (v) => nfmt.format(Math.round((Number(v) || 0) * 100) / 100);
  const money = (v) => ((Number(v) || 0) < 0 ? `(${rp2(-v)})` : rp2(v));
  const dash = (v) => (Math.abs(Number(v) || 0) < 0.005 ? '-' : rp2(v));

  const SATUAN = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  function terbilang(n) {
    n = Math.floor(Number(n) || 0);
    if (n < 12) return SATUAN[n] || 'Nol';
    if (n < 20) return `${terbilang(n - 10)} Belas`;
    if (n < 100) return `${terbilang(Math.floor(n / 10))} Puluh${n % 10 ? ' ' + terbilang(n % 10) : ''}`;
    if (n < 200) return `Seratus${n - 100 ? ' ' + terbilang(n - 100) : ''}`;
    if (n < 1000) return `${terbilang(Math.floor(n / 100))} Ratus${n % 100 ? ' ' + terbilang(n % 100) : ''}`;
    if (n < 2000) return `Seribu${n - 1000 ? ' ' + terbilang(n - 1000) : ''}`;
    if (n < 1e6) return `${terbilang(Math.floor(n / 1000))} Ribu${n % 1000 ? ' ' + terbilang(n % 1000) : ''}`;
    return String(n);
  }
  /** Hari kerja terakhir bulan itu (Sen–Jum), sama seperti tanggal penutupan buku di Excel. */
  function tglTutupDefault(periode) {
    const [y, m] = String(periode).split('-').map(Number);
    const d = new Date(y, m, 0);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return `${y}-${String(m).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const parseIso = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return { y, m, d, dow: new Date(y, m - 1, d).getDay() }; };
  const tglPanjang = (iso) => { const t = parseIso(iso); return `${t.d} ${BLN[t.m - 1]} ${t.y}`; };
  /** "05/10/2026" -> "05 Oktober 2026" */
  const tglBaris = (dmy) => { const m = String(dmy || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[1]} ${BLN[+m[2] - 1]} ${m[3]}` : esc(dmy); };

  const norm = (s) => String(s || '').trim().toLowerCase();
  const isBpBook = (buku) => !buku || buku === 'BP' || buku === 'ALL' || norm(buku) === norm(BP_NAME);

  /** Penandatangan menurut buku: BP -> baris "Bendahara Pengeluaran"; BPP -> baris bidangnya. */
  function pejabat(doc, buku) {
    const list = doc.lap?.pejabat || [];
    const want = isBpBook(buku) ? BP_NAME : buku;
    const p = list.find((x) => norm(x.bagian) === norm(want)) || {};
    const bpp = !isBpBook(buku);
    return {
      pa: p.paNama || doc.meta?.pa?.nama || '', paNip: p.paNip || doc.meta?.pa?.nip || '', paJab: bpp ? 'KUASA PENGGUNA ANGGARAN' : 'PENGGUNA ANGGARAN',
      bp: p.bpNama || doc.meta?.bp?.nama || '', bpNip: p.bpNip || doc.meta?.bp?.nip || '', bpJab: bpp ? 'BENDAHARA PENGELUARAN PEMBANTU' : 'BENDAHARA PENGELUARAN',
      bpp,
    };
  }

  /** Kop (logo + judul) dan blok identitas, sama untuk semua laporan. */
  function kop(doc, ctx, judul, sub) {
    const pj = pejabat(doc, ctx.buku);
    const bln = (doc.meta?.periode || '').split(' ')[0].toUpperCase();
    return `<div class="bx-kop"><img src="/logo-bengkalis.png" alt=""><div class="bx-judul"><div class="j1">PEMERINTAH KABUPATEN BENGKALIS</div><div class="j2">${esc(judul)}</div>${sub ? `<div class="j3">${esc(sub)}</div>` : ''}</div></div>
      <div class="bx-idn"><table><tr><td>SKPD</td><td>:</td><td>${esc((doc.meta?.opd || 'DINAS LINGKUNGAN HIDUP').toUpperCase())}</td></tr>
        <tr><td>Pengguna Anggaran</td><td>:</td><td>${esc(pj.pa)}</td></tr>
        <tr><td>${pj.bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran'}</td><td>:</td><td>${esc(pj.bp)}</td></tr></table><div class="bx-bln">${esc(bln)}</div></div>`;
  }
  function ttd(doc, ctx) {
    const pj = pejabat(doc, ctx.buku);
    return `<div class="bx-ttd"><div class="kiri">MENGETAHUI :<br>${esc(pj.paJab)}<div class="sp"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div>
      <div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>${esc(pj.bpJab)}<div class="sp"></div>${esc(pj.bp)}<br>NIP. ${esc(pj.bpNip)}</div></div>`;
  }

  // ------------------------------------------------------------------ 01 — Buku Kas Umum
  function bku(doc, ctx) {
    const lap = doc.lap || {};
    const b = lap.bku || {};
    const bpView = isBpBook(ctx.buku);
    const rows = (doc.bku || []).filter((r) => r.penerimaan || r.pengeluaran);
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    const prev = pm === 1 ? `Desember ${py - 1}` : `${BLN[(pm || 1) - 2]} ${py}`;
    const awal = Number(doc.bkuSaldoAwal) || 0;
    // jumlah bulan lalu: BP = kumulatif gabungan BP+BPP (seperti Excel); BPP = saldo awal buku bidang
    const laluM = bpView ? b.laluM : awal, laluK = bpView ? b.laluK : 0;
    const iniM = Number(b.iniBpM) || 0, iniK = Number(b.iniBpK) || 0;
    const sdM = laluM + iniM, sdK = laluK + iniK;
    const sisa = (doc.bku?.length ? doc.bku[doc.bku.length - 1].saldo : awal);
    const bppM = Number(b.iniBppM) || 0, bppK = Number(b.iniBppK) || 0;
    const total = sdM + (bpView ? bppM : 0) - (sdK + (bpView ? bppK : 0));
    const kodeCell = (r) => esc((r.kl && r.kl.length ? r.kl : [r.kode || '']).join('\n')).replace(/\n/g, '<br>');
    const body = rows.map((r) => `<tr><td class="c">${esc(r.noBku)}</td><td class="c">${tglBaris(r.tanggal)}</td><td>${esc(r.uraian)}</td><td class="c kd">${kodeCell(r)}</td><td class="n">${dash(r.penerimaan)}</td><td class="n">${dash(r.pengeluaran)}</td><td class="n">${rp2(r.saldo)}</td></tr>`).join('');
    const sm = (lbl, m, k, s, bold) => `<tr class="sm${bold ? ' bd' : ''}"><td colspan="4">${lbl}</td><td class="n">${money(m)}</td><td class="n">${money(k)}</td><td class="n">${money(s)}</td></tr>`;
    const s = lap.sisa || {};
    const tutup = parseIso(ctx.tgl);
    const amt = (lbl, v, sub, bold) => `<tr class="${sub ? 'sb' : ''}"><td>${lbl}</td><td class="cl">:</td><td class="rpx">Rp.</td><td class="am">${rp2(v)}</td></tr>`;
    const kasTotal = (s.kasBp || 0) + (s.kasBpp || 0), bankTotal = (s.bankBp || 0) + (s.bankBpp || 0), pjTotal = (s.panjarBp || 0) + (s.panjarBpp || 0);
    const rincian = bpView
      ? `${amt('a. Kas Tunai', kasTotal)}${amt('Kas Tunai BP', s.kasBp, 1)}${amt('Kas Tunai BPP', s.kasBpp, 1)}
         ${amt('b. Saldo Bank', bankTotal)}${amt('Saldo Bank BP', s.bankBp, 1)}${amt('Saldo Bank BPP', s.bankBpp, 1)}
         ${amt('c. Surat Berharga/panjar', pjTotal)}${amt('Panjar BP', s.panjarBp, 1)}${amt('Panjar BPP', s.panjarBpp, 1)}${amt('d. Pajak yang belum disetorkan', s.pajak)}`
      : (() => { const bk = (lap.books || {}); const k = Object.keys(bk).find((n) => norm(n) === norm(ctx.buku)); const x = bk[k] || { kas: {}, bank: {}, pgu: {}, ptu: {} };
        return `${amt('a. Kas Tunai', x.kas.saldo)}${amt('b. Saldo Bank', x.bank.saldo)}${amt('c. Surat Berharga/panjar', Math.abs((x.pgu.saldo || 0) + (x.ptu.saldo || 0)))}${amt('d. Pajak yang belum disetorkan', 0)}`; })();
    const kasAkhir = bpView ? total : sisa;
    const saldoBlokAwal = laluM - laluK;
    return `<div class="bx">${kop(doc, ctx, 'BUKU KAS UMUM', pejabat(doc, ctx.buku).bpp ? 'BENDAHARA PENGELUARAN PEMBANTU' : 'BENDAHARA PENGELUARAN')}
      <table class="bx-tb"><colgroup><col style="width:54pt"><col style="width:64pt"><col style="width:144pt"><col style="width:64pt"><col style="width:70.5pt"><col style="width:71pt"><col style="width:71pt"></colgroup>
        <thead><tr class="hd"><th>No. BKU</th><th>Tanggal</th><th>Uraian</th><th>Kode Rekening</th><th>Penerimaan (Rp.)</th><th>Pengeluaran (Rp.)</th><th>Saldo (Rp.)</th></tr>
          <tr class="nm"><th>(1)</th><th>(2)</th><th>(3)</th><th>(4)</th><th>(5)</th><th>(6)</th><th>(7)</th></tr><tr class="kosong"><th colspan="7"></th></tr></thead>
        <tbody><tr class="sl"><td></td><td></td><td class="bd">SALDO BULAN ${esc(prev.toUpperCase())}</td><td></td><td class="n bd">${rp2(laluM)}</td><td class="n bd">${rp2(laluK)}</td><td class="n bd">${rp2(saldoBlokAwal)}</td></tr>
          ${body}
          ${sm('Jumlah Bulan Ini', iniM, iniK, iniM - iniK)}${sm('Jumlah Bulan Lalu', laluM, laluK, laluM - laluK)}${sm('Jumlah s/d Bulan Ini', sdM, sdK, sdM - sdK, 1)}
          ${bpView ? `${sm('Jumlah Bulan Ini BPP', bppM, bppK, bppM - bppK)}${sm('Jumlah s/d Bulan Ini BP + BPP', sdM + bppM, sdK + bppK, sdM + bppM - sdK - bppK, 1)}` : ''}
          <tr class="sm bd"><td colspan="6">Sisa Kas</td><td class="n">${rp2(kasAkhir)}</td></tr></tbody></table>
      <div class="bx-tutup"><div>Pada hari ini ${HARI[tutup.dow]} tanggal ${terbilang(tutup.d)} ${BLN[tutup.m - 1]} ${terbilang(tutup.y)} . Buku Kas Umum ditutup</div>
        <div>oleh Kami didapat Kas sebesar Rp. ${rp2(kasAkhir)}</div><div>terdiri dari</div>
        <table class="bx-rc"><colgroup><col style="width:100pt"><col style="width:13.4pt"><col style="width:12pt"><col style="width:60.5pt"></colgroup><tbody>${rincian}</tbody></table></div>
      ${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 02–05 — Buku Pembantu (Kas Tunai, Simpanan/Bank, Panjar, Pajak)
  const PEMBANTU = {
    kas: { judul: 'BUKU PEMBANTU KAS TUNAI', reff: 'Kode Rekening' },
    bank: { judul: 'BUKU PEMBANTU SIMPANAN/BANK', reff: 'Reff' },
    panjar: { judul: 'BUKU PEMBANTU PANJAR', reff: 'Kode Rekening' },
    pajak: { judul: 'BUKU PEMBANTU PAJAK', reff: 'Kode Rekening' },
  };
  function pembantu(kind) {
    return function (doc, ctx) {
      const lap = doc.lap || {};
      const L = (lap.led || {})[kind] || { rows: [], ini: { in: 0, out: 0 }, laluIn: 0, laluOut: 0 };
      const cfg = PEMBANTU[kind];
      const bpView = isBpBook(ctx.buku);
      const [py, pm] = String(lap.periode || '').split('-').map(Number);
      const prev = pm === 1 ? `Desember ${py - 1}` : `${BLN[(pm || 1) - 2]} ${py}`;
      const sign = kind === 'panjar' ? 1 : 1; // panjar: saldo = penerimaan − pengeluaran (negatif = panjar belum dipertanggungjawabkan)
      let saldo = (L.laluIn - L.laluOut) * sign;
      const body = L.rows.map((r) => {
        saldo += (r.in - r.out) * sign;
        const kd = esc((r.kl || []).join('\n')).replace(/\n/g, '<br>');
        return `<tr><td class="c">${esc(r.noBku)}</td><td class="c">${tglBaris(r.tanggal)}</td><td>${esc(r.uraian)}</td><td class="c kd">${kind === 'bank' ? '' : kd}</td><td class="n">${dash(r.in)}</td><td class="n">${dash(r.out)}</td><td class="n">${money(saldo)}</td></tr>`;
      }).join('');
      const sm = (lbl, m, k, bold) => `<tr class="sm${bold ? ' bd' : ''}"><td colspan="4">${lbl}</td><td class="n">${money(m)}</td><td class="n">${money(k)}</td><td class="n">${money(m - k)}</td></tr>`;
      const sdIn = L.laluIn + L.ini.in, sdOut = L.laluOut + L.ini.out;
      const showBpp = bpView && L.bpp;
      const bppIn = showBpp ? L.bpp.in : 0, bppOut = showBpp ? L.bpp.out : 0;
      const sisa = sdIn + bppIn - sdOut - bppOut;
      const lblLalu = kind === 'pajak' ? 'SALDO PAJAK' : 'SALDO BULAN';
      return `<div class="bx">${kop(doc, ctx, cfg.judul, pejabat(doc, ctx.buku).bpp ? 'BENDAHARA PENGELUARAN PEMBANTU' : 'BENDAHARA PENGELUARAN')}
      <table class="bx-tb"><colgroup><col style="width:54pt"><col style="width:64pt"><col style="width:144pt"><col style="width:64pt"><col style="width:70.5pt"><col style="width:71pt"><col style="width:71pt"></colgroup>
        <thead><tr class="hd"><th>No. BKU</th><th>Tanggal</th><th>Uraian</th><th>${cfg.reff}</th><th>Penerimaan (Rp.)</th><th>Pengeluaran (Rp.)</th><th>Saldo (Rp.)</th></tr>
          <tr class="nm"><th>(1)</th><th>(2)</th><th>(3)</th><th>(4)</th><th>(5)</th><th>(6)</th><th>(7)</th></tr><tr class="kosong"><th colspan="7"></th></tr></thead>
        <tbody><tr class="sl"><td></td><td></td><td class="bd">${lblLalu} ${esc(prev.toUpperCase())}</td><td></td><td class="n bd">${rp2(L.laluIn)}</td><td class="n bd">${rp2(L.laluOut)}</td><td class="n bd">${money((L.laluIn - L.laluOut) * sign)}</td></tr>
          ${body}
          ${sm('Jumlah Bulan Ini', L.ini.in, L.ini.out)}${sm('Jumlah Bulan Lalu', L.laluIn, L.laluOut)}${sm('Jumlah s/d Bulan Ini', sdIn, sdOut, 1)}
          ${showBpp ? `${sm('Jumlah Bulan Ini Saldo BPP', bppIn, bppOut)}${sm('Jumlah s/d Bulan Ini BP + BPP', sdIn + bppIn, sdOut + bppOut, 1)}` : ''}
          <tr class="sm bd"><td colspan="6">${kind === 'pajak' ? 'Saldo Pajak' : kind === 'panjar' ? 'Sisa Panjar' : kind === 'bank' ? 'Sisa Saldo Bank' : 'Sisa Kas'}</td><td class="n">${money(sisa)}</td></tr></tbody></table>
      ${ttd(doc, ctx)}</div>`;
    };
  }

  // ------------------------------------------------------------------ 06 — Rekapitulasi Pengeluaran per Rincian Objek (satu halaman per rekening belanja)
  const JK = { LSG: 'gj', LSB: 'bj', 'LSB SKPD': 'bj', 'UP/GU': 'ug', TU: 'tu' };
  function rincianObjek(doc, ctx) {
    const lap = doc.lap || {};
    const groups = new Map();
    for (const r of lap.bel || []) {
      r.pengeluaran = r.jumlah;
      const k = `${r.kl[0]}|${r.kl[1]}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const bel = new Map();
    for (const s of doc.subkegiatan || []) for (const b of s.belanja || []) bel.set(`${s.kode}|${b.kode}`, { s, b });
    const pj = pejabat(doc, ctx.buku);
    const tahun = String(lap.periode || '').slice(0, 4);
    const pages = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, rows]) => {
      const x = bel.get(k) || { s: {}, b: {} };
      const pagu = Number(x.b.pagu) || 0;
      const lalu = Number(x.b.realLalu) || 0;
      const tot = { gj: 0, bj: 0, ug: 0, tu: 0 };
      const body = rows.map((r, i) => {
        const c = { gj: 0, bj: 0, ug: 0, tu: 0 }; c[JK[r.jd] || 'bj'] = r.pengeluaran;
        for (const t in c) tot[t] += c[t];
        return `<tr><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="c">${esc(r.tanggal)}</td><td class="c">${esc(r.noBku)}</td><td>${esc(r.uraian)}</td>${['gj', 'bj', 'ug', 'tu'].map((t) => `<td class="n">${dash(c[t])}</td>`).join('')}<td class="n">${money(pagu - lalu - tot.gj - tot.bj - tot.ug - tot.tu)}</td></tr>`;
      }).join('');
      const ini = tot.gj + tot.bj + tot.ug + tot.tu;
      const sm = (lbl, cells, last, bold) => `<tr class="sm${bold ? ' bd' : ''}"><td colspan="4">${lbl}</td>${cells}<td class="n">${last}</td></tr>`;
      const e = '<td></td><td></td><td></td><td></td>';
      return `<div class="bx bx-pg">${kop(doc, ctx, 'BUKU REKAPITULASI PENGELUARAN', 'PER RINCIAN OBJEK')}
      <table class="bx-rc bx-hd"><colgroup><col style="width:108pt"><col style="width:13.4pt"><col style="width:300pt"></colgroup><tbody>
        <tr><td>Kode Rekening</td><td>:</td><td>${esc(x.b.kode || k.split('|')[1])}</td></tr><tr><td>Nama Rekening</td><td>:</td><td>${esc(x.b.nama || '')}</td></tr>
        <tr><td>Pagu APBD</td><td>:</td><td>Rp. ${rp2(pagu)}</td></tr><tr><td>Tahun Anggaran</td><td>:</td><td>${esc(tahun)}</td></tr></tbody></table>
      <table class="bx-tb"><colgroup><col style="width:24pt"><col style="width:52pt"><col style="width:58pt"><col style="width:132pt"><col style="width:54pt"><col style="width:54pt"><col style="width:54pt"><col style="width:54pt"><col style="width:56.5pt"></colgroup>
        <thead><tr class="hd"><th rowspan="2">No.</th><th rowspan="2">Tanggal</th><th rowspan="2">No. BKU</th><th rowspan="2">Uraian</th><th colspan="4">PENGELUARAN</th><th rowspan="2">Saldo (Rp.)</th></tr>
          <tr class="hd"><th>LS - GJ</th><th>LS - BJ</th><th>UP/GU</th><th>TU</th></tr>
          <tr class="nm"><th>(1)</th><th>(2)</th><th>(3)</th><th>(4)</th><th>(5)</th><th>(6)</th><th>(7)</th><th>(8)</th><th>(9)</th></tr></thead>
        <tbody>${body}
          ${sm('Jumlah Bulan Ini', ['gj', 'bj', 'ug', 'tu'].map((t) => `<td class="n">${money(tot[t])}</td>`).join(''), money(ini))}
          ${sm('Jumlah sampai dengan Bulan Lalu', e, money(lalu))}
          ${sm('Jumlah sampai dengan Bulan Ini', e, money(lalu + ini), 1)}
          ${sm('Sisa Pagu Anggaran', e, money(pagu - lalu - ini), 1)}</tbody></table>
      ${ttd(doc, ctx)}</div>`;
    });
    return pages.join('') || `<div class="bx">${kop(doc, ctx, 'BUKU REKAPITULASI PENGELUARAN', 'PER RINCIAN OBJEK')}<p style="padding:20pt;font-size:8pt">Tidak ada pengeluaran belanja pada periode dan akun ini.</p></div>`;
  }

  // ------------------------------------------------------------------ 07 — LPJ Bendahara Pengeluaran (TU / UP-GU / LS)
  function lpjBuku(doc, ctx) {
    const lap = doc.lap || {};
    const bpView = isBpBook(ctx.buku);
    const bk = lap.books || {};
    const names = Object.keys(bk).filter((n) => (bpView ? true : norm(n) === norm(ctx.buku)));
    const sum = (f) => names.reduce((a, n) => a + (Number(f(bk[n])) || 0), 0);
    const subs = new Map(); for (const s of doc.subkegiatan || []) subs.set(s.kode, s);
    const reks = new Map(); for (const s of doc.subkegiatan || []) for (const b of s.belanja || []) reks.set(`${s.kode}|${b.kode}`, b);
    const mk = (judul, sub, jenisSet, dana) => {
      const g = new Map();
      for (const r of lap.bel || []) {
        if (!jenisSet.includes(r.jd)) continue;
        const [sk, rk] = r.kl; r.pengeluaran = r.jumlah;
        if (!g.has(sk)) g.set(sk, new Map());
        const m = g.get(sk); m.set(rk, (m.get(rk) || 0) + r.pengeluaran);
      }
      let total = 0, rows = '';
      for (const [sk, m] of [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        rows += `<tr class="bd"><td class="c">${esc(sk)}</td><td>${esc(subs.get(sk)?.nama || '')}</td><td class="n"></td></tr>`;
        for (const [rk, v] of [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
          total += v;
          rows += `<tr><td class="c">${esc(rk)}</td><td>${esc(reks.get(`${sk}|${rk}`)?.nama || '')}</td><td class="n">${rp2(v)}</td></tr>`;
        }
      }
      const key = dana === 'TU' ? 'ptu' : dana === 'UP/GU' ? 'pgu' : '';
      const ex = key ? `<tr class="sm"><td colspan="2">Setoran Kas Daerah</td><td class="n">${rp2(sum((b) => b[key].setor))}</td></tr>
        <tr class="sm"><td colspan="2">Pelimpahan</td><td class="n">${rp2(sum((b) => b[key].given))}</td></tr>
        <tr class="sm"><td colspan="2">Persediaan ${dana === 'TU' ? 'TU' : 'UP/GU'} Awal Periode</td><td class="n">${rp2(Math.abs(sum((b) => b[key].lalu)))}</td></tr>
        <tr class="sm"><td colspan="2">Persediaan ${dana === 'TU' ? 'TU' : 'UP/GU'} Akhir Periode</td><td class="n">${rp2(Math.abs(sum((b) => b[key].saldo)))}</td></tr>` : '';
      return `<div class="bx bx-pg">${kop(doc, ctx, 'LAPORAN PERTANGGUNG JAWABAN BENDAHARA PENGELUARAN', judul)}
      <table class="bx-tb"><colgroup><col style="width:110pt"><col style="width:330pt"><col style="width:98.5pt"></colgroup>
        <thead><tr class="hd"><th>Kode Kegiatan /<br>Rekening Belanja</th><th>Uraian Belanja</th><th>Realisasi</th></tr><tr class="nm"><th>(1)</th><th>(3)</th><th>(7)</th></tr></thead>
        <tbody>${rows}<tr class="sm bd"><td colspan="2">Total</td><td class="n">${rp2(total)}</td></tr>${ex}</tbody></table>${ttd(doc, ctx)}</div>`;
    };
    return mk('TAMBAHAN UANG (TU)', null, ['TU'], 'TU') + mk('UANG PERSEDIAAN / GANTI UANG (UP/GU)', null, ['UP/GU'], 'UP/GU') + mk('LANGSUNG (LS)', null, ['LSG', 'LSB', 'LSB SKPD'], 'LS');
  }

  // ------------------------------------------------------------------ 08 — SPJ Belanja Administratif (landscape)
  const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const r0 = (v) => { const n = Math.round(Number(v) || 0); return n === 0 ? '-' : n < 0 ? `(${nf0.format(-n)})` : nf0.format(n); };
  const J4 = ['lsGaji', 'lsBarang', 'upGu', 'tu'];
  function spjAdm(doc, ctx) {
    const lap = doc.lap || {};
    const bpView = isBpBook(ctx.buku);
    const subs = (doc.subkegiatan || []).filter((s) => (s.pagu || 0) > 0 && (bpView || norm(s.bidang) === norm(ctx.buku))).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    const tot = { pagu: 0, c: Array(12).fill(0) };
    const body = subs.map((s, i) => {
      const c = [];
      for (const j of J4) {
        const lalu = (s.belanja || []).reduce((a, b) => a + (Number(b.split?.lalu?.[j]) || 0), 0), ini = (s.belanja || []).reduce((a, b) => a + (Number(b.split?.ini?.[j]) || 0), 0);
        c.push(lalu, ini, lalu + ini);
      }
      c.forEach((v, k) => { tot.c[k] += v; });
      tot.pagu += s.pagu;
      const sd = c[2] + c[5] + c[8] + c[11];
      return `<tr><td class="c">${i + 1}</td><td class="c kd">${esc(s.kode)}</td><td>${esc(s.nama)}</td><td class="n">${r0(s.pagu)}</td>${c.map((v) => `<td class="n">${r0(v)}</td>`).join('')}<td class="n">${r0(sd)}</td><td class="n">${r0(s.pagu - sd)}</td><td class="n">${s.pagu ? Math.round((sd / s.pagu) * 100) : 0}</td><td class="n">${s.pagu ? 100 - Math.round((sd / s.pagu) * 100) : 0}</td></tr>`;
    }).join('');
    const tsd = tot.c[2] + tot.c[5] + tot.c[8] + tot.c[11];
    const A = lap.adm || { m: {}, k: {} };
    const cells = (x) => { const o = []; for (let i = 0; i < 4; i++) o.push(x.lalu[i], x.ini[i], x.lalu[i] + x.ini[i]); return o; };
    const zero = { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] };
    const add = (...xs) => { const r = { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] }; for (const x of xs) for (let i = 0; i < 4; i++) { r.lalu[i] += x.lalu[i]; r.ini[i] += x.ini[i]; } return r; };
    const blk = (lbl, x, bold, ind = 1) => { const c = x ? cells(x) : Array(12).fill(null); return `<tr class="${bold ? 'bd' : ''}"><td></td><td></td><td style="padding-left:${ind * 8}pt">${lbl}</td><td></td>${c.map((v) => `<td class="n">${v == null ? '' : r0(v)}</td>`).join('')}<td class="n">${x ? r0(c[2] + c[5] + c[8] + c[11]) : ''}</td><td></td><td></td><td></td></tr>`; };
    const pjk = ['ppn', 'pph21', 'pph22', 'pph23', 'pph4', 'lain', 'iwp1', 'iwp4', 'iwp8', 'zakat', 'pRest', 'pHotel', 'pLain'];
    const NM = { ppn: 'PPN', pph21: 'PPh 21', pph22: 'PPh 22', pph23: 'PPh 23', pph4: 'PPh Pasal 4 ( 2 )', lain: 'Lain-lain', iwp1: 'Iuran Wajib Pajak (IWP 1%)', iwp4: 'Iuran Wajib Pajak (IWP 4%)', iwp8: 'Iuran Wajib Pajak (IWP 8%)', zakat: 'Zakat', pRest: 'Lainnya (Pajak Restoran/Retribusi Daerah)', pHotel: 'Lainnya (Pajak Hotel/Retribusi Daerah)', pLain: 'Lainnya (Pajak Lainnya/Retribusi Daerah)' };
    const side = (S, spdKey, spdLbl, ttl, pjLbl, extra) => {
      const g = (k) => S[k] || zero;
      const pajak = add(...pjk.map(g));
      const total = add(g(spdKey), g('pelUpgu'), g('pelKas'), g('temuan'), pajak, g('jg'), ...(extra ? [g('setor')] : []));
      return { total, html: `${blk(ttl.toUpperCase(), null, 1, 0)}${blk(spdLbl, g(spdKey))}${blk('PELIMPAHAN UP/GU', g('pelUpgu'))}${blk('PELIMPAHAN KAS', g('pelKas'))}${blk('Temuan Pemeriksaan Tahun Lalu/Berjalan', g('temuan'))}${blk('PFK', null)}${blk(pjLbl, pajak, 1)}${pjk.map((k) => blk(NM[k], g(k))).join('')}${blk('JASA GIRO', g('jg'))}${extra ? blk('Setoran Ke Kas Daerah', g('setor')) : ''}${blk('Total ' + (extra ? 'Pengeluaran' : 'Penerimaan'), total, 1)}` };
    };
    const pen = side(A.m, 'spd', 'S P 2 D ( LS Gaji + LS Barang dan Jasa + UP/GU + TU)', 'Penerimaan', 'Penerimaan Pajak', false);
    const pgl = side(A.k, 'spj', 'SPJ ( LS Gaji + LS Barang dan Jasa + UP/GU + TU)', 'Pengeluaran', 'Pengeluaran Pajak', true);
    const saldo = { lalu: pen.total.lalu.map((v, i) => v - pgl.total.lalu[i]), ini: pen.total.ini.map((v, i) => v - pgl.total.ini[i]) };
    const th = (t, cs) => `<th colspan="${cs}">${t}</th>`;
    const sub3 = ['s.d. bulan lalu', 'bulan ini', 's.d. bulan ini'].map((t) => `<th>${t}</th>`).join('');
    return `<div class="bx bx-wide">${kop(doc, ctx, 'LAPORAN PERTANGGUNG JAWABAN BENDAHARA PENGELUARAN', '(SPJ BELANJA – ADMINISTRATIF)')}
      <table class="bx-tb bx-w"><colgroup><col style="width:14pt"><col style="width:48pt"><col style="width:76pt"><col style="width:46pt">${'<col style="width:44pt">'.repeat(12)}<col style="width:46pt"><col style="width:44pt"><col style="width:13pt"><col style="width:14pt"></colgroup>
        <thead><tr class="hd"><th rowspan="2">No.</th><th rowspan="2">Kode Kegiatan</th><th rowspan="2">Uraian Belanja</th><th rowspan="2">Jumlah Anggaran (Rp.)</th>${th('SPJ - LS Gaji (Rp.)', 3)}${th('SPJ - LS Barang dan Jasa (Rp.)', 3)}${th('SPJ - UP/GU (Rp.)', 3)}${th('SPJ - TU (Rp.)', 3)}<th rowspan="2">Jumlah SPJ s.d. bulan ini</th><th rowspan="2">Sisa Pagu Anggaran</th><th rowspan="2">%<br>Real.</th><th rowspan="2">%<br>Sisa</th></tr>
          <tr class="hd">${sub3.repeat(4)}</tr></thead>
        <tbody>${body}<tr class="sm bd"><td colspan="3">JUMLAH</td><td class="n">${r0(tot.pagu)}</td>${tot.c.map((v) => `<td class="n">${r0(v)}</td>`).join('')}<td class="n">${r0(tsd)}</td><td class="n">${r0(tot.pagu - tsd)}</td><td class="n">${tot.pagu ? Math.round((tsd / tot.pagu) * 100) : 0}</td><td class="n">${tot.pagu ? 100 - Math.round((tsd / tot.pagu) * 100) : 0}</td></tr>
          ${bpView ? `${pen.html}<tr><td colspan="19">&nbsp;</td></tr>${pgl.html}${blk('SALDO KAS', saldo, 1, 0)}` : ''}</tbody></table>
      ${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 09 — SPJ Belanja Fungsional (B18)
  const NM_REK = { '5': 'BELANJA DAERAH', '5.1': 'BELANJA OPERASI', '5.1.01': 'Belanja Pegawai', '5.1.02': 'Belanja Barang dan Jasa', '5.1.03': 'Belanja Bunga', '5.1.04': 'Belanja Subsidi', '5.1.05': 'Belanja Hibah', '5.1.06': 'Belanja Bantuan Sosial',
    '5.2': 'BELANJA MODAL', '5.2.01': 'Belanja Modal Tanah', '5.2.02': 'Belanja Peralatan dan Mesin', '5.2.03': 'Belanja Gedung dan Bangunan', '5.2.04': 'Belanja Jalan, Jaringan, dan Irigasi', '5.2.05': 'Belanja Aset Tetap Lainnya', '5.2.06': 'Belanja Aset Lainnya',
    '5.3': 'BELANJA TIDAK TERDUGA', '5.4': 'BELANJA TRANSFER' };
  function spjFungsional(doc, ctx) {
    const bpView = isBpBook(ctx.buku);
    const subs = (doc.subkegiatan || []).filter((s) => (bpView || norm(s.bidang) === norm(ctx.buku))).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    const vec = (b) => { const c = []; for (const j of J4) { const l = Number(b.split?.lalu?.[j]) || 0, i = Number(b.split?.ini?.[j]) || 0; c.push(l, i, l + i); } return c; };
    const sdOf = (c) => c[2] + c[5] + c[8] + c[11];
    const zero = () => ({ pagu: 0, c: Array(12).fill(0) });
    const addTo = (a, pagu, c) => { a.pagu += pagu; c.forEach((v, k) => { a.c[k] += v; }); };
    const row = (no, kode, uraian, a, cls) => `<tr class="${cls || ''}"><td class="c">${no}</td><td class="c kd">${esc(kode)}</td><td>${esc(uraian)}</td><td class="n">${r0(a.pagu)}</td>${a.c.map((v) => `<td class="n">${r0(v)}</td>`).join('')}<td class="n">${r0(sdOf(a.c))}</td><td class="n">${r0(a.pagu - sdOf(a.c))}</td></tr>`;
    const hier = new Map(), all = zero(), bid = new Map();
    for (const s of subs) for (const b of s.belanja || []) {
      if (!(b.pagu > 0)) continue;
      const c = vec(b);
      addTo(all, b.pagu, c);
      const p = String(b.kode).split('.');
      for (let n = 1; n <= 3 && n <= p.length; n++) { const k = p.slice(0, n).join('.'); if (!hier.has(k)) hier.set(k, zero()); addTo(hier.get(k), b.pagu, c); }
      const bn = s.bidang || '-'; if (!bid.has(bn)) bid.set(bn, zero()); addTo(bid.get(bn), b.pagu, c);
    }
    let html = [...hier.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })).map(([k, a]) => row('', k, NM_REK[k] || '', a)).join('');
    html += row('', '', 'JUMLAH', all, 'sm bd');
    html += row('', '', 'Dinas Lingkungan Hidup', all);
    const order = [...bid.keys()].sort((a, b) => (norm(a) === norm(BP_NAME) ? -1 : norm(b) === norm(BP_NAME) ? 1 : a.localeCompare(b)));
    for (const k of order) html += row('', '', k, bid.get(k));
    subs.forEach((s, i) => {
      const bl = (s.belanja || []).filter((b) => b.pagu > 0);
      if (!bl.length) return;
      const a = zero(); bl.forEach((b) => addTo(a, b.pagu, vec(b)));
      html += row(String(i + 1).padStart(2, '0') + '.', s.kode, s.nama, a, 'bd');
      for (const b of bl.sort((x, y) => String(x.kode).localeCompare(String(y.kode)))) { const z = zero(); addTo(z, b.pagu, vec(b)); html += row('', b.kode, b.nama, z); }
    });
    const th = (t, cs) => `<th colspan="${cs}">${t}</th>`;
    const sub3 = ['s.d. bulan lalu', 'bulan ini', 's.d. bulan ini'].map((t) => `<th>${t}</th>`).join('');
    return `<div class="bx bx-wide">${kop(doc, ctx, 'LAPORAN PERTANGGUNG JAWABAN BENDAHARA PENGELUARAN', '(SPJ BELANJA – FUNGSIONAL)')}
      <table class="bx-tb bx-w"><colgroup><col style="width:14pt"><col style="width:52pt"><col style="width:96pt"><col style="width:47pt">${'<col style="width:42pt">'.repeat(12)}<col style="width:46pt"><col style="width:44pt"></colgroup>
        <thead><tr class="hd"><th rowspan="2">No.</th><th rowspan="2">Kode Kegiatan</th><th rowspan="2">Uraian</th><th rowspan="2">Jumlah Anggaran (Rp.)</th>${th('SPJ - LS Gaji (Rp.)', 3)}${th('SPJ - LS Barang dan Jasa (Rp.)', 3)}${th('SPJ - UP/GU (Rp.)', 3)}${th('SPJ - TU (Rp.)', 3)}<th rowspan="2">Jumlah SPJ (LS + UP/GU + TU) s.d. bulan ini</th><th rowspan="2">Sisa Pagu Anggaran</th></tr><tr class="hd">${sub3.repeat(4)}</tr></thead>
        <tbody>${html}</tbody></table>${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 11 & 15 — Register Penutupan Kas / Berita Acara Opname Cash
  const KERTAS = [100000, 50000, 20000, 10000, 5000, 2000, 1000], LOGAM = [1000, 500, 200, 100, 50, 25];
  /** Pecahan uang: ctx.pc "100000:40,50000:1" (kertas, lalu logam dengan awalan L) atau diisi otomatis (pecahan terbesar dulu). */
  function kasData(doc, ctx) {
    const lap = doc.lap || {}, bpView = isBpBook(ctx.buku), s = lap.sisa || {};
    const bk = lap.books || {}; const key = Object.keys(bk).find((n) => norm(n) === norm(ctx.buku)); const x = bk[key] || { kas: {}, bank: {}, pgu: {}, ptu: {} };
    const b = lap.bku || {};
    let sdM, sdK;
    if (bpView) { sdM = (b.laluM || 0) + (b.iniBpM || 0) + (b.iniBppM || 0); sdK = (b.laluK || 0) + (b.iniBpK || 0) + (b.iniBppK || 0); }
    else { sdM = (doc.bkuSaldoAwal || 0) + (doc.bku || []).reduce((a, r) => a + (r.penerimaan || 0), 0); sdK = (doc.bku || []).reduce((a, r) => a + (r.pengeluaran || 0), 0); }
    const kas = bpView ? s.kasBp || 0 : x.kas.saldo || 0, bank = bpView ? s.bankBp || 0 : x.bank.saldo || 0;
    const panjar = bpView ? s.panjarBp || 0 : Math.abs((x.pgu.saldo || 0) + (x.ptu.saldo || 0)), pajak = bpView ? s.pajak || 0 : 0;
    const cnt = {}; let rest = Math.floor(kas);
    const pc = String(ctx.pc || '').split(',').filter(Boolean);
    if (pc.length) for (const t of pc) { const [d, n] = t.split(':'); cnt[d] = Number(n) || 0; }
    else for (const d of KERTAS) { cnt[d] = Math.floor(rest / d); rest -= cnt[d] * d; }
    const kertas = KERTAS.reduce((a, d) => a + (cnt[d] || 0) * d, 0), logam = LOGAM.reduce((a, d) => a + (cnt['L' + d] || 0) * d, 0);
    const fisik = kertas + logam, diff = Math.abs(kas - fisik);
    return { sdM, sdK, saldoBuku: sdM - sdK, kas, bank, panjar, pajak, cnt, kertas, logam, fisik, diff, ket: diff === 0 ? 'NIHIL' : 'KETIADAAN PECAHAN UANG KECIL' };
  }
  const kop2 = (l2, l3) => `<div class="bx-kop"><img src="/logo-bengkalis.png" alt=""><div class="bx-judul"><div class="j1">PEMERINTAH KABUPATEN BENGKALIS</div><div class="j2">${esc(l2)}</div><div class="j3">${esc(l3)}</div></div></div>`;
  const dl = (a, b2, bold) => `<div class="r${bold ? ' bd' : ''}"><span>${a}</span><span>${b2}</span></div>`;
  function penutupanKas(doc, ctx) {
    const k = kasData(doc, ctx), pj = pejabat(doc, ctx.buku), lap = doc.lap || {};
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    const prevP = pm === 1 ? `${py - 1}-12` : `${py}-${String(pm - 1).padStart(2, '0')}`;
    const lalu = tglPanjang(tglTutupDefault(prevP));
    const rp = (v) => `Rp. &nbsp;${rp2(v)}`;
    const pec = (arr, pre, unit) => arr.map((d) => dl(`Pecahan &nbsp; Rp. ${nf0.format(d)} &nbsp;= &nbsp;${k.cnt[pre + d] || 0} &nbsp;${unit}`, rp((k.cnt[pre + d] || 0) * d))).join('');
    const total = k.bank + k.kas + k.panjar + k.pajak;
    return `<div class="bx bx-doc">${kop2('DINAS LINGKUNGAN HIDUP', 'REGISTER PENUTUPAN KAS')}
      <div style="margin-top:28pt">
      ${dl('Tanggal Penutupan Kas : ' + esc(tglPanjang(ctx.tgl)), '')}${dl('Nama Penutup Kas : ' + esc(pj.bpJab + ' Dinas Lingkungan Hidup Kabupaten Bengkalis'), '')}
      ${dl('Tanggal Penutupan Kas yang Lalu : ' + esc(lalu), '')}${dl('Jumlah Transaksi s/d bulan : ' + esc(BLN[pm - 1] + ' ' + py), '')}
      <div style="height:6pt"></div>
      ${dl('— Jumlah Penerimaan s/d tanggal ' + esc(tglPanjang(ctx.tgl)), rp(k.sdM))}${dl('— Jumlah Pengeluaran s/d tanggal ' + esc(tglPanjang(ctx.tgl)), rp(k.sdK))}
      ${dl('Saldo Buku', rp(k.saldoBuku), 1)}${dl('Saldo Kas ' + esc(pj.bpJab.charAt(0) + pj.bpJab.slice(1).toLowerCase()), rp(k.fisik))}
      <div style="height:4pt"></div>Terdiri atas :
      <div class="bd">1. &nbsp;Uang Kertas :</div>${pec(KERTAS, '', 'lembar')}
      <div class="bd">2. &nbsp;Uang Logam :</div>${pec(LOGAM, 'L', 'keping')}
      <div class="bd">3. &nbsp;Kertas berharga dan bagian kas yang dizinkan ordonasi terdiri dari :</div><div>&nbsp;&nbsp;&nbsp;&nbsp;(SP2D, Wesel, Cek, Saldo Bank, materai)</div>
      ${dl('— Saldo Bank Riau Kepri Cab Bengkalis', rp(k.bank))}${dl('— Saldo Kas Tunai', rp(k.kas))}${dl('— Panjar pada PPTK/Bagian/Bidang', rp(k.panjar))}${dl('— Pajak yang belum disetorkan', rp(k.pajak))}
      ${dl('Total', rp(total), 1)}${dl('Perbedaan Positif / Negatif', rp(k.diff))}
      <div class="bd" style="margin-top:4pt">4. &nbsp;Penjelasan perbedaan baik positif maupun negatif :</div><div style="padding-left:12pt">${k.ket}</div></div>
      ${ttd(doc, ctx)}</div>`;
  }
  const hariIni = (iso) => { const t = parseIso(iso); return `${HARI[t.dow].toLowerCase()} tanggal ${terbilang(t.d).toLowerCase()} bulan ${BLN[t.m - 1].toLowerCase()} tahun ${terbilang(t.y).toLowerCase()}`; };
  function opnameCash(doc, ctx) {
    const k = kasData(doc, ctx), pj = pejabat(doc, ctx.buku), rp = (v) => `Rp. &nbsp;${rp2(v)}`;
    return `<div class="bx bx-doc">${kop2('DINAS LINGKUNGAN HIDUP', 'BERITA ACARA PENUTUPAN KAS')}<div class="j3" style="text-align:center;font-weight:700;margin-top:2pt">OPNAME CASH</div>
      <div style="margin-top:20pt;text-align:justify">Pada hari ini, ${hariIni(ctx.tgl)}, yang bertanda tangan dibawah ini :
      <div class="r2"><span>Nama</span><span>: ${esc(pj.pa)}</span></div><div class="r2"><span>Jabatan</span><span>: ${esc(pj.paJab.charAt(0) + pj.paJab.slice(1).toLowerCase())}</span></div>
      <p>Sesuai dengan Peraturan Dalam Negeri Nomor 13 Tahun 2006, tentang Pedoman Pengelolaan Keuangan Daerah, dalam hal ini kami melakukan pemeriksaan setempat (Opname Cash) pada :</p>
      <div class="r2"><span>Nama</span><span>: ${esc(pj.bp)}</span></div><div class="r2"><span>Jabatan</span><span>: ${esc(pj.bpJab.charAt(0) + pj.bpJab.slice(1).toLowerCase())}</span></div>
      <p>Berdasarkan Keputusan Bupati Bengkalis, ditugaskan mengurus uang, selanjutnya berdasarkan hasil pemeriksaan kas (Opname Cash), serta bukti-bukti yang berada dalam pengurusan itu, kami menemukan kenyataan sebagai berikut :</p>
      <p>Jumlah uang yang kami hitung dihadapan pejabat tersebut adalah :</p>
      ${dl('a) Uang Kertas', rp(k.kertas))}${dl('b) Uang Logam', rp(k.logam))}${dl('c) SP2D dan alat pembayaran lainnya yang belum dicairkan', rp(0))}${dl('d) Saldo Bank', rp(k.bank))}${dl('e) Surat/Panjar/barang/benda berharga yang diizinkan', rp(k.panjar))}
      ${dl('&nbsp;&nbsp;&nbsp;Jumlah', rp(k.fisik + k.bank + k.panjar), 1)}
      <p>Saldo uang menurut Buku Umum Bendahara Pengeluaran/Bendahara Pengeluaran Pembantu,</p>
      ${dl('Saldo Kas', rp(k.kas))}${dl('Uang Panjar', rp(k.panjar))}${dl('Perbedaan positif/negatif antara saldo kas dan saldo buku', rp(k.diff))}
      <p>Penjelasan perbedaan positif/negatif, ${k.diff === 0 ? 'NIHIL' : 'Karena Kesulitan Uang Recehan'}.</p></div>
      <div class="bx-ttd" style="margin-top:20pt"><div class="kiri" style="left:46.6pt">Yang diperiksa,<br>${esc(pj.bpJab)}<div class="sp"></div>${esc(pj.bp)}<br>NIP. ${esc(pj.bpNip)}</div>
        <div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>Yang Memeriksa,<br>${esc(pj.paJab)}<div class="sp"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div></div></div>`;
  }

  // ------------------------------------------------------------------ 12 — Laporan Realisasi Anggaran Bendahara (SPJ Fungsional + Pra Realisasi)
  const pct2 = (a, b2) => `${b2 ? rp2((a / b2) * 100) : '0,00'}%`;
  function lraBendahara(doc, ctx) {
    const bpView = isBpBook(ctx.buku);
    const subs = (doc.subkegiatan || []).filter((s) => (bpView || norm(s.bidang) === norm(ctx.buku)) && (s.belanja || []).some((b) => b.pagu > 0)).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    const cell = (a) => { const pj = (a.gu || 0) + (a.tu || 0), tot = a.real + pj; return `<td class="n">${rp2(a.pagu)}</td><td class="n">${rp2(a.real)}</td><td class="n">${pct2(a.real, a.pagu)}</td><td class="n">${rp2(a.gu)}</td><td class="n">${rp2(a.tu)}</td><td class="n">${pct2(pj, a.pagu)}</td><td class="n">${rp2(tot)}</td><td class="n">${pct2(tot, a.pagu)}</td><td class="n">${rp2(a.pagu - tot)}</td>`; };
    const mk = (b) => ({ pagu: Number(b.pagu) || 0, real: Number(b.realSpj) || 0, gu: Number(b.panjarGu) || 0, tu: Number(b.panjarTu) || 0 });
    const body = subs.map((s, i) => {
      const bl = (s.belanja || []).filter((b) => b.pagu > 0).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
      const a = { pagu: 0, real: 0, gu: 0, tu: 0 }; bl.forEach((b) => { const m = mk(b); for (const k in a) a[k] += m[k]; });
      return `<tr class="bd"><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="kd">${esc(s.kode)}</td><td>${esc(s.nama)}</td>${cell(a)}</tr>`
        + bl.map((b) => `<tr><td></td><td class="kd">${esc(b.kode)}</td><td>${esc(b.nama)}</td>${cell(mk(b))}</tr>`).join('')
        + `<tr class="sm bd"><td></td><td></td><td>JUMLAH</td>${cell(a)}</tr>`;
    }).join('');
    const th = (t, cs, rs) => `<th${cs ? ` colspan="${cs}"` : ''}${rs ? ` rowspan="${rs}"` : ''}>${t}</th>`;
    const bln = (doc.meta?.periode || '');
    return `<div class="bx bx-wide">${kop2('DINAS LINGKUNGAN HIDUP', 'LAPORAN REALISASI ANGGARAN BENDAHARA PENGELUARAN')}<div class="bx-bln" style="text-align:right;font-size:8pt">${esc(bln)}</div>
      <table class="bx-tb bx-w bx-l"><colgroup><col style="width:20pt"><col style="width:86pt"><col style="width:134pt"><col style="width:66pt"><col style="width:66pt"><col style="width:38pt"><col style="width:62pt"><col style="width:62pt"><col style="width:38pt"><col style="width:66pt"><col style="width:38pt"><col style="width:66pt"></colgroup>
        <thead><tr class="hd">${th('', 3, 1)}${th('', 1, 1)}${th('SPJ Fungsional (B18)', 2)}${th('Pra Realisasi ( Pra SPJ )', 4)}${th('', 3, 1)}</tr>
        <tr class="hd">${th('Kode Kegiatan/<br>Rekening Belanja', 2)}${th('Uraian Belanja')}${th('Jumlah Anggaran')}${th('Realisasi')}${th('% Realisasi')}${th('Panjar UP/GU')}${th('Panjar TU')}${th('% Realisasi')}${th('Total Realisasi')}${th('% Realisasi')}${th('Sisa Pagu Anggaran')}</tr>
        <tr class="nm">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `<th>(${n})</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 13 — Laporan Realisasi Belanja Daerah per Bagian/Bidang
  const URUT_BIDANG = ['tata lingkungan', 'sampah', 'penaatan', 'pengendalian'];
  function rekapRealisasi(doc, ctx) {
    const map = new Map();
    for (const s of doc.subkegiatan || []) {
      const n = s.bidang || '-'; if (!map.has(n)) map.set(n, { pagu: 0, lalu: 0, ini: 0 });
      const a = map.get(n); a.pagu += Number(s.pagu) || 0; a.lalu += Number(s.realLalu) || 0; a.ini += Number(s.realIni) || 0;
    }
    const rank = (n) => (norm(n) === norm(BP_NAME) ? -1 : (() => { const i = URUT_BIDANG.findIndex((k) => norm(n).includes(k)); return i < 0 ? 99 : i; })());
    const names = [...map.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const t = { pagu: 0, lalu: 0, ini: 0 };
    const rows = names.map((n, i) => { const a = map.get(n); for (const k in t) t[k] += a[k]; return `<tr><td class="c">${i + 1}.</td><td>${esc(n)}</td><td class="n">${rp2(a.pagu)}</td><td class="n">${rp2(a.lalu)}</td><td class="n">${rp2(a.ini)}</td><td class="n">${rp2(a.lalu + a.ini)}</td><td class="n">${rp2(a.pagu - a.lalu - a.ini)}</td></tr>`; }).join('');
    return `<div class="bx bx-wide">${kop2('DINAS LINGKUNGAN HIDUP', 'LAPORAN REALISASI BELANJA DAERAH')}<div style="text-align:right;font-size:8pt">${esc(doc.meta?.periode || '')}</div>
      <table class="bx-tb bx-w bx-l"><colgroup><col style="width:24pt"><col style="width:230pt"><col style="width:88pt"><col style="width:88pt"><col style="width:88pt"><col style="width:88pt"><col style="width:88pt"></colgroup>
        <thead><tr class="hd"><th>No.</th><th>Nama Bagian / Bidang</th><th>Anggaran (Rp.)</th><th>Realisasi Bulan Lalu (Rp.)</th><th>Realisasi Bulan Ini (Rp.)</th><th>Realisasi s/d Bulan Ini (Rp.)</th><th>Sisa Anggaran (Rp.)</th></tr>
        <tr class="nm">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${rows}<tr class="sm bd"><td></td><td>Jumlah</td><td class="n">${rp2(t.pagu)}</td><td class="n">${rp2(t.lalu)}</td><td class="n">${rp2(t.ini)}</td><td class="n">${rp2(t.lalu + t.ini)}</td><td class="n">${rp2(t.pagu - t.lalu - t.ini)}</td></tr></tbody></table>${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 14 — BKU versi SIPD
  function bkuSipd(doc, ctx) {
    const lap = doc.lap || {}, b = lap.bku || {}, bpView = isBpBook(ctx.buku);
    const rows = (doc.bku || []).filter((r) => r.penerimaan || r.pengeluaran);
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    const prev = pm === 1 ? `Desember ${py - 1}` : `${BLN[(pm || 1) - 2]} ${py}`;
    const awal = Number(doc.bkuSaldoAwal) || 0;
    const lalu = bpView ? (b.laluM || 0) - (b.laluK || 0) : awal;
    const iniM = (b.iniBpM || 0) + (bpView ? b.iniBppM || 0 : 0), iniK = (b.iniBpK || 0) + (bpView ? b.iniBppK || 0 : 0);
    const akhir = bpView ? lalu + iniM - iniK : (doc.bku?.length ? doc.bku[doc.bku.length - 1].saldo : awal);
    const tg = (d) => { const m = String(d).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${+m[1]} ${BLN[+m[2] - 1]} ${m[3]}` : esc(d); };
    const body = rows.map((r) => `<tr><td class="c">${tg(r.tanggal)}</td><td class="c">${esc(r.noBku)}</td><td>${esc(r.uraian)}</td><td class="c kd">${esc((r.kl && r.kl.length ? r.kl : [r.kode || '']).join('\n')).replace(/\n/g, '<br>')}</td><td class="n">${dash(r.penerimaan)}</td><td class="n">${dash(r.pengeluaran)}</td><td class="n">${money(r.saldo)}</td></tr>`).join('');
    const lbl = (a, v) => `<div style="display:flex;gap:6pt;font-size:8pt;line-height:12pt"><span style="width:200pt">${a}</span><span>: Rp.</span><span style="width:90pt;text-align:right">${money(v)}</span></div>`;
    return `<div class="bx">${kop2('BUKU KAS UMUM', '').replace('<div class="j3"></div>', '')}
      <div class="bx-idn" style="margin-top:8pt"><table><tr><td>Perangkat Daerah</td><td>:</td><td>${esc((doc.meta?.opd || 'DINAS LINGKUNGAN HIDUP').toUpperCase())}</td></tr><tr><td>Pengguna Anggaran</td><td>:</td><td>${esc(pejabat(doc, ctx.buku).pa)}</td></tr><tr><td>${pejabat(doc, ctx.buku).bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran'}</td><td>:</td><td>${esc(pejabat(doc, ctx.buku).bp)}</td></tr></table></div>
      <table class="bx-tb" style="margin-top:6pt"><colgroup><col style="width:62pt"><col style="width:60pt"><col style="width:150pt"><col style="width:64pt"><col style="width:67pt"><col style="width:67pt"><col style="width:68.5pt"></colgroup>
        <thead><tr class="hd"><th>Tanggal</th><th>No. BKU</th><th>Uraian</th><th>Kode Rekening</th><th>Penerimaan (Rp.)</th><th>Pengeluaran (Rp.)</th><th>Saldo (Rp.)</th></tr><tr class="nm"><th>(1)</th><th>(2)</th><th>(3)</th><th>(4)</th><th>(5)</th><th>(6)</th><th>(7)</th></tr></thead>
        <tbody><tr class="sl"><td></td><td></td><td class="bd">SALDO BULAN ${esc(prev.toUpperCase())}</td><td></td><td class="n bd">${rp2(bpView ? b.laluM : awal)}</td><td class="n bd">${rp2(bpView ? b.laluK : 0)}</td><td class="n bd">${money(lalu)}</td></tr>${body}
          <tr class="sm bd"><td colspan="6">Saldo</td><td class="n">${money(akhir)}</td></tr></tbody></table>
      <div style="margin-top:6pt">${lbl('Saldo Sampai Bulan Lalu (UP/GU/TU)', lalu)}${lbl('Saldo Bulan Ini (UP/GU/TU)', iniM - iniK)}${lbl('Saldo Sampai Bulan Ini (UP/GU/TU)', akhir)}</div>${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 16 — Resume Pelaporan Penatausahaan Keuangan
  function resumePenatausahaan(doc, ctx) {
    const R = doc.resume || {}, A = doc.lap?.adm || { m: {}, k: {} }, pj = pejabat(doc, ctx.buku), lap = doc.lap || {};
    const z = { lalu: 0, ini: 0, sd: 0 };
    const rr = (k) => { const x = R[k] || z; return [x.lalu || 0, x.ini || 0, x.sd ?? (x.lalu || 0) + (x.ini || 0)]; };
    const sumv = (...xs) => [0, 1, 2].map((i) => xs.reduce((a, x) => a + x[i], 0));
    const av = (side, key, cols) => { const x = (A[side] || {})[key] || { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] }; const l = cols.reduce((a, c) => a + (x.lalu[c] || 0), 0), i = cols.reduce((a, c) => a + (x.ini[c] || 0), 0); return [l, i, l + i]; };
    const ALL = [0, 1, 2, 3], row = (no, lbl, v, bold) => `<tr class="${bold ? 'bd' : ''}"><td class="c">${no}</td><td>${lbl}</td><td class="n">${rp2(v[0])}</td><td class="n">${rp2(v[1])}</td><td class="n">${rp2(v[2])}</td></tr>`;
    const hd = (t) => `<tr class="hd"><th></th><th style="text-align:left">${t}</th><th>Bulan Lalu</th><th>Bulan Ini</th><th>s.d Bulan Ini</th></tr>`;
    const pjk = (side) => {
      const g = (...k) => sumv(...k.map((x) => av(side, x, ALL)));
      return [['PPn', g('ppn')], ['PPh 21', g('pph21')], ['PPh 22', g('pph22')], ['PPh 23', g('pph23')], ['PPh Pasal 4 ( 2 )', g('pph4')], ['Lain-lain', g('lain', 'zakat')], ['Iuran Wajib Pajak', g('iwp1', 'iwp4', 'iwp8')], ['Tabungan Perumahan Pegawai', g('tapera')], ['Lainnya (Pajak Restoran/Retribusi Daerah)', g('pRest')], ['Lainnya (Pajak Hotel/Retribusi Daerah)', g('pHotel')], ['Lainnya (Pajak Lainnya/Retribusi Daerah)', g('pLain')]];
    };
    const pjM = pjk('m'), pjK = pjk('k');
    const sp2d = sumv(av('m', 'spd', ALL)), pel = av('m', 'pelUpgu', ALL), pelKas = av('m', 'pelKas', ALL), jgM = av('m', 'jg', ALL), pjMt = sumv(...pjM.map((x) => x[1])), temM = av('m', 'temuan', ALL);
    const totM = sumv(sp2d, pel, pelKas, jgM, pjMt, temM);
    const spj = av('k', 'spj', ALL), pelK = av('k', 'pelUpgu', ALL), pelKasK = av('k', 'pelKas', ALL), setor = av('k', 'setor', ALL), jgK = av('k', 'jg', ALL), pjKt = sumv(...pjK.map((x) => x[1])), temK = av('k', 'temuan', ALL);
    const totK = sumv(pelK, pelKasK, spj, setor, jgK, pjKt);
    const sub = (lbl, v) => row('', '&nbsp;&nbsp;&nbsp;' + lbl, v);
    const sdBku = rr('Saldo');
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    return `<div class="bx bx-doc">${kop2('DINAS LINGKUNGAN HIDUP', 'RESUME PELAPORAN PENATAUSAHAAN KEUANGAN')}<div class="j3" style="text-align:center;font-weight:700">BULAN ${esc((BLN[pm - 1] || '').toUpperCase())} TAHUN ${py}</div>
      <table class="bx-tb bx-rs" style="margin-top:10pt"><colgroup><col style="width:24pt"><col style="width:236pt"><col style="width:92.5pt"><col style="width:92.5pt"><col style="width:92.5pt"></colgroup><tbody>
        <tr><td class="c">1.</td><td colspan="4">Nama Pengguna Anggaran : ${esc(pj.pa)}</td></tr><tr><td class="c">2.</td><td colspan="4">NIP. : ${esc(pj.paNip)}</td></tr>
        <tr><td class="c">3.</td><td colspan="4">Nama ${esc(pj.bpJab.charAt(0) + pj.bpJab.slice(1).toLowerCase())} : ${esc(pj.bp)}</td></tr><tr><td class="c">4.</td><td colspan="4">NIP. : ${esc(pj.bpNip)}</td></tr>
        ${hd('Saldo menurut BKU')}${row('5.', 'Penerimaan', rr('Penerimaan'))}${row('6.', 'Pengeluaran', rr('Pengeluaran'))}${row('7.', 'Saldo', sdBku, 1)}
        ${hd('Saldo BKU Terdiri dari')}${row('8.', 'Saldo Kas Tunai', rr('Saldo Kas Tunai'))}${row('9.', 'Saldo Simpanan Bank', rr('Saldo Simpanan Bank'))}${row('10.', 'Saldo Panjar', rr('Saldo Panjar'))}${sub('Saldo Panjar UP/GU', rr('Saldo Panjar UP/GU'))}${sub('Saldo Panjar TU', rr('Saldo Panjar TU'))}${row('11.', 'Saldo Pajak', rr('Saldo Pajak'))}
        ${row('', 'Jumlah', sumv(rr('Saldo Kas Tunai'), rr('Saldo Simpanan Bank'), rr('Saldo Panjar'), rr('Saldo Pajak')), 1)}
        ${hd('PENERIMAAN')}${row('12.', 'SP2D', sp2d)}${sub('SP2D Gaji dan Tunjangan', av('m', 'spd', [0]))}${sub('SP2D UP/GU', av('m', 'spd', [2]))}${sub('SP2D TU', av('m', 'spd', [3]))}${sub('SP2D Barang Jasa', av('m', 'spd', [1]))}
        ${row('13.', 'Pelimpahan UP/GU (Giro Bank)', pel)}${row('14.', 'Pelimpahan Kas Tunai', pelKas)}${row('15.', 'Jasa Giro', jgM)}${row('16.', 'Pajak', pjMt)}${pjM.map((x) => sub(x[0], x[1])).join('')}${row('17.', 'Temuan Pemeriksaan Tahun Lalu/Berjalan', temM)}${row('', 'Jumlah Penerimaan', totM, 1)}
        ${hd('PENGELUARAN')}${row('18.', 'Pelimpahan UP/GU (Giro Bank)', pelK)}${row('19', 'Pelimpahan Kas Tunai', pelKasK)}${row('20', 'Total yang dibelanjakan / SPJ', spj)}${sub('SPJ Gaji dan Tunjangan', av('k', 'spj', [0]))}${sub('SPJ UP/GU', av('k', 'spj', [2]))}${sub('SPJ TU', av('k', 'spj', [3]))}${sub('SPJ Barang dan Jasa', av('k', 'spj', [1]))}
        ${row('21.', 'Total Setoran Kas Daerah', setor)}${sub('Kasda Gaji dan Tunjangan', av('k', 'setor', [0]))}${sub('Kasda LS Barang Jasa', av('k', 'setor', [1]))}${sub('Kasda UP/GU', av('k', 'setor', [2]))}${sub('Kasda TU', av('k', 'setor', [3]))}${sub('Setoran Kasda Temuan Pemeriksaan', temK)}
        ${row('22.', 'Jasa Giro', jgK)}${row('23.', 'Pajak', pjKt)}${pjK.map((x) => sub(x[0], x[1])).join('')}${row('', 'Jumlah Pengeluaran', totK, 1)}
        <tr class="bd"><td></td><td>Saldo</td><td></td><td></td><td class="n">${rp2(totM[2] - totK[2])}</td></tr></tbody></table>
      <div class="bx-ttd" style="margin-top:20pt"><div class="kiri">Yang Memeriksa :<br>${esc(pj.paJab)}<div class="sp"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div><div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>Yang Menyerahkan<br>${esc(pj.bpJab)}<div class="sp"></div>${esc(pj.bp)}<br>NIP. ${esc(pj.bpNip)}</div></div></div>`;
  }

  // ------------------------------------------------------------------ 17 — Register SPM / SP2D
  function registerSpm(doc, ctx) {
    const bpView = isBpBook(ctx.buku);
    const rows = (doc.spm || []).filter((x) => bpView || norm(x.bidang) === norm(ctx.buku));
    const JL = { LSG: 'LS GJ', LSB: 'LS BJ', 'LSB SKPD': 'LS BJ', 'UP/GU': 'UP/GU', TU: 'TU' };
    let tot = 0;
    const body = rows.map((x, i) => { tot += x.jumlah; return `<tr><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="c">${esc(x.noBku)}</td><td class="c">${esc(x.spmD || '')}</td><td class="c kd">${esc(x.noSpm)}</td><td class="c">${esc(x.sp2dD || '')}</td><td class="c kd">${esc(x.noSp2d)}</td><td class="c">${esc(JL[x.jenis] || x.jenis)}</td><td>${esc(x.uraian)}</td><td class="n">${rp2(x.jumlah)}</td><td>${esc(x.bidang)}</td></tr>`; }).join('');
    const [py, pm] = String(doc.lap?.periode || '').split('-').map(Number);
    return `<div class="bx bx-wide">${kop2('DINAS LINGKUNGAN HIDUP', 'REGISTER SPM/SP2D')}<div class="j3" style="text-align:center;font-weight:700;font-size:11pt">BULAN ${esc((BLN[pm - 1] || '').toUpperCase())} TAHUN ANGGARAN ${py}</div>
      <table class="bx-tb bx-w bx-l" style="margin-top:8pt"><colgroup><col style="width:22pt"><col style="width:64pt"><col style="width:46pt"><col style="width:84pt"><col style="width:46pt"><col style="width:84pt"><col style="width:34pt"><col style="width:200pt"><col style="width:78pt"><col style="width:100pt"></colgroup>
        <thead><tr class="hd"><th rowspan="2">No.</th><th rowspan="2">No. BKU</th><th colspan="2">SPM</th><th colspan="2">SP2D</th><th rowspan="2">Jenis</th><th rowspan="2">Uraian</th><th rowspan="2">Jumlah SP2D (Rp)</th><th rowspan="2">BIDANG</th></tr><tr class="hd"><th>Tanggal</th><th>Nomor</th><th>Tanggal</th><th>Nomor</th></tr>
        <tr class="nm">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${body}<tr class="sm bd"><td colspan="8" style="text-align:right">JUMLAH</td><td class="n">${rp2(tot)}</td><td></td></tr></tbody></table>${ttd(doc, ctx)}</div>`;
  }


  // ------------------------------------------------------------------ 18 — DTH
  function dth(doc, ctx) {
    const rows = doc.lap?.dth || [];
    const [py, pm] = String(doc.lap?.periode || '').split('-').map(Number);
    let tot = 0;
    const body = rows.map((x, i) => { tot += x.jumlah; return `<tr><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="kd">${esc(x.spmNo)}</td><td class="n">${rp2(x.nilaiSpm)}</td><td class="kd">${esc(x.sp2dNo)}</td><td class="n">${rp2(x.nilaiSpm)}</td><td>${esc(x.uraian)}</td><td class="c">${esc(x.kodeAkun)}</td><td>${esc(x.jenis)}</td><td class="n">${rp2(x.jumlah)}</td><td class="c">${esc(x.npwp)}</td><td>${esc(x.rekanan)}</td><td class="c">${esc(x.ntpn)}</td><td class="c">${esc(x.billing)}</td><td>${esc(x.bidang)}</td></tr>`; }).join('');
    return `<div class="bx bx-wide">${kop2('DINAS LINGKUNGAN HIDUP', 'DAFTAR TRANSAKSI HARIAN (DTH)')}<div class="j3" style="text-align:center;font-weight:700;font-size:11pt">BULAN ${esc((BLN[pm - 1] || '').toUpperCase())} TAHUN ANGGARAN ${py}</div>
      <table class="bx-tb bx-w bx-l" style="margin-top:8pt"><colgroup><col style="width:20pt"><col style="width:80pt"><col style="width:56pt"><col style="width:80pt"><col style="width:56pt"><col style="width:140pt"><col style="width:36pt"><col style="width:32pt"><col style="width:52pt"><col style="width:68pt"><col style="width:76pt"><col style="width:64pt"><col style="width:62pt"><col style="width:70pt"></colgroup>
        <thead><tr class="hd"><th rowspan="3">No.</th><th colspan="2">SPM</th><th colspan="2">SP2D</th><th rowspan="3">Uraian</th><th colspan="3">Potongan Pajak</th><th rowspan="3">NPWP Rekanan / NPWP Bendahara</th><th rowspan="3">Nama Rekanan / Nama Bendahara</th><th rowspan="3">NTPN</th><th rowspan="3">ID Billing / Kode Billing</th><th rowspan="3">Bagian</th></tr>
        <tr class="hd"><th>Nomor</th><th>Nilai Belanja</th><th>Nomor</th><th>Nilai Belanja</th><th>Kode Akun</th><th>Jenis Pajak</th><th>Jumlah</th></tr>
        <tr class="nm">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${body}<tr class="sm bd"><td colspan="8" style="text-align:right">JUMLAH</td><td class="n">${rp2(tot)}</td><td colspan="5"></td></tr></tbody></table>${ttd(doc, ctx)}</div>`;
  }

  // ------------------------------------------------------------------ 19 — RTH
  const BID_ORDER = ['Bidang Tata Lingkungan', 'Bidang Pengelolaan Sampah dan Limbah B3', 'Bidang Penaatan Dan Peningkatan Kapasitas Lingkungan Hidup', 'Bidang Pengendalian Pencemaran Dan Kerusakan Lingkungan'];
  function rth(doc, ctx) {
    const lap = doc.lap || {}, R = lap.rth || {};
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    const bpView = isBpBook(ctx.buku);
    const keys = Object.keys(R);
    const find = (n) => keys.find((k) => norm(k) === norm(n));
    const extra = keys.filter((k) => !isBpBook(k) && !BID_ORDER.some((b) => norm(b) === norm(k)));
    const names = [BP_NAME, ...BID_ORDER, ...extra];
    const rows = names.filter((n) => bpView || norm(n) === norm(ctx.buku));
    let a = 0, b = 0, c = 0;
    const cell = (n, v) => (n ? `${n} Berkas` : '');
    const body = rows.map((n) => {
      const r = R[find(n)] || { spmN: 0, spmV: 0, pajak: 0 };
      a += r.spmN; b += r.spmV; c += r.pajak;
      return `<tr><td class="c">${rows.indexOf(n) + 2}.</td><td>${esc(n)}</td><td class="c">${r.spmN ? r.spmN + ' Berkas' : ''}</td><td class="n">${r.spmN ? rp2(r.spmV) : ''}</td><td class="c">${r.spmN ? r.spmN + ' Berkas' : ''}</td><td class="n">${r.spmN ? rp2(r.spmV) : ''}</td><td class="n">${r.pajak ? rp2(r.pajak) : ''}</td><td></td></tr>`;
    }).join('');
    return `<div class="bx">${kop2('REKAPITULASI TRANSAKSI HARIAN BELANJA (RTH)', `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ${py}`).replace('<div class="j1">PEMERINTAH KABUPATEN BENGKALIS</div>', '<div class="j1">PEMERINTAH KABUPATEN BENGKALIS</div>')}
      <table class="bx-tb" style="margin-top:12pt;font-size:7pt;line-height:8.5pt"><colgroup><col style="width:26pt"><col style="width:150pt"><col style="width:42pt"><col style="width:78pt"><col style="width:42pt"><col style="width:78pt"><col style="width:76pt"><col style="width:46pt"></colgroup>
        <thead><tr class="hd"><th rowspan="2">No.</th><th rowspan="2">NAMA BAGIAN / BIDANG</th><th colspan="2">SPM</th><th colspan="2">SP2D</th><th rowspan="2">Jumlah Potongan Pajak</th><th rowspan="2">Ket.</th></tr>
        <tr class="hd"><th>Jumlah Total</th><th>Nilai Total</th><th>Jumlah Total</th><th>Nilai Total</th></tr>
        <tr class="nm">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody><tr><td class="c">1.</td><td>SKPD</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>${body}
        <tr class="sm bd"><td colspan="2" style="text-align:center">Jumlah</td><td class="c">${a} Berkas</td><td class="n">${rp2(b)}</td><td class="c">${a} Berkas</td><td class="n">${rp2(b)}</td><td class="n">${rp2(c)}</td><td></td></tr></tbody></table>${ttd(doc, ctx)}</div>`;
  }

  const LIST = [
    { id: 'bp-01', no: '01', judul: 'BKU — Buku Kas Umum', desc: 'Buku Kas Umum bulan terpilih: saldo bulan lalu, transaksi, jumlah BP/BPP, dan rincian sisa kas', render: bku },
    { id: 'bp-02', no: '02', judul: 'Buku Pembantu Kas Tunai', desc: 'Mutasi kas tunai bulan terpilih (BP; BPP ikut akun bidang)', render: pembantu('kas') },
    { id: 'bp-03', no: '03', judul: 'Buku Pembantu Simpanan/Bank', desc: 'Mutasi rekening bank bulan terpilih termasuk jasa giro', render: pembantu('bank') },
    { id: 'bp-04', no: '04', judul: 'Buku Pembantu Panjar', desc: 'Panjar diberikan, SPJ/pengembalian, dan sisa panjar', render: pembantu('panjar') },
    { id: 'bp-05', no: '05', judul: 'Buku Pembantu Pajak', desc: 'Pemotongan dan penyetoran pajak (gabungan BP + BPP)', render: pembantu('pajak') },
    { id: 'bp-06', no: '06', judul: 'Rekap Pengeluaran per Rincian Objek', desc: 'Satu halaman per rekening belanja: LS-GJ, LS-BJ, UP/GU, TU, pagu dan sisa pagu', render: rincianObjek },
    { id: 'bp-07', no: '07', judul: 'LPJ Bendahara (TU / GU / LS)', desc: 'Laporan pertanggungjawaban per jenis dana: TU, UP/GU, LS', render: lpjBuku },
    { id: 'bp-08', no: '08', judul: 'SPJ Belanja – Administratif', desc: 'SPJ per sub kegiatan (LS Gaji, LS Barang/Jasa, UP/GU, TU) dan blok penerimaan/pengeluaran', render: spjAdm, o: 'landscape' },
    { id: 'bp-09', no: '09', judul: 'SPJ Belanja – Fungsional (B18)', desc: 'SPJ per rekening: hierarki rekening, per bidang, per sub kegiatan dan rekening', render: spjFungsional, o: 'landscape' },
    { id: 'bp-11', no: '11', judul: 'Register Penutupan Kas', desc: 'Penutupan kas akhir bulan: saldo buku, pecahan uang, bank, tunai, panjar, pajak', render: penutupanKas },
    { id: 'bp-12', no: '12', judul: 'Laporan Realisasi Anggaran Bendahara', desc: 'Realisasi SPJ, panjar UP/GU & TU, total realisasi dan sisa pagu per sub kegiatan dan rekening', render: lraBendahara, o: 'landscape' },
    { id: 'bp-13', no: '13', judul: 'Rekap Realisasi Belanja per Bagian/Bidang', desc: 'Anggaran, realisasi bulan lalu, bulan ini, s/d bulan ini dan sisa per bidang', render: rekapRealisasi, o: 'landscape' },
    { id: 'bp-14', no: '14', judul: 'BKU versi SIPD', desc: 'Buku Kas Umum format SIPD dengan saldo UP/GU/TU', render: bkuSipd },
    { id: 'bp-15', no: '15', judul: 'Berita Acara Opname Cash', desc: 'Berita acara pemeriksaan kas (opname cash)', render: opnameCash },
    { id: 'bp-16', no: '16', judul: 'Resume Pelaporan Penatausahaan Keuangan', desc: 'Resume saldo BKU, penerimaan dan pengeluaran bulan lalu / bulan ini / s.d bulan ini', render: resumePenatausahaan },
    { id: 'bp-17', no: '17', judul: 'Register SPM / SP2D', desc: 'Daftar SPM dan SP2D yang diterima pada bulan terpilih', render: registerSpm, o: 'landscape' },
    { id: 'bp-18', no: '18', judul: 'DTH — Daftar Transaksi Harian', desc: 'Daftar transaksi harian: SPM/SP2D, uraian, potongan pajak, NPWP, NTPN dan ID billing', render: dth, o: 'landscape' },
    { id: 'bp-19', no: '19', judul: 'Rekap Transaksi Harian (RTH)', desc: 'Rekap jumlah dan nilai SPM/SP2D serta potongan pajak per bagian/bidang', render: rth },
  ];
  window.LapBP = { LIST, isBpBook, tglTutupDefault, terbilang, norm, BP_NAME };
})();
