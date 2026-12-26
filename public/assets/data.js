/* =====================================================================
 * NUSABANK — Data Seed & Simulasi DBMS (nusabank_db)
 * Sinkron 1:1 dengan database/sql/01_nusabank_schema_dan_data.sql
 * dan database/sql/02_nusabank_fitur_lanjutan.sql
 * ===================================================================== */

(function (global) {
    'use strict';

    const STORAGE_KEY = 'nusabank_db_v2';

    const DEFAULT_SEED = {
        cabang: [],
        pegawai: [],
        users: [
            // Akun administrator utama untuk akses portal terbatas (admin, cs, manager via index.html#gate-ops-9f4k)
            { id_user: 1, id_pegawai: null, nama: 'Administrator', email: 'admin@nusabank.id', password: 'password', role: 'admin', is_active: 1 },
        ],
        nasabah: [],
        jenis_rekening: [],
        rekening: [],
        kartu: [],
        biaya: [],
        transaksi: [],
        transfer: [],
        mutasi: [],
    };

    function deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function loadDB() {
        try {
            // Hapus cache data contoh lama agar state benar-benar bersih
            localStorage.removeItem('nusabank_db_v1');
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.rekening)) {
                    return parsed;
                }
            }
        } catch (err) {
            console.warn('Gagal membaca localStorage, memakai data awal kosong:', err);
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
