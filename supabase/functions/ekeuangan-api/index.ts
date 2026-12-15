// Satu file utuh: tempel seluruh isi file ini di editor Edge Function Supabase (nama fungsi: ekeuangan-api).
// e-keuangan DLH Kabupaten Bengkalis — API (Supabase Edge Function "ekeuangan-api")
// Menggantikan server lokal 127.0.0.1:4120 untuk hosting statis (GitHub Pages).
// Deploy dengan "Verify JWT" NONAKTIF: fungsi ini memakai sesi sendiri lewat header X-Ekeuangan-Session.
//
// Variabel lingkungan otomatis dari Supabase: SUPABASE_DB_URL.
// Opsional (Edge Function Secrets):
//   ALLOWED_ORIGINS  daftar origin dipisah koma (default: https://ekeuangan.dlhbengkalis.id + localhost dev)

import postgres from 'npm:postgres@3.4.5';
import crypto from 'node:crypto';

// deno-lint-ignore-file no-explicit-any
type Any = any;

// ===== compose.ts (disisipkan otomatis) =====
// e-keuangan DLH Bengkalis — penyusun dokumen /api/app.
// Dokumen dasar (hasil olah DPA/SPJ, disimpan di tabel ekeuangan.base_doc) digabung dengan
// input manual (DPA manual, rekening manual, transaksi BKU manual/ubah/hapus), lalu semua
// agregat (ringkasan, program, bidang, PPTK, LRA, rekening, saldo BKU) dihitung ulang.
// Modul ini murni (tanpa I/O) agar bisa diuji dengan Node maupun Deno.


export interface ManualSub {
  kode: string; nama: string; programKode: string; bidang: string; pptk: string;
  rekening: { kode: string; nama: string; pagu: number }[];
}
export interface ManualRek { subKode: string; kode: string; nama: string; pagu: number }
export interface BkuRow {
  id: string; noBku: string; tanggal: string; uraian: string; kode: string;
  penerimaan: number; pengeluaran: number;
}
export interface ManualState {
  subs: ManualSub[];
  reks: ManualRek[];
  bkuManual: BkuRow[];
  bkuDeleted: string[];
  bkuEdits: Record<string, Partial<BkuRow>>;
  bkuNextNo?: number | null;
  ibku?: { lines: IbkuLine[]; opts?: IbkuOpts } | null;
  /** Perubahan DPA (nama/pagu/hapus) atas sub kegiatan & rekening dokumen dasar. rek: kunci "sub|rek". */
  overrides?: { sub: Record<string, { nama?: string | null; hapus?: boolean; bidang?: string | null; pptk?: string | null; programKode?: string | null }>; rek: Record<string, { nama?: string | null; pagu?: number | null; hapus?: boolean }> };
  /** Program yang ditambah/diubah/dihapus lewat menu DPA (kode -> nama/hapus). */
  programs?: Record<string, { nama?: string | null; hapus?: boolean }>;
  /** Rincian objek belanja per rekening: koefisien × harga satuan = total. */
  kelompok?: { id: string; subKode: string; rekKode: string; nama: string }[];
  rincian?: { id: string; kelompokId?: string | null; subKode: string; rekKode: string; uraian: string; spesifikasi?: string; koefisien: number; satuan: string; hargaSatuan: number }[];
}

const BULAN: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7,
  agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
};

/** Ubah tanggal BKU ("01/09/2026", "14 September 2026", "2026-09-14") ke angka yyyymmdd, 0 bila kosong. */
export function dateKey(s: string): number {
  const t = String(s || '').trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return +m[3] * 10000 + +m[2] * 100 + +m[1];
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return +m[1] * 10000 + +m[2] * 100 + +m[3];
  m = t.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (m && BULAN[m[2].toLowerCase()]) return +m[3] * 10000 + BULAN[m[2].toLowerCase()] * 100 + +m[1];
  return 0;
}

/** Tanggal input form (yyyy-mm-dd) → format dokumen dd/mm/yyyy. */
export function toDmy(s: string): string {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s || '');
}

const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
const zeroSplit = () => ({ lsGaji: 0, lsBarang: 0, upGu: 0, tu: 0 });
const zeroJenis = () => ({
  lsGaji: { lalu: 0, ini: 0, sd: 0 }, lsBarang: { lalu: 0, ini: 0, sd: 0 },
  upGu: { lalu: 0, ini: 0, sd: 0 }, tu: { lalu: 0, ini: 0, sd: 0 },
});

function jenisOf(kode: string, referensi: Any[]): { kode: string; nama: string } {
  const k = kode.split('.').slice(0, 3).join('.');
  const names: Record<string, string> = {
    '5.1.01': 'Belanja Pegawai', '5.1.02': 'Belanja Barang dan Jasa', '5.1.03': 'Belanja Bunga',
    '5.1.04': 'Belanja Subsidi', '5.1.05': 'Belanja Hibah', '5.1.06': 'Belanja Bantuan Sosial',
    '5.2.01': 'Belanja Tanah', '5.2.02': 'Belanja Peralatan dan Mesin', '5.2.03': 'Belanja Gedung dan Bangunan',
    '5.2.04': 'Belanja Jalan, Irigasi, dan Jaringan', '5.2.05': 'Belanja Aset Tetap Lainnya',
    '5.3.01': 'Belanja Tidak Terduga', '5.4.01': 'Belanja Bagi Hasil', '5.4.02': 'Belanja Bantuan Keuangan',
  };
  void referensi;
  return { kode: k, nama: names[k] || 'Belanja' };
}

function manualBelanja(r: { kode: string; nama: string; pagu: number }, referensi: Any[]) {
  const j = jenisOf(r.kode, referensi);
  return {
    kode: r.kode, nama: r.nama, pagu: r.pagu, realSpj: 0, sisa: r.pagu,
    jenisKode: j.kode, jenisNama: j.nama, anggaranB18: r.pagu,
    split: { lalu: zeroSplit(), ini: zeroSplit(), sd: zeroSplit() },
    realLalu: 0, realIni: 0, manual: true,
  };
}

function refreshSub(s: Any) {
  s.pagu = s.belanja.reduce((a: number, b: Any) => a + (b.pagu || 0), 0);
  s.totalRealisasi = (s.realSpj || 0) + (s.panjarGu || 0) + (s.panjarTu || 0);
  s.sisa = s.pagu - s.totalRealisasi;
  s.persen = pct(s.realSpj || 0, s.pagu);
  s.persenTotal = pct(s.totalRealisasi, s.pagu);
}

const LRA_NAMES: Record<string, string> = {
  '5': 'BELANJA DAERAH', '5.1': 'BELANJA OPERASI', '5.2': 'BELANJA MODAL', '5.3': 'BELANJA TIDAK TERDUGA',
  '5.4': 'BELANJA TRANSFER',
};

export function compose(base: Any, manual: ManualState): Any {
  const doc = structuredClone(base);
  const ref = doc.referensi || [];

  // ---------- DPA: sub kegiatan manual + rekening manual
  for (const m of manual.subs) {
    const sub: Any = {
      kode: m.kode, nama: m.nama, pagu: 0, realSpj: 0, panjarGu: 0, panjarTu: 0,
      totalRealisasi: 0, sisa: 0, bidang: m.bidang, pptk: m.pptk, programKode: m.programKode,
      belanja: m.rekening.map((r) => manualBelanja(r, ref)),
      jenis: zeroJenis(), realLalu: 0, realIni: 0, persen: 0, persenTotal: 0, manual: true,
    };
    doc.subkegiatan.push(sub);
  }
  for (const r of manual.reks) {
    const sub = doc.subkegiatan.find((s: Any) => s.kode === r.subKode);
    if (sub) sub.belanja.push(manualBelanja(r, ref));
  }
  const touched = new Set([...manual.subs.map((s) => s.kode), ...manual.reks.map((r) => r.subKode)]);
  // perubahan DPA atas dokumen dasar (ubah nama/pagu rekening, hapus sub kegiatan/rekening)
  const ov = manual.overrides;
  if (ov) {
    doc.subkegiatan = doc.subkegiatan.filter((s: Any) => !ov.sub[s.kode]?.hapus);
    for (const s of doc.subkegiatan) {
      const so = ov.sub[s.kode];
      if (so?.nama) s.nama = so.nama;
      if (so?.bidang) s.bidang = so.bidang;
      if (so?.pptk) s.pptk = so.pptk;
      if (so?.programKode) s.programKode = so.programKode;
      const before = s.belanja.length;
      s.belanja = s.belanja.filter((b: Any) => !ov.rek[`${s.kode}|${b.kode}`]?.hapus);
      let changed = s.belanja.length !== before;
      for (const b of s.belanja) {
        const ro = ov.rek[`${s.kode}|${b.kode}`];
        if (!ro) continue;
        if (ro.nama) b.nama = ro.nama;
        if (ro.pagu && ro.pagu > 0) { b.pagu = ro.pagu; b.anggaranB18 = ro.pagu; b.sisa = ro.pagu - (b.realSpj || 0); changed = true; }
      }
      if (changed) touched.add(s.kode);
    }
  }
  for (const r of manual.rincian || []) {
    const sub = doc.subkegiatan.find((x: Any) => x.kode === r.subKode);
    const bel = sub?.belanja.find((b: Any) => b.kode === r.rekKode);
    if (!bel) continue;
    (bel.rincian = bel.rincian || []).push({ id: r.id, kelompokId: r.kelompokId || null, uraian: r.uraian, spesifikasi: r.spesifikasi || '', koefisien: r.koefisien, satuan: r.satuan, hargaSatuan: r.hargaSatuan, total: Math.round(r.koefisien * r.hargaSatuan * 100) / 100 });
  }
  for (const k of manual.kelompok || []) {
    const sub = doc.subkegiatan.find((x: Any) => x.kode === k.subKode);
    const bel = sub?.belanja.find((b: Any) => b.kode === k.rekKode);
    if (bel) (bel.kelompok = bel.kelompok || []).push({ id: k.id, nama: k.nama });
  }
  for (const s of doc.subkegiatan) for (const b of s.belanja) {
    if (b.rincian) {
      b.rincianTotal = Math.round(sumBy(b.rincian, (x: Any) => x.total) * 100) / 100;
      // Pagu rekening = jumlah rincian objek belanja (sub kegiatan, program, dan total pagu mengikuti secara berjenjang).
      if (b.rincian.length && b.rincianTotal > 0) {
        b.pagu = b.rincianTotal; b.anggaranB18 = b.rincianTotal; b.sisa = b.rincianTotal - (b.realSpj || 0);
        touched.add(s.kode);
      }
    }
    for (const k of b.kelompok || []) { k.total = sumBy((b.rincian || []).filter((x: Any) => x.kelompokId === k.id), (x: Any) => x.total); }
  }
  for (const s of doc.subkegiatan) if (touched.has(s.kode)) refreshSub(s);
  doc.subkegiatan.sort((a: Any, b: Any) => a.kode.localeCompare(b.kode, 'en', { numeric: true }));
  doc.dpaManual = {
    subkegiatan: manual.subs.map((s) => s.kode),
    rekening: manual.reks.map((r) => ({ subKode: r.subKode, kode: r.kode })),
  };

  if (manual.ibku && manual.ibku.lines.length) {
    applyIbku(doc, base, manual.ibku.lines, manual.ibku.opts || {});
    for (const s of doc.subkegiatan) refreshSub(s);
  }

  const S = doc.subkegiatan;
  const sum = (arr: Any[], f: (x: Any) => number) => arr.reduce((a, x) => a + (f(x) || 0), 0);

  // ---------- ringkasan
  const rk = doc.ringkasan;
  rk.pagu = sum(S, (s) => s.pagu);
  rk.realLalu = sum(S, (s) => s.realLalu);
  rk.realIni = sum(S, (s) => s.realIni);
  rk.realSd = sum(S, (s) => s.realSpj);
  rk.panjarGu = sum(S, (s) => s.panjarGu);
  rk.panjarTu = sum(S, (s) => s.panjarTu);
  rk.totalRealisasi = rk.realSd + rk.panjarGu + rk.panjarTu;
  rk.sisa = rk.pagu - rk.totalRealisasi;
  rk.jumlahSub = S.length;
  rk.jumlahRekening = sum(S, (s) => s.belanja.length);
  rk.persen = pct(rk.realSd, rk.pagu);
  rk.persenTotal = pct(rk.totalRealisasi, rk.pagu);

  // ---------- agregat program / bidang / pptk
  const group = (keyOf: (s: Any) => string) => {
    const g = new Map<string, Any[]>();
    for (const s of S) { const k = keyOf(s); if (!g.has(k)) g.set(k, []); g.get(k)!.push(s); }
    return g;
  };
  const totals = (subs: Any[]) => {
    const pagu = sum(subs, (s) => s.pagu), lalu = sum(subs, (s) => s.realLalu), ini = sum(subs, (s) => s.realIni);
    const sd = sum(subs, (s) => s.realSpj), panjar = sum(subs, (s) => (s.panjarGu || 0) + (s.panjarTu || 0));
    const total = sd + panjar;
    return { pagu, lalu, ini, sd, panjar, total, jumlahSub: subs.length, sisa: pagu - total, persen: pct(sd, pagu) };
  };

  const progNames = new Map<string, string>((base.programs || []).map((p: Any) => [p.kode, p.nama]));
  doc.programs = [...group((s) => s.programKode)].map(([kode, subs]) => ({ kode, nama: progNames.get(kode) || kode, ...totals(subs) }))
    .sort((a, b) => a.kode.localeCompare(b.kode, 'en', { numeric: true }));

  // program hasil ubah/tambah/hapus di menu DPA (program tanpa sub kegiatan tetap tampil)
  for (const [kode, o] of Object.entries(manual.programs || {})) {
    const idx = doc.programs.findIndex((p: Any) => p.kode === kode);
    if (o.hapus) { if (idx >= 0 && !doc.programs[idx].jumlahSub) doc.programs.splice(idx, 1); continue; }
    if (idx >= 0) { if (o.nama) doc.programs[idx].nama = o.nama; }
    else doc.programs.push({ kode, nama: o.nama || kode, ...totals([]) });
  }
  doc.programs.sort((a: Any, b: Any) => a.kode.localeCompare(b.kode, 'en', { numeric: true }));

  doc.bidang = [...group((s) => s.bidang)].map(([nama, subs]) => ({ nama, ...totals(subs) }))
    .sort((a, b) => b.pagu - a.pagu);

  const pptkInfo = new Map<string, Any>((base.pptk || []).map((p: Any) => [p.nama, p]));
  doc.pptk = [...group((s) => s.pptk)].map(([nama, subs]) => {
    const t = totals(subs);
    const info = pptkInfo.get(nama);
    const bidangCount = new Map<string, number>();
    for (const s of subs) bidangCount.set(s.bidang, (bidangCount.get(s.bidang) || 0) + s.pagu);
    const bidang = info?.bidang || [...bidangCount].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    return {
      nama, nip: info?.nip || '', bidang, pagu: t.pagu, sd: t.sd, ini: t.ini, lalu: t.lalu, sisa: t.pagu - t.sd,
      jumlahSub: subs.length,
      subKegiatan: subs.map((s) => ({ kode: s.kode, nama: s.nama, pagu: s.pagu, real: s.realSpj })),
      persen: t.persen,
    };
  }).sort((a, b) => b.pagu - a.pagu);
  doc.meta.pptkCount = doc.pptk.length;
  rk.jumlahPptk = doc.pptk.length;
  rk.jumlahBidang = doc.bidang.length;

  // ---------- LRA (per akun 5, kelompok 5.x, jenis 5.x.xx)
  const lraMap = new Map<string, Any>();
  const lraNames = new Map<string, string>((base.lra || []).map((l: Any) => [l.kode, l.nama]));
  for (const s of S) for (const b of s.belanja) {
    const p = b.kode.split('.');
    for (const k of [p[0], p.slice(0, 2).join('.'), p.slice(0, 3).join('.')]) {
      if (!lraMap.has(k)) lraMap.set(k, { kode: k, nama: lraNames.get(k) || LRA_NAMES[k] || jenisOf(b.kode, ref).nama, pagu: 0, real: 0 });
      const e = lraMap.get(k); e.pagu += b.pagu || 0; e.real += b.realSpj || 0;
    }
  }
  doc.lra = [...lraMap.values()].map((e) => ({ ...e, persen: pct(e.real, e.pagu) }))
    .sort((a, b) => a.kode.localeCompare(b.kode, 'en', { numeric: true }));

  // ---------- rekening (gabungan per kode rekening)
  const rekMap = new Map<string, Any>();
  for (const s of S) for (const b of s.belanja) {
    if (!rekMap.has(b.kode)) rekMap.set(b.kode, { kode: b.kode, nama: b.nama, pagu: 0, real: 0 });
    const e = rekMap.get(b.kode); e.pagu += b.pagu || 0; e.real += b.realSpj || 0;
  }
  doc.rekening = [...rekMap.values()].sort((a, b) => b.pagu - a.pagu);

  // ---------- BKU (jalur lama: dokumen dasar + input manual; dilewati bila IBKU aktif)
  if (!(manual.ibku && manual.ibku.lines.length)) {
  const deleted = new Set(manual.bkuDeleted);
  type Row = Any & { _i: number; _d: number };
  let rows: Row[] = [];
  let lastD = 0;
  (base.bku || []).forEach((r: Any, i: number) => {
    const id = r.id || r.noBku;
    const d0 = dateKey(r.tanggal) || lastD;
    lastD = d0;
    if (deleted.has(id)) return;
    const e = manual.bkuEdits[id];
    const row = { ...r, ...(e || {}), id, source: r.source || 'base', _i: i };
    if (e) row.edited = true;
    row._d = e?.tanggal ? dateKey(e.tanggal) || d0 : d0;
    rows.push(row);
  });
  manual.bkuManual.forEach((r, j) => {
    if (deleted.has(r.id)) return;
    rows.push({ ...r, source: 'manual', manual: true, _i: 100000 + j, _d: dateKey(r.tanggal) });
  });
  rows = rows.sort((a, b) => (a._d - b._d) || (a._i - b._i));
  let saldo = Number(doc.bkuSaldoAwal) || 0;
  doc.bku = rows.map(({ _i, _d, ...r }) => {
    void _i; void _d;
    saldo += (Number(r.penerimaan) || 0) - (Number(r.pengeluaran) || 0);
    return { ...r, saldo };
  });
  }
  rk.jumlahBku = doc.bku.length;
  if (!doc.ibku && manual.bkuNextNo) doc.bkuNextNo = Math.max(doc.bkuNextNo || 0, manual.bkuNextNo);

  return doc;
}

// ===== akhir compose.ts =====

// ===== ibku-core (input BKU per baris seperti sheet IBKU Excel; murni, tanpa I/O) =====
// Satu baris IBKU = satu baris BKU (mk 'M' penerimaan, 'K' pengeluaran). Semua laporan di bawah
// dihitung dari baris-baris ini; dokumen dasar hanya dipakai sebagai saldo awal (s.d. bulan sebelum baris pertama).
export interface IbkuLine {
  id: string; noBku: string; tanggal: string; uraian: string; jumlah: number; kategori: string; mk: string;
  kodeDpa: string; kodeBelanja: string; jenisDana: string; pencatat: string;
  spmNo?: string; spmTgl?: string | null; sp2dNo?: string; sp2dTgl?: string | null; noCek?: string; nilaiSp2d?: number;
  nilaiSpjPajak?: number; ntpn?: string; billing?: string; kodeAkun?: string; kodeJenisPajak?: string; dibuat?: string;
  rekanan?: string; npwp?: string; sppdId?: string | null;
}
export interface IbkuOpts { bulan?: string | null; buku?: string | null; opening?: Any | null; extraBulan?: string[] }

export const BP_NAME = 'Bendahara Pengeluaran';
export const JENIS_KEY: Record<string, string> = { LSG: 'lsGaji', LSB: 'lsBarang', 'LSB SKPD': 'lsBarang', 'UP/GU': 'upGu', TU: 'tu' };
export const JENIS_LABEL: Record<string, string> = { lsGaji: 'LS Gaji dan Tunjangan', lsBarang: 'LS Barang dan Jasa', upGu: 'UP/GU', tu: 'TU' };
/** Kategori yang bukan arus kas BKU (perpindahan internal Bank/Tunai/Panjar). Terverifikasi terhadap sheet BKU Excel. */
export const BKU_EXCLUDED = new Set(['Pergeseran Uang diBank', 'Panjar', 'Pengembalian Panjar']);
export const BELANJA_KAT = new Set(['Transaksi Tunai', 'Transaksi Non Tunai', 'Transaksi Belanja']);
export const PAJAK_KAT = new Set(['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh Final', 'Pajak Restoran/Daerah', 'Pajak Hotel/Daerah',
  'Iuran Wajib Pajak (IWP 1%)', 'Iuran Wajib Pajak (IWP 8%)', 'Iuran Jaminan Kesehatan', 'Iuran Jaminan Kecelakaan Kerja',
  'Iuran Jaminan Kematian', 'Tabungan Perumahan', 'Zakat']);
