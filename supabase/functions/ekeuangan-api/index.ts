// Satu file utuh: tempel seluruh isi file ini di editor Edge Function Supabase (nama fungsi: ekeuangan-api).
// e-finance DLH Kabupaten Bengkalis — API (Supabase Edge Function "ekeuangan-api")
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
// e-finance DLH Bengkalis — penyusun dokumen /api/app.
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
  for (const s of doc.subkegiatan) if (touched.has(s.kode)) refreshSub(s);
  doc.subkegiatan.sort((a: Any, b: Any) => a.kode.localeCompare(b.kode, 'en', { numeric: true }));
  doc.dpaManual = {
    subkegiatan: manual.subs.map((s) => s.kode),
    rekening: manual.reks.map((r) => ({ subKode: r.subKode, kode: r.kode })),
  };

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

  // ---------- BKU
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
  rk.jumlahBku = doc.bku.length;
  if (manual.bkuNextNo) doc.bkuNextNo = Math.max(doc.bkuNextNo || 0, manual.bkuNextNo);

  return doc;
}

// ===== akhir compose.ts =====

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS')
  || 'https://ekeuangan.dlhbengkalis.id,http://127.0.0.1:4120,http://localhost:4120,http://127.0.0.1:4173,http://localhost:4173')
  .split(',').map((s) => s.trim()).filter(Boolean);
