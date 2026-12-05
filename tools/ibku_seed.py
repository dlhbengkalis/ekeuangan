#!/usr/bin/env python3
"""Ubah sheet IBKU pada file Excel pembukuan (xlsm) menjadi SQL/JSON untuk tabel ekeuangan.bku_line.

Pakai:  python3 tools/ibku_seed.py "9_September 2026 DLH Pergeseran.xlsm" [keluaran-tanpa-ekstensi]
Hasil:  <keluaran>.sql  (jalankan di SQL Editor Supabase setelah supabase/ibku.sql)
        <keluaran>.json (untuk pengujian: test/ibku.test.mjs)
Berkas hasil berisi data anggaran riil dan nama pejabat: JANGAN di-commit (pola *ibku-seed* sudah di .gitignore).
Baris tanpa kategori transaksi atau bernilai 0 dilewati (baris kosong/pembantu di Excel).
"""
import datetime, json, re, sys
import openpyxl

BLN = {'januari': 1, 'februari': 2, 'maret': 3, 'april': 4, 'mei': 5, 'juni': 6, 'juli': 7, 'agustus': 8,
       'september': 9, 'oktober': 10, 'november': 11, 'desember': 12}
BP = 'Bendahara Pengeluaran'
KATEGORI = {'S P 2 D', 'JASA GIRO', 'Pelimpahan UP/GU', 'Pelimpahan Kas', 'Pergeseran Uang diBank', 'Panjar', 'Pengembalian Panjar',
            'Transaksi Tunai', 'Transaksi Non Tunai', 'Transaksi Belanja', 'PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh Final',
            'Pajak Restoran/Daerah', 'Pajak Hotel/Daerah', 'Iuran Wajib Pajak (IWP 1%)', 'Iuran Wajib Pajak (IWP 8%)',
            'Iuran Jaminan Kesehatan', 'Iuran Jaminan Kecelakaan Kerja', 'Iuran Jaminan Kematian', 'Tabungan Perumahan', 'Zakat'}
JENIS = {'UP/GU', 'TU', 'LSG', 'LSB SKPD', 'LSB'}


def iso(v):
    if v is None or v == '':
        return None
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime('%Y-%m-%d')
    m = re.match(r'^\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*$', str(v))
    if m and m.group(2).lower() in BLN:
        return f'{int(m.group(3)):04d}-{BLN[m.group(2).lower()]:02d}-{int(m.group(1)):02d}'
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})$', str(v).strip())
    return f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else None


def txt(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return re.sub(r'\s+', ' ', str(v)).strip()


def q(v):
    return 'null' if v is None else "'" + str(v).replace("'", "''") + "'"


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else 'ekeuangan-ibku-seed'
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    rows, skipped, last = [], 0, None
    for r in wb['IBKU'].iter_rows(min_row=9, max_col=27, values_only=True):
        if not r[4]:
            continue
        kat, mk, jml = txt(r[8]), txt(r[9]).upper(), r[7]
        if kat not in KATEGORI or mk not in ('M', 'K') or not isinstance(jml, (int, float)) or jml <= 0:
            skipped += 1
            continue
        tgl = iso(r[5]) or last
        if not tgl:
            skipped += 1
            continue
        last = tgl
        jenis = txt(r[12])
        rows.append(dict(
            noBku=txt(r[4]), tanggal=tgl, uraian=txt(r[6]), jumlah=int(round(jml)), kategori=kat, mk=mk,
            kodeDpa=txt(r[10]), kodeBelanja=txt(r[11]), jenisDana=jenis if jenis in JENIS else '', pencatat=txt(r[13]),
            spmNo=txt(r[14]), spmTgl=iso(r[15]), sp2dNo=txt(r[16]), sp2dTgl=iso(r[17]), noCek=txt(r[18]),
            nilaiSp2d=int(round(r[19])) if isinstance(r[19], (int, float)) else 0,
            nilaiSpjPajak=int(round(r[20])) if isinstance(r[20], (int, float)) else 0,
            ntpn=txt(r[21]), billing=txt(r[22]), kodeAkun=txt(r[23]), kodeJenisPajak=txt(r[24]), rekanan=txt(r[25]), npwp=txt(r[26])))
    # pencatat kosong: ikuti baris lain dengan awalan nomor BKU yang sama (mis. BKU/DLH-B03/XI/2026/...)
    pre = lambda n: re.sub(r'/\d+$', '', n)
    known = {}
    for x in rows:
        if x['pencatat']:
            known.setdefault(pre(x['noBku']), x['pencatat'])
    for x in rows:
        if not x['pencatat']:
            x['pencatat'] = BP if 'B02' in x['noBku'] else known.get(pre(x['noBku']), BP)
    seen, uniq = set(), []
    for x in rows:
        if x['noBku'] in seen:
            skipped += 1
            continue
        seen.add(x['noBku'])
        uniq.append(x)
    cols = ['no_bku', 'tanggal', 'uraian', 'jumlah', 'kategori', 'mk', 'kode_dpa', 'kode_belanja', 'jenis_dana', 'pencatat', 'spm_no', 'spm_tgl',
            'sp2d_no', 'sp2d_tgl', 'no_cek', 'nilai_sp2d', 'nilai_spj_pajak', 'ntpn', 'billing', 'kode_akun', 'kode_jenis_pajak', 'rekanan', 'npwp']
    keys = ['noBku', 'tanggal', 'uraian', 'jumlah', 'kategori', 'mk', 'kodeDpa', 'kodeBelanja', 'jenisDana', 'pencatat', 'spmNo', 'spmTgl',
            'sp2dNo', 'sp2dTgl', 'noCek', 'nilaiSp2d', 'nilaiSpjPajak', 'ntpn', 'billing', 'kodeAkun', 'kodeJenisPajak', 'rekanan', 'npwp']
    num = {'jumlah', 'nilaiSp2d', 'nilaiSpjPajak'}
    lines = ['-- Data IBKU dari Excel (JANGAN di-commit). Jalankan setelah supabase/ibku.sql.', 'begin;']
    for i, x in enumerate(uniq):
        vals = [str(x[k]) if k in num else q(x[k]) for k in keys]
        lines.append(f"insert into ekeuangan.bku_line (id, {', '.join(cols)}) values ('IM-{i + 1:05d}', {', '.join(vals)}) on conflict (no_bku) do nothing;")
    lines += ['commit;', f"select count(*) as baris_ibku from ekeuangan.bku_line;"]
    open(out + '.sql', 'w', encoding='utf8').write('\n'.join(lines) + '\n')
    for i, x in enumerate(uniq):
        x['id'] = f'IM-{i + 1:05d}'
    json.dump(uniq, open(out + '.json', 'w', encoding='utf8'), ensure_ascii=False)
    print(f'{len(uniq)} baris ditulis, {skipped} dilewati -> {out}.sql / {out}.json')


main()
