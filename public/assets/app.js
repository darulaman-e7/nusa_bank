/* =====================================================================
 * NUSABANK — Application Controller
 * Implementasi penuh alur Flowchart & Persyaratan Proyek Basis Data:
 * Login -> Validasi Tabel users -> Cek Role -> Modul RBAC -> MySQL/Demo
 * -> Laporan & Mutasi -> Konfirmasi Logout? -> Selesai
 * ===================================================================== */

(function () {
    'use strict';

    const {
        loadDB, saveDB, resetDB, nextId, nowSql, todaySql,
        formatRupiah, formatDateTime, maskCardNumber, escapeHtml,
        fnTotalSaldoNasabah, fnHitungBiayaTransfer,
        vRingkasanRekening, vMutasiLengkap, vRekapTransaksiCabang,
        spSetorTunai, spTarikTunai, spTransfer,
    } = window.NusaDB;

    const SESSION_KEY = 'nusabank_session_v1';

    let db = loadDB();
    let currentUser = loadSession();
    let activePage = 'dashboard';
    let cardRevealSet = new Set();
    let pendingDelete = null;
    let bsModals = {};

    // =================================================================
    // ROLE CONFIG (Sesuai Flowchart)
    // =================================================================
    const ROLE_META = {
        admin: {
            label: 'Admin',
            badgeClass: 'role-admin',
            icon: 'fa-user-shield',
            flowTitle: 'Kelola Master Data (Cabang, Pegawai, Users, Jenis Rekening, Biaya)',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard Admin', icon: 'fa-gauge-high' },
                { section: 'Master Data (RBAC Admin)' },
                { id: 'cabang', label: 'Master Cabang', icon: 'fa-building-columns' },
                { id: 'pegawai', label: 'Master Pegawai', icon: 'fa-id-badge' },
                { id: 'users', label: 'Kelola Users', icon: 'fa-user-lock' },
                { id: 'jenis_rekening', label: 'Jenis Rekening', icon: 'fa-layer-group' },
                { id: 'biaya', label: 'Master Biaya', icon: 'fa-tags' },
                { section: 'Dokumentasi' },
                { id: 'flowchart', label: 'Alur Sistem (Flowchart)', icon: 'fa-diagram-project' },
            ],
        },
        cs: {
            label: 'Customer Service',
            badgeClass: 'role-cs',
            icon: 'fa-headset',
            flowTitle: 'Kelola Nasabah, Pembukaan Rekening & Kartu',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard CS', icon: 'fa-gauge-high' },
                { section: 'Layanan Nasabah (RBAC CS)' },
                { id: 'nasabah', label: 'Data Nasabah', icon: 'fa-users' },
                { id: 'rekening', label: 'Rekening & Pembukaan', icon: 'fa-wallet' },
                { id: 'kartu', label: 'Manajemen Kartu', icon: 'fa-credit-card' },
                { section: 'Dokumentasi' },
                { id: 'flowchart', label: 'Alur Sistem (Flowchart)', icon: 'fa-diagram-project' },
            ],
        },
        teller: {
            label: 'Teller',
            badgeClass: 'role-teller',
            icon: 'fa-cash-register',
            flowTitle: 'Proses Setor Tunai, Tarik Tunai & Transfer',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard Teller', icon: 'fa-gauge-high' },
                { section: 'Operasional (RBAC Teller)' },
                { id: 'transaksi', label: 'Setor / Tarik / Transfer', icon: 'fa-money-bill-transfer' },
                { id: 'riwayat_transaksi', label: 'Riwayat Transaksi', icon: 'fa-clock-rotate-left' },
                { id: 'laporan_mutasi', label: 'Cek Mutasi Rekening', icon: 'fa-receipt' },
                { section: 'Dokumentasi' },
                { id: 'flowchart', label: 'Alur Sistem (Flowchart)', icon: 'fa-diagram-project' },
            ],
        },
        manager: {
            label: 'Manager',
            badgeClass: 'role-manager',
            icon: 'fa-chart-line',
            flowTitle: 'Monitoring Dashboard, Rekap Cabang & Laporan',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard Monitoring', icon: 'fa-gauge-high' },
                { section: 'Laporan & SQL Views' },
                { id: 'laporan_cabang', label: 'Rekap Transaksi Cabang', icon: 'fa-building-user' },
                { id: 'laporan_rekening', label: 'Laporan Ringkasan Rekening', icon: 'fa-file-invoice-dollar' },
                { id: 'laporan_mutasi', label: 'Laporan Mutasi Lengkap', icon: 'fa-book-open' },
                { id: 'analitik', label: 'Analitik & Agregasi SQL', icon: 'fa-chart-pie' },
                { section: 'Dokumentasi' },
                { id: 'flowchart', label: 'Alur Sistem (Flowchart)', icon: 'fa-diagram-project' },
            ],
        },
    };

    const PAGE_TITLES = {
        dashboard: ['Dashboard', 'Ringkasan operasional NusaBank'],
        cabang: ['Master Cabang', 'Kelola kantor cabang NusaBank (tabel cabang)'],
        pegawai: ['Master Pegawai', 'Kelola data pegawai per cabang (tabel pegawai)'],
        users: ['Kelola Users', 'Kelola akun login & status aktif (tabel users)'],
        jenis_rekening: ['Jenis Rekening', 'Produk tabungan & giro (tabel jenis_rekening)'],
        biaya: ['Master Biaya', 'Tarif biaya admin, transfer & kartu (tabel biaya)'],
        nasabah: ['Data Nasabah', 'CRUD data identitas nasabah (tabel nasabah)'],
        rekening: ['Rekening & Pembukaan', 'Pembukaan & pengelolaan rekening (tabel rekening)'],
        kartu: ['Manajemen Kartu', 'Penerbitan kartu debit/kredit & trigger kadaluarsa'],
        transaksi: ['Setor / Tarik / Transfer', 'Eksekusi transaksi atomik (Stored Procedure ACID)'],
        riwayat_transaksi: ['Riwayat Transaksi', 'Seluruh transaksi masuk & keluar (tabel transaksi & transfer)'],
        laporan_cabang: ['Rekap Transaksi Cabang', 'Sumber: VIEW v_rekap_transaksi_cabang'],
        laporan_rekening: ['Laporan Ringkasan Rekening', 'Sumber: VIEW v_ringkasan_rekening'],
        laporan_mutasi: ['Laporan Mutasi Lengkap', 'Sumber: VIEW v_mutasi_lengkap'],
        analitik: ['Analitik & Agregasi SQL', 'Subquery, COUNT, SUM, AVG, MIN, MAX, GROUP BY & HAVING'],
        flowchart: ['Alur Sistem (Flowchart)', 'Visualisasi alur autentikasi & RBAC NusaBank'],
    };

    // =================================================================
    // HELPERS: SESSION, TOAST, MODALS, CSV
    // =================================================================
    function loadSession() {
        try {
            const raw = sessionStorage.getItem(SESSION_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            // Sinkronkan ulang terhadap tabel users agar status nonaktif segera berlaku
            const found = db.users.find(u => u.id_user === parsed.id_user);
            if (!found || Number(found.is_active) !== 1) return null;
            return found;
        } catch {
            return null;
        }
    }

    function saveSession(user) {
        if (!user) {
            sessionStorage.removeItem(SESSION_KEY);
        } else {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id_user: user.id_user }));
        }
    }

    function showToast(message, type = 'success', title = null) {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const icons = {
            success: 'fa-circle-check text-success',
            error: 'fa-circle-xmark text-danger',
            warning: 'fa-triangle-exclamation text-warning',
            info: 'fa-circle-info text-primary',
        };
        const titles = {
            success: title || 'Berhasil',
            error: title || 'Operasi Ditolak',
            warning: title || 'Perhatian',
            info: title || 'Informasi',
        };
        const el = document.createElement('div');
        el.className = `nb-toast ${type}`;
        el.innerHTML = `
            <i class="fa-solid ${icons[type] || icons.info} mt-1"></i>
            <div class="flex-grow-1">
                <div class="fw-bold small">${escapeHtml(titles[type])}</div>
                <div class="text-muted small">${escapeHtml(message)}</div>
            </div>
            <button type="button" class="btn-close btn-sm ms-2" aria-label="Tutup"></button>
        `;
        el.querySelector('.btn-close').addEventListener('click', () => el.remove());
        container.appendChild(el);
        setTimeout(() => {
            if (el.parentNode) el.remove();
        }, 4200);
    }

    function getModal(id) {
        if (!bsModals[id]) {
            const el = document.getElementById(id);
            if (el) bsModals[id] = new bootstrap.Modal(el);
        }
        return bsModals[id];
    }

    function statusBadge(status) {
        const s = String(status || '').toLowerCase();
        return `<span class="status-pill status-${escapeHtml(s)}">${escapeHtml(status)}</span>`;
    }

    function getCabangName(id) {
        const c = db.cabang.find(x => x.id_cabang === Number(id));
        return c ? c.nama_cabang : '-';
    }

    function getPegawaiName(id) {
        if (!id) return 'Self-Service / Sistem';
        const p = db.pegawai.find(x => x.id_pegawai === Number(id));
        return p ? p.nama_lengkap : '-';
    }

    function getNasabahName(id) {
        const n = db.nasabah.find(x => x.id_nasabah === Number(id));
        return n ? n.nama_lengkap : '-';
    }

    function getJenisRekName(id) {
        const j = db.jenis_rekening.find(x => x.id_jenis_rekening === Number(id));
        return j ? j.nama_jenis : '-';
    }

    function exportCSV(filename, headers, rows) {
        const csvLines = [
            headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(','),
            ...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')),
        ];
        const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast(`File ${filename} berhasil diunduh.`, 'success', 'Export CSV');
    }

    function updateClock() {
        const el = document.getElementById('liveClock');
        if (!el) return;
        const now = new Date();
        el.textContent = now.toLocaleDateString('id-ID', {
            weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
        }) + ' · ' + now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    }

    // =================================================================
    // AUTH & SHELL RENDER
    // =================================================================
    function renderAuthState() {
        const loginView = document.getElementById('loginView');
        const appView = document.getElementById('appView');

        if (!currentUser) {
            loginView.classList.remove('d-none');
            appView.classList.add('d-none');
            renderDemoChips();
            return;
        }

        loginView.classList.add('d-none');
        appView.classList.remove('d-none');

        const meta = ROLE_META[currentUser.role] || ROLE_META.teller;
        document.getElementById('sidebarUserName').textContent = currentUser.nama;
        document.getElementById('sidebarUserEmail').textContent = currentUser.email;
        const badgeHtml = `<span class="role-badge ${meta.badgeClass}"><i class="fa-solid ${meta.icon}"></i>${meta.label}</span>`;
        document.getElementById('sidebarRoleBadge').innerHTML = badgeHtml;
        document.getElementById('topbarRoleBadge').innerHTML = badgeHtml;

        const pegawai = currentUser.id_pegawai ? db.pegawai.find(p => p.id_pegawai === currentUser.id_pegawai) : null;
        document.getElementById('topbarBranch').textContent = pegawai ? getCabangName(pegawai.id_cabang) : 'Kantor Pusat';

        // Pastikan activePage diizinkan untuk role ini
        const allowed = meta.menus.filter(m => m.id).map(m => m.id);
        if (!allowed.includes(activePage)) activePage = meta.defaultMenu;

        renderSidebar(meta);
        navigate(activePage);
    }

    function renderDemoChips() {
        const wrap = document.getElementById('demoChipContainer');
        if (!wrap) return;
        const samples = [
            { role: 'admin', label: 'Admin', email: 'admin@nusabank.id', color: '#1e2d64', desc: 'Master Data' },
            { role: 'cs', label: 'CS', email: 'alip@nusabank.id', color: '#124542', desc: 'Nasabah & Rek' },
            { role: 'teller', label: 'Teller', email: 'farhan@nusabank.id', color: '#384e18', desc: 'Setor/Tarik/Trf' },
            { role: 'manager', label: 'Manager', email: 'ika@nusabank.id', color: '#292f34', desc: 'Laporan & View' },
        ];
        wrap.innerHTML = samples.map(s => {
            const u = db.users.find(x => x.email === s.email);
            const inactive = u && Number(u.is_active) !== 1;
            return `
                <button type="button" class="demo-chip" data-fill-email="${s.email}">
                    <span class="role-tag" style="color:${s.color}">
                        ${s.label} · ${s.desc}${inactive ? ' (NONAKTIF)' : ''}
                    </span>
                    <span class="chip-email">${s.email}</span>
                </button>
            `;
        }).join('');
        wrap.querySelectorAll('[data-fill-email]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('loginEmail').value = btn.dataset.fillEmail;
                document.getElementById('loginPassword').value = 'password';
                document.getElementById('loginError').classList.add('d-none');
            });
        });
    }

    function handleLogin(e) {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim().toLowerCase();
        const pass = document.getElementById('loginPassword').value;
        const errBox = document.getElementById('loginError');
        const errText = document.getElementById('loginErrorText');

        if (!email || !pass) {
            errText.textContent = 'Email dan password wajib diisi.';
            errBox.classList.remove('d-none');
            return;
        }

        const user = db.users.find(u => u.email.toLowerCase() === email);
        if (!user || user.password !== pass) {
            errText.textContent = 'Email atau password tidak valid. Silakan periksa kembali akun di tabel users.';
            errBox.classList.remove('d-none');
            return;
        }
        if (Number(user.is_active) !== 1) {
            errText.textContent = 'Akun ini berstatus NONAKTIF (is_active = 0). Hubungi Administrator untuk mengaktifkan kembali.';
            errBox.classList.remove('d-none');
            return;
        }

        errBox.classList.add('d-none');
        currentUser = user;
        saveSession(user);
        activePage = 'dashboard';
        renderAuthState();
        showToast(`Selamat datang, ${user.nama} (${ROLE_META[user.role].label}).`, 'success', 'Login Berhasil');
    }

    function renderSidebar(meta) {
        const nav = document.getElementById('sidebarNav');
        nav.innerHTML = meta.menus.map(item => {
            if (item.section) {
                return `<div class="sidebar-section-label">${escapeHtml(item.section)}</div>`;
            }
            const active = item.id === activePage ? 'active' : '';
            return `
                <button type="button" class="sidebar-link ${active}" data-nav="${item.id}">
                    <i class="fa-solid ${item.icon}"></i>
                    <span>${escapeHtml(item.label)}</span>
                </button>
            `;
        }).join('');
        nav.querySelectorAll('[data-nav]').forEach(btn => {
            btn.addEventListener('click', () => {
                navigate(btn.dataset.nav);
                closeMobileSidebar();
            });
        });
    }

    function closeMobileSidebar() {
        document.getElementById('sidebar').classList.remove('show');
        document.getElementById('sidebarBackdrop').classList.remove('show');
    }

    function navigate(pageId) {
        const meta = ROLE_META[currentUser.role];
        const allowed = meta.menus.filter(m => m.id).map(m => m.id);
        if (!allowed.includes(pageId)) {
            showToast('Akses ditolak: role Anda tidak memiliki izin membuka modul ini.', 'error', 'RBAC');
            return;
        }
        activePage = pageId;
        document.querySelectorAll('.sidebar-link').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.nav === pageId);
        });
        const [title, sub] = PAGE_TITLES[pageId] || ['NusaBank', ''];
        document.getElementById('pageTitle').textContent = title;
        document.getElementById('pageSubtitle').textContent = sub;

        const container = document.getElementById('mainContent');
        const renderers = {
            dashboard: renderDashboard,
            cabang: renderCabang,
            pegawai: renderPegawai,
            users: renderUsers,
            jenis_rekening: renderJenisRekening,
            biaya: renderBiaya,
            nasabah: renderNasabah,
            rekening: renderRekening,
            kartu: renderKartu,
            transaksi: renderTransaksi,
            riwayat_transaksi: renderRiwayatTransaksi,
            laporan_cabang: renderLaporanCabang,
            laporan_rekening: renderLaporanRekening,
            laporan_mutasi: renderLaporanMutasi,
            analitik: renderAnalitik,
            flowchart: renderFlowchart,
        };
        if (renderers[pageId]) {
            renderers[pageId](container);
        }
    }

    // =================================================================
    // DASHBOARD (Disesuaikan dengan Role)
    // =================================================================
    function renderDashboard(container) {
        const totalSaldo = db.rekening.filter(r => r.status === 'aktif').reduce((s, r) => s + Number(r.saldo), 0);
        const totalRekAktif = db.rekening.filter(r => r.status === 'aktif').length;
        const totalNasabah = db.nasabah.length;
        const totalTrx = db.transaksi.length;
        const totalVolume = db.transaksi.filter(t => t.status === 'berhasil').reduce((s, t) => s + Number(t.nominal), 0);
        const totalKartuAktif = db.kartu.filter(k => k.status === 'aktif').length;
        const meta = ROLE_META[currentUser.role];

        const recentMutasi = vMutasiLengkap(db).slice(0, 6);

        let quickActions = '';
        if (currentUser.role === 'admin') {
            quickActions = `
                <button class="btn btn-navy btn-sm" data-go="cabang"><i class="fa-solid fa-building-columns me-1"></i> Kelola Cabang</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="pegawai"><i class="fa-solid fa-id-badge me-1"></i> Kelola Pegawai</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="users"><i class="fa-solid fa-user-lock me-1"></i> Kelola Users</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="biaya"><i class="fa-solid fa-tags me-1"></i> Master Biaya</button>
            `;
        } else if (currentUser.role === 'cs') {
            quickActions = `
                <button class="btn btn-teal btn-sm" data-go="nasabah"><i class="fa-solid fa-user-plus me-1"></i> Kelola Nasabah</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="rekening"><i class="fa-solid fa-wallet me-1"></i> Buka Rekening</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="kartu"><i class="fa-solid fa-credit-card me-1"></i> Terbitkan Kartu</button>
            `;
        } else if (currentUser.role === 'teller') {
            quickActions = `
                <button class="btn btn-olive btn-sm" data-go="transaksi"><i class="fa-solid fa-money-bill-transfer me-1"></i> Setor / Tarik / Transfer</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="riwayat_transaksi"><i class="fa-solid fa-clock-rotate-left me-1"></i> Riwayat Transaksi</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="laporan_mutasi"><i class="fa-solid fa-receipt me-1"></i> Cek Mutasi</button>
            `;
        } else {
            quickActions = `
                <button class="btn btn-dark btn-sm" data-go="laporan_cabang"><i class="fa-solid fa-building-user me-1"></i> Rekap Cabang</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="laporan_rekening"><i class="fa-solid fa-file-invoice-dollar me-1"></i> Ringkasan Rekening</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="laporan_mutasi"><i class="fa-solid fa-book-open me-1"></i> Mutasi Lengkap</button>
                <button class="btn btn-outline-secondary btn-sm" data-go="analitik"><i class="fa-solid fa-chart-pie me-1"></i> Analitik SQL</button>
            `;
        }

        container.innerHTML = `
            <div class="nb-card mb-4 p-4" style="background: linear-gradient(120deg, #1b2a5b 0%, #124542 100%); color: #fff; border: 0;">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div>
                        <span class="role-badge bg-white text-dark mb-2"><i class="fa-solid ${meta.icon}"></i> Role: ${meta.label}</span>
                        <h4 class="fw-bold mb-1">Selamat Datang, ${escapeHtml(currentUser.nama)}!</h4>
                        <p class="mb-0 opacity-75 small">Wewenang sesuai flowchart: <strong>${escapeHtml(meta.flowTitle)}</strong></p>
                    </div>
                    <button class="btn btn-warning btn-sm fw-semibold" data-go="flowchart">
                        <i class="fa-solid fa-diagram-project me-1"></i> Lihat Posisi di Flowchart
                    </button>
                </div>
            </div>

            <div class="row g-3 mb-4">
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#1b2a5b;--kpi-soft:#eef2ff;">
                        <div class="d-flex justify-content-between align-items-start">
                            <div>
                                <div class="kpi-label">Total Dana Kelolaan</div>
                                <div class="kpi-value">${formatRupiah(totalSaldo)}</div>
                                <div class="kpi-sub">${totalRekAktif} rekening aktif</div>
                            </div>
                            <div class="kpi-icon"><i class="fa-solid fa-vault"></i></div>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#124542;--kpi-soft:#e6f4f2;">
                        <div class="d-flex justify-content-between align-items-start">
                            <div>
                                <div class="kpi-label">Total Nasabah</div>
                                <div class="kpi-value">${totalNasabah}</div>
                                <div class="kpi-sub">${totalKartuAktif} kartu aktif beredar</div>
                            </div>
                            <div class="kpi-icon"><i class="fa-solid fa-users"></i></div>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#354d16;--kpi-soft:#eef5e6;">
                        <div class="d-flex justify-content-between align-items-start">
                            <div>
                                <div class="kpi-label">Volume Transaksi</div>
                                <div class="kpi-value">${formatRupiah(totalVolume)}</div>
                                <div class="kpi-sub">${totalTrx} transaksi tercatat</div>
                            </div>
                            <div class="kpi-icon"><i class="fa-solid fa-arrow-right-arrow-left"></i></div>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#292f34;--kpi-soft:#f1f5f9;">
                        <div class="d-flex justify-content-between align-items-start">
                            <div>
                                <div class="kpi-label">Kantor Cabang & Staf</div>
                                <div class="kpi-value">${db.cabang.length} <span class="fs-6 text-muted fw-normal">cabang</span></div>
                                <div class="kpi-sub">${db.pegawai.length} pegawai · ${db.users.filter(u => Number(u.is_active) === 1).length} user aktif</div>
                            </div>
                            <div class="kpi-icon"><i class="fa-solid fa-building-columns"></i></div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="row g-3">
                <div class="col-12 col-xl-8">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-clock-rotate-left text-primary me-2"></i>Aktivitas Mutasi Terbaru</h6>
                                <small class="text-muted">Audit trail langsung dari <span class="font-mono">v_mutasi_lengkap</span></small>
                            </div>
                            ${currentUser.role === 'teller' || currentUser.role === 'manager'
                                ? `<button class="btn btn-outline-secondary btn-sm" data-go="laporan_mutasi">Lihat Semua</button>`
                                : ''}
                        </div>
                        <div class="table-responsive">
                            <table class="table table-nb mb-0">
                                <thead>
                                    <tr>
                                        <th>Waktu</th>
                                        <th>No. Rekening / Nasabah</th>
                                        <th>Tipe</th>
                                        <th class="text-end">Nominal</th>
                                        <th class="text-end">Saldo Akhir</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${recentMutasi.map(m => `
                                        <tr>
                                            <td class="text-nowrap small text-muted">${escapeHtml(formatDateTime(m.tanggal_mutasi))}</td>
                                            <td>
                                                <div class="fw-semibold">${escapeHtml(m.nama_nasabah)}</div>
                                                <div class="font-mono small text-muted">${escapeHtml(m.no_rekening)}</div>
                                            </td>
                                            <td>${statusBadge(m.tipe_mutasi)}</td>
                                            <td class="text-end fw-semibold ${m.tipe_mutasi === 'kredit' ? 'text-success' : 'text-danger'}">
                                                ${m.tipe_mutasi === 'kredit' ? '+' : '-'}${formatRupiah(m.nominal)}
                                            </td>
                                            <td class="text-end fw-semibold">${formatRupiah(m.saldo_akhir)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-xl-4">
                    <div class="nb-card mb-3">
                        <div class="nb-card-header">
                            <h6 class="fw-bold mb-0"><i class="fa-solid fa-bolt text-warning me-2"></i>Aksi Cepat (${escapeHtml(meta.label)})</h6>
                        </div>
                        <div class="p-3 d-flex flex-wrap gap-2">
                            ${quickActions}
                        </div>
                    </div>
                    <div class="nb-card">
                        <div class="nb-card-header">
                            <h6 class="fw-bold mb-0"><i class="fa-solid fa-database text-success me-2"></i>Arsitektur Basis Data</h6>
                        </div>
                        <div class="p-3 small">
                            <div class="d-flex justify-content-between py-1 border-bottom">
                                <span class="text-muted">Skema Database</span>
                                <span class="font-mono fw-semibold">nusabank_db (3NF)</span>
                            </div>
                            <div class="d-flex justify-content-between py-1 border-bottom">
                                <span class="text-muted">Total Tabel & FK</span>
                                <span class="fw-semibold">11 Tabel · 14 FK</span>
                            </div>
                            <div class="d-flex justify-content-between py-1 border-bottom">
                                <span class="text-muted">SQL Views</span>
                                <span class="fw-semibold">3 Views Siap Pakai</span>
                            </div>
                            <div class="d-flex justify-content-between py-1 border-bottom">
                                <span class="text-muted">Stored Procedures</span>
                                <span class="fw-semibold">3 SP Atomik (ACID)</span>
                            </div>
                            <div class="d-flex justify-content-between py-1">
                                <span class="text-muted">Trigger & Function</span>
                                <span class="fw-semibold">2 Trigger · 2 Function</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        container.querySelectorAll('[data-go]').forEach(btn => {
            btn.addEventListener('click', () => navigate(btn.dataset.go));
        });
    }

    // =================================================================
    // GENERIC MODAL HELPERS (FORM / DETAIL / DELETE)
    // =================================================================
    function openFormModal(title, fieldsHtml, onSubmit, submitLabel = 'Simpan Data') {
        document.getElementById('formModalTitle').textContent = title;
        document.getElementById('formModalBody').innerHTML = fieldsHtml;
        document.getElementById('formModalSubmit').innerHTML = `<i class="fa-solid fa-floppy-disk me-1"></i> ${escapeHtml(submitLabel)}`;
        document.getElementById('formModalError').classList.add('d-none');

        const form = document.getElementById('genericForm');
        form.onsubmit = (e) => {
            e.preventDefault();
            const fd = new FormData(form);
            const data = Object.fromEntries(fd.entries());
            const res = onSubmit(data, form);
            if (res && res.error) {
                const errEl = document.getElementById('formModalError');
                errEl.textContent = res.error;
                errEl.classList.remove('d-none');
                return;
            }
            getModal('formModal').hide();
        };
        getModal('formModal').show();
    }

    function openDetailModal(title, html) {
        document.getElementById('detailModalTitle').textContent = title;
        document.getElementById('detailModalBody').innerHTML = html;
        getModal('detailModal').show();
    }

    function confirmDelete(label, onConfirm) {
        document.getElementById('deleteItemName').textContent = label;
        pendingDelete = onConfirm;
        getModal('deleteModal').show();
    }

    // =================================================================
    // ADMIN: 1. MASTER CABANG
    // =================================================================
    function renderCabang(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-building-columns text-primary me-2"></i>Data Kantor Cabang</h6>
                        <span class="sql-pill mt-1">SELECT * FROM cabang</span>
                    </div>
                    <button class="btn btn-navy btn-sm" id="btnAddCabang"><i class="fa-solid fa-plus me-1"></i> Tambah Cabang</button>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:260px" id="searchCabang" placeholder="Cari kode, nama, kota...">
                    <select class="form-select form-select-sm" style="max-width:160px" id="filterCabangStatus">
                        <option value="">Semua Status</option>
                        <option value="aktif">Aktif</option>
                        <option value="nonaktif">Nonaktif</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead>
                            <tr>
                                <th>Kode</th><th>Nama Cabang</th><th>Kota</th><th>Telepon</th><th>Pegawai / Rek</th><th>Status</th><th class="text-end">Aksi</th>
                            </tr>
                        </thead>
                        <tbody id="tbodyCabang"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            const q = document.getElementById('searchCabang').value.trim().toLowerCase();
            const st = document.getElementById('filterCabangStatus').value;
            const rows = db.cabang.filter(c => {
                const matchQ = !q || `${c.kode_cabang} ${c.nama_cabang} ${c.kota} ${c.alamat}`.toLowerCase().includes(q);
                const matchS = !st || c.status === st;
                return matchQ && matchS;
            });
            document.getElementById('tbodyCabang').innerHTML = rows.length ? rows.map(c => {
                const pCnt = db.pegawai.filter(p => p.id_cabang === c.id_cabang).length;
                const rCnt = db.rekening.filter(r => r.id_cabang === c.id_cabang).length;
                return `
                    <tr>
                        <td><span class="font-mono fw-semibold">${escapeHtml(c.kode_cabang)}</span></td>
                        <td><div class="fw-semibold">${escapeHtml(c.nama_cabang)}</div><div class="small text-muted">${escapeHtml(c.alamat)}</div></td>
                        <td>${escapeHtml(c.kota)}</td>
                        <td class="text-nowrap">${escapeHtml(c.telepon)}</td>
                        <td><span class="badge bg-light text-dark border">${pCnt} pegawai</span> <span class="badge bg-light text-dark border">${rCnt} rek</span></td>
                        <td>${statusBadge(c.status)}</td>
                        <td class="text-end text-nowrap">
                            <button class="btn btn-sm btn-outline-primary" data-edit="${c.id_cabang}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button class="btn btn-sm btn-outline-danger" data-del="${c.id_cabang}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                        </td>
                    </tr>
                `;
            }).join('') : `<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada data cabang yang cocok.</td></tr>`;

            container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openCabangForm(Number(b.dataset.edit))));
            container.querySelectorAll('[data-del]').forEach(b => {
                const c = db.cabang.find(x => x.id_cabang === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`${c.kode_cabang} — ${c.nama_cabang}`, () => {
                    const hasPeg = db.pegawai.some(p => p.id_cabang === c.id_cabang);
                    const hasRek = db.rekening.some(r => r.id_cabang === c.id_cabang);
                    if (hasPeg || hasRek) {
                        showToast('FK Constraint ON DELETE RESTRICT: Cabang masih dipakai oleh data pegawai/rekening.', 'error', 'Gagal Menghapus');
                        return;
                    }
                    db.cabang = db.cabang.filter(x => x.id_cabang !== c.id_cabang);
                    saveDB(db);
                    draw();
                    showToast('Data cabang berhasil dihapus.');
                }));
            });
        };

        const openCabangForm = (id = null) => {
            const c = id ? db.cabang.find(x => x.id_cabang === id) : { kode_cabang: '', nama_cabang: '', alamat: '', kota: '', telepon: '', status: 'aktif' };
            openFormModal(id ? 'Edit Cabang' : 'Tambah Cabang Baru', `
                <div class="row g-3">
                    <div class="col-md-5"><label class="form-label small fw-semibold">Kode Cabang *</label><input name="kode_cabang" class="form-control" value="${escapeHtml(c.kode_cabang)}" placeholder="NB-SKW01" required></div>
                    <div class="col-md-7"><label class="form-label small fw-semibold">Status *</label><select name="status" class="form-select"><option value="aktif" ${c.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${c.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option></select></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Nama Cabang *</label><input name="nama_cabang" class="form-control" value="${escapeHtml(c.nama_cabang)}" required></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Alamat *</label><input name="alamat" class="form-control" value="${escapeHtml(c.alamat)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Kota *</label><input name="kota" class="form-control" value="${escapeHtml(c.kota)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Telepon *</label><input name="telepon" class="form-control" value="${escapeHtml(c.telepon)}" required></div>
                </div>
            `, (data) => {
                const kode = data.kode_cabang.trim().toUpperCase();
                if (db.cabang.some(x => x.kode_cabang.toUpperCase() === kode && x.id_cabang !== id)) {
                    return { error: `UNIQUE Constraint Violation: Kode cabang "${kode}" sudah terdaftar.` };
                }
                if (id) {
                    Object.assign(c, { ...data, kode_cabang: kode });
                    showToast('Data cabang berhasil diperbarui.');
                } else {
                    db.cabang.push({ id_cabang: nextId(db.cabang, 'id_cabang'), ...data, kode_cabang: kode });
                    showToast('Cabang baru berhasil ditambahkan ke database.');
                }
                saveDB(db);
                draw();
            });
        };

        document.getElementById('btnAddCabang').addEventListener('click', () => openCabangForm(null));
        document.getElementById('searchCabang').addEventListener('input', draw);
        document.getElementById('filterCabangStatus').addEventListener('change', draw);
        draw();
    }

    // =================================================================
    // ADMIN: 2. MASTER PEGAWAI
    // =================================================================
    function renderPegawai(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-id-badge text-primary me-2"></i>Data Pegawai</h6>
                        <span class="sql-pill mt-1">SELECT p.*, c.nama_cabang FROM pegawai p JOIN cabang c</span>
                    </div>
                    <button class="btn btn-navy btn-sm" id="btnAddPegawai"><i class="fa-solid fa-plus me-1"></i> Tambah Pegawai</button>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:250px" id="searchPegawai" placeholder="Cari NIP, nama, email...">
                    <select class="form-select form-select-sm" style="max-width:210px" id="filterPegCabang">
                        <option value="">Semua Cabang</option>
                        ${db.cabang.map(c => `<option value="${c.id_cabang}">${escapeHtml(c.nama_cabang)}</option>`).join('')}
                    </select>
                    <select class="form-select form-select-sm" style="max-width:170px" id="filterPegJabatan">
                        <option value="">Semua Jabatan</option>
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="teller">Teller</option>
                        <option value="customer_service">Customer Service</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>NIP</th><th>Nama Pegawai</th><th>Jabatan</th><th>Cabang</th><th>Kontak</th><th>Status</th><th class="text-end">Aksi</th></tr></thead>
                        <tbody id="tbodyPegawai"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            const q = document.getElementById('searchPegawai').value.trim().toLowerCase();
            const cab = document.getElementById('filterPegCabang').value;
            const jab = document.getElementById('filterPegJabatan').value;
            const rows = db.pegawai.filter(p => {
                const mq = !q || `${p.nip} ${p.nama_lengkap} ${p.email}`.toLowerCase().includes(q);
                const mc = !cab || String(p.id_cabang) === cab;
                const mj = !jab || p.jabatan === jab;
                return mq && mc && mj;
            });
            document.getElementById('tbodyPegawai').innerHTML = rows.length ? rows.map(p => `
                <tr>
                    <td class="font-mono fw-semibold">${escapeHtml(p.nip)}</td>
                    <td class="fw-semibold">${escapeHtml(p.nama_lengkap)}</td>
                    <td><span class="badge bg-light text-dark border text-capitalize">${escapeHtml(p.jabatan.replace('_', ' '))}</span></td>
                    <td>${escapeHtml(getCabangName(p.id_cabang))}</td>
                    <td><div class="small">${escapeHtml(p.email)}</div><div class="small text-muted">${escapeHtml(p.telepon)}</div></td>
                    <td>${statusBadge(p.status)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary" data-edit="${p.id_pegawai}"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-sm btn-outline-danger" data-del="${p.id_pegawai}"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('') : `<tr><td colspan="7" class="text-center text-muted py-4">Data pegawai tidak ditemukan.</td></tr>`;

            container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openPegForm(Number(b.dataset.edit))));
            container.querySelectorAll('[data-del]').forEach(b => {
                const p = db.pegawai.find(x => x.id_pegawai === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`${p.nip} — ${p.nama_lengkap}`, () => {
                    const hasUser = db.users.some(u => u.id_pegawai === p.id_pegawai);
                    const hasTrx = db.transaksi.some(t => t.id_pegawai === p.id_pegawai);
                    if (hasUser || hasTrx) {
                        showToast('FK Constraint ON DELETE RESTRICT: Pegawai masih terhubung ke tabel users/transaksi.', 'error', 'Gagal Menghapus');
                        return;
                    }
                    db.pegawai = db.pegawai.filter(x => x.id_pegawai !== p.id_pegawai);
                    saveDB(db);
                    draw();
                    showToast('Data pegawai berhasil dihapus.');
                }));
            });
        };

        const openPegForm = (id = null) => {
            const p = id ? db.pegawai.find(x => x.id_pegawai === id) : { id_cabang: db.cabang[0]?.id_cabang || 1, nip: '', nama_lengkap: '', jabatan: 'teller', email: '', telepon: '', status: 'aktif' };
            openFormModal(id ? 'Edit Pegawai' : 'Tambah Pegawai Baru', `
                <div class="row g-3">
                    <div class="col-md-6"><label class="form-label small fw-semibold">NIP *</label><input name="nip" class="form-control" value="${escapeHtml(p.nip)}" placeholder="NIP-2026007" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Cabang *</label><select name="id_cabang" class="form-select">${db.cabang.map(c => `<option value="${c.id_cabang}" ${c.id_cabang === p.id_cabang ? 'selected' : ''}>${escapeHtml(c.nama_cabang)}</option>`).join('')}</select></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Nama Lengkap *</label><input name="nama_lengkap" class="form-control" value="${escapeHtml(p.nama_lengkap)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Jabatan *</label><select name="jabatan" class="form-select">
                        ${['admin', 'manager', 'teller', 'customer_service'].map(j => `<option value="${j}" ${p.jabatan === j ? 'selected' : ''}>${j.replace('_', ' ')}</option>`).join('')}
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Status *</label><select name="status" class="form-select"><option value="aktif" ${p.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${p.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option></select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Email Dinas *</label><input type="email" name="email" class="form-control" value="${escapeHtml(p.email)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Telepon *</label><input name="telepon" class="form-control" value="${escapeHtml(p.telepon)}" required></div>
                </div>
            `, (data) => {
                if (db.pegawai.some(x => x.nip.toUpperCase() === data.nip.trim().toUpperCase() && x.id_pegawai !== id)) {
                    return { error: `UNIQUE Constraint Violation: NIP "${data.nip}" sudah terdaftar.` };
                }
                if (db.pegawai.some(x => x.email.toLowerCase() === data.email.trim().toLowerCase() && x.id_pegawai !== id)) {
                    return { error: `UNIQUE Constraint Violation: Email "${data.email}" sudah digunakan pegawai lain.` };
                }
                const clean = { ...data, id_cabang: Number(data.id_cabang), nip: data.nip.trim().toUpperCase(), email: data.email.trim().toLowerCase() };
                if (id) {
                    Object.assign(p, clean);
                    showToast('Data pegawai berhasil diperbarui.');
                } else {
                    db.pegawai.push({ id_pegawai: nextId(db.pegawai, 'id_pegawai'), ...clean });
                    showToast('Pegawai baru berhasil disimpan.');
                }
                saveDB(db);
                draw();
            });
        };

        document.getElementById('btnAddPegawai').addEventListener('click', () => openPegForm(null));
        ['searchPegawai', 'filterPegCabang', 'filterPegJabatan'].forEach(id => {
            document.getElementById(id).addEventListener(id === 'searchPegawai' ? 'input' : 'change', draw);
        });
        draw();
    }

    // =================================================================
    // ADMIN: 3. KELOLA USERS (termasuk toggle is_active untuk uji flowchart)
    // =================================================================
    function renderUsers(container) {
        container.innerHTML = `
            <div class="alert alert-light border small d-flex align-items-center gap-2 mb-3">
                <i class="fa-solid fa-lightbulb text-warning"></i>
                <span>Tips demo flowchart: Anda dapat menonaktifkan akun (toggle <strong>is_active = 0</strong>) lalu mencoba login ulang untuk mendemonstrasikan cabang <em>"Tidak Valid / Nonaktif → Tampilkan Pesan Error"</em>.</span>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-user-lock text-primary me-2"></i>Kelola Akun Aplikasi (Users)</h6>
                        <span class="sql-pill mt-1">SELECT * FROM users</span>
                    </div>
                    <button class="btn btn-navy btn-sm" id="btnAddUser"><i class="fa-solid fa-plus me-1"></i> Tambah User</button>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:250px" id="searchUser" placeholder="Cari nama atau email...">
                    <select class="form-select form-select-sm" style="max-width:160px" id="filterUserRole">
                        <option value="">Semua Role</option>
                        <option value="admin">Admin</option>
                        <option value="cs">CS</option>
                        <option value="teller">Teller</option>
                        <option value="manager">Manager</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>Nama</th><th>Email Login</th><th>Pegawai Terkait</th><th>Role</th><th>Status Aktif</th><th class="text-end">Aksi</th></tr></thead>
                        <tbody id="tbodyUsers"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            const q = document.getElementById('searchUser').value.trim().toLowerCase();
            const role = document.getElementById('filterUserRole').value;
            const rows = db.users.filter(u => {
                const mq = !q || `${u.nama} ${u.email}`.toLowerCase().includes(q);
                const mr = !role || u.role === role;
                return mq && mr;
            });
            document.getElementById('tbodyUsers').innerHTML = rows.length ? rows.map(u => {
                const meta = ROLE_META[u.role] || ROLE_META.teller;
                const isSelf = u.id_user === currentUser.id_user;
                return `
                    <tr>
                        <td class="fw-semibold">${escapeHtml(u.nama)} ${isSelf ? '<span class="badge bg-info-subtle text-info-emphasis ms-1">Anda</span>' : ''}</td>
                        <td class="font-mono small">${escapeHtml(u.email)}</td>
                        <td class="small text-muted">${escapeHtml(u.id_pegawai ? getPegawaiName(u.id_pegawai) : 'Tanpa relasi pegawai')}</td>
                        <td><span class="role-badge ${meta.badgeClass}">${meta.label}</span></td>
                        <td>${Number(u.is_active) === 1 ? statusBadge('aktif') : statusBadge('nonaktif')}</td>
                        <td class="text-end text-nowrap">
                            <button class="btn btn-sm btn-outline-warning" data-toggle="${u.id_user}" title="Toggle Aktif/Nonaktif" ${isSelf ? 'disabled' : ''}>
                                <i class="fa-solid ${Number(u.is_active) === 1 ? 'fa-ban' : 'fa-check'}"></i>
                            </button>
                            <button class="btn btn-sm btn-outline-primary" data-edit="${u.id_user}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button class="btn btn-sm btn-outline-danger" data-del="${u.id_user}" title="Hapus" ${isSelf ? 'disabled' : ''}><i class="fa-solid fa-trash"></i></button>
                        </td>
                    </tr>
                `;
            }).join('') : `<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada akun ditemukan.</td></tr>`;

            container.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => {
                const u = db.users.find(x => x.id_user === Number(b.dataset.toggle));
                u.is_active = Number(u.is_active) === 1 ? 0 : 1;
                saveDB(db);
                draw();
                showToast(`Akun ${u.email} diubah menjadi ${u.is_active ? 'AKTIF' : 'NONAKTIF'}.`, 'warning');
            }));
            container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openUserForm(Number(b.dataset.edit))));
            container.querySelectorAll('[data-del]').forEach(b => {
                const u = db.users.find(x => x.id_user === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`${u.nama} (${u.email})`, () => {
                    db.users = db.users.filter(x => x.id_user !== u.id_user);
                    saveDB(db);
                    draw();
                    showToast('Akun user berhasil dihapus.');
                }));
            });
        };

        const openUserForm = (id = null) => {
            const u = id ? db.users.find(x => x.id_user === id) : { id_pegawai: '', nama: '', email: '', role: 'teller', is_active: 1 };
            openFormModal(id ? 'Edit Akun User' : 'Tambah Akun User', `
                <div class="row g-3">
                    <div class="col-12"><label class="form-label small fw-semibold">Nama Tampilan *</label><input name="nama" class="form-control" value="${escapeHtml(u.nama)}" required></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Email Login *</label><input type="email" name="email" class="form-control" value="${escapeHtml(u.email)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Role *</label><select name="role" class="form-select">
                        ${['admin', 'cs', 'teller', 'manager'].map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLE_META[r].label}</option>`).join('')}
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Status *</label><select name="is_active" class="form-select">
                        <option value="1" ${Number(u.is_active) === 1 ? 'selected' : ''}>Aktif (1)</option>
                        <option value="0" ${Number(u.is_active) === 0 ? 'selected' : ''}>Nonaktif (0)</option>
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Relasi Pegawai (Opsional)</label><select name="id_pegawai" class="form-select">
                        <option value="">-- Tidak terikat --</option>
                        ${db.pegawai.map(p => `<option value="${p.id_pegawai}" ${Number(u.id_pegawai) === p.id_pegawai ? 'selected' : ''}>${escapeHtml(p.nip)} — ${escapeHtml(p.nama_lengkap)}</option>`).join('')}
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">${id ? 'Password Baru (kosongkan jika tetap)' : 'Password *'}</label><input type="password" name="password" class="form-control" ${id ? '' : 'required'} minlength="4"></div>
                </div>
            `, (data) => {
                const email = data.email.trim().toLowerCase();
                if (db.users.some(x => x.email.toLowerCase() === email && x.id_user !== id)) {
                    return { error: `UNIQUE Constraint Violation: Email "${email}" sudah terdaftar.` };
                }
                const pegId = data.id_pegawai ? Number(data.id_pegawai) : null;
                if (pegId && db.users.some(x => Number(x.id_pegawai) === pegId && x.id_user !== id)) {
                    return { error: 'UNIQUE Constraint Violation: Pegawai tersebut sudah memiliki akun login (relasi 1:1).' };
                }
                if (id) {
                    u.nama = data.nama.trim();
                    u.email = email;
                    u.role = data.role;
                    u.is_active = Number(data.is_active);
                    u.id_pegawai = pegId;
                    if (data.password) u.password = data.password;
                    showToast('Akun user berhasil diperbarui.');
                } else {
                    db.users.push({
                        id_user: nextId(db.users, 'id_user'),
                        id_pegawai: pegId,
                        nama: data.nama.trim(),
                        email,
                        password: data.password,
                        role: data.role,
                        is_active: Number(data.is_active),
                    });
                    showToast('Akun user baru berhasil ditambahkan.');
                }
                saveDB(db);
                draw();
            });
        };

        document.getElementById('btnAddUser').addEventListener('click', () => openUserForm(null));
        document.getElementById('searchUser').addEventListener('input', draw);
        document.getElementById('filterUserRole').addEventListener('change', draw);
        draw();
    }

    // =================================================================
    // ADMIN: 4. JENIS REKENING
    // =================================================================
    function renderJenisRekening(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-layer-group text-primary me-2"></i>Master Jenis Rekening</h6>
                        <span class="sql-pill mt-1">SELECT * FROM jenis_rekening</span>
                    </div>
                    <button class="btn btn-navy btn-sm" id="btnAddJR"><i class="fa-solid fa-plus me-1"></i> Tambah Produk</button>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>Kode</th><th>Nama Produk</th><th class="text-end">Setoran Awal Min</th><th class="text-end">Saldo Min</th><th class="text-end">Bunga/Thn</th><th class="text-end">Admin/Bln</th><th class="text-end">Limit Transfer</th><th class="text-end">Aksi</th></tr></thead>
                        <tbody id="tbodyJR"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            document.getElementById('tbodyJR').innerHTML = db.jenis_rekening.map(j => `
                <tr>
                    <td class="font-mono fw-semibold">${escapeHtml(j.kode_jenis)}</td>
                    <td><div class="fw-semibold">${escapeHtml(j.nama_jenis)}</div><div class="small text-muted">${escapeHtml(j.deskripsi || '')}</div></td>
                    <td class="text-end">${formatRupiah(j.setoran_awal_min)}</td>
                    <td class="text-end">${formatRupiah(j.saldo_min)}</td>
                    <td class="text-end">${Number(j.bunga_tahunan).toFixed(2)}%</td>
                    <td class="text-end">${formatRupiah(j.biaya_admin_bulanan)}</td>
                    <td class="text-end">${formatRupiah(j.limit_transfer_harian)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary" data-edit="${j.id_jenis_rekening}"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-sm btn-outline-danger" data-del="${j.id_jenis_rekening}"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('');

            container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openJRForm(Number(b.dataset.edit))));
            container.querySelectorAll('[data-del]').forEach(b => {
                const j = db.jenis_rekening.find(x => x.id_jenis_rekening === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`${j.kode_jenis} — ${j.nama_jenis}`, () => {
                    if (db.rekening.some(r => r.id_jenis_rekening === j.id_jenis_rekening)) {
                        showToast('FK Constraint ON DELETE RESTRICT: Jenis rekening sedang digunakan oleh rekening aktif.', 'error', 'Gagal Menghapus');
                        return;
                    }
                    db.jenis_rekening = db.jenis_rekening.filter(x => x.id_jenis_rekening !== j.id_jenis_rekening);
                    saveDB(db);
                    draw();
                    showToast('Produk jenis rekening berhasil dihapus.');
                }));
            });
        };

        const openJRForm = (id = null) => {
            const j = id ? db.jenis_rekening.find(x => x.id_jenis_rekening === id) : { kode_jenis: '', nama_jenis: '', setoran_awal_min: 100000, saldo_min: 50000, bunga_tahunan: 1.5, biaya_admin_bulanan: 10000, limit_transfer_harian: 50000000, deskripsi: '' };
            openFormModal(id ? 'Edit Jenis Rekening' : 'Tambah Jenis Rekening', `
                <div class="row g-3">
                    <div class="col-md-4"><label class="form-label small fw-semibold">Kode Jenis *</label><input name="kode_jenis" class="form-control" value="${escapeHtml(j.kode_jenis)}" required></div>
                    <div class="col-md-8"><label class="form-label small fw-semibold">Nama Produk *</label><input name="nama_jenis" class="form-control" value="${escapeHtml(j.nama_jenis)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Setoran Awal Min (Rp) *</label><input type="number" min="0" name="setoran_awal_min" class="form-control" value="${j.setoran_awal_min}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Saldo Minimum (Rp) *</label><input type="number" min="0" name="saldo_min" class="form-control" value="${j.saldo_min}" required></div>
                    <div class="col-md-4"><label class="form-label small fw-semibold">Bunga/Thn (%) *</label><input type="number" step="0.01" min="0" name="bunga_tahunan" class="form-control" value="${j.bunga_tahunan}" required></div>
                    <div class="col-md-4"><label class="form-label small fw-semibold">Admin/Bln (Rp) *</label><input type="number" min="0" name="biaya_admin_bulanan" class="form-control" value="${j.biaya_admin_bulanan}" required></div>
                    <div class="col-md-4"><label class="form-label small fw-semibold">Limit Transfer *</label><input type="number" min="0" name="limit_transfer_harian" class="form-control" value="${j.limit_transfer_harian}" required></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Deskripsi</label><textarea name="deskripsi" class="form-control" rows="2">${escapeHtml(j.deskripsi || '')}</textarea></div>
                </div>
            `, (data) => {
                const kode = data.kode_jenis.trim().toUpperCase();
                if (db.jenis_rekening.some(x => x.kode_jenis.toUpperCase() === kode && x.id_jenis_rekening !== id)) {
                    return { error: `UNIQUE Constraint Violation: Kode "${kode}" sudah terdaftar.` };
                }
                const payload = {
                    kode_jenis: kode,
                    nama_jenis: data.nama_jenis.trim(),
                    setoran_awal_min: Number(data.setoran_awal_min),
                    saldo_min: Number(data.saldo_min),
                    bunga_tahunan: Number(data.bunga_tahunan),
                    biaya_admin_bulanan: Number(data.biaya_admin_bulanan),
                    limit_transfer_harian: Number(data.limit_transfer_harian),
                    deskripsi: data.deskripsi.trim(),
                };
                if (payload.setoran_awal_min < 0 || payload.saldo_min < 0 || payload.bunga_tahunan < 0 || payload.biaya_admin_bulanan < 0) {
                    return { error: 'CHECK Constraint Violation: Nominal & bunga tidak boleh bernilai negatif.' };
                }
                if (id) {
                    Object.assign(j, payload);
                    showToast('Jenis rekening berhasil diperbarui.');
                } else {
                    db.jenis_rekening.push({ id_jenis_rekening: nextId(db.jenis_rekening, 'id_jenis_rekening'), ...payload });
                    showToast('Produk rekening baru berhasil ditambahkan.');
                }
                saveDB(db);
                draw();
            });
        };

        document.getElementById('btnAddJR').addEventListener('click', () => openJRForm(null));
        draw();
    }

    // =================================================================
    // ADMIN: 5. MASTER BIAYA
    // =================================================================
    function renderBiaya(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-tags text-primary me-2"></i>Master Tarif Biaya</h6>
                        <span class="sql-pill mt-1">SELECT * FROM biaya · fn_hitung_biaya_transfer()</span>
                    </div>
                    <button class="btn btn-navy btn-sm" id="btnAddBiaya"><i class="fa-solid fa-plus me-1"></i> Tambah Tarif</button>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>Kode</th><th>Nama Biaya</th><th>Jenis</th><th class="text-end">Nominal</th><th>Status</th><th class="text-end">Aksi</th></tr></thead>
                        <tbody id="tbodyBiaya"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            document.getElementById('tbodyBiaya').innerHTML = db.biaya.map(b => `
                <tr>
                    <td class="font-mono fw-semibold">${escapeHtml(b.kode_biaya)}</td>
                    <td><div class="fw-semibold">${escapeHtml(b.nama_biaya)}</div><div class="small text-muted">${escapeHtml(b.keterangan || '')}</div></td>
                    <td><span class="badge bg-light text-dark border">${escapeHtml(b.jenis_biaya.replace(/_/g, ' '))}</span></td>
                    <td class="text-end fw-semibold">${formatRupiah(b.nominal)}</td>
                    <td>${statusBadge(b.status)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary" data-edit="${b.id_biaya}"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-sm btn-outline-danger" data-del="${b.id_biaya}"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('');

            container.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => openBiayaForm(Number(btn.dataset.edit))));
            container.querySelectorAll('[data-del]').forEach(btn => {
                const b = db.biaya.find(x => x.id_biaya === Number(btn.dataset.del));
                btn.addEventListener('click', () => confirmDelete(`${b.kode_biaya} — ${b.nama_biaya}`, () => {
                    if (db.transaksi.some(t => t.id_biaya === b.id_biaya)) {
                        showToast('FK Constraint ON DELETE RESTRICT: Tarif biaya masih dirujuk oleh riwayat transaksi.', 'error', 'Gagal Menghapus');
                        return;
                    }
                    db.biaya = db.biaya.filter(x => x.id_biaya !== b.id_biaya);
                    saveDB(db);
                    draw();
                    showToast('Tarif biaya berhasil dihapus.');
                }));
            });
        };

        const openBiayaForm = (id = null) => {
            const b = id ? db.biaya.find(x => x.id_biaya === id) : { kode_biaya: '', nama_biaya: '', jenis_biaya: 'lainnya', nominal: 0, persentase: 0, keterangan: '', status: 'aktif' };
            openFormModal(id ? 'Edit Tarif Biaya' : 'Tambah Tarif Biaya', `
                <div class="row g-3">
                    <div class="col-md-5"><label class="form-label small fw-semibold">Kode Biaya *</label><input name="kode_biaya" class="form-control" value="${escapeHtml(b.kode_biaya)}" required></div>
                    <div class="col-md-7"><label class="form-label small fw-semibold">Jenis Biaya *</label><select name="jenis_biaya" class="form-select">
                        ${['admin_bulanan', 'transfer_antar_bank', 'tarik_tunai', 'denda', 'kartu', 'lainnya'].map(j => `<option value="${j}" ${b.jenis_biaya === j ? 'selected' : ''}>${j.replace(/_/g, ' ')}</option>`).join('')}
                    </select></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Nama Biaya *</label><input name="nama_biaya" class="form-control" value="${escapeHtml(b.nama_biaya)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Nominal (Rp) *</label><input type="number" min="0" name="nominal" class="form-control" value="${b.nominal}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Status *</label><select name="status" class="form-select"><option value="aktif" ${b.status === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${b.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option></select></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Keterangan</label><input name="keterangan" class="form-control" value="${escapeHtml(b.keterangan || '')}"></div>
                </div>
            `, (data) => {
                const kode = data.kode_biaya.trim().toUpperCase();
                if (db.biaya.some(x => x.kode_biaya.toUpperCase() === kode && x.id_biaya !== id)) {
                    return { error: `UNIQUE Constraint Violation: Kode "${kode}" sudah terdaftar.` };
                }
                const payload = { ...data, kode_biaya: kode, nominal: Number(data.nominal), persentase: 0 };
                if (id) {
                    Object.assign(b, payload);
                    showToast('Tarif biaya berhasil diperbarui.');
                } else {
                    db.biaya.push({ id_biaya: nextId(db.biaya, 'id_biaya'), ...payload });
                    showToast('Tarif biaya baru berhasil ditambahkan.');
                }
                saveDB(db);
                draw();
            });
        };

        document.getElementById('btnAddBiaya').addEventListener('click', () => openBiayaForm(null));
        draw();
    }

    // =================================================================
    // CS: 1. DATA NASABAH
    // =================================================================
    function renderNasabah(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-users text-success me-2"></i>Data Nasabah</h6>
                        <span class="sql-pill mt-1">SELECT *, fn_total_saldo_nasabah(id_nasabah) FROM nasabah</span>
                    </div>
                    <button class="btn btn-teal btn-sm" id="btnAddNasabah"><i class="fa-solid fa-user-plus me-1"></i> Tambah Nasabah</button>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:260px" id="searchNasabah" placeholder="Cari NIK, nama, email, HP...">
                    <select class="form-select form-select-sm" style="max-width:160px" id="filterNasStatus">
                        <option value="">Semua Status</option>
                        <option value="aktif">Aktif</option>
                        <option value="nonaktif">Nonaktif</option>
                        <option value="diblokir">Diblokir</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>NIK</th><th>Nama Lengkap</th><th>Kontak</th><th>Pekerjaan</th><th class="text-end">Total Saldo Aktif</th><th>Status</th><th class="text-end">Aksi</th></tr></thead>
                        <tbody id="tbodyNasabah"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            const q = document.getElementById('searchNasabah').value.trim().toLowerCase();
            const st = document.getElementById('filterNasStatus').value;
            const rows = db.nasabah.filter(n => {
                const mq = !q || `${n.nik} ${n.nama_lengkap} ${n.email} ${n.no_hp}`.toLowerCase().includes(q);
                const ms = !st || n.status === st;
                return mq && ms;
            });
            document.getElementById('tbodyNasabah').innerHTML = rows.length ? rows.map(n => `
                <tr>
                    <td class="font-mono small fw-semibold">${escapeHtml(n.nik)}</td>
                    <td><div class="fw-semibold">${escapeHtml(n.nama_lengkap)}</div><div class="small text-muted">${n.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} · ${escapeHtml(n.tanggal_lahir)}</div></td>
                    <td><div class="small">${escapeHtml(n.email)}</div><div class="small text-muted">${escapeHtml(n.no_hp)}</div></td>
                    <td class="small">${escapeHtml(n.pekerjaan || '-')}</td>
                    <td class="text-end fw-semibold text-success">${formatRupiah(fnTotalSaldoNasabah(db, n.id_nasabah))}</td>
                    <td>${statusBadge(n.status)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-info" data-detail="${n.id_nasabah}" title="Detail"><i class="fa-solid fa-eye"></i></button>
                        <button class="btn btn-sm btn-outline-primary" data-edit="${n.id_nasabah}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-sm btn-outline-danger" data-del="${n.id_nasabah}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('') : `<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada nasabah ditemukan.</td></tr>`;

            container.querySelectorAll('[data-detail]').forEach(b => b.addEventListener('click', () => {
                const n = db.nasabah.find(x => x.id_nasabah === Number(b.dataset.detail));
                const reks = db.rekening.filter(r => r.id_nasabah === n.id_nasabah);
                openDetailModal(`Detail Nasabah — ${n.nama_lengkap}`, `
                    <div class="row g-2 small mb-3">
                        <div class="col-6"><span class="text-muted">NIK</span><div class="font-mono fw-semibold">${escapeHtml(n.nik)}</div></div>
                        <div class="col-6"><span class="text-muted">Status</span><div>${statusBadge(n.status)}</div></div>
                        <div class="col-6"><span class="text-muted">Email</span><div class="fw-semibold">${escapeHtml(n.email)}</div></div>
                        <div class="col-6"><span class="text-muted">No. HP</span><div class="fw-semibold">${escapeHtml(n.no_hp)}</div></div>
                        <div class="col-12"><span class="text-muted">Alamat</span><div>${escapeHtml(n.alamat)}</div></div>
                        <div class="col-12 pt-2 border-top"><span class="text-muted">Total Saldo Aktif (<span class="font-mono">fn_total_saldo_nasabah</span>)</span><div class="fs-5 fw-bold text-success">${formatRupiah(fnTotalSaldoNasabah(db, n.id_nasabah))}</div></div>
                    </div>
                    <h6 class="fw-bold small mb-2">Daftar Rekening Dimiliki (${reks.length})</h6>
                    ${reks.length ? `<div class="list-group list-group-flush border rounded">${reks.map(r => `
                        <div class="list-group-item d-flex justify-content-between align-items-center small">
                            <div>
                                <div class="font-mono fw-bold">${escapeHtml(r.no_rekening)}</div>
                                <div class="text-muted">${escapeHtml(getJenisRekName(r.id_jenis_rekening))} · ${escapeHtml(getCabangName(r.id_cabang))}</div>
                            </div>
                            <div class="text-end">
                                <div class="fw-bold">${formatRupiah(r.saldo)}</div>
                                ${statusBadge(r.status)}
                            </div>
                        </div>
                    `).join('')}</div>` : `<div class="text-muted small">Nasabah belum memiliki rekening.</div>`}
                `);
            }));

            container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openNasabahForm(Number(b.dataset.edit))));
            container.querySelectorAll('[data-del]').forEach(b => {
                const n = db.nasabah.find(x => x.id_nasabah === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`${n.nik} — ${n.nama_lengkap}`, () => {
                    if (db.rekening.some(r => r.id_nasabah === n.id_nasabah)) {
                        showToast('FK Constraint ON DELETE RESTRICT: Nasabah masih memiliki rekening terdaftar.', 'error', 'Gagal Menghapus');
                        return;
                    }
                    db.nasabah = db.nasabah.filter(x => x.id_nasabah !== n.id_nasabah);
                    saveDB(db);
                    draw();
                    showToast('Data nasabah berhasil dihapus.');
                }));
            });
        };

        const openNasabahForm = (id = null) => {
            const n = id ? db.nasabah.find(x => x.id_nasabah === id) : { nik: '', nama_lengkap: '', tanggal_lahir: '2000-01-01', jenis_kelamin: 'L', alamat: '', no_hp: '', email: '', pekerjaan: '', status: 'aktif' };
            openFormModal(id ? 'Edit Data Nasabah' : 'Registrasi Nasabah Baru', `
                <div class="row g-3">
                    <div class="col-md-6"><label class="form-label small fw-semibold">NIK (16 digit) *</label><input name="nik" class="form-control font-mono" value="${escapeHtml(n.nik)}" maxlength="16" pattern="\\d{16}" placeholder="117101..." required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Status *</label><select name="status" class="form-select">
                        ${['aktif', 'nonaktif', 'diblokir'].map(s => `<option value="${s}" ${n.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                    </select></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Nama Lengkap *</label><input name="nama_lengkap" class="form-control" value="${escapeHtml(n.nama_lengkap)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Tanggal Lahir *</label><input type="date" name="tanggal_lahir" class="form-control" value="${escapeHtml(n.tanggal_lahir)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Jenis Kelamin *</label><select name="jenis_kelamin" class="form-select">
                        <option value="L" ${n.jenis_kelamin === 'L' ? 'selected' : ''}>Laki-laki (L)</option>
                        <option value="P" ${n.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan (P)</option>
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Email *</label><input type="email" name="email" class="form-control" value="${escapeHtml(n.email)}" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">No. HP *</label><input name="no_hp" class="form-control" value="${escapeHtml(n.no_hp)}" required></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Pekerjaan</label><input name="pekerjaan" class="form-control" value="${escapeHtml(n.pekerjaan || '')}"></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Alamat Lengkap *</label><textarea name="alamat" class="form-control" rows="2" required>${escapeHtml(n.alamat)}</textarea></div>
                </div>
            `, (data) => {
                const nik = data.nik.trim();
                const email = data.email.trim().toLowerCase();
                if (!/^\d{16}$/.test(nik)) return { error: 'NIK wajib berupa 16 digit angka.' };
                if (db.nasabah.some(x => x.nik === nik && x.id_nasabah !== id)) return { error: `UNIQUE Constraint Violation: NIK "${nik}" sudah terdaftar.` };
                if (db.nasabah.some(x => x.email.toLowerCase() === email && x.id_nasabah !== id)) return { error: `UNIQUE Constraint Violation: Email "${email}" sudah terdaftar.` };
                const clean = { ...data, nik, email, nama_lengkap: data.nama_lengkap.trim() };
                if (id) {
                    Object.assign(n, clean);
                    showToast('Data nasabah berhasil diperbarui.');
                } else {
                    db.nasabah.push({ id_nasabah: nextId(db.nasabah, 'id_nasabah'), ...clean });
                    showToast('Nasabah baru berhasil disimpan ke MySQL (simulasi).');
                }
                saveDB(db);
                draw();
            });
        };

        document.getElementById('btnAddNasabah').addEventListener('click', () => openNasabahForm(null));
        document.getElementById('searchNasabah').addEventListener('input', draw);
        document.getElementById('filterNasStatus').addEventListener('change', draw);
        draw();
    }

    // =================================================================
    // CS: 2. REKENING & PEMBUKAAN REKENING
    // =================================================================
    function renderRekening(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-wallet text-success me-2"></i>Data Rekening Nasabah</h6>
                        <span class="sql-pill mt-1">SELECT * FROM v_ringkasan_rekening</span>
                    </div>
                    <button class="btn btn-teal btn-sm" id="btnAddRek"><i class="fa-solid fa-plus me-1"></i> Buka Rekening Baru</button>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:240px" id="searchRek" placeholder="Cari no. rek atau nasabah...">
                    <select class="form-select form-select-sm" style="max-width:210px" id="filterRekCabang">
                        <option value="">Semua Cabang</option>
                        ${db.cabang.map(c => `<option value="${c.id_cabang}">${escapeHtml(c.nama_cabang)}</option>`).join('')}
                    </select>
                    <select class="form-select form-select-sm" style="max-width:160px" id="filterRekStatus">
                        <option value="">Semua Status</option>
                        <option value="aktif">Aktif</option>
                        <option value="dibekukan">Dibekukan</option>
                        <option value="ditutup">Ditutup</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>No. Rekening</th><th>Nasabah</th><th>Produk</th><th>Cabang</th><th class="text-end">Saldo</th><th>Kartu</th><th>Status</th><th class="text-end">Aksi</th></tr></thead>
                        <tbody id="tbodyRek"></tbody>
                    </table>
                </div>
            </div>
        `;

        const draw = () => {
            const q = document.getElementById('searchRek').value.trim().toLowerCase();
            const cab = document.getElementById('filterRekCabang').value;
            const st = document.getElementById('filterRekStatus').value;
            const rows = vRingkasanRekening(db).filter(r => {
                const mq = !q || `${r.no_rekening} ${r.nama_nasabah} ${r.nik}`.toLowerCase().includes(q);
                const mc = !cab || String(r.id_cabang) === cab;
                const ms = !st || r.status_rekening === st;
                return mq && mc && ms;
            });
            document.getElementById('tbodyRek').innerHTML = rows.length ? rows.map(r => `
                <tr>
                    <td class="font-mono fw-bold">${escapeHtml(r.no_rekening)}</td>
                    <td><div class="fw-semibold">${escapeHtml(r.nama_nasabah)}</div><div class="font-mono small text-muted">${escapeHtml(r.nik)}</div></td>
                    <td><span class="badge bg-light text-dark border">${escapeHtml(r.kode_jenis)}</span><div class="small text-muted">${escapeHtml(r.jenis_rekening)}</div></td>
                    <td class="small">${escapeHtml(r.nama_cabang)}</td>
                    <td class="text-end fw-bold">${formatRupiah(r.saldo)}</td>
                    <td><span class="badge bg-secondary-subtle text-dark">${r.jumlah_kartu} kartu</span></td>
                    <td>${statusBadge(r.status_rekening)}</td>
                    <td class="text-end text-nowrap">
                        <button class="btn btn-sm btn-outline-primary" data-status="${r.id_rekening}" title="Ubah Status"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-sm btn-outline-danger" data-del="${r.id_rekening}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `).join('') : `<tr><td colspan="8" class="text-center text-muted py-4">Data rekening tidak ditemukan.</td></tr>`;

            container.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', () => {
                const rek = db.rekening.find(x => x.id_rekening === Number(b.dataset.status));
                openFormModal(`Ubah Status Rekening ${rek.no_rekening}`, `
                    <div class="mb-3">
                        <label class="form-label small fw-semibold">Status Rekening</label>
                        <select name="status" class="form-select">
                            ${['aktif', 'dibekukan', 'ditutup'].map(s => `<option value="${s}" ${rek.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                        </select>
                    </div>
                    <div class="small text-muted">Catatan: Saldo tidak diubah langsung dari menu CS demi menjaga integritas audit trail (hanya via transaksi Teller / SP).</div>
                `, (data) => {
                    rek.status = data.status;
                    saveDB(db);
                    draw();
                    showToast(`Status rekening ${rek.no_rekening} diperbarui menjadi "${rek.status}".`);
                });
            }));

            container.querySelectorAll('[data-del]').forEach(b => {
                const rek = db.rekening.find(x => x.id_rekening === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`Rekening ${rek.no_rekening}`, () => {
                    const hasKartu = db.kartu.some(k => k.id_rekening === rek.id_rekening);
                    const hasTrx = db.transaksi.some(t => t.id_rekening === rek.id_rekening);
                    if (hasKartu || hasTrx) {
                        showToast('FK Constraint ON DELETE RESTRICT: Rekening masih memiliki kartu atau riwayat transaksi.', 'error', 'Gagal Menghapus');
                        return;
                    }
                    db.rekening = db.rekening.filter(x => x.id_rekening !== rek.id_rekening);
                    saveDB(db);
                    draw();
                    showToast('Rekening berhasil dihapus.');
                }));
            });
        };

        document.getElementById('btnAddRek').addEventListener('click', () => {
            openFormModal('Pembukaan Rekening Baru', `
                <div class="row g-3">
                    <div class="col-12"><label class="form-label small fw-semibold">Pilih Nasabah *</label><select name="id_nasabah" class="form-select" required>
                        <option value="">-- Pilih Nasabah --</option>
                        ${db.nasabah.filter(n => n.status === 'aktif').map(n => `<option value="${n.id_nasabah}">${escapeHtml(n.nik)} — ${escapeHtml(n.nama_lengkap)}</option>`).join('')}
                    </select></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Jenis Rekening *</label><select name="id_jenis_rekening" class="form-select" required>
                        ${db.jenis_rekening.map(j => `<option value="${j.id_jenis_rekening}">${escapeHtml(j.nama_jenis)} (Min. Setoran ${formatRupiah(j.setoran_awal_min)})</option>`).join('')}
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Cabang Pembukaan *</label><select name="id_cabang" class="form-select" required>
                        ${db.cabang.filter(c => c.status === 'aktif').map(c => `<option value="${c.id_cabang}">${escapeHtml(c.nama_cabang)}</option>`).join('')}
                    </select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Setoran Awal (Rp) *</label><input type="number" name="setoran_awal" class="form-control" min="0" value="100000" required></div>
                </div>
            `, (data) => {
                const jr = db.jenis_rekening.find(j => j.id_jenis_rekening === Number(data.id_jenis_rekening));
                const setoran = Number(data.setoran_awal);
                if (setoran < Number(jr.setoran_awal_min)) {
                    return { error: `Aturan Bisnis: Setoran awal untuk ${jr.nama_jenis} minimal ${formatRupiah(jr.setoran_awal_min)}.` };
                }
                const newId = nextId(db.rekening, 'id_rekening');
                const cabangCode = String(data.id_cabang).padStart(3, '0');
                const noRek = `1${cabangCode}${String(newId).padStart(6, '0')}`;
                const ts = nowSql();

                db.rekening.push({
                    id_rekening: newId,
                    id_nasabah: Number(data.id_nasabah),
                    id_jenis_rekening: Number(data.id_jenis_rekening),
                    id_cabang: Number(data.id_cabang),
                    no_rekening: noRek,
                    saldo: 0,
                    tanggal_buka: todaySql(),
                    status: 'aktif',
                });
                // Catat setoran awal secara atomik via spSetorTunai
                spSetorTunai(db, newId, currentUser.id_pegawai, setoran, `Setoran awal pembukaan rekening ${noRek}`);
                draw();
                showToast(`Rekening ${noRek} berhasil dibuka dengan saldo awal ${formatRupiah(setoran)}.`, 'success', 'Rekening Aktif');
            }, 'Buka Rekening');
        });

        ['searchRek', 'filterRekCabang', 'filterRekStatus'].forEach(id => {
            document.getElementById(id).addEventListener(id === 'searchRek' ? 'input' : 'change', draw);
        });
        draw();
    }

    // =================================================================
    // CS: 3. MANAJEMEN KARTU (Trigger trg_validasi_status_kartu)
    // =================================================================
    function renderKartu(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-credit-card text-success me-2"></i>Manajemen Kartu Debit & Kredit</h6>
                        <span class="sql-pill mt-1">TRIGGER trg_validasi_status_kartu (auto kadaluarsa)</span>
                    </div>
                    <button class="btn btn-teal btn-sm" id="btnAddKartu"><i class="fa-solid fa-plus me-1"></i> Terbitkan Kartu</button>
                </div>
                <div class="p-3">
                    <div class="row g-3" id="kartuGrid"></div>
                </div>
            </div>
        `;

        const draw = () => {
            document.getElementById('kartuGrid').innerHTML = db.kartu.map(k => {
                const rek = db.rekening.find(r => r.id_rekening === k.id_rekening) || {};
                const revealed = cardRevealSet.has(k.id_kartu);
                return `
                    <div class="col-12 col-md-6 col-xl-4">
                        <div class="border rounded-3 p-3 h-100 bg-white">
                            <div class="bank-card-mini ${k.jenis_kartu === 'kredit' ? 'credit' : ''} mb-3">
                                <div class="d-flex justify-content-between align-items-center mb-3">
                                    <span class="fw-bold text-uppercase small">NusaBank ${escapeHtml(k.jenis_kartu)}</span>
                                    <i class="fa-solid fa-wifi opacity-75"></i>
                                </div>
                                <div class="font-mono fs-6 fw-semibold tracking-wider mb-3">${escapeHtml(maskCardNumber(k.nomor_kartu, revealed))}</div>
                                <div class="d-flex justify-content-between align-items-end">
                                    <div>
                                        <div style="font-size:0.62rem;opacity:.7">PEMEGANG</div>
                                        <div class="fw-semibold small">${escapeHtml(k.nama_pada_kartu)}</div>
                                    </div>
                                    <div class="text-end">
                                        <div style="font-size:0.62rem;opacity:.7">VALID THRU</div>
                                        <div class="font-mono small">${escapeHtml(k.tgl_kadaluarsa.slice(0, 7))}</div>
                                    </div>
                                </div>
                            </div>
                            <div class="small mb-2">
                                <div class="d-flex justify-content-between"><span class="text-muted">No. Rekening</span><span class="font-mono fw-semibold">${escapeHtml(rek.no_rekening || '-')}</span></div>
                                <div class="d-flex justify-content-between"><span class="text-muted">Limit Harian</span><span class="fw-semibold">${formatRupiah(k.limit_harian)}</span></div>
                                <div class="d-flex justify-content-between align-items-center mt-1"><span class="text-muted">Status</span>${statusBadge(k.status)}</div>
                            </div>
                            <div class="d-flex gap-1 pt-2 border-top">
                                <button class="btn btn-sm btn-outline-secondary flex-grow-1" data-reveal="${k.id_kartu}"><i class="fa-solid ${revealed ? 'fa-eye-slash' : 'fa-eye'} me-1"></i>${revealed ? 'Tutup' : 'Nomor'}</button>
                                <button class="btn btn-sm btn-outline-warning" data-block="${k.id_kartu}" title="Blokir/Aktifkan"><i class="fa-solid ${k.status === 'aktif' ? 'fa-lock' : 'fa-unlock'}"></i></button>
                                <button class="btn btn-sm btn-outline-danger" data-del="${k.id_kartu}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            container.querySelectorAll('[data-reveal]').forEach(b => b.addEventListener('click', () => {
                const id = Number(b.dataset.reveal);
                if (cardRevealSet.has(id)) cardRevealSet.delete(id);
                else cardRevealSet.add(id);
                draw();
            }));
            container.querySelectorAll('[data-block]').forEach(b => b.addEventListener('click', () => {
                const k = db.kartu.find(x => x.id_kartu === Number(b.dataset.block));
                if (k.status === 'kadaluarsa') {
                    showToast('Kartu kadaluarsa tidak dapat diaktifkan kembali.', 'error');
                    return;
                }
                k.status = k.status === 'aktif' ? 'diblokir' : 'aktif';
                saveDB(db);
                draw();
                showToast(`Kartu berhasil diubah menjadi "${k.status}".`, 'warning');
            }));
            container.querySelectorAll('[data-del]').forEach(b => {
                const k = db.kartu.find(x => x.id_kartu === Number(b.dataset.del));
                b.addEventListener('click', () => confirmDelete(`Kartu ${maskCardNumber(k.nomor_kartu, false)}`, () => {
                    db.kartu = db.kartu.filter(x => x.id_kartu !== k.id_kartu);
                    saveDB(db);
                    draw();
                    showToast('Data kartu berhasil dihapus.');
                }));
            });
        };

        document.getElementById('btnAddKartu').addEventListener('click', () => {
            const genNum = '5400' + String(Math.floor(100000000000 + Math.random() * 899999999999));
            openFormModal('Terbitkan Kartu Baru', `
                <div class="row g-3">
                    <div class="col-12"><label class="form-label small fw-semibold">Pilih Rekening *</label><select name="id_rekening" class="form-select" required>
                        ${db.rekening.map(r => `<option value="${r.id_rekening}">${escapeHtml(r.no_rekening)} — ${escapeHtml(getNasabahName(r.id_nasabah))}</option>`).join('')}
                    </select></div>
                    <div class="col-md-7"><label class="form-label small fw-semibold">Nomor Kartu (16 digit) *</label><input name="nomor_kartu" class="form-control font-mono" maxlength="16" pattern="\\d{16}" value="${genNum}" required></div>
                    <div class="col-md-5"><label class="form-label small fw-semibold">Jenis Kartu *</label><select name="jenis_kartu" class="form-select"><option value="debit">Debit</option><option value="kredit">Kredit</option></select></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Nama Pada Kartu *</label><input name="nama_pada_kartu" class="form-control text-uppercase" required></div>
                    <div class="col-md-6"><label class="form-label small fw-semibold">Tanggal Kadaluarsa *</label><input type="date" name="tgl_kadaluarsa" class="form-control" value="2029-12-31" required></div>
                    <div class="col-12"><label class="form-label small fw-semibold">Limit Harian (Rp) *</label><input type="number" min="0" name="limit_harian" class="form-control" value="15000000" required></div>
                    <div class="col-12 small text-muted"><i class="fa-solid fa-bolt text-warning me-1"></i>Uji Trigger: isi tanggal kadaluarsa sebelum hari ini agar <code>trg_validasi_status_kartu</code> otomatis memberi status <strong>kadaluarsa</strong>.</div>
                </div>
            `, (data) => {
                const num = data.nomor_kartu.trim();
                if (!/^\d{16}$/.test(num)) return { error: 'Nomor kartu wajib 16 digit angka.' };
                if (db.kartu.some(x => x.nomor_kartu === num)) return { error: 'UNIQUE Constraint Violation: Nomor kartu sudah terdaftar.' };
                let status = 'aktif';
                let triggered = false;
                if (data.tgl_kadaluarsa < todaySql()) {
                    status = 'kadaluarsa';
                    triggered = true;
                }
                db.kartu.push({
                    id_kartu: nextId(db.kartu, 'id_kartu'),
                    id_rekening: Number(data.id_rekening),
                    nomor_kartu: num,
                    jenis_kartu: data.jenis_kartu,
                    nama_pada_kartu: data.nama_pada_kartu.trim().toUpperCase(),
                    tgl_kadaluarsa: data.tgl_kadaluarsa,
                    limit_harian: Number(data.limit_harian),
                    status,
                });
                saveDB(db);
                draw();
                if (triggered) {
                    showToast('TRIGGER trg_validasi_status_kartu aktif: status otomatis diset "kadaluarsa".', 'warning', 'Trigger Dijalankan');
                } else {
                    showToast('Kartu baru berhasil diterbitkan dan berstatus aktif.');
                }
            }, 'Terbitkan Kartu');
        });
        draw();
    }

    // =================================================================
    // TELLER: 1. SETOR / TARIK / TRANSFER (Stored Procedure ACID)
    // =================================================================
    function renderTransaksi(container) {
        const rekOptions = db.rekening.map(r => {
            const jr = db.jenis_rekening.find(j => j.id_jenis_rekening === r.id_jenis_rekening) || { saldo_min: 0 };
            return `<option value="${r.id_rekening}" data-norek="${escapeHtml(r.no_rekening)}" data-saldo="${r.saldo}" data-min="${jr.saldo_min}" data-status="${r.status}">
                ${escapeHtml(r.no_rekening)} — ${escapeHtml(getNasabahName(r.id_nasabah))} (${formatRupiah(r.saldo)}${r.status !== 'aktif' ? ` · ${r.status.toUpperCase()}` : ''})
            </option>`;
        }).join('');

        container.innerHTML = `
            <div class="row g-3">
                <div class="col-12 col-xl-8">
                    <div class="nb-card">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-money-bill-transfer text-success me-2"></i>Loket Transaksi Teller</h6>
                                <span class="sql-pill mt-1">CALL sp_setor_tunai · sp_tarik_tunai · sp_transfer_sesama_bank</span>
                            </div>
                        </div>
                        <div class="p-3">
                            <ul class="nav nav-pills nav-fill gap-2 mb-3 bg-light p-1 rounded-3" role="tablist">
                                <li class="nav-item"><button class="nav-link active fw-semibold" data-bs-toggle="pill" data-bs-target="#paneSetor"><i class="fa-solid fa-circle-arrow-down me-1"></i> Setor Tunai</button></li>
                                <li class="nav-item"><button class="nav-link fw-semibold" data-bs-toggle="pill" data-bs-target="#paneTarik"><i class="fa-solid fa-circle-arrow-up me-1"></i> Tarik Tunai</button></li>
                                <li class="nav-item"><button class="nav-link fw-semibold" data-bs-toggle="pill" data-bs-target="#paneTransfer"><i class="fa-solid fa-right-left me-1"></i> Transfer</button></li>
                            </ul>

                            <div id="trxAlert" class="alert alert-danger d-none small"></div>

                            <div class="tab-content">
                                <div class="tab-pane fade show active" id="paneSetor">
                                    <form id="formSetor">
                                        <div class="mb-3"><label class="form-label small fw-semibold">Rekening Tujuan *</label><select class="form-select" id="setorRek" required><option value="">-- Pilih Rekening --</option>${rekOptions}</select></div>
                                        <div class="mb-3"><label class="form-label small fw-semibold">Nominal Setoran (Rp) *</label><input type="number" class="form-control" id="setorNominal" min="1" placeholder="Contoh: 500000" required></div>
                                        <div class="mb-3"><label class="form-label small fw-semibold">Keterangan</label><input type="text" class="form-control" id="setorKet" placeholder="Contoh: Setoran tunai di loket"></div>
                                        <button type="submit" class="btn btn-olive w-100 fw-semibold"><i class="fa-solid fa-check-circle me-1"></i> Proses Setor Tunai (COMMIT)</button>
                                    </form>
                                </div>

                                <div class="tab-pane fade" id="paneTarik">
                                    <form id="formTarik">
                                        <div class="mb-3"><label class="form-label small fw-semibold">Rekening Penarikan *</label><select class="form-select" id="tarikRek" required><option value="">-- Pilih Rekening --</option>${rekOptions}</select></div>
                                        <div id="tarikSaldoInfo" class="small text-muted mb-2"></div>
                                        <div class="mb-3"><label class="form-label small fw-semibold">Nominal Penarikan (Rp) *</label><input type="number" class="form-control" id="tarikNominal" min="1" placeholder="Contoh: 250000" required></div>
                                        <div class="mb-3"><label class="form-label small fw-semibold">Keterangan</label><input type="text" class="form-control" id="tarikKet" placeholder="Contoh: Penarikan tunai keperluan pribadi"></div>
                                        <button type="submit" class="btn btn-warning text-dark w-100 fw-semibold"><i class="fa-solid fa-hand-holding-dollar me-1"></i> Proses Tarik Tunai (Cek Saldo Min)</button>
                                    </form>
                                </div>

                                <div class="tab-pane fade" id="paneTransfer">
                                    <form id="formTransfer">
                                        <div class="row g-3">
                                            <div class="col-md-6">
                                                <label class="form-label small fw-semibold">Jenis Transfer *</label>
                                                <select class="form-select" id="trfJenis">
                                                    <option value="sesama_bank">Sesama NusaBank (Gratis)</option>
                                                    <option value="antar_bank">Antar Bank Lain (Biaya ${formatRupiah(fnHitungBiayaTransfer(db, 'antar_bank'))})</option>
                                                </select>
                                            </div>
                                            <div class="col-md-6">
                                                <label class="form-label small fw-semibold">Rekening Pengirim *</label>
                                                <select class="form-select" id="trfAsal" required><option value="">-- Pilih Asal --</option>${db.rekening.map(r => `<option value="${escapeHtml(r.no_rekening)}">${escapeHtml(r.no_rekening)} — ${escapeHtml(getNasabahName(r.id_nasabah))} (${formatRupiah(r.saldo)})</option>`).join('')}</select>
                                            </div>
                                            <div class="col-md-6" id="wrapTrfSesama">
                                                <label class="form-label small fw-semibold">Rekening Tujuan NusaBank *</label>
                                                <select class="form-select" id="trfTujSesama"><option value="">-- Pilih Tujuan --</option>${db.rekening.map(r => `<option value="${escapeHtml(r.no_rekening)}">${escapeHtml(r.no_rekening)} — ${escapeHtml(getNasabahName(r.id_nasabah))}</option>`).join('')}</select>
                                            </div>
                                            <div class="col-md-6 d-none" id="wrapTrfAntarBank">
                                                <label class="form-label small fw-semibold">Bank Tujuan *</label>
                                                <select class="form-select" id="trfBankTuj"><option>BCA</option><option>Mandiri</option><option>BNI</option><option>BRI</option><option>BSI</option></select>
                                            </div>
                                            <div class="col-md-6 d-none" id="wrapTrfNoRekAntar">
                                                <label class="form-label small fw-semibold">No. Rekening Tujuan *</label>
                                                <input type="text" class="form-control font-mono" id="trfNoRekAntar" placeholder="8820123456">
                                            </div>
                                            <div class="col-md-6 d-none" id="wrapTrfNamaPenerima">
                                                <label class="form-label small fw-semibold">Nama Penerima *</label>
                                                <input type="text" class="form-control" id="trfNamaPenerima" placeholder="Nama lengkap penerima">
                                            </div>
                                            <div class="col-md-6">
                                                <label class="form-label small fw-semibold">Nominal Transfer (Rp) *</label>
                                                <input type="number" class="form-control" id="trfNominal" min="1" placeholder="Contoh: 500000" required>
                                            </div>
                                            <div class="col-md-6">
                                                <label class="form-label small fw-semibold">Berita Transfer</label>
                                                <input type="text" class="form-control" id="trfBerita" placeholder="Contoh: Pembayaran tagihan">
                                            </div>
                                        </div>
                                        <button type="submit" class="btn btn-navy w-100 fw-semibold mt-3"><i class="fa-solid fa-paper-plane me-1"></i> Proses Transfer Atomik</button>
                                    </form>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-xl-4">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <h6 class="fw-bold mb-0"><i class="fa-solid fa-shield-halved text-success me-2"></i>Jaminan Transaksi ACID</h6>
                        </div>
                        <div class="p-3 small">
                            <p class="text-muted">Setiap transaksi di halaman ini mensimulasikan transaksi atomik MySQL (<code>START TRANSACTION → COMMIT / ROLLBACK</code>):</p>
                            <ul class="ps-3 mb-3">
                                <li class="mb-2"><strong>Validasi Saldo &amp; Trigger:</strong> Saldo tidak boleh negatif (<code>trg_cek_saldo_non_negatif</code>) atau di bawah <code>saldo_min</code> produk.</li>
                                <li class="mb-2"><strong>Uji ROLLBACK:</strong> Coba tarik tunai melebihi saldo atau transfer ke rekening yang sama — saldo tidak akan berubah sama sekali.</li>
                                <li><strong>Audit Trail Otomatis:</strong> Setiap sukses langsung menulis ke tabel <code>transaksi</code>, <code>transfer</code> (bila transfer), dan <code>mutasi</code>.</li>
                            </ul>
                            <div class="border-top pt-3">
                                <div class="text-muted mb-1">Biaya Transfer Aktif (<code>fn_hitung_biaya_transfer</code>):</div>
                                <div class="d-flex justify-content-between"><span>Sesama NusaBank</span><strong class="text-success">${formatRupiah(fnHitungBiayaTransfer(db, 'sesama_bank'))}</strong></div>
                                <div class="d-flex justify-content-between"><span>Antar Bank</span><strong>${formatRupiah(fnHitungBiayaTransfer(db, 'antar_bank'))}</strong></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const showErr = (msg) => {
            const box = document.getElementById('trxAlert');
            box.innerHTML = `<i class="fa-solid fa-triangle-exclamation me-1"></i><strong>${escapeHtml(msg)}</strong>`;
            box.classList.remove('d-none');
            showToast(msg, 'error', 'ROLLBACK Dieksekusi');
        };

        const showReceipt = (r) => {
            document.getElementById('trxAlert').classList.add('d-none');
            openDetailModal('Bukti Transaksi NusaBank', `
                <div class="receipt-box small">
                    <div class="text-center border-bottom pb-2 mb-3">
                        <div class="fw-bold fs-6 text-uppercase">NusaBank Core Banking</div>
                        <div class="text-muted">${escapeHtml(r.jenis)}</div>
                        <span class="sql-pill mt-1">${escapeHtml(r.prosedur)}</span>
                    </div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Kode Transaksi</span><span class="font-mono fw-semibold">${escapeHtml(r.kode_transaksi)}</span></div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Waktu</span><span>${escapeHtml(r.tanggal)}</span></div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Rekening</span><span class="font-mono fw-semibold">${escapeHtml(r.no_rekening)}</span></div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Nasabah</span><span class="fw-semibold">${escapeHtml(r.nama_nasabah)}</span></div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Keterangan</span><span>${escapeHtml(r.keterangan)}</span></div>
                    <hr class="my-2">
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Nominal</span><span class="fw-bold">${formatRupiah(r.nominal)}</span></div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Biaya Admin</span><span>${formatRupiah(r.biaya)}</span></div>
                    <div class="d-flex justify-content-between mb-1"><span class="text-muted">Saldo Awal</span><span>${formatRupiah(r.saldo_awal)}</span></div>
                    <div class="d-flex justify-content-between fs-6 fw-bold text-success"><span>Saldo Akhir</span><span>${formatRupiah(r.saldo_akhir)}</span></div>
                </div>
                <button class="btn btn-dark btn-sm w-100 mt-3 no-print" onclick="window.print()"><i class="fa-solid fa-print me-1"></i> Cetak Struk</button>
            `);
            renderTransaksi(container);
        };

        document.getElementById('tarikRek').addEventListener('change', (e) => {
            const opt = e.target.selectedOptions[0];
            const info = document.getElementById('tarikSaldoInfo');
            if (!opt || !opt.value) { info.textContent = ''; return; }
            const avail = Math.max(0, Number(opt.dataset.saldo) - Number(opt.dataset.min));
            info.innerHTML = `Saldo saat ini: <strong>${formatRupiah(opt.dataset.saldo)}</strong> · Saldo minimum: <strong>${formatRupiah(opt.dataset.min)}</strong> · Maks. ditarik: <strong class="text-success">${formatRupiah(avail)}</strong>`;
        });

        document.getElementById('trfJenis').addEventListener('change', (e) => {
            const isAntar = e.target.value === 'antar_bank';
            document.getElementById('wrapTrfSesama').classList.toggle('d-none', isAntar);
            document.getElementById('wrapTrfAntarBank').classList.toggle('d-none', !isAntar);
            document.getElementById('wrapTrfNoRekAntar').classList.toggle('d-none', !isAntar);
            document.getElementById('wrapTrfNamaPenerima').classList.toggle('d-none', !isAntar);
        });

        document.getElementById('formSetor').addEventListener('submit', (e) => {
            e.preventDefault();
            const res = spSetorTunai(db, document.getElementById('setorRek').value, currentUser.id_pegawai, document.getElementById('setorNominal').value, document.getElementById('setorKet').value.trim());
            if (!res.ok) return showErr(res.error);
            showToast('Setor tunai berhasil diproses & disimpan (COMMIT).');
            showReceipt(res.receipt);
        });

        document.getElementById('formTarik').addEventListener('submit', (e) => {
            e.preventDefault();
            const res = spTarikTunai(db, document.getElementById('tarikRek').value, currentUser.id_pegawai, document.getElementById('tarikNominal').value, document.getElementById('tarikKet').value.trim());
            if (!res.ok) return showErr(res.error);
            showToast('Tarik tunai berhasil diproses (COMMIT).');
            showReceipt(res.receipt);
        });

        document.getElementById('formTransfer').addEventListener('submit', (e) => {
            e.preventDefault();
            const jenis = document.getElementById('trfJenis').value;
            const res = spTransfer(db, {
                jenis_transfer: jenis,
                no_rek_asal: document.getElementById('trfAsal').value,
                no_rek_tujuan: jenis === 'sesama_bank' ? document.getElementById('trfTujSesama').value : document.getElementById('trfNoRekAntar').value,
                bank_tujuan: document.getElementById('trfBankTuj').value,
                nama_penerima: document.getElementById('trfNamaPenerima').value,
                nominal: document.getElementById('trfNominal').value,
                berita: document.getElementById('trfBerita').value,
            }, currentUser.id_pegawai);
            if (!res.ok) return showErr(res.error);
            showToast('Transfer berhasil diproses secara atomik (COMMIT).');
            showReceipt(res.receipt);
        });
    }

    // =================================================================
    // TELLER: 2. RIWAYAT TRANSAKSI
    // =================================================================
    function renderRiwayatTransaksi(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-clock-rotate-left text-primary me-2"></i>Riwayat Transaksi</h6>
                        <span class="sql-pill mt-1">SELECT * FROM transaksi ORDER BY tanggal_transaksi DESC</span>
                    </div>
                    <button class="btn btn-outline-dark btn-sm no-print" id="btnExportTrx"><i class="fa-solid fa-file-csv me-1"></i> Export CSV</button>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:250px" id="searchTrx" placeholder="Cari kode, rekening, keterangan...">
                    <select class="form-select form-select-sm" style="max-width:190px" id="filterTrxJenis">
                        <option value="">Semua Jenis</option>
                        <option value="setor">Setor</option>
                        <option value="tarik">Tarik</option>
                        <option value="transfer_keluar">Transfer Keluar</option>
                        <option value="transfer_masuk">Transfer Masuk</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>Kode TRX</th><th>Waktu</th><th>Rekening</th><th>Jenis</th><th class="text-end">Nominal</th><th class="text-end">Biaya</th><th>Petugas</th><th>Status</th></tr></thead>
                        <tbody id="tbodyTrx"></tbody>
                    </table>
                </div>
            </div>
        `;

        const getRows = () => {
            const q = document.getElementById('searchTrx').value.trim().toLowerCase();
            const jenis = document.getElementById('filterTrxJenis').value;
            return [...db.transaksi]
                .sort((a, b) => (a.tanggal_transaksi < b.tanggal_transaksi ? 1 : -1))
                .filter(t => {
                    const r = db.rekening.find(x => x.id_rekening === t.id_rekening) || {};
                    const mq = !q || `${t.kode_transaksi} ${r.no_rekening} ${t.keterangan}`.toLowerCase().includes(q);
                    const mj = !jenis || t.jenis_transaksi === jenis;
                    return mq && mj;
                });
        };

        const draw = () => {
            const rows = getRows();
            document.getElementById('tbodyTrx').innerHTML = rows.length ? rows.map(t => {
                const r = db.rekening.find(x => x.id_rekening === t.id_rekening) || {};
                return `
                    <tr>
                        <td class="font-mono small fw-semibold">${escapeHtml(t.kode_transaksi)}</td>
                        <td class="small text-muted text-nowrap">${escapeHtml(formatDateTime(t.tanggal_transaksi))}</td>
                        <td><div class="font-mono small fw-semibold">${escapeHtml(r.no_rekening || '-')}</div><div class="small text-muted">${escapeHtml(getNasabahName(r.id_nasabah))}</div></td>
                        <td><span class="badge bg-light text-dark border text-capitalize">${escapeHtml(t.jenis_transaksi.replace('_', ' '))}</span><div class="small text-muted">${escapeHtml(t.keterangan || '')}</div></td>
                        <td class="text-end fw-semibold">${formatRupiah(t.nominal)}</td>
                        <td class="text-end small text-muted">${formatRupiah(t.nominal_biaya)}</td>
                        <td class="small">${escapeHtml(getPegawaiName(t.id_pegawai))}</td>
                        <td>${statusBadge(t.status)}</td>
                    </tr>
                `;
            }).join('') : `<tr><td colspan="8" class="text-center text-muted py-4">Tidak ada transaksi ditemukan.</td></tr>`;
        };

        document.getElementById('searchTrx').addEventListener('input', draw);
        document.getElementById('filterTrxJenis').addEventListener('change', draw);
        document.getElementById('btnExportTrx').addEventListener('click', () => {
            const rows = getRows().map(t => {
                const r = db.rekening.find(x => x.id_rekening === t.id_rekening) || {};
                return [t.kode_transaksi, t.tanggal_transaksi, r.no_rekening || '-', t.jenis_transaksi, t.nominal, t.nominal_biaya, getPegawaiName(t.id_pegawai), t.status];
            });
            exportCSV('nusabank_transaksi.csv', ['Kode', 'Waktu', 'No Rekening', 'Jenis', 'Nominal', 'Biaya', 'Petugas', 'Status'], rows);
        });
        draw();
    }

    // =================================================================
    // MANAGER: 1. LAPORAN REKAP TRANSAKSI CABANG (v_rekap_transaksi_cabang)
    // =================================================================
    function renderLaporanCabang(container) {
        const rows = vRekapTransaksiCabang(db);
        const maxVol = Math.max(1, ...rows.map(r => Math.max(r.total_uang_masuk, r.total_uang_keluar)));
        const totMasuk = rows.reduce((s, r) => s + r.total_uang_masuk, 0);
        const totKeluar = rows.reduce((s, r) => s + r.total_uang_keluar, 0);
        const totBiaya = rows.reduce((s, r) => s + r.total_pendapatan_biaya, 0);

        container.innerHTML = `
            <div class="print-only-header">
                <h4 class="fw-bold mb-0">NUSABANK — LAPORAN REKAP TRANSAKSI PER CABANG</h4>
                <small>Sumber: VIEW v_rekap_transaksi_cabang · Dicetak: ${formatDateTime(nowSql())}</small>
            </div>
            <div class="row g-3 mb-3">
                <div class="col-md-4"><div class="kpi-card" style="--kpi-accent:#354d16;--kpi-soft:#eef5e6;"><div class="kpi-label">Total Uang Masuk</div><div class="kpi-value text-success">${formatRupiah(totMasuk)}</div></div></div>
                <div class="col-md-4"><div class="kpi-card" style="--kpi-accent:#1b2a5b;--kpi-soft:#eef2ff;"><div class="kpi-label">Total Uang Keluar</div><div class="kpi-value">${formatRupiah(totKeluar)}</div></div></div>
                <div class="col-md-4"><div class="kpi-card" style="--kpi-accent:#d9a036;--kpi-soft:#fef3c7;"><div class="kpi-label">Pendapatan Biaya Admin</div><div class="kpi-value">${formatRupiah(totBiaya)}</div></div></div>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-building-user text-primary me-2"></i>Rekap Volume Transaksi per Cabang</h6>
                        <span class="sql-pill mt-1">SELECT * FROM v_rekap_transaksi_cabang</span>
                    </div>
                    <div class="d-flex gap-2 no-print">
                        <button class="btn btn-outline-success btn-sm" id="btnCsvCabang"><i class="fa-solid fa-file-csv me-1"></i> CSV</button>
                        <button class="btn btn-dark btn-sm" onclick="window.print()"><i class="fa-solid fa-print me-1"></i> Cetak Laporan</button>
                    </div>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>Cabang</th><th class="text-center">Rekening</th><th class="text-center">Trx</th><th class="text-end">Total Saldo</th><th class="text-end">Uang Masuk</th><th class="text-end">Uang Keluar</th><th class="text-end">Pend. Biaya</th><th style="min-width:190px">Perbandingan Arus Kas</th></tr></thead>
                        <tbody>
                            ${rows.map(r => `
                                <tr>
                                    <td><div class="fw-semibold">${escapeHtml(r.nama_cabang)}</div><div class="font-mono small text-muted">${escapeHtml(r.kode_cabang)} · ${escapeHtml(r.kota)}</div></td>
                                    <td class="text-center">${r.jumlah_rekening}</td>
                                    <td class="text-center fw-semibold">${r.total_transaksi}</td>
                                    <td class="text-end fw-semibold">${formatRupiah(r.total_saldo_cabang)}</td>
                                    <td class="text-end text-success fw-semibold">${formatRupiah(r.total_uang_masuk)}</td>
                                    <td class="text-end text-danger fw-semibold">${formatRupiah(r.total_uang_keluar)}</td>
                                    <td class="text-end">${formatRupiah(r.total_pendapatan_biaya)}</td>
                                    <td>
                                        <div class="small text-muted d-flex justify-content-between"><span>Masuk</span><span>${Math.round(r.total_uang_masuk / maxVol * 100)}%</span></div>
                                        <div class="branch-bar-track mb-1"><div class="branch-bar-fill-in" style="width:${r.total_uang_masuk / maxVol * 100}%"></div></div>
                                        <div class="small text-muted d-flex justify-content-between"><span>Keluar</span><span>${Math.round(r.total_uang_keluar / maxVol * 100)}%</span></div>
                                        <div class="branch-bar-track"><div class="branch-bar-fill-out" style="width:${r.total_uang_keluar / maxVol * 100}%"></div></div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        document.getElementById('btnCsvCabang').addEventListener('click', () => {
            exportCSV('v_rekap_transaksi_cabang.csv', ['Kode', 'Nama Cabang', 'Rekening', 'Total Transaksi', 'Total Saldo', 'Uang Masuk', 'Uang Keluar', 'Pendapatan Biaya'],
                rows.map(r => [r.kode_cabang, r.nama_cabang, r.jumlah_rekening, r.total_transaksi, r.total_saldo_cabang, r.total_uang_masuk, r.total_uang_keluar, r.total_pendapatan_biaya]));
        });
    }

    // =================================================================
    // MANAGER: 2. LAPORAN RINGKASAN REKENING (v_ringkasan_rekening)
    // =================================================================
    function renderLaporanRekening(container) {
        container.innerHTML = `
            <div class="print-only-header">
                <h4 class="fw-bold mb-0">NUSABANK — LAPORAN RINGKASAN REKENING NASABAH</h4>
                <small>Sumber: VIEW v_ringkasan_rekening · Dicetak: ${formatDateTime(nowSql())}</small>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-file-invoice-dollar text-primary me-2"></i>Laporan Ringkasan Rekening</h6>
                        <span class="sql-pill mt-1">SELECT * FROM v_ringkasan_rekening ORDER BY saldo DESC</span>
                    </div>
                    <div class="d-flex gap-2 no-print">
                        <button class="btn btn-outline-success btn-sm" id="btnCsvRek"><i class="fa-solid fa-file-csv me-1"></i> CSV</button>
                        <button class="btn btn-dark btn-sm" onclick="window.print()"><i class="fa-solid fa-print me-1"></i> Cetak</button>
                    </div>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:240px" id="searchLapRek" placeholder="Cari nasabah / no. rekening...">
                    <select class="form-select form-select-sm" style="max-width:210px" id="filterLapRekCab">
                        <option value="">Semua Cabang</option>
                        ${db.cabang.map(c => `<option value="${c.id_cabang}">${escapeHtml(c.nama_cabang)}</option>`).join('')}
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>No. Rekening</th><th>NIK / Nasabah</th><th>Jenis Rekening</th><th>Cabang</th><th class="text-center">Kartu</th><th class="text-end">Saldo</th><th>Status</th></tr></thead>
                        <tbody id="tbodyLapRek"></tbody>
                    </table>
                </div>
            </div>
        `;

        const getRows = () => {
            const q = document.getElementById('searchLapRek').value.trim().toLowerCase();
            const cab = document.getElementById('filterLapRekCab').value;
            return vRingkasanRekening(db).filter(r => (!q || `${r.no_rekening} ${r.nama_nasabah} ${r.nik}`.toLowerCase().includes(q)) && (!cab || String(r.id_cabang) === cab));
        };

        const draw = () => {
            const rows = getRows();
            document.getElementById('tbodyLapRek').innerHTML = rows.map(r => `
                <tr>
                    <td class="font-mono fw-bold">${escapeHtml(r.no_rekening)}</td>
                    <td><div class="fw-semibold">${escapeHtml(r.nama_nasabah)}</div><div class="font-mono small text-muted">${escapeHtml(r.nik)}</div></td>
                    <td>${escapeHtml(r.jenis_rekening)}</td>
                    <td class="small">${escapeHtml(r.nama_cabang)}</td>
                    <td class="text-center">${r.jumlah_kartu}</td>
                    <td class="text-end fw-bold">${formatRupiah(r.saldo)}</td>
                    <td>${statusBadge(r.status_rekening)}</td>
                </tr>
            `).join('');
        };

        document.getElementById('searchLapRek').addEventListener('input', draw);
        document.getElementById('filterLapRekCab').addEventListener('change', draw);
        document.getElementById('btnCsvRek').addEventListener('click', () => {
            exportCSV('v_ringkasan_rekening.csv', ['No Rekening', 'NIK', 'Nama Nasabah', 'Jenis Rekening', 'Cabang', 'Jumlah Kartu', 'Saldo', 'Status'],
                getRows().map(r => [r.no_rekening, r.nik, r.nama_nasabah, r.jenis_rekening, r.nama_cabang, r.jumlah_kartu, r.saldo, r.status_rekening]));
        });
        draw();
    }

    // =================================================================
    // MANAGER & TELLER: 3. LAPORAN MUTASI LENGKAP (v_mutasi_lengkap)
    // =================================================================
    function renderLaporanMutasi(container) {
        container.innerHTML = `
            <div class="print-only-header">
                <h4 class="fw-bold mb-0">NUSABANK — LAPORAN MUTASI REKENING LENGKAP</h4>
                <small>Sumber: VIEW v_mutasi_lengkap · Dicetak: ${formatDateTime(nowSql())}</small>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-book-open text-primary me-2"></i>Laporan & Mutasi Rekening Lengkap</h6>
                        <span class="sql-pill mt-1">SELECT * FROM v_mutasi_lengkap ORDER BY tanggal_mutasi DESC</span>
                    </div>
                    <div class="d-flex gap-2 no-print">
                        <button class="btn btn-outline-success btn-sm" id="btnCsvMut"><i class="fa-solid fa-file-csv me-1"></i> CSV</button>
                        <button class="btn btn-dark btn-sm" onclick="window.print()"><i class="fa-solid fa-print me-1"></i> Cetak</button>
                    </div>
                </div>
                <div class="filter-bar">
                    <input type="search" class="form-control form-control-sm" style="max-width:220px" id="searchMut" placeholder="Cari nasabah / keterangan...">
                    <select class="form-select form-select-sm" style="max-width:220px" id="filterMutRek">
                        <option value="">Semua Rekening</option>
                        ${db.rekening.map(r => `<option value="${r.id_rekening}">${escapeHtml(r.no_rekening)} — ${escapeHtml(getNasabahName(r.id_nasabah))}</option>`).join('')}
                    </select>
                    <select class="form-select form-select-sm" style="max-width:150px" id="filterMutTipe">
                        <option value="">Semua Tipe</option>
                        <option value="kredit">Kredit (+)</option>
                        <option value="debit">Debit (-)</option>
                    </select>
                </div>
                <div class="table-responsive">
                    <table class="table table-nb mb-0">
                        <thead><tr><th>ID</th><th>Waktu</th><th>No. Rekening / Nasabah</th><th>Keterangan / Kode TRX</th><th>Tipe</th><th class="text-end">Saldo Awal</th><th class="text-end">Nominal</th><th class="text-end">Saldo Akhir</th><th>Petugas</th></tr></thead>
                        <tbody id="tbodyMut"></tbody>
                    </table>
                </div>
            </div>
        `;

        const getRows = () => {
            const q = document.getElementById('searchMut').value.trim().toLowerCase();
            const rek = document.getElementById('filterMutRek').value;
            const tipe = document.getElementById('filterMutTipe').value;
            return vMutasiLengkap(db).filter(m =>
                (!q || `${m.nama_nasabah} ${m.no_rekening} ${m.keterangan} ${m.kode_transaksi}`.toLowerCase().includes(q)) &&
                (!rek || String(m.id_rekening) === rek) &&
                (!tipe || m.tipe_mutasi === tipe)
            );
        };

        const draw = () => {
            const rows = getRows();
            document.getElementById('tbodyMut').innerHTML = rows.length ? rows.map(m => `
                <tr>
                    <td class="font-mono small text-muted">#${m.id_mutasi}</td>
                    <td class="small text-nowrap text-muted">${escapeHtml(formatDateTime(m.tanggal_mutasi))}</td>
                    <td><div class="fw-semibold">${escapeHtml(m.nama_nasabah)}</div><div class="font-mono small text-muted">${escapeHtml(m.no_rekening)}</div></td>
                    <td><div class="small fw-semibold">${escapeHtml(m.keterangan)}</div><div class="font-mono small text-muted">${escapeHtml(m.kode_transaksi)}</div></td>
                    <td>${statusBadge(m.tipe_mutasi)}</td>
                    <td class="text-end small text-muted">${formatRupiah(m.saldo_awal)}</td>
                    <td class="text-end fw-semibold ${m.tipe_mutasi === 'kredit' ? 'text-success' : 'text-danger'}">${m.tipe_mutasi === 'kredit' ? '+' : '-'}${formatRupiah(m.nominal)}</td>
                    <td class="text-end fw-bold">${formatRupiah(m.saldo_akhir)}</td>
                    <td class="small">${escapeHtml(m.diproses_oleh)}</td>
                </tr>
            `).join('') : `<tr><td colspan="9" class="text-center text-muted py-4">Tidak ada mutasi ditemukan.</td></tr>`;
        };

        ['searchMut', 'filterMutRek', 'filterMutTipe'].forEach(id => {
            document.getElementById(id).addEventListener(id === 'searchMut' ? 'input' : 'change', draw);
        });
        document.getElementById('btnCsvMut').addEventListener('click', () => {
            exportCSV('v_mutasi_lengkap.csv', ['ID', 'Waktu', 'No Rekening', 'Nasabah', 'Kode TRX', 'Tipe', 'Saldo Awal', 'Nominal', 'Saldo Akhir', 'Petugas'],
                getRows().map(m => [m.id_mutasi, m.tanggal_mutasi, m.no_rekening, m.nama_nasabah, m.kode_transaksi, m.tipe_mutasi, m.saldo_awal, m.nominal, m.saldo_akhir, m.diproses_oleh]));
        });
        draw();
    }

    // =================================================================
    // MANAGER: 4. ANALITIK & AGREGASI SQL (Subquery, COUNT/SUM/AVG/MIN/MAX)
    // =================================================================
    function renderAnalitik(container) {
        const balances = db.rekening.map(r => Number(r.saldo));
        const cnt = balances.length;
        const sum = balances.reduce((a, b) => a + b, 0);
        const avg = cnt ? sum / cnt : 0;
        const min = cnt ? Math.min(...balances) : 0;
        const max = cnt ? Math.max(...balances) : 0;

        const aboveAvg = vRingkasanRekening(db).filter(r => r.saldo > avg);
        const groupJenis = db.jenis_rekening.map(jr => {
            const list = db.rekening.filter(r => r.id_jenis_rekening === jr.id_jenis_rekening);
            return {
                nama: jr.nama_jenis,
                kode: jr.kode_jenis,
                jumlah: list.length,
                totalSaldo: list.reduce((s, r) => s + Number(r.saldo), 0),
                avgSaldo: list.length ? list.reduce((s, r) => s + Number(r.saldo), 0) / list.length : 0,
            };
        }).filter(g => g.jumlah >= 1);

        container.innerHTML = `
            <div class="row g-3 mb-4">
                <div class="col-6 col-xl"><div class="kpi-card" style="--kpi-accent:#1b2a5b;"><div class="kpi-label">COUNT(*)</div><div class="kpi-value">${cnt}</div><div class="kpi-sub">Total Rekening</div></div></div>
                <div class="col-6 col-xl"><div class="kpi-card" style="--kpi-accent:#354d16;"><div class="kpi-label">SUM(saldo)</div><div class="kpi-value fs-5">${formatRupiah(sum)}</div><div class="kpi-sub">Akumulasi Dana</div></div></div>
                <div class="col-6 col-xl"><div class="kpi-card" style="--kpi-accent:#124542;"><div class="kpi-label">AVG(saldo)</div><div class="kpi-value fs-5">${formatRupiah(avg)}</div><div class="kpi-sub">Rata-rata Rekening</div></div></div>
                <div class="col-6 col-xl"><div class="kpi-card" style="--kpi-accent:#64748b;"><div class="kpi-label">MIN(saldo)</div><div class="kpi-value fs-5">${formatRupiah(min)}</div><div class="kpi-sub">Saldo Terendah</div></div></div>
                <div class="col-6 col-xl"><div class="kpi-card" style="--kpi-accent:#d9a036;"><div class="kpi-label">MAX(saldo)</div><div class="kpi-value fs-5">${formatRupiah(max)}</div><div class="kpi-sub">Saldo Tertinggi</div></div></div>
            </div>

            <div class="row g-3">
                <div class="col-12 col-lg-7">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-crown text-warning me-2"></i>Nasabah Saldo di Atas Rata-Rata</h6>
                                <span class="sql-pill mt-1">WHERE r.saldo &gt; (SELECT AVG(saldo) FROM rekening)</span>
                            </div>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-nb mb-0">
                                <thead><tr><th>No. Rekening</th><th>Nama Nasabah</th><th>Produk</th><th class="text-end">Saldo</th></tr></thead>
                                <tbody>
                                    ${aboveAvg.map(r => `
                                        <tr>
                                            <td class="font-mono fw-semibold">${escapeHtml(r.no_rekening)}</td>
                                            <td class="fw-semibold">${escapeHtml(r.nama_nasabah)}</td>
                                            <td class="small">${escapeHtml(r.jenis_rekening)}</td>
                                            <td class="text-end fw-bold text-success">${formatRupiah(r.saldo)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-lg-5">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-layer-group text-primary me-2"></i>Distribusi per Jenis Rekening</h6>
                                <span class="sql-pill mt-1">GROUP BY jr.id_jenis_rekening HAVING COUNT(*) &gt;= 1</span>
                            </div>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-nb mb-0">
                                <thead><tr><th>Produk</th><th class="text-center">Jml</th><th class="text-end">Total Saldo</th></tr></thead>
                                <tbody>
                                    ${groupJenis.map(g => `
                                        <tr>
                                            <td><div class="fw-semibold">${escapeHtml(g.nama)}</div><div class="font-mono small text-muted">${escapeHtml(g.kode)}</div></td>
                                            <td class="text-center fw-semibold">${g.jumlah}</td>
                                            <td class="text-end fw-semibold">${formatRupiah(g.totalSaldo)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // =================================================================
    // INTERACTIVE FLOWCHART PAGE (Sesuai Gambar Flowchart User)
    // =================================================================
    function renderFlowchart(container) {
        const r = currentUser.role;
        const activeIf = (roles) => roles.includes(r) ? 'fc-active' : 'fc-dim';

        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-diagram-project text-primary me-2"></i>Flowchart Alur Sistem NusaBank</h6>
                        <small class="text-muted">Jalur aktif saat ini disorot kuning untuk role <strong>${escapeHtml(ROLE_META[r].label)}</strong> (${escapeHtml(currentUser.email)})</small>
                    </div>
                    <span class="role-badge ${ROLE_META[r].badgeClass}">${ROLE_META[r].label}</span>
                </div>
                <div class="p-3 p-md-4">
                    <div class="fc-canvas">
                        <div class="fc-diagram">
                            <div class="fc-node fc-navy fc-pill fc-active">Mulai</div>
                            <div class="fc-arrow-v"></div>
                            <div class="fc-node fc-navy fc-active">Buka Aplikasi NusaBank</div>
                            <div class="fc-arrow-v"></div>
                            <div class="fc-node fc-teal fc-active">Halaman Login (Email &amp; Password)</div>
                            <div class="fc-arrow-v"></div>
                            <div class="fc-diamond olive fc-active">Validasi Akun di Tabel users</div>

                            <div class="d-flex gap-5 align-items-start mt-2 mb-2">
                                <div class="text-center">
                                    <span class="fc-edge-label">Tidak Valid / Nonaktif</span>
                                    <div class="fc-node fc-charcoal fc-dim">Tampilkan Pesan Error</div>
                                </div>
                                <div class="text-center">
                                    <span class="fc-edge-label">Valid</span>
                                    <div class="fc-diamond fc-active">Cek Role User</div>
                                </div>
                            </div>

                            <div class="fc-arrow-v"></div>

                            <div class="fc-role-grid">
                                <div class="fc-role-col">
                                    <span class="fc-edge-label">admin</span>
                                    <div class="fc-node fc-navy w-100 ${activeIf(['admin'])}">
                                        Kelola Master Data
                                        <small>Cabang, Pegawai, Users, Jenis Rekening, Biaya</small>
                                    </div>
                                </div>
                                <div class="fc-role-col">
                                    <span class="fc-edge-label">cs</span>
                                    <div class="fc-node fc-teal w-100 ${activeIf(['cs'])}">
                                        Kelola Nasabah, Pembukaan
                                        <small>Rekening &amp; Kartu</small>
                                    </div>
                                </div>
                                <div class="fc-role-col">
                                    <span class="fc-edge-label">teller</span>
                                    <div class="fc-node fc-olive w-100 ${activeIf(['teller'])}">
                                        Proses Setor Tunai, Tarik
                                        <small>Tunai &amp; Transfer (SP ACID)</small>
                                    </div>
                                </div>
                                <div class="fc-role-col">
                                    <span class="fc-edge-label">manager</span>
                                    <div class="fc-node fc-charcoal w-100 ${activeIf(['manager'])}">
                                        Monitoring Dashboard, Rekap
                                        <small>Cabang &amp; Laporan</small>
                                    </div>
                                </div>
                            </div>

                            <div class="fc-arrow-v"></div>

                            <div class="fc-bottom-grid">
                                <div class="fc-node fc-navy ${activeIf(['admin', 'cs', 'teller'])}">
                                    Simpan &amp; Perbarui Data di
                                    <small>MySQL (nusabank_db)</small>
                                </div>
                                <div class="fc-node fc-navy ${activeIf(['manager', 'teller'])}">
                                    Lihat View / Cetak Laporan &amp;
                                    <small>Mutasi (v_ringkasan, v_mutasi, v_rekap)</small>
                                </div>
                            </div>

                            <div class="fc-arrow-v"></div>
                            <div class="fc-node fc-teal fc-active">Logout?</div>
                            <div class="d-flex gap-3 mt-2 mb-2">
                                <span class="fc-edge-label">Tidak → Kembali ke Cek Role User</span>
                                <span class="fc-edge-label bg-success">Ya</span>
                            </div>
                            <div class="fc-node fc-olive fc-pill">Selesai</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // =================================================================
    // INIT EVENT LISTENERS
    // =================================================================
    document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('loginForm').addEventListener('submit', handleLogin);

        document.getElementById('toggleLoginPass').addEventListener('click', () => {
            const inp = document.getElementById('loginPassword');
            const ico = document.querySelector('#toggleLoginPass i');
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            ico.className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
        });

        document.getElementById('btnMobileMenu').addEventListener('click', () => {
            document.getElementById('sidebar').classList.add('show');
            document.getElementById('sidebarBackdrop').classList.add('show');
        });
        document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

        // Tombol Konfirmasi Hapus
        document.getElementById('confirmDeleteBtn').addEventListener('click', () => {
            getModal('deleteModal').hide();
            if (typeof pendingDelete === 'function') {
                const fn = pendingDelete;
                pendingDelete = null;
                fn();
            }
        });

        // Tombol Logout (Dialog "Logout?" sesuai Flowchart)
        const triggerLogout = () => getModal('logoutModal').show();
        document.getElementById('btnLogoutTop').addEventListener('click', triggerLogout);
        document.getElementById('btnLogoutSidebar').addEventListener('click', triggerLogout);
        document.getElementById('confirmLogoutBtn').addEventListener('click', () => {
            getModal('logoutModal').hide();
            currentUser = null;
            saveSession(null);
            activePage = 'dashboard';
            document.getElementById('loginPassword').value = '';
            renderAuthState();
            showToast('Anda telah keluar dari sesi NusaBank (Selesai).', 'info', 'Logout Berhasil');
        });

        // Tombol Reset Data ke Seed SQL
        document.getElementById('btnResetDemo').addEventListener('click', () => {
            confirmDelete('Reset seluruh data simulasi ke kondisi awal 01_nusabank_schema_dan_data.sql', () => {
                db = resetDB();
                currentUser = loadSession() || null;
                renderAuthState();
                showToast('Data simulasi berhasil dikembalikan ke seed awal nusabank_db.', 'success', 'Reset Selesai');
            });
        });

        updateClock();
        setInterval(updateClock, 30000);
        renderAuthState();
    });
})();
