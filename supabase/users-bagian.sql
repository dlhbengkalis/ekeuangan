-- Peran BPP (Bendahara Pengeluaran Pembantu) dikaitkan dengan bidang/bagian menurut master BP/BPP.
alter table ekeuangan.users add column if not exists bagian text not null default '';
