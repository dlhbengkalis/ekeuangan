/* Inti perhitungan RFK (Realisasi Fisik & Keuangan) — e-keuangan DLH Kabupaten Bengkalis.
 * Rumus mengikuti lembar "RFK" pada file Excel RFK APBD:
 *   Rekening : Output = Σ realisasi fisik (volume) s.d. bulan;  Fisik % = Output / Volume × 100
 *              Keuangan Rp = Σ realisasi keuangan s.d. bulan;   Keu % = Rp / Anggaran × 100
 *   Bobot (O) = Fisik % × Anggaran / Anggaran induk;  Tertimbang (S) = Fisik % × Bobot / 100
 *   Fisik induk = Σ Bobot anak (= rata-rata fisik tertimbang anggaran)
 *   Target bulan berikutnya = min(realisasi + 100/12, 100) bila anggaran > 0
 */
(function (root) {
  'use strict';
  const STEP = 100 / 12;
  const nz = (v) => Number(v) || 0;

  // realisasi: array [rekKey, bulan, fisik, keuangan] → Map rekKey → {f:[12], k:[12]}
  function indexReal(real) {
    const m = new Map();
    for (const [key, b, f, k] of real || []) {
      if (!(b >= 1 && b <= 12)) continue;
      let x = m.get(key);
      if (!x) { x = { f: Array(12).fill(0), k: Array(12).fill(0) }; m.set(key, x); }
      x.f[b - 1] = nz(f); x.k[b - 1] = nz(k);
    }
    return m;
  }

  // Susun pohon P → K → S → R dari daftar datar master.items
  function tree(master) {
    const progs = [];
    let P = null, K = null, S = null;
    for (const it of master.items || []) {
      if (it.lv === 'P') { P = { ...it, kids: [] }; progs.push(P); K = S = null; }
      else if (it.lv === 'K') { K = { ...it, kids: [] }; P && P.kids.push(K); S = null; }
      else if (it.lv === 'S') { S = { ...it, kids: [] }; K && K.kids.push(S); }
      else if (it.lv === 'R') { S && S.kids.push({ ...it }); }
    }
    return progs;
  }

  const target = (pagu, v) => (pagu > 0 ? Math.min(v + STEP, 100) : 0);

  /* compute(master, real, bulan, opt)
   *   opt.filter(sub) → true untuk sub kegiatan yang diikutkan (mis. tanpa gaji)
   * Menghasilkan pohon berisi: pagu, rp (keuangan), fisik, keu, bobot, tertimbang, tFisik, tKeu, sisa, output
   */
  function compute(master, real, bulan, opt = {}) {
    const R = real instanceof Map ? real : indexReal(real);
    const upto = Math.max(0, Math.min(12, bulan || 12));
    const progs = tree(master);
    const keep = opt.filter || (() => true);
    const out = [];
    for (const p of progs) {
      p.kids = p.kids.map((k) => { k.kids = k.kids.filter(keep); return k; }).filter((k) => k.kids.length || !opt.filter);
      if (!p.kids.length && opt.filter) continue;
      out.push(p);
    }
    for (const p of out) for (const k of p.kids) for (const s of k.kids) {
      for (const r of s.kids) {
        const x = R.get(r.key);
        r.bulanF = x ? x.f.slice() : Array(12).fill(0);
        r.bulanK = x ? x.k.slice() : Array(12).fill(0);
        r.output = r.bulanF.slice(0, upto).reduce((a, v) => a + v, 0);
        r.rp = r.bulanK.slice(0, upto).reduce((a, v) => a + v, 0);
        r.fisik = r.vol > 0 ? (r.output / r.vol) * 100 : 0;
        r.keu = r.pagu > 0 ? (r.rp / r.pagu) * 100 : 0;
      }
    }
    const roll = (node, kids) => {
      node.pagu = kids.reduce((a, c) => a + c.pagu, 0);
      node.rp = kids.reduce((a, c) => a + c.rp, 0);
      for (const c of kids) c.bobot = node.pagu > 0 ? (c.fisik * c.pagu) / node.pagu : 0;
      node.fisik = kids.reduce((a, c) => a + c.bobot, 0);
      node.keu = node.pagu > 0 ? (node.rp / node.pagu) * 100 : 0;
    };
    for (const p of out) {
      for (const k of p.kids) { for (const s of k.kids) roll(s, s.kids); roll(k, k.kids); }
      roll(p, p.kids);
    }
    const total = { kids: out };
    roll(total, out);
    const fin = (n) => {
      n.sisa = n.pagu - n.rp;
      n.tertimbang = ((n.fisik || 0) * (n.bobot || 0)) / 100;
      n.tFisik = target(n.pagu, n.fisik);
      n.tKeu = target(n.pagu, n.keu);
      (n.kids || []).forEach(fin);
    };
    fin(total);
    total.tertimbang = 0;
    const subs = [], reks = [];
    let nk = 0, ns = 0;
    for (const p of out) for (const k of p.kids) { if (k.pagu > 0) nk++; for (const s of k.kids) { subs.push(s); if (s.pagu > 0) ns++; for (const r of s.kids) reks.push(r); } }
    total.programs = out; total.subs = subs; total.reks = reks;
    total.nKegiatan = nk; total.nSub = ns;
    total.nProgram = out.filter((p) => p.pagu > 0).length;
    return total;
  }

  const isGaji = (s) => /gaji dan tunjangan asn/i.test(s.nama || '');

  // Rekap per jenis belanja (5.1 operasi, 5.2 modal, 5.3 tak terduga, 5.4 transfer)
  function rekapJenis(total) {
    const J = [['5.1', 'Belanja Operasi'], ['5.2', 'Belanja Modal'], ['5.3', 'Belanja Tak Terduga'], ['5.4', 'Belanja Transfer']];
    const rows = J.map(([kd, nama]) => {
      const rs = total.reks.filter((r) => String(r.kode || '').startsWith(kd + '.'));
      const pagu = rs.reduce((a, r) => a + r.pagu, 0);
      const rp = rs.reduce((a, r) => a + r.rp, 0);
      const fw = rs.reduce((a, r) => a + r.fisik * r.pagu, 0);
      const bobot = total.pagu > 0 ? (pagu / total.pagu) * 100 : 0;
      const fisik = pagu > 0 ? fw / pagu : 0;
      return { kode: kd, nama, pagu, rp, bobot, fisik, tertimbang: (fisik * bobot) / 100, keu: pagu > 0 ? (rp / pagu) * 100 : 0 };
    });
    return { rows, pagu: total.pagu, rp: total.rp, fisik: total.fisik, keu: total.keu, tertimbang: rows.reduce((a, r) => a + r.tertimbang, 0) };
  }

  // Bulan terakhir yang memiliki data realisasi
  function lastMonth(real) {
    let m = 0;
    for (const [, b, f, k] of real || []) if ((nz(f) || nz(k)) && b > m) m = b;
    return m;
  }

  /* cocokBku(r, tol): bandingkan realisasi keuangan RFK (isian/impor Excel = realManual) dengan belanja BKU
   * per bulan dan per rekening, hanya untuk bulan yang memiliki baris BKU, s.d. periode BKU terakhir.
   * Fisik tidak ada pembanding di BKU; yang diperiksa adalah kewajaran terhadap keuangan.
   *   r: respons /api/rfk/v2 (master, real, realManual, bkuAmt, bkuTak, bkuBulan)
   */
  function cocokBku(r, tol = 1) {
    const months = (r.bkuBulan || []).slice().sort((a, b) => a - b);
    if (!months.length) return { ada: false };
    const upto = months[months.length - 1];
    const nama = new Map();
    let sub = null;
    for (const it of (r.master && r.master.items) || []) {
      if (it.lv === 'S') sub = it;
      else if (it.lv === 'R') nama.set(it.key, { nama: it.nama, sub: it.sub, subNama: (sub && sub.nama) || '' });
    }
    const man = new Map(); // `${key}|${bulan}` → rupiah RFK
    for (const [key, b, , k] of r.realManual || []) man.set(`${key}|${b}`, nz(k));
    const bku = new Map();
    for (const [key, b, a] of r.bkuAmt || []) bku.set(`${key}|${b}`, nz(a));
    const tak = new Map((r.bkuTak || []).map(([b, a]) => [b, nz(a)]));
    const keys = new Set([...man.keys(), ...bku.keys()].map((x) => x.split('|')[0]));
    const bulan = months.map((m) => {
      let rfk = 0, bk = 0;
      for (const key of keys) { rfk += man.get(`${key}|${m}`) || 0; bk += bku.get(`${key}|${m}`) || 0; }
      const tk = tak.get(m) || 0;
      const selisih = rfk - (bk + tk);
      return { bulan: m, rfk, bku: bk + tk, tak: tk, selisih, cocok: Math.abs(selisih) <= tol };
    });
    const rinci = [];
    for (const m of months) for (const key of keys) {
      const a = man.get(`${key}|${m}`) || 0, b = bku.get(`${key}|${m}`) || 0;
      if (Math.abs(a - b) > tol) rinci.push({ key, bulan: m, rfk: a, bku: b, selisih: a - b, ...(nama.get(key) || { nama: key, sub: '', subNama: '' }) });
    }
    rinci.sort((x, y) => Math.abs(y.selisih) - Math.abs(x.selisih));
    const tanpaBku = [];
    for (let m = 1; m < upto; m++) if (!months.includes(m)) tanpaBku.push(m);
    // kewajaran fisik terhadap keuangan s.d. periode terakhir (nilai yang tampil di RFK)
    const R = indexReal(r.real);
    let kFisik0 = 0, fKeu0 = 0, lebih100 = 0;
    for (const it of (r.master && r.master.items) || []) {
      if (it.lv !== 'R' || !(it.pagu > 0)) continue;
      const x = R.get(it.key);
      const f = x ? x.f.slice(0, upto).reduce((a, v) => a + v, 0) : 0;
      const k = x ? x.k.slice(0, upto).reduce((a, v) => a + v, 0) : 0;
      if (k > 0 && !(f > 0)) kFisik0++;
      if (f > 0 && !(k > 0)) fKeu0++;
      if (it.vol > 0 && (f / it.vol) * 100 > 100.0001) lebih100++;
    }
    const sRfk = bulan.reduce((a, x) => a + x.rfk, 0), sBku = bulan.reduce((a, x) => a + x.bku, 0);
    const sTak = bulan.reduce((a, x) => a + x.tak, 0);
    return {
      ada: true, upto, bulan, rinci, tanpaBku, tak: sTak,
      totalRfk: sRfk, totalBku: sBku, selisih: sRfk - sBku,
      cocok: bulan.every((x) => x.cocok) && !rinci.length && sTak <= tol,
      fisik: { keuanganTanpaFisik: kFisik0, fisikTanpaKeuangan: fKeu0, lebih100 },
    };
  }

  const api = { compute, indexReal, rekapJenis, isGaji, lastMonth, cocokBku, STEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RFKCORE = api;
})(typeof window !== 'undefined' ? window : globalThis);
