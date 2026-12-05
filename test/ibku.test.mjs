// Uji logika IBKU terhadap angka di Excel September 2026.
// Pakai: node --experimental-strip-types test/ibku.test.mjs <ibku-seed.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const src = readFileSync(new URL('../supabase/functions/ekeuangan-api/index.ts', import.meta.url), 'utf8');
const a = src.indexOf('// ===== ibku-core'), b = src.indexOf('// ===== akhir ibku-core =====');
const code = 'type Any = any;\n' + src.slice(a, b);
const tmp = '/tmp/ibku-core-test.ts';
writeFileSync(tmp, code);
const core = await import(tmp);
const lines = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const eq = (name, got, want) => { const ok = Math.round(got) === Math.round(want); console.log(`${ok ? 'OK  ' : 'GAGAL'} ${name}: ${Math.round(got)} (Excel ${want})`); if (!ok) process.exitCode = 1; };
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

// 1. BKU Bendahara Pengeluaran (sheet BKU): total penerimaan/pengeluaran + saldo akhir
const bp = lines.filter((l) => l.pencatat === core.BP_NAME && core.inBku(l));
eq('BKU BP penerimaan', sum(bp.filter((l) => l.mk === 'M'), (l) => l.jumlah), 624140095);
eq('BKU BP pengeluaran', sum(bp.filter((l) => l.mk === 'K'), (l) => l.jumlah), 643664045);
// 2. Realisasi bulan ini (sheet Realisasi Anggaran): total dan per pencatat
const bel = lines.filter(core.isBelanja);
eq('Realisasi bulan ini total', sum(bel, (l) => l.jumlah), 1043233901);
const byPen = (p) => sum(bel.filter((l) => l.pencatat.toLowerCase().startsWith(p)), (l) => l.jumlah);
eq('Realisasi BP', byPen('bendahara pengeluaran'), 581312277);
eq('Realisasi Pengendalian Pencemaran', byPen('bidang pengendalian'), 24770000);
eq('Realisasi Penaatan', byPen('bidang penaatan'), 10640040);
eq('Realisasi Tata Lingkungan', byPen('bidang tata'), 400248584);
eq('Realisasi Pengelolaan Sampah', byPen('bidang pengelolaan'), 26263000);
// 3. SP2D per jenis (sheet RESUME)
const sp = (j) => sum(lines.filter((l) => l.kategori === 'S P 2 D' && l.mk === 'M' && j.includes(l.jenisDana)), (l) => l.jumlah);
eq('SP2D total', sp(['LSG', 'UP/GU', 'TU', 'LSB', 'LSB SKPD']), 2170693786);
eq('SP2D Gaji', sp(['LSG']), 324522006);
eq('SP2D TU', sp(['TU']), 1443890849);
eq('SP2D Barang Jasa', sp(['LSB', 'LSB SKPD']), 402280931);
eq('PPh 21 dipungut', sum(lines.filter((l) => l.kategori === 'PPh 21' && l.mk === 'M'), (l) => l.jumlah), 18180382);
eq('PPN dipungut', sum(lines.filter((l) => l.kategori === 'PPN' && l.mk === 'M'), (l) => l.jumlah), 39659023);

// 4. applyIbku utuh pada dokumen sintetis: tiap kombinasi DPA/rekening yang dipakai baris dibuat sebagai rekening
const key = new Map();
for (const l of bel) key.set(`${l.kodeDpa}|${l.kodeBelanja}`, 0);
const subs = {};
for (const k of key.keys()) { const [d, r] = k.split('|'); (subs[d] ||= []).push({ kode: r, nama: r, pagu: 1e9, realLalu: 0, realSpj: 0, split: { lalu: {}, ini: {}, sd: {} } }); }
const doc = { subkegiatan: Object.entries(subs).map(([kode, belanja]) => ({ kode, belanja })), meta: {} };
core.applyIbku(doc, { bkuSaldoAwal: 110978330, resume: {}, panjar: {} }, lines, { buku: 'BP' });
eq('applyIbku: realisasi bulan ini', doc.subkegiatan.reduce((s, x) => s + x.realIni, 0), 1043233901);
eq('applyIbku: realisasi s.d. = bulan ini (tanpa saldo awal)', doc.subkegiatan.reduce((s, x) => s + x.realSpj, 0), 1043233901);
eq('applyIbku: saldo akhir BKU BP', doc.bku.at(-1).saldo, 110978330 + 624140095 - 643664045);
// 5. Panjar UP/GU: dokumen dasar = saldo SEBELUM bulan IBKU (Excel RESUME: awal 3.934.990, bulan ini -1.362.140, akhir 2.572.850)
const sub0 = doc.subkegiatan[0].kode;
const basePj = { bkuSaldoAwal: 110978330, resume: {}, panjar: { [sub0]: { gu: { panjar: 3934990, spj: 0, kembali: 0, kasda: 0 }, tu: {} } } };
const panjarTotal = (opening) => { const d2 = structuredClone(doc); for (const x of d2.subkegiatan) { x.realIni = 0; x.realSpj = 0; } core.applyIbku(d2, basePj, lines, { buku: 'BP', opening }); return d2.subkegiatan.reduce((t, x) => t + (x.panjarGu || 0), 0); };
eq('Panjar UP/GU akhir (tanpa kunci)', panjarTotal(null), 2572850);
eq('Panjar UP/GU akhir (setelah kunci saldo awal)', panjarTotal(core.computeIbkuOpening(basePj, lines, core.ibkuPeriode(lines))), 2572850);
console.log('periode:', doc.meta.periode, '| baris BKU BP:', doc.bku.length, '| SPM:', doc.spm.length, '| peringatan:', doc.ibku.peringatan.length ? doc.ibku.peringatan : 'tidak ada');

