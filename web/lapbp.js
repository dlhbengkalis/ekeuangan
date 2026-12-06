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

  /** Bulan/tahun di sudut kanan atas: teks biasa (bulan dipilih lewat filter di panel pratinjau). */
  function blnSel(doc, fallback) {
    const cur = doc.lap?.periode;
    if (!cur) return esc(fallback);
    const yr = cur.slice(0, 4), i = parseInt(cur.slice(5, 7), 10) - 1;
    return esc(`${BLN[i].toUpperCase()} ${yr}`);
  }

  /** Nomor BKU dua baris: pecah setelah garis miring kedua (BKU/DLH-B05/ + 10/2026/589). */
  function bkuNo(n) {
    const t = String(n == null ? '' : n), m = t.match(/^([^/]*\/[^/]*\/)(.+)$/);
    return m ? `<span style="white-space:nowrap">${esc(m[1])}</span><br><span style="white-space:nowrap">${esc(m[2])}</span>` : esc(t);
  }

  /** Kop (logo + judul) dan blok identitas, sama untuk semua laporan. */
  function kop(doc, ctx, judul, sub, o = {}) {
    const pj = pejabat(doc, ctx.buku);
    const bln = (doc.meta?.periode || '').split(' ')[0].toUpperCase();
    return `<div class="bx-kop"><img src="/logo-bengkalis.png" alt=""><div class="bx-judul"><div class="j1">PEMERINTAH KABUPATEN BENGKALIS</div><div class="j2">${esc(judul)}</div>${sub ? `<div class="j3">${esc(sub)}</div>` : ''}</div></div>
      <div class="bx-idn${o.extra ? ' bx-idn-x' : ''}"><table><tr><td>SKPD</td><td>:</td><td>${esc((doc.meta?.opd || 'DINAS LINGKUNGAN HIDUP').toUpperCase())}</td></tr>
        <tr><td>Pengguna Anggaran</td><td>:</td><td>${esc(pj.pa)}</td></tr>
        <tr><td>${pj.bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran'}</td><td>:</td><td>${esc(pj.bp)}</td></tr>${(o.extra || []).map(([a, b]) => `<tr><td>${esc(a)}</td><td>:</td><td>${esc(b)}</td></tr>`).join('')}</table>${o.noBln ? '' : `<div class="bx-bln">${blnSel(doc, bln)}</div>`}</div>`;
  }
  function ttd(doc, ctx, v) {
    const pj = pejabat(doc, ctx.buku);
    return `<div class="bx-ttd${v ? ' ' + v : ''}"><div class="kiri">MENGETAHUI :<br>${esc(pj.paJab)}<div class="sp"></div><div class="nm">${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div></div>
      <div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>${esc(pj.bpJab)}<div class="sp"></div><div class="nm">${esc(pj.bp)}<br>NIP. ${esc(pj.bpNip)}</div></div></div>`;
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
    const body = rows.map((r) => `<tr><td class="c">${bkuNo(r.noBku)}</td><td class="c">${tglBaris(r.tanggal)}</td><td>${esc(r.uraian)}</td><td class="c kd">${kodeCell(r)}</td><td class="n">${dash(r.penerimaan)}</td><td class="n">${dash(r.pengeluaran)}</td><td class="n">${rp2(r.saldo)}</td></tr>`).join('');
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
        return `<tr><td class="c">${bkuNo(r.noBku)}</td><td class="c">${tglBaris(r.tanggal)}</td><td>${esc(r.uraian)}</td><td class="c kd">${kind === 'bank' ? '' : kd}</td><td class="n">${dash(r.in)}</td><td class="n">${dash(r.out)}</td><td class="n">${money(saldo)}</td></tr>`;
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
      if ((ctx.sub && r.kl[0] !== ctx.sub) || (ctx.rek && r.kl[1] !== ctx.rek)) continue;
      const k = `${r.kl[0]}|${r.kl[1]}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const bel = new Map();
    for (const s of doc.subkegiatan || []) for (const b of s.belanja || []) bel.set(`${s.kode}|${b.kode}`, { s, b });
    const pj = pejabat(doc, ctx.buku);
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
      return `<div class="bx bx-pg">${kop(doc, ctx, 'BUKU REKAPITULASI PENGELUARAN', 'PER RINCIAN OBJEK', { extra: [['Kode Kegiatan', x.s.kode || k.split('|')[0]], ['Nama Sub Kegiatan', x.s.nama || '']], noBln: true })}
      <table class="bx-rc bx-hd bx-hd-x"><colgroup><col style="width:124pt"><col style="width:12pt"><col style="width:380pt"></colgroup><tbody>
        <tr><td>Kode Rekening</td><td>:</td><td>${esc(x.b.kode || k.split('|')[1])}</td></tr><tr><td>Nama Rekening</td><td>:</td><td>${esc(x.b.nama || '')}</td></tr>
        <tr><td>Pagu APBD</td><td>:</td><td>Rp. ${rp2(pagu)}</td></tr></tbody></table>
      <div class="bx-bln-r">${blnSel(doc, '')}</div>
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

  /** Pilihan filter laporan 06: sub kegiatan dan kode rekening yang punya pengeluaran pada periode. */
  function rincianOpts(doc) {
    const sub = new Map(), rek = new Map();
    const bel = new Map();
    for (const s of doc.subkegiatan || []) for (const b of s.belanja || []) bel.set(`${s.kode}|${b.kode}`, { s, b });
    for (const r of doc.lap?.bel || []) {
      const x = bel.get(`${r.kl[0]}|${r.kl[1]}`) || { s: {}, b: {} };
      sub.set(r.kl[0], x.s.nama || '');
      rek.set(`${r.kl[0]}|${r.kl[1]}`, { sub: r.kl[0], kode: r.kl[1], nama: x.b.nama || '' });
    }
    return { subs: [...sub].sort((a, b) => a[0].localeCompare(b[0])).map(([kode, nama]) => ({ kode, nama })), reks: [...rek.values()].sort((a, b) => a.kode.localeCompare(b.kode)) };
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
        let sub = 0, det = '';
        for (const [rk, v] of [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
          total += v; sub += v;
          det += `<tr><td class="c">${esc(rk)}</td><td>${esc(reks.get(`${sk}|${rk}`)?.nama || '')}</td><td class="n">${rp2(v)}</td></tr>`;
        }
        rows += `<tr class="bd"><td class="c">${esc(sk)}</td><td>${esc(subs.get(sk)?.nama || '')}</td><td class="n">${rp2(sub)}</td></tr>` + det;
      }
      const key = dana === 'TU' ? 'ptu' : dana === 'UP/GU' ? 'pgu' : '';
      const ex = key ? `<tr class="sm"><td colspan="2">Setoran Kas Daerah</td><td class="n">${rp2(sum((b) => b[key].setor))}</td></tr>
        <tr class="sm"><td colspan="2">Pelimpahan</td><td class="n">${rp2(sum((b) => b[key].given))}</td></tr>
        <tr class="sm"><td colspan="2">Persediaan ${dana === 'TU' ? 'TU' : 'UP/GU'} Awal Periode</td><td class="n">${rp2(Math.abs(sum((b) => b[key].lalu)))}</td></tr>
        <tr class="sm"><td colspan="2">Persediaan ${dana === 'TU' ? 'TU' : 'UP/GU'} Akhir Periode</td><td class="n">${rp2(Math.abs(sum((b) => b[key].saldo)))}</td></tr>` : '';
      return `<div class="bx bx-pg">${kop(doc, ctx, 'LAPORAN PERTANGGUNG JAWABAN BENDAHARA PENGELUARAN', judul)}
      <table class="bx-tb bx-t10"><colgroup><col style="width:92pt"><col style="width:348pt"><col style="width:98.5pt"></colgroup>
        <thead><tr class="hd"><th>Kode Kegiatan /<br>Rekening Belanja</th><th>Uraian Belanja</th><th>Realisasi</th></tr><tr class="nm"><th>(1)</th><th>(2)</th><th>(3)</th></tr></thead>
        <tbody>${rows}<tr class="sm bd"><td colspan="2">Total</td><td class="n">${rp2(total)}</td></tr>${ex}</tbody></table>${ttd(doc, ctx)}</div>`;
    };
    const j = ctx.jenis || '';
    return (!j || j === 'TU' ? mk('TAMBAHAN UANG (TU)', null, ['TU'], 'TU') : '') + (!j || j === 'GU' ? mk('UANG PERSEDIAAN / GANTI UANG (UP/GU)', null, ['UP/GU'], 'UP/GU') : '') + (!j || j === 'LS' ? mk('LANGSUNG (LS)', null, ['LSG', 'LSB', 'LSB SKPD'], 'LS') : '');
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
      return `<tr><td class="c">${i + 1}</td><td class="c kd">${esc(s.kode).replace(/^(\d+\.\d+\.\d+\.)/, '$1<br>')}</td><td>${esc(s.nama)}</td><td class="n">${r0(s.pagu)}</td>${c.map((v) => `<td class="n">${r0(v)}</td>`).join('')}<td class="n">${r0(sd)}</td><td class="n">${r0(s.pagu - sd)}</td><td class="n">${s.pagu ? Math.round((sd / s.pagu) * 100) : 0}</td><td class="n">${s.pagu ? 100 - Math.round((sd / s.pagu) * 100) : 0}</td></tr>`;
    }).join('');
    const tsd = tot.c[2] + tot.c[5] + tot.c[8] + tot.c[11];
    const A = lap.adm || { m: {}, k: {} };
    const cells = (x) => { const o = []; for (let i = 0; i < 4; i++) o.push(x.lalu[i], x.ini[i], x.lalu[i] + x.ini[i]); return o; };
    const zero = { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] };
    const add = (...xs) => { const r = { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] }; for (const x of xs) for (let i = 0; i < 4; i++) { r.lalu[i] += x.lalu[i]; r.ini[i] += x.ini[i]; } return r; };
    const blk = (lbl, x, bold, ind = 1) => { const c = x ? cells(x) : Array(12).fill(null); return `<tr class="sb ${bold ? 'bd' : ''}"><td></td><td colspan="2" style="padding-left:${ind ? 18.5 : 2.7}pt">${lbl}</td><td></td>${c.map((v) => `<td class="n">${v == null ? '' : r0(v)}</td>`).join('')}<td class="n">${x ? r0(c[2] + c[5] + c[8] + c[11]) : ''}</td><td></td><td></td><td></td></tr>`; };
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
    const sp = (t) => `<th colspan="3">${t}</th>`;
    const W = [14, 30, 77.6, 46, ...Array(12).fill(39.5), 46, 46, 16, 16];
    const NUM = [1, 2, 4, 5, ...Array.from({ length: 16 }, (_, i) => i + 6)];
    const pjd = pejabat(doc, ctx.buku);
    const idn = (y, a2, b2) => atLS(y, 41.4, a2, 6) + atLS(y, 147.5, ':', 6) + atLS(y, 156, b2, 6);
    return `<div class="bx bx-wide bx-l12 bx-l08">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [51, 11, 'LAPORAN PERTANGGUNG JAWABAN BENDAHARA PENGELUARAN'], [64, 10, '(SPJ BELANJA – ADMINISTRATIF)']], 456.4)}
      ${idn(102, 'Perangkat Daerah', esc((doc.meta?.opd || 'DINAS LINGKUNGAN HIDUP').toUpperCase()))}${idn(109.5, 'Pengguna Anggaran', esc(pjd.pa))}${idn(117, pjd.bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran', esc(pjd.bp))}${idn(124.5, 'Bulan', esc(blnTxt(doc).toUpperCase()))}
      <table class="bx-tb bx-w bx-ls bx-t5" style="margin-top:117.4pt"><colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:12.6pt"><th rowspan="2">No.</th><th rowspan="2">Kode<br>Kegiatan</th><th rowspan="2">Uraian</th><th rowspan="2">Jumlah Anggaran<br>(Rp.)</th>${sp('SPJ - LS Gaji (Rp.)')}${sp('SPJ - LS Barang dan Jasa (Rp.)')}${sp('SPJ - UP/GU (Uang Persediaan/Ganti Uang) (Rp.)')}${sp('SPJ - TU (Tambahan Uang) (Rp.)')}<th rowspan="2">Jumlah SPJ s.d.<br>bulan ini (Rp.)</th><th rowspan="2">Sisa Pagu<br>Anggaran (Rp.)</th><th rowspan="2">%<br>Real.</th><th rowspan="2">%<br>Sisa</th></tr>
          <tr style="height:9.9pt">${sub3.repeat(4)}</tr>
          <tr class="nm" style="height:6.6pt">${NUM.map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${body}<tr class="sm bd"><td colspan="3">JUMLAH</td><td class="n">${r0(tot.pagu)}</td>${tot.c.map((v) => `<td class="n">${r0(v)}</td>`).join('')}<td class="n">${r0(tsd)}</td><td class="n">${r0(tot.pagu - tsd)}</td><td class="n">${tot.pagu ? Math.round((tsd / tot.pagu) * 100) : 0}</td><td class="n">${tot.pagu ? 100 - Math.round((tsd / tot.pagu) * 100) : 0}</td></tr>
          ${bpView ? `${pen.html}<tr><td colspan="19">&nbsp;</td></tr>${pgl.html}${blk('SALDO KAS', saldo, 1, 0)}` : ''}</tbody></table>${ttdLS(doc, ctx, 40, 'tl8')}</div>`;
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
    const r2 = (v) => (Math.round((Number(v) || 0) * 100) === 0 ? '-' : rp2(v));
    const row = (no, kode, uraian, a, cls) => `<tr class="${cls || ''}"><td class="c">${no}</td><td class="c kd">${esc(kode)}</td><td>${esc(uraian)}</td><td class="n">${r2(a.pagu)}</td>${a.c.map((v) => `<td class="n">${r2(v)}</td>`).join('')}<td class="n">${r2(sdOf(a.c))}</td><td class="n">${r2(a.pagu - sdOf(a.c))}</td></tr>`;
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
    html += row('', 'JUMLAH', '', all, 'sm bd');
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
    const sub3 = ['s.d. bulan lalu', 'bulan ini', 's.d. bulan ini'].map((t) => `<th>${t}</th>`).join('');
    const sp = (t) => `<th colspan="3">${t}</th>`;
    const W = [17.7, 32, 85, 44.3, 43, 39.1, 41.7, 45.1, 39.2, 45, 42.4, 38.7, 41.8, 41.7, 42.5, 42.3, 45.6, 42.9];
    const NUM = [1, 2, 4, 5, ...Array.from({ length: 14 }, (_, i) => i + 6)];
    const pjd = pejabat(doc, ctx.buku);
    const idn = (y, a2, b2) => atLS(y, 41.4, a2, 6) + atLS(y, 147.5, ':', 6) + atLS(y, 156, b2, 6);
    return `<div class="bx bx-wide bx-l12 bx-l09">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [51, 11, 'LAPORAN PERTANGGUNG JAWABAN BENDAHARA PENGELUARAN'], [64, 10, '(SPJ BELANJA – FUNGSIONAL)']], 456.4)}
      ${idn(102, 'Perangkat Daerah', esc((doc.meta?.opd || 'DINAS LINGKUNGAN HIDUP').toUpperCase()))}${idn(109.5, 'Pengguna Anggaran', esc(pjd.pa))}${idn(117, pjd.bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran', esc(pjd.bp))}${idn(124.5, 'Bulan', esc(blnTxt(doc).toUpperCase()))}
      <table class="bx-tb bx-w bx-ls bx-t4" style="margin-top:117.4pt"><colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:12.6pt"><th rowspan="2">No.</th><th rowspan="2">Kode<br>Kegiatan</th><th rowspan="2">Uraian</th><th rowspan="2">Jumlah Anggaran<br>(Rp.)</th>${sp('SPJ - LS Gaji (Rp.)')}${sp('SPJ - LS Barang dan Jasa (Rp.)')}${sp('SPJ - UP/GU (Uang Persediaan/Ganti Uang) (Rp.)')}${sp('SPJ - TU (Tambahan Uang) (Rp.)')}<th rowspan="2">Jumlah SPJ (LS +<br>UP/GU + TU) s.d.<br>bulan ini (Rp.)</th><th rowspan="2">Sisa Pagu<br>Anggaran (Rp.)</th></tr>
          <tr style="height:9.9pt">${sub3.repeat(4)}</tr>
          <tr class="nm" style="height:5.4pt">${NUM.map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${html}</tbody></table>${ttdLS(doc, ctx, 40, 'tl8')}</div>`;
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
  const kop2 = (l2, l3, v) => `<div class="bx-kop${v ? ' ' + v : ''}"><img src="/logo-bengkalis.png" alt=""><div class="bx-judul"><div class="j1">PEMERINTAH KABUPATEN BENGKALIS</div><div class="j2">${esc(l2)}</div><div class="j3">${esc(l3)}</div></div></div>`;
  /** Kop mendatar (A4 mendatar, koordinat halaman PDF contoh): baris judul [y, ukuran pt, teks], terpusat di cx. */
  const kopLS = (rows, cx = 442.2) => `<div class="bx-kop kl"><img src="/logo-bengkalis.png" alt="">${rows.map(([y, sz, t]) => `<div class="kl-t" style="top:${(y - 25.9 + 0.8).toFixed(1)}pt;left:${(cx - 35.7 - 300).toFixed(1)}pt;font-size:${sz}pt;line-height:${sz}pt">${esc(t)}</div>`).join('')}</div>`;
  const blnTxt = (doc) => { const c = doc.lap?.periode; return c ? `${BLN[parseInt(c.slice(5, 7), 10) - 1]} ${c.slice(0, 4)}` : ''; };
  /** Teks absolut di halaman mendatar: y = puncak teks pada PDF contoh. */
  const atLS = (y, x, h, sz, st = '', cls = '') => `<div class="rg ${cls}" style="top:${(y - 25.9 + 0.8).toFixed(1)}pt;left:${(x - 35.7).toFixed(1)}pt;font-size:${sz}pt;line-height:${sz}pt;height:${sz}pt;${st}">${h}</div>`;
  const ttdLS = (doc, ctx, gap = 39, v = '') => { const pj = pejabat(doc, ctx.buku);
    return `<div class="bx-ttd tl ${v}" style="margin-top:${gap}pt"><div class="kiri">MENGETAHUI :<br>${esc(pj.paJab)}<div class="sp"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div>
      <div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>${esc(pj.bpJab)}<div class="sp"></div>${esc(pj.bp)}<br>NIP. ${esc(pj.bpNip)}</div></div>`; };
  const dl = (a, b2, bold) => `<div class="r${bold ? ' bd' : ''}"><span>${a}</span><span>${b2}</span></div>`;
  const cap = (t) => String(t || '').toLowerCase().replace(/(^|\s)(\S)/g, (m, a, c) => a + c.toUpperCase());
  /** Register Penutupan Kas — tata letak absolut mengikuti PDF contoh (A4 tegak, baris 12pt). */
  function penutupanKas(doc, ctx) {
    const k = kasData(doc, ctx), pj = pejabat(doc, ctx.buku), lap = doc.lap || {};
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    const prevP = pm === 1 ? `${py - 1}-12` : `${py}-${String(pm - 1).padStart(2, '0')}`;
    const lalu = tglPanjang(tglTutupDefault(prevP));
    const total = k.bank + k.kas + k.panjar + k.pajak;
    const Y0 = 34, DY = 0; // margin atas halaman, selisih puncak teks terhadap kotak baris
    const out = [];
    const at = (y, x, h, cls = '', st = '') => out.push(`<div class="rg ${cls}" style="top:${(y - Y0 - DY).toFixed(1)}pt;left:${(x - 28.4).toFixed(1)}pt;${st}">${h}</div>`);
    const amt = (y, x, v, b2) => { at(y, x, 'Rp.', b2 ? 'bd' : ''); at(y, 0, rp2(v), `${b2 ? 'bd ' : ''}rgr`, 'left:0;width:512.9pt'); };
    const lbl = (y, x, t, b2) => at(y, x, t, b2 ? 'bd' : '');
    const kv = (y, a2, b2) => { lbl(y, 54.8, a2); at(y, 196.4, ':'); at(y, 200, b2); };
    kv(120, 'Tanggal Penutupan Kas', esc(tglPanjang(ctx.tgl)));
    kv(132, 'Nama Penutup Kas', esc(cap(pj.bpJab) + ' Dinas Lingkungan Hidup Kabupaten Bengkalis'));
    kv(156, 'Tanggal Penutupan Kas yang Lalu', esc(lalu));
    kv(168, 'Jumlah Transaksi s/d bulan', esc(BLN[pm - 1] + ' ' + py));
    lbl(192, 54.8, '— Jumlah Penerimaan s/d tanggal ' + esc(tglPanjang(ctx.tgl))); amt(192, 438.9, k.sdM);
    lbl(204, 54.8, '— Jumlah Pengeluaran s/d tanggal ' + esc(tglPanjang(ctx.tgl))); amt(204, 438.9, k.sdK);
    lbl(216, 54.8, 'Saldo Buku', 1); amt(216, 438.9, k.saldoBuku, 1);
    lbl(240, 54.8, 'Saldo Kas ' + esc(cap(pj.bpJab))); amt(240, 438.9, k.fisik, 1);
    lbl(252, 54.8, 'Terdiri atas :');
    const pec = (y0, arr, pre, unit) => arr.forEach((d, i) => {
      const y = y0 + i * 12, n = k.cnt[pre + d] || 0;
      lbl(y, 72.4, 'Pecahan'); lbl(y, 127, 'Rp.');
      at(y, 0, nf0.format(d), 'rgr', 'left:0;width:143pt'); at(y, 183.1, '=');
      at(y, 0, String(n), 'rgr', 'left:0;width:186.2pt'); lbl(y, 225.4, unit); amt(y, 447.3, n * d);
    });
    lbl(276, 54.8, '1.'); lbl(276, 72.4, 'Uang Kertas :', 1); pec(288, KERTAS, '', 'lembar');
    lbl(384, 54.8, '2.'); lbl(384, 72.4, 'Uang Logam :', 1); pec(396, LOGAM, 'L', 'keping');
    lbl(480, 54.8, '3.'); lbl(480, 72.4, 'Kertas berharga dan bagian kas yang dizinkan ordonasi terdiri dari :', 1);
    lbl(490, 72.4, '(SP2D, Wesel, Cek, Saldo Bank, materai)', 1);
    [['— Saldo Bank Riau Kepri Cab Bengkalis Rek :', k.bank], ['— Saldo Kas Tunai', k.kas], ['— Panjar pada PPTK/Bagian/Bidang', k.panjar], ['— Pajak yang belum disetorkan', k.pajak]].forEach(([t, v], i) => { lbl(502 + i * 12, 72.4, t); amt(502 + i * 12, 447.3, v); });
    at(550, 0, 'Total', 'rgr bd', 'left:0;width:408.1pt'); amt(550, 447.3, total, 1);
    at(562, 0, 'Perbedaan Positif / Negatif', 'rgr', 'left:0;width:408.1pt'); amt(562, 447.3, k.diff);
    lbl(586, 54.8, '4.'); lbl(586, 72.4, 'Penjelasan perbedaan baik positif maupun negatif :');
    lbl(598, 72.4, esc(k.ket), 1);
    return `<div class="bx bx-doc bx-rgd">${kop2('DINAS LINGKUNGAN HIDUP', 'REGISTER PENUTUPAN KAS', 'k11')}<div class="rg-box">${out.join('')}</div>${ttd(doc, ctx, 'ttd11')}</div>`;
  }
  const hariIni = (iso) => { const t = parseIso(iso); return `${HARI[t.dow].toLowerCase()} tanggal ${terbilang(t.d).toLowerCase()} bulan ${BLN[t.m - 1].toLowerCase()} tahun ${terbilang(t.y).toLowerCase()}`; };
  /** Berita Acara Opname Cash — tata letak absolut mengikuti PDF contoh (A4 tegak, 10pt). */
  function opnameCash(doc, ctx) {
    const k = kasData(doc, ctx), pj = pejabat(doc, ctx.buku);
    const Y0 = 34, DY = 0.7, out = [];
    const at = (y, x, h, st = '', cls = '') => out.push(`<div class="rg r10 ${cls}" style="top:${(y - Y0 - DY).toFixed(1)}pt;left:${(x - 28.4).toFixed(1)}pt;${st}">${h}</div>`);
    const ctr = (y, cx, h, cls = '') => at(y, cx - 150, h, 'width:300pt;text-align:center', cls);
    const para = (y, h, first) => at(y, 56.7, h, `width:489.1pt;white-space:normal;height:auto;text-align:justify;text-indent:${first ? 28.4 : 0}pt`);
    const amt = (y, v, b2) => { at(y, 446.7, 'Rp.', '', b2 ? 'bd' : ''); at(y, 0, rp2(v), 'left:0;width:517.4pt;text-align:right', b2 ? 'bd' : ''); };
    ctr(41, 336.7, 'PEMERINTAH KABUPATEN BENGKALIS', 'bd t16'); ctr(63, 336.6, 'DINAS LINGKUNGAN HIDUP', 'bd t18');
    ctr(106, 311.9, 'BERITA ACARA PENUTUPAN KAS', 'bd t14'); ctr(123, 311.9, 'OPNAME CASH', 'bd t14');
    para(166, `Pada hari ini, ${hariIni(ctx.tgl)}, yang bertanda tangan dibawah ini :`, 1);
    at(207, 85.1, 'Nama'); at(207, 184.3, ':'); at(207, 198.5, esc(pj.pa)); at(220, 85.1, 'Jabatan'); at(220, 184.3, ':'); at(220, 198.5, esc(cap(pj.paJab)));
    para(248, 'Sesuai dengan Peraturan Dalam Negeri Nomor 13 Tahun 2006, tentang Pedoman Pengelolaan Keuangan Daerah, dalam hal ini kami melakukan pemeriksaan setempat (Opname Cash) pada :', 1);
    at(288, 85.1, 'Nama'); at(288, 184.3, ':'); at(288, 198.5, esc(pj.bp)); at(302, 85.1, 'Jabatan'); at(302, 184.3, ':'); at(302, 198.5, esc(cap(pj.bpJab)));
    para(329, 'Berdasarkan Keputusan Bupati Bengkalis, Nomor : /KPTS/I/2026, tanggal Januari 2026, ditugaskan mengurus uang, selanjutnya berdasarkan hasil pemeriksaan kas (Opname Cash), serta bukti yang berada dalam pengurusan itu, kami menemukan kenyataan sebagai berikut :', 1);
    at(384, 56.7, 'Jumlah uang yang kami hitung dihadapan pejabat tersebut adalah :');
    [['a) Uang Kertas', k.kertas], ['b) Uang Logam', k.logam], ['c) SP2D dan alat pembayaran lainnya yang belum dicairkan', 0], ['d) Saldo Bank', k.bank], ['e) Surat/Panjar/barang/benda berharga yang diizinkan', k.panjar]]
      .forEach(([t, v], i) => { const y = [400, 414, 428, 441, 455][i]; at(y, 56.7, t.slice(0, 2)); at(y, 70.9, t.slice(3)); amt(y, v); });
    at(469, 70.9, 'Jumlah', '', 'bd'); amt(469, k.fisik + k.bank + k.panjar, 1);
    at(496, 56.7, 'Saldo uang menurut Buku Umum Bendahara Pengeluaran/Bendahara Pengeluaran Pembantu,');
    [['Saldo Kas', k.kas, 512], ['Uang Panjar', k.panjar, 526], ['Perbedaan positif/negatif antara saldo kas dan saldo buku', k.diff, 540]].forEach(([t, v, y]) => { at(y, 56.7, t); amt(y, v); });
    at(567, 56.7, `Penjelasan perbedaan positif/negatif, ${k.diff === 0 ? 'NIHIL' : 'Karena Kesulitan Uang Recehan'}.`);
    ctr(608, 411.1, `Bengkalis, ${esc(tglPanjang(ctx.tgl))}`);
    ctr(622, 177.3, 'Yang diperiksa,'); ctr(622, 411.2, 'Yang Memeriksa,');
    ctr(635, 177.1, esc(pj.bpJab)); ctr(635, 411.1, esc(pj.paJab));
    ctr(717, 177.3, esc(pj.bp), 'bd'); ctr(717, 411.1, esc(pj.pa), 'bd');
    ctr(731, 177.2, `NIP. ${esc(pj.bpNip)}`); ctr(731, 411.2, `NIP. ${esc(pj.paNip)}`);
    return `<div class="bx bx-rgd"><div class="bx-kop"><img src="/logo-bengkalis.png" alt=""></div><div class="rg-box" style="height:760pt">${out.join('')}</div></div>`;
  }

  // ------------------------------------------------------------------ 12 — Laporan Realisasi Anggaran Bendahara (SPJ Fungsional + Pra Realisasi)
  const pct2 = (a, b2) => `${b2 ? rp2((a / b2) * 100) : '0,00'}%`;
  function lraBendahara(doc, ctx) {
    const bpView = isBpBook(ctx.buku);
    const subs = (doc.subkegiatan || []).filter((s) => (bpView || norm(s.bidang) === norm(ctx.buku)) && (s.belanja || []).some((b) => b.pagu > 0)).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    const cell = (a) => { const pj = (a.gu || 0) + (a.tu || 0), tot = a.real + pj; return `<td class="n">${rp2(a.pagu)}</td><td class="n">${rp2(a.real)}</td><td class="n">${pct2(a.real, a.pagu)}</td><td class="n">${rp2(a.gu)}</td><td class="n">${rp2(a.tu)}</td><td class="n">${pct2(pj, a.pagu)}</td><td class="n">${rp2(tot)}</td><td class="n">${pct2(tot, a.pagu)}</td><td class="n">${rp2(a.pagu - tot)}</td><td class="n">${pct2(a.pagu - tot, a.pagu)}</td>`; };
    const mk = (b) => ({ pagu: Number(b.pagu) || 0, real: Number(b.realSpj) || 0, gu: Number(b.panjarGu) || 0, tu: Number(b.panjarTu) || 0 });
    const body = subs.map((s, i) => {
      const bl = (s.belanja || []).filter((b) => b.pagu > 0).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
      const a = { pagu: 0, real: 0, gu: 0, tu: 0 }; bl.forEach((b) => { const m = mk(b); for (const k in a) a[k] += m[k]; });
      return `<tr class="bd"><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="kd">${esc(s.kode)}</td><td>${esc(s.nama)}</td>${cell(a)}</tr>`
        + bl.map((b) => `<tr><td></td><td class="kd">${esc(b.kode)}</td><td>${esc(b.nama)}</td>${cell(mk(b))}</tr>`).join('')
        + `<tr class="sm bd"><td></td><td></td><td>JUMLAH</td>${cell(a)}</tr>`;
    }).join('');
    const th = (t, cs, rs, c) => `<th${cs ? ` colspan="${cs}"` : ''}${rs ? ` rowspan="${rs}"` : ''}${c ? ` class="${c}"` : ''}>${t}</th>`;
    const W = [17.7, 67.4, 106.3, 70.9, 70.9, 35.5, 70.8, 70.8, 35.5, 71.0, 35.4, 70.9, 35.4];
    return `<div class="bx bx-wide bx-l12">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'LAPORAN REALISASI ANGGARAN BENDAHARA PENGELUARAN']])}
      ${atLS(92, 600, blnTxt(doc), 8, 'width:187.4pt;text-align:right;font-weight:700')}
      <table class="bx-tb bx-w bx-ls" style="margin-top:77.8pt"><colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:17.7pt">${th('', 0, 2)}${th('Kode Kegiatan/<br>Rekening Belanja', 0, 2)}${th('Uraian Belanja', 0, 2)}${th('Jumlah Anggaran', 0, 2)}${th('SPJ Fungsional (B18)', 2)}${th('Pra Realisasi ( Pra SPJ )', 3)}${th('Total Reasisasi', 0, 2)}${th('%<br>Realisasi', 0, 2)}${th('Sisa Pagu Anggaran', 0, 2)}${th('%<br>Realisasi', 0, 2)}</tr>
        <tr style="height:15pt">${th('Realisasi')}${th('%<br>Realisasi')}${th('Panjar UP/GU')}${th('Panjar TU')}${th('%<br>Realisasi')}</tr>
        <tr class="nm" style="height:7.7pt">${W.map((_, n) => `<th>(${n + 1})</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>${ttdLS(doc, ctx)}</div>`;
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
    const W = [21.3, 272.2, 92.2, 92.1, 92.2, 92.1, 92.2];
    return `<div class="bx bx-wide bx-l12 bx-l13">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'LAPORAN REALISASI BELANJA DAERAH']])}
      ${atLS(92, 600, blnTxt(doc), 10, 'width:187.3pt;text-align:right;font-weight:700')}
      <table class="bx-tb bx-w bx-ls bx-t8" style="margin-top:81.2pt"><colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:31.9pt"><th>No.</th><th>Nama Bagian / Bidang</th><th>Anggaran (Rp.)</th><th>Realisasi<br>Bulan Lalu (Rp.)</th><th>Realisasi<br>Bulan Ini (Rp.)</th><th>Realisasi<br>s/d Bulan Ini (Rp.)</th><th>Sisa Anggaran (Rp.)</th></tr>
        <tr class="nm" style="height:9.7pt">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${rows}<tr class="sm bd"><td></td><td>Jumlah</td><td class="n">${rp2(t.pagu)}</td><td class="n">${rp2(t.lalu)}</td><td class="n">${rp2(t.ini)}</td><td class="n">${rp2(t.lalu + t.ini)}</td><td class="n">${rp2(t.pagu - t.lalu - t.ini)}</td></tr></tbody></table>${ttdLS(doc, ctx, 41.8, 'tl9')}</div>`;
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
    const body = rows.map((r) => `<tr><td class="c">${tg(r.tanggal)}</td><td class="c">${bkuNo(r.noBku)}</td><td>${esc(r.uraian)}</td><td class="c kd">${esc((r.kl && r.kl.length ? r.kl : [r.kode || '']).join('\n')).replace(/\n/g, '<br>')}</td><td class="n">${dash(r.penerimaan)}</td><td class="n">${dash(r.pengeluaran)}</td><td class="n">${money(r.saldo)}</td></tr>`).join('');
    const lbl = (a, v) => `<div class="sp14"><span class="a">${a}</span><span class="c">:</span><span class="r">Rp.</span><span class="v">${money(v)}</span></div>`;
    const pjd = pejabat(doc, ctx.buku), Y0 = 33;
    const at = (y, x, h, st = '', cls = '') => `<div class="rg ${cls}" style="top:${(y - Y0).toFixed(1)}pt;left:${(x - 28.4).toFixed(1)}pt;${st}">${h}</div>`;
    const idn = (y, a2, b2) => { const st = 'font-size:7pt;line-height:8.5pt;height:8.5pt'; return at(y, 33.8, a2, st) + at(y, 139.9, ':', st) + at(y, 148.4, b2, st); };
    const kopT = (y, t) => at(y, 0, esc(t), 'left:62.3pt;width:477pt;text-align:center;font-size:14pt;line-height:17pt;height:17pt', 'bd');
    return `<div class="bx bx-doc bx-rgd bx-l14"><div class="rg-zero"><img src="/logo-bengkalis.png" alt="" style="position:absolute;left:7.1pt;top:-.4pt;width:42.6pt;height:57.3pt;object-fit:contain">${kopT(39, 'PEMERINTAH KABUPATEN BENGKALIS')}${kopT(56, 'BUKU KAS UMUM')}
        ${idn(98, 'Perangkat Daerah', esc((doc.meta?.opd || 'DINAS LINGKUNGAN HIDUP').toUpperCase()))}${idn(106.5, 'Pengguna Anggaran', esc(pjd.pa))}${idn(115, pjd.bpp ? 'Bendahara Pengeluaran Pembantu' : 'Bendahara Pengeluaran', esc(pjd.bp))}
        ${at(105, 0, esc(blnTxt(doc).toUpperCase()), 'left:0;width:538.5pt;text-align:right;font-size:10pt;line-height:12pt;height:12pt', 'bd')}</div>
      <table class="bx-tb bx-t14" style="margin-top:102.4pt"><colgroup>${[62.9, 53.8, 142.2, 63.7, 71.8, 71.7, 72.4].map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr class="hd"><th>Tanggal</th><th>No. BKU</th><th>Uraian</th><th>Kode Rekening</th><th>Penerimaan (Rp.)</th><th>Pengeluaran (Rp.)</th><th>Saldo (Rp.)</th></tr><tr class="nm"><th>(1)</th><th>(1)</th><th>(3)</th><th>(4)</th><th>(5)</th><th>(6)</th><th>(7)</th></tr></thead>
        <tbody><tr class="sl"><td></td><td></td><td class="bd">SALDO BULAN ${esc(prev.toUpperCase())}</td><td></td><td class="n bd">${rp2(bpView ? b.laluM : awal)}</td><td class="n bd">${rp2(bpView ? b.laluK : 0)}</td><td class="n bd">${money(lalu)}</td></tr>${body}
          <tr class="sm bd"><td colspan="6">Saldo</td><td class="n">${money(akhir)}</td></tr></tbody></table>
      <div class="sp14-box">${lbl('Saldo Sampai Bulan Lalu (UP/GU/TU)', lalu)}${lbl('Saldo Bulan Ini (UP/GU/TU)', iniM - iniK)}${lbl('Saldo Sampai Bulan Ini (UP/GU/TU)', akhir)}</div>${ttd(doc, ctx, 'ttd11')}</div>`;
  }

  // ------------------------------------------------------------------ 16 — Resume Pelaporan Penatausahaan Keuangan
  function resumePenatausahaan(doc, ctx) {
    const R = doc.resume || {}, A = doc.lap?.adm || { m: {}, k: {} }, pj = pejabat(doc, ctx.buku), lap = doc.lap || {};
    const z = { lalu: 0, ini: 0, sd: 0 };
    const rr = (k) => { const x = R[k] || z; return [x.lalu || 0, x.ini || 0, x.sd ?? (x.lalu || 0) + (x.ini || 0)]; };
    const sumv = (...xs) => [0, 1, 2].map((i) => xs.reduce((a, x) => a + x[i], 0));
    const av = (side, key, cols) => { const x = (A[side] || {})[key] || { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] }; const l = cols.reduce((a, c) => a + (x.lalu[c] || 0), 0), i = cols.reduce((a, c) => a + (x.ini[c] || 0), 0); return [l, i, l + i]; };
    const ALL = [0, 1, 2, 3], row = (no, lbl, v, bold) => `<tr class="rw ${bold ? 'bd' : ''}"><td class="c">${no}</td><td>${lbl}</td><td class="n">${rp2(v[0])}</td><td class="n">${rp2(v[1])}</td><td class="n">${rp2(v[2])}</td></tr>`;
    const hd = (t) => `<tr class="rw"><td></td><td class="bd">${t}</td><td class="c">Bulan Lalu</td><td class="c">Bulan Ini</td><td class="c">s.d Bulan Ini</td></tr>`;
    const gp = (h) => `<tr class="gp" style="height:${h}pt"><td colspan="5"></td></tr>`;
    const blank = '<tr class="rw"><td></td><td></td><td></td><td></td><td></td></tr>';
    const pjk = (side) => {
      const g = (...k) => sumv(...k.map((x) => av(side, x, ALL)));
      return [['PPn', g('ppn')], ['PPh 21', g('pph21')], ['PPh 22', g('pph22')], ['PPh 23', g('pph23')], ['PPh Pasal 4 ( 2 )', g('pph4')], ['Lain-lain', g('lain', 'zakat')], ['Iuran Wajib Pajak', g('iwp1', 'iwp4', 'iwp8')], ['Tabungan Perumahan Pegawai', g('tapera')], ['Lainnya (Pajak Restoran/Retribusi Daerah)', g('pRest')], ['Lainnya (Pajak Hotel/Retribusi Daerah)', g('pHotel')], ['Lainnya (Pajak Lainnya/Retribusi Daerah)', g('pLain')]];
    };
    const pjM = pjk('m'), pjK = pjk('k');
    const sp2d = sumv(av('m', 'spd', ALL)), pel = av('m', 'pelUpgu', ALL), pelKas = av('m', 'pelKas', ALL), jgM = av('m', 'jg', ALL), pjMt = sumv(...pjM.map((x) => x[1])), temM = av('m', 'temuan', ALL);
    const totM = sumv(sp2d, pel, pelKas, jgM, pjMt, temM);
    const spj = av('k', 'spj', ALL), pelK = av('k', 'pelUpgu', ALL), pelKasK = av('k', 'pelKas', ALL), setor = av('k', 'setor', ALL), jgK = av('k', 'jg', ALL), pjKt = sumv(...pjK.map((x) => x[1])), temK = av('k', 'temuan', ALL);
    const totK = sumv(pelK, pelKasK, spj, setor, jgK, pjKt);
    const sub = (lbl, v) => row('', lbl, v);
    const sdBku = rr('Saldo');
    const [py, pm] = String(lap.periode || '').split('-').map(Number);
    const Y0 = 34;
    const at = (y, x, h, st = '', cls = '') => `<div class="rg ${cls}" style="top:${(y - Y0).toFixed(1)}pt;left:${(x - 28.4).toFixed(1)}pt;${st}">${h}</div>`;
    const kopT = (y, sz, t) => at(y, 0, esc(t), `left:62.3pt;width:477pt;text-align:center;font-size:${sz}pt;line-height:${Math.round(sz * 1.21 * 10) / 10}pt;height:${Math.round(sz * 1.21)}pt`, 'bd');
    const idr = (no, a2, b2, bold) => `<tr class="rw"><td class="c">${no}</td><td colspan="4" class="idr"><span class="a">${a2}</span><span class="k">:</span><span class="${bold ? 'bd' : ''}">${b2}</span></td></tr>`;
    const bpLbl = 'Nama ' + pj.bpJab.charAt(0) + pj.bpJab.slice(1).toLowerCase();
    return `<div class="bx bx-doc bx-l16"><div class="rg-zero"><img src="/logo-bengkalis.png" alt="" style="position:absolute;left:7.1pt;top:-.4pt;width:42.6pt;height:57.3pt;object-fit:contain">${kopT(39.5, 14, 'PEMERINTAH KABUPATEN BENGKALIS')}${kopT(56, 14, 'DINAS LINGKUNGAN HIDUP')}${kopT(78, 12, 'RESUME PELAPORAN PENATAUSAHAAN KEUANGAN')}${kopT(93, 11, `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ${py}`)}</div>
      <table class="bx-tb bx-rs bx-rs16" style="margin-top:98.3pt"><colgroup><col style="width:28.4pt"><col style="width:197.2pt"><col style="width:91.8pt"><col style="width:94pt"><col style="width:91.9pt"></colgroup><tbody>
        <tr class="rw"><td class="c">No</td><td colspan="4" class="c">URAIAN</td></tr>
        ${idr('1.', 'Nama Pengguna Anggaran', esc(pj.pa), 1)}${idr('2.', 'NIP.', esc(pj.paNip))}${gp(5.4)}${idr('3.', esc(bpLbl), esc(pj.bp), 1)}${idr('4.', 'NIP.', esc(pj.bpNip))}${gp(5.9)}
        <tr class="rw"><td class="c">No.</td><td class="c">Uraian</td><td class="c">Bulan Lalu</td><td class="c">Bulan Ini</td><td class="c">s.d Bulan Ini</td></tr>
        <tr class="rw bd"><td></td><td colspan="4">Saldo menurut BKU</td></tr>${row('5.', 'Penerimaan', rr('Penerimaan'))}${row('6.', 'Pengeluaran', rr('Pengeluaran'))}${row('7.', 'Saldo', sdBku, 1)}${gp(5.4)}
        ${hd('Saldo BKU Terdiri dari')}${row('8.', 'Saldo Kas Tunai', rr('Saldo Kas Tunai'), 1)}${row('9.', 'Saldo Simpanan Bank', rr('Saldo Simpanan Bank'), 1)}${row('10.', 'Saldo Panjar', rr('Saldo Panjar'), 1)}${sub('Saldo Panjar UP/GU', rr('Saldo Panjar UP/GU'))}${sub('Saldo Panjar TU', rr('Saldo Panjar TU'))}${row('11.', 'Saldo Pajak', rr('Saldo Pajak'), 1)}
        ${row('', 'Jumlah', sumv(rr('Saldo Kas Tunai'), rr('Saldo Simpanan Bank'), rr('Saldo Panjar'), rr('Saldo Pajak')), 1)}${gp(4.8)}
        ${hd('PENERIMAAN')}${row('12.', 'S P 2 D', sp2d, 1)}${sub('SP2D Gaji dan Tunjangan', av('m', 'spd', [0]))}${sub('SP2D UP/GU', av('m', 'spd', [2]))}${sub('SP2D TU', av('m', 'spd', [3]))}${sub('SP2D Barang Jasa', av('m', 'spd', [1]))}
        ${row('13.', 'Pelimpahan UP/GU (Giro Bank)', pel, 1)}${row('14.', 'Pelimpahan Kas Tunai', pelKas, 1)}${row('15.', 'Jasa Giro', jgM, 1)}${row('16.', 'Pajak', pjMt, 1)}${pjM.map((x) => sub(x[0], x[1])).join('')}${row('17.', 'Temuan Pemeriksaan Tahun Lalu/Berjalan', temM, 1)}${row('', 'Jumlah Penerimaan', totM, 1)}</tbody></table>
      <div class="pgbrk bx-rs16-p2"><table class="bx-tb bx-rs bx-rs16" style="margin-top:0"><colgroup><col style="width:28.4pt"><col style="width:197.2pt"><col style="width:91.8pt"><col style="width:94pt"><col style="width:91.9pt"></colgroup><tbody>
        ${hd('PENGELUARAN')}${row('18.', 'Pelimpahan UP/GU (Giro Bank)', pelK, 1)}${row('19', 'Pelimpahan Kas Tunai', pelKasK, 1)}${row('20', 'Total yang dibelanjakan / SPJ', spj, 1)}${sub('SPJ Gaji dan Tunjangan', av('k', 'spj', [0]))}${sub('SPJ UP/GU', av('k', 'spj', [2]))}${sub('SPJ TU', av('k', 'spj', [3]))}${sub('SPJ Barang dan Jasa', av('k', 'spj', [1]))}${blank}
        ${row('21.', 'Total Setoran Kas Daerah', setor, 1)}${sub('Kasda Gaji dan Tunjangan', av('k', 'setor', [0]))}${sub('Kasda LS Barang Jasa', av('k', 'setor', [1]))}${sub('Kasda UP/GU', av('k', 'setor', [2]))}${sub('Kasda TU', av('k', 'setor', [3]))}${sub('Setoran Kasda Temuan Pemeriksaan', temK)}${blank}
        ${row('22.', 'Jasa Giro', jgK, 1)}${row('23.', 'Pajak', pjKt, 1)}${pjK.map((x) => sub(x[0], x[1])).join('')}${row('', 'Jumlah Pengeluaran', totK, 1)}
        <tr class="rw bd"><td></td><td colspan="3">Saldo</td><td class="n">${rp2(totM[2] - totK[2])}</td></tr></tbody></table>
      <div class="ttd16"><div class="kiri"><br>Yang Memeriksa :<br>${esc(pj.paJab)}<div class="sp"></div><b>${esc(pj.pa)}</b><br>NIP. ${esc(pj.paNip)}</div><div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>Yang Menyerahkan<br>${esc(pj.bpJab)}<div class="sp"></div><b>${esc(pj.bp)}</b><br>NIP. ${esc(pj.bpNip)}</div></div></div></div>`;
  }

  // ------------------------------------------------------------------ 17 — Register SPM / SP2D
  function registerSpm(doc, ctx) {
    const bpView = isBpBook(ctx.buku);
    const rows = (doc.spm || []).filter((x) => bpView || norm(x.bidang) === norm(ctx.buku));
    const JL = { LSG: 'LS GJ', LSB: 'LS BJ', 'LSB SKPD': 'LS BJ', 'UP/GU': 'UP/GU', TU: 'TU' };
    let tot = 0;
    const body = rows.map((x, i) => { tot += x.jumlah; return `<tr><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="c">${esc(x.noBku)}</td><td class="c">${esc(x.spmD || '')}</td><td class="c kd">${esc(x.noSpm)}</td><td class="c">${esc(x.sp2dD || '')}</td><td class="c kd">${esc(x.noSp2d)}</td><td class="c">${esc(JL[x.jenis] || x.jenis)}</td><td>${esc(x.uraian)}</td><td class="n">${rp2(x.jumlah)}</td><td>${esc(x.bidang)}</td></tr>`; }).join('');
    const [py, pm] = String(doc.lap?.periode || '').split('-').map(Number);
    const W = [17.7, 67.4, 49.6, 78, 49.6, 77.9, 35.5, 212.7, 85.1, 85.5];
    return `<div class="bx bx-wide bx-l12 bx-l17">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'REGISTER SPM/SP2D'], [79, 11, `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ANGGARAN ${py}`]])}
      <table class="bx-tb bx-w bx-ls bx-t7" style="margin-top:77.8pt"><colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:14.7pt"><th rowspan="2">No.</th><th rowspan="2">No. BKU</th><th colspan="2">SPM</th><th colspan="2">SP2D</th><th rowspan="2">Jenis</th><th rowspan="2">Uraian</th><th rowspan="2">Jumlah SP2D (Rp)</th><th rowspan="2">BIDANG</th></tr><tr style="height:14.6pt"><th>Tanggal</th><th>Nomor</th><th>Tanggal</th><th>Nomor</th></tr>
        <tr class="nm" style="height:9pt">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${body}<tr class="sm bd"><td colspan="8" style="text-align:right;padding-right:5pt">JUMLAH</td><td class="n">${rp2(tot)}</td><td></td></tr></tbody></table>${ttdLS(doc, ctx, 43.9, 'tl17')}</div>`;
  }


  // ------------------------------------------------------------------ 18 — DTH
  function dth(doc, ctx) {
    const rows = doc.lap?.dth || [];
    const [py, pm] = String(doc.lap?.periode || '').split('-').map(Number);
    let tot = 0;
    const body = rows.map((x, i) => { tot += x.jumlah; return `<tr><td class="c">${String(i + 1).padStart(2, '0')}.</td><td class="c">${esc(x.spmNo)}</td><td class="n">${rp2(x.nilaiSpm)}</td><td class="c">${esc(x.sp2dNo)}</td><td class="n">${rp2(x.nilaiSpm)}</td><td class="c">${esc(x.uraian)}</td><td class="c">${esc(x.kodeAkun)}</td><td class="c">${esc(x.jenis)}</td><td class="n">${rp2(x.jumlah)}</td><td class="c">${esc(x.npwp)}</td><td class="c">${esc(x.rekanan)}</td><td class="c">${esc(x.ntpn)}</td><td class="c">${esc(x.billing)}</td><td class="c">${esc(x.bidang)}</td></tr>`; }).join('');
    const W = [17.7, 60.3, 56.7, 63.8, 56.7, 56.7, 28.3, 28.5, 63.7, 63.9, 63.8, 70.8, 63.8, 70.9];
    return `<div class="bx bx-wide bx-l12 bx-l18">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'DAFTAR TRANSAKSI HARIAN (DTH)'], [79, 11, `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ANGGARAN ${py}`]])}
      <table class="bx-tb bx-w bx-ls bx-t55" style="margin-top:78.8pt"><colgroup>${W.map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:14.7pt"><th rowspan="2">No.</th><th colspan="2">SPM</th><th colspan="2">S P 2 D</th><th rowspan="2">Uraian</th><th colspan="3">Potongan Pajak</th><th rowspan="2">NPWP Rekanan /<br>NPWP Bendahara</th><th rowspan="2">Nama Rekanan /<br>Nama Bendahara</th><th rowspan="2">NTPN</th><th rowspan="2">ID Billing /<br>Kode Billing</th><th rowspan="2">Bagian</th></tr>
        <tr style="height:14.6pt"><th>Nomor</th><th>Nilai Belanja</th><th>Nomor</th><th>Nilai Belanja</th><th>Kode<br>Akun</th><th>Jenis<br>Pajak</th><th>Jumlah</th></tr>
        <tr class="nm" style="height:7.2pt">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody>${body}<tr class="sm bd"><td colspan="8" style="text-align:right;padding-right:5pt">JUMLAH</td><td class="n">${rp2(tot)}</td><td colspan="5"></td></tr></tbody></table>${ttdLS(doc, ctx, 24.7, 'tl18')}</div>`;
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
    const Y0 = 33;
    const at = (y, x, h, st = '', cls = '') => `<div class="rg ${cls}" style="top:${(y - Y0).toFixed(1)}pt;left:${(x - 28.4).toFixed(1)}pt;${st}">${h}</div>`;
    const kopT = (y, sz, t) => at(y, 0, esc(t), `left:62.3pt;width:477pt;text-align:center;font-size:${sz}pt;line-height:${Math.round(sz * 1.21 * 10) / 10}pt;height:${Math.round(sz * 1.21)}pt`, 'bd');
    return `<div class="bx bx-doc bx-l19"><div class="rg-zero"><img src="/logo-bengkalis.png" alt="" style="position:absolute;left:7.1pt;top:-.4pt;width:42.6pt;height:57.3pt;object-fit:contain">${kopT(40, 14, 'PEMERINTAH KABUPATEN BENGKALIS')}${kopT(61.5, 12, 'REKAPITULASI TRANSAKSI HARIAN BELANJA (RTH)')}${kopT(76.5, 11, `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ${py}`)}</div>
      <table class="bx-tb bx-t19" style="margin-top:81.9pt"><colgroup>${[21.5, 106.3, 42.5, 92.2, 42.5, 92.2, 92.2, 35.4].map((w) => `<col style="width:${w}pt">`).join('')}</colgroup>
        <thead><tr style="height:17.9pt"><th rowspan="2">No.</th><th rowspan="2">NAMA BAGIAN / BIDANG</th><th colspan="2">SPM</th><th colspan="2">SP2D</th><th rowspan="2">Jumlah Potongan<br>Pajak</th><th rowspan="2">Ket.</th></tr>
        <tr style="height:19.9pt"><th>Jumlah<br>Total</th><th>Nilai Total</th><th>Jumlah<br>Total</th><th>Nilai Total</th></tr>
        <tr class="nm">${[1, 2, 2, 4, 5, 6, 7, 8].map((n) => `<th>(${n})</th>`).join('')}</tr></thead>
        <tbody><tr class="r1"><td class="c">1.</td><td>SKPD</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>${body}
        <tr class="sm bd"><td></td><td style="text-align:center">Jumlah</td><td class="c">${a} Berkas</td><td class="n">${rp2(b)}</td><td class="c">${a} Berkas</td><td class="n">${rp2(b)}</td><td class="n">${rp2(c)}</td><td></td></tr></tbody></table>${ttd(doc, ctx, 'ttd11')}</div>`;
  }


  // ------------------------------------------------------------------ util 20–32
  const mineOf = (ctx) => (s) => isBpBook(ctx.buku) || norm(s.bidang) === norm(ctx.buku);
  const blnSub = (doc) => { const [py, pm] = String(doc.lap?.periode || '').split('-').map(Number); return { py, pm, t: `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ANGGARAN ${py}`, t2: `${(BLN[pm - 1] || '').toUpperCase()} ${py}` }; };
  const nmr = (n) => `<tr class="nm">${(Array.isArray(n) ? n : Array.from({ length: n }, (_, i) => i + 1)).map((x) => `<th>${x === '' ? '' : `(${x})`}</th>`).join('')}</tr>`;
  const wideDoc = (doc, ctx, judul, sub, tbl) => `<div class="bx bx-wide">${kop2('DINAS LINGKUNGAN HIDUP', judul)}${sub ? `<div class="j3" style="text-align:center;font-weight:700;font-size:11pt">${esc(sub)}</div>` : ''}${tbl}${ttd(doc, ctx)}</div>`;
  const colg = (w) => `<colgroup>${w.map((x) => `<col style="width:${x}pt">`).join('')}</colgroup>`;
  const rankBid = (n) => (norm(n) === norm(BP_NAME) ? -1 : (() => { const i = BID_ORDER.findIndex((b) => norm(b) === norm(n)); return i < 0 ? 99 : i; })());
  const rekRows = (doc, ctx) => (doc.subkegiatan || []).filter(mineOf(ctx)).slice().sort((a, b) => rankBid(a.bidang) - rankBid(b.bidang) || String(a.kode).localeCompare(String(b.kode)));
  const pjSum = (P, kode, t) => { const a = [0, 0, 0, 0, 0, 0, 0, 0]; for (const [k, v] of Object.entries(P)) if (k.startsWith(kode + ' ')) for (let i = 0; i < 4; i++) { a[i] += v[t].lalu[i]; a[4 + i] += v[t].ini[i]; } return a; };

  // ------------------------------------------------------------------ 20 — Rekap Panjar (NPD)
  function rekapNpd(doc, ctx) {
    const P = doc.lap?.pjr || {}, { t } = blnSub(doc);
    const rows = [];
    for (const s of rekRows(doc, ctx)) {
      const g = pjSum(P, s.kode, 'gu'), u = pjSum(P, s.kode, 'tu'); const a = [0, 1, 2, 3].map((i) => g[i] + g[4 + i] + u[i] + u[4 + i]);
      if (a.some((x) => x)) rows.push({ s, a });
    }
    const T = [0, 0, 0, 0, 0]; let prev = null;
    const body = rows.map((r, i) => {
      const sisa = r.a[0] - r.a[1] - r.a[2] - r.a[3]; const v = [...r.a, sisa]; v.forEach((x, k) => (T[k] += x));
      const bag = r.s.bidang !== prev ? r.s.bidang : ''; prev = r.s.bidang;
      return `<tr><td class="c">${i + 1}.</td><td class="c">${esc(bag)}</td><td class="c">${esc(r.s.kode)}</td><td>${esc(r.s.nama)}</td>${v.map((x) => `<td class="n">${rp2(x)}</td>`).join('')}</tr>`;
    }).join('');
    const { py, pm } = blnSub(doc);
    return `<div class="bx bx-wide bx-l12 bx-l20">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'REKAPITULASI PENERIMAAN DAN PENGELUARAN NPD'], [79, 11, t]])}
      <table class="bx-tb bx-w bx-ls bx-t7" style="margin-top:78.4pt">${colg([17.7, 60.3, 70.9, 212.6, 78, 77.9, 85.2, 77.9, 78])}
      <thead><tr style="height:17.5pt"><th>No.</th><th>Bagian</th><th>Bidang</th><th>Uraian</th><th>Panjar</th><th>Di SPJ Kan</th><th>Pengembalian<br>Panjar</th><th>Setoran Kas<br>Daerah</th><th>Sisa</th></tr><tr class="nm" style="height:8.9pt">${[1, 2, '', 3, 4, 5, 7, 8, 12].map((x) => `<th>${x === '' ? '' : `(${x})`}</th>`).join('')}</tr></thead>
      <tbody>${body}<tr class="sm bd"><td colspan="3"></td><td>JUMLAH</td>${T.map((x) => `<td class="n">${rp2(x)}</td>`).join('')}</tr></tbody></table>${ttdLS(doc, ctx, 43.3, 'tl17')}</div>`;
  }

  // ------------------------------------------------------------------ 21/22 — Register Panjar dan SPJ UP/GU | TU
  function regPanjar(tp) {
    return (doc, ctx) => {
      const P = doc.lap?.pjr || {}, { t } = blnSub(doc);
      const blk = (v) => { const sisa = v[0] - v[1] - v[2] - v[3]; return [...v, sisa]; };
      const calc = (kode, rek) => {
        const o = { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] };
        const add = (x) => { if (!x) return; for (let i = 0; i < 4; i++) { o.lalu[i] += x[tp].lalu[i]; o.ini[i] += x[tp].ini[i]; } };
        if (rek === null) { for (const [k, v] of Object.entries(P)) if (k.startsWith(kode + ' ')) add(v); } else add(P[`${kode} ${rek}`]);
        return o;
      };
      const cells = (pagu, o) => { const sd = o.lalu.map((x, i) => x + o.ini[i]); return `<td class="n">${rp2(pagu)}</td>${[o.lalu, o.ini, sd].map((v) => blk(v).map((x) => `<td class="n">${rp2(x)}</td>`).join('')).join('')}`; };
      const T = { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] }; let TP = 0, n = 0;
      const body = rekRows(doc, ctx).map((s) => {
        const bl = (s.belanja || []).filter((b) => b.pagu > 0 || (P[`${s.kode} ${b.kode}`] && ['lalu', 'ini'].some((w) => P[`${s.kode} ${b.kode}`][tp][w].some((x) => x)))).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
        const so = calc(s.kode, null);
        if (!bl.length || ![...so.lalu, ...so.ini].some((x) => x)) return '';
        const pagu = bl.reduce((a, b) => a + (Number(b.pagu) || 0), 0); TP += pagu;
        for (let i = 0; i < 4; i++) { T.lalu[i] += so.lalu[i]; T.ini[i] += so.ini[i]; }
        n += 1;
        return `<tr class="bd"><td class="c">${String(n).padStart(2, '0')}.</td><td class="kd c">${esc(s.kode)}</td><td>${esc(s.nama)}</td>${cells(pagu, so)}</tr>`
          + bl.map((b) => `<tr><td></td><td class="kd">${esc(b.kode)}</td><td>${esc(b.nama)}</td>${cells(Number(b.pagu) || 0, calc(s.kode, b.kode))}</tr>`).join('');
      }).join('');
      const sdT = T.lalu.map((x, i) => x + T.ini[i]);
      const nm = tp === 'gu' ? 'UP/GU' : 'TU';
      return `<div class="bx bx-wide bx-l12 bx-l21">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 10, `REGISTER PANJAR DAN SPJ ${nm}`], [78, 10, t]])}
        <table class="bx-tb bx-w bx-ls bx-t21" style="margin-top:76.4pt">${colg([17.6, 53.2, 130.4, 49.6, 35.5, 35.4, 35.5, 35.5, 28.4, 35.3, 35.5, 35.4, 35.6, 28.3, 35.5, 35.4, 42.5, 35.5, 28.3])}
        <thead><tr style="height:9.9pt"><th rowspan="2">No.</th><th rowspan="2">Kode Kegiatan/<br>Rekening</th><th rowspan="2">Uraian</th><th rowspan="2">Anggaran</th><th colspan="5">SPJ - ${nm} BULAN LALU</th><th colspan="5">SPJ - ${nm} BULAN INI</th><th colspan="5">SPJ - ${nm} s.d. BULAN INI</th></tr>
        <tr style="height:17.9pt">${['Panjar Di SPJ Kan', 'Pengembalian Panjar', 'Setoran Kas Daerah', 'Sisa'].length ? ['Panjar', 'Di SPJ Kan', 'Pengembalian Panjar', 'Setoran Kas Daerah', 'Sisa'].map((x) => `<th>${x}</th>`).join('').repeat(3) : ''}</tr>${nmr(19)}</thead>
        <tbody>${body}<tr class="sm bd"><td colspan="3" style="text-align:right">JUMLAH</td><td class="n">${rp2(TP)}</td>${[T.lalu, T.ini, sdT].map((v) => blk(v).map((x) => `<td class="n">${rp2(x)}</td>`).join('')).join('')}</tr></tbody></table>${ttdLS(doc, ctx, 41.4, 'tl21')}</div>`;
    };
  }

  // ------------------------------------------------------------------ 23 — Saldo bulan lalu: Pajak | Pembukuan
  const sum4 = (a) => (a || [0, 0, 0, 0]).reduce((x, y) => x + y, 0);
  const SALDO_P = [17.6, 166.7, 63.8, 63.8, 63.8, 63.8, 63.8, 63.8, 63.8, 63.8, 65.8], SALDO_B = [17.6, 130.4, 68, 68.1, 68.1, 68, 68.1, 68.1, 68, 68.1, 68];
  function saldoLS(doc, ctx, judul, body, W, tl, nomor) {
    const { t } = blnSub(doc);
    return `<div class="bx bx-wide bx-l12 bx-l23 ${tl}">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 10, judul], [78, 10, t]])}
      <table class="bx-tb bx-w bx-ls bx-t23" style="margin-top:75.4pt;width:${W.reduce((x, y) => x + y, 0).toFixed(1)}pt">${colg(W)}
      <thead><tr style="height:17pt"><th rowspan="2">No</th><th rowspan="2">Uraian</th><th colspan="3">Bulan Lalu</th><th colspan="3">Bulan Ini</th><th colspan="3">s.d Bulan Ini</th></tr>
      <tr style="height:16.4pt">${['Penerimaan', 'Pengeluaran', 'Saldo'].map((x) => `<th>${x}</th>`).join('').repeat(3)}</tr>${nomor ? nmr([1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) : ''}</thead><tbody>${body}</tbody></table>${ttdLS(doc, ctx, tl === 'p' ? 42.8 : 41.3, tl === 'p' ? 'tl23p' : 'tl23b')}</div>`;
  }
  function tabelSaldo(doc, ctx, judul, rows, W = SALDO_B, tl = 'b') {
    const { t } = blnSub(doc);
    const cell = (pen, peng, sal) => `<td class="n">${pen === null ? '' : rp2(pen)}</td><td class="n">${peng === null ? '' : rp2(peng)}</td><td class="n">${rp2(sal)}</td>`;
    const body = rows.map((r, i) => {
      const [lp, lg] = r.lalu, [ip, ig] = r.ini;
      const sdP = r.only ? null : lp + ip, sdG = r.only ? null : lg + ig;
      const sLalu = r.only ? r.lalu[2] : lp - lg, sIni = r.only ? r.ini[2] : ip - ig, sSd = r.only ? r.sd : sdP - sdG;
      return `<tr><td class="c">${i + 1}.</td><td>${esc(r.n)}</td>${cell(r.only ? null : lp, r.only ? null : lg, sLalu)}${cell(r.only ? null : ip, r.only ? null : ig, sIni)}${cell(sdP, sdG, sSd)}</tr>`;
    }).join('');
    return saldoLS(doc, ctx, judul, body, W, tl, true);
  }
  function saldoPajak(doc, ctx) {
    const A = doc.lap?.adm || { m: {}, k: {} }, LJ = doc.lap?.lalu?.j || {}, bp = isBpBook(ctx.buku);
    const ini = (m, k) => [m.reduce((a, x) => a + sum4(A.m[x]?.ini), 0), k.reduce((a, x) => a + sum4(A.k[x]?.ini), 0)];
    const R = [['Setoran Kas Daerah', 'setor', [], ['setor']], ['PPN', 'ppn', ['ppn'], ['ppn']], ['PPh 21', 'pph21', ['pph21'], ['pph21']], ['PPh 22', 'pph22', ['pph22'], ['pph22']], ['PPh 23', 'pph23', ['pph23'], ['pph23']], ['PPh - Final', 'pph4', ['pph4'], ['pph4']], ['Lain-lain', 'lain', ['lain'], ['lain']], ['Iuran Wajib Pajak', 'iwp', ['iwp1', 'iwp8'], ['iwp1', 'iwp8']], ['Tabungan Perumahan Pegawai', 'tapera', ['tapera', 'zakat'], ['tapera', 'zakat']], ['Lainnya (Pajak Restoran/Retribusi Daerah)', 'pRest', ['pRest'], ['pRest']], ['Lainnya (Pajak Hotel/Retribusi Daerah)', 'pHotel', ['pHotel'], ['pHotel']], ['Lainnya (Pajak Lainnya/Retribusi Daerah)', 'pLain', ['pLain'], ['pLain']]];
    return tabelSaldo(doc, ctx, 'REKAPITULASI PENCATATAN PAJAK', R.map(([n, k, m, kk]) => ({ n, lalu: bp ? (LJ[k] || [0, 0]) : [0, 0], ini: ini(m, kk) })), SALDO_P, 'p');
  }
  function saldoPembukuan(doc, ctx) {
    const lap = doc.lap || {}, LP = lap.lalu?.p || {}, L = lap.led || {}, B = lap.bku || {}, A = lap.adm || { m: {}, k: {} }, bp = isBpBook(ctx.buku);
    if (!bp) {
      const sa = Number(doc.bkuSaldoAwal) || 0, bk = doc.bku || [];
      const pen = bk.reduce((a, r) => a + (r.penerimaan || 0), 0), peng = bk.reduce((a, r) => a + (r.pengeluaran || 0), 0);
      const t = blnSub(doc).t;
      return saldoLS(doc, ctx, 'REKAPITULASI PENCATATAN PEMBUKUAN', `<tr><td class="c">1.</td><td>BUKU KAS UMUM BPP</td><td></td><td></td><td class="n">${rp2(sa)}</td><td class="n">${rp2(pen)}</td><td class="n">${rp2(peng)}</td><td class="n">${rp2(pen - peng)}</td><td></td><td></td><td class="n">${rp2(sa + pen - peng)}</td></tr>`, SALDO_B, 'b', true);
    }
    const lb = (k) => LP[k] || [0, 0];
    const bppOpen = (kd) => Object.entries(lap.books || {}).filter(([n]) => !isBpBook(n)).reduce((a, [, b]) => a + (Number(b[kd]?.lalu) || 0), 0);
    const io = (x, kd) => [(x?.ini?.in || 0) + (x?.bpp?.in || 0) - (kd ? bppOpen(kd) : 0), (x?.ini?.out || 0) + (x?.bpp?.out || 0)];
    const pj = Object.values(lap.pjr || {}).reduce((a, v) => { for (const t of ['gu', 'tu']) { const i = v[t].ini; a[0] += i[1] + i[2] + i[3]; a[1] += i[0]; } return a; }, [0, 0]);
    const upguIni = (LP.upgu?.[0] || 0) + (sum4(A.m.spd?.ini && [0, 0, A.m.spd.ini[2], 0])) + (A.m.pelUpgu?.ini?.[2] || 0) - (A.k.spj?.ini?.[2] || 0) - (A.k.setor?.ini?.[2] || 0);
    const tuIni = (LP.tu?.[0] || 0) + (A.m.spd?.ini?.[3] || 0) - (A.k.spj?.ini?.[3] || 0) - (A.k.setor?.ini?.[3] || 0);
    const rows = [
      { n: 'BUKU KAS UMUM', lalu: lb('bku'), ini: [B.iniBpM + B.iniBppM, B.iniBpK + B.iniBppK] },
      { n: 'BUKU PEMBANTU KAS', lalu: lb('kas'), ini: io(L.kas, 'kas') },
      { n: 'BUKU PEMBANTU PANJAR', lalu: lb('panjar'), ini: pj },
      { n: 'BUKU PEMBANTU BANK', lalu: lb('bank'), ini: io(L.bank, 'bank') },
      { n: 'BUKU PEMBANTU PAJAK', lalu: lb('pajak'), ini: [L.pajak?.ini?.in || 0, L.pajak?.ini?.out || 0] },
      { n: 'BUKU PEMBANTU SPPD', lalu: lb('sppd'), ini: [0, 0] },
      { n: 'BUKU REKAPITULASI UP/GU', only: 1, lalu: [0, 0, LP.upgu?.[0] || 0], ini: [0, 0, upguIni], sd: upguIni },
      { n: 'BUKU REKAPITULASI TU', only: 1, lalu: [0, 0, LP.tu?.[0] || 0], ini: [0, 0, tuIni], sd: tuIni },
      { n: 'BUKU KAS UMUM BPP', lalu: lb('bpp'), ini: [B.iniBppM, B.iniBppK] },
    ];
    return tabelSaldo(doc, ctx, 'REKAPITULASI PENCATATAN PEMBUKUAN', rows);
  }

  // ------------------------------------------------------------------ 26–28 — Perjalanan dinas & hotel (modul SPPD)
  const iso2dmy = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const ddiff = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 86400000) : 0);
  const pnum = (v) => Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0;
  function sppdRows(doc, ctx, jenis) {
    const bel = new Map((doc.lap?.bel || []).map((b) => [b.noBku, b]));
    const peg = new Map((ctx.pegawai || []).map((p) => [String(p.nama || '').trim().toLowerCase(), p]));
    return (ctx.sppd || []).filter((x) => x.jenis === jenis && x.noBku && bel.has(x.noBku)).map((x) => {
      const hari = x.berangkat && x.kembali ? ddiff(x.berangkat, x.kembali) + 1 : 0;
      const lum = x.uangHarian * hari * (x.bayar30 ? 0.3 : 1);
      const malam = x.hotel?.checkin && x.hotel?.checkout ? Math.max(0, ddiff(x.hotel.checkin, x.hotel.checkout)) : 0;
      const hot = pnum(x.hotel?.perMalam) * malam;
      const tiket = pnum(x.tiket?.pergi?.harga) + pnum(x.tiket?.pulang?.harga);
      const total = lum + hot + tiket + x.transportDarat + x.transportLaut + x.transportTaksi + x.kontribusi + x.representasi;
      return { x, b: bel.get(x.noBku), p: peg.get(String(x.namaPegawai || '').trim().toLowerCase()) || {}, hari, lum, malam, hot, tiket, total };
    }).sort((a, b) => String(a.x.berangkat).localeCompare(String(b.x.berangkat)) || String(a.b.noBku).localeCompare(String(b.b.noBku), 'en', { numeric: true }));
  }
  const sppdHead = (r, i) => `<td class="c">${i + 1}.</td><td class="kd">${esc(r.b.noBku)}<br>Tgl. ${esc(r.b.tanggal ? r.b.tanggal.replace(/^0/, '') : '')}</td><td>${esc(r.x.namaPegawai)}${r.p.nip ? `<br>NIP. ${esc(r.p.nip)}` : ''}${r.p.pangkat ? `<br>${esc(r.p.pangkat)}${r.p.golongan ? ` (${esc(r.p.golongan)})` : ''}` : ''}</td><td>${esc(r.x.kotaTujuan || r.x.instansiTujuan)}</td><td>${esc(r.x.keperluan)}</td><td class="kd">${esc(r.x.sptNo)}${r.x.sptTgl ? `<br>Tgl. ${esc(iso2dmy(r.x.sptTgl))}` : ''}</td><td class="kd">${esc(r.x.sppdNo)}</td><td class="c">${iso2dmy(r.x.berangkat)}</td><td class="c">${iso2dmy(r.x.kembali)}</td><td class="c">${r.hari} hari</td>`;
  function sppdSinkron(doc, ctx, ket) { return ctx.sppd ? '' : `<div style="position:absolute;left:0;top:330pt;font-size:8pt">Data perjalanan dinas belum termuat (${ket}).</div>`; }
  function rekapSppdDalam(doc, ctx) {
    const R = sppdRows(doc, ctx, 'dalam'), { t2 } = blnSub(doc);
    const T = new Array(9).fill(0);
    const body = R.map((r, i) => { const v = [r.total, r.x.uangHarian * r.hari * (r.x.bayar30 ? 0 : 1), r.hot, r.x.bayar30 ? r.lum : 0, r.x.transportLaut, r.x.transportDarat, r.x.transportTaksi, r.x.kontribusi, r.x.representasi]; v.forEach((a, k) => (T[k] += a));
      return `<tr>${sppdHead(r, i)}<td class="n">${rp2(r.total)}</td><td class="n">${rp2(r.x.uangHarian)}</td><td class="n">${rp2(v[1])}</td><td class="n">${rp2(pnum(r.x.hotel?.perMalam))}</td><td class="n">${rp2(r.hot)}</td><td class="n">${rp2(v[3])}</td><td class="n">${rp2(r.x.transportLaut)}</td><td class="n">${rp2(r.x.transportDarat)}</td><td class="n">${rp2(r.x.transportTaksi)}</td><td class="n">${rp2(r.x.representasi)}</td><td class="n">${rp2(r.x.kontribusi)}</td><td>${esc([r.x.hotel?.nama, r.x.hotel?.alamat].filter(Boolean).join(', '))}</td><td class="c">${iso2dmy(r.x.hotel?.checkin)}</td><td class="c">${iso2dmy(r.x.hotel?.checkout)}</td><td class="c">${esc(r.x.hotel?.kamar || '')}</td></tr>`; }).join('');
    return `<div class="bx bx-wide bx-l12 bx-l26">${kopLS([[31, 10, 'PEMERINTAH KABUPATEN BENGKALIS'], [43, 10, 'DINAS LINGKUNGAN HIDUP'], [60, 9, 'REKAP BIAYA PERJALANAN DINAS DALAM DAERAH'], [72, 9, t2]])}
      <table class="bx-tb bx-w bx-ls bx-t26" style="margin-top:58.9pt">${colg([14.2, 35.5, 70.8, 28.4, 62.3, 42.6, 28.3, 28.4, 28.4, 14.2, 28.3, 28.3, 28.4, 28.3, 28.4, 28.4, 21.1, 21.4, 21.3, 28.3, 28.4, 42.5, 28.3, 28.4, 28.3])}
      <thead><tr style="height:9.9pt"><th rowspan="3">No.</th><th rowspan="3">No. &amp; Tgl. BKU</th><th rowspan="3">Nama / NIP/Pangkat/Gol.</th><th rowspan="3">Tujuan</th><th rowspan="3">Maksud/Keperluan</th><th rowspan="3">No. &amp; Tgl. SPT</th><th colspan="3">SPPD</th><th></th><th rowspan="3">Jumlah Diterima</th><th colspan="10">Rincian Biaya SPPD</th><th colspan="4">Hotel</th></tr>
      <tr style="height:10pt"><th rowspan="2">Nomor</th><th colspan="2">Tanggal</th><th rowspan="2">Lama Hari</th><th colspan="2">Uang Harian</th><th colspan="3">Penginapan / Hotel</th><th colspan="2">Transportasi PP</th><th rowspan="2">Taksi</th><th rowspan="2">Representatif</th><th rowspan="2">Kontribusi</th><th rowspan="2">Nama dan Alamat Hotel</th><th colspan="2">Tanggal</th><th rowspan="2">No. Kamar</th></tr>
      <tr style="height:9.9pt"><th>Berangkat</th><th>Kembali</th><th>per hari</th><th>Total</th><th>per malam</th><th>Total</th><th>30%</th><th>Laut</th><th>Darat</th><th>Check In</th><th>Check Out</th></tr>${nmr(25)}</thead>
      <tbody>${body}<tr class="sm bd"><td colspan="10" style="text-align:right">JUMLAH</td><td class="n">${rp2(T[0])}</td><td></td><td class="n">${rp2(T[1])}</td><td></td><td class="n">${rp2(T[2])}</td><td class="n">${rp2(T[3])}</td><td class="n">${rp2(T[4])}</td><td class="n">${rp2(T[5])}</td><td class="n">${rp2(T[6])}</td><td class="n">${rp2(T[8])}</td><td class="n">${rp2(T[7])}</td><td colspan="4"></td></tr></tbody></table>${ttdLS(doc, ctx, 36, 'tl26')}${sppdSinkron(doc, ctx, 'buka kembali halaman cetak')}</div>`;
  }
  function rekapSppdLuar(doc, ctx) {
    const R = sppdRows(doc, ctx, 'luar'), { t2 } = blnSub(doc);
    let tot = 0;
    const body = R.map((r, i) => {
      tot += r.total; const x = r.x, tk = x.tiket || {}, pg = tk.pergi || {}, pl = tk.pulang || {};
      const items = [['Uang Harian', x.bayar30 ? 0 : r.lum], ['Penginapan', r.hot], ['Tanpa Inap (30%)', x.bayar30 ? r.lum : 0], ['Transportasi PP (Laut)', x.transportLaut], ['Transportasi PP (Darat)', x.transportDarat], ['Transportasi PP (Udara)', r.tiket], ['Taksi', x.transportTaksi], ['Representatif', x.representasi], ['Kontribusi', x.kontribusi]];
      const TL = ['Asal', 'Tujuan', 'Tanggal', 'Harga Tiket', 'Maskapai', 'Kode Penerbangan', 'Tempat Duduk', 'Kode Booking', 'No. Tiket'];
      const tk2 = (o) => [o.asal, o.tujuan, iso2dmy(o.tanggal) || o.tanggal, o.harga ? rp2(pnum(o.harga)) : '', o.maskapai, o.kode, o.kursi, o.booking, o.noTiket || o.tiket].map((v) => esc(v || '')).join('<br>');
      return `<tr>${sppdHead(r, i)}<td class="n">${rp2(r.total)}</td><td>${items.map((a) => esc(a[0])).join('<br>')}</td><td class="n">${items.map((a) => rp2(a[1])).join('<br>')}</td><td>${esc([x.hotel?.nama, x.hotel?.alamat].filter(Boolean).join(', '))}</td><td class="c">${iso2dmy(x.hotel?.checkin)}</td><td class="c">${iso2dmy(x.hotel?.checkout)}</td><td class="c">${esc(x.hotel?.kamar || '')}</td><td>${TL.join('<br>')}</td><td>${tk2(pg)}</td><td>${tk2(pl)}</td></tr>`;
    }).join('');
    return `<div class="bx bx-wide bx-l12 bx-l27">${kopLS([[31, 10, 'PEMERINTAH KABUPATEN BENGKALIS'], [43, 10, 'DINAS LINGKUNGAN HIDUP'], [60, 8, 'REKAP BIAYA PERJALANAN DINAS LUAR DAERAH'], [71, 8, t2]])}
      <table class="bx-tb bx-w bx-ls bx-t26 bx-t27" style="margin-top:55.6pt">${colg([14.2, 35.5, 70.8, 28.4, 62.3, 42.6, 28.3, 29.8, 28.3, 14.2, 28.5, 49.5, 28.3, 42.6, 28.4, 28.4, 21.2, 42.5, 63.8, 70.9])}
      <thead><tr style="height:10pt"><th rowspan="3">No.</th><th rowspan="3">No. &amp; Tgl. BKU</th><th rowspan="3">Nama / NIP/Pangkat/Gol.</th><th rowspan="3">Tujuan</th><th rowspan="3">Maksud/Keperluan</th><th rowspan="3">No. &amp; Tgl. SPT</th><th colspan="3">SPPD</th><th></th><th rowspan="3">Jumlah Diterima</th><th colspan="2"></th><th colspan="4">Hotel</th><th colspan="3">Pesawat Terbang</th></tr>
      <tr style="height:10pt"><th rowspan="2">Nomor</th><th colspan="2">Tanggal</th><th rowspan="2">Lama Hari</th><th colspan="2">Rincian Biaya SPPD</th><th rowspan="2">Nama dan Alamat Hotel</th><th colspan="2">Tanggal</th><th rowspan="2">No. Kamar</th><th rowspan="2">Uraian</th><th rowspan="2">Berangkat</th><th rowspan="2">Kembali</th></tr>
      <tr style="height:10pt"><th>Berangkat</th><th>Kembali</th><th>Rincian</th><th>Jumlah</th><th>Check In</th><th>Check Out</th></tr>${nmr([1, 2, 3, 4, 5, 6, 7, 8, '', 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19])}</thead>
      <tbody>${body}<tr class="sm bd"><td colspan="10" style="text-align:right">JUMLAH</td><td class="n">${rp2(tot)}</td><td colspan="9"></td></tr></tbody></table>${ttdLS(doc, ctx, 37, 'tl26')}${sppdSinkron(doc, ctx, 'buka kembali halaman cetak')}</div>`;
  }
  function rekapHotel(doc, ctx) {
    const R = [...sppdRows(doc, ctx, 'dalam'), ...sppdRows(doc, ctx, 'luar')].filter((r) => r.x.hotel?.nama || r.hot).sort((a, b) => String(a.x.hotel?.checkin || a.x.berangkat).localeCompare(String(b.x.hotel?.checkin || b.x.berangkat)));
    const { t2 } = blnSub(doc); let tot = 0;
    const body = R.map((r, i) => { tot += r.hot; const h = r.x.hotel || {};
      return `<tr><td class="c">${i + 1}.</td><td class="kd">${esc(r.b.noBku)}</td><td>${esc(r.x.namaPegawai)}</td><td>${esc(h.nama || '')}</td><td>${esc(h.alamat || '')}</td><td class="c">${iso2dmy(h.checkin)}</td><td class="c">${iso2dmy(h.checkout)}</td><td class="c">${esc(h.kamar || '')}</td><td class="n">${rp2(pnum(h.perMalam))}</td><td class="n">${rp2(r.hot)}</td><td>${esc(r.b.uraian ? String(r.b.uraian).slice(0, 120) : '')}</td><td>${esc(r.x.keperluan)}</td></tr>`; }).join('');
    return `<div class="bx bx-wide bx-l12 bx-l28">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'REKAP HOTEL'], [79, 11, t2]])}
      <table class="bx-tb bx-w bx-ls bx-t28" style="margin-top:79.4pt">${colg([17.7, 53.2, 99.2, 78, 85.1, 42.5, 42.5, 28.5, 49.6, 49.5, 71, 148.8])}
      <thead><tr style="height:26pt"><th>No.</th><th>No. Bukti Kas</th><th>Nama yang Menginap</th><th>Nama Hotel</th><th>Alamat Hotel</th><th>Tanggal Check In</th><th>Tanggal Check Out</th><th>No. Kamar</th><th>Biaya Hotel<br>per malam<br>(sesuai SPJ)</th><th>Total<br>Dibayarkan<br>(sesuai SPJ)</th><th>Nama Kegiatan</th><th>Keperluan</th></tr>${nmr(12)}</thead>
      <tbody>${body}<tr class="sm bd"><td colspan="9" style="text-align:right">JUMLAH</td><td class="n">${rp2(tot)}</td><td colspan="2"></td></tr></tbody></table>${ttdLS(doc, ctx, 42, 'tl28')}${sppdSinkron(doc, ctx, 'buka kembali halaman cetak')}</div>`;
  }

  // ------------------------------------------------------------------ 29 — Rekap Pajak (penerimaan dan pembayaran pajak UP/GU/TU)
  function rekapPajak(doc, ctx) {
    const rows = (doc.lap?.dth || []).filter((x) => ['PPh 21', 'PPh 22', 'PPh 23', 'PPh Final', 'PPN'].includes(x.jenis)), { t2 } = blnSub(doc);
    const C = ['PPh 21', 'PPh 22', 'PPh 23', 'PPh Final', 'PPN']; const T = new Array(6).fill(0);
    const body = rows.map((x, i) => { const k = C.indexOf(x.jenis); T[k] += x.jumlah; T[5] += x.jumlah;
      return `<tr><td class="c">${i + 1}.</td><td>${esc(x.uraian)}</td><td class="c">${esc(x.tgl)}</td><td>${esc(x.rekanan)}</td><td class="n">${rp2(x.nilaiPek)}</td>${C.map((_, j) => `<td class="n">${j === k ? rp2(x.jumlah) : ''}</td>`).join('')}<td class="n">${rp2(x.jumlah)}</td>${C.map((_, j) => (j === k ? `<td class="n">${rp2(x.jumlah)}</td><td class="c">${esc(x.ntpn)}</td>` : '<td></td><td></td>')).join('')}<td class="c">${esc(x.npwp)}</td></tr>`; }).join('');
    return `<div class="bx bx-wide bx-l12 bx-l29">${kopLS([[31, 10, 'PEMERINTAH KABUPATEN BENGKALIS'], [43, 10, 'DINAS LINGKUNGAN HIDUP'], [60, 9, 'REKAPITULASI PENERIMAAN DAN PEMBAYARAN PAJAK UP/GU/TU'], [71, 9, t2]])}
      <table class="bx-tb bx-w bx-ls bx-t26 bx-t29" style="margin-top:69.8pt">${colg([14.2, 85.1, 28.3, 35.5, 35.4, 28.3, 28.4, 28.3, 28.4, 28.3, 28.5, 28.2, 42.6, 28.4, 42.4, 28.5, 42.5, 28.4, 42.5, 28.3, 42.6, 49.6])}
      <thead><tr style="height:11.8pt"><th>No.</th><th>Uraian</th><th>Tanggal<br>Pemungutan</th><th>Nama Wajib<br>Pajak</th><th>Nilai<br>Pekerjaan</th><th>PPh 21</th><th>PPh 22</th><th>PPh 23</th><th>PPh Pasal 4<br>(ayat 2)</th><th>PPN</th><th>Jumlah</th>${['PPh 21', 'PPh 22', 'PPh 23'].map((k) => `<th>${k}</th><th>NTPN</th>`).join('')}<th>PPh Pasal 4<br>(ayat 2)</th><th>NTPN</th><th>PPN</th><th>NTPN</th><th>NPWP</th></tr>${nmr(22)}</thead>
      <tbody>${body}<tr class="sm bd"><td colspan="5" style="text-align:right">JUMLAH</td>${T.slice(0, 5).map((v) => `<td class="n">${rp2(v)}</td>`).join('')}<td class="n">${rp2(T[5])}</td>${T.slice(0, 5).map((v) => `<td class="n">${rp2(v)}</td><td></td>`).join('')}<td></td></tr></tbody></table>${ttdLS(doc, ctx, 37, 'tl26')}</div>`;
  }

  // ------------------------------------------------------------------ 30 — Rekap LRA | 31 — LRA | 31 — Rekap PPTK | 32 — Realisasi per PPTK
  function lraAgg(doc, ctx) {
    const hier = new Map(); let bel = { pagu: 0, real: 0 };
    for (const s of rekRows(doc, ctx)) for (const b of s.belanja || []) {
      const pagu = Number(b.pagu) || 0, real = (Number(b.realSpj) || 0) + (Number(b.panjarGu) || 0) + (Number(b.panjarTu) || 0);
      const p = String(b.kode).split('.');
      for (let n = 1; n <= 3; n++) { const k = p.slice(0, n).join('.'); const a = hier.get(k) || { pagu: 0, real: 0 }; a.pagu += pagu; a.real += real; hier.set(k, a); }
    }
    return hier;
  }
  const tglAkhirLra = (doc) => { const { py, pm } = blnSub(doc); return `PER ${new Date(py, pm, 0).getDate()} ${(BLN[pm - 1] || '').toUpperCase()} ${py}`; };
  const LRA_NM = { '5.1.07': 'Belanja Bantuan Keuangan', '5.2.01': 'Belanja Tanah', '5.2.04': 'Belanja Jalan, Irigasi dan Jaringan' };
  function rekapLra(doc, ctx) {
    const h0 = lraAgg(doc, ctx); const h = new Map(h0); for (const k of [...Object.keys(NM_REK), ...Object.keys(LRA_NM)]) if (/^5(\.[12](\.\d+)?)?$/.test(k) && !h.has(k)) h.set(k, { pagu: 0, real: 0 }); const keys = [...h.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    let n = 0; const blank = '<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
    const body = keys.map((k) => { const a = h.get(k); const lv = k.split('.').length; const top = lv <= 2; if (top) n += 1;
      return `${lv === 2 ? blank : ''}<tr${top ? ' class="bd"' : ''}><td class="c">${top ? n + '.' : ''}</td><td class="kd">${esc(k)}</td><td>${esc(LRA_NM[k] || NM_REK[k] || '')}</td><td class="n">${rp2(a.pagu)}</td><td class="n">${rp2(a.real)}</td><td class="n">${pct2(a.real, a.pagu)}</td><td class="n">${rp2(a.pagu - a.real)}</td><td class="n">${pct2(a.pagu - a.real, a.pagu)}</td></tr>`; }).join('');
    const J = h.get('5') || { pagu: 0, real: 0 }, pj = pejabat(doc, ctx.buku);
    const at = (y, sz, t) => `<div class="rg bd" style="top:${(y - 33).toFixed(1)}pt;left:62.3pt;width:477pt;text-align:center;font-size:${sz}pt;line-height:${(sz * 1.21).toFixed(1)}pt;height:${(sz * 1.21).toFixed(1)}pt">${esc(t)}</div>`;
    return `<div class="bx bx-doc bx-l30"><div class="rg-zero"><img src="/logo-bengkalis.png" alt="" style="position:absolute;left:7.1pt;top:-.4pt;width:42.6pt;height:57.3pt;object-fit:contain">${at(39, 14, 'PEMERINTAH KABUPATEN BENGKALIS')}${at(56, 14, 'DINAS LINGKUNGAN HIDUP')}${at(78, 12, 'LAPORAN REALISASI ANGGARAN')}${at(93, 11, tglAkhirLra(doc))}</div>
      <table class="bx-tb bx-t30" style="margin-top:101pt">${colg([20.8, 42.5, 139.4, 79.5, 79.3, 38.7, 81.9, 38.6])}<thead><tr style="height:18.8pt"><th rowspan="2">No.</th><th rowspan="2">Kode<br>Rekening</th><th rowspan="2">Uraian</th><th rowspan="2">Jumlah<br>Anggaran (Rp)</th><th colspan="2">Realisasi</th><th colspan="2">Sisa Anggaran</th></tr><tr style="height:14.7pt"><th>Jumlah (Rp)</th><th>%</th><th>Jumlah (Rp)</th><th>%</th></tr>${nmr(8)}</thead>
      <tbody>${body}${blank}<tr class="bd"><td></td><td></td><td>JUMLAH BELANJA</td><td class="n">${rp2(J.pagu)}</td><td class="n">${rp2(J.real)}</td><td class="n">${pct2(J.real, J.pagu)}</td><td class="n">${rp2(J.pagu - J.real)}</td><td class="n">${pct2(J.pagu - J.real, J.pagu)}</td></tr></tbody></table>
      <div class="ttd30">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>${esc(pj.paJab)}<div class="sp"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div></div>`;
  }
  function lraDoc(doc, ctx) {
    const h = lraAgg(doc, ctx); const g = (k) => h.get(k) || { pagu: 0, real: 0 }; const z = { pagu: 0, real: 0 };
    const row = (no, lbl, cat, a, bold) => `<tr${bold ? ' class="bd"' : ''}><td class="c">${no}</td><td>${esc(lbl)}</td><td class="kd">${esc(cat)}</td><td class="n">${rp2(a.pagu)}</td><td class="n">${rp2(a.real)}</td><td class="n">${pct2(a.real, a.pagu)}</td></tr>`;
    const blank = '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
    const nm = (k) => LRA_NM[k] || NM_REK[k] || k;
    const T = g('5'), pj = pejabat(doc, ctx.buku);
    const body = [
      row('A.', 'PENDAPATAN', '', z, 1), row('I.', 'PENDAPATAN ASLI DAERAH', '', z, 1), row('', 'Pendapatan Pajak Daerah', '', z), row('', 'Pendapatan Retribusi Daerah', '', z), row('', 'Pendapatan Hasil Pengelolaan Kekayaan Daerah yang Dipisahkan', '', z), row('', 'Lain-lain Pendapatan Asli Daerah yg Sah', '', z), blank,
      row('B.', 'BELANJA DAERAH', '5', T, 1), row('I.', 'BELANJA OPERASI', '5.1', g('5.1'), 1), ...['5.1.01', '5.1.02', '5.1.03', '5.1.04', '5.1.05', '5.1.06', '5.1.07'].map((k) => row('', nm(k), k, g(k))), blank,
      row('II.', 'BELANJA MODAL', '5.2', g('5.2'), 1), ...['5.2.01', '5.2.02', '5.2.03', '5.2.04', '5.2.05', '5.2.06'].map((k) => row('', nm(k), k, g(k))), blank,
      row('III.', 'BELANJA TAK TERDUGA', '', g('5.3'), 1), row('', 'Belanja Tak Terduga', '', g('5.3')), blank,
      row('IV.', 'TRANSFER', '', g('5.4'), 1), blank,
      row('', 'TOTAL BELANJA', '', T, 1), blank,
      row('', 'SURPLUS (DEFISIT)', '', { pagu: -T.pagu, real: -T.real }, 1),
    ].join('');
    const at = (y, sz, t) => `<div class="rg bd" style="top:${(y - 33).toFixed(1)}pt;left:52.6pt;width:477pt;text-align:center;font-size:${sz}pt;line-height:${(sz * 1.21).toFixed(1)}pt;height:${(sz * 1.21).toFixed(1)}pt">${esc(t)}</div>`;
    return `<div class="bx bx-doc bx-l30"><div class="rg-zero"><img src="/logo-bengkalis.png" alt="" style="position:absolute;left:7.1pt;top:-.4pt;width:42.6pt;height:57.3pt;object-fit:contain">${at(39, 14, 'PEMERINTAH KABUPATEN BENGKALIS')}${at(56, 14, 'DINAS LINGKUNGAN HIDUP')}${at(78, 12, 'LAPORAN REALISASI ANGGARAN')}${at(93, 11, tglAkhirLra(doc))}</div>
      <table class="bx-tb bx-t30 bx-t31" style="margin-top:87.7pt">${colg([20.4, 254.5, 32.8, 79, 78.9, 38.1])}<thead><tr style="height:23.2pt"><th>No.</th><th>Uraian</th><th>Cat.</th><th>Anggaran (Rp)</th><th>Jumlah (Rp)</th><th>%</th></tr>${nmr([1, '', 3, 4, 5, 6]).replace('<th></th>', '<th>(3)</th>').replace('<th>(3)</th><th>(3)</th>', '<th>(3)</th><th>(3)</th>')}</thead>
      <tbody>${body}</tbody></table>
      <div class="ttd30" style="margin-top:27pt"><span style="display:block">Bengkalis, ${esc(tglPanjang(ctx.tgl))}</span>${esc(pj.paJab)}<div class="sp" style="height:54pt"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div></div>`;
  }
  function rekapPptk(doc, ctx) {
    const bp = isBpBook(ctx.buku), { t } = blnSub(doc);
    const L = (doc.pptk || []).filter((p) => bp || norm(p.bidang) === norm(ctx.buku)).slice().sort((a, b) => rankBid(a.bidang) - rankBid(b.bidang) || a.nama.localeCompare(b.nama));
    const T = [0, 0, 0, 0, 0, 0];
    const body = L.map((p, i) => { const v = [p.jumlahSub, p.pagu, p.lalu, p.ini, p.sd, p.pagu - p.sd]; v.forEach((x, k) => (T[k] += x));
      return `<tr><td class="c">${i + 1}.</td><td>${esc(p.nama)}${p.nip ? `<div style="margin-top:3pt">NIP. ${esc(p.nip)}</div>` : ''}</td><td>${esc(p.bidang)}</td><td class="c">${p.jumlahSub} Kegiatan</td>${v.slice(1).map((x) => `<td class="n">${rp2(x)}</td>`).join('')}</tr>`; }).join('');
    return `<div class="bx bx-wide bx-l12 bx-l31b">${kopLS([[31, 12, 'PEMERINTAH KABUPATEN BENGKALIS'], [45, 12, 'DINAS LINGKUNGAN HIDUP'], [66, 11, 'DAFTAR REKAPITULASI KEGIATAN PPTK'], [79, 11, t]])}
      <table class="bx-tb bx-w bx-ls bx-t7 bx-t31b" style="margin-top:66.1pt">${colg([17.7, 145.4, 141.7, 56.7, 78, 77.9, 85.2, 77.9, 78])}
      <thead><tr style="height:14.7pt"><th rowspan="2">No.</th><th rowspan="2">Nama PPTK</th><th rowspan="2">Bagian/Bidang</th><th rowspan="2">Jumlah<br>Kegiatan</th><th rowspan="2">Nilai Pagu</th><th colspan="3">REALISASI</th><th></th></tr>
      <tr style="height:9.9pt"><th>Bulan Lalu</th><th>Bulan Ini</th><th>s.d Bulan Ini</th><th>Sisa</th></tr>${nmr([1, '', '', '', 4, 5, 7, 8, 12])}</thead>
      <tbody>${body}<tr class="sm bd"><td colspan="3" style="text-align:right">JUMLAH</td><td class="c">${T[0]} Kegiatan</td>${T.slice(1).map((x) => `<td class="n">${rp2(x)}</td>`).join('')}</tr></tbody></table>${ttdLS(doc, ctx, 43.5, 'tl23b')}</div>`;
  }
  function realisasiPptk(doc, ctx) {
    const bp = isBpBook(ctx.buku), { py, pm } = blnSub(doc);
    const L = (doc.pptk || []).filter((p) => bp || norm(p.bidang) === norm(ctx.buku)).slice().sort((a, b) => rankBid(a.bidang) - rankBid(b.bidang) || a.nama.localeCompare(b.nama));
    const subs = doc.subkegiatan || [];
    const sp = (b, w, j) => Number(b.split?.[j]?.[w]) || 0;
    return L.map((p) => {
      const mine = subs.filter((s) => s.pptk === p.nama).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
      const T = new Array(8).fill(0);
      const vals = (b) => { const lalu = ['lsGaji', 'lsBarang', 'upGu', 'tu'].reduce((a, w) => a + sp(b, w, 'lalu'), 0); const ini = ['lsGaji', 'lsBarang', 'upGu', 'tu'].map((w) => sp(b, w, 'ini')); const pagu = Number(b.pagu) || 0; const sd = lalu + ini.reduce((a, x) => a + x, 0); return [pagu, lalu, ...ini, sd, pagu - sd]; };
      const cell = (v) => `${v.slice(0, 6).map((x) => `<td class="n">${rp2(x)}</td>`).join('')}<td class="n">${rp2(v[6] ?? 0)}</td><td class="n">${pct2(v[6], v[0]).replace('%', '')}</td><td class="n">${rp2(v[0] - v[6])}</td>`;
      const rowOf = (v) => { const o = [v[0], v[1], v[2], v[3], v[4], v[5], v[6]]; const sd = v[6], pagu = v[0]; return `${[0, 1, 2, 3, 4, 5].map((i) => `<td class="n">${rp2(o[i])}</td>`).join('')}<td class="n">${rp2(sd)}</td><td class="n">${rp2(pagu ? (sd / pagu) * 100 : 0)}</td><td class="n">${rp2(pagu - sd)}</td>`; };
      let totalPagu = 0, totalReal = 0;
      const body = mine.map((s) => {
        const bl = (s.belanja || []).filter((b) => b.pagu > 0 || vals(b)[6] > 0).sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
        const sv = bl.map(vals).reduce((a, v) => a.map((x, i) => x + v[i]), new Array(7).fill(0));
        totalPagu += sv[0]; totalReal += sv[6]; sv.forEach((x, i) => (T[i] += x));
        return `<tr class="bd"><td class="kd">${esc(s.kode)}</td><td>${esc(s.nama)}</td>${rowOf(sv)}</tr>` + bl.map((b) => `<tr><td class="kd">${esc(b.kode)}</td><td>${esc(b.nama)}</td>${rowOf(vals(b))}</tr>`).join('');
      }).join('');
      const at = (y, sz, t) => `<div class="rg bd" style="top:${(y - 33).toFixed(1)}pt;left:62.3pt;width:477pt;text-align:center;font-size:${sz}pt;line-height:${(sz * 1.21).toFixed(1)}pt;height:${(sz * 1.21).toFixed(1)}pt">${esc(t)}</div>`;
      const inf = [['Nama PPTK', p.nama], ['NIP', p.nip || ''], ['Jumlah Kegiatan', `${mine.length} Kegiatan`], ['Total Pagu Anggaran', `Rp. ${rp2(totalPagu)}`], ['Total Realisasi', `Rp. ${rp2(totalReal)}`]]
        .map((r, i) => { const y = [116, 123, 130, 138, 145][i] - 32.7; return `<div class="rg i32" style="top:${y.toFixed(1)}pt;left:5.4pt">${esc(r[0])}</div><div class="rg i32" style="top:${y.toFixed(1)}pt;left:111.5pt">:</div><div class="rg i32" style="top:${y.toFixed(1)}pt;left:122.7pt">${esc(r[1])}</div>`; }).join('');
      const pj = pejabat(doc, ctx.buku);
      return `<div class="bx bx-pg bx-doc bx-l30 bx-l32"><div class="rg-zero"><img src="/logo-bengkalis.png" alt="" style="position:absolute;left:7.1pt;top:-.4pt;width:42.6pt;height:57.3pt;object-fit:contain">${at(39, 14, 'PEMERINTAH KABUPATEN BENGKALIS')}${at(61, 12, 'KARTU KENDALI REALISASI ANGGARAN PPTK')}${at(76, 12, `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ${py}`)}${inf}</div>
        <table class="bx-tb bx-t32" style="margin-top:131.9pt">${colg([56.7, 87.9, 49.6, 49.6, 42.5, 42.5, 42.7, 42.5, 49.6, 28.3, 42.6])}<thead><tr style="height:13.6pt"><th rowspan="2">Kode DPA /<br>Kode Rekening</th><th rowspan="2">Uraian</th><th rowspan="2">Pagu Anggaran</th><th rowspan="2">Realisasi<br>Bulan Lalu</th><th colspan="4">Realisasi s.d Bulan Ini</th><th rowspan="2">Realisasi s/d<br>Bulan Ini</th><th rowspan="2">%<br>Realisasi</th><th rowspan="2">Sisa Pagu<br>Anggaran</th></tr><tr style="height:17.9pt"><th>LS Gaji dan<br>Tunjangan</th><th>LS Barang Jasa</th><th>UP/GU</th><th>TU</th></tr>${nmr(11)}</thead>
        <tbody>${body}<tr class="sm bd"><td colspan="2" style="text-align:right">JUMLAH</td>${rowOf(T)}</tr></tbody></table>
        <div class="bx-ttd tl tl32" style="margin-top:37.9pt"><div class="kiri">MENGETAHUI :<br>${esc(pj.paJab)}<div class="sp"></div>${esc(pj.pa)}<br>NIP. ${esc(pj.paNip)}</div>
        <div class="kanan">Bengkalis, ${esc(tglPanjang(ctx.tgl))}<br>${esc(pj.bpJab)}<div class="sp"></div>${esc(pj.bp)}<br>NIP. ${esc(pj.bpNip)}</div></div></div>`;
    }).join('') || `<div class="bx">${kop2('KARTU KENDALI REALISASI ANGGARAN PPTK', `BULAN ${(BLN[pm - 1] || '').toUpperCase()} TAHUN ${py}`)}<p>Tidak ada PPTK pada akun ini.</p></div>`;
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
    { id: 'bp-20', no: '20', judul: 'Rekap Penerimaan dan Pengeluaran NPD (Panjar)', desc: 'Rekap panjar per sub kegiatan: panjar, di-SPJ-kan, pengembalian, setoran kas daerah dan sisa', render: rekapNpd, o: 'landscape' },
    { id: 'bp-21', no: '21', judul: 'Register Panjar dan SPJ UP/GU', desc: 'Register panjar UP/GU per rekening: bulan lalu, bulan ini, s.d. bulan ini', render: regPanjar('gu'), o: 'landscape' },
    { id: 'bp-22', no: '22', judul: 'Register Panjar dan SPJ TU', desc: 'Register panjar TU per rekening: bulan lalu, bulan ini, s.d. bulan ini', render: regPanjar('tu'), o: 'landscape' },
    { id: 'bp-23a', no: '23', judul: 'Saldo Bulan Lalu — Pencatatan Pajak', desc: 'Rekap pencatatan pajak: bulan lalu, bulan ini, s.d. bulan ini', render: saldoPajak, o: 'landscape' },
    { id: 'bp-23b', no: '23', judul: 'Saldo Bulan Lalu — Pencatatan Pembukuan', desc: 'Rekap pencatatan pembukuan (BKU, buku pembantu, rekap UP/GU & TU)', render: saldoPembukuan, o: 'landscape' },
    { id: 'bp-26', no: '26', judul: 'Rekap Perjalanan Dinas Dalam Daerah', desc: 'Rekap biaya SPPD dalam daerah (dari modul Perjalanan Dinas yang terhubung ke BKU)', render: rekapSppdDalam, o: 'landscape', sppd: true },
    { id: 'bp-27', no: '27', judul: 'Rekap Perjalanan Dinas Luar Daerah', desc: 'Rekap biaya SPPD luar daerah termasuk hotel dan tiket pesawat', render: rekapSppdLuar, o: 'landscape', sppd: true },
    { id: 'bp-28', no: '28', judul: 'Rekap Hotel', desc: 'Rekap biaya hotel perjalanan dinas', render: rekapHotel, o: 'landscape', sppd: true },
    { id: 'bp-29', no: '29', judul: 'Rekap Penerimaan dan Pembayaran Pajak UP/GU/TU', desc: 'Pajak dipungut dan disetor beserta NTPN dan NPWP', render: rekapPajak, o: 'landscape' },
    { id: 'bp-30', no: '30', judul: 'Rekap Laporan Realisasi Anggaran', desc: 'LRA per kode rekening (5, 5.1, 5.1.01, ...)', render: rekapLra },
    { id: 'bp-31a', no: '31', judul: 'Laporan Realisasi Anggaran', desc: 'LRA format kategori A. Pendapatan, B. Belanja Daerah', render: lraDoc },
    { id: 'bp-31b', no: '31', judul: 'Daftar Rekapitulasi Kegiatan PPTK', desc: 'Jumlah kegiatan, pagu dan realisasi per PPTK', render: rekapPptk, o: 'landscape' },
    { id: 'bp-32', no: '32', judul: 'Kartu Kendali Realisasi Anggaran per PPTK', desc: 'Satu halaman per PPTK: pagu, realisasi bulan lalu, LS/UPGU/TU, sisa', render: realisasiPptk },
  ];
  window.LapBP = { rincianOpts, LIST, isBpBook, tglTutupDefault, terbilang, norm, BP_NAME };
})();
