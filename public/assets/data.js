/* =====================================================================
 * NUSABANK — Data Seed & Simulasi DBMS (nusabank_db)
 * Sinkron 1:1 dengan database/sql/01_nusabank_schema_dan_data.sql
 * dan database/sql/02_nusabank_fitur_lanjutan.sql
 * ===================================================================== */

(function (global) {
    'use strict';

    const STORAGE_KEY = 'nusabank_db_v1';

    const DEFAULT_SEED = {
        cabang: [
            { id_cabang: 1, kode_cabang: 'NB-BNA01', nama_cabang: 'NusaBank KC Banda Aceh', alamat: 'Jl. Teuku Umar No. 45, Setui', kota: 'Banda Aceh', telepon: '0651-41200', status: 'aktif' },
            { id_cabang: 2, kode_cabang: 'NB-MDN01', nama_cabang: 'NusaBank KC Medan Ringroad', alamat: 'Jl. Gagak Hitam No. 118, Medan Sunggal', kota: 'Medan', telepon: '061-8456700', status: 'aktif' },
            { id_cabang: 3, kode_cabang: 'NB-JKT01', nama_cabang: 'NusaBank KC Jakarta Sudirman', alamat: 'Jl. Jend. Sudirman Kav. 52', kota: 'Jakarta Selatan', telepon: '021-5152000', status: 'aktif' },
        ],
        pegawai: [
            { id_pegawai: 1, id_cabang: 1, nip: 'NIP-2023001', nama_lengkap: 'Rizky Pratama', jabatan: 'admin', email: 'rizky.admin@nusabank.id', telepon: '081260001001', status: 'aktif' },
            { id_pegawai: 2, id_cabang: 1, nip: 'NIP-2023002', nama_lengkap: 'Ika Rahmawati', jabatan: 'manager', email: 'ika.manager@nusabank.id', telepon: '081260001002', status: 'aktif' },
            { id_pegawai: 3, id_cabang: 1, nip: 'NIP-2024003', nama_lengkap: 'Farhan Maulana', jabatan: 'teller', email: 'farhan.teller@nusabank.id', telepon: '081260001003', status: 'aktif' },
            { id_pegawai: 4, id_cabang: 2, nip: 'NIP-2024004', nama_lengkap: 'Alip Hidayat', jabatan: 'customer_service', email: 'alip.cs@nusabank.id', telepon: '081260001004', status: 'aktif' },
            { id_pegawai: 5, id_cabang: 2, nip: 'NIP-2024005', nama_lengkap: 'Naila Putri', jabatan: 'teller', email: 'naila.teller@nusabank.id', telepon: '081260001005', status: 'aktif' },
            { id_pegawai: 6, id_cabang: 3, nip: 'NIP-2025006', nama_lengkap: 'Bima Santoso', jabatan: 'manager', email: 'bima.manager@nusabank.id', telepon: '081260001006', status: 'aktif' },
        ],
        users: [
            // Password demo semua akun default: "password" (simulasi bcrypt di sisi backend)
            { id_user: 1, id_pegawai: 1, nama: 'Rizky Pratama', email: 'admin@nusabank.id', password: 'password', role: 'admin', is_active: 1 },
            { id_user: 2, id_pegawai: 2, nama: 'Ika Rahmawati', email: 'ika@nusabank.id', password: 'password', role: 'manager', is_active: 1 },
            { id_user: 3, id_pegawai: 3, nama: 'Farhan Maulana', email: 'farhan@nusabank.id', password: 'password', role: 'teller', is_active: 1 },
            { id_user: 4, id_pegawai: 4, nama: 'Alip Hidayat', email: 'alip@nusabank.id', password: 'password', role: 'cs', is_active: 1 },
            { id_user: 5, id_pegawai: 5, nama: 'Naila Putri', email: 'naila@nusabank.id', password: 'password', role: 'teller', is_active: 1 },
        ],
        nasabah: [
            { id_nasabah: 1, nik: '1171011205980001', nama_lengkap: 'Ahmad Fauzi', tanggal_lahir: '1998-05-12', jenis_kelamin: 'L', alamat: 'Jl. Nyak Arief No. 12, Banda Aceh', no_hp: '085260110001', email: 'ahmad.fauzi@email.com', pekerjaan: 'Software Engineer', status: 'aktif' },
            { id_nasabah: 2, nik: '1171022408990002', nama_lengkap: 'Siti Aminah', tanggal_lahir: '1999-08-24', jenis_kelamin: 'P', alamat: 'Jl. Sultan Iskandar Muda No. 8', no_hp: '085260110002', email: 'siti.aminah@email.com', pekerjaan: 'Dokter Umum', status: 'aktif' },
            { id_nasabah: 3, nik: '1271010303950003', nama_lengkap: 'Dedi Kurniawan', tanggal_lahir: '1995-03-03', jenis_kelamin: 'L', alamat: 'Jl. Setiabudi No. 77, Medan', no_hp: '085260110003', email: 'dedi.k@email.com', pekerjaan: 'Wiraswasta', status: 'aktif' },
            { id_nasabah: 4, nik: '1271041911000004', nama_lengkap: 'Cut Nadia', tanggal_lahir: '2000-11-19', jenis_kelamin: 'P', alamat: 'Jl. Dr. Mansyur No. 31, Medan', no_hp: '085260110004', email: 'cut.nadia@email.com', pekerjaan: 'Akuntan', status: 'aktif' },
            { id_nasabah: 5, nik: '3174011507920005', nama_lengkap: 'Hendra Wijaya', tanggal_lahir: '1992-07-15', jenis_kelamin: 'L', alamat: 'Jl. Kemang Raya No. 20, Jakarta', no_hp: '085260110005', email: 'hendra.w@email.com', pekerjaan: 'Manajer Proyek', status: 'aktif' },
            { id_nasabah: 6, nik: '1171052801020006', nama_lengkap: 'Rania Azzahra', tanggal_lahir: '2002-01-28', jenis_kelamin: 'P', alamat: 'Jl. Tgk. Daud Beureueh, Banda Aceh', no_hp: '085260110006', email: 'rania.a@email.com', pekerjaan: 'Mahasiswa', status: 'aktif' },
        ],
        jenis_rekening: [
            { id_jenis_rekening: 1, kode_jenis: 'TAB-REG', nama_jenis: 'Nusa Tabungan Reguler', setoran_awal_min: 100000, saldo_min: 50000, bunga_tahunan: 1.50, biaya_admin_bulanan: 12000, limit_transfer_harian: 50000000, deskripsi: 'Tabungan harian untuk kebutuhan pribadi dengan kartu debit.' },
            { id_jenis_rekening: 2, kode_jenis: 'TAB-BIS', nama_jenis: 'Nusa Tabungan Bisnis', setoran_awal_min: 1000000, saldo_min: 500000, bunga_tahunan: 2.25, biaya_admin_bulanan: 25000, limit_transfer_harian: 250000000, deskripsi: 'Tabungan operasional usaha dengan limit transfer tinggi.' },
            { id_jenis_rekening: 3, kode_jenis: 'TAB-PEL', nama_jenis: 'Nusa Tabungan Pelajar', setoran_awal_min: 25000, saldo_min: 10000, bunga_tahunan: 1.00, biaya_admin_bulanan: 0, limit_transfer_harian: 10000000, deskripsi: 'Tabungan bebas biaya admin untuk pelajar dan mahasiswa.' },
            { id_jenis_rekening: 4, kode_jenis: 'GIR-KOP', nama_jenis: 'Nusa Giro Korporasi', setoran_awal_min: 5000000, saldo_min: 1000000, bunga_tahunan: 0.75, biaya_admin_bulanan: 50000, limit_transfer_harian: 500000000, deskripsi: 'Rekening giro untuk perusahaan dan transaksi volume besar.' },
        ],
        rekening: [
            { id_rekening: 1, id_nasabah: 1, id_jenis_rekening: 1, id_cabang: 1, no_rekening: '1001000001', saldo: 12493500, tanggal_buka: '2025-01-10', status: 'aktif' },
            { id_rekening: 2, id_nasabah: 2, id_jenis_rekening: 1, id_cabang: 1, no_rekening: '1001000002', saldo: 9200000, tanggal_buka: '2025-02-14', status: 'aktif' },
            { id_rekening: 3, id_nasabah: 3, id_jenis_rekening: 2, id_cabang: 2, no_rekening: '1002000003', saldo: 45000000, tanggal_buka: '2025-03-05', status: 'aktif' },
            { id_rekening: 4, id_nasabah: 4, id_jenis_rekening: 1, id_cabang: 2, no_rekening: '1002000004', saldo: 6500000, tanggal_buka: '2025-04-20', status: 'aktif' },
            { id_rekening: 5, id_nasabah: 5, id_jenis_rekening: 4, id_cabang: 3, no_rekening: '1003000005', saldo: 120000000, tanggal_buka: '2025-05-11', status: 'aktif' },
            { id_rekening: 6, id_nasabah: 6, id_jenis_rekening: 3, id_cabang: 1, no_rekening: '1001000006', saldo: 1850000, tanggal_buka: '2025-08-01', status: 'aktif' },
        ],
        kartu: [
            { id_kartu: 1, id_rekening: 1, nomor_kartu: '5400111122220001', jenis_kartu: 'debit', nama_pada_kartu: 'AHMAD FAUZI', tgl_kadaluarsa: '2029-01-31', limit_harian: 15000000, status: 'aktif' },
            { id_kartu: 2, id_rekening: 2, nomor_kartu: '5400111122220002', jenis_kartu: 'debit', nama_pada_kartu: 'SITI AMINAH', tgl_kadaluarsa: '2029-02-28', limit_harian: 15000000, status: 'aktif' },
            { id_kartu: 3, id_rekening: 3, nomor_kartu: '5400111122220003', jenis_kartu: 'debit', nama_pada_kartu: 'DEDI KURNIAWAN', tgl_kadaluarsa: '2029-03-31', limit_harian: 50000000, status: 'aktif' },
            { id_kartu: 4, id_rekening: 3, nomor_kartu: '4100999988880003', jenis_kartu: 'kredit', nama_pada_kartu: 'DEDI KURNIAWAN', tgl_kadaluarsa: '2028-12-31', limit_harian: 30000000, status: 'aktif' },
            { id_kartu: 5, id_rekening: 4, nomor_kartu: '5400111122220004', jenis_kartu: 'debit', nama_pada_kartu: 'CUT NADIA', tgl_kadaluarsa: '2029-04-30', limit_harian: 15000000, status: 'aktif' },
            { id_kartu: 6, id_rekening: 5, nomor_kartu: '5400111122220005', jenis_kartu: 'debit', nama_pada_kartu: 'HENDRA WIJAYA', tgl_kadaluarsa: '2029-05-31', limit_harian: 100000000, status: 'aktif' },
            { id_kartu: 7, id_rekening: 6, nomor_kartu: '5400111122220006', jenis_kartu: 'debit', nama_pada_kartu: 'RANIA AZZAHRA', tgl_kadaluarsa: '2030-08-31', limit_harian: 5000000, status: 'aktif' },
        ],
        biaya: [
            { id_biaya: 1, kode_biaya: 'BY-ADM-REG', nama_biaya: 'Biaya Admin Tabungan Reguler', jenis_biaya: 'admin_bulanan', nominal: 12000, persentase: 0, keterangan: 'Potongan rutin bulanan tabungan reguler', status: 'aktif' },
            { id_biaya: 2, kode_biaya: 'BY-ADM-BIS', nama_biaya: 'Biaya Admin Tabungan Bisnis', jenis_biaya: 'admin_bulanan', nominal: 25000, persentase: 0, keterangan: 'Potongan rutin bulanan tabungan bisnis', status: 'aktif' },
            { id_biaya: 3, kode_biaya: 'BY-TRF-ANT', nama_biaya: 'Biaya Transfer Antar Bank', jenis_biaya: 'transfer_antar_bank', nominal: 6500, persentase: 0, keterangan: 'Tarif BI-Fast / Online transfer ke bank lain', status: 'aktif' },
            { id_biaya: 4, kode_biaya: 'BY-TRF-SES', nama_biaya: 'Biaya Transfer Sesama Bank', jenis_biaya: 'lainnya', nominal: 0, persentase: 0, keterangan: 'Gratis transfer antar rekening NusaBank', status: 'aktif' },
            { id_biaya: 5, kode_biaya: 'BY-TRK-ATM', nama_biaya: 'Biaya Tarik Tunai ATM Bersama', jenis_biaya: 'tarik_tunai', nominal: 7500, persentase: 0, keterangan: 'Tarik tunai melalui jaringan ATM lain', status: 'aktif' },
            { id_biaya: 6, kode_biaya: 'BY-KRT-GNT', nama_biaya: 'Biaya Ganti Kartu Rusak/Hilang', jenis_biaya: 'kartu', nominal: 25000, persentase: 0, keterangan: 'Penerbitan ulang kartu debit/kredit', status: 'aktif' },
        ],
        transaksi: [
            { id_transaksi: 1, id_rekening: 1, id_pegawai: 3, id_biaya: null, kode_transaksi: 'TRX-20261201-0001', jenis_transaksi: 'setor', nominal: 15000000, nominal_biaya: 0, keterangan: 'Setoran awal gaji Desember', status: 'berhasil', tanggal_transaksi: '2026-12-01 09:15:00' },
            { id_transaksi: 2, id_rekening: 1, id_pegawai: null, id_biaya: 4, kode_transaksi: 'TRX-20261205-0002', jenis_transaksi: 'transfer_keluar', nominal: 1000000, nominal_biaya: 0, keterangan: 'Transfer ke Siti Aminah', status: 'berhasil', tanggal_transaksi: '2026-12-05 14:20:00' },
            { id_transaksi: 3, id_rekening: 2, id_pegawai: 3, id_biaya: null, kode_transaksi: 'TRX-20261202-0003', jenis_transaksi: 'setor', nominal: 8200000, nominal_biaya: 0, keterangan: 'Setoran tunai di KC Banda Aceh', status: 'berhasil', tanggal_transaksi: '2026-12-02 10:30:00' },
            { id_transaksi: 4, id_rekening: 2, id_pegawai: null, id_biaya: null, kode_transaksi: 'TRX-20261205-0004', jenis_transaksi: 'transfer_masuk', nominal: 1000000, nominal_biaya: 0, keterangan: 'Transfer dari Ahmad Fauzi', status: 'berhasil', tanggal_transaksi: '2026-12-05 14:20:00' },
            { id_transaksi: 5, id_rekening: 1, id_pegawai: null, id_biaya: 3, kode_transaksi: 'TRX-20261210-0005', jenis_transaksi: 'transfer_keluar', nominal: 1500000, nominal_biaya: 6500, keterangan: 'Transfer ke BCA - Pembayaran vendor', status: 'berhasil', tanggal_transaksi: '2026-12-10 16:45:00' },
            { id_transaksi: 6, id_rekening: 3, id_pegawai: 5, id_biaya: null, kode_transaksi: 'TRX-20261203-0006', jenis_transaksi: 'setor', nominal: 50000000, nominal_biaya: 0, keterangan: 'Setoran modal usaha', status: 'berhasil', tanggal_transaksi: '2026-12-03 11:00:00' },
            { id_transaksi: 7, id_rekening: 3, id_pegawai: 5, id_biaya: null, kode_transaksi: 'TRX-20261212-0007', jenis_transaksi: 'tarik', nominal: 5000000, nominal_biaya: 0, keterangan: 'Penarikan tunai operasional', status: 'berhasil', tanggal_transaksi: '2026-12-12 13:10:00' },
            { id_transaksi: 8, id_rekening: 4, id_pegawai: 5, id_biaya: null, kode_transaksi: 'TRX-20261204-0008', jenis_transaksi: 'setor', nominal: 6500000, nominal_biaya: 0, keterangan: 'Setoran tunai tabungan', status: 'berhasil', tanggal_transaksi: '2026-12-04 09:45:00' },
            { id_transaksi: 9, id_rekening: 5, id_pegawai: 6, id_biaya: null, kode_transaksi: 'TRX-20261206-0009', jenis_transaksi: 'setor', nominal: 120000000, nominal_biaya: 0, keterangan: 'Setoran giro proyek Q4', status: 'berhasil', tanggal_transaksi: '2026-12-06 10:00:00' },
            { id_transaksi: 10, id_rekening: 6, id_pegawai: 3, id_biaya: null, kode_transaksi: 'TRX-20261208-0010', jenis_transaksi: 'setor', nominal: 1850000, nominal_biaya: 0, keterangan: 'Setoran uang saku bulanan', status: 'berhasil', tanggal_transaksi: '2026-12-08 15:05:00' },
        ],
        transfer: [
            { id_transfer: 1, id_transaksi_keluar: 2, id_transaksi_masuk: 4, id_rekening_asal: 1, no_rekening_tujuan: '1001000002', bank_tujuan: 'NusaBank', nama_penerima: 'Siti Aminah', nominal: 1000000, biaya_admin: 0, jenis_transfer: 'sesama_bank', berita: 'Patungan acara kampus', status: 'berhasil', tanggal_transfer: '2026-12-05 14:20:00' },
            { id_transfer: 2, id_transaksi_keluar: 5, id_transaksi_masuk: null, id_rekening_asal: 1, no_rekening_tujuan: '8820123456', bank_tujuan: 'BCA', nama_penerima: 'CV Karya Jaya', nominal: 1500000, biaya_admin: 6500, jenis_transfer: 'antar_bank', berita: 'Invoice #INV-2026-12', status: 'berhasil', tanggal_transfer: '2026-12-10 16:45:00' },
        ],
        mutasi: [
            { id_mutasi: 1, id_rekening: 1, id_transaksi: 1, tipe_mutasi: 'kredit', nominal: 15000000, saldo_awal: 0, saldo_akhir: 15000000, keterangan: 'Setoran awal gaji Desember', tanggal_mutasi: '2026-12-01 09:15:00' },
            { id_mutasi: 2, id_rekening: 1, id_transaksi: 2, tipe_mutasi: 'debit', nominal: 1000000, saldo_awal: 15000000, saldo_akhir: 14000000, keterangan: 'Transfer keluar ke Siti Aminah', tanggal_mutasi: '2026-12-05 14:20:00' },
            { id_mutasi: 3, id_rekening: 2, id_transaksi: 3, tipe_mutasi: 'kredit', nominal: 8200000, saldo_awal: 0, saldo_akhir: 8200000, keterangan: 'Setoran tunai di KC Banda Aceh', tanggal_mutasi: '2026-12-02 10:30:00' },
            { id_mutasi: 4, id_rekening: 2, id_transaksi: 4, tipe_mutasi: 'kredit', nominal: 1000000, saldo_awal: 8200000, saldo_akhir: 9200000, keterangan: 'Transfer masuk dari Ahmad Fauzi', tanggal_mutasi: '2026-12-05 14:20:00' },
            { id_mutasi: 5, id_rekening: 1, id_transaksi: 5, tipe_mutasi: 'debit', nominal: 1506500, saldo_awal: 14000000, saldo_akhir: 12493500, keterangan: 'Transfer antar bank + biaya Rp6.500', tanggal_mutasi: '2026-12-10 16:45:00' },
            { id_mutasi: 6, id_rekening: 3, id_transaksi: 6, tipe_mutasi: 'kredit', nominal: 50000000, saldo_awal: 0, saldo_akhir: 50000000, keterangan: 'Setoran modal usaha', tanggal_mutasi: '2026-12-03 11:00:00' },
            { id_mutasi: 7, id_rekening: 3, id_transaksi: 7, tipe_mutasi: 'debit', nominal: 5000000, saldo_awal: 50000000, saldo_akhir: 45000000, keterangan: 'Penarikan tunai operasional', tanggal_mutasi: '2026-12-12 13:10:00' },
            { id_mutasi: 8, id_rekening: 4, id_transaksi: 8, tipe_mutasi: 'kredit', nominal: 6500000, saldo_awal: 0, saldo_akhir: 6500000, keterangan: 'Setoran tunai tabungan', tanggal_mutasi: '2026-12-04 09:45:00' },
            { id_mutasi: 9, id_rekening: 5, id_transaksi: 9, tipe_mutasi: 'kredit', nominal: 120000000, saldo_awal: 0, saldo_akhir: 120000000, keterangan: 'Setoran giro proyek Q4', tanggal_mutasi: '2026-12-06 10:00:00' },
            { id_mutasi: 10, id_rekening: 6, id_transaksi: 10, tipe_mutasi: 'kredit', nominal: 1850000, saldo_awal: 0, saldo_akhir: 1850000, keterangan: 'Setoran uang saku bulanan', tanggal_mutasi: '2026-12-08 15:05:00' },
        ],
    };

    function deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function loadDB() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.rekening)) {
                    return parsed;
                }
            }
        } catch (err) {
            console.warn('Gagal membaca localStorage, memakai seed default:', err);
        }
        const seed = deepClone(DEFAULT_SEED);
        saveDB(seed);
        return seed;
    }

    function saveDB(db) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    }

    function resetDB() {
        const seed = deepClone(DEFAULT_SEED);
        saveDB(seed);
        return seed;
    }

    function nextId(rows, pk) {
        if (!rows || !rows.length) return 1;
        return Math.max(...rows.map(r => Number(r[pk]) || 0)) + 1;
    }

    function nowSql() {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    function todaySql() {
        return nowSql().slice(0, 10);
    }

    function stampCompact() {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    }

    function formatRupiah(amount) {
        const n = Number(amount) || 0;
        const abs = Math.abs(n).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
        return (n < 0 ? '-Rp ' : 'Rp ') + abs;
    }

    function formatDateTime(dt) {
        if (!dt) return '-';
        return String(dt).replace('T', ' ').slice(0, 19);
    }

    function maskCardNumber(num, reveal) {
        const s = String(num || '').replace(/\s+/g, '');
        if (s.length !== 16) return s;
        if (reveal) return `${s.slice(0, 4)} ${s.slice(4, 8)} ${s.slice(8, 12)} ${s.slice(12)}`;
        return `${s.slice(0, 4)} •••• •••• ${s.slice(12)}`;
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // -----------------------------------------------------------------
    // SIMULASI STORED FUNCTIONS
    // -----------------------------------------------------------------
    function fnTotalSaldoNasabah(db, idNasabah) {
        return db.rekening
            .filter(r => Number(r.id_nasabah) === Number(idNasabah) && r.status === 'aktif')
            .reduce((sum, r) => sum + Number(r.saldo), 0);
    }

    function fnHitungBiayaTransfer(db, jenis) {
        if (jenis === 'antar_bank') {
            const fee = db.biaya.find(b => b.kode_biaya === 'BY-TRF-ANT' && b.status === 'aktif');
            return fee ? Number(fee.nominal) : 6500;
        }
        return 0;
    }

    // -----------------------------------------------------------------
    // SIMULASI VIEWS
    // -----------------------------------------------------------------
    function vRingkasanRekening(db) {
        return db.rekening.map(r => {
            const n = db.nasabah.find(x => x.id_nasabah === r.id_nasabah) || {};
            const jr = db.jenis_rekening.find(x => x.id_jenis_rekening === r.id_jenis_rekening) || {};
            const c = db.cabang.find(x => x.id_cabang === r.id_cabang) || {};
            const jumlahKartu = db.kartu.filter(k => k.id_rekening === r.id_rekening).length;
            return {
                id_rekening: r.id_rekening,
                no_rekening: r.no_rekening,
                nik: n.nik || '-',
                nama_nasabah: n.nama_lengkap || '-',
                kode_jenis: jr.kode_jenis || '-',
                jenis_rekening: jr.nama_jenis || '-',
                id_cabang: r.id_cabang,
                kode_cabang: c.kode_cabang || '-',
                nama_cabang: c.nama_cabang || '-',
                saldo: Number(r.saldo),
                status_rekening: r.status,
                tanggal_buka: r.tanggal_buka,
                jumlah_kartu: jumlahKartu,
            };
        }).sort((a, b) => b.saldo - a.saldo);
    }

    function vMutasiLengkap(db) {
        return db.mutasi.map(m => {
            const r = db.rekening.find(x => x.id_rekening === m.id_rekening) || {};
            const n = db.nasabah.find(x => x.id_nasabah === r.id_nasabah) || {};
            const t = db.transaksi.find(x => x.id_transaksi === m.id_transaksi) || {};
            const p = t.id_pegawai ? db.pegawai.find(x => x.id_pegawai === t.id_pegawai) : null;
            return {
                id_mutasi: m.id_mutasi,
                id_rekening: m.id_rekening,
                tanggal_mutasi: m.tanggal_mutasi,
                no_rekening: r.no_rekening || '-',
                nama_nasabah: n.nama_lengkap || '-',
                kode_transaksi: t.kode_transaksi || '-',
                jenis_transaksi: t.jenis_transaksi || '-',
                tipe_mutasi: m.tipe_mutasi,
                nominal: Number(m.nominal),
                saldo_awal: Number(m.saldo_awal),
                saldo_akhir: Number(m.saldo_akhir),
                keterangan: m.keterangan || '',
                diproses_oleh: p ? p.nama_lengkap : 'Self-Service / Sistem',
            };
        }).sort((a, b) => (a.tanggal_mutasi < b.tanggal_mutasi ? 1 : a.tanggal_mutasi > b.tanggal_mutasi ? -1 : b.id_mutasi - a.id_mutasi));
    }

    function vRekapTransaksiCabang(db) {
        return db.cabang.map(c => {
            const rekIds = new Set(db.rekening.filter(r => r.id_cabang === c.id_cabang).map(r => r.id_rekening));
            const trxList = db.transaksi.filter(t => rekIds.has(t.id_rekening) && t.status === 'berhasil');
            let uangMasuk = 0;
            let uangKeluar = 0;
            let totalBiaya = 0;
            trxList.forEach(t => {
                const nom = Number(t.nominal);
                const bia = Number(t.nominal_biaya) || 0;
                if (['setor', 'transfer_masuk', 'bunga'].includes(t.jenis_transaksi)) {
                    uangMasuk += nom;
                } else {
                    uangKeluar += nom + bia;
                }
                totalBiaya += bia;
            });
            const totalSaldoCabang = db.rekening
                .filter(r => r.id_cabang === c.id_cabang && r.status === 'aktif')
                .reduce((s, r) => s + Number(r.saldo), 0);
            return {
                id_cabang: c.id_cabang,
                kode_cabang: c.kode_cabang,
                nama_cabang: c.nama_cabang,
                kota: c.kota,
                status: c.status,
                jumlah_rekening: rekIds.size,
                total_saldo_cabang: totalSaldoCabang,
                total_transaksi: trxList.length,
                total_uang_masuk: uangMasuk,
                total_uang_keluar: uangKeluar,
                total_pendapatan_biaya: totalBiaya,
            };
        });
    }

    // -----------------------------------------------------------------
    // SIMULASI STORED PROCEDURES (ACID: Commit / Rollback)
    // -----------------------------------------------------------------
    function spSetorTunai(db, idRekening, idPegawai, nominal, keterangan) {
        const nom = Number(nominal);
        if (!Number.isFinite(nom) || nom <= 0) {
            return { ok: false, error: 'SQLSTATE[45000]: Nominal setor harus lebih besar dari 0. (ROLLBACK)' };
        }
        const rek = db.rekening.find(r => r.id_rekening === Number(idRekening));
        if (!rek) return { ok: false, error: 'SQLSTATE[45000]: Rekening tidak ditemukan. (ROLLBACK)' };
        if (rek.status !== 'aktif') return { ok: false, error: `SQLSTATE[45000]: Rekening berstatus "${rek.status}" (tidak aktif). (ROLLBACK)` };

        const saldoAwal = Number(rek.saldo);
        const saldoAkhir = saldoAwal + nom;
        const ts = nowSql();
        const kodeTrx = `TRX-${stampCompact()}-${String(rek.id_rekening).padStart(3, '0')}`;
        const idTrx = nextId(db.transaksi, 'id_transaksi');
        const idMut = nextId(db.mutasi, 'id_mutasi');

        db.transaksi.push({
            id_transaksi: idTrx,
            id_rekening: rek.id_rekening,
            id_pegawai: idPegawai || null,
            id_biaya: null,
            kode_transaksi: kodeTrx,
            jenis_transaksi: 'setor',
            nominal: nom,
            nominal_biaya: 0,
            keterangan: keterangan || 'Setor tunai via teller',
            status: 'berhasil',
            tanggal_transaksi: ts,
        });

        rek.saldo = saldoAkhir;

        db.mutasi.push({
            id_mutasi: idMut,
            id_rekening: rek.id_rekening,
            id_transaksi: idTrx,
            tipe_mutasi: 'kredit',
            nominal: nom,
            saldo_awal: saldoAwal,
            saldo_akhir: saldoAkhir,
            keterangan: keterangan || 'Setor tunai via teller',
            tanggal_mutasi: ts,
        });

        saveDB(db);
        const nasabah = db.nasabah.find(n => n.id_nasabah === rek.id_nasabah) || {};
        return {
            ok: true,
            receipt: {
                prosedur: 'sp_setor_tunai',
                jenis: 'SETOR TUNAI',
                kode_transaksi: kodeTrx,
                tanggal: ts,
                no_rekening: rek.no_rekening,
                nama_nasabah: nasabah.nama_lengkap || '-',
                nominal: nom,
                biaya: 0,
                saldo_awal: saldoAwal,
                saldo_akhir: saldoAkhir,
                keterangan: keterangan || 'Setor tunai via teller',
            },
        };
    }

    function spTarikTunai(db, idRekening, idPegawai, nominal, keterangan) {
        const nom = Number(nominal);
        if (!Number.isFinite(nom) || nom <= 0) {
            return { ok: false, error: 'SQLSTATE[45000]: Nominal tarik harus lebih besar dari 0. (ROLLBACK)' };
        }
        const rek = db.rekening.find(r => r.id_rekening === Number(idRekening));
        if (!rek) return { ok: false, error: 'SQLSTATE[45000]: Rekening tidak ditemukan. (ROLLBACK)' };
        if (rek.status !== 'aktif') return { ok: false, error: `SQLSTATE[45000]: Rekening berstatus "${rek.status}" (tidak aktif). (ROLLBACK)` };

        const jr = db.jenis_rekening.find(j => j.id_jenis_rekening === rek.id_jenis_rekening) || { saldo_min: 0 };
        const saldoAwal = Number(rek.saldo);
        if (saldoAwal - nom < 0) {
            return { ok: false, error: 'TRIGGER trg_cek_saldo_non_negatif: Saldo rekening tidak boleh bernilai negatif. (ROLLBACK)' };
        }
        if (saldoAwal - nom < Number(jr.saldo_min)) {
            return { ok: false, error: `SQLSTATE[45000]: Saldo tidak mencukupi (minimum mengendap ${formatRupiah(jr.saldo_min)}). (ROLLBACK)` };
        }

        const saldoAkhir = saldoAwal - nom;
        const ts = nowSql();
        const kodeTrx = `TRX-${stampCompact()}-${String(rek.id_rekening).padStart(3, '0')}`;
        const idTrx = nextId(db.transaksi, 'id_transaksi');
        const idMut = nextId(db.mutasi, 'id_mutasi');

        db.transaksi.push({
            id_transaksi: idTrx,
            id_rekening: rek.id_rekening,
            id_pegawai: idPegawai || null,
            id_biaya: null,
            kode_transaksi: kodeTrx,
            jenis_transaksi: 'tarik',
            nominal: nom,
            nominal_biaya: 0,
            keterangan: keterangan || 'Tarik tunai via teller',
            status: 'berhasil',
            tanggal_transaksi: ts,
        });

        rek.saldo = saldoAkhir;

        db.mutasi.push({
            id_mutasi: idMut,
            id_rekening: rek.id_rekening,
            id_transaksi: idTrx,
            tipe_mutasi: 'debit',
            nominal: nom,
            saldo_awal: saldoAwal,
            saldo_akhir: saldoAkhir,
            keterangan: keterangan || 'Tarik tunai via teller',
            tanggal_mutasi: ts,
        });

        saveDB(db);
        const nasabah = db.nasabah.find(n => n.id_nasabah === rek.id_nasabah) || {};
        return {
            ok: true,
            receipt: {
                prosedur: 'sp_tarik_tunai',
                jenis: 'TARIK TUNAI',
                kode_transaksi: kodeTrx,
                tanggal: ts,
                no_rekening: rek.no_rekening,
                nama_nasabah: nasabah.nama_lengkap || '-',
                nominal: nom,
                biaya: 0,
                saldo_awal: saldoAwal,
                saldo_akhir: saldoAkhir,
                keterangan: keterangan || 'Tarik tunai via teller',
            },
        };
    }

    function spTransfer(db, payload, idPegawai) {
        const { jenis_transfer, no_rek_asal, no_rek_tujuan, bank_tujuan, nama_penerima, nominal, berita } = payload;
        const nom = Number(nominal);
        if (!Number.isFinite(nom) || nom <= 0) {
            return { ok: false, error: 'SQLSTATE[45000]: Nominal transfer harus lebih besar dari 0. (ROLLBACK)' };
        }
        const rekAsal = db.rekening.find(r => r.no_rekening === String(no_rek_asal).trim());
        if (!rekAsal) return { ok: false, error: 'SQLSTATE[45000]: Rekening asal tidak ditemukan. (ROLLBACK)' };
        if (rekAsal.status !== 'aktif') return { ok: false, error: 'SQLSTATE[45000]: Rekening asal tidak berstatus aktif. (ROLLBACK)' };

        const jrAsal = db.jenis_rekening.find(j => j.id_jenis_rekening === rekAsal.id_jenis_rekening) || { saldo_min: 0 };
        const biayaAdmin = fnHitungBiayaTransfer(db, jenis_transfer);
        const totalDebit = nom + biayaAdmin;
        const saldoAsalAwal = Number(rekAsal.saldo);

        if (jenis_transfer === 'sesama_bank') {
            if (String(no_rek_asal).trim() === String(no_rek_tujuan).trim()) {
                return { ok: false, error: 'SQLSTATE[45000]: Rekening asal dan tujuan tidak boleh sama. (ROLLBACK)' };
            }
            const rekTuj = db.rekening.find(r => r.no_rekening === String(no_rek_tujuan).trim());
            if (!rekTuj) return { ok: false, error: 'SQLSTATE[45000]: Rekening tujuan NusaBank tidak ditemukan. (ROLLBACK)' };
            if (rekTuj.status !== 'aktif') return { ok: false, error: 'SQLSTATE[45000]: Kedua rekening harus berstatus aktif. (ROLLBACK)' };
            if (saldoAsalAwal - totalDebit < Number(jrAsal.saldo_min)) {
                return { ok: false, error: `SQLSTATE[45000]: Saldo pengirim tidak mencukupi (saldo minimum ${formatRupiah(jrAsal.saldo_min)}). (ROLLBACK)` };
            }

            const nasTuj = db.nasabah.find(n => n.id_nasabah === rekTuj.id_nasabah) || {};
            const nasAsal = db.nasabah.find(n => n.id_nasabah === rekAsal.id_nasabah) || {};
            const ts = nowSql();
            const stamp = stampCompact();
            const trxOutId = nextId(db.transaksi, 'id_transaksi');
            const trxInId = trxOutId + 1;
            const trfId = nextId(db.transfer, 'id_transfer');
            const mutOutId = nextId(db.mutasi, 'id_mutasi');
            const mutInId = mutOutId + 1;
            const feeRow = db.biaya.find(b => b.kode_biaya === 'BY-TRF-SES');
            const ketBerita = (berita || 'Transfer sesama NusaBank').trim();
            const kodeOut = `TRF-OUT-${stamp}-${rekAsal.id_rekening}`;
            const kodeIn = `TRF-IN-${stamp}-${rekTuj.id_rekening}`;

            db.transaksi.push(
                { id_transaksi: trxOutId, id_rekening: rekAsal.id_rekening, id_pegawai: idPegawai || null, id_biaya: feeRow ? feeRow.id_biaya : null, kode_transaksi: kodeOut, jenis_transaksi: 'transfer_keluar', nominal: nom, nominal_biaya: 0, keterangan: `Transfer ke ${rekTuj.no_rekening} - ${ketBerita}`, status: 'berhasil', tanggal_transaksi: ts },
                { id_transaksi: trxInId, id_rekening: rekTuj.id_rekening, id_pegawai: idPegawai || null, id_biaya: null, kode_transaksi: kodeIn, jenis_transaksi: 'transfer_masuk', nominal: nom, nominal_biaya: 0, keterangan: `Transfer dari ${rekAsal.no_rekening} - ${ketBerita}`, status: 'berhasil', tanggal_transaksi: ts }
            );
            db.transfer.push({
                id_transfer: trfId,
                id_transaksi_keluar: trxOutId,
                id_transaksi_masuk: trxInId,
                id_rekening_asal: rekAsal.id_rekening,
                no_rekening_tujuan: rekTuj.no_rekening,
                bank_tujuan: 'NusaBank',
                nama_penerima: nasTuj.nama_lengkap || nama_penerima || '-',
                nominal: nom,
                biaya_admin: 0,
                jenis_transfer: 'sesama_bank',
                berita: ketBerita,
                status: 'berhasil',
                tanggal_transfer: ts,
            });

            const saldoTujAwal = Number(rekTuj.saldo);
            rekAsal.saldo = saldoAsalAwal - nom;
            rekTuj.saldo = saldoTujAwal + nom;

            db.mutasi.push(
                { id_mutasi: mutOutId, id_rekening: rekAsal.id_rekening, id_transaksi: trxOutId, tipe_mutasi: 'debit', nominal: nom, saldo_awal: saldoAsalAwal, saldo_akhir: rekAsal.saldo, keterangan: `Transfer ke ${nasTuj.nama_lengkap || rekTuj.no_rekening}`, tanggal_mutasi: ts },
                { id_mutasi: mutInId, id_rekening: rekTuj.id_rekening, id_transaksi: trxInId, tipe_mutasi: 'kredit', nominal: nom, saldo_awal: saldoTujAwal, saldo_akhir: rekTuj.saldo, keterangan: `Transfer dari ${nasAsal.nama_lengkap || rekAsal.no_rekening}`, tanggal_mutasi: ts }
            );

            saveDB(db);
            return {
                ok: true,
                receipt: {
                    prosedur: 'sp_transfer_sesama_bank',
                    jenis: 'TRANSFER SESAMA NUSABANK',
                    kode_transaksi: kodeOut,
                    tanggal: ts,
                    no_rekening: `${rekAsal.no_rekening} → ${rekTuj.no_rekening}`,
                    nama_nasabah: `${nasAsal.nama_lengkap || '-'} → ${nasTuj.nama_lengkap || '-'}`,
                    nominal: nom,
                    biaya: 0,
                    saldo_awal: saldoAsalAwal,
                    saldo_akhir: rekAsal.saldo,
                    keterangan: ketBerita,
                },
            };
        }

        // Transfer antar bank
        if (!no_rek_tujuan || !bank_tujuan || !nama_penerima) {
            return { ok: false, error: 'Lengkapi bank tujuan, nomor rekening tujuan, dan nama penerima. (ROLLBACK)' };
        }
        if (saldoAsalAwal - totalDebit < Number(jrAsal.saldo_min)) {
            return { ok: false, error: `SQLSTATE[45000]: Saldo pengirim tidak mencukupi termasuk biaya admin ${formatRupiah(biayaAdmin)} (saldo minimum ${formatRupiah(jrAsal.saldo_min)}). (ROLLBACK)` };
        }

        const nasAsal = db.nasabah.find(n => n.id_nasabah === rekAsal.id_nasabah) || {};
        const ts = nowSql();
        const stamp = stampCompact();
        const trxOutId = nextId(db.transaksi, 'id_transaksi');
        const trfId = nextId(db.transfer, 'id_transfer');
        const mutOutId = nextId(db.mutasi, 'id_mutasi');
        const feeRow = db.biaya.find(b => b.kode_biaya === 'BY-TRF-ANT');
        const ketBerita = (berita || `Transfer ke ${bank_tujuan}`).trim();
        const kodeOut = `TRF-ANT-${stamp}-${rekAsal.id_rekening}`;

        db.transaksi.push({
            id_transaksi: trxOutId,
            id_rekening: rekAsal.id_rekening,
            id_pegawai: idPegawai || null,
            id_biaya: feeRow ? feeRow.id_biaya : null,
            kode_transaksi: kodeOut,
            jenis_transaksi: 'transfer_keluar',
            nominal: nom,
            nominal_biaya: biayaAdmin,
            keterangan: `Transfer ke ${bank_tujuan} - ${ketBerita}`,
            status: 'berhasil',
            tanggal_transaksi: ts,
        });
        db.transfer.push({
            id_transfer: trfId,
            id_transaksi_keluar: trxOutId,
            id_transaksi_masuk: null,
            id_rekening_asal: rekAsal.id_rekening,
            no_rekening_tujuan: String(no_rek_tujuan).trim(),
            bank_tujuan: String(bank_tujuan).trim(),
            nama_penerima: String(nama_penerima).trim(),
            nominal: nom,
            biaya_admin: biayaAdmin,
            jenis_transfer: 'antar_bank',
            berita: ketBerita,
            status: 'berhasil',
            tanggal_transfer: ts,
        });

        rekAsal.saldo = saldoAsalAwal - totalDebit;

        db.mutasi.push({
            id_mutasi: mutOutId,
            id_rekening: rekAsal.id_rekening,
            id_transaksi: trxOutId,
            tipe_mutasi: 'debit',
            nominal: totalDebit,
            saldo_awal: saldoAsalAwal,
            saldo_akhir: rekAsal.saldo,
            keterangan: `Transfer antar bank ke ${bank_tujuan} (${nama_penerima}) + biaya ${formatRupiah(biayaAdmin)}`,
            tanggal_mutasi: ts,
        });

        saveDB(db);
        return {
            ok: true,
            receipt: {
                prosedur: 'DB Transaction (Antar Bank)',
                jenis: `TRANSFER ANTAR BANK (${bank_tujuan})`,
                kode_transaksi: kodeOut,
                tanggal: ts,
                no_rekening: `${rekAsal.no_rekening} → ${no_rek_tujuan}`,
                nama_nasabah: `${nasAsal.nama_lengkap || '-'} → ${nama_penerima}`,
                nominal: nom,
                biaya: biayaAdmin,
                saldo_awal: saldoAsalAwal,
                saldo_akhir: rekAsal.saldo,
                keterangan: ketBerita,
            },
        };
    }

    global.NusaDB = {
        STORAGE_KEY,
        loadDB,
        saveDB,
        resetDB,
        nextId,
        nowSql,
        todaySql,
        formatRupiah,
        formatDateTime,
        maskCardNumber,
        escapeHtml,
        fnTotalSaldoNasabah,
        fnHitungBiayaTransfer,
        vRingkasanRekening,
        vMutasiLengkap,
        vRekapTransaksiCabang,
        spSetorTunai,
        spTarikTunai,
        spTransfer,
    };
})(window);