// 6. Periode berikutnya (Oktober, belum ada baris): saldo awal & panjar terbawa dari bulan sebelumnya
{
  const d3 = structuredClone(doc); for (const x of d3.subkegiatan) { x.realIni = 0; x.realSpj = 0; }
  core.applyIbku(d3, basePj, lines, { buku: 'BP', bulan: '2026-10', extraBulan: ['2026-10'] });
  eq('Periode Okt: saldo awal BKU = saldo akhir Sept', d3.bkuSaldoAwal, 110978330 + 624140095 - 643664045);
  eq('Periode Okt: jumlah baris BKU', d3.bku.length, 0);
  eq('Periode Okt: realisasi bulan ini', d3.subkegiatan.reduce((s, x) => s + (x.realIni || 0), 0), 0);
  eq('Periode Okt: realisasi s.d. = Sept', d3.subkegiatan.reduce((s, x) => s + (x.realSpj || 0), 0), 1043233901);
  eq('Periode Okt: panjar UP/GU awal = akhir Sept', d3.subkegiatan.reduce((t, x) => t + (x.panjarGu || 0), 0), 2572850);
  eq('Periode Okt: daftar bulan memuat Okt', d3.ibku.bulan.includes('2026-10') ? 1 : 0, 1);
}

// 7. compose: ubah/hapus rekening DPA + rincian objek belanja
{
  const a2 = src.indexOf('// ===== compose.ts'), b2 = src.indexOf('// ===== akhir ibku-core =====');
  const t2 = '/tmp/compose-test.ts';
  writeFileSync(t2, 'type Any = any;\n' + src.slice(a2, b2));
  const { compose } = await import(t2);
  const mk = () => ({ ringkasan: {}, bidang: [], pptk: [], lra: [], rekening: [], jenisBelanja: [], programs: [{ kode: 'P1', nama: 'Prog' }], referensi: [], meta: {}, bkuSaldoAwal: 0, resume: {}, panjar: {}, bku: [], spm: [],
    subkegiatan: [{ kode: 'S1', nama: 'Sub 1', programKode: 'P1', bidang: 'B', pptk: 'X', realSpj: 0, panjarGu: 0, panjarTu: 0, belanja: [
      { kode: '5.1.02.01.001.00001', nama: 'Rek A', pagu: 1000, realSpj: 0, sisa: 1000, anggaranB18: 1000, split: {}, realLalu: 0, realIni: 0 },
      { kode: '5.1.02.01.001.00002', nama: 'Rek B', pagu: 500, realSpj: 0, sisa: 500, anggaranB18: 500, split: {}, realLalu: 0, realIni: 0 }] }] });
  const out = compose(mk(), { subs: [], reks: [], bkuManual: [], bkuDeleted: [], bkuEdits: {},
    overrides: { sub: { S1: { nama: 'Sub 1 baru' } }, rek: { 'S1|5.1.02.01.001.00001': { nama: 'Rek A baru', pagu: 1200 }, 'S1|5.1.02.01.001.00002': { hapus: true } } },
    rincian: [{ id: 'r1', subKode: 'S1', rekKode: '5.1.02.01.001.00001', uraian: 'ATK', koefisien: 2.5, satuan: 'paket', hargaSatuan: 400 },
              { id: 'r2', subKode: 'S1', rekKode: '5.1.02.01.001.00001', uraian: 'Kertas', koefisien: 10, satuan: 'rim', hargaSatuan: 20 }] });
  const s1 = out.subkegiatan[0];
  eq('DPA: nama sub diubah', s1.nama === 'Sub 1 baru' ? 1 : 0, 1);
  eq('DPA: rekening B dihapus', s1.belanja.length, 1);
  eq('DPA: pagu rekening A diubah', s1.belanja[0].pagu, 1200);
  eq('DPA: pagu sub kegiatan mengikuti', s1.pagu, 1200);
  eq('Rincian: total ATK 2,5 x 400', s1.belanja[0].rincian[0].total, 1000);
  eq('Rincian: jumlah rincian', s1.belanja[0].rincianTotal, 1200);
}