export const IBKU_KATEGORI = ['S P 2 D', 'JASA GIRO', 'Pelimpahan UP/GU', 'Pelimpahan Kas', 'Pergeseran Uang diBank', 'Panjar', 'Pengembalian Panjar',
  'Transaksi Tunai', 'Transaksi Non Tunai', 'Transaksi Belanja', ...PAJAK_KAT];
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const ym = (l: IbkuLine) => String(l.tanggal).slice(0, 7);
const dmy = (iso: string) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const longDate = (iso: string | null | undefined) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]} ${BLN[+m[2] - 1]} ${m[1]}` : ''; };
const num = (v: unknown) => Number(v) || 0;
const sumBy = <T>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + (f(x) || 0), 0);

export const isBelanja = (l: IbkuLine) =>
  l.mk === 'K' && !!l.kodeDpa && !!l.kodeBelanja && (BELANJA_KAT.has(l.kategori) || l.kategori === 'S P 2 D');
export const inBku = (l: IbkuLine) => !BKU_EXCLUDED.has(l.kategori);
const inBook = (l: IbkuLine, buku: string) => buku === 'ALL' || (buku === 'BP' ? l.pencatat === BP_NAME : l.pencatat === buku);
const isPanjarGiven = (l: IbkuLine) => l.kategori === 'Panjar' && l.mk === 'M' && !!l.kodeBelanja; // baris cermin tanpa kode belanja diabaikan

/** Bulan laporan (yyyy-mm): bulan terakhir yang punya baris, atau bulan yang dipilih. */
export function ibkuPeriode(lines: IbkuLine[], pick?: string | null): string {
  const months = [...new Set(lines.map(ym))].sort();
  if (pick && /^\d{4}-\d{2}$/.test(pick)) return pick;
  return months[months.length - 1] || '';
}

function panjarEffect(lines: IbkuLine[]) {
  const out: Record<string, Any> = {};
  const slot = (sub: string, t: string) => ((out[sub] = out[sub] || { gu: { panjar: 0, spj: 0, kembali: 0 }, tu: { panjar: 0, spj: 0, kembali: 0 } })[t]);
  for (const l of lines) {
    if (!l.kodeDpa) continue;
    const t = l.jenisDana === 'TU' ? 'tu' : l.jenisDana === 'UP/GU' ? 'gu' : '';
    if (!t) continue;
    if (isPanjarGiven(l)) slot(l.kodeDpa, t).panjar += num(l.jumlah);
    else if (l.kategori === 'Transaksi Belanja' && l.mk === 'K') slot(l.kodeDpa, t).spj += num(l.jumlah);
    else if (l.kategori === 'Pengembalian Panjar' && l.mk === 'K') slot(l.kodeDpa, t).kembali += num(l.jumlah);
  }
  return out;
}

/** Saldo awal panjar ("Kunci saldo awal"): salinan panjar dokumen dasar. Dokumen dasar menyimpan saldo SEBELUM bulan IBKU pertama
 *  (terverifikasi: Saldo Panjar UP/GU base = saldo awal Excel; efek baris IBKU ditambahkan di applyIbku). Jangan dikurangi efek IBKU lagi. */
export function computeIbkuOpening(base: Any, _lines: IbkuLine[], _periode: string) {
  const out: Record<string, Any> = {};
  for (const s of Object.keys(base.panjar || {})) {
    out[s] = {};
    for (const t of ['gu', 'tu']) {
      const b = (base.panjar || {})[s]?.[t] || {};
      out[s][t] = { panjar: num(b.panjar), spj: num(b.spj), kembali: num(b.kembali), kasda: num(b.kasda) };
    }
  }
  return out;
}


// ---------- buku per pencatat (BP / BPP): rumus mengikuti sheet "REKAP BUKU" Excel (SUMIFS per Bidang.Ruang)
const REKAP_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh Pasal 4 ( 2 )', 'Iuran Wajib Pajak (IWP 1%)', 'Iuran Wajib Pajak (IWP 4%)', 'Iuran Wajib Pajak (IWP 8%)',
  'Tabungan Perumahan Pegawai', 'Lainnya (Pajak Hotel/Retribusi Daerah)', 'Lainnya (Pajak Restoran/Retribusi Daerah)', 'Lainnya (Pajak Lainnya/Retribusi Daerah)',
  'Iuran Jaminan Kesehatan', 'Iuran Jaminan Kecelakaan Kerja', 'Iuran Jaminan Kematian'];
/** Mutasi satu pencatat pada satu bulan: BKU (masuk/keluar), Kas Tunai, Bank, Panjar UP/GU dan TU. */
export function bookDelta(ls: IbkuLine[]) {
  const S = (p: (l: IbkuLine) => boolean) => sumBy(ls.filter(p), (l) => num(l.jumlah));
  const k = (c: string, m: string, x?: (l: IbkuLine) => boolean) => (l: IbkuLine) => l.kategori === c && l.mk === m && (!x || x(l));
  const sp = (m: string, j: string) => S(k('S P 2 D', m, (l) => l.jenisDana === j));
  const bel = (l: IbkuLine) => !!l.kodeBelanja, dpa = (l: IbkuLine) => !!l.kodeDpa;
  const inCats = ['DANA PUSAT', 'S P 2 D', 'Pelimpahan UP/GU', 'Pelimpahan Kas', 'JASA GIRO', 'Lain-lain', ...REKAP_PAJAK, 'Penerimaan PFK', 'Koreksi Belanja', 'Temuan Pemeriksaan Tahun Lalu'];
  const outCats = ['DANA PUSAT', 'S P 2 D', 'Pelimpahan UP/GU', 'Pelimpahan Kas', 'JASA GIRO', 'Lain-lain', ...REKAP_PAJAK, 'Transaksi Belanja', 'Transaksi Tunai', 'Transaksi Non Tunai',
    'Transaksi KKPD', 'Setoran Kas Daerah', 'Pengeluaran PFK', 'Setoran Kasda Temuan Pemeriksaan'];
  const bku = { in: inCats.reduce((t, c) => t + S(k(c, 'M')), 0), out: outCats.reduce((t, c) => t + S(k(c, 'K')), 0) };
  const pjAll = S(k('Panjar', 'M')), pjBlankBel = S(k('Panjar', 'M', (l) => !bel(l))), pjA = S(k('Panjar', 'M', (l) => !dpa(l) && !bel(l)));
  const kas = {
    in: S(k('Panjar', 'K', (l) => !dpa(l) && !bel(l))) + S(k('Pelimpahan Kas', 'M')) + S(k('Pergeseran Uang diBank', 'M')) + S(k('Penerimaan PFK', 'M')) + S(k('Pengembalian Panjar', 'K'))
      + S(k('Koreksi Belanja', 'M')) + S(k('Temuan Pemeriksaan Tahun Lalu', 'M')),
    out: pjA + pjAll - pjBlankBel + S(k('Pelimpahan Kas', 'K')) + S(k('Transaksi Tunai', 'K')) + S(k('Pergeseran Uang diBank', 'K')) + S(k('Pengeluaran PFK', 'K')) + sp('K', 'LSG'),
    setor: S(k('Setoran Kas Daerah', 'K', (l) => !dpa(l) && !bel(l))) + S(k('Setoran Kasda Temuan Pemeriksaan', 'K')),
  };
  const nt = (j: string) => S(k('Transaksi Non Tunai', 'K', (l) => l.jenisDana === j));
  const bank = {
    in: S(k('DANA PUSAT', 'M')) + sp('M', 'LSG') + sp('M', 'LSB SKPD') + sp('M', 'UP/GU') + sp('M', 'TU') + S(k('Pelimpahan UP/GU', 'M')) + S(k('Pergeseran Uang diBank', 'K')),
    out: S(k('DANA PUSAT', 'K')) + S(k('Pelimpahan UP/GU', 'K')) + S(k('Pergeseran Uang diBank', 'M')) + nt('UP/GU') + S(k('Transaksi KKPD', 'K', (l) => l.jenisDana === 'UP/GU')) + nt('TU') + nt('LSG') + nt('LSB SKPD'),
  };
  const pj = (j: string) => {
    const J = (l: IbkuLine) => l.jenisDana === j;
    return {
      spj: S(k('Transaksi Belanja', 'K', J)) + S(k('Pengembalian Panjar', 'K', J)),
      given: S(k('Panjar', 'M', (l) => J(l) && !dpa(l) && !bel(l))) + S(k('Panjar', 'M', J)) - S(k('Panjar', 'M', (l) => J(l) && !bel(l))),
      setor: S(k('Setoran Kas Daerah', 'K', (l) => J(l) && dpa(l) && bel(l))),
    };
  };
  return { bku, kas, bank, pgu: pj('UP/GU'), ptu: pj('TU') };
}
type BookOpening = { asOf: string; books: Record<string, { kas?: number; bank?: number; pgu?: number; ptu?: number }> };
/** Saldo awal bulan (lalu), mutasi bulan ini dan saldo akhir tiap pencatat. Saldo awal tersimpan di dokumen dasar (openingBooks) = saldo awal bulan asOf. */
export function bookLedgers(lines: IbkuLine[], opening: BookOpening | null | undefined, periode: string) {
  const asOf = opening?.asOf || periode;
  const key = (n: string) => String(n || '').trim().toLowerCase();
  const names = new Map<string, string>();
  for (const n of Object.keys(opening?.books || {})) names.set(key(n), n);
  for (const l of lines) if (!names.has(key(l.pencatat))) names.set(key(l.pencatat), l.pencatat);
  const cash = lines.filter((l) => num(l.jumlah) > 0);
  const eff = (d: ReturnType<typeof bookDelta>) => ({ kas: d.kas.in - d.kas.out - d.kas.setor, bank: d.bank.in - d.bank.out, pgu: d.pgu.given - d.pgu.spj - d.pgu.setor, ptu: d.ptu.given - d.ptu.spj - d.ptu.setor });
  const out: Record<string, Any> = {};
  for (const [k, name] of names) {
    const mine = cash.filter((l) => key(l.pencatat) === k);
    const o = (Object.entries(opening?.books || {}).find(([n]) => key(n) === k)?.[1] || {}) as Any;
    const lalu = { kas: num(o.kas), bank: num(o.bank), pgu: num(o.pgu), ptu: num(o.ptu) };
    if (periode >= asOf) {
      for (const m of [...new Set(mine.map(ym))].filter((m) => m >= asOf && m < periode)) { const e = eff(bookDelta(mine.filter((l) => ym(l) === m))); for (const f of ['kas', 'bank', 'pgu', 'ptu'] as const) lalu[f] += e[f]; }
    } else {
      for (const m of [...new Set(mine.map(ym))].filter((m) => m >= periode && m < asOf)) { const e = eff(bookDelta(mine.filter((l) => ym(l) === m))); for (const f of ['kas', 'bank', 'pgu', 'ptu'] as const) lalu[f] -= e[f]; }
    }
    const d = bookDelta(mine.filter((l) => ym(l) === periode));
    out[name] = {
      bku: d.bku,
      kas: { lalu: lalu.kas, in: d.kas.in, out: d.kas.out, setor: d.kas.setor, saldo: lalu.kas + d.kas.in - d.kas.out - d.kas.setor },
      bank: { lalu: lalu.bank, in: d.bank.in, out: d.bank.out, saldo: lalu.bank + d.bank.in - d.bank.out },
      pgu: { lalu: lalu.pgu, spj: d.pgu.spj, given: d.pgu.given, setor: d.pgu.setor, saldo: lalu.pgu + d.pgu.given - d.pgu.spj - d.pgu.setor },
      ptu: { lalu: lalu.ptu, spj: d.ptu.spj, given: d.ptu.given, setor: d.ptu.setor, saldo: lalu.ptu + d.ptu.given - d.ptu.spj - d.ptu.setor },
    };
  }
  return out;
}


/** Mutasi satu baris untuk buku pembantu: Kas Tunai, Bank, Panjar (penerimaan = SPJ/pengembalian/setor, pengeluaran = panjar diberikan) dan Pajak. */
export function ledgerLine(l: IbkuLine) {
  const d = bookDelta([l]);
  const j = num(l.jumlah);
  const jg = l.kategori === 'JASA GIRO';
  const pk = PAJAK_KAT.has(l.kategori);
  return {
    kas: { in: d.kas.in, out: d.kas.out + d.kas.setor },
    bank: { in: d.bank.in + (jg && l.mk === 'M' ? j : 0), out: d.bank.out + (jg && l.mk === 'K' ? j : 0) },
    panjar: { in: d.pgu.spj + d.ptu.spj + d.pgu.setor + d.ptu.setor, out: d.pgu.given + d.ptu.given },
    pajak: { in: pk && l.mk === 'M' ? j : 0, out: pk && l.mk === 'K' ? j : 0 },
  };
}
const LED_KINDS = ['kas', 'bank', 'panjar', 'pajak'] as const;
/** Buku pembantu (Kas, Bank, Panjar, Pajak) buku terpilih: baris bulan ini, jumlah bulan lalu kumulatif, dan ringkasan BPP. */
export function ledgerBooks(lines: IbkuLine[], base: Any, periode: string, buku: string, BKS: Record<string, Any>) {
  const bpView = buku === 'BP' || buku === 'ALL';
  const cash = lines.filter((l) => num(l.jumlah) > 0);
  const sorter = (a: IbkuLine, b: IbkuLine) => a.tanggal.localeCompare(b.tanggal) || a.noBku.localeCompare(b.noBku, 'en', { numeric: true });
  const scope = (l: IbkuLine, kind: string) => (kind === 'pajak' && bpView ? true : inBook(l, buku));
  const op = base.openingBp || {};
  const asOf = base.openingBooks?.asOf || periode;
  const out: Any = {};
  for (const kind of LED_KINDS) {
    const rows = cash.filter((l) => ym(l) === periode && scope(l, kind)).sort(sorter).map((l) => ({ l, v: ledgerLine(l)[kind] })).filter((x) => x.v.in || x.v.out)
      .map(({ l, v }) => ({ noBku: l.noBku, tanggal: dmy(l.tanggal), uraian: l.uraian, kl: [l.kodeDpa, l.kodeBelanja].filter(Boolean), in: v.in, out: v.out }));
    const ini = { in: sumBy(rows, (r) => r.in), out: sumBy(rows, (r) => r.out) };
    // kumulatif sebelum bulan ini (BP: nilai awal dari Excel + mutasi bulan-bulan sesudahnya; BPP: saldo awal buku)
    let laluIn = 0, laluOut = 0;
    if (bpView) {
      const o = op[kind] || [0, 0];
      laluIn = num(o[0]); laluOut = num(o[1]);
      const between = cash.filter((l) => scope(l, kind) && (periode >= asOf ? ym(l) >= asOf && ym(l) < periode : ym(l) >= periode && ym(l) < asOf));
      const f = periode >= asOf ? 1 : -1;
      for (const l of between) { const v = ledgerLine(l)[kind]; laluIn += f * v.in; laluOut += f * v.out; }
    } else {
      const mine = Object.keys(BKS).find((n) => n.trim().toLowerCase() === buku.trim().toLowerCase());
      const b = mine ? BKS[mine] : null;
      if (b) {
        if (kind === 'kas') laluIn = b.kas.lalu; else if (kind === 'bank') laluIn = b.bank.lalu;
        else if (kind === 'panjar') laluOut = b.pgu.lalu + b.ptu.lalu;
      }
    }
    const e: Any = { rows, ini, laluIn, laluOut };
    if (bpView && kind !== 'pajak') {
      // BPP (jumlah semua bidang): rumus sheet "BP KAS/BP Bank/BP PANJAR" kolom BPP
      const names = Object.keys(BKS).filter((n) => n.trim().toLowerCase() !== BP_NAME.toLowerCase());
      const sm = (f: (b: Any) => number) => sumBy(names, (n) => f(BKS[n]));
      if (kind === 'kas') { e.bpp = { in: sm((b) => b.kas.lalu + b.kas.in), out: sm((b) => b.kas.out + b.kas.setor) }; }
      else if (kind === 'bank') { e.bpp = { in: sm((b) => b.bank.lalu + b.bank.in), out: sm((b) => b.bank.out) }; }
      else { e.bpp = { in: -sm((b) => b.pgu.lalu + b.ptu.lalu + b.pgu.given + b.ptu.given), out: -sm((b) => b.pgu.spj + b.ptu.spj + b.pgu.setor + b.ptu.setor) }; }
    }
    out[kind] = e;
  }
  return out;
}


/** Blok Penerimaan/Pengeluaran SPJ Administratif: per baris × [LS Gaji, LS Barang/Jasa, UP/GU, TU]; lalu = saldo awal (Excel) + bulan-bulan sebelumnya. */
const DTH_KAT: Record<string, string> = { 'PPh 21': '411121', 'PPh 22': '411122', 'PPh 23': '411124', PPN: '411211', 'PPh Final': '411128' };
const ADM_KAT: Record<string, string> = { spd: 'S P 2 D', pelUpgu: 'Pelimpahan UP/GU', pelKas: 'Pelimpahan Kas', ppn: 'PPN', pph21: 'PPh 21', pph22: 'PPh 22', pph23: 'PPh 23', pph4: 'PPh Final',
  iwp1: 'Iuran Wajib Pajak (IWP 1%)', iwp8: 'Iuran Wajib Pajak (IWP 8%)', zakat: 'Zakat', pRest: 'Pajak Restoran/Daerah', pHotel: 'Pajak Hotel/Daerah', jg: 'JASA GIRO', tapera: 'Tabungan Perumahan' };
const ADM_COL: Record<string, number> = { LSG: 0, LSB: 1, 'LSB SKPD': 1, 'UP/GU': 2, TU: 3 };
export function admBlock(lines: IbkuLine[], base: Any, periode: string, buku: string) {
  const op = base.admLalu || { asOf: periode, m: {}, k: {} };
  const bpView = buku === 'BP' || buku === 'ALL';
  const scoped = lines.filter((l) => num(l.jumlah) > 0 && (bpView || inBook(l, buku)));
  const asOf = op.asOf || periode;
  const calc = (side: 'm' | 'k', key: string) => {
    const pred = (l: IbkuLine) => {
      if (l.mk !== (side === 'm' ? 'M' : 'K')) return false;
      if (key === 'spj') return isBelanja(l);
      return ADM_KAT[key] ? l.kategori === ADM_KAT[key] : false;
    };
    const sum = (f: (l: IbkuLine) => boolean) => { const a = [0, 0, 0, 0]; for (const l of scoped) { const c = ADM_COL[l.jenisDana]; if (c != null && pred(l) && f(l)) a[c] += num(l.jumlah); } return a; };
    const ini = sum((l) => ym(l) === periode);
    const lalu = bpView ? ((op[side] || {})[key] || [0, 0, 0, 0]).map(num) : [0, 0, 0, 0];
    if (bpView) {
      const f = periode >= asOf ? 1 : -1;
      const mid = sum((l) => (periode >= asOf ? ym(l) >= asOf && ym(l) < periode : ym(l) >= periode && ym(l) < asOf));
      for (let i = 0; i < 4; i++) lalu[i] += f * mid[i];
    }
    return { lalu, ini };
  };
  const keys = ['spd', 'pelUpgu', 'pelKas', 'temuan', 'ppn', 'pph21', 'pph22', 'pph23', 'pph4', 'lain', 'iwp1', 'iwp4', 'iwp8', 'zakat', 'pRest', 'pHotel', 'pLain', 'jg', 'tapera'];
  const out: Any = { m: {}, k: {} };
  for (const k of keys) out.m[k] = calc('m', k);
  for (const k of ['spj', ...keys.filter((x) => x !== 'spd'), 'setor']) out.k[k] = calc('k', k);
  return out;
}

/** Terapkan baris IBKU ke dokumen (hasil structuredClone dokumen dasar). Mengembalikan ringkasan peringatan. */
export function applyIbku(doc: Any, base: Any, lines: IbkuLine[], opts: IbkuOpts = {}) {
  const periode = ibkuPeriode(lines, opts.bulan);
  const buku = opts.buku || 'BP';
  const upto = lines.filter((l) => ym(l) <= periode);
  const warnings: string[] = [];
  const unmapped: Any[] = [];

  // ---------- realisasi belanja per rekening (semua pencatat: BP + BPP)
  const real = new Map<string, IbkuLine[]>();
  for (const l of upto.filter(isBelanja)) {
    const k = `${l.kodeDpa}|${l.kodeBelanja}`;
    (real.get(k) || real.set(k, []).get(k)!).push(l);
  }
  const used = new Set<string>();
  for (const s of doc.subkegiatan) {
    for (const b of s.belanja) {
      const k = `${s.kode}|${b.kode}`;
      const ls = real.get(k) || [];
      used.add(k);
      const jenisSum = (arr: IbkuLine[]) => {
        const o: Any = { lsGaji: 0, lsBarang: 0, upGu: 0, tu: 0 };
        for (const l of arr) { const j = JENIS_KEY[l.jenisDana]; if (j) o[j] += num(l.jumlah); else o.lsBarang += num(l.jumlah); }
        return o;
      };
      const mid = ls.filter((l) => ym(l) < periode), ini = ls.filter((l) => ym(l) === periode);
      const oldSplit = b.split || { lalu: { lsGaji: 0, lsBarang: 0, upGu: 0, tu: 0 }, ini: {}, sd: {} };
      const lalu0 = num(b.realLalu);
      const mS = jenisSum(mid), iS = jenisSum(ini);
      const lalu = { lsGaji: num(oldSplit.lalu?.lsGaji) + mS.lsGaji, lsBarang: num(oldSplit.lalu?.lsBarang) + mS.lsBarang, upGu: num(oldSplit.lalu?.upGu) + mS.upGu, tu: num(oldSplit.lalu?.tu) + mS.tu };
      b.realLalu = lalu0 + sumBy(mid, (l) => num(l.jumlah));
      b.realIni = sumBy(ini, (l) => num(l.jumlah));
      b.realSpj = b.realLalu + b.realIni;
      b.sisa = num(b.pagu) - b.realSpj;
      b.split = { lalu, ini: iS, sd: { lsGaji: lalu.lsGaji + iS.lsGaji, lsBarang: lalu.lsBarang + iS.lsBarang, upGu: lalu.upGu + iS.upGu, tu: lalu.tu + iS.tu } };
    }
  }
  for (const [k, ls] of real) if (!used.has(k)) unmapped.push({ kode: k.replace('|', ' / '), noBku: ls.map((l) => l.noBku), jumlah: sumBy(ls, (l) => num(l.jumlah)) });
  if (unmapped.length) warnings.push(`${unmapped.length} kombinasi Kode DPA / Kode Belanja tidak ada di DPA sehingga tidak masuk realisasi.`);
  const noJenis = upto.filter((l) => isBelanja(l) && !JENIS_KEY[l.jenisDana]);
  if (noJenis.length) warnings.push(`${noJenis.length} baris belanja tanpa jenis dana (LS/UP/GU/TU) dihitung sebagai LS Barang dan Jasa.`);

  // ---------- panjar per sub kegiatan
  const eff = panjarEffect(upto);
  const opening = opts.opening || null;
  doc.panjar = {};
  for (const s of doc.subkegiatan) {
    const row: Any = {};
    for (const t of ['gu', 'tu']) {
      const o = opening ? opening[s.kode]?.[t] || {} : (base.panjar || {})[s.kode]?.[t] || {};
      const e = eff[s.kode]?.[t] || { panjar: 0, spj: 0, kembali: 0 };
      const p = { panjar: num(o.panjar) + e.panjar, spj: num(o.spj) + e.spj, kembali: num(o.kembali) + e.kembali, kasda: num(o.kasda), sisa: 0 };
      p.sisa = p.panjar - p.spj - p.kembali - p.kasda;
      row[t] = p;
    }
    doc.panjar[s.kode] = row;
    s.panjarGu = row.gu.sisa; s.panjarTu = row.tu.sisa;
  }

  // ---------- agregat sub kegiatan dari rekening
  for (const s of doc.subkegiatan) {
    s.realLalu = sumBy(s.belanja, (b: Any) => num(b.realLalu));
    s.realIni = sumBy(s.belanja, (b: Any) => num(b.realIni));
    s.realSpj = sumBy(s.belanja, (b: Any) => num(b.realSpj));
    s.jenis = {};
    for (const j of ['lsGaji', 'lsBarang', 'upGu', 'tu']) {
      const f = (w: string) => sumBy(s.belanja, (b: Any) => num(b.split?.[w]?.[j]));
      s.jenis[j] = { lalu: f('lalu'), ini: f('ini'), sd: f('sd') };
    }
  }
  doc.jenisBelanja = ['lsGaji', 'lsBarang', 'upGu', 'tu'].map((j) => ({
    nama: JENIS_LABEL[j],
    lalu: sumBy(doc.subkegiatan, (s: Any) => s.jenis[j].lalu), ini: sumBy(doc.subkegiatan, (s: Any) => s.jenis[j].ini), sd: sumBy(doc.subkegiatan, (s: Any) => s.jenis[j].sd),
  }));

  // ---------- BKU buku terpilih (BP / BPP / Gabungan): arus kas Bank + Tunai
  const bookLines = lines.filter((l) => inBook(l, buku) && inBku(l) && num(l.jumlah) > 0).sort((a, b) => (a.tanggal.localeCompare(b.tanggal)) || a.noBku.localeCompare(b.noBku, 'en', { numeric: true }));
  const saldoAwal0 = buku === 'BP' || buku === 'ALL' ? num(base.bkuSaldoAwal) : 0;
  let saldo = saldoAwal0 + sumBy(bookLines.filter((l) => ym(l) < periode), (l) => (l.mk === 'M' ? 1 : -1) * num(l.jumlah));
  doc.bkuSaldoAwal = saldo;
  doc.bku = bookLines.filter((l) => ym(l) === periode).map((l) => {
    saldo += (l.mk === 'M' ? 1 : -1) * num(l.jumlah);
    return {
      id: l.id, noBku: l.noBku, tanggal: dmy(l.tanggal), uraian: l.uraian, source: 'ibku', mk: l.mk, kategori: l.kategori, pencatat: l.pencatat, jd: l.jenisDana || '', bel: isBelanja(l),
      kode: isBelanja(l) ? `${l.kodeDpa} ${l.kodeBelanja}` : [l.kategori, l.jenisDana, l.kodeDpa].filter(Boolean).join(' '),
      kl: isBelanja(l) ? [l.kodeDpa, l.kodeBelanja] : [l.kategori, l.jenisDana, l.kodeDpa].filter(Boolean),
      penerimaan: l.mk === 'M' ? num(l.jumlah) : 0, pengeluaran: l.mk === 'K' ? num(l.jumlah) : 0, saldo,
    };
  });

  // ---------- register SPM / SP2D (periode)
  doc.spm = upto.filter((l) => ym(l) === periode && l.kategori === 'S P 2 D' && l.mk === 'M').map((l) => ({
    tglSpm: longDate(l.spmTgl), noSpm: l.spmNo || '', tglSp2d: longDate(l.sp2dTgl), noSp2d: l.sp2dNo || '',
    noBku: l.noBku, bidang: l.pencatat, spmD: dmy(l.spmTgl), sp2dD: dmy(l.sp2dTgl),
    jenis: l.jenisDana, uraian: l.uraian, jumlah: num(l.nilaiSp2d) || num(l.jumlah),
  })).sort((a, b) => a.noSp2d.localeCompare(b.noSp2d, 'en', { numeric: true }));

  // ---------- resume (gabungan semua pencatat) = Saldo menurut BKU + rincian
  const cash = upto.filter((l) => inBku(l) && num(l.jumlah) > 0);
  const baseRes = base.resume || {};
  const agg = (label: string, f: (l: IbkuLine) => number) => {
    const lalu = num(baseRes[label]?.lalu) + sumBy(cash.filter((l) => ym(l) < periode), f);
    const ini = sumBy(cash.filter((l) => ym(l) === periode), f);
    return { lalu, ini, sd: lalu + ini };
  };
  const M = (pred: (l: IbkuLine) => boolean) => (l: IbkuLine) => (l.mk === 'M' && pred(l) ? num(l.jumlah) : 0);
  const K = (pred: (l: IbkuLine) => boolean) => (l: IbkuLine) => (l.mk === 'K' && pred(l) ? num(l.jumlah) : 0);
  const res: Any = {};
  res.Penerimaan = agg('Penerimaan', M(() => true));
  res.Pengeluaran = agg('Pengeluaran', K(() => true));
  res.Saldo = { lalu: res.Penerimaan.lalu - res.Pengeluaran.lalu, ini: res.Penerimaan.ini - res.Pengeluaran.ini, sd: res.Penerimaan.sd - res.Pengeluaran.sd };
  const all = upto.filter((l) => num(l.jumlah) > 0);
  const led = (label: string, f: (l: IbkuLine) => number) => {
    const lalu = num(baseRes[label]?.lalu) + sumBy(all.filter((l) => ym(l) < periode), f);
    const ini = sumBy(all.filter((l) => ym(l) === periode), f);
    return { lalu, ini, sd: lalu + ini };
  };
  const sg = (l: IbkuLine) => (l.mk === 'M' ? 1 : -1) * num(l.jumlah);
  res['Saldo Kas Tunai'] = led('Saldo Kas Tunai', (l) => (l.kategori === 'Pergeseran Uang diBank' ? num(l.jumlah) : l.kategori === 'Transaksi Tunai' ? -num(l.jumlah) : l.kategori === 'Panjar' && isPanjarGiven(l) ? -num(l.jumlah) : l.kategori === 'Pengembalian Panjar' ? num(l.jumlah) : 0));
  const BANK_SG = new Set(['S P 2 D', 'JASA GIRO', 'Transaksi Non Tunai', 'Pelimpahan UP/GU', ...PAJAK_KAT]);
  res['Saldo Simpanan Bank'] = led('Saldo Simpanan Bank', (l) => (BANK_SG.has(l.kategori) ? sg(l) : l.kategori === 'Pergeseran Uang diBank' ? -num(l.jumlah) : 0));
  const pj = (t: string) => (l: IbkuLine) => (l.jenisDana === t ? (isPanjarGiven(l) ? num(l.jumlah) : (l.kategori === 'Transaksi Belanja' || l.kategori === 'Pengembalian Panjar') && l.mk === 'K' ? -num(l.jumlah) : 0) : 0);
  res['Saldo Panjar UP/GU'] = led('Saldo Panjar UP/GU', pj('UP/GU'));
  res['Saldo Panjar TU'] = led('Saldo Panjar TU', pj('TU'));
  res['Saldo Panjar'] = { lalu: res['Saldo Panjar UP/GU'].lalu + res['Saldo Panjar TU'].lalu, ini: res['Saldo Panjar UP/GU'].ini + res['Saldo Panjar TU'].ini, sd: res['Saldo Panjar UP/GU'].sd + res['Saldo Panjar TU'].sd };
  res['Saldo Pajak'] = led('Saldo Pajak', (l) => (PAJAK_KAT.has(l.kategori) ? sg(l) : 0));
  const kasBank = ['Saldo Kas Tunai', 'Saldo Simpanan Bank', 'Saldo Panjar', 'Saldo Pajak'].reduce((s, k) => s + res[k].sd, 0);
  if (Math.abs(kasBank - res.Saldo.sd) > 1) warnings.push(`Komponen saldo (Tunai+Bank+Panjar+Pajak = ${Math.round(kasBank)}) berbeda dari Saldo menurut BKU (${Math.round(res.Saldo.sd)}). Periksa kategori/jenis dana baris IBKU.`);
  const sp2d = (label: string, p: (l: IbkuLine) => boolean) => agg(label, M((l) => l.kategori === 'S P 2 D' && p(l)));
  res['SP2D'] = agg('S P 2 D', M((l) => l.kategori === 'S P 2 D'));
  res['SP2D Gaji dan Tunjangan'] = sp2d('SP2D Gaji dan Tunjangan', (l) => l.jenisDana === 'LSG');
  res['SP2D UP/GU'] = sp2d('SP2D UP/GU', (l) => l.jenisDana === 'UP/GU');
  res['SP2D TU'] = sp2d('SP2D TU', (l) => l.jenisDana === 'TU');
  res['SP2D Barang Jasa'] = sp2d('SP2D Barang Jasa', (l) => l.jenisDana === 'LSB' || l.jenisDana === 'LSB SKPD');
  res['Pelimpahan UP/GU (Giro Bank)'] = agg('Pelimpahan UP/GU (Giro Bank)', M((l) => l.kategori === 'Pelimpahan UP/GU'));
  res['Jasa Giro'] = agg('JASA GIRO', M((l) => l.kategori === 'JASA GIRO'));
  res['Pajak dipungut'] = agg('Pajak', M((l) => PAJAK_KAT.has(l.kategori)));
  for (const k of ['PPN', 'PPh 21', 'PPh 22', 'PPh 23']) res[`Pajak ${k}`] = agg(k, M((l) => l.kategori === k));
  doc.resume = res;


  // ---------- laporan BP/BPP (format baku): buku per pencatat, total gabungan, rincian sisa kas
  {
    const BKS = bookLedgers(lines, base.openingBooks, periode);
    const isBp = (n: string) => n.trim().toLowerCase() === BP_NAME.toLowerCase();
    const bpN = Object.keys(BKS).find(isBp);
    const bppN = Object.keys(BKS).filter((n) => !isBp(n));
    const sumL = (names: string[], f: (b: Any) => number) => sumBy(names, (n) => f(BKS[n]));
    const abs = Math.abs;
    const bpSet = bpN ? [bpN] : [];
    if (buku !== 'BP' && buku !== 'ALL') {
      // BPP: saldo awal buku = saldo awal Kas + Bank + Panjar milik pencatat itu
      const mine = Object.keys(BKS).find((n) => n.trim().toLowerCase() === buku.trim().toLowerCase());
      if (mine) { const b = BKS[mine]; doc.bukuSaldo = { saldo: b.kas.saldo + b.bank.saldo + b.pgu.saldo + b.ptu.saldo, panjar: Math.abs(b.pgu.saldo + b.ptu.saldo), kas: b.kas.saldo, bank: b.bank.saldo }; let sd = b.kas.lalu + b.bank.lalu + b.pgu.lalu + b.ptu.lalu; doc.bkuSaldoAwal = sd; for (const r of doc.bku) { sd += r.penerimaan - r.pengeluaran; r.saldo = sd; } }
    }
    doc.lap = {
      periode, buku, books: BKS, pejabat: base.pejabat || [], led: ledgerBooks(lines, base, periode, buku, BKS), adm: admBlock(lines, base, periode, buku),
      bel: lines.filter((l) => ym(l) === periode && isBelanja(l) && num(l.jumlah) > 0 && (buku === 'BP' || buku === 'ALL' || inBook(l, buku)))
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.noBku.localeCompare(b.noBku, 'en', { numeric: true }))
        .map((l) => ({ noBku: l.noBku, tanggal: dmy(l.tanggal), uraian: l.uraian, jd: l.jenisDana || '', kl: [l.kodeDpa, l.kodeBelanja], jumlah: num(l.jumlah), pencatat: l.pencatat })),
      dth: ((): Any[] => {
        // nilai SPM/SP2D: pakai nilai pada baris pajak; bila kosong, ambil dari baris lain dengan No. SP2D/SPM yang sama
        const bySp2d = new Map<string, number>(), bySpm = new Map<string, number>();
        for (const l of lines) { const v = num(l.nilaiSp2d); if (v > 0) { if (l.sp2dNo && !bySp2d.has(l.sp2dNo)) bySp2d.set(l.sp2dNo, v); if (l.spmNo && !bySpm.has(l.spmNo)) bySpm.set(l.spmNo, v); } }
        const nv = (l: Any) => num(l.nilaiSp2d) || bySp2d.get(l.sp2dNo || '') || bySpm.get(l.spmNo || '') || 0;
        return lines.filter((l) => ym(l) === periode && l.mk === 'K' && DTH_KAT[l.kategori] && num(l.jumlah) > 0 && (buku === 'BP' || buku === 'ALL' || inBook(l, buku)))
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.noBku.localeCompare(b.noBku, 'en', { numeric: true }))
        .map((l) => ({ noBku: l.noBku, spmNo: l.spmNo || '', nilaiSpm: nv(l), nilaiSp2d: nv(l), sp2dNo: l.sp2dNo || '', uraian: l.uraian, kodeAkun: l.kodeJenisPajak || DTH_KAT[l.kategori], jenis: l.kategori, jumlah: num(l.jumlah), tgl: dmy(l.tanggal), nilaiPek: num(l.nilaiSpjPajak), npwp: l.npwp || '', rekanan: l.rekanan || '', ntpn: l.ntpn || '', billing: l.billing || '', bidang: l.pencatat }));
      })(),
      lalu: base.rekapLalu || {},
      pjr: (() => {
        // register panjar per rekening: saldo awal (base.panjarRek) + mutasi IBKU; [panjar, di-SPJ-kan, pengembalian, setoran kasda]
        const o: Any = {};
        const ens = (k: string) => (o[k] = o[k] || { gu: { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] }, tu: { lalu: [0, 0, 0, 0], ini: [0, 0, 0, 0] } });
        for (const [k, v] of Object.entries((base.panjarRek || {}) as Any)) for (const t of ['gu', 'tu']) if ((v as Any)[t]) ens(k)[t].lalu = (v as Any)[t].map(num);
        for (const l of upto) {
          if (!l.kodeDpa) continue;
          const t = l.jenisDana === 'TU' ? 'tu' : l.jenisDana === 'UP/GU' ? 'gu' : '';
          if (!t) continue;
          const i = isPanjarGiven(l) ? 0 : l.kategori === 'Transaksi Belanja' && l.mk === 'K' ? 1 : l.kategori === 'Pengembalian Panjar' && l.mk === 'K' ? 2 : -1;
          if (i < 0) continue;
          ens(`${l.kodeDpa} ${l.kodeBelanja || ''}`)[t][ym(l) < periode ? 'lalu' : 'ini'][i] += num(l.jumlah);
        }
        return o;
      })(),
      rth: (() => {
        const o: Any = {};
        const g = (n: string) => (o[n] = o[n] || { spmN: 0, spmV: 0, pajak: 0 });
        for (const l of lines) {
          if (ym(l) !== periode) continue;
          if (l.mk === 'M' && l.kategori === 'S P 2 D' && ['LSG', 'UP/GU', 'TU'].includes(l.jenisDana)) { const r = g(l.pencatat); r.spmN++; r.spmV += num(l.jumlah); }
          else if (l.mk === 'K' && DTH_KAT[l.kategori]) g(l.pencatat).pajak += num(l.jumlah);
        }
        return o;
      })(),
      bku: {
        laluM: res.Penerimaan.lalu, laluK: res.Pengeluaran.lalu,
        iniBpM: sumBy(doc.bku, (r: Any) => r.penerimaan), iniBpK: sumBy(doc.bku, (r: Any) => r.pengeluaran),
        iniBppM: sumL(bppN, (b) => b.bku.in), iniBppK: sumL(bppN, (b) => b.bku.out),
      },
      sisa: {
        kasBp: sumL(bpSet, (b) => b.kas.saldo), kasBpp: sumL(bppN, (b) => b.kas.saldo),
        bankBp: sumL(bpSet, (b) => b.bank.saldo), bankBpp: sumL(bppN, (b) => b.bank.saldo),
        panjarBp: abs(sumL(bpSet, (b) => b.pgu.saldo + b.ptu.saldo)), panjarBpp: abs(sumL(bppN, (b) => b.pgu.saldo + b.ptu.saldo)),
        pajak: res['Saldo Pajak'].sd,
      },
    };
  }

  // ---------- meta
  const [yy, mm] = periode.split('-').map(Number);
  doc.meta = doc.meta || {};
  doc.meta.periode = `${BLN[mm - 1]} ${yy}`;
  doc.meta.bulan = mm;
  doc.meta.tanggalLaporan = `${new Date(yy, mm, 0).getDate()} ${BLN[mm - 1]} ${yy}`;
  doc.ibku = { aktif: true, periode, buku, jumlahBaris: lines.length, bulan: [...new Set([...lines.map(ym), ...(opts.extraBulan || [])])].sort(), pencatat: [...new Set(lines.map((l) => l.pencatat))].sort(), peringatan: warnings, tidakTerpetakan: unmapped };
  return doc;
}
// ===== akhir ibku-core =====


const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS')
  || 'https://ekeuangan.dlhbengkalis.id,http://127.0.0.1:4120,http://localhost:4120,http://127.0.0.1:4173,http://localhost:4173')
  .split(',').map((s) => s.trim()).filter(Boolean);
const SESSION_HOURS = 24 * 365; // sesi bertahan 1 tahun; berakhir hanya lewat menu Keluar
const WRITE_ROLES = ['admin', 'bendahara', 'bpp'];
/** BPP hanya boleh mengelola buku bidangnya sendiri (users.bagian = nama pencatat/bagian pada master BP/BPP). */
const bppBagian = (u: Any): string | null => {
  if (u.role !== 'bpp') return null;
  const b = String(u.bagian || '').trim();
  if (!b) throw new HttpError(403, 'Akun BPP belum dikaitkan dengan bidang. Hubungi administrator.');
  return b;
};
/** PPTK hanya melihat sub kegiatannya: users.bagian = nama PPTK pada master PPTK. Mengembalikan kode sub kegiatan miliknya (null = tanpa batas). */
const normNm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
async function pptkScope(u: Any): Promise<Set<string> | null> {
  if (u.role !== 'pptk') return null;
  const nm = normNm(u.bagian);
  if (!nm) throw new HttpError(403, 'Akun PPTK belum dikaitkan dengan nama PPTK. Hubungi administrator.');
  const d = await buildDoc();
  return new Set((d.subkegiatan || []).filter((s: Any) => normNm(s.pptk) === nm).map((s: Any) => String(s.kode)));
}
/** Lingkup RFK: PPTK = sub kegiatan miliknya; BPP = sub kegiatan pada bidangnya (users.bagian = nama bidang). Null = tanpa batas. */
async function rfkScope(u: Any): Promise<Set<string> | null> {
  if (u.role === 'pptk') return await pptkScope(u);
  if (u.role !== 'bpp') return null;
  const b = normNm(bppBagian(u));
  const d = await buildDoc();
  return new Set((d.subkegiatan || []).filter((s: Any) => normNm(s.bidang) === b).map((s: Any) => String(s.kode)));
}
/** Saring dokumen /api/app untuk PPTK: hanya sub kegiatan miliknya; agregat dihitung ulang, data kas/BKU gabungan dikosongkan. */
function scopeDocPptk(d: Any, sc: Set<string>, keepKas = false): Any {
  const subs = (d.subkegiatan || []).filter((s: Any) => sc.has(String(s.kode)));
  d.subkegiatan = subs;
  const sm = (f: (s: Any) => number) => subs.reduce((a: number, s: Any) => a + (f(s) || 0), 0);
  const pg = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);
  const tot = (xs: Any[]) => {
    const pagu = xs.reduce((a, s) => a + (s.pagu || 0), 0), sd = xs.reduce((a, s) => a + (s.realSpj || 0), 0);
    const panjar = xs.reduce((a, s) => a + (s.panjarGu || 0) + (s.panjarTu || 0), 0);
    return { pagu, lalu: xs.reduce((a, s) => a + (s.realLalu || 0), 0), ini: xs.reduce((a, s) => a + (s.realIni || 0), 0), sd, panjar, total: sd + panjar, jumlahSub: xs.length, sisa: pagu - sd - panjar, persen: pg(sd, pagu) };
  };
  const rk = d.ringkasan || {};
  rk.pagu = sm((s) => s.pagu); rk.realLalu = sm((s) => s.realLalu); rk.realIni = sm((s) => s.realIni); rk.realSd = sm((s) => s.realSpj);
  rk.panjarGu = sm((s) => s.panjarGu); rk.panjarTu = sm((s) => s.panjarTu);
  rk.totalRealisasi = rk.realSd + rk.panjarGu + rk.panjarTu; rk.sisa = rk.pagu - rk.totalRealisasi;
  rk.jumlahSub = subs.length; rk.jumlahRekening = sm((s) => (s.belanja || []).length);
  rk.persen = pg(rk.realSd, rk.pagu); rk.persenTotal = pg(rk.totalRealisasi, rk.pagu);
  d.ringkasan = rk;
  const grp = (key: (s: Any) => string) => { const g = new Map<string, Any[]>(); for (const s of subs) { const k = key(s); (g.get(k) || g.set(k, []).get(k)!).push(s); } return g; };
  d.bidang = [...grp((s) => s.bidang)].map(([nama, xs]) => ({ nama, ...tot(xs) })).sort((a, b) => b.pagu - a.pagu);
  d.programs = (d.programs || []).filter((p: Any) => subs.some((s: Any) => s.programKode === p.kode)).map((p: Any) => ({ ...p, ...tot(subs.filter((s: Any) => s.programKode === p.kode)) }));
  d.pptk = (d.pptk || []).filter((p: Any) => subs.some((s: Any) => s.pptk === p.nama)).map((p: Any) => ({ ...p, ...tot(subs.filter((s: Any) => s.pptk === p.nama)) }));
  if (!keepKas) { d.bku = []; d.spm = []; d.pajak = []; d.lra = []; d.resume = {}; d.lap = undefined; }
  d.rekening = (d.rekening || []).filter((r: Any) => sc.has(String(r.sub || r.subKode || '')));
  return d;
}
const ROLES: Record<string, string> = {
  admin: 'Administrator', bendahara: 'Bendahara Pengeluaran', bpp: 'Bendahara Pengeluaran Pembantu', pptk: 'PPTK', viewer: 'Pimpinan / Viewer',
};
const BKU_PREFIX = 'BKU/DLH-B02';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

// ---------------------------------------------------------------- HTTP util
function cors(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'content-type,x-ekeuangan-session,authorization,apikey,x-client-info',
    'Access-Control-Max-Age': '86400',
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const str = (v: unknown, max = 500) => String(v ?? '').trim().slice(0, max);
/** Nilai rupiah dengan dua digit desimal (pagu, harga satuan). */
const money = (v: unknown) => {
  const n = Math.round(Number(String(v ?? '').replace(/[^\d.-]/g, '')) * 100) / 100;
  return Number.isFinite(n) ? n : 0;
};
const int = (v: unknown) => {
  const n = Math.round(Number(String(v ?? '').replace(/[^\d.-]/g, '')));
  return Number.isFinite(n) ? n : 0;
};

function userJson(u: Any) {
  return {
    id: Number(u.id), nama: u.nama, username: u.username, nip: u.nip || '', jabatan: u.jabatan || '',
    role: u.role, roleLabel: ROLES[u.role] || u.role, bagian: u.bagian || '', opd: u.opd || '', aktif: !!u.aktif,
    dibuat: u.dibuat, terakhirMasuk: u.terakhir_masuk,
    pangkat: u.pangkat || '', email: u.email || '', telepon: u.telepon || '', foto: u.foto || '',
  };
}

// ---------------------------------------------------------------- sesi
async function currentUser(req: Request): Promise<Any> {
  const raw = req.headers.get('x-ekeuangan-session')
    || (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!raw || raw.length < 20) throw new HttpError(401, 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.');
  const rows = await sql`
    select u.* from ekeuangan.sessions s join ekeuangan.users u on u.id = s.user_id
    where s.token_hash = ${sha256(raw)} and s.expires_at > now() and u.aktif`;
  if (!rows.length) throw new HttpError(401, 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.');
  return rows[0];
}
const requireRole = (u: Any, roles: string[]) => {
  if (!roles.includes(u.role)) throw new HttpError(403, 'Akun Anda tidak memiliki hak untuk tindakan ini.');
};

// ---------------------------------------------------------------- dokumen
async function loadManual(ta: number, isBase: boolean): Promise<ManualState> {
  const [subs, reks, bkuM, bkuD, bkuE, st, ovr, rinc, klp, prg] = await Promise.all([
    sql`select * from ekeuangan.dpa_sub where tahun = ${ta} order by kode`,
    sql`select * from ekeuangan.dpa_rek where tahun = ${ta} order by sub_kode, urut`,
    sql`select * from ekeuangan.bku_manual order by urut`,
    sql`select id from ekeuangan.bku_deleted`,
    sql`select * from ekeuangan.bku_edit`,
    sql`select bku_next_no from ekeuangan.settings where id = 1`,
    sql`select * from ekeuangan.dpa_override where tahun = ${ta}`.catch(() => [] as Any[]),
    sql`select * from ekeuangan.dpa_rincian where tahun = ${ta} order by urut`.catch(() => [] as Any[]),
    sql`select * from ekeuangan.dpa_kelompok where tahun = ${ta} order by urut`.catch(() => [] as Any[]),
    sql`select * from ekeuangan.dpa_program where tahun = ${ta}`.catch(() => [] as Any[]),
  ]);
  const programs: Record<string, { nama?: string | null; hapus?: boolean }> = {};
  for (const g of prg as Any[]) programs[g.kode] = { nama: g.nama, hapus: g.dihapus };
  const overrides: NonNullable<ManualState['overrides']> = { sub: {}, rek: {} };
  for (const o of ovr as Any[]) {
    if (o.rek_kode === '') overrides.sub[o.sub_kode] = { nama: o.nama, hapus: o.dihapus, bidang: o.bidang, pptk: o.pptk, programKode: o.program_kode };
    else overrides.rek[`${o.sub_kode}|${o.rek_kode}`] = { nama: o.nama, pagu: o.pagu == null ? null : Number(o.pagu), hapus: o.dihapus };
  }
  const manualSubKodes = new Set(subs.map((s: Any) => s.kode));
  const bkuRow = (r: Any) => ({
    id: r.id, noBku: r.no_bku, tanggal: r.tanggal, uraian: r.uraian, kode: r.kode,
    penerimaan: Number(r.penerimaan), pengeluaran: Number(r.pengeluaran),
  });
  return {
    subs: subs.map((s: Any) => ({
      kode: s.kode, nama: s.nama, programKode: s.program_kode, bidang: s.bidang, pptk: s.pptk,
      rekening: reks.filter((r: Any) => r.sub_kode === s.kode).map((r: Any) => ({ kode: r.kode, nama: r.nama, pagu: Number(r.pagu) })),
    })),
    reks: reks.filter((r: Any) => !manualSubKodes.has(r.sub_kode))
      .map((r: Any) => ({ subKode: r.sub_kode, kode: r.kode, nama: r.nama, pagu: Number(r.pagu) })),
    bkuManual: isBase ? bkuM.map(bkuRow) : [],
    bkuDeleted: isBase ? bkuD.map((r: Any) => r.id) : [],
    bkuEdits: Object.fromEntries(bkuE.map((r: Any) => {
      const { id, ...rest } = bkuRow({ ...r, no_bku: undefined });
      delete (rest as Any).noBku;
      return [id, rest];
    })),
    bkuNextNo: st[0]?.bku_next_no ?? null,
    overrides,
    programs,
    kelompok: (klp as Any[]).map((k) => ({ id: k.id, subKode: k.sub_kode, rekKode: k.rek_kode, nama: k.nama })),
    rincian: (rinc as Any[]).map((r) => ({ id: r.id, kelompokId: r.kelompok_id || null, subKode: r.sub_kode, rekKode: r.rek_kode, uraian: r.uraian, spesifikasi: r.spesifikasi || '', koefisien: Number(r.koefisien), satuan: r.satuan, hargaSatuan: Number(r.harga_satuan) })),
  };
}
async function loadBase(): Promise<Any> {
  const rows = await sql`select doc from ekeuangan.base_doc where id = 1`;
  if (!rows.length) throw new HttpError(503, 'Data anggaran belum dimuat. Jalankan seed-data.sql di SQL Editor Supabase.');
  return rows[0].doc;
}
/** Kerangka dokumen kosong untuk tahun anggaran baru (tanpa sub kegiatan, BKU, dan realisasi). */
function emptyYear(full: Any, ta: number, jenis: string): Any {
  const d = structuredClone(full);
  d.meta = { ...d.meta, tahun: ta, bulan: 12, periode: `Tahun Anggaran ${ta}`, jenisDokumen: `${jenis} TA ${ta}`, sumber: '', tanggalLaporan: '' };
  for (const k of ['subkegiatan', 'programs', 'bku', 'spm', 'lra', 'rekening', 'pajak', 'bidang', 'pptk']) d[k] = [];
  d.panjar = {}; d.resume = {}; d.bkuSaldoAwal = 0; d.bkuNextNo = 1; d.ibku = undefined;
  d.ringkasan = Object.fromEntries(Object.keys(d.ringkasan || {}).map((k) => [k, 0]));
  return d;
}
async function baseFor(q?: URLSearchParams): Promise<{ base: Any; ta: number; baseTa: number; isBase: boolean }> {
  const full = await loadBase();
  const baseTa = Number(full.meta?.tahun) || 2026;
  const ta = Number(q?.get('ta')) || baseTa;
  if (ta === baseTa) return { base: full, ta, baseTa, isBase: true };
  const row = await sql`select jenis from ekeuangan.dpa_tahun where tahun = ${ta}`.catch(() => [] as Any[]);
  if (!row.length) throw new HttpError(404, `Periode tahun anggaran ${ta} belum dibuat.`);
  return { base: emptyYear(full, ta, row[0].jenis), ta, baseTa, isBase: false };
}
const iso = (d: unknown) => (d ? new Date(d as string).toISOString().slice(0, 10) : null);
const lineRow = (r: Any): IbkuLine => ({
  id: r.id, noBku: r.no_bku, tanggal: typeof r.tanggal === 'string' ? r.tanggal.slice(0, 10) : iso(r.tanggal)!, uraian: r.uraian, jumlah: Number(r.jumlah),
  kategori: r.kategori, mk: r.mk, kodeDpa: r.kode_dpa, kodeBelanja: r.kode_belanja, jenisDana: r.jenis_dana, pencatat: r.pencatat,
  spmNo: r.spm_no, spmTgl: iso(r.spm_tgl), sp2dNo: r.sp2d_no, sp2dTgl: iso(r.sp2d_tgl), noCek: r.no_cek, nilaiSp2d: Number(r.nilai_sp2d),
  nilaiSpjPajak: Number(r.nilai_spj_pajak), ntpn: r.ntpn, billing: r.billing, kodeAkun: r.kode_akun, kodeJenisPajak: r.kode_jenis_pajak,
  rekanan: r.rekanan, npwp: r.npwp, sppdId: r.sppd_id, dibuat: r.dibuat ? new Date(r.dibuat).toISOString() : '',
});
async function loadIbku(): Promise<{ lines: IbkuLine[]; opening: Any | null; extra: string[] }> {
  const [rows, st, per] = await Promise.all([
    sql`select * from ekeuangan.bku_line order by tanggal, urut`,
    sql`select ibku_opening from ekeuangan.settings where id = 1`,
    sql`select ym from ekeuangan.ibku_periode order by ym`.catch(() => [] as Any[]),
  ]);
  return { lines: rows.map(lineRow), opening: st[0]?.ibku_opening ?? null, extra: (per as Any[]).map((r) => r.ym as string) };
}
const allBulan = (ib: { lines: IbkuLine[]; extra: string[] }) => [...new Set([...ib.lines.map((l) => String(l.tanggal).slice(0, 7)), ...ib.extra])].sort();

// ---------------------------------------------------------------- pengaturan data (PA/KPA, BP/BPP, PPTK, Bidang)
const BP_BAGIAN = 'Bendahara Pengeluaran';
const nrm = (v: unknown) => String(v ?? '').trim().toLowerCase();
async function loadCfg(): Promise<Any | null> {
  try {
    const r = await sql`select value from ekeuangan.pengaturan where key = 'referensi'`;
    return r[0]?.value || null;
  } catch { return null; }
}
const cleanPj = (x: Any) => ({
  bagian: str(x?.bagian, 200), paNama: str(x?.paNama, 200), paNip: str(x?.paNip, 40), paJab: str(x?.paJab, 100),
  bpNama: str(x?.bpNama, 200), bpNip: str(x?.bpNip, 40), bpJab: str(x?.bpJab, 100), bpSingkat: str(x?.bpSingkat, 40),
});
/** Gabungkan dokumen dasar dengan pengaturan: pejabat, PPTK, serta PA/BP pada meta. */
function withCfg(base: Any, cfg: Any | null): Any {
  if (!cfg) return base;
  const pejabat = Array.isArray(cfg.pejabat) && cfg.pejabat.length ? cfg.pejabat : base.pejabat;
  const pptk = Array.isArray(cfg.pptk) && cfg.pptk.length ? cfg.pptk : base.pptk;
  const bp = (pejabat || []).find((x: Any) => nrm(x.bagian) === nrm(BP_BAGIAN));
  const meta = { ...base.meta };
  if (cfg.pa?.nama) meta.pa = { ...(base.meta?.pa || {}), ...cfg.pa };
  if (bp?.bpNama) meta.bp = { ...(base.meta?.bp || {}), nama: bp.bpNama, nip: bp.bpNip || '', jabatan: bp.bpJab || base.meta?.bp?.jabatan };
  return { ...base, meta, pejabat, pptk };
}
/** Nilai efektif untuk halaman Pengaturan Data dan untuk cetak. */
function refsOf(doc: Any, cfg?: Any | null) {
  // setelah pengaturan disimpan, daftar PPTK (urutan, hapus, tambah) mengikuti pengaturan
  const pptk = cfg?.pptk?.length
    ? cfg.pptk.map((x: Any) => ({ nama: x.nama, asal: x.asal || '', nip: x.nip || '', bidang: x.bidang || '' }))
    : (doc.pptk || []).map((p: Any) => ({ nama: p.nama, asal: p.nama, nip: p.nip || '', bidang: p.bidang || '' }));
  const bidang = [...new Set([...(doc.pejabat || []).map((x: Any) => x.bagian), ...(doc.subkegiatan || []).map((x: Any) => x.bidang)].filter(Boolean))];
  return { pa: doc.meta?.pa || {}, pejabat: doc.pejabat || [], pptk, bidang };
}

// Volume & satuan per rekening belanja (DPA) -> dipakai sebagai volume & satuan rekening pada RFK.
// Disimpan di tabel pengaturan (key dpa_volsat_<TA>) sebagai { "<sub>|<rek>": { vol, sat } }.
const vsKey = (ta: unknown) => `dpa_volsat_${ta}`;
async function saveVs(ta: unknown, sub: string, rek: string, vol: number, sat: string, uid: unknown) {
  const val = { [`${sub}|${rek}`]: { vol: Math.max(0, Number(vol) || 0), sat: String(sat || '') } };
  await sql`insert into ekeuangan.pengaturan (key, value, diubah, diubah_oleh) values (${vsKey(ta)}, ${sql.json(val)}, now(), ${uid as number})
    on conflict (key) do update set value = ekeuangan.pengaturan.value || excluded.value, diubah = now(), diubah_oleh = excluded.diubah_oleh`;
}
async function delVs(ta: unknown, sub: string, rek: string) {
  await sql`update ekeuangan.pengaturan set value = value - ${`${sub}|${rek}`}::text where key = ${vsKey(ta)}`;
}
async function buildDoc(q?: URLSearchParams, withRfk = false) {
  const { base, ta, baseTa, isBase } = await baseFor(q);
  const [manual, ib0] = await Promise.all([loadManual(ta, isBase), loadIbku().catch(() => ({ lines: [] as IbkuLine[], opening: null, extra: [] as string[] }))]);
  const ib = isBase ? ib0 : { lines: ib0.lines.filter((l) => String(l.tanggal).startsWith(String(ta))), opening: null, extra: ib0.extra.filter((e) => e.startsWith(String(ta))) };
  if (ib.lines.length) {
    manual.ibku = { lines: ib.lines, opts: { bulan: q?.get('bulan') || allBulan(ib).pop() || null, buku: q?.get('buku') || 'BP', opening: ib.opening, extraBulan: ib.extra } };
  }
  const cfg = await loadCfg();
  const base2: Any = withCfg(base, cfg);
  // PPTK yang namanya diganti di Pengaturan Data: ganti nama pada sub kegiatan DPA (dasar dan manual)
  const ren = new Map<string, string>((cfg?.pptk || []).filter((x: Any) => x.asal && nrm(x.asal) !== nrm(x.nama)).map((x: Any) => [nrm(x.asal), x.nama]));
  if (ren.size) {
    base2.subkegiatan = (base2.subkegiatan || []).map((x: Any) => ren.has(nrm(x.pptk)) ? { ...x, pptk: ren.get(nrm(x.pptk)) } : x);
    for (const x of manual.subs as Any[]) if (ren.has(nrm(x.pptk))) x.pptk = ren.get(nrm(x.pptk));
  }
  const out = compose(base2, manual);
  out.refs = refsOf(out, cfg);
  {
    const vsRow = await sql`select value from ekeuangan.pengaturan where key = ${vsKey(ta)}`.catch(() => [] as Any[]);
    const vs: Any = vsRow[0]?.value || null;
    if (vs) for (const sb of out.subkegiatan as Any[]) for (const b of sb.belanja as Any[]) { const v = vs[`${sb.kode}|${b.kode}`]; if (v) b.vs = { vol: Number(v.vol) || 0, sat: String(v.sat || '') }; }
    if (withRfk) {
      try {
        const rm = (await sql`select doc from ekeuangan.rfk_master where id = 1`)[0]?.doc;
        const rk = new Map<string, Any>();
        if (rm) for (const it of syncRfkMaster(rm, out).items as Any[]) if (it.lv === 'R') rk.set(`${it.sub}|${it.kode}`, it);
        const seed: Any = {};
        for (const sb of out.subkegiatan as Any[]) for (const b of sb.belanja as Any[]) {
          const r = rk.get(`${sb.kode}|${b.kode}`);
          if (!b.vs && r && !vs) { b.vs = { vol: Number(r.vol) || 0, sat: String(r.sat || '') }; seed[`${sb.kode}|${b.kode}`] = b.vs; }
          b.volDpa = !!b.vs;
          b.volume = b.vs ? b.vs.vol : (Number(r?.vol) || 0);
          b.satuan = b.vs ? b.vs.sat : String(r?.sat || '');
        }
        if (!vs && Object.keys(seed).length) {
          await sql`insert into ekeuangan.pengaturan (key, value, diubah) values (${vsKey(ta)}, ${sql.json(seed)}, now()) on conflict (key) do nothing`;
        }
      } catch (_e) { /* tanpa salinan RFK */ }
    }
  }
  const extra = await sql`select tahun, jenis from ekeuangan.dpa_tahun order by tahun`.catch(() => [] as Any[]);
  out.tahunList = [{ tahun: baseTa, jenis: String((await loadBase()).meta?.jenisDokumen || ''), dasar: true }, ...extra.map((r: Any) => ({ tahun: Number(r.tahun), jenis: r.jenis, dasar: false }))]
    .sort((a, b) => a.tahun - b.tahun);
  out.taAktif = ta;
  return out;
}

// ---------------------------------------------------------------- RFK ⇄ DPA
/* Master RFK mengikuti DPA (dokumen efektif setelah perubahan DPA): daftar sub kegiatan, rekening, nama, pagu, dan PPTK
 * diambil dari DPA; volume/satuan, uraian pekerjaan, PA/KPA, lokasi, dan nama kegiatan diambil dari master RFK (Excel)
 * bila kodenya cocok. Kunci rekening lama dipertahankan agar realisasi yang sudah diinput tetap terbaca. */
const kn = (k: unknown) => String(k ?? '').split('.').map((x) => (/^\d+$/.test(x) ? String(Number(x)) : x.trim())).join('.');
const tn = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
function syncRfkMaster(rfk: Any, doc: Any): Any {
  const items: Any[] = rfk?.items || [];
  const rekBy = new Map<string, Any>(), rekOfSub = new Map<string, Any[]>(), subBy = new Map<string, Any>(), subByName = new Map<string, Any>();
  const kegBy = new Map<string, Any>(), progBy = new Map<string, Any>();
  let P: Any = null, K: Any = null, S: Any = null;
  for (const it of items) {
    if (it.lv === 'P') P = it;
    else if (it.lv === 'K') K = it;
    else if (it.lv === 'S') { S = it; subByName.set(tn(it.nama), it); }
    else if (it.lv === 'R' && S) {
      const seg = String(it.kodePenuh || it.key || '').split('.');
      const sk = kn(seg.slice(0, 6).join('.'));
      rekBy.set(`${sk}|${kn(it.kode)}`, it);
      if (!rekOfSub.has(sk)) rekOfSub.set(sk, []);
      rekOfSub.get(sk)!.push(it);
      if (!subBy.has(sk)) subBy.set(sk, S);
      if (K) kegBy.set(kn(seg.slice(0, 5).join('.')), K);
      if (P) progBy.set(kn(seg.slice(0, 3).join('.')), P);
    }
  }
  const progNama = new Map<string, string>((doc.programs || []).map((g: Any) => [kn(g.kode), g.nama]));
  const out: Any[] = [];
  let lastP = '', lastK = '', no = 0;
  const subs = [...(doc.subkegiatan || [])].sort((a: Any, b: Any) => String(a.kode).localeCompare(String(b.kode), 'en', { numeric: true }));
  for (const s of subs) {
    const sk = kn(s.kode), seg = String(s.kode).split('.');
    const pk = kn(seg.slice(0, 3).join('.')), kk = kn(seg.slice(0, 5).join('.'));
    if (pk !== lastP) {
      const o = progBy.get(pk);
      out.push({ lv: 'P', no: ++no, nama: progNama.get(pk) || o?.nama || `Program ${seg.slice(0, 3).join('.')}`, vol: o?.vol ?? 100, sat: o?.sat ?? '%', kode: seg.slice(0, 3).join('.') });
      lastP = pk; lastK = '';
    }
    if (kk !== lastK) {
      const o = kegBy.get(kk);
      out.push({ lv: 'K', nama: o?.nama || `Kegiatan ${seg.slice(0, 5).join('.')}`, vol: o?.vol ?? 1, sat: o?.sat ?? '', kode: seg.slice(0, 5).join('.') });
      lastK = kk;
    }
    const o = subBy.get(sk) || subByName.get(tn(s.nama));
    out.push({
      lv: 'S', key: s.kode, kode: s.kode, nama: s.nama, pptk: s.pptk || o?.pptk || '', pa: o?.pa || { label: 'PA', nama: rfk?.kepala?.nama || '' },
      lokasi: o?.lokasi || 'Kab. Bengkalis', vol: o?.vol ?? 0, sat: o?.sat ?? '', baru: !o,
    });
    // cocokkan rekening: kode sama; bila tidak ada, nomor rincian terakhir yang sama dalam sub kegiatan yang sama
    // (kode rekening Excel RFK kadang berbeda jenis/objeknya dengan DPA, mis. 5.1.02.03.02.0405 ↔ 5.1.02.01.004.00405)
    const bel: Any[] = s.belanja || [];
    const hit = new Map<Any, Any>(), used = new Set<Any>();
    for (const b of bel) { const r = rekBy.get(`${sk}|${kn(b.kode)}`); if (r) { hit.set(b, r); used.add(r); } }
    const last = (k: unknown) => kn(k).split('.').pop();
    for (const b of bel) {
      if (hit.has(b)) continue;
      const c = (rekOfSub.get(sk) || []).filter((r) => !used.has(r) && last(r.kode) === last(b.kode));
      if (c.length === 1) { hit.set(b, c[0]); used.add(c[0]); }
    }
    for (const b of bel) {
      const r = hit.get(b);
      let vol = r?.vol ?? 0, sat = r?.sat ?? '';
      // rekening baru (belum ada di master RFK): volume diambil dari rincian objek belanja DPA bila satuannya seragam
      if (!r && Array.isArray(b.rincian) && b.rincian.length) {
        const sats = [...new Set(b.rincian.map((x: Any) => String(x.satuan || '').trim()))];
        if (sats.length === 1) { vol = b.rincian.reduce((a: number, x: Any) => a + (Number(x.koefisien) || 0), 0); sat = sats[0]; }
      }
      if (b.vs) { vol = b.vs.vol; sat = b.vs.sat; }
      out.push({
        lv: 'R', key: r?.key || `${s.kode}.${b.kode}`, sub: s.kode, kode: b.kode, kodePenuh: `${s.kode}.${b.kode}`, nama: b.nama,
        pagu: Number(b.pagu) || 0, vol, sat, bm: String(b.kode).startsWith('5.2.'), pekerjaan: r?.pekerjaan || [], baru: !r,
      });
    }
  }
  return { ...rfk, items: out, sumber: 'DPA' };
}

// ---------------------------------------------------------------- handler
async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  // Path bisa berbentuk /ekeuangan-api/api/... (Supabase) atau /api/... (lokal)
  const i = url.pathname.indexOf('/api/');
  const path = i >= 0 ? url.pathname.slice(i) : url.pathname;
  const seg = path.split('/').filter(Boolean).map(decodeURIComponent); // ['api', ...]
  const m = req.method;
  const body = async () => { try { return await req.json(); } catch { return {}; } };

  if (path === '/api/health') return json(req, { ok: true, app: 'e-keuangan DLH Bengkalis', time: new Date().toISOString() });

  // ----- auth
  if (path === '/api/auth/login' && m === 'POST') {
    const b = await body();
    const id = str(b.identitas, 100), pw = String(b.password ?? '');
    if (!id || !pw) throw new HttpError(400, 'NIP/username dan kata sandi wajib diisi.');
    const rows = await sql`
      select * from ekeuangan.users
      where (lower(username) = lower(${id}) or replace(nip, ' ', '') = replace(${id}, ' ', ''))
        and pass_hash = extensions.crypt(${pw}, pass_hash)`;
    const u = rows[0];
    if (!u) throw new HttpError(401, 'NIP/username atau kata sandi salah.');
    if (!u.aktif) throw new HttpError(403, 'Akun dinonaktifkan. Hubungi administrator.');
    const token = crypto.randomBytes(32).toString('hex');
    await sql`delete from ekeuangan.sessions where expires_at < now()`;
    await sql`insert into ekeuangan.sessions (token_hash, user_id, expires_at)
      values (${sha256(token)}, ${u.id}, now() + make_interval(hours => ${SESSION_HOURS}))`;
    await sql`update ekeuangan.users set terakhir_masuk = now() where id = ${u.id}`;
    return json(req, { token, user: userJson(u) });
  }
  if (path === '/api/auth/me' && m === 'GET') return json(req, { user: userJson(await currentUser(req)) });
  if (path === '/api/auth/logout' && m === 'POST') {
    const raw = req.headers.get('x-ekeuangan-session') || (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (raw) await sql`delete from ekeuangan.sessions where token_hash = ${sha256(raw)}`;
    return json(req, { ok: true });
  }

  // semua endpoint di bawah wajib login
  const me = await currentUser(req);

  if (path === '/api/app' && m === 'GET') {
    const doc = await buildDoc(url.searchParams, true);
    const sc = await pptkScope(me);
    if (sc) return json(req, scopeDocPptk(doc, sc));
    // BPP: DPA (sub kegiatan, program, bidang, rekening, ringkasan) hanya milik bidangnya; data buku/kas tetap dari sisi pencatat
    const scB = await rfkScope(me);
    return json(req, scB ? scopeDocPptk(doc, scB, true) : doc);
  }


  // ----- profil akun aktif
  if (path === '/api/auth/profile' && m === 'PATCH') {
    const b = await body();
    const foto = b.foto === undefined ? me.foto : String(b.foto || '');
    if (foto && (!/^data:image\/(png|jpe?g|webp);base64,/.test(foto) || foto.length > 300_000)) throw new HttpError(400, 'Foto harus PNG/JPG/WEBP dan berukuran maksimal sekitar 200 KB.');
    const nama = b.nama !== undefined ? str(b.nama, 200) : me.nama;
    if (!nama) throw new HttpError(400, 'Nama wajib diisi.');
    const rows = await sql`update ekeuangan.users set nama = ${nama},
      nip = ${b.nip !== undefined ? str(b.nip, 40) : me.nip}, jabatan = ${b.jabatan !== undefined ? str(b.jabatan, 200) : me.jabatan},
      pangkat = ${b.pangkat !== undefined ? str(b.pangkat, 100) : (me.pangkat || '')}, email = ${b.email !== undefined ? str(b.email, 200) : (me.email || '')},
      telepon = ${b.telepon !== undefined ? str(b.telepon, 40) : (me.telepon || '')}, foto = ${foto || ''} where id = ${me.id} returning *`;
    return json(req, { user: userJson(rows[0]) });
  }
  if (path === '/api/auth/password' && m === 'POST') {
    const b = await body();
    const baru = String(b.baru ?? '');
    if (baru.length < 8) throw new HttpError(400, 'Kata sandi baru minimal 8 karakter.');
    const ok = await sql`select 1 from ekeuangan.users where id = ${me.id} and pass_hash = extensions.crypt(${String(b.lama ?? '')}, pass_hash)`;
    if (!ok.length) throw new HttpError(400, 'Kata sandi saat ini salah.');
    await sql`update ekeuangan.users set pass_hash = extensions.crypt(${baru}, extensions.gen_salt('bf', 10)) where id = ${me.id}`;
    return json(req, { ok: true });
  }

  // ----- pengaturan data referensi (PA/KPA, BP/BPP, PPTK, Bidang) — hanya administrator
  if (path === '/api/admin/pengaturan' && m === 'PUT') {
    requireRole(me, ['admin']);
    const b = await body();
    const pejabat = (Array.isArray(b.pejabat) ? b.pejabat : []).map(cleanPj).filter((x: Any) => x.bagian);
    const pptk = (Array.isArray(b.pptk) ? b.pptk : []).map((x: Any) => ({ nama: str(x?.nama, 200), asal: str(x?.asal, 200), nip: str(x?.nip, 40), bidang: str(x?.bidang, 200) })).filter((x: Any) => x.nama);
    const pa = { nama: str(b.pa?.nama, 200), nip: str(b.pa?.nip, 40), pangkat: str(b.pa?.pangkat, 100), jabatan: str(b.pa?.jabatan, 200), jabatan1: str(b.pa?.jabatan1, 200), jabatan2: str(b.pa?.jabatan2, 200) };
    if (!pa.nama) throw new HttpError(400, 'Nama Pengguna Anggaran wajib diisi.');
    const value = { pa, pejabat, pptk };
    await sql`insert into ekeuangan.pengaturan (key, value, diubah, diubah_oleh) values ('referensi', ${sql.json(value)}, now(), ${me.id})
      on conflict (key) do update set value = excluded.value, diubah = now(), diubah_oleh = excluded.diubah_oleh`;
    return json(req, { ok: true });
  }

  // ----- RFK (Laporan Realisasi Fisik dan Keuangan) — hanya baca
  if ((path === '/api/rfk' || (seg[1] === 'rfk' && (seg[2] === 'sheet' || seg[2] === 'input'))) && (me.role === 'bpp' || me.role === 'pptk'))
    throw new HttpError(403, 'Data RFK gabungan tidak tersedia untuk peran ini.');
  if (path === '/api/rfk' && m === 'GET') {
    const rows = await sql`select doc from ekeuangan.rfk_doc where id = 1`;
    if (!rows.length) throw new HttpError(503, 'Data RFK belum dimuat.');
    return json(req, rows[0].doc);
  }
  if (seg[1] === 'rfk' && seg[2] === 'sheet' && seg[3] && seg.length === 4 && m === 'GET') {
    const rows = await sql`select name, data from ekeuangan.rfk_sheet where name = ${seg[3]}`;
    if (!rows.length) throw new HttpError(404, 'Sheet tidak ditemukan.');
    return json(req, rows[0].data);
  }

  // ----- RFK v2: master rekening + realisasi bulanan per rekening (input per sub kegiatan per triwulan)
  if (seg[1] === 'rfk' && seg[2] === 'v2') {
    const loadMaster = async () => {
      const rows = await sql`select doc from ekeuangan.rfk_master where id = 1`;
      if (!rows.length) throw new HttpError(503, 'Master RFK belum dimuat.');
      const mm = syncRfkMaster(rows[0].doc, await buildDoc());
      // pekerjaan per rekening yang diubah/ditambah pengguna (data kontrak) menggantikan isian master
      const ov: Any = (await sql`select value from ekeuangan.pengaturan where key = 'rfk_pk'`.catch(() => [] as Any[]))[0]?.value || {};
      for (const it of mm.items as Any[]) if (it.lv === 'R' && Array.isArray(ov[it.key])) it.pekerjaan = ov[it.key];
      // ubahan master RFK (Program/Kegiatan/Sub Kegiatan: volume, satuan, nama kegiatan, lokasi, PA) dari menu Master RFK
      const mo: Any = (await sql`select value from ekeuangan.pengaturan where key = 'rfk_master_ov'`.catch(() => [] as Any[]))[0]?.value || {};
      for (const it of mm.items as Any[]) {
        if (it.lv !== 'P' && it.lv !== 'K' && it.lv !== 'S') continue;
        const o = mo[`${it.lv}|${it.kode}`]; if (!o) continue;
        if (o.vol != null) it.vol = Number(o.vol) || 0;
        if (o.sat != null) it.sat = String(o.sat);
        if (it.lv === 'K' && o.nama) it.nama = String(o.nama);
        if (it.lv === 'S') { if (o.lokasi != null) it.lokasi = String(o.lokasi); if (o.pa) it.pa = { label: String(o.pa.label || 'PA'), nama: String(o.pa.nama || '') }; }
        it.diubah = true;
      }
      return mm;
    };
    // belanja BKU per rekening RFK per bulan (tahun anggaran aktif); tak = belanja yang tidak terpetakan; ada = bulan yang punya baris BKU
    const hitungBku = async (master: Any) => {
      const { ta } = await baseFor();
      const keyOf = new Map<string, string>();
      for (const it of master.items as Any[]) if (it.lv === 'R') keyOf.set(`${it.sub}|${it.kode}`, it.key);
      const sums = new Map<string, number[]>();
      const tak: number[] = Array(12).fill(0);
      const ada = new Set<number>();
      const penB = me.role === 'bpp' ? normNm(bppBagian(me)) : '';
      for (const l of (await loadIbku()).lines) {
        if (penB && normNm(l.pencatat) !== penB) continue; // BPP: hanya BKU bidangnya sendiri
        if (!String(l.tanggal).startsWith(String(ta))) continue;
        const mo = Number(String(l.tanggal).slice(5, 7));
        if (mo >= 1 && mo <= 12) ada.add(mo);
        if (!isBelanja(l)) continue;
        const key = keyOf.get(`${l.kodeDpa}|${l.kodeBelanja}`);
        if (!(mo >= 1 && mo <= 12)) continue;
        if (!key) { tak[mo - 1] += num(l.jumlah); continue; }
        (sums.get(key) || sums.set(key, Array(12).fill(0)).get(key)!)[mo - 1] += num(l.jumlah);
      }
      return { sums, tak, ada: [...ada].sort((x, y) => x - y) };
    };
    if (seg[3] === 'sinkron-bku' && seg.length === 4 && m === 'POST') {
      // samakan realisasi KEUANGAN RFK (isian tersimpan) dengan belanja BKU untuk bulan yang sudah punya BKU; fisik tidak diubah
      requireRole(me, WRITE_ROLES);
      const master = await loadMaster();
      const { sums, tak, ada } = await hitungBku(master);
      if (!ada.length) throw new HttpError(400, 'Belum ada data BKU pada tahun anggaran ini.');
      const scS = await rfkScope(me);
      const inScope = (key: string) => !scS || (master.items as Any[]).some((x: Any) => x.lv === 'R' && x.key === key && scS.has(String(x.sub)));
      const rows = (await sql`select rek_key, bulan, fisik, keuangan from ekeuangan.rfk_real where bulan in ${sql(ada)}`).filter((r: Any) => inScope(r.rek_key));
      const cur = new Map<string, Any>(rows.map((r: Any) => [`${r.rek_key}|${r.bulan}`, r]));
      const todo: { key: string; bulan: number; f: number; k: number; lama: number }[] = [];
      const keys = new Set<string>([...sums.keys()].filter(inScope).concat(rows.map((r: Any) => r.rek_key)));
      for (const key of keys) for (const bulan of ada) {
        const baru = Math.round(((sums.get(key)?.[bulan - 1]) || 0) * 100) / 100;
        const o = cur.get(`${key}|${bulan}`);
        const lama = o ? Number(o.keuangan) : 0;
        if (Math.abs(baru - lama) < 0.005) continue;
        todo.push({ key, bulan, f: o ? Number(o.fisik) : 0, k: baru, lama });
      }
      if (todo.length) await sql.begin(async (tx: Any) => {
        const cadangan = todo.map((c) => ({ key: c.key, bulan: c.bulan, fisik: c.f, keuangan: c.lama }));
        await tx`insert into ekeuangan.pengaturan (key, value, diubah, diubah_oleh) values ('rfk_real_cadangan', ${sql.json({ waktu: new Date().toISOString(), bulan: ada, sel: cadangan })}, now(), ${me.id})
          on conflict (key) do update set value = excluded.value, diubah = now(), diubah_oleh = excluded.diubah_oleh`;
        for (const c of todo) {
          if (!c.f && !c.k) await tx`delete from ekeuangan.rfk_real where rek_key = ${c.key} and bulan = ${c.bulan}`;
          else await tx`insert into ekeuangan.rfk_real (rek_key, bulan, fisik, keuangan, diubah_oleh)
            values (${c.key}, ${c.bulan}, ${c.f}, ${c.k}, ${me.id})
            on conflict (rek_key, bulan) do update set keuangan = excluded.keuangan, diubah_oleh = excluded.diubah_oleh, diubah = now()`;
        }
      });
      const sum = (f: (c: Any) => number) => todo.reduce((t, c) => t + f(c), 0);
      return json(req, {
        ok: true, bulan: ada, sel: todo.length,
        sebelum: Math.round(sum((c) => c.lama) * 100) / 100, sesudah: Math.round(sum((c) => c.k) * 100) / 100,
        takTerpetakan: Math.round(tak.reduce((t, v) => t + v, 0) * 100) / 100,
      });
    }
    if (seg.length === 3 && m === 'GET') {
      const master = await loadMaster();
      const cfgK = await loadCfg();
      if (cfgK?.pa?.nama) {
        const k: Any = { ...(master.kepala || {}) };
        for (const f of ['nama', 'nip', 'pangkat', 'jabatan1', 'jabatan2']) if (cfgK.pa[f]) k[f] = cfgK.pa[f];
        master.kepala = k;
      }
      const rows = await sql`select r.rek_key, r.bulan, r.fisik, r.keuangan, r.diubah, u.nama as oleh
        from ekeuangan.rfk_real r left join ekeuangan.users u on u.id = r.diubah_oleh order by r.rek_key, r.bulan`;
      let last: Any = null;
      for (const r of rows) if (!last || r.diubah > last.diubah) last = r;
      // realisasi keuangan otomatis dari BKU (belanja per rekening per bulan); bulan tanpa BKU memakai isian manual
      const realManual = rows.map((r: Any) => [r.rek_key, Number(r.bulan), Number(r.fisik), Number(r.keuangan)]);
      const cell = new Map<string, { f: number[]; k: number[] }>();
      const cellOf = (key: string) => cell.get(key) || cell.set(key, { f: Array(12).fill(0), k: Array(12).fill(0) }).get(key)!;
      for (const [key, b, f, k] of realManual as Any[]) { const c = cellOf(key); c.f[b - 1] = f; c.k[b - 1] = k; }
      const bku: [string, number][] = [];
      // pembanding RFK ⇄ BKU: nilai belanja BKU per rekening per bulan, belanja BKU yang tidak terpetakan ke rekening RFK,
      // dan bulan-bulan yang memiliki baris BKU (bulan tanpa BKU tidak bisa dibandingkan)
      const bkuAmt: [string, number, number][] = [];
      const bkuTak: [number, number][] = [];
      let bkuBulan: number[] = [];
      try {
        const { sums, tak, ada } = await hitungBku(master);
        for (const [key, a] of sums) for (let m = 0; m < 12; m++) if (a[m] > 0.004) {
          cellOf(key).k[m] = Math.round(a[m] * 100) / 100; bku.push([key, m + 1]); bkuAmt.push([key, m + 1, Math.round(a[m] * 100) / 100]);
        }
        for (let m = 0; m < 12; m++) if (tak[m] > 0.004) bkuTak.push([m + 1, Math.round(tak[m] * 100) / 100]);
        bkuBulan = ada;
      } catch (_e) { /* tanpa data BKU: isian manual saja */ }
      const real: Any[] = [];
      for (const [key, c] of cell) for (let m = 0; m < 12; m++) if (c.f[m] || c.k[m]) real.push([key, m + 1, c.f[m], c.k[m]]);
      const scR = await rfkScope(me);
      if (scR) {
        const items: Any[] = []; const keepR = new Set<string>();
        let P: Any = null, K: Any = null, pDone = false, kDone = false, curS = false;
        for (const it of master.items as Any[]) {
          if (it.lv === 'P') { P = it; K = null; pDone = false; kDone = false; curS = false; }
          else if (it.lv === 'K') { K = it; kDone = false; curS = false; }
          else if (it.lv === 'S') {
            curS = scR.has(String(it.kode));
            if (curS) { if (P && !pDone) { items.push(P); pDone = true; } if (K && !kDone) { items.push(K); kDone = true; } items.push(it); }
          } else if (it.lv === 'R' && curS) { items.push(it); keepR.add(it.key); }
        }
        master.items = items;
        const f2 = (a: Any[]) => a.filter((x) => keepR.has(x[0]));
        return json(req, { master, real: f2(real), realManual: f2(realManual), bku: f2(bku), bkuAmt: f2(bkuAmt), bkuTak: me.role === 'bpp' ? bkuTak : [], bkuBulan,
          terakhir: last ? { diubah: last.diubah, oleh: last.oleh } : null });
      }
      return json(req, {
        master, real, realManual, bku, bkuAmt, bkuTak, bkuBulan,
        terakhir: last ? { diubah: last.diubah, oleh: last.oleh } : null,
      });
    }
    if (seg[3] === 'pekerjaan' && seg.length === 4 && m === 'PUT') {
      requireRole(me, [...WRITE_ROLES, 'pptk']);
      const b = await body();
      const master = await loadMaster();
      const key = str(b.key, 80);
      if (!(master.items || []).some((x: Any) => x.lv === 'R' && x.key === key)) throw new HttpError(400, 'Rekening tidak dikenal.');
      { const scW = await rfkScope(me); if (scW && !(master.items || []).some((x: Any) => x.lv === 'R' && x.key === key && scW.has(String(x.sub)))) throw new HttpError(403, 'Rekening ini bukan milik sub kegiatan/bidang Anda.'); }
      const list = Array.isArray(b.pekerjaan) ? b.pekerjaan : [];
      if (list.length > 50) throw new HttpError(400, 'Terlalu banyak pekerjaan.');
      const num = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? n : 0; };
      const clean = list.map((p: Any) => ({
        nama: str(p.nama, 300), selesai: !!p.selesai, cv: str(p.cv, 200), nilai: num(p.nilai, 1e14), masa: str(p.masa, 200), hari: num(p.hari, 100000),
        ...(p.vol != null ? { vol: num(p.vol, 1e12) } : {}), ...(p.sat ? { sat: str(p.sat, 40) } : {}),
        ...(Array.isArray(p.x) ? { x: p.x.slice(0, 10).map((t: unknown) => str(t, 200)) } : {}),
      })).filter((p: Any) => p.nama);
      await sql`insert into ekeuangan.pengaturan (key, value, diubah, diubah_oleh) values ('rfk_pk', ${sql.json({ [key]: clean })}, now(), ${me.id})
        on conflict (key) do update set value = ekeuangan.pengaturan.value || excluded.value, diubah = now(), diubah_oleh = excluded.diubah_oleh`;
      return json(req, { ok: true });
    }
    if (seg[3] === 'master' && seg.length === 4 && m === 'PUT') {
      // edit item master RFK: P/K/S disimpan sebagai ubahan master (rfk_master_ov); volume & satuan rekening (R) disimpan di volume DPA
      requireRole(me, WRITE_ROLES);
      const b = await body();
      const master = await loadMaster();
      const sc = await rfkScope(me);
      const { ta } = await baseFor();
      const list = Array.isArray(b.items) ? b.items : [];
      if (!list.length || list.length > 500) throw new HttpError(400, 'Data perubahan kosong atau terlalu banyak.');
      const nv = (v: unknown) => { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e12) throw new HttpError(400, 'Volume harus berupa angka ≥ 0.'); return n; };
      const ovNew: Any = {}; const vsNew: { sub: string; kode: string; vol: number; sat: string }[] = [];
      for (const x of list) {
        const lv = String(x.lv || ''), key = str(x.key, 80);
        const it = (master.items as Any[]).find((i: Any) => i.lv === lv && (lv === 'R' ? i.key === key : String(i.kode) === key));
        if (!it) throw new HttpError(400, `Item tidak dikenal: ${key}`);
        if ((lv === 'P' || lv === 'K') && sc) throw new HttpError(403, 'Program dan Kegiatan hanya dapat diubah oleh admin atau bendahara.');
        if (lv === 'S' && sc && !sc.has(String(it.kode))) throw new HttpError(403, 'Sub kegiatan ini bukan milik bidang Anda.');
        if (lv === 'R' && sc && !sc.has(String(it.sub))) throw new HttpError(403, 'Rekening ini bukan milik bidang Anda.');
        if (lv === 'R') { vsNew.push({ sub: String(it.sub), kode: String(it.kode), vol: nv(x.vol), sat: str(x.sat, 40) }); continue; }
        const o: Any = { vol: nv(x.vol), sat: str(x.sat, 40) };
        if (lv === 'K') { const nm = str(x.nama, 300); if (!nm) throw new HttpError(400, 'Nama kegiatan tidak boleh kosong.'); o.nama = nm; }
        if (lv === 'S') { o.lokasi = str(x.lokasi, 200); o.pa = { label: str(x.paLabel, 40) || 'PA', nama: str(x.paNama, 200) }; }
        ovNew[`${lv}|${it.kode}`] = o;
      }
      if (Object.keys(ovNew).length) await sql`insert into ekeuangan.pengaturan (key, value, diubah, diubah_oleh) values ('rfk_master_ov', ${sql.json(ovNew)}, now(), ${me.id})
        on conflict (key) do update set value = ekeuangan.pengaturan.value || excluded.value, diubah = now(), diubah_oleh = excluded.diubah_oleh`;
      for (const v of vsNew) await saveVs(ta, v.sub, v.kode, v.vol, v.sat, me.id);
      return json(req, { ok: true, jumlah: Object.keys(ovNew).length + vsNew.length });
    }
    if (seg[3] === 'real' && seg.length === 4 && m === 'PUT') {
      requireRole(me, [...WRITE_ROLES, 'pptk']);
      const b = await body();
      const master = await loadMaster();
      const sub = str(b.sub, 40), tw = Number(b.triwulan);
      { const scW = await rfkScope(me); if (scW && !scW.has(sub)) throw new HttpError(403, 'Sub kegiatan ini bukan milik Anda.'); }
      if (!Number.isInteger(tw) || tw < 1 || tw > 4) throw new HttpError(400, 'Triwulan harus 1–4.');
      const reks = new Map<string, Any>((master.items || []).filter((x: Any) => x.lv === 'R' && x.sub === sub).map((x: Any) => [x.key, x]));
      if (!reks.size) throw new HttpError(400, 'Sub kegiatan tidak dikenal.');
      const list = Array.isArray(b.rows) ? b.rows : [];
      if (!list.length || list.length > 200) throw new HttpError(400, 'Data realisasi kosong atau terlalu banyak.');
      const val = (v: unknown, max: number) => {
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > max) throw new HttpError(400, 'Nilai realisasi tidak valid (harus angka ≥ 0).');
        return n;
      };
      const cells: { key: string; bulan: number; f: number; k: number }[] = [];
      for (const r of list) {
        const key = str(r.key, 80);
        if (!reks.has(key)) throw new HttpError(400, `Rekening tidak termasuk sub kegiatan ini: ${key}`);
        const f = Array.isArray(r.f) ? r.f : [], k = Array.isArray(r.k) ? r.k : [];
        for (let i = 0; i < 3; i++) cells.push({ key, bulan: (tw - 1) * 3 + i + 1, f: val(f[i] ?? 0, 1e12), k: val(k[i] ?? 0, 1e14) });
      }
      await sql.begin(async (tx: Any) => {
        for (const c of cells) {
          if (!c.f && !c.k) await tx`delete from ekeuangan.rfk_real where rek_key = ${c.key} and bulan = ${c.bulan}`;
          else await tx`insert into ekeuangan.rfk_real (rek_key, bulan, fisik, keuangan, diubah_oleh)
            values (${c.key}, ${c.bulan}, ${c.f}, ${c.k}, ${me.id})
            on conflict (rek_key, bulan) do update set fisik = excluded.fisik, keuangan = excluded.keuangan,
              diubah_oleh = excluded.diubah_oleh, diubah = now()`;
        }
      });
      return json(req, { ok: true, sub, triwulan: tw, jumlah: cells.length });
    }
  }

  // ----- RFK tabel input (realisasi fisik & keuangan per sub kegiatan, kumulatif s.d. bulan)
  if (seg[1] === 'rfk' && seg[2] === 'input') {
    if (!seg[3] && m === 'GET') {
      const rows = await sql`select bulan, count(*)::int as jumlah, max(diubah) as diubah
        from ekeuangan.rfk_input group by bulan order by bulan`;
      return json(req, { bulan: rows.map((r: Any) => ({ bulan: Number(r.bulan), jumlah: r.jumlah, diubah: r.diubah })) });
    }
    const bulan = Number(seg[3]);
    if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) throw new HttpError(400, 'Bulan harus 1–12.');
    if (seg.length === 4 && m === 'GET') {
      const rows = await sql`select i.*, u.nama as oleh from ekeuangan.rfk_input i
        left join ekeuangan.users u on u.id = i.diubah_oleh where i.bulan = ${bulan} order by i.sub_key`;
      return json(req, {
        bulan,
        rows: rows.map((r: Any) => ({
          key: r.sub_key, nama: r.nama, target: Number(r.target), fisik: Number(r.fisik),
          keuangan: Number(r.keuangan), keterangan: r.keterangan, diubah: r.diubah, oleh: r.oleh,
        })),
      });
    }
    if (seg.length === 4 && m === 'PUT') {
      requireRole(me, [...WRITE_ROLES, 'pptk']);
      const b = await body();
      const list = Array.isArray(b.rows) ? b.rows : [];
      if (!list.length || list.length > 500) throw new HttpError(400, 'Data RFK kosong atau terlalu banyak.');
      const pct = (v: unknown) => Math.min(100, Math.max(0, Number(v) || 0));
      const clean = list.map((r: Any) => ({
        key: str(r.key, 40), nama: str(r.nama, 300), target: pct(r.target), fisik: pct(r.fisik),
        keuangan: Math.max(0, Number(r.keuangan) || 0), keterangan: str(r.keterangan, 300),
      }));
      for (const r of clean) if (!/^\d+\.\d+\.\d+$/.test(r.key)) throw new HttpError(400, `Kunci baris tidak valid: ${r.key}`);
      await sql.begin(async (tx: Any) => {
        for (const r of clean) {
          await tx`insert into ekeuangan.rfk_input (bulan, sub_key, nama, target, fisik, keuangan, keterangan, diubah_oleh)
            values (${bulan}, ${r.key}, ${r.nama}, ${r.target}, ${r.fisik}, ${r.keuangan}, ${r.keterangan}, ${me.id})
            on conflict (bulan, sub_key) do update set nama = excluded.nama, target = excluded.target, fisik = excluded.fisik,
              keuangan = excluded.keuangan, keterangan = excluded.keterangan, diubah_oleh = excluded.diubah_oleh, diubah = now()`;
        }
      });
      return json(req, { ok: true, bulan, jumlah: clean.length });
    }
  }

  // ----- penganggaran / tahun anggaran (periode DPA/DPPA): tambah & hapus
  if (seg[1] === 'penganggaran' && seg[2] === 'tahun') {
    requireRole(me, WRITE_ROLES);
    const full = await loadBase();
    const baseTa = Number(full.meta?.tahun) || 2026;
    if (!seg[3] && m === 'POST') {
      const b = await body();
      const ta = Number(b.tahun), jenis = str(b.jenis, 40) || 'DPA';
      const salin = b.salinDari ? Number(b.salinDari) : 0;
      if (!Number.isInteger(ta) || ta < 2000 || ta > 2100) throw new HttpError(400, 'Tahun anggaran tidak valid.');
      if (!['DPA', 'DPPA', 'DPA Pergeseran'].includes(jenis)) throw new HttpError(400, 'Jenis dokumen tidak dikenal.');
      if (ta === baseTa || (await sql`select 1 from ekeuangan.dpa_tahun where tahun = ${ta}`).length) throw new HttpError(409, `Periode TA ${ta} sudah ada.`);
      let copy: Any = null;
      if (salin) {
        const src = await baseFor(new URLSearchParams({ ta: String(salin) }));
        copy = compose(src.base, await loadManual(src.ta, src.isBase));
      }
      await sql.begin(async (tx: Any) => {
        await tx`insert into ekeuangan.dpa_tahun (tahun, jenis, dibuat_oleh) values (${ta}, ${jenis}, ${me.id})`;
        if (!copy) return;
        for (const g of copy.programs) await tx`insert into ekeuangan.dpa_program (tahun, kode, nama, dihapus) values (${ta}, ${g.kode}, ${g.nama}, false)`;
        const kMap = new Map<string, string>(), klp: Any[] = [], rin: Any[] = [];
        for (const sb of copy.subkegiatan) {
          const reks = sb.belanja.filter((x: Any) => x.pagu > 0);
          if (!reks.length) continue;
          await tx`insert into ekeuangan.dpa_sub (tahun, kode, nama, program_kode, bidang, pptk, dibuat_oleh)
            values (${ta}, ${sb.kode}, ${sb.nama}, ${sb.programKode}, ${sb.bidang || ''}, ${sb.pptk || ''}, ${me.id})`;
          for (const r of reks) {
            await tx`insert into ekeuangan.dpa_rek (tahun, sub_kode, kode, nama, pagu, dibuat_oleh) values (${ta}, ${sb.kode}, ${r.kode}, ${r.nama}, ${r.pagu}, ${me.id})`;
            for (const k of r.kelompok || []) { const id = crypto.randomUUID(); kMap.set(k.id, id); klp.push({ id, sub_kode: sb.kode, rek_kode: r.kode, nama: k.nama }); }
            for (const x of r.rincian || []) rin.push({ id: crypto.randomUUID(), sub_kode: sb.kode, rek_kode: r.kode, kelompok_id: x.kelompokId ? kMap.get(x.kelompokId) || null : null, uraian: x.uraian, spesifikasi: x.spesifikasi || '', koefisien: x.koefisien, satuan: x.satuan, harga_satuan: x.hargaSatuan });
          }
        }
        if (klp.length) await tx`insert into ekeuangan.dpa_kelompok (id, tahun, sub_kode, rek_kode, nama, dibuat_oleh)
          select x.id, ${ta}::int, x.sub_kode, x.rek_kode, x.nama, ${me.id}::bigint from jsonb_to_recordset(${tx.json(klp)}) as x(id text, sub_kode text, rek_kode text, nama text)`;
        if (rin.length) await tx`insert into ekeuangan.dpa_rincian (id, tahun, sub_kode, rek_kode, kelompok_id, uraian, spesifikasi, koefisien, satuan, harga_satuan, dibuat_oleh)
          select x.id, ${ta}::int, x.sub_kode, x.rek_kode, x.kelompok_id, x.uraian, x.spesifikasi, x.koefisien, x.satuan, x.harga_satuan, ${me.id}::bigint
          from jsonb_to_recordset(${tx.json(rin)}) as x(id text, sub_kode text, rek_kode text, kelompok_id text, uraian text, spesifikasi text, koefisien numeric, satuan text, harga_satuan bigint)`;
      });
      return json(req, { ok: true, tahun: ta }, 201);
    }
    if (seg[3] && seg.length === 4 && m === 'DELETE') {
      const ta = Number(seg[3]);
      if (ta === baseTa) throw new HttpError(400, 'Periode dasar tidak dapat dihapus.');
      if (!(await sql`select 1 from ekeuangan.dpa_tahun where tahun = ${ta}`).length) throw new HttpError(404, 'Periode tidak ditemukan.');
      if ((await sql`select 1 from ekeuangan.bku_line where tanggal >= ${`${ta}-01-01`}::date and tanggal < ${`${ta + 1}-01-01`}::date limit 1`).length) {
        throw new HttpError(409, `TA ${ta} sudah memiliki baris BKU; tidak dapat dihapus.`);
      }
      await sql.begin(async (tx: Any) => {
        for (const t of ['dpa_rincian', 'dpa_kelompok', 'dpa_rek', 'dpa_sub', 'dpa_override', 'dpa_program']) await tx`delete from ekeuangan.${tx(t)} where tahun = ${ta}`;
        await tx`delete from ekeuangan.dpa_tahun where tahun = ${ta}`;
      });
      return json(req, { ok: true });
    }
    throw new HttpError(404, 'Tidak ditemukan.');
  }

  // ----- penganggaran / program (tambah, ubah, hapus)
  if (seg[1] === 'penganggaran' && seg[2] === 'program') {
    requireRole(me, WRITE_ROLES);
    const { base: pbase, ta, isBase } = await baseFor(url.searchParams);
    const doc = compose(pbase, await loadManual(ta, isBase));
    const pk = seg[3];
    if (!pk && m === 'POST') {
      const b = await body();
      const k = str(b.kode, 20), nama = str(b.nama, 300);
      if (!/^\d+(\.\d+)+$/.test(k)) throw new HttpError(400, 'Format kode program tidak valid.');
      if (!nama) throw new HttpError(400, 'Nama program wajib diisi.');
      if (doc.programs.some((p: Any) => p.kode === k)) throw new HttpError(409, `Program ${k} sudah ada.`);
      await sql`insert into ekeuangan.dpa_program (tahun, kode, nama, dihapus) values (${ta}, ${k}, ${nama}, false)
        on conflict (tahun, kode) do update set nama = excluded.nama, dihapus = false, diubah = now()`;
      return json(req, { ok: true, kode: k }, 201);
    }
    if (pk && seg.length === 4 && m === 'PUT') {
      const b = await body();
      const nama = str(b.nama, 300);
      if (!nama) throw new HttpError(400, 'Nama program wajib diisi.');
      if (!doc.programs.some((p: Any) => p.kode === pk)) throw new HttpError(404, 'Program tidak ditemukan.');
      await sql`insert into ekeuangan.dpa_program (tahun, kode, nama, dihapus) values (${ta}, ${pk}, ${nama}, false)
        on conflict (tahun, kode) do update set nama = excluded.nama, dihapus = false, diubah = now()`;
      return json(req, { ok: true });
    }
    if (pk && seg.length === 4 && m === 'DELETE') {
      const pr = doc.programs.find((p: Any) => p.kode === pk);
      if (!pr) throw new HttpError(404, 'Program tidak ditemukan.');
      if (pr.jumlahSub > 0) throw new HttpError(409, 'Program masih memiliki sub kegiatan; hapus sub kegiatannya terlebih dahulu.');
      await sql`insert into ekeuangan.dpa_program (tahun, kode, nama, dihapus) values (${ta}, ${pk}, ${pr.nama}, true)
        on conflict (tahun, kode) do update set dihapus = true, diubah = now()`;
      return json(req, { ok: true });
    }
    throw new HttpError(404, 'Tidak ditemukan.');
  }

  // ----- penganggaran / DPA
  if (seg[1] === 'penganggaran' && seg[2] === 'dpa') {
    requireRole(me, WRITE_ROLES);
    const { base, ta } = await baseFor(url.searchParams);
    const baseKodes = new Set(base.subkegiatan.map((s: Any) => s.kode));
    const kode = seg[3];

    if (!kode && m === 'POST') {
      const b = await body();
      const k = str(b.kode, 40), nama = str(b.nama, 300), prog = str(b.programKode, 20);
      const bidang = str(b.bidang, 200), pptk = str(b.pptk, 200);
      if (!/^\d+(\.\d+)+$/.test(k)) throw new HttpError(400, 'Format kode sub kegiatan tidak valid.');
      if (!nama || !prog || !bidang || !pptk) throw new HttpError(400, 'Nama, program, bidang, dan PPTK wajib diisi.');
      if (!base.programs.some((p: Any) => p.kode === prog)) {
        const mp = await sql`select 1 from ekeuangan.dpa_program where tahun = ${ta} and kode = ${prog} and not dihapus`.catch(() => [] as Any[]);
        if (!mp.length) throw new HttpError(400, 'Program tidak dikenal.');
      }
      const reks = Array.isArray(b.rekening) ? b.rekening : [];
      if (!reks.length) throw new HttpError(400, 'Minimal satu rekening belanja.');
      const clean = reks.map((r: Any) => ({ kode: str(r.kode, 40), nama: str(r.nama, 300), pagu: money(r.pagu), vol: Math.max(0, Number(r.vol) || 0), sat: str(r.sat, 40) }));
      for (const r of clean) {
        if (!/^5(\.\d+)+$/.test(r.kode) || !r.nama || r.pagu <= 0) throw new HttpError(400, `Rekening ${r.kode || '?'} tidak valid.`);
      }
      if (new Set(clean.map((r: Any) => r.kode)).size !== clean.length) throw new HttpError(400, 'Kode rekening ganda.');
      if (baseKodes.has(k) || (await sql`select 1 from ekeuangan.dpa_sub where tahun = ${ta} and kode = ${k}`).length) {
        throw new HttpError(409, `Sub kegiatan ${k} sudah ada.`);
      }
      await sql.begin(async (tx: Any) => {
        await tx`insert into ekeuangan.dpa_sub (tahun, kode, nama, program_kode, bidang, pptk, dibuat_oleh)
          values (${ta}, ${k}, ${nama}, ${prog}, ${bidang}, ${pptk}, ${me.id})`;
        for (const r of clean) {
          await tx`insert into ekeuangan.dpa_rek (tahun, sub_kode, kode, nama, pagu, dibuat_oleh)
            values (${ta}, ${k}, ${r.kode}, ${r.nama}, ${r.pagu}, ${me.id})`;
        }
      });
      for (const r of clean) if (r.vol || r.sat) await saveVs(ta, k, r.kode, r.vol, r.sat, me.id);
      return json(req, { ok: true, kode: k }, 201);
    }
    const usedBySub = async (k: string) => (await sql`select 1 from ekeuangan.bku_line where kode_dpa = ${k} limit 1`).length > 0;
    const usedByRek = async (k: string, r: string) => (await sql`select 1 from ekeuangan.bku_line where kode_dpa = ${k} and kode_belanja = ${r} limit 1`).length > 0;
    if (kode && seg.length === 4 && m === 'PUT') {
      const b = await body();
      const nama = str(b.nama, 300);
      if (!nama) throw new HttpError(400, 'Nama sub kegiatan wajib diisi.');
      const bidang = str(b.bidang, 200), pptk = str(b.pptk, 200), prog = str(b.programKode, 40);
      const upd = await sql`update ekeuangan.dpa_sub set nama = ${nama},
          bidang = case when ${bidang} <> '' then ${bidang} else bidang end,
          pptk = case when ${pptk} <> '' then ${pptk} else pptk end,
          program_kode = case when ${prog} <> '' then ${prog} else program_kode end
        where tahun = ${ta} and kode = ${kode} returning kode`;
      if (!upd.length) {
        if (!baseKodes.has(kode)) throw new HttpError(404, 'Sub kegiatan tidak ditemukan.');
        await sql`insert into ekeuangan.dpa_override (tahun, sub_kode, rek_kode, nama, bidang, pptk, program_kode)
          values (${ta}, ${kode}, '', ${nama}, ${bidang || null}, ${pptk || null}, ${prog || null})
          on conflict (tahun, sub_kode, rek_kode) do update set nama = excluded.nama,
            bidang = coalesce(excluded.bidang, ekeuangan.dpa_override.bidang), pptk = coalesce(excluded.pptk, ekeuangan.dpa_override.pptk),
            program_kode = coalesce(excluded.program_kode, ekeuangan.dpa_override.program_kode), diubah = now()`;
      }
      return json(req, { ok: true });
    }
    if (kode && seg.length === 4 && m === 'DELETE') {
      if (!baseKodes.has(kode) && !(await sql`select 1 from ekeuangan.dpa_sub where tahun = ${ta} and kode = ${kode}`).length) throw new HttpError(404, 'Sub kegiatan tidak ditemukan.');
      if (await usedBySub(kode)) throw new HttpError(409, 'Sub kegiatan sudah dipakai pada baris BKU; hapus/ubah baris BKU-nya dahulu.');
      if (baseKodes.has(kode)) {
        await sql`insert into ekeuangan.dpa_override (tahun, sub_kode, rek_kode, dihapus) values (${ta}, ${kode}, '', true)
          on conflict (tahun, sub_kode, rek_kode) do update set dihapus = true, diubah = now()`;
      } else {
        await sql`delete from ekeuangan.dpa_sub where tahun = ${ta} and kode = ${kode}`;
        await sql`delete from ekeuangan.dpa_rek where tahun = ${ta} and sub_kode = ${kode}`;
      }
      await sql`delete from ekeuangan.dpa_rincian where tahun = ${ta} and sub_kode = ${kode}`;
      await sql`delete from ekeuangan.dpa_kelompok where tahun = ${ta} and sub_kode = ${kode}`;
      return json(req, { ok: true });
    }
    if (kode && seg[4] === 'rekening') {
      const isManualSub = (await sql`select 1 from ekeuangan.dpa_sub where tahun = ${ta} and kode = ${kode}`).length > 0;
      if (!baseKodes.has(kode) && !isManualSub) throw new HttpError(404, 'Sub kegiatan tidak ditemukan.');
      if (seg.length === 5 && m === 'POST') {
        const b = await body();
        const r = { kode: str(b.kode, 40), nama: str(b.nama, 300), pagu: money(b.pagu) };
        if (!/^5(\.\d+)+$/.test(r.kode) || !r.nama || r.pagu <= 0) throw new HttpError(400, 'Data rekening tidak valid.');
        const sub = base.subkegiatan.find((s: Any) => s.kode === kode);
        if (sub?.belanja.some((x: Any) => x.kode === r.kode)
          || (await sql`select 1 from ekeuangan.dpa_rek where tahun = ${ta} and sub_kode = ${kode} and kode = ${r.kode}`).length) {
          throw new HttpError(409, `Rekening ${r.kode} sudah ada pada sub kegiatan ini.`);
        }
        await sql`insert into ekeuangan.dpa_rek (tahun, sub_kode, kode, nama, pagu, dibuat_oleh)
          values (${ta}, ${kode}, ${r.kode}, ${r.nama}, ${r.pagu}, ${me.id})`;
        await saveVs(ta, kode, r.kode, Number(b.vol) || 0, str(b.sat, 40), me.id);
        return json(req, { ok: true }, 201);
      }
      const rek = seg[5];
      const baseSub = base.subkegiatan.find((x: Any) => x.kode === kode);
      const inBase = !!baseSub?.belanja.some((x: Any) => x.kode === rek);
      const inManual = (await sql`select 1 from ekeuangan.dpa_rek where tahun = ${ta} and sub_kode = ${kode} and kode = ${rek}`).length > 0;
      if (seg.length >= 6 && !inBase && !inManual) throw new HttpError(404, 'Rekening tidak ditemukan.');
      if (seg.length === 6 && m === 'PUT') {
        const b = await body();
        if (b.nama === undefined && b.pagu === undefined && ('vol' in b || 'sat' in b)) {
          // hanya koefisien (volume) & satuan: tidak menyentuh uraian/pagu DPA
          await saveVs(ta, kode, rek, Number(b.vol) || 0, str(b.sat, 40), me.id);
          return json(req, { ok: true });
        }
        const nama = str(b.nama, 300), pagu = money(b.pagu);
        if (!nama || pagu <= 0) throw new HttpError(400, 'Uraian dan pagu rekening wajib diisi (pagu > 0).');
        if (inManual) await sql`update ekeuangan.dpa_rek set nama = ${nama}, pagu = ${pagu} where tahun = ${ta} and sub_kode = ${kode} and kode = ${rek}`;
        else await sql`insert into ekeuangan.dpa_override (tahun, sub_kode, rek_kode, nama, pagu) values (${ta}, ${kode}, ${rek}, ${nama}, ${pagu})
          on conflict (tahun, sub_kode, rek_kode) do update set nama = excluded.nama, pagu = excluded.pagu, dihapus = false, diubah = now()`;
        if ('vol' in b || 'sat' in b) await saveVs(ta, kode, rek, Number(b.vol) || 0, str(b.sat, 40), me.id);
        return json(req, { ok: true });
      }
      if (seg.length === 6 && m === 'DELETE') {
        if (await usedByRek(kode, rek)) throw new HttpError(409, 'Rekening sudah dipakai pada baris BKU; hapus/ubah baris BKU-nya dahulu.');
        if (isManualSub) {
          const n = await sql`select count(*)::int as n from ekeuangan.dpa_rek where tahun = ${ta} and sub_kode = ${kode}`;
          if (n[0].n <= 1) throw new HttpError(400, 'Sub kegiatan manual minimal memiliki satu rekening. Hapus sub kegiatannya bila perlu.');
        }
        if (inManual) await sql`delete from ekeuangan.dpa_rek where tahun = ${ta} and sub_kode = ${kode} and kode = ${rek}`;
        else await sql`insert into ekeuangan.dpa_override (tahun, sub_kode, rek_kode, dihapus) values (${ta}, ${kode}, ${rek}, true)
          on conflict (tahun, sub_kode, rek_kode) do update set dihapus = true, diubah = now()`;
        await sql`delete from ekeuangan.dpa_rincian where tahun = ${ta} and sub_kode = ${kode} and rek_kode = ${rek}`;
        await sql`delete from ekeuangan.dpa_kelompok where tahun = ${ta} and sub_kode = ${kode} and rek_kode = ${rek}`;
        await delVs(ta, kode, rek);
        return json(req, { ok: true });
      }
      // rincian belanja (kelompok) di bawah rekening; rincian objek belanja berada di dalamnya
      if (seg[6] === 'kelompok') {
        const nm = async () => { const nama = str((await body()).nama, 300); if (!nama) throw new HttpError(400, 'Nama rincian belanja wajib diisi.'); return nama; };
        if (seg.length === 7 && m === 'POST') {
          const nama = await nm(), id = crypto.randomUUID();
          await sql`insert into ekeuangan.dpa_kelompok (id, tahun, sub_kode, rek_kode, nama, dibuat_oleh) values (${id}, ${ta}, ${kode}, ${rek}, ${nama}, ${me.id})`;
          return json(req, { ok: true, id }, 201);
        }
        if (seg.length === 8 && m === 'PUT') {
          const nama = await nm();
          const u = await sql`update ekeuangan.dpa_kelompok set nama = ${nama} where id = ${seg[7]} and sub_kode = ${kode} and rek_kode = ${rek} returning id`;
          if (!u.length) throw new HttpError(404, 'Rincian belanja tidak ditemukan.');
          return json(req, { ok: true });
        }
        if (seg.length === 8 && m === 'DELETE') {
          const d = await sql`delete from ekeuangan.dpa_kelompok where id = ${seg[7]} and sub_kode = ${kode} and rek_kode = ${rek} returning id`;
          if (!d.length) throw new HttpError(404, 'Rincian belanja tidak ditemukan.');
          await sql`delete from ekeuangan.dpa_rincian where kelompok_id = ${seg[7]}`;
          return json(req, { ok: true });
        }
      }
      // rincian objek belanja: uraian, koefisien, satuan, harga satuan (total = koefisien x harga satuan)
      if (seg[6] === 'rincian') {
        const readR = async () => {
          const b = await body();
          const r = { kelompokId: b.kelompokId ? String(b.kelompokId) : null, uraian: str(b.uraian, 300), spesifikasi: str(b.spesifikasi, 1000), koefisien: Number(b.koefisien), satuan: str(b.satuan, 40), hargaSatuan: money(b.hargaSatuan) };
          if (!r.uraian || !r.satuan) throw new HttpError(400, 'Uraian dan satuan wajib diisi.');
          if (!Number.isFinite(r.koefisien) || r.koefisien <= 0) throw new HttpError(400, 'Koefisien harus lebih dari 0.');
          if (r.hargaSatuan < 0) throw new HttpError(400, 'Harga satuan tidak boleh negatif.');
          if (r.kelompokId && !(await sql`select 1 from ekeuangan.dpa_kelompok where id = ${r.kelompokId} and sub_kode = ${kode} and rek_kode = ${rek}`).length) throw new HttpError(400, 'Rincian belanja (kelompok) tidak ditemukan.');
          return r;
        };
        if (seg.length === 7 && m === 'POST') {
          const r = await readR();
          const id = crypto.randomUUID();
          await sql`insert into ekeuangan.dpa_rincian (id, tahun, sub_kode, rek_kode, kelompok_id, uraian, spesifikasi, koefisien, satuan, harga_satuan, dibuat_oleh)
            values (${id}, ${ta}, ${kode}, ${rek}, ${r.kelompokId}, ${r.uraian}, ${r.spesifikasi}, ${r.koefisien}, ${r.satuan}, ${r.hargaSatuan}, ${me.id})`;
          return json(req, { ok: true, id }, 201);
        }
        if (seg.length === 8 && m === 'PUT') {
          const r = await readR();
          const upd = await sql`update ekeuangan.dpa_rincian set kelompok_id = ${r.kelompokId}, uraian = ${r.uraian}, spesifikasi = ${r.spesifikasi}, koefisien = ${r.koefisien}, satuan = ${r.satuan}, harga_satuan = ${r.hargaSatuan}
            where id = ${seg[7]} and sub_kode = ${kode} and rek_kode = ${rek} returning id`;
          if (!upd.length) throw new HttpError(404, 'Rincian tidak ditemukan.');
          return json(req, { ok: true });
        }
        if (seg.length === 8 && m === 'DELETE') {
          const del = await sql`delete from ekeuangan.dpa_rincian where id = ${seg[7]} and sub_kode = ${kode} and rek_kode = ${rek} returning id`;
          if (!del.length) throw new HttpError(404, 'Rincian tidak ditemukan.');
          return json(req, { ok: true });
        }
      }
    }
  }

  // ----- penatausahaan / BKU
  if (seg[1] === 'penatausahaan' && seg[2] === 'bku') {
    requireRole(me, WRITE_ROLES);
    const readRow = async () => {
      const b = await body();
      const r = {
        tanggal: toDmy(str(b.tanggal, 20)), uraian: str(b.uraian, 500), kode: str(b.kode, 100),
        penerimaan: Math.max(0, int(b.penerimaan)), pengeluaran: Math.max(0, int(b.pengeluaran)),
      };
      if (!r.tanggal || !r.uraian) throw new HttpError(400, 'Tanggal dan uraian wajib diisi.');
      if ((r.penerimaan > 0) === (r.pengeluaran > 0)) throw new HttpError(400, 'Isi salah satu: penerimaan atau pengeluaran.');
      return r;
    };
    const key = seg[3];
    if (!key && m === 'POST') {
      const r = await readRow();
      const base = await loadBase();
      const row = await sql.begin(async (tx: Any) => {
        const st = await tx`update ekeuangan.settings
          set bku_next_no = greatest(coalesce(bku_next_no, 0), ${Number(base.bkuNextNo) || 0}) + 1
          where id = 1 returning bku_next_no - 1 as no`;
        const no = Number(st[0].no);
        const noBku = `${BKU_PREFIX}/${base.meta?.tahun || new Date().getFullYear()}/${no}`;
        const id = `M-${crypto.randomUUID()}`;
        await tx`insert into ekeuangan.bku_manual (id, no_bku, tanggal, uraian, kode, penerimaan, pengeluaran, dibuat_oleh)
          values (${id}, ${noBku}, ${r.tanggal}, ${r.uraian}, ${r.kode}, ${r.penerimaan}, ${r.pengeluaran}, ${me.id})`;
        return { id, noBku, ...r, manual: true, source: 'manual' };
      });
      return json(req, { ok: true, row }, 201);
    }
    if (key && m === 'PUT') {
      const r = await readRow();
      const upd = await sql`update ekeuangan.bku_manual set tanggal = ${r.tanggal}, uraian = ${r.uraian}, kode = ${r.kode},
        penerimaan = ${r.penerimaan}, pengeluaran = ${r.pengeluaran} where id = ${key} returning id, no_bku`;
      if (upd.length) return json(req, { ok: true, row: { id: key, noBku: upd[0].no_bku, ...r } });
      const base = await loadBase();
      const b = base.bku.find((x: Any) => (x.id || x.noBku) === key);
      if (!b) throw new HttpError(404, 'Transaksi tidak ditemukan.');
      await sql`insert into ekeuangan.bku_edit (id, tanggal, uraian, kode, penerimaan, pengeluaran, diubah_oleh)
        values (${key}, ${r.tanggal}, ${r.uraian}, ${r.kode}, ${r.penerimaan}, ${r.pengeluaran}, ${me.id})
        on conflict (id) do update set tanggal = excluded.tanggal, uraian = excluded.uraian, kode = excluded.kode,
          penerimaan = excluded.penerimaan, pengeluaran = excluded.pengeluaran, diubah_oleh = excluded.diubah_oleh, diubah = now()`;
      return json(req, { ok: true, row: { id: key, noBku: b.noBku, ...r } });
    }
    if (key && m === 'DELETE') {
      const del = await sql`delete from ekeuangan.bku_manual where id = ${key} or no_bku = ${key} returning id`;
      if (del.length) return json(req, { ok: true });
      const base = await loadBase();
      if (!base.bku.some((x: Any) => (x.id || x.noBku) === key)) throw new HttpError(404, 'Transaksi tidak ditemukan.');
      await sql`insert into ekeuangan.bku_deleted (id, dihapus_oleh) values (${key}, ${me.id}) on conflict (id) do nothing`;
      return json(req, { ok: true });
    }
  }

  // ----- penatausahaan / IBKU (input BKU per baris, kolom sama dengan sheet IBKU Excel)
  if (seg[1] === 'penatausahaan' && seg[2] === 'ibku') {
    const sub = seg[3];
    if (!sub && m === 'GET') {
      const bulan = url.searchParams.get('bulan');
      const bpp = bppBagian(me);
      const pen = bpp || url.searchParams.get('pencatat');
      const ib = await loadIbku();
      const periode = ibkuPeriode(ib.lines, bulan || allBulan(ib).pop());
      let lines = ib.lines.filter((l) => String(l.tanggal).slice(0, 7) === periode);
      if (pen && pen !== 'ALL') lines = lines.filter((l) => (pen === 'BP' ? l.pencatat === BP_NAME : l.pencatat === pen));
      const scP = await pptkScope(me);
      if (scP) lines = lines.filter((l) => scP.has(String(l.kodeDpa)));
      return json(req, { periode, bulan: allBulan(ib), periodeKosong: ib.extra, pencatat: bpp ? [bpp] : [...new Set(ib.lines.map((l) => l.pencatat))].sort(), lines });
    }
    requireRole(me, WRITE_ROLES);
    const bppB = bppBagian(me);
    if (sub === 'periode') {
      if (bppB) throw new HttpError(403, 'Periode BKU hanya dapat diatur oleh Bendahara Pengeluaran atau administrator.');
      const b = await body();
      const ymv = String(b.periode || url.searchParams.get('periode') || '');
      const mt = ymv.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
      if (!mt || +mt[1] < 2000 || +mt[1] > 2100) throw new HttpError(400, 'Periode tidak valid (format yyyy-mm).');
      const ib = await loadIbku();
      const all = allBulan(ib);
      if (m === 'POST') {
        if (!ib.lines.length) throw new HttpError(400, 'Belum ada baris BKU sebagai dasar saldo awal.');
        if (all.includes(ymv)) throw new HttpError(409, 'Periode tersebut sudah ada.');
        const last = all[all.length - 1];
        const [ly, lm] = last.split('-').map(Number);
        const next = lm === 12 ? `${ly + 1}-01` : `${ly}-${String(lm + 1).padStart(2, '0')}`;
        if (ymv !== next) throw new HttpError(400, `Periode berikutnya harus ${next}. Periode dibuat berurutan agar saldo awal terbawa dari bulan sebelumnya.`);
        await sql`insert into ekeuangan.ibku_periode (ym, dibuat_oleh) values (${ymv}, ${me.id})`;
        return json(req, { ok: true, periode: ymv }, 201);
      }
      if (m === 'DELETE') {
        if (!ib.extra.includes(ymv)) throw new HttpError(404, 'Periode tidak ditemukan atau sudah berisi baris BKU.');
        if (ib.lines.some((l) => String(l.tanggal).slice(0, 7) === ymv)) throw new HttpError(409, 'Periode sudah berisi baris BKU; hapus barisnya dahulu.');
        if (all[all.length - 1] !== ymv) throw new HttpError(409, 'Hanya periode terakhir yang dapat dihapus.');
        await sql`delete from ekeuangan.ibku_periode where ym = ${ymv}`;
        return json(req, { ok: true });
      }
    }
    if (sub === 'kunci-saldo-awal' && m === 'POST') {
      requireRole(me, ['admin']);
      const [base, ib] = await Promise.all([loadBase(), loadIbku()]);
      if (!ib.lines.length) throw new HttpError(400, 'Belum ada baris IBKU.');
      const opening = computeIbkuOpening(base, ib.lines, ibkuPeriode(ib.lines));
      await sql`update ekeuangan.settings set ibku_opening = ${sql.json(opening)} where id = 1`;
      return json(req, { ok: true, subKegiatan: Object.keys(opening).length });
    }
    const readLine = async () => {
      const b = await body();
      const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(String(b.tanggal || '')) ? String(b.tanggal) : '';
      const r = {
        noBku: str(b.noBku, 60), tanggal, uraian: str(b.uraian, 800), jumlah: Math.max(0, int(b.jumlah)), kategori: str(b.kategori, 60),
        mk: str(b.mk, 1).toUpperCase(), kodeDpa: str(b.kodeDpa, 40), kodeBelanja: str(b.kodeBelanja, 40), jenisDana: str(b.jenisDana, 20),
        pencatat: str(b.pencatat, 120) || BP_NAME, spmNo: str(b.spmNo, 120), spmTgl: /^\d{4}-\d{2}-\d{2}$/.test(String(b.spmTgl || '')) ? String(b.spmTgl) : null,
        sp2dNo: str(b.sp2dNo, 120), sp2dTgl: /^\d{4}-\d{2}-\d{2}$/.test(String(b.sp2dTgl || '')) ? String(b.sp2dTgl) : null, noCek: str(b.noCek, 80),
        nilaiSp2d: Math.max(0, int(b.nilaiSp2d)), nilaiSpjPajak: Math.max(0, int(b.nilaiSpjPajak)), ntpn: str(b.ntpn, 40), billing: str(b.billing, 40),
        kodeAkun: str(b.kodeAkun, 20), kodeJenisPajak: str(b.kodeJenisPajak, 20), rekanan: str(b.rekanan, 200), npwp: str(b.npwp, 40), sppdId: str(b.sppdId, 60) || null,
      };
      if (bppB) r.pencatat = bppB;
      if (!r.tanggal) throw new HttpError(400, 'Tanggal wajib diisi.');
      if (!IBKU_KATEGORI.includes(r.kategori)) throw new HttpError(400, 'Kategori transaksi tidak dikenal.');
      if (r.mk !== 'M' && r.mk !== 'K') throw new HttpError(400, 'M/K harus M (penerimaan) atau K (pengeluaran).');
      if (!(r.jumlah > 0) && !r.sppdId) throw new HttpError(400, 'Jumlah harus lebih dari 0.');
      if (BELANJA_KAT.has(r.kategori) && (!r.kodeDpa || !r.kodeBelanja)) throw new HttpError(400, 'Kode DPA dan Kode Belanja wajib untuk transaksi belanja.');
      if (r.jenisDana && !(r.jenisDana in JENIS_KEY)) throw new HttpError(400, 'Jenis dana harus UP/GU, TU, LSG, LSB SKPD, atau LSB.');
      return { r, pasangan: b.pasangan === true };
    };
    // nomor bukti otomatis: lanjutkan nomor terakhir pencatat yang sama (angka paling belakang)
    const nextNo = async (tx: Any, pencatat: string, tahun: string) => {
      const last = await tx`select no_bku from ekeuangan.bku_line where pencatat = ${pencatat} order by urut desc limit 1`;
      const mm = last[0] ? String(last[0].no_bku).match(/^(.*?)(\d+)$/) : null;
      if (mm) return `${mm[1]}${String(Number(mm[2]) + 1).padStart(mm[2].length, '0')}`;
      return `${BKU_PREFIX}/${tahun}/1`;
    };
    const insertLine = async (tx: Any, r: Any, noBku: string) => {
      const id = `L-${crypto.randomUUID()}`;
      await tx`insert into ekeuangan.bku_line (id, no_bku, tanggal, uraian, jumlah, kategori, mk, kode_dpa, kode_belanja, jenis_dana, pencatat,
        spm_no, spm_tgl, sp2d_no, sp2d_tgl, no_cek, nilai_sp2d, nilai_spj_pajak, ntpn, billing, kode_akun, kode_jenis_pajak, rekanan, npwp, sppd_id, dibuat_oleh)
        values (${id}, ${noBku}, ${r.tanggal}, ${r.uraian}, ${r.jumlah}, ${r.kategori}, ${r.mk}, ${r.kodeDpa}, ${r.kodeBelanja}, ${r.jenisDana}, ${r.pencatat},
        ${r.spmNo}, ${r.spmTgl}, ${r.sp2dNo}, ${r.sp2dTgl}, ${r.noCek}, ${r.nilaiSp2d}, ${r.nilaiSpjPajak}, ${r.ntpn}, ${r.billing}, ${r.kodeAkun}, ${r.kodeJenisPajak},
        ${r.rekanan}, ${r.npwp}, ${r.sppdId}, ${me.id})`;
      return { id, noBku, ...r };
    };
    if (!sub && m === 'POST') {
      const { r, pasangan } = await readLine();
      const created = await sql.begin(async (tx: Any) => {
        const out: Any[] = [];
        const no1 = r.noBku || await nextNo(tx, r.pencatat, r.tanggal.slice(0, 4));
        out.push(await insertLine(tx, r, no1));
        if (pasangan && PAJAK_KAT.has(r.kategori) && r.mk === 'M') {
          const mm = no1.match(/^(.*?)(\d+)$/);
          const no2 = mm ? `${mm[1]}${String(Number(mm[2]) + 1).padStart(mm[2].length, '0')}` : `${no1}-K`;
          out.push(await insertLine(tx, { ...r, mk: 'K' }, no2));
        }
        return out;
      });
      return json(req, { ok: true, rows: created }, 201);
    }
    if (sub && m === 'PUT') {
      const { r } = await readLine();
      if (bppB && !(await sql`select 1 from ekeuangan.bku_line where id = ${sub} and pencatat = ${bppB}`).length) throw new HttpError(403, 'Baris ini bukan milik buku bidang Anda.');
      const upd = await sql`update ekeuangan.bku_line set no_bku = coalesce(nullif(${r.noBku}, ''), no_bku), tanggal = ${r.tanggal}, uraian = ${r.uraian}, jumlah = ${r.jumlah},
        kategori = ${r.kategori}, mk = ${r.mk}, kode_dpa = ${r.kodeDpa}, kode_belanja = ${r.kodeBelanja}, jenis_dana = ${r.jenisDana}, pencatat = ${r.pencatat},
        spm_no = ${r.spmNo}, spm_tgl = ${r.spmTgl}, sp2d_no = ${r.sp2dNo}, sp2d_tgl = ${r.sp2dTgl}, no_cek = ${r.noCek}, nilai_sp2d = ${r.nilaiSp2d},
        nilai_spj_pajak = ${r.nilaiSpjPajak}, ntpn = ${r.ntpn}, billing = ${r.billing}, kode_akun = ${r.kodeAkun}, kode_jenis_pajak = ${r.kodeJenisPajak},
        rekanan = ${r.rekanan}, npwp = ${r.npwp}, sppd_id = ${r.sppdId}, diubah = now(), diubah_oleh = ${me.id} where id = ${sub} returning id`;
      if (!upd.length) throw new HttpError(404, 'Baris IBKU tidak ditemukan.');
      return json(req, { ok: true });
    }
    if (sub && m === 'DELETE') {
      if (bppB && !(await sql`select 1 from ekeuangan.bku_line where id = ${sub} and pencatat = ${bppB}`).length) throw new HttpError(403, 'Baris ini bukan milik buku bidang Anda.');
      const del = await sql`delete from ekeuangan.bku_line where id = ${sub} returning id`;
      if (!del.length) throw new HttpError(404, 'Baris IBKU tidak ditemukan.');
      return json(req, { ok: true });
    }
  }

  // ----- penatausahaan / SPPD (master perjalanan dinas, terpisah dari input BKU)
  if (seg[1] === 'penatausahaan' && seg[2] === 'sppd') {
    const key = seg[3];
    const bkuDpaOfSppd = async () => {
      const rs = await sql`select sppd_id, kode_dpa from ekeuangan.bku_line where sppd_id is not null and kode_dpa <> ''`;
      return new Map<string, string>(rs.map((r: Any) => [String(r.sppd_id), String(r.kode_dpa)]));
    };
    const sppdRow = (r: Any) => ({
      id: r.id, jenis: r.jenis, noBku: r.no_bku, namaPegawai: r.nama_pegawai, keperluan: r.keperluan, instansiTujuan: r.instansi_tujuan, kotaTujuan: r.kota_tujuan,
      sptNo: r.spt_no, sptTgl: iso(r.spt_tgl), sppdNo: r.sppd_no, berangkat: iso(r.berangkat), kembali: iso(r.kembali), uangHarian: Number(r.uang_harian),
      bayar30: !!r.bayar_30, transportDarat: Number(r.transport_darat), transportLaut: Number(r.transport_laut), transportTaksi: Number(r.transport_taksi),
      kontribusi: Number(r.kontribusi), representasi: Number(r.representasi), hotel: r.hotel || {}, tiket: r.tiket || {},
      status: r.status || 'Menunggu', statusBayar: r.status_bayar || 'Belum', catatanStatus: r.catatan_status || '', laporan: r.laporan || {},
      dibuat: r.dibuat ? new Date(r.dibuat).toISOString() : '',
    });
    if (!key && m === 'GET') {
      const rows = await sql`select * from ekeuangan.sppd order by berangkat nulls last, urut`;
      const scS = await rfkScope(me);
      let out = rows.map(sppdRow);
      if (scS) { // sub kegiatan SPPD = isian laporan, atau kode DPA baris BKU yang terhubung (sama seperti tampilan klien)
        const dpa = await bkuDpaOfSppd();
        out = out.filter((x: Any) => scS.has(String(x.laporan?.subKode || dpa.get(String(x.id)) || '')));
      }
      return json(req, { rows: out });
    }
    // Pimpinan (Kadis, peran viewer) hanya boleh menyetujui/menolak SPT (ubah status)
    requireRole(me, key && seg[4] === 'status' && m === 'PUT' ? [...WRITE_ROLES, 'viewer'] : [...WRITE_ROLES]);
    if (key && me.role === 'bpp') { // BPP hanya boleh mengubah SPPD milik bidangnya
      const scG = (await rfkScope(me))!;
      const row = (await sql`select laporan from ekeuangan.sppd where id = ${key}`)[0];
      if (row) {
        const eff = String(row.laporan?.subKode || (await bkuDpaOfSppd()).get(String(key)) || '');
        if (!scG.has(eff)) throw new HttpError(403, 'SPPD ini bukan milik bidang Anda.');
      }
    }
    if (key && seg[4] === 'status' && m === 'PUT') {
      const b = await body();
      const st = ['Menunggu', 'Disetujui', 'Ditolak'].includes(b.status) ? b.status : null;
      const sb = ['Belum', 'Dibayar'].includes(b.statusBayar) ? b.statusBayar : null;
      const upd = await sql`update ekeuangan.sppd set status = coalesce(${st}, status), status_bayar = coalesce(${sb}, status_bayar),
        catatan_status = ${str(b.catatan, 500)}, diubah = now(), diubah_oleh = ${me.id} where id = ${key} returning id`;
      if (!upd.length) throw new HttpError(404, 'Data SPPD tidak ditemukan.');
      return json(req, { ok: true });
    }
    if (key && seg[4] === 'laporan' && m === 'PUT') {
      const b = await body();
      if (me.role === 'bpp' && str(b.subKode, 40) && !(await rfkScope(me))!.has(str(b.subKode, 40))) throw new HttpError(403, 'Sub kegiatan itu bukan milik bidang Anda.');
      const lap = {
        ringkasan: str(b.ringkasan, 4000), hasil: str(b.hasil, 4000), tindakLanjut: str(b.tindakLanjut, 4000), kesimpulan: str(b.kesimpulan, 4000),
        verifikasi: ['Belum Ada', 'Menunggu Verifikasi', 'Diverifikasi', 'Perlu Perbaikan'].includes(b.verifikasi) ? b.verifikasi : 'Menunggu Verifikasi',
        ttdSpt: str(b.ttdSpt, 160),
        pegUrut: Math.max(0, Math.min(999, Math.trunc(Number(b.pegUrut)) || 0)),
        ttdNd: str(b.ttdNd, 160),
        ttdJenis: b.ttdJenis === 'tte' ? 'tte' : 'basah',
        subKode: str(b.subKode, 40),
        ttdJenisSpt: b.ttdJenisSpt === 'tte' ? 'tte' : 'basah',
        notaNo: str(b.notaNo, 120), notaTgl: /^\d{4}-\d{2}-\d{2}$/.test(String(b.notaTgl || '')) ? String(b.notaTgl) : '',
        dasar: (Array.isArray(b.dasar) ? b.dasar : []).slice(0, 10).map((x: unknown) => str(x, 500)).filter(Boolean),
        catatan: str(b.catatan, 500), tanggal: /^\d{4}-\d{2}-\d{2}$/.test(String(b.tanggal || '')) ? String(b.tanggal) : new Date().toISOString().slice(0, 10),
      };
      const upd = await sql`update ekeuangan.sppd set laporan = ${sql.json(lap)}, diubah = now(), diubah_oleh = ${me.id} where id = ${key} returning id`;
      if (!upd.length) throw new HttpError(404, 'Data SPPD tidak ditemukan.');
      return json(req, { ok: true });
    }
    const readSppd = async () => {
      const b = await body();
      const d = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
      const obj = (v: unknown, keys: string[]) => Object.fromEntries(keys.map((k) => [k, str((v as Any)?.[k], 200)]));
      const flight = (v: unknown) => obj(v, ['asal', 'tujuan', 'harga', 'tanggal', 'maskapai', 'kode', 'kursi', 'booking', 'noTiket']);
      const r = {
        jenis: b.jenis === 'luar' ? 'luar' : 'dalam', noBku: str(b.noBku, 60), namaPegawai: str(b.namaPegawai, 200), keperluan: str(b.keperluan, 800),
        instansiTujuan: str(b.instansiTujuan, 300), kotaTujuan: str(b.kotaTujuan, 200), sptNo: str(b.sptNo, 120), sptTgl: d(b.sptTgl), sppdNo: str(b.sppdNo, 120),
        berangkat: d(b.berangkat), kembali: d(b.kembali), uangHarian: Math.max(0, int(b.uangHarian)), bayar30: b.bayar30 === true,
        transportDarat: Math.max(0, int(b.transportDarat)), transportLaut: Math.max(0, int(b.transportLaut)), transportTaksi: Math.max(0, int(b.transportTaksi)),
        kontribusi: Math.max(0, int(b.kontribusi)), representasi: Math.max(0, int(b.representasi)),
        hotel: obj(b.hotel, ['menginap', 'nama', 'alamat', 'checkin', 'checkout', 'kamar', 'perMalam']),
        tiket: { pergi: flight((b.tiket as Any)?.pergi), pulang: flight((b.tiket as Any)?.pulang) },
      };
      if (!r.namaPegawai) throw new HttpError(400, 'Nama pegawai wajib diisi.');
      if (r.berangkat && r.kembali && r.kembali < r.berangkat) throw new HttpError(400, 'Tanggal kembali tidak boleh sebelum tanggal berangkat.');
      return r;
    };
    if (!key && m === 'POST') {
      const r = await readSppd();
      const id = `S-${crypto.randomUUID()}`;
      await sql`insert into ekeuangan.sppd (id, jenis, no_bku, nama_pegawai, keperluan, instansi_tujuan, kota_tujuan, spt_no, spt_tgl, sppd_no, berangkat, kembali,
        uang_harian, bayar_30, transport_darat, transport_laut, transport_taksi, kontribusi, representasi, hotel, tiket, dibuat_oleh)
        values (${id}, ${r.jenis}, ${r.noBku}, ${r.namaPegawai}, ${r.keperluan}, ${r.instansiTujuan}, ${r.kotaTujuan}, ${r.sptNo}, ${r.sptTgl}, ${r.sppdNo}, ${r.berangkat}, ${r.kembali},
        ${r.uangHarian}, ${r.bayar30}, ${r.transportDarat}, ${r.transportLaut}, ${r.transportTaksi}, ${r.kontribusi}, ${r.representasi}, ${sql.json(r.hotel)}, ${sql.json(r.tiket)}, ${me.id})`;
      return json(req, { ok: true, id }, 201);
    }
    if (key && m === 'PUT') {
      const r = await readSppd();
      const upd = await sql`update ekeuangan.sppd set jenis = ${r.jenis}, no_bku = ${r.noBku}, nama_pegawai = ${r.namaPegawai}, keperluan = ${r.keperluan},
        instansi_tujuan = ${r.instansiTujuan}, kota_tujuan = ${r.kotaTujuan}, spt_no = ${r.sptNo}, spt_tgl = ${r.sptTgl}, sppd_no = ${r.sppdNo}, berangkat = ${r.berangkat},
        kembali = ${r.kembali}, uang_harian = ${r.uangHarian}, bayar_30 = ${r.bayar30}, transport_darat = ${r.transportDarat}, transport_laut = ${r.transportLaut},
        transport_taksi = ${r.transportTaksi}, kontribusi = ${r.kontribusi}, representasi = ${r.representasi}, hotel = ${sql.json(r.hotel)}, tiket = ${sql.json(r.tiket)},
        diubah = now(), diubah_oleh = ${me.id} where id = ${key} returning id`;
      if (!upd.length) throw new HttpError(404, 'Data SPPD tidak ditemukan.');
      return json(req, { ok: true });
    }
    if (key && m === 'DELETE') {
      const del = await sql`delete from ekeuangan.sppd where id = ${key} returning id`;
      if (!del.length) throw new HttpError(404, 'Data SPPD tidak ditemukan.');
      await sql`update ekeuangan.bku_line set sppd_id = null where sppd_id = ${key}`;
      return json(req, { ok: true });
    }
  }

  // ----- SPPD: data master (pegawai, tujuan, standar biaya)
  if (seg[1] === 'penatausahaan' && seg[2] === 'sppd-master') {
    const kind = seg[3], id = seg[4];
    const idn = id ? Number(id) : 0;
    const BIAYA = ['transport', 'penginapan', 'harian', 'representatif', 'tiket', 'batas'];
    const kinds = ['pegawai', 'tujuan', 'standar', 'ttd', ...BIAYA];
    const isB = BIAYA.includes(kind);
    if (!kinds.includes(kind)) throw new HttpError(404, 'Data master tidak dikenal.');
    if (!id && m === 'GET') {
      if (isB) {
        const br = await sql`select * from ekeuangan.sppd_biaya where kind = ${kind} order by tujuan, tingkat`;
        return json(req, { rows: br.map((r: Any) => ({ id: Number(r.id), tujuan: r.tujuan, jenis: r.jenis, tingkat: r.tingkat, nilai: Number(r.nilai ?? 0) })) });
      }
      const rows = kind === 'pegawai' ? await sql`select * from ekeuangan.sppd_pegawai order by (urut = 0), urut, id`
        : kind === 'tujuan' ? await sql`select * from ekeuangan.sppd_tujuan order by nama`
        : kind === 'ttd' ? await sql`select * from ekeuangan.sppd_ttd order by (urut = 0), urut, id`
        : await sql`select * from ekeuangan.sppd_standar order by kota`;
      return json(req, { rows: rows.map((r: Any) => ({
        id: Number(r.id), urut: Number(r.urut ?? 0), nama: r.nama, nip: r.nip, pangkat: r.pangkat, jabatan1: r.jabatan1, jabatan2: r.jabatan2, golongan: r.golongan, jabatan: r.jabatan, unit: r.unit,
        jenis: r.jenis, provinsi: r.provinsi, kota: r.kota, uangHarian: Number(r.uang_harian ?? 0), penginapan: Number(r.penginapan ?? 0), transport: Number(r.transport ?? 0),
      })) });
    }
    requireRole(me, WRITE_ROLES);
    const jenisOf = (v: unknown) => (v === 'luar' ? 'luar' : 'dalam');
    if (!id && m === 'POST') {
      const b = await body();
      if (isB) {
        if (!str(b.tujuan, 200)) throw new HttpError(400, 'Tujuan wajib diisi.');
        await sql`insert into ekeuangan.sppd_biaya (kind, tujuan, jenis, tingkat, nilai) values (${kind}, ${str(b.tujuan, 200)}, ${jenisOf(b.jenis)}, ${str(b.tingkat, 100)}, ${Math.max(0, int(b.nilai))})`;
      } else if (kind === 'pegawai') {
        if (!str(b.nama, 200)) throw new HttpError(400, 'Nama pegawai wajib diisi.');
        await sql`insert into ekeuangan.sppd_pegawai (urut, nama, nip, pangkat, golongan, jabatan, unit) values (${int(b.urut) > 0 ? int(b.urut) : Number((await sql`select coalesce(max(urut), 0) + 1 as n from ekeuangan.sppd_pegawai`)[0].n)}, ${str(b.nama, 200)}, ${str(b.nip, 40)}, ${str(b.pangkat, 100)}, ${str(b.golongan, 20)}, ${str(b.jabatan, 200)}, ${str(b.unit, 200)})`;
      } else if (kind === 'ttd') {
        if (!str(b.nama, 200)) throw new HttpError(400, 'Nama penandatangan wajib diisi.');
        await sql`insert into ekeuangan.sppd_ttd (urut, nama, nip, pangkat, jabatan1, jabatan2) values (${int(b.urut) > 0 ? int(b.urut) : Number((await sql`select coalesce(max(urut), 0) + 1 as n from ekeuangan.sppd_ttd`)[0].n)}, ${str(b.nama, 200)}, ${str(b.nip, 40)}, ${str(b.pangkat, 100)}, ${str(b.jabatan1, 200)}, ${str(b.jabatan2, 200)})`;
      } else if (kind === 'tujuan') {
        if (!str(b.nama, 200)) throw new HttpError(400, 'Nama tujuan wajib diisi.');
        await sql`insert into ekeuangan.sppd_tujuan (nama, jenis, provinsi) values (${str(b.nama, 200)}, ${jenisOf(b.jenis)}, ${str(b.provinsi, 100)})`;
      } else {
        if (!str(b.kota, 200)) throw new HttpError(400, 'Kota/tujuan wajib diisi.');
        await sql`insert into ekeuangan.sppd_standar (kota, jenis, uang_harian, penginapan, transport) values (${str(b.kota, 200)}, ${jenisOf(b.jenis)}, ${Math.max(0, int(b.uangHarian))}, ${Math.max(0, int(b.penginapan))}, ${Math.max(0, int(b.transport))})`;
      }
      return json(req, { ok: true }, 201);
    }
    if (id && m === 'PUT') {
      const b = await body();
      let n = 0;
      if (isB) {
        if (!str(b.tujuan, 200)) throw new HttpError(400, 'Tujuan wajib diisi.');
        n = (await sql`update ekeuangan.sppd_biaya set tujuan = ${str(b.tujuan, 200)}, jenis = ${jenisOf(b.jenis)}, tingkat = ${str(b.tingkat, 100)}, nilai = ${Math.max(0, int(b.nilai))} where id = ${idn} and kind = ${kind} returning id`).length;
      } else if (kind === 'pegawai') {
        if (!str(b.nama, 200)) throw new HttpError(400, 'Nama pegawai wajib diisi.');
        n = (await sql`update ekeuangan.sppd_pegawai set urut = ${Math.max(0, int(b.urut))}, nama = ${str(b.nama, 200)}, nip = ${str(b.nip, 40)}, pangkat = ${str(b.pangkat, 100)}, golongan = ${str(b.golongan, 20)}, jabatan = ${str(b.jabatan, 200)}, unit = ${str(b.unit, 200)} where id = ${idn} returning id`).length;
      } else if (kind === 'ttd') {
        if (!str(b.nama, 200)) throw new HttpError(400, 'Nama penandatangan wajib diisi.');
        n = (await sql`update ekeuangan.sppd_ttd set urut = ${Math.max(0, int(b.urut))}, nama = ${str(b.nama, 200)}, nip = ${str(b.nip, 40)}, pangkat = ${str(b.pangkat, 100)}, jabatan1 = ${str(b.jabatan1, 200)}, jabatan2 = ${str(b.jabatan2, 200)} where id = ${idn} returning id`).length;
      } else if (kind === 'tujuan') {
        if (!str(b.nama, 200)) throw new HttpError(400, 'Nama tujuan wajib diisi.');
        n = (await sql`update ekeuangan.sppd_tujuan set nama = ${str(b.nama, 200)}, jenis = ${jenisOf(b.jenis)}, provinsi = ${str(b.provinsi, 100)} where id = ${idn} returning id`).length;
      } else {
        if (!str(b.kota, 200)) throw new HttpError(400, 'Kota/tujuan wajib diisi.');
        n = (await sql`update ekeuangan.sppd_standar set kota = ${str(b.kota, 200)}, jenis = ${jenisOf(b.jenis)}, uang_harian = ${Math.max(0, int(b.uangHarian))}, penginapan = ${Math.max(0, int(b.penginapan))}, transport = ${Math.max(0, int(b.transport))} where id = ${idn} returning id`).length;
      }
      if (!n) throw new HttpError(404, 'Data tidak ditemukan.');
      return json(req, { ok: true });
    }
    if (id && m === 'DELETE') {
      const n = isB ? (await sql`delete from ekeuangan.sppd_biaya where id = ${idn} and kind = ${kind} returning id`).length
        : kind === 'pegawai' ? (await sql`delete from ekeuangan.sppd_pegawai where id = ${idn} returning id`).length
        : kind === 'tujuan' ? (await sql`delete from ekeuangan.sppd_tujuan where id = ${idn} returning id`).length
        : kind === 'ttd' ? (await sql`delete from ekeuangan.sppd_ttd where id = ${idn} returning id`).length
        : (await sql`delete from ekeuangan.sppd_standar where id = ${idn} returning id`).length;
      if (!n) throw new HttpError(404, 'Data tidak ditemukan.');
      return json(req, { ok: true });
    }
  }

  // ----- SPPD: arsip dokumen (file disimpan base64 di database, maks. 3 MB)
  if (seg[1] === 'penatausahaan' && seg[2] === 'sppd-arsip') {
    const id = seg[3];
    const meta = (r: Any) => ({ id: r.id, sppdId: r.sppd_id, nama: r.nama, kategori: r.kategori, tipe: r.tipe, ukuran: Number(r.ukuran), dibuat: r.dibuat });
    if (!id && m === 'GET') {
      const rows = await sql`select id, sppd_id, nama, kategori, tipe, ukuran, dibuat from ekeuangan.sppd_arsip order by dibuat desc`;
      return json(req, { rows: rows.map(meta) });
    }
    if (id && m === 'GET') {
      const r = (await sql`select * from ekeuangan.sppd_arsip where id = ${id}`)[0];
      if (!r) throw new HttpError(404, 'Dokumen tidak ditemukan.');
      return json(req, { ...meta(r), data: r.data });
    }
    requireRole(me, WRITE_ROLES);
    if (!id && m === 'POST') {
      const b = await body();
      const data = String(b.data || '').replace(/^data:[^,]*,/, '');
      if (!str(b.nama, 200) || !data) throw new HttpError(400, 'Nama dan isi dokumen wajib ada.');
      if (!/^[A-Za-z0-9+/=\s]+$/.test(data)) throw new HttpError(400, 'Isi dokumen tidak valid.');
      const ukuran = Math.floor(data.length * 3 / 4);
      if (ukuran > 3 * 1024 * 1024) throw new HttpError(413, 'Ukuran dokumen maksimal 3 MB.');
      const nid = `A-${crypto.randomUUID()}`;
      const sp = str(b.sppdId, 60) || null;
      await sql`insert into ekeuangan.sppd_arsip (id, sppd_id, nama, kategori, tipe, ukuran, data, dibuat_oleh)
        values (${nid}, ${sp}, ${str(b.nama, 200)}, ${str(b.kategori, 60) || 'Lainnya'}, ${str(b.tipe, 100)}, ${ukuran}, ${data}, ${me.id})`;
      return json(req, { ok: true, id: nid }, 201);
    }
    if (id && m === 'DELETE') {
      const n = (await sql`delete from ekeuangan.sppd_arsip where id = ${id} returning id`).length;
      if (!n) throw new HttpError(404, 'Dokumen tidak ditemukan.');
      return json(req, { ok: true });
    }
  }

  // ----- admin / pengguna
  if (seg[1] === 'admin' && seg[2] === 'users') {
    requireRole(me, ['admin']);
    const id = seg[3] ? Number(seg[3]) : null;
    const activeAdmins = async (exceptId: number) =>
      (await sql`select count(*)::int as n from ekeuangan.users where role = 'admin' and aktif and id <> ${exceptId}`)[0].n;

    if (!id && m === 'GET') {
      const rows = await sql`select * from ekeuangan.users order by id`;
      return json(req, { users: rows.map(userJson) });
    }
    if (!id && m === 'POST') {
      const b = await body();
      const u = {
        nama: str(b.nama, 200), username: str(b.username, 60).toLowerCase(), nip: str(b.nip, 40),
        jabatan: str(b.jabatan, 200), role: str(b.role, 20), opd: str(b.opd, 200), aktif: b.aktif !== false,
        bagian: str(b.bagian, 200),
      };
      const pw = String(b.password ?? '');
      if (!u.nama || !/^[a-z0-9._-]{3,60}$/.test(u.username)) throw new HttpError(400, 'Nama wajib diisi; username 3–60 karakter (huruf kecil, angka, titik, minus, garis bawah).');
      if (!ROLES[u.role]) throw new HttpError(400, 'Peran tidak dikenal.');
      if ((u.role === 'bpp' || u.role === 'pptk') && !u.bagian) throw new HttpError(400, u.role === 'pptk' ? 'Pilih nama PPTK untuk akun PPTK.' : 'Pilih bidang untuk akun Bendahara Pengeluaran Pembantu.');
      if (u.role !== 'bpp' && u.role !== 'pptk') u.bagian = '';
      if (pw.length < 8) throw new HttpError(400, 'Kata sandi minimal 8 karakter.');
      try {
        const rows = await sql`insert into ekeuangan.users (nama, username, nip, jabatan, role, bagian, opd, aktif, pass_hash)
          values (${u.nama}, ${u.username}, ${u.nip}, ${u.jabatan}, ${u.role}, ${u.bagian}, ${u.opd}, ${u.aktif},
            extensions.crypt(${pw}, extensions.gen_salt('bf', 10))) returning *`;
        return json(req, { user: userJson(rows[0]) }, 201);
      } catch (e) {
        if (String((e as Error).message).includes('duplicate')) throw new HttpError(409, 'Username sudah dipakai.');
        throw e;
      }
    }
    if (id && seg.length === 4 && m === 'PATCH') {
      const b = await body();
      const cur = (await sql`select * from ekeuangan.users where id = ${id}`)[0];
      if (!cur) throw new HttpError(404, 'Akun tidak ditemukan.');
      const next = {
        nama: b.nama !== undefined ? str(b.nama, 200) : cur.nama,
        username: b.username !== undefined ? str(b.username, 60).toLowerCase() : cur.username,
        nip: b.nip !== undefined ? str(b.nip, 40) : cur.nip,
        jabatan: b.jabatan !== undefined ? str(b.jabatan, 200) : cur.jabatan,
        role: b.role !== undefined ? str(b.role, 20) : cur.role,
        bagian: b.bagian !== undefined ? str(b.bagian, 200) : (cur.bagian || ''),
        opd: b.opd !== undefined ? str(b.opd, 200) : cur.opd,
        aktif: b.aktif !== undefined ? !!b.aktif : cur.aktif,
      };
      if (!next.nama || !/^[a-z0-9._-]{3,60}$/.test(next.username)) throw new HttpError(400, 'Nama/username tidak valid.');
      if (!ROLES[next.role]) throw new HttpError(400, 'Peran tidak dikenal.');
      if ((next.role === 'bpp' || next.role === 'pptk') && !next.bagian) throw new HttpError(400, next.role === 'pptk' ? 'Pilih nama PPTK untuk akun PPTK.' : 'Pilih bidang untuk akun Bendahara Pengeluaran Pembantu.');
      if (next.role !== 'bpp' && next.role !== 'pptk') next.bagian = '';
      if (cur.role === 'admin' && cur.aktif && (next.role !== 'admin' || !next.aktif) && (await activeAdmins(id)) === 0) {
        throw new HttpError(400, 'Akun administrator terakhir tidak dapat dinonaktifkan atau diubah perannya.');
      }
      try {
        const rows = await sql`update ekeuangan.users set nama = ${next.nama}, username = ${next.username}, nip = ${next.nip},
          jabatan = ${next.jabatan}, role = ${next.role}, bagian = ${next.bagian}, opd = ${next.opd}, aktif = ${next.aktif} where id = ${id} returning *`;
        if (!next.aktif) await sql`delete from ekeuangan.sessions where user_id = ${id}`;
        return json(req, { user: userJson(rows[0]) });
      } catch (e) {
        if (String((e as Error).message).includes('duplicate')) throw new HttpError(409, 'Username sudah dipakai.');
        throw e;
      }
    }
    if (id && seg.length === 4 && m === 'DELETE') {
      const cur = (await sql`select * from ekeuangan.users where id = ${id}`)[0];
      if (!cur) throw new HttpError(404, 'Akun tidak ditemukan.');
      if (cur.role === 'admin' && (await activeAdmins(id)) === 0) throw new HttpError(400, 'Akun administrator terakhir tidak dapat dihapus.');
      await sql`delete from ekeuangan.users where id = ${id}`;
      return json(req, { ok: true });
    }
    if (id && seg[4] === 'password' && m === 'POST') {
      const pw = String((await body()).password ?? '');
      if (pw.length < 8) throw new HttpError(400, 'Kata sandi minimal 8 karakter.');
      const rows = await sql`update ekeuangan.users set pass_hash = extensions.crypt(${pw}, extensions.gen_salt('bf', 10))
        where id = ${id} returning id`;
      if (!rows.length) throw new HttpError(404, 'Akun tidak ditemukan.');
      await sql`delete from ekeuangan.sessions where user_id = ${id}`;
      return json(req, { ok: true });
    }
  }

  throw new HttpError(404, 'Endpoint tidak ditemukan');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  try {
    return await handle(req);
  } catch (e) {
    if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
    console.error(e);
    return json(req, { error: 'Terjadi kesalahan pada server. Coba lagi beberapa saat.' }, 500);
  }
});