const SESSION_HOURS = 8;
const WRITE_ROLES = ['admin', 'bendahara'];
const ROLES: Record<string, string> = {
  admin: 'Administrator', bendahara: 'Bendahara Pengeluaran', pptk: 'PPTK', viewer: 'Pimpinan / Viewer',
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
const int = (v: unknown) => {
  const n = Math.round(Number(String(v ?? '').replace(/[^\d.-]/g, '')));
  return Number.isFinite(n) ? n : 0;
};

function userJson(u: Any) {
  return {
    id: Number(u.id), nama: u.nama, username: u.username, nip: u.nip || '', jabatan: u.jabatan || '',
    role: u.role, roleLabel: ROLES[u.role] || u.role, opd: u.opd || '', aktif: !!u.aktif,
    dibuat: u.dibuat, terakhirMasuk: u.terakhir_masuk,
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
async function loadManual(): Promise<ManualState> {
  const [subs, reks, bkuM, bkuD, bkuE, st] = await Promise.all([
    sql`select * from ekeuangan.dpa_sub order by kode`,
    sql`select * from ekeuangan.dpa_rek order by sub_kode, urut`,
    sql`select * from ekeuangan.bku_manual order by urut`,
    sql`select id from ekeuangan.bku_deleted`,
    sql`select * from ekeuangan.bku_edit`,
    sql`select bku_next_no from ekeuangan.settings where id = 1`,
  ]);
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
    bkuManual: bkuM.map(bkuRow),
    bkuDeleted: bkuD.map((r: Any) => r.id),
    bkuEdits: Object.fromEntries(bkuE.map((r: Any) => {
      const { id, ...rest } = bkuRow({ ...r, no_bku: undefined });
      delete (rest as Any).noBku;
      return [id, rest];
    })),
    bkuNextNo: st[0]?.bku_next_no ?? null,
  };
}
async function loadBase(): Promise<Any> {
  const rows = await sql`select doc from ekeuangan.base_doc where id = 1`;
  if (!rows.length) throw new HttpError(503, 'Data anggaran belum dimuat. Jalankan seed-data.sql di SQL Editor Supabase.');
  return rows[0].doc;
}
async function buildDoc() {
  const [base, manual] = await Promise.all([loadBase(), loadManual()]);
  return compose(base, manual);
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

  if (path === '/api/health') return json(req, { ok: true, app: 'e-finance DLH Bengkalis', time: new Date().toISOString() });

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

  if (path === '/api/app' && m === 'GET') return json(req, await buildDoc());

  // ----- RFK (Laporan Realisasi Fisik dan Keuangan) — hanya baca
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
      return rows[0].doc;
    };
    if (seg.length === 3 && m === 'GET') {
      const master = await loadMaster();
      const rows = await sql`select r.rek_key, r.bulan, r.fisik, r.keuangan, r.diubah, u.nama as oleh
        from ekeuangan.rfk_real r left join ekeuangan.users u on u.id = r.diubah_oleh order by r.rek_key, r.bulan`;
      let last: Any = null;
      for (const r of rows) if (!last || r.diubah > last.diubah) last = r;
      return json(req, {
        master,
        real: rows.map((r: Any) => [r.rek_key, Number(r.bulan), Number(r.fisik), Number(r.keuangan)]),
        terakhir: last ? { diubah: last.diubah, oleh: last.oleh } : null,
      });
    }
    if (seg[3] === 'real' && seg.length === 4 && m === 'PUT') {
      requireRole(me, ['admin', 'bendahara', 'pptk']);
      const b = await body();
      const master = await loadMaster();
      const sub = str(b.sub, 40), tw = Number(b.triwulan);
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
      requireRole(me, ['admin', 'bendahara', 'pptk']);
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

  // ----- penganggaran / DPA
  if (seg[1] === 'penganggaran' && seg[2] === 'dpa') {
    requireRole(me, WRITE_ROLES);
    const base = await loadBase();
    const baseKodes = new Set(base.subkegiatan.map((s: Any) => s.kode));
    const kode = seg[3];

    if (!kode && m === 'POST') {
      const b = await body();
      const k = str(b.kode, 40), nama = str(b.nama, 300), prog = str(b.programKode, 20);
      const bidang = str(b.bidang, 200), pptk = str(b.pptk, 200);
      if (!/^\d+(\.\d+)+$/.test(k)) throw new HttpError(400, 'Format kode sub kegiatan tidak valid.');
      if (!nama || !prog || !bidang || !pptk) throw new HttpError(400, 'Nama, program, bidang, dan PPTK wajib diisi.');
      if (!base.programs.some((p: Any) => p.kode === prog)) throw new HttpError(400, 'Program tidak dikenal.');
      const reks = Array.isArray(b.rekening) ? b.rekening : [];
      if (!reks.length) throw new HttpError(400, 'Minimal satu rekening belanja.');
      const clean = reks.map((r: Any) => ({ kode: str(r.kode, 40), nama: str(r.nama, 300), pagu: int(r.pagu) }));
      for (const r of clean) {
        if (!/^5(\.\d+)+$/.test(r.kode) || !r.nama || r.pagu <= 0) throw new HttpError(400, `Rekening ${r.kode || '?'} tidak valid.`);
      }
      if (new Set(clean.map((r: Any) => r.kode)).size !== clean.length) throw new HttpError(400, 'Kode rekening ganda.');
      if (baseKodes.has(k) || (await sql`select 1 from ekeuangan.dpa_sub where kode = ${k}`).length) {
        throw new HttpError(409, `Sub kegiatan ${k} sudah ada.`);
      }
      await sql.begin(async (tx: Any) => {
        await tx`insert into ekeuangan.dpa_sub (kode, nama, program_kode, bidang, pptk, dibuat_oleh)
          values (${k}, ${nama}, ${prog}, ${bidang}, ${pptk}, ${me.id})`;
        for (const r of clean) {
          await tx`insert into ekeuangan.dpa_rek (sub_kode, kode, nama, pagu, dibuat_oleh)
            values (${k}, ${r.kode}, ${r.nama}, ${r.pagu}, ${me.id})`;
        }
      });
      return json(req, { ok: true, kode: k }, 201);
    }
    if (kode && seg.length === 4 && m === 'DELETE') {
      const del = await sql`delete from ekeuangan.dpa_sub where kode = ${kode} returning kode`;
      if (!del.length) throw new HttpError(baseKodes.has(kode) ? 403 : 404,
        baseKodes.has(kode) ? 'Sub kegiatan dari dokumen DPA tidak dapat dihapus.' : 'Sub kegiatan tidak ditemukan.');
      await sql`delete from ekeuangan.dpa_rek where sub_kode = ${kode}`;
      return json(req, { ok: true });
    }
    if (kode && seg[4] === 'rekening') {
      const isManualSub = (await sql`select 1 from ekeuangan.dpa_sub where kode = ${kode}`).length > 0;
      if (!baseKodes.has(kode) && !isManualSub) throw new HttpError(404, 'Sub kegiatan tidak ditemukan.');
      if (seg.length === 5 && m === 'POST') {
        const b = await body();
        const r = { kode: str(b.kode, 40), nama: str(b.nama, 300), pagu: int(b.pagu) };
        if (!/^5(\.\d+)+$/.test(r.kode) || !r.nama || r.pagu <= 0) throw new HttpError(400, 'Data rekening tidak valid.');
        const sub = base.subkegiatan.find((s: Any) => s.kode === kode);
        if (sub?.belanja.some((x: Any) => x.kode === r.kode)
          || (await sql`select 1 from ekeuangan.dpa_rek where sub_kode = ${kode} and kode = ${r.kode}`).length) {
          throw new HttpError(409, `Rekening ${r.kode} sudah ada pada sub kegiatan ini.`);
        }
        await sql`insert into ekeuangan.dpa_rek (sub_kode, kode, nama, pagu, dibuat_oleh)
          values (${kode}, ${r.kode}, ${r.nama}, ${r.pagu}, ${me.id})`;
        return json(req, { ok: true }, 201);
      }
      if (seg.length === 6 && m === 'DELETE') {
        if (isManualSub) {
          const n = await sql`select count(*)::int as n from ekeuangan.dpa_rek where sub_kode = ${kode}`;
          if (n[0].n <= 1) throw new HttpError(400, 'Sub kegiatan manual minimal memiliki satu rekening. Hapus sub kegiatannya bila perlu.');
        }
        const del = await sql`delete from ekeuangan.dpa_rek where sub_kode = ${kode} and kode = ${seg[5]} returning kode`;
        if (!del.length) throw new HttpError(403, 'Hanya rekening input manual yang dapat dihapus.');
        return json(req, { ok: true });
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
      };
      const pw = String(b.password ?? '');
      if (!u.nama || !/^[a-z0-9._-]{3,60}$/.test(u.username)) throw new HttpError(400, 'Nama wajib diisi; username 3–60 karakter (huruf kecil, angka, titik, minus, garis bawah).');
      if (!ROLES[u.role]) throw new HttpError(400, 'Peran tidak dikenal.');
      if (pw.length < 8) throw new HttpError(400, 'Kata sandi minimal 8 karakter.');
      try {
        const rows = await sql`insert into ekeuangan.users (nama, username, nip, jabatan, role, opd, aktif, pass_hash)
          values (${u.nama}, ${u.username}, ${u.nip}, ${u.jabatan}, ${u.role}, ${u.opd}, ${u.aktif},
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
        opd: b.opd !== undefined ? str(b.opd, 200) : cur.opd,
        aktif: b.aktif !== undefined ? !!b.aktif : cur.aktif,
      };
      if (!next.nama || !/^[a-z0-9._-]{3,60}$/.test(next.username)) throw new HttpError(400, 'Nama/username tidak valid.');
      if (!ROLES[next.role]) throw new HttpError(400, 'Peran tidak dikenal.');
      if (cur.role === 'admin' && cur.aktif && (next.role !== 'admin' || !next.aktif) && (await activeAdmins(id)) === 0) {
        throw new HttpError(400, 'Akun administrator terakhir tidak dapat dinonaktifkan atau diubah perannya.');
      }
      try {
        const rows = await sql`update ekeuangan.users set nama = ${next.nama}, username = ${next.username}, nip = ${next.nip},
          jabatan = ${next.jabatan}, role = ${next.role}, opd = ${next.opd}, aktif = ${next.aktif} where id = ${id} returning *`;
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
