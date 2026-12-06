-- Ubah bidang / PPTK / program sub kegiatan dokumen dasar lewat menu DPA
alter table ekeuangan.dpa_override add column if not exists bidang text;
alter table ekeuangan.dpa_override add column if not exists pptk text;
alter table ekeuangan.dpa_override add column if not exists program_kode text;
