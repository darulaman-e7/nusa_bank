/* =====================================================================
 * NUSABANK — Application Controller
 * Core Banking & Transaction System (Admin, CS, Teller, Manager)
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
    const SIDEBAR_COLLAPSE_KEY = 'nusabank_sidebar_collapsed_v1';
    const ADMIN_GATE_TOKEN = 'gate-ops-9f4k';
    const PRIVILEGED_ROLES = ['admin', 'cs', 'manager'];
    const PUBLIC_ROLES = ['teller'];

    function isAdminGate() {
        const hash = (window.location.hash || '').replace(/^#\/?/, '').trim();
        const params = new URLSearchParams(window.location.search);
        return hash === ADMIN_GATE_TOKEN || params.get('portal') === ADMIN_GATE_TOKEN;
    }

    let db = loadDB();
    let currentUser = loadSession();
    let activePage = 'dashboard';
    let cardRevealSet = new Set();
    let pendingDelete = null;
    let bsModals = {};

    // =================================================================
    // ROLE CONFIG
    // =================================================================
    const ROLE_META = {
        admin: {
            label: 'Admin',
            badgeClass: 'role-admin',
            icon: 'fa-user-shield',
            scopeDesc: 'Kelola Master Data (Cabang, Pegawai, Users, Jenis Rekening, Biaya)',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard Admin', icon: 'fa-gauge-high' },
                { section: 'Master Data' },
                { id: 'cabang', label: 'Master Cabang', icon: 'fa-building-columns' },
                { id: 'pegawai', label: 'Master Pegawai', icon: 'fa-id-badge' },
                { id: 'users', label: 'Kelola Users', icon: 'fa-user-lock' },
                { id: 'jenis_rekening', label: 'Jenis Rekening', icon: 'fa-layer-group' },
                { id: 'biaya', label: 'Master Biaya', icon: 'fa-tags' },
            ],
        },
        cs: {
            label: 'Customer Service',
            badgeClass: 'role-cs',
            icon: 'fa-headset',
            scopeDesc: 'Kelola Nasabah, Pembukaan Rekening & Kartu',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard CS', icon: 'fa-gauge-high' },
                { section: 'Layanan Nasabah' },
                { id: 'nasabah', label: 'Data Nasabah', icon: 'fa-users' },
                { id: 'rekening', label: 'Rekening & Pembukaan', icon: 'fa-wallet' },
                { id: 'kartu', label: 'Manajemen Kartu', icon: 'fa-credit-card' },
            ],
        },
        teller: {
            label: 'Teller',
            badgeClass: 'role-teller',
            icon: 'fa-cash-register',
            scopeDesc: 'Proses Setor Tunai, Tarik Tunai & Transfer',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard Teller', icon: 'fa-gauge-high' },
                { section: 'Operasional Teller' },
                { id: 'transaksi', label: 'Setor / Tarik / Transfer', icon: 'fa-money-bill-transfer' },
                { id: 'riwayat_transaksi', label: 'Riwayat Transaksi', icon: 'fa-clock-rotate-left' },
                { id: 'laporan_mutasi', label: 'Cek Mutasi Rekening', icon: 'fa-receipt' },
            ],
        },
        manager: {
            label: 'Manager',
            badgeClass: 'role-manager',
            icon: 'fa-chart-line',
            scopeDesc: 'Monitoring Dashboard, Rekap Cabang & Laporan',
            defaultMenu: 'dashboard',
            menus: [
                { section: 'Utama' },
                { id: 'dashboard', label: 'Dashboard Monitoring', icon: 'fa-gauge-high' },
                { section: 'Laporan & Analitik' },
                { id: 'laporan_cabang', label: 'Rekap Transaksi Cabang', icon: 'fa-building-user' },
                { id: 'laporan_rekening', label: 'Laporan Ringkasan Rekening', icon: 'fa-file-invoice-dollar' },
                { id: 'laporan_mutasi', label: 'Laporan Mutasi Lengkap', icon: 'fa-book-open' },
                { id: 'analitik', label: 'Analitik Keuangan', icon: 'fa-chart-pie' },
            ],
        },
    };

    const PAGE_TITLES = {
        dashboard: ['Dashboard', 'Ringkasan operasional NusaBank'],
        cabang: ['Master Cabang', 'Kelola jaringan kantor cabang NusaBank'],
        pegawai: ['Master Pegawai', 'Kelola data kepegawaian per cabang'],
        users: ['Kelola Users', 'Kelola akun login dan status akses pengguna'],
        jenis_rekening: ['Jenis Rekening', 'Kelola produk tabungan dan giro'],
        biaya: ['Master Biaya', 'Kelola tarif biaya admin, transfer, dan kartu'],
        nasabah: ['Data Nasabah', 'Kelola data identitas dan profil nasabah'],
        rekening: ['Rekening & Pembukaan', 'Pembukaan dan pengelolaan rekening nasabah'],
        kartu: ['Manajemen Kartu', 'Penerbitan dan pengelolaan kartu debit & kredit'],
        transaksi: ['Setor / Tarik / Transfer', 'Layanan transaksi keuangan nasabah'],
        riwayat_transaksi: ['Riwayat Transaksi', 'Catatan seluruh transaksi masuk dan keluar'],
        laporan_cabang: ['Rekap Transaksi Cabang', 'Ringkasan performa dan arus kas per cabang'],
        laporan_rekening: ['Laporan Ringkasan Rekening', 'Daftar saldo dan status seluruh rekening'],
        laporan_mutasi: ['Laporan Mutasi Lengkap', 'Riwayat perubahan saldo seluruh rekening'],
        analitik: ['Analitik Keuangan', 'Statistik portofolio dana dan distribusi produk'],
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
            renderAuthPortal();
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

    function populateRegCabang() {
        db = loadDB();
        const sel = document.getElementById('regCabang');
        if (!sel) return;
        const aktif = db.cabang.filter(c => c.status === 'aktif');
        const list = aktif.length ? aktif : db.cabang;
        if (!list.length) {
            sel.innerHTML = `<option value="">-- Belum ada cabang --</option>`;
            return;
        }
        sel.innerHTML = list.map(c => `<option value="${c.id_cabang}">${escapeHtml(c.nama_cabang)}</option>`).join('');
    }

    function setAuthMode(mode) {
        const loginForm = document.getElementById('loginForm');
        const registerForm = document.getElementById('registerForm');
        const tabLogin = document.getElementById('tabBtnLogin');
        const tabReg = document.getElementById('tabBtnRegister');
        const errBox = document.getElementById('loginError');
        const okBox = document.getElementById('registerSuccess');
        if (errBox) errBox.classList.add('d-none');
        if (okBox) okBox.classList.add('d-none');

        const isReg = mode === 'register' && !isAdminGate();
        loginForm.classList.toggle('d-none', isReg);
        registerForm.classList.toggle('d-none', !isReg);
        tabLogin.classList.toggle('active', !isReg);
        tabReg.classList.toggle('active', isReg);
        if (isReg) populateRegCabang();
    }

    function renderAuthPortal() {
        const gate = isAdminGate();
        const loginView = document.getElementById('loginView');
        const badge = document.getElementById('authBadge');
        const title = document.getElementById('authTitle');
        const subtitle = document.getElementById('authSubtitle');
        const tabs = document.getElementById('authTabs');
        const gateNotice = document.getElementById('gateNotice');
        const btnSubmit = document.getElementById('btnLoginSubmit');
        const footerNote = document.getElementById('authFooterNote');

        if (loginView) loginView.classList.toggle('gate-active', gate);

        if (gate) {
            badge.className = 'badge gate-badge fw-semibold mb-2';
            badge.innerHTML = '<i class="fa-solid fa-lock me-1"></i> Akses Terbatas';
            title.textContent = 'Portal Manajemen Sistem';
            subtitle.textContent = 'Masukkan kredensial otorisasi untuk melanjutkan.';
            if (gateNotice) gateNotice.classList.remove('d-none');
            tabs.classList.add('d-none');
            btnSubmit.innerHTML = '<i class="fa-solid fa-lock-open me-1"></i> Verifikasi &amp; Masuk';
            footerNote.textContent = 'Akses terbatas · Sesi dipantau dan dicatat untuk keperluan keamanan.';
            setAuthMode('login');
        } else {
            badge.className = 'badge bg-primary-subtle text-primary fw-semibold mb-2';
            badge.innerHTML = '<i class="fa-solid fa-shield-halved me-1"></i> Portal Pengguna NusaBank';
            title.textContent = 'Masuk ke NusaBank';
            subtitle.textContent = 'Masuk dengan akun Teller / User Anda untuk mengakses sistem.';
            if (gateNotice) gateNotice.classList.add('d-none');
            tabs.classList.remove('d-none');
            btnSubmit.innerHTML = '<i class="fa-solid fa-right-to-bracket me-1"></i> Masuk';
            footerNote.innerHTML = '&copy; 2026 NusaBank. Hak cipta dilindungi.';
            populateRegCabang();
            setAuthMode('login');
        }
    }

    function handleRegister(e) {
        e.preventDefault();
        const errBox = document.getElementById('loginError');
        const errText = document.getElementById('loginErrorText');
        const okBox = document.getElementById('registerSuccess');
        const okText = document.getElementById('registerSuccessText');
        errBox.classList.add('d-none');
        okBox.classList.add('d-none');

        if (isAdminGate()) return;

        // Sinkronkan data terbaru dari localStorage (mis. perubahan dari tab Admin)
        db = loadDB();

        const nama = document.getElementById('regNama').value.trim();
        const email = document.getElementById('regEmail').value.trim().toLowerCase();
        const role = document.getElementById('regRole').value;
        const idCabang = Number(document.getElementById('regCabang').value);
        const password = document.getElementById('regPassword').value;
        const confirm = document.getElementById('regPasswordConfirm').value;

        const showRegErr = (msg) => {
            errText.textContent = msg;
            errBox.classList.remove('d-none');
        };

        if (!nama || !email || !password || !confirm) {
            return showRegErr('Semua kolom wajib diisi.');
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return showRegErr('Format email tidak valid.');
        }
        if (!PUBLIC_ROLES.includes(role)) {
            return showRegErr('Jabatan yang dipilih tidak tersedia.');
        }
        if (password.length < 6) {
            return showRegErr('Password minimal 6 karakter.');
        }
        if (password !== confirm) {
            return showRegErr('Konfirmasi password tidak cocok.');
        }
        if (db.users.some(u => u.email.toLowerCase() === email)) {
            return showRegErr('Email tersebut sudah terdaftar. Silakan gunakan email lain atau masuk.');
        }

        const newPegId = nextId(db.pegawai, 'id_pegawai');
        const jabatanPeg = role === 'cs' ? 'customer_service' : role;
        const nip = `NIP-${new Date().getFullYear()}${String(newPegId).padStart(3, '0')}`;
        db.pegawai.push({
            id_pegawai: newPegId,
            id_cabang: idCabang || (db.cabang[0] ? db.cabang[0].id_cabang : null),
            nip,
            nama_lengkap: nama,
            jabatan: jabatanPeg,
            email,
            telepon: '-',
            status: 'aktif',
        });

        const newUser = {
            id_user: nextId(db.users, 'id_user'),
            id_pegawai: newPegId,
            nama,
            email,
            password,
            role,
            is_active: 1,
        };
        db.users.push(newUser);
        saveDB(db);

        document.getElementById('registerForm').reset();
        setAuthMode('login');
        document.getElementById('loginEmail').value = email;
        okText.textContent = 'Pendaftaran berhasil. Silakan masuk dengan email dan password Anda.';
        okBox.classList.remove('d-none');
        showToast(`Akun ${nama} berhasil didaftarkan.`, 'success', 'Pendaftaran Berhasil');
    }

    function handleLogin(e) {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value.trim().toLowerCase();
        const pass = document.getElementById('loginPassword').value;
        const errBox = document.getElementById('loginError');
        const errText = document.getElementById('loginErrorText');
        const okBox = document.getElementById('registerSuccess');
        if (okBox) okBox.classList.add('d-none');

        if (!email || !pass) {
            errText.textContent = 'Email dan password wajib diisi.';
            errBox.classList.remove('d-none');
            return;
        }

        // Sinkronkan ulang dari localStorage agar akun baru dari tab lain langsung terbaca
        db = loadDB();

        const user = db.users.find(u => u.email.toLowerCase() === email);
        if (!user || user.password !== pass) {
            errText.textContent = 'Email atau password tidak valid. Silakan periksa kembali kredensial Anda.';
            errBox.classList.remove('d-none');
            return;
        }
        // Pisahkan akses portal umum (teller/user) dan portal khusus (admin, cs, manager)
        const isPrivileged = PRIVILEGED_ROLES.includes(user.role);
        if (isAdminGate() && !isPrivileged) {
            errText.textContent = 'Akses ditolak: portal ini terbatas khusus Admin, CS, dan Manager. Gunakan halaman utama untuk akun Teller / User.';
            errBox.classList.remove('d-none');
            return;
        }
        if (!isAdminGate() && isPrivileged) {
            errText.textContent = 'Email atau password tidak valid. Silakan periksa kembali kredensial Anda.';
            errBox.classList.remove('d-none');
            return;
        }
        if (Number(user.is_active) !== 1) {
            errText.textContent = 'Akun Anda sedang dinonaktifkan. Silakan hubungi Administrator untuk mengaktifkan kembali.';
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
                <button type="button" class="sidebar-link ${active}" data-nav="${item.id}" title="${escapeHtml(item.label)}">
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
            showToast('Akses ditolak: role Anda tidak memiliki izin membuka modul ini.', 'error', 'Akses Ditolak');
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
        };
        if (renderers[pageId]) {
            renderers[pageId](container);
        }
    }

    // =================================================================
    // DASHBOARD (Disesuaikan dengan Role)
    // =================================================================
    function getInitials(name) {
        return String(name || 'NB').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'NB';
    }

    function renderDashboard(container) {
        const totalSaldo = db.rekening.filter(r => r.status === 'aktif').reduce((s, r) => s + Number(r.saldo), 0);
        const totalRekAktif = db.rekening.filter(r => r.status === 'aktif').length;
        const totalNasabah = db.nasabah.length;
        const totalTrx = db.transaksi.length;
        const totalVolume = db.transaksi.filter(t => t.status === 'berhasil').reduce((s, t) => s + Number(t.nominal), 0);
        const totalKartuAktif = db.kartu.filter(k => k.status === 'aktif').length;
        const meta = ROLE_META[currentUser.role];

        const recentMutasi = vMutasiLengkap(db).slice(0, 6);
        const cabangRekap = vRekapTransaksiCabang(db);
        const totalMasuk = cabangRekap.reduce((s, r) => s + r.total_uang_masuk, 0);
        const totalKeluar = cabangRekap.reduce((s, r) => s + r.total_uang_keluar, 0);
        const maxCabVol = Math.max(1, ...cabangRekap.map(r => Math.max(r.total_uang_masuk, r.total_uang_keluar)));

        const produkStats = db.jenis_rekening.map((jr, idx) => {
            const reks = db.rekening.filter(r => r.id_jenis_rekening === jr.id_jenis_rekening);
            const sum = reks.reduce((s, r) => s + Number(r.saldo), 0);
            const pct = totalSaldo > 0 ? Math.min(100, Math.round((sum / totalSaldo) * 100)) : 0;
            const fillClass = idx % 3 === 0 ? 'insight-fill-gold' : (idx % 3 === 1 ? 'insight-fill-emerald' : 'insight-fill-obsidian');
            return { nama: jr.nama_jenis, kode: jr.kode_jenis, count: reks.length, sum, pct, fillClass };
        }).sort((a, b) => b.sum - a.sum);

        const activeUsersCount = db.users.filter(u => Number(u.is_active) === 1).length;
        const activeBranchesCount = db.cabang.filter(c => c.status === 'aktif').length;

        let quickActions = '';
        if (currentUser.role === 'admin') {
            quickActions = `
                <button class="quick-action-btn primary" data-go="cabang"><i class="fa-solid fa-building-columns"></i><span>Kelola Cabang</span></button>
                <button class="quick-action-btn" data-go="pegawai"><i class="fa-solid fa-id-badge"></i><span>Kelola Pegawai</span></button>
                <button class="quick-action-btn" data-go="users"><i class="fa-solid fa-user-lock"></i><span>Kelola Users</span></button>
                <button class="quick-action-btn" data-go="biaya"><i class="fa-solid fa-tags"></i><span>Master Biaya</span></button>
            `;
        } else if (currentUser.role === 'cs') {
            quickActions = `
                <button class="quick-action-btn primary" data-go="nasabah"><i class="fa-solid fa-user-plus"></i><span>Kelola Nasabah</span></button>
                <button class="quick-action-btn" data-go="rekening"><i class="fa-solid fa-wallet"></i><span>Buka Rekening</span></button>
                <button class="quick-action-btn" data-go="kartu" style="grid-column: 1 / -1;"><i class="fa-solid fa-credit-card"></i><span>Terbitkan &amp; Kelola Kartu</span></button>
            `;
        } else if (currentUser.role === 'teller') {
            quickActions = `
                <button class="quick-action-btn primary" data-go="transaksi" style="grid-column: 1 / -1;"><i class="fa-solid fa-money-bill-transfer"></i><span>Setor / Tarik / Transfer</span></button>
                <button class="quick-action-btn" data-go="riwayat_transaksi"><i class="fa-solid fa-clock-rotate-left"></i><span>Riwayat Transaksi</span></button>
                <button class="quick-action-btn" data-go="laporan_mutasi"><i class="fa-solid fa-receipt"></i><span>Cek Mutasi</span></button>
            `;
        } else {
            quickActions = `
                <button class="quick-action-btn primary" data-go="laporan_cabang"><i class="fa-solid fa-building-user"></i><span>Rekap Cabang</span></button>
                <button class="quick-action-btn" data-go="laporan_rekening"><i class="fa-solid fa-file-invoice-dollar"></i><span>Ringkasan Rekening</span></button>
                <button class="quick-action-btn" data-go="laporan_mutasi"><i class="fa-solid fa-book-open"></i><span>Mutasi Lengkap</span></button>
                <button class="quick-action-btn" data-go="analitik"><i class="fa-solid fa-chart-pie"></i><span>Analitik Keuangan</span></button>
            `;
        }

        container.innerHTML = `
            <div class="dashboard-hero mb-4">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 position-relative" style="z-index:1;">
                    <div>
                        <span class="hero-role-chip mb-2"><i class="fa-solid ${meta.icon}"></i> Role: ${meta.label}</span>
                        <h4 class="fw-bold mb-1">Selamat Datang, ${escapeHtml(currentUser.nama)}!</h4>
                        <p class="mb-0 opacity-75 small">Lingkup wewenang: <strong>${escapeHtml(meta.scopeDesc)}</strong></p>
                    </div>
                    <div class="hero-metrics">
                        <div class="hero-metric-box">
                            <div class="hero-metric-label"><i class="fa-solid fa-arrow-trend-up me-1"></i>Dana Masuk</div>
                            <div class="hero-metric-value">${formatRupiah(totalMasuk)}</div>
                        </div>
                        <div class="hero-metric-box">
                            <div class="hero-metric-label"><i class="fa-solid fa-arrow-trend-down me-1"></i>Dana Keluar</div>
                            <div class="hero-metric-value">${formatRupiah(totalKeluar)}</div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="row g-3 mb-4">
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#c6a15b;--kpi-soft:#f8f3e8;">
                        <div class="kpi-top">
                            <div class="kpi-label">Total Dana Kelolaan</div>
                            <div class="kpi-icon"><i class="fa-solid fa-vault"></i></div>
                        </div>
                        <div class="kpi-value">${formatRupiah(totalSaldo)}</div>
                        <div class="kpi-sub d-flex justify-content-between align-items-center">
                            <span>${totalRekAktif} rekening aktif</span>
                            <span class="summary-badge">Utama</span>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#0f4c43;--kpi-soft:#eaf4f2;">
                        <div class="kpi-top">
                            <div class="kpi-label">Total Nasabah</div>
                            <div class="kpi-icon"><i class="fa-solid fa-users"></i></div>
                        </div>
                        <div class="kpi-value">${totalNasabah}</div>
                        <div class="kpi-sub">${totalKartuAktif} kartu aktif beredar</div>
                    </div>
                </div>
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#1e3f35;--kpi-soft:#ebf3f0;">
                        <div class="kpi-top">
                            <div class="kpi-label">Volume Transaksi</div>
                            <div class="kpi-icon"><i class="fa-solid fa-arrow-right-arrow-left"></i></div>
                        </div>
                        <div class="kpi-value">${formatRupiah(totalVolume)}</div>
                        <div class="kpi-sub">${totalTrx} transaksi tercatat</div>
                    </div>
                </div>
                <div class="col-12 col-sm-6 col-xl-3">
                    <div class="kpi-card" style="--kpi-accent:#141b26;--kpi-soft:#f0f2f5;">
                        <div class="kpi-top">
                            <div class="kpi-label">Kantor Cabang &amp; Staf</div>
                            <div class="kpi-icon"><i class="fa-solid fa-building-columns"></i></div>
                        </div>
                        <div class="kpi-value">${db.cabang.length} <span class="fs-6 text-muted fw-normal">cabang</span></div>
                        <div class="kpi-sub">${db.pegawai.length} pegawai · ${activeUsersCount} user aktif</div>
                    </div>
                </div>
            </div>

            <div class="row g-3 mb-4">
                <div class="col-12 col-xl-7">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-chart-column me-2" style="color:var(--nb-emerald)"></i>Arus Kas per Cabang</h6>
                                <small class="text-muted">Perbandingan dana masuk dan keluar antar kantor cabang</small>
                            </div>
                            <div class="d-flex align-items-center gap-3 small text-muted">
                                <span class="d-inline-flex align-items-center gap-1"><span class="legend-dot" style="background:var(--nb-emerald);"></span>Masuk</span>
                                <span class="d-inline-flex align-items-center gap-1"><span class="legend-dot" style="background:var(--nb-gold);"></span>Keluar</span>
                            </div>
                        </div>
                        <div class="p-3 p-md-4">
                            ${cabangRekap.length ? cabangRekap.map(r => {
                                const inPct = Math.round((r.total_uang_masuk / maxCabVol) * 100);
                                const outPct = Math.round((r.total_uang_keluar / maxCabVol) * 100);
                                return `
                                    <div class="insight-row">
                                        <div class="d-flex flex-wrap justify-content-between align-items-baseline gap-2 mb-2">
                                            <div>
                                                <span class="fw-semibold small">${escapeHtml(r.nama_cabang)}</span>
                                                <span class="text-muted ms-1" style="font-size:0.72rem;">${escapeHtml(r.kota)}</span>
                                            </div>
                                            <span class="font-mono small text-muted">${r.total_transaksi} trx · ${r.jumlah_rekening} rek</span>
                                        </div>
                                        <div class="d-flex align-items-center gap-2 mb-1">
                                            <div class="insight-track flex-grow-1"><div class="insight-fill-emerald" style="width:${inPct}%"></div></div>
                                            <span class="font-mono small fw-semibold text-end" style="min-width:112px;color:var(--nb-emerald);">${formatRupiah(r.total_uang_masuk)}</span>
                                        </div>
                                        <div class="d-flex align-items-center gap-2">
                                            <div class="insight-track flex-grow-1"><div class="insight-fill-gold" style="width:${outPct}%"></div></div>
                                            <span class="font-mono small fw-semibold text-end text-muted" style="min-width:112px;">${formatRupiah(r.total_uang_keluar)}</span>
                                        </div>
                                    </div>
                                `;
                            }).join('') : `<div class="text-center text-muted small py-4"><i class="fa-solid fa-building-columns d-block fs-4 mb-2 opacity-50"></i>Belum ada data cabang.</div>`}
                        </div>
                    </div>
                </div>
                <div class="col-12 col-xl-5">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-layer-group me-2" style="color:var(--nb-gold-dark)"></i>Portofolio Produk</h6>
                                <small class="text-muted">Sebaran saldo berdasarkan jenis rekening</small>
                            </div>
                        </div>
                        <div class="p-3 p-md-4">
                            ${produkStats.length ? produkStats.map(p => `
                                <div class="insight-row">
                                    <div class="d-flex justify-content-between align-items-baseline gap-2 mb-1">
                                        <div class="min-w-0">
                                            <div class="fw-semibold small text-truncate">${escapeHtml(p.nama)}</div>
                                            <div class="text-muted" style="font-size:0.72rem;">${p.count} rekening · ${p.pct}% dari total dana</div>
                                        </div>
                                        <span class="font-mono small fw-bold text-nowrap">${formatRupiah(p.sum)}</span>
                                    </div>
                                    <div class="insight-track"><div class="${p.fillClass}" style="width:${Math.max(p.pct, p.sum > 0 ? 3 : 0)}%"></div></div>
                                </div>
                            `).join('') : `<div class="text-center text-muted small py-4"><i class="fa-solid fa-layer-group d-block fs-4 mb-2 opacity-50"></i>Belum ada data produk rekening.</div>`}
                        </div>
                    </div>
                </div>
            </div>

            <div class="row g-3">
                <div class="col-12 col-xl-8">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-clock-rotate-left me-2" style="color:var(--nb-gold-dark)"></i>Aktivitas Mutasi Terbaru</h6>
                                <small class="text-muted">Riwayat transaksi terbaru lintas rekening</small>
                            </div>
                            ${currentUser.role === 'teller' || currentUser.role === 'manager'
                                ? `<button class="btn btn-outline-secondary btn-sm" data-go="laporan_mutasi">Lihat Semua</button>`
                                : ''}
                        </div>
                        <div class="table-responsive">
                            <table class="table table-nb mb-0">
                                <thead>
                                    <tr>
                                        <th>Nasabah / Rekening</th>
                                        <th>Waktu</th>
                                        <th>Tipe</th>
                                        <th class="text-end">Nominal</th>
                                        <th class="text-end">Saldo Akhir</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${recentMutasi.length ? recentMutasi.map(m => `
                                        <tr>
                                            <td>
                                                <div class="d-flex align-items-center gap-2">
                                                    <span class="tx-avatar ${m.tipe_mutasi === 'kredit' ? 'kredit' : 'debit'}">${escapeHtml(getInitials(m.nama_nasabah))}</span>
                                                    <div class="min-w-0">
                                                        <div class="fw-semibold text-truncate">${escapeHtml(m.nama_nasabah)}</div>
                                                        <div class="font-mono small text-muted">${escapeHtml(m.no_rekening)}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td class="text-nowrap small text-muted">${escapeHtml(formatDateTime(m.tanggal_mutasi))}</td>
                                            <td>${statusBadge(m.tipe_mutasi)}</td>
                                            <td class="text-end fw-semibold text-nowrap" style="color:${m.tipe_mutasi === 'kredit' ? 'var(--nb-emerald)' : '#8c2627'};">
                                                ${m.tipe_mutasi === 'kredit' ? '+' : '-'}${formatRupiah(m.nominal)}
                                            </td>
                                            <td class="text-end fw-semibold text-nowrap">${formatRupiah(m.saldo_akhir)}</td>
                                        </tr>
                                    `).join('') : `<tr><td colspan="5" class="text-center text-muted small py-5"><i class="fa-solid fa-clock-rotate-left d-block fs-4 mb-2 opacity-50"></i>Belum ada aktivitas mutasi.</td></tr>`}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-xl-4 d-flex flex-column gap-3">
                    <div class="nb-card">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-bolt me-2" style="color:var(--nb-gold-dark)"></i>Aksi Cepat</h6>
                                <small class="text-muted">Menu utama ${escapeHtml(meta.label)}</small>
                            </div>
                        </div>
                        <div class="p-3">
                            <div class="quick-action-grid">
                                ${quickActions}
                            </div>
                        </div>
                    </div>
                    <div class="nb-card flex-grow-1">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-building-columns me-2" style="color:var(--nb-emerald)"></i>Ringkasan Operasional</h6>
                                <small class="text-muted">Status layanan aktif saat ini</small>
                            </div>
                        </div>
                        <div class="p-3">
                            <div class="summary-row">
                                <span class="label"><span class="summary-dot emerald"></span>Kantor Cabang Aktif</span>
                                <span class="value">${activeBranchesCount} Cabang</span>
                            </div>
                            <div class="summary-row">
                                <span class="label"><span class="summary-dot obsidian"></span>Total Pegawai</span>
                                <span class="value">${db.pegawai.length} Pegawai</span>
                            </div>
                            <div class="summary-row">
                                <span class="label"><span class="summary-dot"></span>Rekening Aktif</span>
                                <span class="value">${totalRekAktif} Rekening</span>
                            </div>
                            <div class="summary-row">
                                <span class="label"><span class="summary-dot emerald"></span>Kartu Aktif</span>
                                <span class="value">${totalKartuAktif} Kartu</span>
                            </div>
                            <div class="summary-row">
                                <span class="label"><span class="summary-dot obsidian"></span>Jenis Produk</span>
                                <span class="value">${db.jenis_rekening.length} Produk</span>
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
                        showToast('Cabang tidak dapat dihapus karena masih digunakan oleh data pegawai atau rekening.', 'error', 'Gagal Menghapus');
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
                    return { error: `Kode cabang "${kode}" sudah terdaftar.` };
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
                        showToast('Pegawai tidak dapat dihapus karena masih terhubung dengan akun atau riwayat transaksi.', 'error', 'Gagal Menghapus');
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
                    return { error: `NIP "${data.nip}" sudah terdaftar.` };
                }
                if (db.pegawai.some(x => x.email.toLowerCase() === data.email.trim().toLowerCase() && x.id_pegawai !== id)) {
                    return { error: `Email "${data.email}" sudah digunakan pegawai lain.` };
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
    // ADMIN: 3. KELOLA USERS
    // =================================================================
    function renderUsers(container) {
        container.innerHTML = `
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-user-lock text-primary me-2"></i>Kelola Akun Pengguna</h6>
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
                        <option value="1" ${Number(u.is_active) === 1 ? 'selected' : ''}>Aktif</option>
                        <option value="0" ${Number(u.is_active) === 0 ? 'selected' : ''}>Nonaktif</option>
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
                    return { error: `Email "${email}" sudah terdaftar.` };
                }
                const pegId = data.id_pegawai ? Number(data.id_pegawai) : null;
                if (pegId && db.users.some(x => Number(x.id_pegawai) === pegId && x.id_user !== id)) {
                    return { error: 'Pegawai tersebut sudah memiliki akun login.' };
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
                        showToast('Jenis rekening tidak dapat dihapus karena sedang digunakan oleh rekening aktif.', 'error', 'Gagal Menghapus');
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
                    return { error: `Kode "${kode}" sudah terdaftar.` };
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
                    return { error: 'Nominal dan suku bunga tidak boleh bernilai negatif.' };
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
                        showToast('Tarif biaya tidak dapat dihapus karena masih digunakan pada riwayat transaksi.', 'error', 'Gagal Menghapus');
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
                    return { error: `Kode "${kode}" sudah terdaftar.` };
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
                        <div class="col-12 pt-2 border-top"><span class="text-muted">Total Saldo Aktif</span><div class="fs-5 fw-bold text-success">${formatRupiah(fnTotalSaldoNasabah(db, n.id_nasabah))}</div></div>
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
                        showToast('Nasabah tidak dapat dihapus karena masih memiliki rekening terdaftar.', 'error', 'Gagal Menghapus');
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
                if (db.nasabah.some(x => x.nik === nik && x.id_nasabah !== id)) return { error: `NIK "${nik}" sudah terdaftar.` };
                if (db.nasabah.some(x => x.email.toLowerCase() === email && x.id_nasabah !== id)) return { error: `Email "${email}" sudah terdaftar.` };
                const clean = { ...data, nik, email, nama_lengkap: data.nama_lengkap.trim() };
                if (id) {
                    Object.assign(n, clean);
                    showToast('Data nasabah berhasil diperbarui.');
                } else {
                    db.nasabah.push({ id_nasabah: nextId(db.nasabah, 'id_nasabah'), ...clean });
                    showToast('Data nasabah baru berhasil disimpan.');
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
                    <div class="small text-muted">Catatan: Perubahan saldo hanya dapat dilakukan melalui layanan transaksi Teller demi menjaga keakuratan riwayat mutasi.</div>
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
                        showToast('Rekening tidak dapat dihapus karena masih memiliki kartu atau riwayat transaksi.', 'error', 'Gagal Menghapus');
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
                    </div>
                    <button class="btn btn-teal btn-sm" id="btnAddKartu"><i class="fa-solid fa-plus me-1"></i> Terbitkan Kartu</button>
                </div>
                <div class="p-3">
                    <div class="row g-3" id="kartuGrid"></div>
                </div>
            </div>
        `;

        const draw = () => {
            if (!db.kartu.length) {
                document.getElementById('kartuGrid').innerHTML = `<div class="col-12 text-center text-muted small py-5"><i class="fa-solid fa-credit-card d-block fs-3 mb-2 opacity-50"></i>Belum ada kartu yang diterbitkan.</div>`;
                return;
            }
            document.getElementById('kartuGrid').innerHTML = db.kartu.map(k => {
                const rek = db.rekening.find(r => r.id_rekening === k.id_rekening) || {};
                const revealed = cardRevealSet.has(k.id_kartu);
                return `
                    <div class="col-12 col-md-6 col-xl-4">
                        <div class="bank-card-tile">
                            <div class="bank-card-mini ${k.jenis_kartu === 'kredit' ? 'credit' : ''} mb-3">
                                <div class="d-flex justify-content-between align-items-center mb-3">
                                    <span class="fw-bold text-uppercase small" style="letter-spacing:0.06em;">NusaBank ${escapeHtml(k.jenis_kartu)}</span>
                                    <i class="fa-solid fa-wifi opacity-75"></i>
                                </div>
                                <div class="font-mono fs-6 fw-semibold mb-3" style="letter-spacing:0.08em;">${escapeHtml(maskCardNumber(k.nomor_kartu, revealed))}</div>
                                <div class="d-flex justify-content-between align-items-end">
                                    <div>
                                        <div style="font-size:0.6rem;opacity:.68;letter-spacing:0.08em;">PEMEGANG</div>
                                        <div class="fw-semibold small">${escapeHtml(k.nama_pada_kartu)}</div>
                                    </div>
                                    <div class="text-end">
                                        <div style="font-size:0.6rem;opacity:.68;letter-spacing:0.08em;">VALID THRU</div>
                                        <div class="font-mono small">${escapeHtml(k.tgl_kadaluarsa.slice(0, 7))}</div>
                                    </div>
                                </div>
                            </div>
                            <div class="bank-card-meta">
                                <div class="summary-row"><span class="label">No. Rekening</span><span class="value font-mono">${escapeHtml(rek.no_rekening || '-')}</span></div>
                                <div class="summary-row"><span class="label">Limit Harian</span><span class="value">${formatRupiah(k.limit_harian)}</span></div>
                                <div class="summary-row"><span class="label">Status</span><span>${statusBadge(k.status)}</span></div>
                            </div>
                            <div class="d-flex gap-2 pt-2 border-top">
                                <button class="btn btn-sm btn-outline-secondary flex-grow-1" data-reveal="${k.id_kartu}"><i class="fa-solid ${revealed ? 'fa-eye-slash' : 'fa-eye'} me-1"></i>${revealed ? 'Tutup' : 'Nomor'}</button>
                                <button class="btn btn-sm btn-outline-secondary" data-block="${k.id_kartu}" title="Blokir/Aktifkan"><i class="fa-solid ${k.status === 'aktif' ? 'fa-lock' : 'fa-unlock'}"></i></button>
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
                </div>
            `, (data) => {
                const num = data.nomor_kartu.trim();
                if (!/^\d{16}$/.test(num)) return { error: 'Nomor kartu wajib 16 digit angka.' };
                if (db.kartu.some(x => x.nomor_kartu === num)) return { error: 'Nomor kartu sudah terdaftar.' };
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
                    showToast('Tanggal kadaluarsa telah lewat; status kartu otomatis ditetapkan menjadi kadaluarsa.', 'warning', 'Kartu Kadaluarsa');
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
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-money-bill-transfer me-2" style="color:var(--nb-emerald)"></i>Loket Transaksi Teller</h6>
                                <small class="text-muted">Pilih jenis layanan transaksi di bawah ini</small>
                            </div>
                        </div>
                        <div class="p-3 p-md-4">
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
                                        <button type="submit" class="btn btn-olive w-100 fw-semibold"><i class="fa-solid fa-check-circle me-1"></i> Proses Setor Tunai</button>
                                    </form>
                                </div>

                                <div class="tab-pane fade" id="paneTarik">
                                    <form id="formTarik">
                                        <div class="mb-3"><label class="form-label small fw-semibold">Rekening Penarikan *</label><select class="form-select" id="tarikRek" required><option value="">-- Pilih Rekening --</option>${rekOptions}</select></div>
                                        <div id="tarikSaldoInfo" class="small text-muted mb-2"></div>
                                        <div class="mb-3"><label class="form-label small fw-semibold">Nominal Penarikan (Rp) *</label><input type="number" class="form-control" id="tarikNominal" min="1" placeholder="Contoh: 250000" required></div>
                                        <div class="mb-3"><label class="form-label small fw-semibold">Keterangan</label><input type="text" class="form-control" id="tarikKet" placeholder="Contoh: Penarikan tunai keperluan pribadi"></div>
                                        <button type="submit" class="btn btn-warning text-dark w-100 fw-semibold"><i class="fa-solid fa-hand-holding-dollar me-1"></i> Proses Tarik Tunai</button>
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
                                        <button type="submit" class="btn btn-navy w-100 fw-semibold mt-3"><i class="fa-solid fa-paper-plane me-1"></i> Proses Transfer</button>
                                    </form>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-xl-4">
                    <div class="nb-card h-100 d-flex flex-column">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-shield-halved me-2" style="color:var(--nb-emerald)"></i>Informasi Transaksi</h6>
                                <small class="text-muted">Panduan singkat sebelum memproses</small>
                            </div>
                        </div>
                        <div class="p-3 p-md-4 d-flex flex-column flex-grow-1 gap-3">
                            <ul class="info-checklist">
                                <li><i class="fa-solid fa-circle-check"></i><span><strong>Validasi Saldo:</strong> Penarikan dan transfer wajib menyisakan saldo minimum sesuai jenis rekening.</span></li>
                                <li><i class="fa-solid fa-circle-check"></i><span><strong>Keamanan Transaksi:</strong> Transaksi yang tidak memenuhi syarat otomatis dibatalkan tanpa memotong saldo.</span></li>
                                <li><i class="fa-solid fa-circle-check"></i><span><strong>Bukti &amp; Mutasi:</strong> Setiap transaksi berhasil langsung tercatat di riwayat transaksi dan mutasi rekening.</span></li>
                            </ul>
                            <div class="fee-summary-box">
                                <div class="kpi-label mb-2">Biaya Transfer Berlaku</div>
                                <div class="summary-row"><span class="label">Sesama NusaBank</span><span class="value text-success">${formatRupiah(fnHitungBiayaTransfer(db, 'sesama_bank'))}</span></div>
                                <div class="summary-row"><span class="label">Antar Bank</span><span class="value">${formatRupiah(fnHitungBiayaTransfer(db, 'antar_bank'))}</span></div>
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
            showToast(msg, 'error', 'Transaksi Ditolak');
        };

        const showReceipt = (r) => {
            document.getElementById('trxAlert').classList.add('d-none');
            openDetailModal('Bukti Transaksi NusaBank', `
                <div class="receipt-box small">
                    <div class="text-center border-bottom pb-2 mb-3">
                        <div class="fw-bold fs-6 text-uppercase">NusaBank Core Banking</div>
                        <div class="text-muted">${escapeHtml(r.jenis)}</div>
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
            showToast('Setor tunai berhasil diproses.');
            showReceipt(res.receipt);
        });

        document.getElementById('formTarik').addEventListener('submit', (e) => {
            e.preventDefault();
            const res = spTarikTunai(db, document.getElementById('tarikRek').value, currentUser.id_pegawai, document.getElementById('tarikNominal').value, document.getElementById('tarikKet').value.trim());
            if (!res.ok) return showErr(res.error);
            showToast('Tarik tunai berhasil diproses.');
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
            showToast('Transfer berhasil diproses.');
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
                <small>Dicetak: ${formatDateTime(nowSql())}</small>
            </div>
            <div class="row g-3 mb-4">
                <div class="col-12 col-md-4">
                    <div class="kpi-card" style="--kpi-accent:#0f4c43;--kpi-soft:#eaf4f2;">
                        <div class="kpi-top">
                            <div class="kpi-label">Total Uang Masuk</div>
                            <div class="kpi-icon"><i class="fa-solid fa-arrow-trend-up"></i></div>
                        </div>
                        <div class="kpi-value" style="color:var(--nb-emerald);">${formatRupiah(totMasuk)}</div>
                        <div class="kpi-sub">Akumulasi dana masuk seluruh cabang</div>
                    </div>
                </div>
                <div class="col-12 col-md-4">
                    <div class="kpi-card" style="--kpi-accent:#141b26;--kpi-soft:#f0f2f5;">
                        <div class="kpi-top">
                            <div class="kpi-label">Total Uang Keluar</div>
                            <div class="kpi-icon"><i class="fa-solid fa-arrow-trend-down"></i></div>
                        </div>
                        <div class="kpi-value">${formatRupiah(totKeluar)}</div>
                        <div class="kpi-sub">Akumulasi dana keluar seluruh cabang</div>
                    </div>
                </div>
                <div class="col-12 col-md-4">
                    <div class="kpi-card" style="--kpi-accent:#c6a15b;--kpi-soft:#f8f3e8;">
                        <div class="kpi-top">
                            <div class="kpi-label">Pendapatan Biaya Admin</div>
                            <div class="kpi-icon"><i class="fa-solid fa-coins"></i></div>
                        </div>
                        <div class="kpi-value">${formatRupiah(totBiaya)}</div>
                        <div class="kpi-sub">Total pendapatan biaya transaksi</div>
                    </div>
                </div>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-building-user text-primary me-2"></i>Rekap Volume Transaksi per Cabang</h6>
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
                            ${rows.length ? rows.map(r => `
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
                            `).join('') : `<tr><td colspan="8" class="text-center text-muted small py-5">Belum ada data rekap cabang.</td></tr>`}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        document.getElementById('btnCsvCabang').addEventListener('click', () => {
            exportCSV('rekap_transaksi_cabang.csv', ['Kode', 'Nama Cabang', 'Rekening', 'Total Transaksi', 'Total Saldo', 'Uang Masuk', 'Uang Keluar', 'Pendapatan Biaya'],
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
                <small>Dicetak: ${formatDateTime(nowSql())}</small>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-file-invoice-dollar text-primary me-2"></i>Laporan Ringkasan Rekening</h6>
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
            exportCSV('ringkasan_rekening.csv', ['No Rekening', 'NIK', 'Nama Nasabah', 'Jenis Rekening', 'Cabang', 'Jumlah Kartu', 'Saldo', 'Status'],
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
                <small>Dicetak: ${formatDateTime(nowSql())}</small>
            </div>
            <div class="nb-card">
                <div class="nb-card-header">
                    <div>
                        <h6 class="fw-bold mb-0"><i class="fa-solid fa-book-open text-primary me-2"></i>Laporan & Mutasi Rekening Lengkap</h6>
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
            exportCSV('mutasi_rekening.csv', ['ID', 'Waktu', 'No Rekening', 'Nasabah', 'Kode TRX', 'Tipe', 'Saldo Awal', 'Nominal', 'Saldo Akhir', 'Petugas'],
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
            <div class="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-xl-5 g-3 mb-4">
                <div class="col">
                    <div class="kpi-card" style="--kpi-accent:#141b26;--kpi-soft:#f0f2f5;">
                        <div class="kpi-top">
                            <div class="kpi-label">Total Rekening</div>
                            <div class="kpi-icon"><i class="fa-solid fa-wallet"></i></div>
                        </div>
                        <div class="kpi-value kpi-value-sm">${cnt}</div>
                        <div class="kpi-sub">Rekening terdaftar</div>
                    </div>
                </div>
                <div class="col">
                    <div class="kpi-card" style="--kpi-accent:#0f4c43;--kpi-soft:#eaf4f2;">
                        <div class="kpi-top">
                            <div class="kpi-label">Akumulasi Dana</div>
                            <div class="kpi-icon"><i class="fa-solid fa-sack-dollar"></i></div>
                        </div>
                        <div class="kpi-value kpi-value-sm">${formatRupiah(sum)}</div>
                        <div class="kpi-sub">Seluruh saldo</div>
                    </div>
                </div>
                <div class="col">
                    <div class="kpi-card" style="--kpi-accent:#1e3f35;--kpi-soft:#ebf3f0;">
                        <div class="kpi-top">
                            <div class="kpi-label">Rata-rata Saldo</div>
                            <div class="kpi-icon"><i class="fa-solid fa-scale-balanced"></i></div>
                        </div>
                        <div class="kpi-value kpi-value-sm">${formatRupiah(avg)}</div>
                        <div class="kpi-sub">Per rekening</div>
                    </div>
                </div>
                <div class="col">
                    <div class="kpi-card" style="--kpi-accent:#6e7684;--kpi-soft:#f1f3f6;">
                        <div class="kpi-top">
                            <div class="kpi-label">Saldo Terendah</div>
                            <div class="kpi-icon"><i class="fa-solid fa-arrow-down"></i></div>
                        </div>
                        <div class="kpi-value kpi-value-sm">${formatRupiah(min)}</div>
                        <div class="kpi-sub">Nilai minimum</div>
                    </div>
                </div>
                <div class="col">
                    <div class="kpi-card" style="--kpi-accent:#c6a15b;--kpi-soft:#f8f3e8;">
                        <div class="kpi-top">
                            <div class="kpi-label">Saldo Tertinggi</div>
                            <div class="kpi-icon"><i class="fa-solid fa-arrow-up"></i></div>
                        </div>
                        <div class="kpi-value kpi-value-sm">${formatRupiah(max)}</div>
                        <div class="kpi-sub">Nilai maksimum</div>
                    </div>
                </div>
            </div>

            <div class="row g-3">
                <div class="col-12 col-lg-7">
                    <div class="nb-card h-100">
                        <div class="nb-card-header">
                            <div>
                                <h6 class="fw-bold mb-0"><i class="fa-solid fa-crown text-warning me-2"></i>Nasabah Saldo di Atas Rata-Rata</h6>
                            </div>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-nb mb-0">
                                <thead><tr><th>No. Rekening</th><th>Nama Nasabah</th><th>Produk</th><th class="text-end">Saldo</th></tr></thead>
                                <tbody>
                                    ${aboveAvg.length ? aboveAvg.map(r => `
                                        <tr>
                                            <td class="font-mono fw-semibold">${escapeHtml(r.no_rekening)}</td>
                                            <td class="fw-semibold">${escapeHtml(r.nama_nasabah)}</td>
                                            <td class="small">${escapeHtml(r.jenis_rekening)}</td>
                                            <td class="text-end fw-bold text-success">${formatRupiah(r.saldo)}</td>
                                        </tr>
                                    `).join('') : `<tr><td colspan="4" class="text-center text-muted small py-4">Belum ada data rekening.</td></tr>`}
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
                            </div>
                        </div>
                        <div class="table-responsive">
                            <table class="table table-nb mb-0">
                                <thead><tr><th>Produk</th><th class="text-center">Jml</th><th class="text-end">Total Saldo</th></tr></thead>
                                <tbody>
                                    ${groupJenis.length ? groupJenis.map(g => `
                                        <tr>
                                            <td><div class="fw-semibold">${escapeHtml(g.nama)}</div><div class="font-mono small text-muted">${escapeHtml(g.kode)}</div></td>
                                            <td class="text-center fw-semibold">${g.jumlah}</td>
                                            <td class="text-end fw-semibold">${formatRupiah(g.totalSaldo)}</td>
                                        </tr>
                                    `).join('') : `<tr><td colspan="3" class="text-center text-muted small py-4">Belum ada data distribusi produk.</td></tr>`}
                                </tbody>
                            </table>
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
        document.getElementById('registerForm').addEventListener('submit', handleRegister);
        document.getElementById('tabBtnLogin').addEventListener('click', () => setAuthMode('login'));
        document.getElementById('tabBtnRegister').addEventListener('click', () => setAuthMode('register'));
        window.addEventListener('hashchange', () => {
            if (!currentUser) renderAuthPortal();
        });
        window.addEventListener('storage', (ev) => {
            if (ev.key === 'nusabank_db_v2') {
                db = loadDB();
                if (!currentUser) populateRegCabang();
            }
        });

        document.getElementById('toggleLoginPass').addEventListener('click', () => {
            const inp = document.getElementById('loginPassword');
            const ico = document.querySelector('#toggleLoginPass i');
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            ico.className = show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
        });

        const appShell = document.getElementById('appView');
        const sidebarToggleBtn = document.getElementById('btnSidebarToggle');
        const updateToggleIcon = () => {
            const ico = sidebarToggleBtn.querySelector('i');
            if (window.innerWidth >= 992) {
                const collapsed = appShell.classList.contains('sidebar-collapsed');
                ico.className = collapsed ? 'fa-solid fa-bars' : 'fa-solid fa-bars-staggered';
            } else {
                ico.className = 'fa-solid fa-bars';
            }
        };

        try {
            if (localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1') {
                appShell.classList.add('sidebar-collapsed');
            }
        } catch {}
        updateToggleIcon();

        sidebarToggleBtn.addEventListener('click', () => {
            if (window.innerWidth >= 992) {
                const collapsed = appShell.classList.toggle('sidebar-collapsed');
                try {
                    localStorage.setItem(SIDEBAR_COLLAPSE_KEY, collapsed ? '1' : '0');
                } catch {}
            } else {
                const sidebar = document.getElementById('sidebar');
                const backdrop = document.getElementById('sidebarBackdrop');
                const opening = !sidebar.classList.contains('show');
                sidebar.classList.toggle('show', opening);
                backdrop.classList.toggle('show', opening);
            }
            updateToggleIcon();
        });
        window.addEventListener('resize', () => {
            if (window.innerWidth >= 992) {
                closeMobileSidebar();
            }
            updateToggleIcon();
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

        // Tombol Logout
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
            showToast('Anda telah keluar dari sesi NusaBank.', 'info', 'Logout Berhasil');
        });

        updateClock();
        setInterval(updateClock, 30000);
        renderAuthState();
    });
})();
