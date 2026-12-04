/**
 * app.js — Aplikasi Web SPA e-Arsip (Landing Page + Login + Seluruh 12 Modul Operasional)
 * Menggunakan SWR Cache (Api.swr) agar perpindahan antar menu dan data instan tanpa delay.
 */
 window.bump = window.bump || function () {};
(function (global) {
  'use strict';

  const STATE = {
    route: 'dashboard',
    boot: null,
    user: null,
    config: null,
    activeModalClose: null,
    trendDays: 30,
    offlineCount: 0
  };

  function getLocalDateIso_() {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0')
    ].join('-');
  }

  function clearSwrCacheSafe_() {
    if (global.Api && typeof global.Api.clearAllCache === 'function') {
      global.Api.clearAllCache();
    }
  }

  // ========================================================================
  // 1. UTILITAS UI, TOAST, TEMA, MODAL, & PROOF OVERLAY
  // ========================================================================
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function toast(msg, type) {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    const icon = type === 'ok' ? '✅' : (type === 'danger' ? '⛔' : (type === 'warn' ? '⚠️' : 'ℹ️'));
    el.className = 'toast';
    el.innerHTML = '<span>' + icon + '</span><span>' + esc(msg) + '</span>';
    stack.appendChild(el);
    setTimeout(function () { el.remove(); }, 4200);
  }

  function openModal(opts) {
    const host = document.getElementById('modal-host');
    host.classList.remove('hidden');
    host.innerHTML = `
      <div class="modal-box ${opts.wide ? 'modal-lg' : ''}">
        <div class="modal-head">
          <h3 style="font-size:17px;">${esc(opts.title || '')}</h3>
          <button type="button" class="icon-btn" id="modal-close-x" aria-label="Tutup">✕</button>
        </div>
        <div id="modal-body">${opts.html || ''}</div>
      </div>
    `;
    const box = host.querySelector('.modal-box');
    const close = function () {
      host.classList.add('hidden');
      host.innerHTML = '';
      STATE.activeModalClose = null;
    };
    STATE.activeModalClose = close;
    host.querySelector('#modal-close-x').addEventListener('click', close);
    host.onclick = function (e) { if (e.target === host) close(); };
    if (typeof opts.onMount === 'function') opts.onMount(box, close);
    return close;
  }

  function closeModal() {
    if (STATE.activeModalClose) STATE.activeModalClose();
  }

  function openProofOverlay(namaFile, mime, base64) {
    const ov = document.getElementById('proof-overlay');
    const bytes = Uint8Array.from(atob(base64), function (c) { return c.charCodeAt(0); });
    const blobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const mediaHtml = mime === 'application/pdf'
      ? '<iframe src="' + blobUrl + '" style="width:90vw;max-width:860px;height:78vh;border:none;border-radius:12px;background:#fff;"></iframe>'
      : '<img src="' + blobUrl + '" alt="' + esc(namaFile) + '" style="max-width:90vw;max-height:78vh;border-radius:12px;">';

    ov.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;width:90vw;max-width:860px;margin-bottom:10px;color:#E8EEFF;">
        <strong>${esc(namaFile)}</strong>
        <div style="display:flex;gap:8px;">
          <a href="${blobUrl}" download="${esc(namaFile)}" class="btn btn-secondary btn-sm">⬇ Unduh</a>
          <button type="button" class="btn btn-danger btn-sm" id="proof-close-btn">✕ Tutup</button>
        </div>
      </div>
      ${mediaHtml}
    `;
    ov.classList.remove('hidden');
    ov.querySelector('#proof-close-btn').addEventListener('click', function () {
      URL.revokeObjectURL(blobUrl);
      ov.classList.add('hidden');
      ov.innerHTML = '';
    });
  }

  function statusPill(st) {
    const s = String(st || '');
    if (['AMAN', 'BERLAKU', 'DIARSIPKAN', 'DITERIMA', 'SELESAI', 'AKTIF', 'DISETUJUI', 'LUNAS', 'TERVERIFIKASI', 'SESUAI', 'TERKIRIM'].indexOf(s.toUpperCase()) !== -1) {
      return '<span class="pill pill-ok">' + esc(s) + '</span>';
    }
    if (['SEGERA', 'MENUNGGU_TTD', 'DIPINJAM', 'MENUNGGU', 'MENUNGGU VERIFIKASI', 'MENUNGGU_PERSETUJUAN', 'PINDAH_LOKASI'].indexOf(s.toUpperCase()) !== -1) {
      return '<span class="pill pill-warn">' + esc(s) + '</span>';
    }
    if (['TERLAMBAT', 'KEDALUWARSA', 'BATAL', 'DITARIK', 'GAGAL', 'DITOLAK', 'DIMUSNAHKAN', 'TIDAK_DITEMUKAN', 'NONAKTIF', 'DIHAPUS'].indexOf(s.toUpperCase()) !== -1) {
      return '<span class="pill pill-danger">' + esc(s) + '</span>';
    }
    if (s.toUpperCase() === 'RAHASIA') return '<span class="pill pill-violet">🔒 RAHASIA</span>';
    return '<span class="pill pill-cyan">' + esc(s) + '</span>';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('earsip_theme', theme);
    const icon = theme === 'light' ? '🌙' : '☀';
    ['btn-theme-landing', 'btn-theme-app'].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.textContent = icon;
    });
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  function applyBranding(cfg) {
    if (!cfg) return;
    document.querySelectorAll('[data-brand-name]').forEach(function (el) { el.textContent = cfg.appName || 'e-Arsip'; });
    document.querySelectorAll('[data-brand-tagline]').forEach(function (el) { el.textContent = cfg.tagline || 'Pusat Kendali Surat & Arsip'; });
  }

  function timeGreeting() {
    const h = new Date().getHours();
    if (h < 11) return 'Selamat Pagi';
    if (h < 15) return 'Selamat Siang';
    if (h < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  }

  global.AppUI = { toast: toast, openModal: openModal, closeModal: closeModal, openProofOverlay: openProofOverlay, statusPill: statusPill, esc: esc };

  // ========================================================================
  // 2. AUTHENTIKASI (AUT-01) & HASH VERIFIKASI PUBLIK
  // ========================================================================
  function openLoginModal() {
    if (!global.Api.isConfigured()) {
      openModal({
        title: 'Konfigurasi Backend Belum Diisi',
        html: `
          <p>Aplikasi frontend belum terhubung ke Google Apps Script.</p>
          <p class="muted">Silakan ikuti langkah di <strong>DEPLOY.md</strong> lalu isi <span class="mono">GAS_URL</span> pada file <span class="mono">frontend/js/config.js</span>.</p>
        `
      });
      return;
    }

    const cfg = STATE.config || {};
    openModal({
      title: 'Masuk ke Sistem e-Arsip',
      html: `
        <form id="login-form">
          <div class="field-group">
            <label class="field-label" for="lg-id">Email atau Username</label>
            <input id="lg-id" class="input" type="text" required autocomplete="username" placeholder="contoh: rina atau rina@perusahaan.co.id">
          </div>
          <div class="field-group">
            <label class="field-label" for="lg-pw">Sandi</label>
            <input id="lg-pw" class="input" type="password" required autocomplete="current-password" placeholder="Minimal 10 karakter">
          </div>
          <div id="lg-err" class="field-error hidden" style="margin-bottom:10px;"></div>
          <button type="submit" class="btn btn-primary" style="width:100%;" id="lg-btn">Masuk</button>
        </form>
        ${cfg.googleLoginEnabled ? '<div style="text-align:center;margin:14px 0;color:var(--text-muted);font-size:12px;">— atau —</div><div id="g-signin-slot" style="display:flex;justify-content:center;"></div>' : ''}
      `,
      onMount: function (box, close) {
        const form = box.querySelector('#login-form');
        const errEl = box.querySelector('#lg-err');
        const btn = box.querySelector('#lg-btn');

        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          errEl.classList.add('hidden');
          btn.disabled = true;
          btn.textContent = 'Memeriksa…';
          try {
            const data = await global.Api.call('auth.login', {
              identifier: box.querySelector('#lg-id').value.trim(),
              password: box.querySelector('#lg-pw').value
            });
            onAuthSuccess(data, close);
          } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Masuk';
          }
        });

        if (cfg.googleLoginEnabled && cfg.googleClientId && global.google && global.google.accounts) {
          global.google.accounts.id.initialize({
            client_id: cfg.googleClientId,
            callback: async function (resp) {
              try {
                const data = await global.Api.call('auth.loginGoogle', { idToken: resp.credential });
                onAuthSuccess(data, close);
              } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove('hidden');
              }
            }
          });
          global.google.accounts.id.renderButton(box.querySelector('#g-signin-slot'), { theme: 'filled_black', size: 'large', width: 320 });
        }
      }
    });
  }

  async function onAuthSuccess(data, close) {
    global.Api.setSession({ token: data.token, user: data.user });
    STATE.user = data.user;
    if (close) close();
    if (data.wajib_ganti_sandi) {
      openForceChangePasswordModal();
    } else {
      await enterWorkspace();
    }
  }

  function openForceChangePasswordModal(voluntary) {
    openModal({
      title: voluntary ? 'Ganti Sandi Akun' : 'Wajib Ganti Sandi Sementara',
      html: `
        <p class="muted" style="margin-top:0;">${voluntary ? 'Masukkan sandi lama dan sandi baru minimal 10 karakter.' : 'Demi keamanan akun Anda, ganti sandi sementara dari Super Admin sebelum mengakses aplikasi.'}</p>
        <form id="chg-pw-form">
          ${voluntary ? '<div class="field-group"><label class="field-label">Sandi Lama</label><input id="cp-old" type="password" class="input" required></div>' : ''}
          <div class="field-group"><label class="field-label">Sandi Baru (min. 10 karakter)</label><input id="cp-new" type="password" class="input" minlength="10" required></div>
          <div class="field-group"><label class="field-label">Konfirmasi Sandi Baru</label><input id="cp-conf" type="password" class="input" minlength="10" required></div>
          <div id="cp-err" class="field-error hidden" style="margin-bottom:10px;"></div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Sandi</button>
        </form>
      `,
      onMount: function (box, close) {
        box.querySelector('#chg-pw-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          const n1 = box.querySelector('#cp-new').value;
          const n2 = box.querySelector('#cp-conf').value;
          const errEl = box.querySelector('#cp-err');
          if (n1 !== n2) { errEl.textContent = 'Konfirmasi sandi tidak cocok.'; errEl.classList.remove('hidden'); return; }
          try {
            const res = await global.Api.call('auth.changePassword', {
              oldPassword: voluntary ? box.querySelector('#cp-old').value : '',
              newPassword: n1
            });
            global.Api.setSession({ token: res.token, user: res.user });
            STATE.user = res.user;
            close();
            toast('Sandi berhasil diperbarui.', 'ok');
            if (!voluntary) await enterWorkspace();
          } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
          }
        });
      }
    });
  }

  // ========================================================================
  // 3. SHELL WORKSPACE & MENU RBAC
  // ========================================================================
  const MENU_GROUPS = [
    {
      label: 'UTAMA',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: '🏠', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] },
        { id: 'radar', label: 'Radar Tenggat', icon: '⏰', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] }
      ]
    },
    {
      label: 'SURAT',
      items: [
        { id: 'surat-masuk', label: 'Surat Masuk', icon: '📥', badgeKey: 'belumDisposisi', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] },
        { id: 'surat-keluar', label: 'Surat Keluar', icon: '📤', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] },
        { id: 'ekspedisi', label: 'Ekspedisi & Resi', icon: '🚚', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] }
      ]
    },
    {
      label: 'PENGADAAN',
      items: [
        { id: 'paket', label: 'Paket Pengadaan', icon: '💼', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] },
        { id: 'kontrak', label: 'Kontrak & BA', icon: '📑', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] }
      ]
    },
    {
      label: 'ARSIP',
      items: [
        { id: 'arsip', label: 'Arsip Fisik', icon: '🗂️', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] },
        { id: 'legalitas', label: 'Legalitas', icon: '⚖️', roles: ['Super Admin', 'Admin', 'Staf', 'Keuangan', 'Pimpinan'] }
      ]
    },
    {
      label: 'SISTEM',
      items: [
        { id: 'laporan', label: 'Laporan & Rekap', icon: '📊', roles: ['Super Admin', 'Admin', 'Keuangan', 'Pimpinan'] },
        { id: 'log', label: 'Log Aktivitas', icon: '📜', roles: ['Super Admin', 'Admin'] },
        { id: 'pengaturan', label: 'Pengaturan', icon: '⚙️', roles: ['Super Admin'] }
      ]
    }
  ];

  function renderSidebar() {
    const nav = document.getElementById('sidebar-nav');
    const role = (STATE.user && STATE.user.peran) || 'Staf';
    const belumDisposisi = (STATE.boot && STATE.boot.belumDisposisi) || 0;

    nav.innerHTML = MENU_GROUPS.map(function (grp) {
      const visible = grp.items.filter(function (it) { return it.roles.indexOf(role) !== -1; });
      if (!visible.length) return '';
      const btns = visible.map(function (it) {
        const badge = it.badgeKey === 'belumDisposisi' && belumDisposisi > 0
          ? '<span class="nav-badge">' + belumDisposisi + '</span>' : '';
        return '<button type="button" class="nav-item ' + (STATE.route === it.id ? 'active' : '') + '" data-route="' + it.id + '"><span class="nav-item-left"><span>' + it.icon + '</span><span>' + it.label + '</span></span>' + badge + '</button>';
      }).join('');
      return '<div class="nav-section-title">' + grp.label + '</div>' + btns;
    }).join('');

    nav.querySelectorAll('[data-route]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        navigate(btn.getAttribute('data-route'));
        document.getElementById('sidebar').classList.remove('open');
      });
    });

    const canQuick = ['Super Admin', 'Admin', 'Staf'].indexOf(role) !== -1;
    document.getElementById('sidebar-quick-card').classList.toggle('hidden', !canQuick);
    document.getElementById('mnav-catat').style.visibility = canQuick ? 'visible' : 'hidden';
  }

  async function enterWorkspace() {
    document.getElementById('landing-view').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');

    document.getElementById('topbar-user-name').textContent = (STATE.user && STATE.user.nama) || 'Pengguna';
    const dEl = document.getElementById('topbar-date');
    dEl.textContent = new Date().toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    dEl.style.display = 'inline';

    renderSidebar();
    navigate(STATE.route || 'dashboard');

    try {
      const res = await global.Api.swr('dashboard.init', { days: STATE.trendDays }, function (fresh) {
        hydrateBoot(fresh);
        if (STATE.route === 'dashboard') renderDashboard();
      });
      hydrateBoot(res.data);
      if (STATE.route === 'dashboard') renderDashboard();
    } catch (e) {
      toast(e.message, 'danger');
    }

    global.Api.syncOfflineDrafts(function () {
      toast('Draf offline Catat Cepat berhasil disinkronkan!', 'ok');
    });

    global.Api.startAdaptivePolling(function () {
      global.Api.call('dashboard.init', { days: STATE.trendDays }).then(function (fresh) {
        hydrateBoot(fresh);
        if (STATE.route === 'dashboard') renderDashboard();
      }).catch(function () {});
    });
  }

  function hydrateBoot(boot) {
    if (!boot) return;
    STATE.boot = boot;
    if (boot.user) STATE.user = boot.user;
    if (boot.config) { STATE.config = boot.config; applyBranding(boot.config); }
    const bell = document.getElementById('bell-badge');
    const nc = boot.notifCount || 0;
    bell.textContent = nc;
    bell.classList.toggle('hidden', nc === 0);
    renderSidebar();

    global.Api.call('struk.list', {}).then(function (r) {
      global.StrukPrinter.pasang({ templates: r.items || [] });
    }).catch(function () {});
  }

  function navigate(route) {
    STATE.route = route;
    renderSidebar();
    document.querySelectorAll('.mobile-bottom-nav [data-route]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-route') === route);
    });
    const map = {
      dashboard: renderDashboard,
      radar: renderRadarTenggat,
      'surat-masuk': renderSuratMasuk,
      'surat-keluar': renderSuratKeluar,
      ekspedisi: renderEkspedisi,
      paket: renderPaket,
      kontrak: renderKontrak,
      arsip: renderArsip,
      legalitas: renderLegalitas,
      laporan: renderLaporan,
      log: renderLogAktivitas,
      pengaturan: renderPengaturan
    };
    (map[route] || renderDashboard)();
  }

  function renderSkeletonView(title) {
    document.getElementById('app-main').innerHTML = `
      <div class="panel-head"><h1 style="font-size:22px;">${esc(title)}</h1></div>
      <div class="glass-card panel"><div class="skeleton" style="width:45%;"></div><div class="skeleton" style="width:90%;"></div><div class="skeleton" style="width:72%;"></div></div>
    `;
  }

  // ========================================================================
  // 4. DASHBOARD OPERASIONAL (7.4) + GRAFIK SVG
  // ========================================================================
  function sparkSvg(arr, color) {
    const nums = (arr && arr.length) ? arr : [2, 3, 2, 5, 4, 6, 5];
    const max = Math.max.apply(null, nums.concat([1]));
    const pts = nums.map(function (v, i) {
      const x = (i / Math.max(1, nums.length - 1)) * 180;
      const y = 30 - (v / max) * 24;
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="sparkline" viewBox="0 0 180 34" preserveAspectRatio="none"><polyline fill="none" stroke="' + color + '" stroke-width="2.2" points="' + pts + '"/></svg>';
  }

  function buildLineChartSvg(tren) {
    if (!tren || !tren.labels || !tren.labels.length) return '<div class="muted">Belum ada data aktivitas.</div>';
    const w = 520, h = 190, pad = 26;
    const all = tren.masuk.concat(tren.keluar, tren.arsip, [1]);
    const max = Math.max.apply(null, all);
    function pathFor(arr) {
      return arr.map(function (v, i) {
        const x = pad + (i / Math.max(1, arr.length - 1)) * (w - pad * 2);
        const y = h - pad - (v / max) * (h - pad * 2);
        return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
      }).join(' ');
    }
    return `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="190" aria-label="Grafik Tren Aktivitas Surat">
        <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="rgba(143,163,209,0.28)"/>
        <path d="${pathFor(tren.masuk)}" fill="none" stroke="#19D3FF" stroke-width="2.5"/>
        <path d="${pathFor(tren.keluar)}" fill="none" stroke="#8B5CF6" stroke-width="2.5"/>
        <path d="${pathFor(tren.arsip)}" fill="none" stroke="#22C55E" stroke-width="2.5"/>
      </svg>
    `;
  }

  function buildDonutSvg(pos) {
    const entries = [
      { label: 'Arsip', val: pos.ARSIP || 0, color: '#19D3FF' },
      { label: 'Pemegang', val: pos.PEMEGANG || 0, color: '#3B82F6' },
      { label: 'Dalam Pengiriman', val: pos.DALAM_PENGIRIMAN || 0, color: '#8B5CF6' },
      { label: 'Di Klien', val: pos.DI_KLIEN || 0, color: '#22C55E' },
      { label: 'Dipinjam', val: pos.DIPINJAM || 0, color: '#F59E0B' }
    ];
    const total = entries.reduce(function (a, b) { return a + b.val; }, 0);
    const circ = 2 * Math.PI * 52;
    let offset = 0;
    const arcs = total === 0
      ? '<circle cx="70" cy="70" r="52" fill="none" stroke="rgba(143,163,209,0.25)" stroke-width="18"/>'
      : entries.map(function (e) {
          const len = (e.val / total) * circ;
          const seg = '<circle cx="70" cy="70" r="52" fill="none" stroke="' + e.color + '" stroke-width="18" stroke-dasharray="' + len.toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-dashoffset="-' + offset.toFixed(1) + '" transform="rotate(-90 70 70)"/>';
          offset += len;
          return seg;
        }).join('');

    const legend = entries.map(function (e) {
      const pct = total ? Math.round((e.val / total) * 100) : 0;
      return '<div style="display:flex;justify-content:space-between;font-size:12px;"><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + e.color + ';margin-right:6px;"></span>' + e.label + '</span><strong>' + e.val + ' (' + pct + '%)</strong></div>';
    }).join('');

    return `
      <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
        <svg width="140" height="140" viewBox="0 0 140 140">
          ${arcs}
          <text x="70" y="68" text-anchor="middle" fill="currentColor" font-size="22" font-weight="700" font-family="Poppins">${total}</text>
          <text x="70" y="84" text-anchor="middle" fill="#8FA3D1" font-size="10">Dokumen</text>
        </svg>
        <div style="flex:1;min-width:150px;display:flex;flex-direction:column;gap:6px;">${legend}</div>
      </div>
    `;
  }

  function renderDashboard() {
    const main = document.getElementById('app-main');
    const b = STATE.boot;
    if (!b) { renderSkeletonView('Dashboard'); return; }

    const u = STATE.user || {};
    const k = b.kpi || {};
    const kelColor = (k.kelengkapanPaket || 0) >= 95 ? 'var(--ok)' : ((k.kelengkapanPaket || 0) >= 80 ? 'var(--warn)' : 'var(--danger)');

    main.innerHTML = `
      <section class="glass-card dash-greeting">
        <div>
          <h1 style="font-size:24px;">${timeGreeting()}, ${esc((u.sapaan ? u.sapaan + ' ' : '') + (u.nama || ''))}!</h1>
          <p class="muted" style="margin:4px 0 0;">${k.tenggat7Hari || 0} tenggat minggu ini · ${k.pinjamTerlambat || 0} pinjaman perlu dikembalikan · ${b.belumDisposisi || 0} surat menunggu disposisi</p>
        </div>
        <div style="text-align:right;">
          <div style="font-style:italic;color:var(--accent-cyan);font-size:13px;">“Kertas tetap dokumen resmi; sistem otaknya”</div>
        </div>
      </section>

      <section class="kpi-grid">
        <div class="glass-card hoverable kpi-card">
          <div class="kpi-top"><div><div class="muted" style="font-size:12px;">Total Dokumen Terarsip</div><div class="kpi-num">${k.totalArsip || 0}</div></div><span class="icon-well" style="width:40px;height:40px;">🗂️</span></div>
          ${sparkSvg(b.tren && b.tren.arsip.slice(-7), '#19D3FF')}
        </div>
        <div class="glass-card hoverable kpi-card" style="${k.terlambat > 0 ? 'border-color:var(--danger);' : ''}">
          <div class="kpi-top"><div><div class="muted" style="font-size:12px;">Tenggat 7 Hari Ke Depan</div><div class="kpi-num" style="color:${k.terlambat > 0 ? 'var(--danger)' : 'inherit'};">${k.tenggat7Hari || 0}</div></div><span class="icon-well" style="width:40px;height:40px;">🎯</span></div>
          <div style="font-size:12px;color:${k.terlambat > 0 ? 'var(--danger)' : 'var(--text-muted)'};">${k.terlambat || 0} terlambat</div>
        </div>
        <div class="glass-card hoverable kpi-card">
          <div class="kpi-top"><div><div class="muted" style="font-size:12px;">Kelengkapan Berkas Paket</div><div class="kpi-num" style="color:${kelColor};">${k.kelengkapanPaket ?? 100}%</div></div><span class="icon-well" style="width:40px;height:40px;">✅</span></div>
          <div class="muted" style="font-size:12px;">Target perusahaan ≥ 95%</div>
        </div>
        <div class="glass-card hoverable kpi-card">
          <div class="kpi-top"><div><div class="muted" style="font-size:12px;">Sedang Dipinjam / Terlambat</div><div class="kpi-num">${k.sedangDipinjam || 0} <span style="font-size:14px;color:var(--danger);">(${k.pinjamTerlambat || 0})</span></div></div><span class="icon-well" style="width:40px;height:40px;">🔄</span></div>
          ${sparkSvg(b.tren && b.tren.keluar.slice(-7), '#8B5CF6')}
        </div>
      </section>

      <section class="charts-grid">
        <div class="glass-card panel">
          <div class="panel-head">
            <h3 style="font-size:16px;">Tren Aktivitas Surat</h3>
            <div style="display:flex;gap:6px;">
              ${[7, 30, 90].map(function (d) {
                return '<button type="button" class="tab-btn ' + (STATE.trendDays === d ? 'active' : '') + '" data-trend="' + d + '">' + d + 'H</button>';
              }).join('')}
            </div>
          </div>
          <div style="display:flex;gap:14px;font-size:12px;" class="muted">
            <span><strong style="color:#19D3FF;">●</strong> Surat Masuk</span>
            <span><strong style="color:#8B5CF6;">●</strong> Surat Keluar</span>
            <span><strong style="color:#22C55E;">●</strong> Diarsipkan</span>
          </div>
          ${buildLineChartSvg(b.tren)}
        </div>
        <div class="glass-card panel">
          <div class="panel-head"><h3 style="font-size:16px;">Posisi Dokumen Asli</h3></div>
          ${buildDonutSvg(b.posisiDonat || {})}
        </div>
      </section>

      <section class="bottom-grid">
        <div class="glass-card panel">
          <div class="panel-head">
            <h3 style="font-size:16px;">Pergerakan Dokumen Terbaru</h3>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-go-arsip">Lihat Semua →</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${(b.recentMoves || []).length ? b.recentMoves.map(function (m) {
              return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(30,107,255,0.16);"><div><div style="font-weight:600;font-size:13px;">' + esc(m.dari_posisi) + ' → ' + esc(m.ke_posisi) + ' (' + esc(m.ke_pemegang) + ')</div><div class="muted" style="font-size:11.5px;">Oleh ' + esc(m.nama_oleh) + ' · ' + esc(String(m.waktu).slice(0, 16).replace('T', ' ')) + '</div></div>' + statusPill(m.ke_posisi) + '</div>';
            }).join('') : '<div class="muted">Belum ada pergerakan dokumen.</div>'}
          </div>
        </div>

        <div class="glass-card panel">
          <div class="panel-head">
            <h3 style="font-size:16px;">Radar Tenggat</h3>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-go-radar">Lihat Semua →</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Dokumen / Tugas</th><th>Sumber</th><th>Sisa</th><th>Status</th></tr></thead>
              <tbody>
                ${(b.radarTop || []).length ? b.radarTop.map(function (r) {
                  return '<tr><td><strong>' + esc(r.nama) + '</strong><div class="muted" style="font-size:11px;">' + esc(r.tenggat) + '</div></td><td>' + esc(r.sumber) + '</td><td><span class="day-circle day-' + r.warna + '">' + r.sisa_hari + 'h</span></td><td>' + statusPill(r.status) + '</td></tr>';
                }).join('') : '<tr><td colspan="4" class="muted">Tidak ada tenggat mendesak.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;

    main.querySelectorAll('[data-trend]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        STATE.trendDays = Number(btn.getAttribute('data-trend'));
        const fresh = await global.Api.call('dashboard.init', { days: STATE.trendDays });
        hydrateBoot(fresh);
        renderDashboard();
      });
    });
    main.querySelector('#dash-go-arsip').addEventListener('click', function () { navigate('arsip'); });
    main.querySelector('#dash-go-radar').addEventListener('click', function () { navigate('radar'); });
  }

  // ========================================================================
  // 5. SURAT MASUK + CATAT CEPAT OFFLINE + DISPOSISI + LAMPIRAN (SMK-01/02)
  // ========================================================================
  function renderSuratMasuk() {
    renderSkeletonView('Surat Masuk');
    global.Api.swr('suratMasuk.list', {}, draw).then(function (r) { draw(r.data); });

    function draw(data) {
      if (STATE.route !== 'surat-masuk') return;
      const items = (data && data.items) || [];
      const role = STATE.user.peran;
      const canCatat = ['Super Admin', 'Admin', 'Staf'].indexOf(role) !== -1;
      const canAdmin = ['Super Admin', 'Admin'].indexOf(role) !== -1;
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head">
          <div><h1 style="font-size:22px;">Surat Masuk</h1><div class="muted" style="font-size:12.5px;">Agenda otomatis SM-YYYY-XXXX · Bukti foto/PDF Drive privat</div></div>
          ${canCatat ? '<button type="button" class="btn btn-primary" id="sm-btn-catat">+ Catat Cepat</button>' : ''}
        </div>
        <div class="glass-card panel">
          <div class="filter-bar">
            <input type="search" id="sm-q" class="input" placeholder="Cari agenda, asal, perihal…">
            <select id="sm-st" class="input" style="max-width:190px;">
              <option value="">Semua Status</option>
              <option>DICATAT</option><option>DIDISPOSISI</option><option>DITINDAKLANJUTI</option><option>SELESAI</option><option>DIARSIPKAN</option>
            </select>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>No. Agenda</th><th>Tgl Terima</th><th>Asal</th><th>Perihal</th><th>Sifat</th><th>Bukti</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody id="sm-tbody"></tbody>
            </table>
          </div>
        </div>
      `;

      function fillRows() {
        const q = main.querySelector('#sm-q').value.toLowerCase();
        const st = main.querySelector('#sm-st').value;
        const filtered = items.filter(function (x) {
          if (st && x.status !== st) return false;
          if (!q) return true;
          return [x.nomor_agenda, x.asal, x.perihal].join(' ').toLowerCase().indexOf(q) !== -1;
        });
        main.querySelector('#sm-tbody').innerHTML = filtered.length ? filtered.map(function (r) {
          return `<tr>
            <td class="mono text-cyan">${esc(r.nomor_agenda)}</td>
            <td>${esc(String(r.tanggal_terima || '').slice(0, 10))}</td>
            <td>${esc(r.asal)}</td>
            <td><strong>${esc(r.perihal)}</strong>${r.disposisi_ke_nama ? '<div class="muted" style="font-size:11px;">Disposisi: ' + esc(r.disposisi_ke_nama) + '</div>' : ''}</td>
            <td>${statusPill(r.sifat)}</td>
            <td>${r.jumlah_bukti > 0 ? '<span class="pill pill-ok">Bukti Ada (' + r.jumlah_bukti + ')</span>' : '<span class="pill pill-warn">Belum Ada</span>'}</td>
            <td>${statusPill(r.status)}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" data-sm-bukti="${r.id}">📎 Bukti</button>
                ${canAdmin ? '<button type="button" class="btn btn-secondary btn-sm" data-sm-disp="' + r.id + '">📋 Disposisi</button>' : ''}
              </div>
            </td>
          </tr>`;
        }).join('') : '<tr><td colspan="8" class="muted">Belum ada surat masuk.</td></tr>';

        main.querySelectorAll('[data-sm-bukti]').forEach(function (b) {
          b.addEventListener('click', function () {
            const it = items.find(function (x) { return x.id === b.getAttribute('data-sm-bukti'); });
            openLampiranModal('SURAT_MASUK', it, function () { renderSuratMasuk(); });
          });
        });
        main.querySelectorAll('[data-sm-disp]').forEach(function (b) {
          b.addEventListener('click', function () {
            const it = items.find(function (x) { return x.id === b.getAttribute('data-sm-disp'); });
            openDisposisiModal(it);
          });
        });
      }

      fillRows();
      main.querySelector('#sm-q').addEventListener('input', fillRows);
      main.querySelector('#sm-st').addEventListener('change', fillRows);
      if (canCatat) main.querySelector('#sm-btn-catat').addEventListener('click', openCatatCepatModal);
    }
  }

  function openCatatCepatModal() {
    const canAdmin = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
    const pakets = (STATE.boot && STATE.boot.paketRingkas) || [];
    const preparedFiles = [];

    openModal({
      title: 'Catat Cepat Surat Masuk',
      html: `
        <div class="pill pill-cyan" style="margin-bottom:12px;">📶 Draf & foto tersimpan di IndexedDB bila sinyal putus</div>
        <form id="cc-form">
          <div class="field-group"><label class="field-label">Asal / Pengirim Surat *</label><input id="cc-asal" class="input" required placeholder="Contoh: Pokja Pemilihan / PT Mitra"></div>
          <div class="field-group"><label class="field-label">Perihal / Tentang *</label><input id="cc-perihal" class="input" required placeholder="Contoh: Undangan Klarifikasi Teknis"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="field-group"><label class="field-label">No. Surat Asal</label><input id="cc-noasal" class="input" placeholder="Opsional"></div>
            <div class="field-group"><label class="field-label">Tenggat (Masuk Radar)</label><input id="cc-tenggat" type="date" class="input"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="field-group">
              <label class="field-label">Sifat Surat</label>
              <select id="cc-sifat" class="input">
                <option value="BIASA">BIASA</option>
                <option value="PENTING">PENTING</option>
                ${canAdmin ? '<option value="RAHASIA">RAHASIA</option>' : ''}
              </select>
            </div>
            <div class="field-group">
              <label class="field-label">Paket Terkait</label>
              <select id="cc-paket" class="input">
                <option value="">(Tidak tertaut paket)</option>
                ${pakets.map(function (pk) { return '<option value="' + esc(pk.id) + '">' + esc(pk.kode + ' — ' + pk.nama) + '</option>'; }).join('')}
              </select>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">Bukti Foto / PDF (Maks 5 berkas × 5 MB)</label>
            <input id="cc-files" type="file" multiple accept="image/jpeg,image/png,application/pdf" class="input">
            <div id="cc-file-list" class="muted" style="font-size:12px;"></div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;" id="cc-submit">Simpan Surat Masuk</button>
        </form>
      `,
      onMount: function (box, close) {
        box.querySelector('#cc-files').addEventListener('change', async function (e) {
          preparedFiles.length = 0;
          const files = Array.from(e.target.files || []).slice(0, 5);
          const listEl = box.querySelector('#cc-file-list');
          listEl.textContent = 'Mengompres foto…';
          try {
            for (let i = 0; i < files.length; i++) {
              preparedFiles.push(await global.QrBarcode.compressImageIfNeeded(files[i]));
            }
            listEl.textContent = preparedFiles.length + ' berkas siap diunggah: ' + preparedFiles.map(function (f) { return f.nama_file; }).join(', ');
          } catch (err) {
            listEl.textContent = 'Galat: ' + err.message;
          }
        });

        box.querySelector('#cc-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          const reqId = global.Api.uuid();
          const payload = {
            asal: box.querySelector('#cc-asal').value.trim(),
            perihal: box.querySelector('#cc-perihal').value.trim(),
            nomor_surat_asal: box.querySelector('#cc-noasal').value.trim(),
            tenggat: box.querySelector('#cc-tenggat').value,
            sifat: box.querySelector('#cc-sifat').value,
            id_paket: box.querySelector('#cc-paket').value,
            tanggal_terima: getLocalDateIso_()
          };
          const btn = box.querySelector('#cc-submit');
          btn.disabled = true;
          btn.textContent = 'Menyimpan…';

          if (!navigator.onLine) {
            await global.Api.saveOfflineDraft({ reqId: reqId, payload: payload, files: preparedFiles });
            close();
            toast('Offline: Draf disimpan di IndexedDB dan akan dikirim saat online.', 'warn');
            return;
          }

          try {
            const res = await global.Api.call('suratMasuk.catat', payload, { reqId: reqId });
            const suratId = res && res.item && res.item.id;
            for (let i = 0; i < preparedFiles.length; i++) {
              await global.Api.call('lampiran.upload', Object.assign({ sumber_tipe: 'SURAT_MASUK', sumber_id: suratId }, preparedFiles[i]), { reqId: reqId + '_f' + i });
            }
            clearSwrCacheSafe_();
            close();
            toast('Surat masuk dicatat: ' + res.item.nomor_agenda, 'ok');
            if (STATE.route === 'surat-masuk') renderSuratMasuk();
          } catch (err) {
            await global.Api.saveOfflineDraft({ reqId: reqId, payload: payload, files: preparedFiles });
            toast('Koneksi terganggu (' + err.message + '). Draf disimpan di IndexedDB.', 'warn');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Simpan Surat Masuk';
          }
        });
      }
    });
  }

  function openDisposisiModal(sm) {
    const pegawai = (STATE.boot && STATE.boot.pegawaiRingkas) || [];
    openModal({
      title: 'Disposisi — ' + sm.nomor_agenda,
      html: `
        <form id="disp-form">
          <div class="field-group">
            <label class="field-label">Diteruskan Kepada</label>
            <select id="dp-user" class="input">
              ${pegawai.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.nama + ' (' + p.peran + ')') + '</option>'; }).join('')}
            </select>
          </div>
          <div class="field-group"><label class="field-label">Instruksi Disposisi *</label><textarea id="dp-isi" class="input" required>${esc(sm.disposisi || '')}</textarea></div>
          <div class="field-group"><label class="field-label">Tenggat Tindak Lanjut</label><input id="dp-tenggat" type="date" class="input" value="${esc(String(sm.tenggat || '').slice(0, 10))}"></div>
          <label style="display:flex;align-items:center;gap:8px;margin-bottom:14px;"><input id="dp-notif" type="checkbox" checked> Kirim notifikasi email/WA</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary">Simpan Disposisi</button>
            <button type="button" class="btn btn-secondary" id="dp-print-a5">🖨 Cetak Lembar A5</button>
            <button type="button" class="btn btn-secondary" id="dp-print-th">🧾 Cetak Thermal</button>
          </div>
        </form>
      `,
      onMount: function (box, close) {
        box.querySelector('#disp-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          await global.Api.call('suratMasuk.disposisi', {
            id: sm.id,
            disposisi_ke_id: box.querySelector('#dp-user').value,
            disposisi: box.querySelector('#dp-isi').value.trim(),
            tenggat: box.querySelector('#dp-tenggat').value,
            kirimNotif: box.querySelector('#dp-notif').checked
          });
          clearSwrCacheSafe_();
          close();
          toast('Disposisi disimpan.', 'ok');
          renderSuratMasuk();
        });
        box.querySelector('#dp-print-a5').addEventListener('click', function () {
          global.StrukUI.printOfficialHtml('LEMBAR DISPOSISI (A5) — ' + sm.nomor_agenda, `
            <table class="print-table">
              <tr><th>No. Agenda</th><td>${esc(sm.nomor_agenda)}</td><th>Tgl Terima</th><td>${esc(sm.tanggal_terima)}</td></tr>
              <tr><th>Asal Surat</th><td colspan="3">${esc(sm.asal)}</td></tr>
              <tr><th>Perihal</th><td colspan="3">${esc(sm.perihal)}</td></tr>
              <tr><th>Diteruskan Ke</th><td>${esc(box.querySelector('#dp-user').selectedOptions[0].text)}</td><th>Tenggat</th><td>${esc(box.querySelector('#dp-tenggat').value)}</td></tr>
              <tr><th>Instruksi</th><td colspan="3" style="height:80px;">${esc(box.querySelector('#dp-isi').value)}</td></tr>
            </table>
          `, STATE.boot && STATE.boot.settings);
        });
        box.querySelector('#dp-print-th').addEventListener('click', function () {
          global.StrukUI.pratinjau({
            kode: 'DISPOSISI_THERMAL',
            data: {
              PERUSAHAAN_NAMA: (STATE.boot && STATE.boot.config && STATE.boot.config.companyName) || 'Perusahaan',
              NOMOR_AGENDA: sm.nomor_agenda,
              TANGGAL: sm.tanggal_terima,
              ASAL: sm.asal,
              PERIHAL: sm.perihal,
              SIFAT: sm.sifat,
              TUJUAN_STAF: box.querySelector('#dp-user').selectedOptions[0].text,
              TENGGAT: box.querySelector('#dp-tenggat').value || '-',
              DISPOSISI: box.querySelector('#dp-isi').value
            }
          });
        });
      }
    });
  }

  // Lampiran Modal (LMP-01) untuk Surat Masuk & Surat Keluar
  async function openLampiranModal(sumberTipe, suratObj, onDone) {
    const canUpload = ['Super Admin', 'Admin', 'Staf'].indexOf(STATE.user.peran) !== -1;
    const canTarik = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
    const nomor = suratObj.nomor || suratObj.nomor_agenda;
    const res = await global.Api.call('lampiran.list', { sumber_tipe: sumberTipe, sumber_id: suratObj.id });

    openModal({
      title: 'Bukti Surat — ' + nomor,
      html: `
        ${res.masked ? '<div class="pill pill-violet">🔒 Surat RAHASIA: lampiran disamarkan oleh server.</div>' : ''}
        <div id="lmp-items" style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
          ${(res.items || []).length ? res.items.map(function (a) {
            return '<div class="glass-card" style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;"><div><strong>' + esc(a.nama_file) + '</strong><div class="muted" style="font-size:11px;">' + Math.round((a.ukuran || 0) / 1024) + ' KB · ' + esc(a.pengunggah_nama) + ' ' + (a.status === 'DITARIK' ? '<span class="pill pill-danger">DITARIK: ' + esc(a.alasan_tarik) + '</span>' : '') + '</div></div><div style="display:flex;gap:6px;">' + (a.status === 'AKTIF' ? '<button type="button" class="btn btn-secondary btn-sm" data-lmp-view="' + a.id + '">👁 Lihat</button>' + (canTarik ? '<button type="button" class="btn btn-danger btn-sm" data-lmp-tarik="' + a.id + '">Tarik</button>' : '') : '') + '</div></div>';
          }).join('') : '<div class="muted">Belum ada bukti yang diunggah.</div>'}
        </div>
        ${canUpload && !res.masked ? `
          <div class="field-group">
            <label class="field-label">Unggah Bukti Baru (JPG/PNG/PDF, maks 5 MB, maks 5 berkas)</label>
            <input id="lmp-file" type="file" multiple accept="image/jpeg,image/png,application/pdf" class="input">
          </div>
          <button type="button" class="btn btn-primary" id="lmp-up-btn">Unggah Sekarang</button>
        ` : ''}
      `,
      onMount: function (box, close) {
        box.querySelectorAll('[data-lmp-view]').forEach(function (b) {
          b.addEventListener('click', async function () {
            try {
              const fileRes = await global.Api.call('lampiran.download', { id: b.getAttribute('data-lmp-view') });
              openProofOverlay(fileRes.nama_file, fileRes.mime_type, fileRes.base64);
            } catch (err) { toast(err.message, 'danger'); }
          });
        });
        box.querySelectorAll('[data-lmp-tarik]').forEach(function (b) {
          b.addEventListener('click', async function () {
            const alasan = prompt('Masukkan alasan penarikan bukti:');
            if (!alasan || alasan.trim().length < 5) return toast('Alasan minimal 5 karakter.', 'warn');
            await global.Api.call('lampiran.tarik', { id: b.getAttribute('data-lmp-tarik'), alasan: alasan.trim() });
            clearSwrCacheSafe_();
            toast('Lampiran ditandai DITARIK.', 'ok');
            close();
            if (onDone) onDone();
          });
        });
        const upBtn = box.querySelector('#lmp-up-btn');
        if (upBtn) {
          upBtn.addEventListener('click', async function () {
            const files = Array.from(box.querySelector('#lmp-file').files || []);
            if (!files.length) return toast('Pilih berkas terlebih dahulu.', 'warn');
            upBtn.disabled = true;
            upBtn.textContent = 'Mengunggah…';
            try {
              for (let i = 0; i < files.length; i++) {
                const compressed = await global.QrBarcode.compressImageIfNeeded(files[i]);
                await global.Api.call('lampiran.upload', Object.assign({ sumber_tipe: sumberTipe, sumber_id: suratObj.id }, compressed));
              }
              clearSwrCacheSafe_();
              toast('Bukti berhasil diunggah ke Drive privat.', 'ok');
              close();
              if (onDone) onDone();
            } catch (err) {
              toast(err.message, 'danger');
            } finally {
              upBtn.disabled = false;
              upBtn.textContent = 'Unggah Sekarang';
            }
          });
        }
      }
    });
  }

  // ========================================================================
  // 6. SURAT KELUAR + PESAN NOMOR + SALIN NOMOR & SALIN BARCODE + DOC ENGINE
  // ========================================================================
  function renderSuratKeluar() {
    renderSkeletonView('Surat Keluar & Template');
    global.Api.swr('suratKeluar.list', {}, draw).then(function (r) {
      if (r && r.data) draw(r.data);
    });
    global.Api.call('suratKeluar.list', {}).then(function (fresh) {
      draw(fresh);
    }).catch(function () {});

    function draw(data) {
      if (STATE.route !== 'surat-keluar') return;
      const rawItems = (data && data.items) || [];
      const items = rawItems.slice().reverse();
      const role = STATE.user.peran;
      const canPesan = ['Super Admin', 'Admin', 'Staf'].indexOf(role) !== -1;
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head">
          <div><h1 style="font-size:22px;">Surat Keluar & Mesin Dokumen</h1><div class="muted" style="font-size:12.5px;">Pesan nomor anti-ganda · Salin Nomor & Salin Barcode QR · Template Doc Engine</div></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${canPesan ? '<button type="button" class="btn btn-primary" id="sk-btn-pesan">+ Pesan Nomor</button><button type="button" class="btn btn-secondary" id="sk-btn-susulan">Catat Susulan</button>' : ''}
            <button type="button" class="btn btn-secondary" id="sk-btn-docengine">📄 Template Doc Engine</button>
          </div>
        </div>
        <div class="glass-card panel">
          <div class="filter-bar">
            <input type="search" id="sk-q" class="input" placeholder="Cari nomor, tujuan, perihal…">
            <select id="sk-st" class="input" style="max-width:190px;">
              <option value="">Semua Status</option>
              <option>NOMOR_DIPESAN</option><option>DISUSUN</option><option>MENUNGGU_TTD</option><option>DITANDATANGANI</option><option>DIKIRIM</option><option>DITERIMA</option><option>DIARSIPKAN</option><option>BATAL</option>
            </select>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Nomor Surat</th><th>Jenis</th><th>Tujuan</th><th>Perihal</th><th>Status</th><th>Bukti</th><th>Aksi</th></tr></thead>
              <tbody id="sk-tbody"></tbody>
            </table>
          </div>
        </div>
      `;

      function fill() {
        const q = main.querySelector('#sk-q').value.toLowerCase();
        const st = main.querySelector('#sk-st').value;
        const rows = items.filter(function (r) {
          if (st && r.status !== st) return false;
          if (!q) return true;
          return [r.nomor, r.tujuan, r.perihal, r.kode_jenis].join(' ').toLowerCase().indexOf(q) !== -1;
        });
        main.querySelector('#sk-tbody').innerHTML = rows.length ? rows.map(function (r) {
          const locked = r.perihal_terkunci === true || String(r.perihal_terkunci).toUpperCase() === 'TRUE';
          return `<tr>
            <td class="mono text-cyan"><strong>${esc(r.nomor)}</strong><div class="muted" style="font-size:11px;">${esc(String(r.tanggal || '').slice(0, 10))}</div></td>
            <td><span class="pill pill-muted">${esc(r.kode_jenis)}</span></td>
            <td>${esc(r.tujuan || '-')}</td>
            <td>${locked ? '🔒 ' : ''}${esc(r.perihal)}</td>
            <td>${statusPill(r.status)}</td>
            <td>${r.jumlah_bukti > 0 ? '<span class="pill pill-ok">Ada (' + r.jumlah_bukti + ')</span>' : '<span class="pill pill-warn">Belum Ada</span>'}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" data-sk-qr="${r.id}">QR & Salin</button>
                <button type="button" class="btn btn-secondary btn-sm" data-sk-bukti="${r.id}">📎 Bukti</button>
              </div>
            </td>
          </tr>`;
        }).join('') : '<tr><td colspan="7" class="muted">Belum ada surat keluar.</td></tr>';

        main.querySelectorAll('[data-sk-qr]').forEach(function (b) {
          b.addEventListener('click', function () {
            const it = items.find(function (x) { return x.id === b.getAttribute('data-sk-qr'); });
            openSuratKeluarDetailModal(it);
          });
        });
        main.querySelectorAll('[data-sk-bukti]').forEach(function (b) {
          b.addEventListener('click', function () {
            const it = items.find(function (x) { return x.id === b.getAttribute('data-sk-bukti'); });
            openLampiranModal('SURAT_KELUAR', it, function () { renderSuratKeluar(); });
          });
        });
      }

      fill();
      main.querySelector('#sk-q').addEventListener('input', fill);
      main.querySelector('#sk-st').addEventListener('change', fill);
      if (canPesan) {
        main.querySelector('#sk-btn-pesan').addEventListener('click', function () { openPesanNomorModal(false); });
        main.querySelector('#sk-btn-susulan').addEventListener('click', function () { openPesanNomorModal(true); });
      }
      main.querySelector('#sk-btn-docengine').addEventListener('click', openDocEngineModal);
    }
  }

  function openPesanNomorModal(isSusulan) {
    const jenisList = ((STATE.boot && STATE.boot.jenisSurat) || []).filter(function (j) { return String(j.aktif).toUpperCase() !== 'FALSE'; });
    const pakets = (STATE.boot && STATE.boot.paketRingkas) || [];
    const canAdmin = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;

    openModal({
      title: isSusulan ? 'Catat Surat Keluar Susulan' : 'Pesan Nomor Surat Keluar',
      html: `
        <form id="pn-form">
          ${isSusulan ? '<div class="field-group"><label class="field-label">Nomor Surat Manual *</label><input id="pn-nomor" class="input" required placeholder="Contoh: 012/SPN/CV-ABC/XI/2026"></div>' : ''}
          <div class="field-group">
            <label class="field-label">Jenis Surat *</label>
            <select id="pn-jenis" class="input" required>
              ${jenisList.map(function (j) { return '<option value="' + esc(j.kode) + '" data-modul="' + esc(j.modul) + '">' + esc(j.kode + ' (' + j.nama + ')') + '</option>'; }).join('')}
            </select>
            <div id="pn-modul-note" class="muted" style="font-size:11.5px;"></div>
          </div>
          <div class="field-group"><label class="field-label">Perihal / Tentang Surat *</label><input id="pn-perihal" class="input" required maxlength="150" placeholder="Maks. 150 karakter untuk teks QR"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="field-group"><label class="field-label">Tujuan / Mitra</label><input id="pn-tujuan" class="input" placeholder="Instansi / Klien / Pemasok"></div>
            <div class="field-group">
              <label class="field-label">Sifat</label>
              <select id="pn-sifat" class="input"><option>BIASA</option><option>PENTING</option>${canAdmin ? '<option>RAHASIA</option>' : ''}</select>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">Paket Pengadaan Terkait</label>
            <select id="pn-paket" class="input">
              <option value="">(Tidak tertaut paket)</option>
              ${pakets.map(function (pk) { return '<option value="' + esc(pk.id) + '">' + esc(pk.kode + ' — ' + pk.nama) + '</option>'; }).join('')}
            </select>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;" id="pn-submit">${isSusulan ? 'Simpan Surat Susulan' : 'Pesan Nomor Sekarang'}</button>
        </form>
      `,
      onMount: function (box, close) {
        const sel = box.querySelector('#pn-jenis');
        const note = box.querySelector('#pn-modul-note');
        function updNote() {
          const mod = sel.selectedOptions[0] ? sel.selectedOptions[0].getAttribute('data-modul') : '';
          note.textContent = mod && mod !== 'Surat Keluar' ? 'Otomatis tertaut ke halaman Kontrak & Berita Acara (' + mod + ').' : '';
        }
        sel.addEventListener('change', updNote);
        updNote();

        box.querySelector('#pn-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          const btn = box.querySelector('#pn-submit');
          btn.disabled = true;
          btn.textContent = 'Mengunci & menomori…';
          try {
            const payload = {
              kode_jenis: sel.value,
              perihal: box.querySelector('#pn-perihal').value.trim(),
              tujuan: box.querySelector('#pn-tujuan').value.trim(),
              sifat: box.querySelector('#pn-sifat').value,
              id_paket: box.querySelector('#pn-paket').value,
              tanggal: getLocalDateIso_()
            };
            if (isSusulan) payload.nomor = box.querySelector('#pn-nomor').value.trim();
            const res = await global.Api.call(isSusulan ? 'suratKeluar.catatSusulan' : 'suratKeluar.pesanNomor', payload);
            clearSwrCacheSafe_();
            close();
            toast('Nomor diterbitkan: ' + res.item.nomor, 'ok');
            if (STATE.route === 'surat-keluar') renderSuratKeluar();
            openSuratKeluarDetailModal(res.item);
          } catch (err) {
            toast(err.message, 'danger');
          } finally {
            btn.disabled = false;
          }
        });
      }
    });
  }

  // Modal Detail Surat Keluar: Salin Nomor + Salin Barcode PNG + Unduh PNG + Status + Batal
  function openSuratKeluarDetailModal(sk) {
    const canEdit = ['Super Admin', 'Admin', 'Staf'].indexOf(STATE.user.peran) !== -1;
    const locked = sk.perihal_terkunci === true || String(sk.perihal_terkunci).toUpperCase() === 'TRUE' || ['DITANDATANGANI', 'DIKIRIM', 'DITERIMA', 'DIARSIPKAN'].indexOf(sk.status) !== -1;

    openModal({
      title: 'Detail & Barcode — ' + sk.nomor,
      wide: true,
      html: `
        <div style="display:grid;grid-template-columns:280px 1fr;gap:20px;align-items:start;">
          <div style="display:flex;flex-direction:column;align-items:center;gap:10px;background:rgba(255,255,255,0.04);padding:14px;border-radius:16px;border:1px solid var(--border);">
            <canvas id="sk-qr-canvas" style="width:230px;height:auto;border-radius:10px;background:#fff;"></canvas>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-salin-nomor">📋 Salin Nomor</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-salin-qr">🖼️ Salin Barcode</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" style="width:100%;" id="btn-unduh-qr">⬇ Unduh PNG (400px)</button>
          </div>
          <div>
            <div class="field-group">
              <label class="field-label">Nomor Surat</label>
              <input class="input mono" readonly value="${esc(sk.nomor)}">
            </div>
            <div class="field-group">
              <label class="field-label">Perihal ${locked ? '🔒 (Terkunci setelah DITANDATANGANI)' : ''}</label>
              <input id="sk-det-perihal" class="input" ${locked || !canEdit ? 'readonly' : ''} value="${esc(sk.perihal)}">
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div class="field-group"><label class="field-label">Status Siklus</label>
                <select id="sk-det-status" class="input" ${!canEdit || sk.status === 'BATAL' ? 'disabled' : ''}>
                  ${['NOMOR_DIPESAN', 'DISUSUN', 'MENUNGGU_TTD', 'DITANDATANGANI', 'DIKIRIM', 'DITERIMA', 'DIARSIPKAN'].map(function (st) {
                    return '<option ' + (sk.status === st ? 'selected' : '') + '>' + st + '</option>';
                  }).join('')}
                </select>
              </div>
              <div class="field-group"><label class="field-label">Pemesan</label><input class="input" readonly value="${esc(sk.pemesan_nama)}"></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
              ${canEdit && sk.status !== 'BATAL' ? '<button type="button" class="btn btn-primary btn-sm" id="sk-save-st">Simpan Perubahan</button>' : ''}
              ${canEdit && sk.status !== 'BATAL' ? '<button type="button" class="btn btn-danger btn-sm" id="sk-btn-batal">Batalkan Nomor</button>' : ''}
            </div>
            <div id="sk-qr-text" class="muted mono" style="font-size:11px;margin-top:12px;white-space:pre-line;"></div>
          </div>
        </div>
      `,
      onMount: function (box, close) {
        const cv = box.querySelector('#sk-qr-canvas');
        const settings = (STATE.boot && STATE.boot.settings) || {};
        const qrTxt = global.QrBarcode.renderBarcodeCanvas(cv, sk, settings);
        box.querySelector('#sk-qr-text').textContent = 'Isi QR saat dipindai:\n' + qrTxt;

        box.querySelector('#btn-salin-nomor').addEventListener('click', async function () {
          await global.QrBarcode.copyNomor(sk.nomor);
          toast('Nomor surat disalin ke papan klip!', 'ok');
        });
        box.querySelector('#btn-salin-qr').addEventListener('click', async function () {
          try {
            const copied = await global.QrBarcode.copyBarcodePng(cv);
            toast(copied ? 'Barcode PNG disalin — siap tempel ke Word!' : 'Browser fallback: PNG diunduh.', 'ok');
          } catch (e) {
            global.QrBarcode.downloadBarcodePng(cv, sk.nomor.replace(/\//g, '-') + '.png');
            toast('Clipboard gambar tidak diizinkan; PNG diunduh.', 'warn');
          }
        });
        box.querySelector('#btn-unduh-qr').addEventListener('click', function () {
          global.QrBarcode.downloadBarcodePng(cv, sk.nomor.replace(/\//g, '-') + '.png');
        });

        const saveBtn = box.querySelector('#sk-save-st');
        if (saveBtn) {
          saveBtn.addEventListener('click', async function () {
            try {
              const newPerihal = box.querySelector('#sk-det-perihal').value.trim();
              const newSt = box.querySelector('#sk-det-status').value;
              if (!locked && newPerihal && newPerihal !== sk.perihal) {
                await global.Api.call('suratKeluar.ubahPerihal', { id: sk.id, perihal: newPerihal });
              }
              if (newSt !== sk.status) {
                await global.Api.call('suratKeluar.ubahStatus', { id: sk.id, status: newSt });
              }
              clearSwrCacheSafe_();
              toast('Perubahan surat keluar disimpan.', 'ok');
              close();
              if (STATE.route === 'surat-keluar') renderSuratKeluar();
            } catch (err) { toast(err.message, 'danger'); }
          });
        }

        const batalBtn = box.querySelector('#sk-btn-batal');
        if (batalBtn) {
          batalBtn.addEventListener('click', async function () {
            const alasan = prompt('Masukkan alasan pembatalan nomor (min. 10 karakter):');
            if (!alasan || alasan.trim().length < 10) return toast('Alasan wajib minimal 10 karakter.', 'warn');
            try {
              await global.Api.call('suratKeluar.batal', { id: sk.id, alasan: alasan.trim() });
              clearSwrCacheSafe_();
              toast('Nomor dibatalkan (tetap tercatat & tidak dipakai ulang).', 'ok');
              close();
              if (STATE.route === 'surat-keluar') renderSuratKeluar();
            } catch (err) { toast(err.message, 'danger'); }
          });
        }
      }
    });
  }

  // Doc Engine Modal (gas-doc-engine: pindai template {{...}}, form dinamis, PIN TTD, TERBIT ber-QR)
  async function openDocEngineModal() {
    const canAdmin = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
    const [tplRes, docRes] = await Promise.all([global.Api.call('doc.templates', {}), global.Api.call('doc.list', {})]);
    const tpls = tplRes.items || [];
    const docs = docRes.items || [];

    openModal({
      title: 'Doc Engine — Template Surat & Persetujuan PIN',
      wide: true,
      html: `
        <div class="tabs" style="margin-bottom:14px;">
          <button type="button" class="tab-btn active" data-de-tab="buat">Buat dari Template</button>
          <button type="button" class="tab-btn" data-de-tab="daftar">Daftar Dokumen (${docs.length})</button>
          ${canAdmin ? '<button type="button" class="tab-btn" data-de-tab="scan">+ Pindai Template Baru</button>' : ''}
        </div>
        <div id="de-body"></div>
      `,
      onMount: function (box) {
        const body = box.querySelector('#de-body');
        function showTab(tab) {
          box.querySelectorAll('[data-de-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-de-tab') === tab); });
          if (tab === 'buat') {
            if (!tpls.length) {
              body.innerHTML = '<div class="muted">Belum ada template Google Docs/Sheets/Slides yang dipindai. Admin dapat memindai template pada tab "+ Pindai Template Baru".</div>';
              return;
            }
            body.innerHTML = `
              <div class="field-group"><label class="field-label">Pilih Template</label>
                <select id="de-tpl-sel" class="input">${tpls.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.kode + ' — ' + t.nama + ' (' + t.engine + ')') + '</option>'; }).join('')}</select>
              </div>
              <form id="de-dyn-form"></form>
            `;
            const sel = body.querySelector('#de-tpl-sel');
            const dyn = body.querySelector('#de-dyn-form');
            function buildFields() {
              const t = tpls.find(function (x) { return x.id === sel.value; });
              const fields = (t && t.bidangParsed) || [];
              dyn.innerHTML = (fields.length ? fields.map(function (f) {
                return '<div class="field-group"><label class="field-label">' + esc(f.label) + '</label><input class="input" data-de-key="' + esc(f.kunci) + '" type="' + (f.tipe === 'date' ? 'date' : (f.tipe === 'number' ? 'number' : 'text')) + '" required></div>';
              }).join('') : '<p class="muted">Template hanya menggunakan placeholder sistem otomatis.</p>') + '<div style="display:flex;gap:8px;"><button type="submit" class="btn btn-primary">Ajukan Persetujuan & TTD</button></div>';
            }
            sel.addEventListener('change', buildFields);
            buildFields();
            dyn.addEventListener('submit', async function (e) {
              e.preventDefault();
              const dataIsian = {};
              dyn.querySelectorAll('[data-de-key]').forEach(function (inp) { dataIsian[inp.getAttribute('data-de-key')] = inp.value; });
              await global.Api.call('doc.saveDraft', { templateId: sel.value, dataIsian: dataIsian, ajukanTtd: true });
              toast('Draf dokumen diajukan untuk persetujuan TTD.', 'ok');
              openDocEngineModal();
            });
          } else if (tab === 'daftar') {
            body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Template</th><th>Nomor</th><th>Status</th><th>Kode Verif</th><th>Aksi</th></tr></thead><tbody>' +
              (docs.length ? docs.map(function (d) {
                return '<tr><td>' + esc(d.templateNama) + '</td><td class="mono">' + esc(d.nomor || '(Draf)') + '</td><td>' + statusPill(d.status) + '</td><td class="mono">' + esc(d.kodeVerifikasi || '-') + '</td><td>' + (d.status !== 'TERBIT' ? '<button type="button" class="btn btn-primary btn-sm" data-de-sign="' + d.id + '">✍ TTD (PIN)</button>' : '<span class="pill pill-ok">Beku & PDF Siap</span>') + '</td></tr>';
              }).join('') : '<tr><td colspan="5" class="muted">Belum ada dokumen template.</td></tr>') + '</tbody></table></div>';
            body.querySelectorAll('[data-de-sign]').forEach(function (b) {
              b.addEventListener('click', async function () {
                const pin = prompt('Masukkan PIN 6 digit Pejabat Penanda Tangan:');
                if (!pin) return;
                try {
                  const res = await global.Api.call('doc.sign', { dokumenId: b.getAttribute('data-de-sign'), pin: pin });
                  toast('Dokumen TERBIT: ' + res.nomor, 'ok');
                  openDocEngineModal();
                } catch (err) { toast(err.message, 'danger'); }
              });
            });
          } else if (tab === 'scan') {
            body.innerHTML = `
              <form id="de-scan-form">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                  <div class="field-group"><label class="field-label">Kode Jenis</label><input id="ds-kode" class="input" required placeholder="SPN"></div>
                  <div class="field-group"><label class="field-label">Engine</label><select id="ds-eng" class="input"><option value="docs">Google Docs</option><option value="sheets">Google Sheets</option><option value="slides">Google Slides</option></select></div>
                </div>
                <div class="field-group"><label class="field-label">Nama Template</label><input id="ds-nama" class="input" required placeholder="Template Surat Penawaran"></div>
                <div class="field-group"><label class="field-label">URL atau ID File Template Google</label><input id="ds-fid" class="input" required placeholder="Tempel URL atau File ID"></div>
                <button type="submit" class="btn btn-primary">Pindai Placeholder {{...}}</button>
              </form>
            `;
            body.querySelector('#de-scan-form').addEventListener('submit', async function (e) {
              e.preventDefault();
              try {
                const res = await global.Api.call('doc.scanTemplate', {
                  kode: body.querySelector('#ds-kode').value,
                  engine: body.querySelector('#ds-eng').value,
                  nama: body.querySelector('#ds-nama').value,
                  fileId: body.querySelector('#ds-fid').value
                });
                toast('Template dipindai! Ditemukan ' + res.bidang.length + ' kolom.', 'ok');
                openDocEngineModal();
              } catch (err) { toast(err.message, 'danger'); }
            });
          }
        }
        box.querySelectorAll('[data-de-tab]').forEach(function (b) {
          b.addEventListener('click', function () { showTab(b.getAttribute('data-de-tab')); });
        });
        showTab('buat');
      }
    });
  }

  // ========================================================================
  // 7. EKSPEDISI, PAKET PENGADAAN, KONTRAK & BA, ARSIP, LEGALITAS, RADAR
  // ========================================================================
  function renderEkspedisi() {
    renderSkeletonView('Ekspedisi & Tanda Terima');
    global.Api.swr('ekspedisi.list', {}, draw).then(function (r) { draw(r.data); });

    function draw(data) {
      if (STATE.route !== 'ekspedisi') return;
      const items = (data && data.items) || [];
      const canCatat = ['Super Admin', 'Admin', 'Staf'].indexOf(STATE.user.peran) !== -1;
      const telat = items.filter(function (x) { return x.status === 'DIKIRIM' && x.hari_kirim > 7; }).length;
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head">
          <div><h1 style="font-size:22px;">Ekspedisi & Tanda Terima</h1></div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary" id="eks-print">🖨 Lembar Ekspedisi (A4)</button>
            ${canCatat ? '<button type="button" class="btn btn-primary" id="eks-kirim-massal">🚚 Kirim Massal</button>' : ''}
          </div>
        </div>
        ${telat > 0 ? '<div class="pill pill-warn">⚠️ ' + telat + ' surat keluar dikirim > 7 hari belum ada tanda terima.</div>' : ''}
        <div class="glass-card panel">
          <div class="table-wrap">
            <table>
              <thead><tr><th><input type="checkbox" id="eks-all"></th><th>Nomor Surat</th><th>Tujuan</th><th>Kurir / Resi</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                ${items.map(function (r) {
                  return '<tr><td><input type="checkbox" class="eks-chk" value="' + r.id + '"></td><td class="mono text-cyan">' + esc(r.nomor) + '</td><td>' + esc(r.tujuan || '-') + '</td><td>' + esc(r.kurir || '-') + ' / ' + esc(r.resi || '-') + (r.hari_kirim > 7 ? ' <span class="pill pill-danger">' + r.hari_kirim + 'h</span>' : '') + '</td><td>' + statusPill(r.status) + '</td><td><div style="display:flex;gap:6px;">' + (canCatat && r.status === 'DIKIRIM' ? '<button type="button" class="btn btn-primary btn-sm" data-eks-terima="' + r.id + '">Tanda Terima</button>' : '') + '<button type="button" class="btn btn-secondary btn-sm" data-eks-resi="' + r.id + '">🧾 Resi</button></div></td></tr>';
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      main.querySelector('#eks-all').addEventListener('change', function (e) {
        main.querySelectorAll('.eks-chk').forEach(function (c) { c.checked = e.target.checked; });
      });
      if (canCatat) {
        main.querySelector('#eks-kirim-massal').addEventListener('click', async function () {
          const ids = Array.from(main.querySelectorAll('.eks-chk:checked')).map(function (c) { return c.value; });
          if (!ids.length) return toast('Centang surat yang akan dikirim.', 'warn');
          const kurir = prompt('Nama kurir / ekspedisi:') || 'Kurir Internal';
          const resi = prompt('Nomor resi (opsional):') || '';
          await global.Api.call('ekspedisi.kirim', { ids: ids, kurir: kurir, resi: resi });
          clearSwrCacheSafe_();
          toast('Pengiriman massal dicatat.', 'ok');
          renderEkspedisi();
        });
      }
      main.querySelectorAll('[data-eks-terima]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const penerima = prompt('Nama penerima tanda terima:');
          if (!penerima) return;
          await global.Api.call('ekspedisi.terima', { id: b.getAttribute('data-eks-terima'), penerima: penerima });
          clearSwrCacheSafe_();
          toast('Tanda terima dicatat.', 'ok');
          renderEkspedisi();
        });
      });
      main.querySelectorAll('[data-eks-resi]').forEach(function (b) {
        b.addEventListener('click', function () {
          const r = items.find(function (x) { return x.id === b.getAttribute('data-eks-resi'); });
          global.StrukUI.pratinjau({
            kode: 'RESI_EKSPEDISI',
            data: {
              PERUSAHAAN_NAMA: (STATE.boot && STATE.boot.config && STATE.boot.config.companyName) || 'Perusahaan',
              NOMOR: r.nomor, TANGGAL: r.tanggal, TUJUAN: r.tujuan || '-', PERIHAL: r.perihal,
              KURIR: r.kurir || '-', RESI: r.resi || '-', URL_VERIFIKASI: r.nomor
            }
          });
        });
      });
      main.querySelector('#eks-print').addEventListener('click', function () {
        const sent = items.filter(function (x) { return x.status === 'DIKIRIM' || x.status === 'DITERIMA'; });
        global.StrukUI.printOfficialHtml('LEMBAR EKSPEDISI HARIAN (A4)', '<table class="print-table"><thead><tr><th>No. Surat</th><th>Tujuan</th><th>Perihal</th><th>Kurir/Resi</th><th>Paraf Penerima</th></tr></thead><tbody>' +
          sent.map(function (s) { return '<tr><td>' + esc(s.nomor) + '</td><td>' + esc(s.tujuan) + '</td><td>' + esc(s.perihal) + '</td><td>' + esc(s.kurir + ' ' + s.resi) + '</td><td style="height:28px;"></td></tr>'; }).join('') + '</tbody></table>', STATE.boot && STATE.boot.settings);
      });
    }
  }

  function renderPaket() {
    renderSkeletonView('Paket Pengadaan');
    global.Api.swr('paket.list', {}, draw).then(function (r) { draw(r.data); });

    function draw(data) {
      if (STATE.route !== 'paket') return;
      const items = (data && data.items) || [];
      const canCreate = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head">
          <div><h1 style="font-size:22px;">Paket Pengadaan</h1><div class="muted" style="font-size:12.5px;">Alur 8 tahap · Checklist berkas per tahap · Gerbang lunak < 100%</div></div>
          ${canCreate ? '<button type="button" class="btn btn-primary" id="pkt-btn-add">+ Buat Paket</button>' : ''}
        </div>
        <div class="glass-card panel">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Kode Paket</th><th>Nama Paket</th><th>Klien</th><th>Tahap</th><th>Checklist</th><th>Aksi</th></tr></thead>
              <tbody>
                ${items.length ? items.map(function (pk) {
                  return '<tr><td class="mono text-cyan">' + esc(pk.kode) + '</td><td><strong>' + esc(pk.nama) + '</strong></td><td>' + esc(pk.klien) + '</td><td>' + statusPill(pk.tahap) + '</td><td><strong>' + (pk.kelengkapan_persen ?? 0) + '%</strong></td><td><button type="button" class="btn btn-secondary btn-sm" data-pkt-det="' + pk.id + '">Kelola Checklist</button></td></tr>';
                }).join('') : '<tr><td colspan="6" class="muted">Belum ada paket pengadaan.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;

      if (canCreate) {
        main.querySelector('#pkt-btn-add').addEventListener('click', function () {
          openModal({
            title: 'Buat Paket Pengadaan Baru',
            html: `
              <form id="pkt-add-form">
                <div class="field-group"><label class="field-label">Nama Paket *</label><input id="pk-nama" class="input" required></div>
                <div class="field-group"><label class="field-label">Klien / Instansi *</label><input id="pk-klien" class="input" required></div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                  <div class="field-group"><label class="field-label">Nilai Paket (Rp)</label><input id="pk-nilai" type="number" class="input" value="0"></div>
                  <div class="field-group"><label class="field-label">Tenggat</label><input id="pk-tenggat" type="date" class="input"></div>
                </div>
                <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Paket</button>
              </form>
            `,
            onMount: function (box, close) {
              box.querySelector('#pkt-add-form').addEventListener('submit', async function (e) {
                e.preventDefault();
                await global.Api.call('paket.create', {
                  nama: box.querySelector('#pk-nama').value,
                  klien: box.querySelector('#pk-klien').value,
                  nilai: box.querySelector('#pk-nilai').value,
                  tenggat: box.querySelector('#pk-tenggat').value
                });
                clearSwrCacheSafe_();
                close();
                toast('Paket dibuat beserta checklist bawaannya.', 'ok');
                renderPaket();
              });
            }
          });
        });
      }

      main.querySelectorAll('[data-pkt-det]').forEach(function (b) {
        b.addEventListener('click', function () { openPaketDetailModal(b.getAttribute('data-pkt-det')); });
      });
    }
  }

  async function openPaketDetailModal(id) {
    const det = await global.Api.call('paket.detail', { id: id });
    const pk = det.paket;
    const canAdmin = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
    const canCheck = ['Super Admin', 'Admin', 'Staf', 'Keuangan'].indexOf(STATE.user.peran) !== -1;

    openModal({
      title: pk.kode + ' — ' + pk.nama,
      wide: true,
      html: `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div>Tahap saat ini: ${statusPill(pk.tahap)} · Kelengkapan total: <strong>${det.stat.persen}%</strong></div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="pk-cetak-map">🖨 Sampul Map A4</button>
            ${canAdmin ? '<button type="button" class="btn btn-primary btn-sm" id="pk-naik-tahap">Naik Tahap →</button>' : ''}
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tahap</th><th>Butir Berkas</th><th>Status</th></tr></thead>
            <tbody>
              ${det.checklist.map(function (c) {
                return '<tr><td><span class="pill pill-muted">' + esc(c.tahap) + '</span></td><td>' + esc(c.nama_butir) + '</td><td><select class="input" style="min-height:34px;padding:4px 8px;" data-chk-id="' + c.id + '" ' + (!canCheck ? 'disabled' : '') + '>' +
                  ['BELUM', 'ADA_COPY', 'ADA_ASLI', 'TIDAK_BERLAKU'].map(function (st) {
                    return '<option ' + (c.status === st ? 'selected' : '') + '>' + st + '</option>';
                  }).join('') + '</select></td></tr>';
              }).join('')}
            </tbody>
          </table>
        </div>
      `,
      onMount: function (box) {
        box.querySelectorAll('[data-chk-id]').forEach(function (sel) {
          sel.addEventListener('change', async function () {
            try {
              await global.Api.call('checklist.update', { id: sel.getAttribute('data-chk-id'), status: sel.value });
              clearSwrCacheSafe_();
              toast('Checklist diperbarui.', 'ok');
            } catch (err) { toast(err.message, 'danger'); }
          });
        });
        box.querySelector('#pk-cetak-map').addEventListener('click', function () {
          global.StrukUI.printOfficialHtml('SAMPUL MAP PAKET PENGADAAN (A4)', '<h2>' + esc(pk.kode) + '</h2><h3>' + esc(pk.nama) + '</h3><p>Klien: ' + esc(pk.klien) + ' | Tahap: ' + esc(pk.tahap) + ' | Kelengkapan: ' + det.stat.persen + '%</p>', STATE.boot && STATE.boot.settings);
        });
        const naikBtn = box.querySelector('#pk-naik-tahap');
        if (naikBtn) {
          naikBtn.addEventListener('click', async function () {
            const tahapList = ['PROSPEK', 'PENAWARAN', 'EVALUASI', 'KONTRAK', 'PELAKSANAAN', 'SERAH_TERIMA', 'PENAGIHAN', 'SELESAI', 'GAGAL'];
            const nextDefault = tahapList[Math.min(tahapList.indexOf(pk.tahap) + 1, 7)];
            const tujuan = prompt('Masukkan tahap tujuan (' + tahapList.join(', ') + '):', nextDefault);
            if (!tujuan) return;
            try {
              await global.Api.call('paket.naikTahap', { id: pk.id, tahap: tujuan.trim().toUpperCase() });
              clearSwrCacheSafe_();
              toast('Tahap paket diperbarui ke ' + tujuan.toUpperCase(), 'ok');
              openPaketDetailModal(pk.id);
            } catch (err) {
              if (err.code === 'SOFT_GATE_WARNING' || err.message.indexOf('Checklist tahap') !== -1) {
                const alasan = prompt(err.message + '\nMasukkan alasan untuk tetap melanjutkan:');
                if (!alasan) return;
                await global.Api.call('paket.naikTahap', { id: pk.id, tahap: tujuan.trim().toUpperCase(), alasan: alasan });
                clearSwrCacheSafe_();
                toast('Tahap diperbarui dengan catatan gerbang lunak.', 'ok');
                openPaketDetailModal(pk.id);
              } else { toast(err.message, 'danger'); }
            }
          });
        }
      }
    });
  }

  function renderKontrak() {
    renderSkeletonView('Kontrak, Termin & Berita Acara');
    Promise.all([global.Api.call('kontrak.list', {}), global.Api.call('ba.list', {})]).then(function (arr) {
      if (STATE.route !== 'kontrak') return;
      const kontrak = arr[0].items || [];
      const ba = arr[1].items || [];
      const canTermin = ['Super Admin', 'Admin', 'Keuangan'].indexOf(STATE.user.peran) !== -1;
      const canBilling = ['Super Admin', 'Admin', 'Keuangan', 'Pimpinan'].indexOf(STATE.user.peran) !== -1;
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head"><h1 style="font-size:22px;">Kontrak, Termin & Berita Acara</h1></div>
        <div class="tabs">
          <button type="button" class="tab-btn active" data-kt-tab="ktr">Kontrak / SPK / PO / Addendum (${kontrak.length})</button>
          <button type="button" class="tab-btn" data-kt-tab="ba">Berita Acara BAP / BAST (${ba.length})</button>
          ${canBilling ? '<button type="button" class="tab-btn" data-kt-tab="tg">Tagihan & Kwitansi PDF</button>' : ''}
        </div>
        <div id="kt-body" class="glass-card panel"></div>
      `;

      const body = main.querySelector('#kt-body');
      function show(tab) {
        main.querySelectorAll('[data-kt-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-kt-tab') === tab); });
        if (tab === 'ktr') {
          body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Nomor</th><th>Jenis</th><th>Mitra</th><th>Nilai</th><th>Jaminan Berakhir</th><th>Termin</th></tr></thead><tbody>' +
            (kontrak.length ? kontrak.map(function (k) {
              return '<tr><td class="mono text-cyan">' + esc(k.nomor) + '</td><td>' + esc(k.jenis) + '</td><td>' + esc(k.mitra) + '</td><td>Rp ' + Number(k.nilai || 0).toLocaleString('id-ID') + '</td><td>' + esc(k.jaminan_berakhir || '-') + '</td><td>' + (k.termin || []).length + ' termin ' + (canTermin ? '<button type="button" class="btn btn-secondary btn-sm" data-add-termin="' + k.id + '">+ Termin</button>' : '') + '</td></tr>';
            }).join('') : '<tr><td colspan="6" class="muted">Belum ada kontrak. Pesan nomor jenis PO/SPK/KTR/ADD di Surat Keluar atau tambah lewat migrasi.</td></tr>') + '</tbody></table></div>';
          body.querySelectorAll('[data-add-termin]').forEach(function (b) {
            b.addEventListener('click', async function () {
              const nama = prompt('Nama termin (contoh: Termin 1 - Uang Muka):');
              const nilai = prompt('Nominal termin (Rp):');
              if (!nama || !nilai) return;
              try {
                await global.Api.call('termin.save', { id_kontrak: b.getAttribute('data-add-termin'), nama_termin: nama, nilai: Number(nilai), status: 'BELUM_TAGIH' });
                toast('Termin ditambahkan.', 'ok');
                renderKontrak();
              } catch (err) { toast(err.message, 'danger'); }
            });
          });
        } else if (tab === 'ba') {
          body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Nomor</th><th>Jenis</th><th>Tanggal</th><th>Posisi Dokumen Asli</th></tr></thead><tbody>' +
            (ba.length ? ba.map(function (b) {
              return '<tr><td class="mono text-cyan">' + esc(b.nomor) + '</td><td>' + esc(b.jenis) + '</td><td>' + esc(b.tanggal) + '</td><td>' + statusPill(b.posisi) + ' (' + esc(b.pemegang_nama) + ')</td></tr>';
            }).join('') : '<tr><td colspan="4" class="muted">Belum ada Berita Acara (BAP/BAST).</td></tr>') + '</tbody></table></div>';
        } else if (tab === 'tg') {
          renderBillingTab(body);
        }
      }
      main.querySelectorAll('[data-kt-tab]').forEach(function (b) {
        b.addEventListener('click', function () { show(b.getAttribute('data-kt-tab')); });
      });
      show('ktr');
    });
  }

  async function renderBillingTab(container) {
    const res = await global.Api.call('billing.list', {});
    const tagihan = res.tagihan || [];
    const pembayaran = res.pembayaran || [];
    const canVerify = ['Super Admin', 'Keuangan'].indexOf(STATE.user.peran) !== -1;

    container.innerHTML = `
      <div class="panel-head">
        <strong>Tagihan Termin & Kwitansi PDF Ber-QR HMAC</strong>
        ${canVerify ? '<button type="button" class="btn btn-primary btn-sm" id="tg-add">+ Terbitkan Tagihan</button>' : ''}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Kode</th><th>Nama Tagihan</th><th>Nominal</th><th>Status</th><th>Kwitansi PDF</th></tr></thead>
          <tbody>
            ${tagihan.length ? tagihan.map(function (t) {
              const pay = pembayaran.find(function (p) { return p.TagihanID === t.TagihanID && p.NoKwitansi; });
              return '<tr><td class="mono">' + esc(t.KodeTagihan) + '</td><td>' + esc(t.NamaTagihan) + '</td><td>Rp ' + Number(t.Jumlah || 0).toLocaleString('id-ID') + '</td><td>' + statusPill(t.Status) + '</td><td>' + (pay ? '<button type="button" class="btn btn-secondary btn-sm" data-kw="' + esc(pay.NoKwitansi) + '">🧾 ' + esc(pay.NoKwitansi) + '</button>' : (t.Status === 'Belum Bayar' && canVerify ? '<button type="button" class="btn btn-primary btn-sm" data-pay="' + esc(t.TagihanID) + '">Catat & Verifikasi</button>' : '-')) + '</td></tr>';
            }).join('') : '<tr><td colspan="5" class="muted">Belum ada tagihan termin.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
    const addBtn = container.querySelector('#tg-add');
    if (addBtn) {
      addBtn.addEventListener('click', async function () {
        const nama = prompt('Nama tagihan termin:');
        const jml = prompt('Nominal (Rp):');
        if (!nama || !jml) return;
        await global.Api.call('billing.genBatch', { subjekId: 'UMUM', namaTagihan: nama, jumlah: Number(jml) });
        toast('Tagihan diterbitkan.', 'ok');
        renderBillingTab(container);
      });
    }
    container.querySelectorAll('[data-pay]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const sub = await global.Api.call('billing.submitProof', { tagihanIds: [b.getAttribute('data-pay')], metode: 'Transfer Bank' });
        const ver = await global.Api.call('billing.verifyPayment', { grupBayar: sub.grupBayar, keputusan: 'TERIMA' });
        toast('Lunas! Kwitansi diterbitkan: ' + ver.noKwitansi, 'ok');
        renderBillingTab(container);
      });
    });
    container.querySelectorAll('[data-kw]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const rcpt = await global.Api.call('billing.receipt', { noKwitansi: b.getAttribute('data-kw') });
        global.LaporanPdf.generateKwitansiPdf(rcpt);
      });
    });
  }

  function renderArsip() {
    renderSkeletonView('Arsip Fisik, Pinjam, Opname & Pemusnahan');
    Promise.all([
      global.Api.call('arsip.list', {}),
      global.Api.call('opname.list', {}),
      global.Api.call('pemusnahan.list', {})
    ]).then(function (arr) {
      if (STATE.route !== 'arsip') return;
      const arsip = arr[0].items || [];
      const opData = arr[1];
      const pemusnahan = arr[2].items || [];
      const role = STATE.user.peran;
      const canMove = ['Super Admin', 'Admin', 'Staf'].indexOf(role) !== -1;
      const canPinjam = ['Super Admin', 'Admin', 'Staf', 'Keuangan'].indexOf(role) !== -1;
      const isPimpinan = role === 'Pimpinan';
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head"><h1 style="font-size:22px;">Arsip Fisik & Peminjaman</h1></div>
        <div class="tabs">
          <button type="button" class="tab-btn active" data-ar-tab="reg">Registri Dokumen (${arsip.length})</button>
          <button type="button" class="tab-btn" data-ar-tab="pinjam">Peminjaman (${(opData.peminjaman || []).length})</button>
          <button type="button" class="tab-btn" data-ar-tab="opname">Opname (${(opData.sessions || []).length})</button>
          <button type="button" class="tab-btn" data-ar-tab="musnah">Pemusnahan (${pemusnahan.length})</button>
        </div>
        <div id="ar-body" class="glass-card panel"></div>
      `;

      const body = main.querySelector('#ar-body');
      function show(tab) {
        main.querySelectorAll('[data-ar-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-ar-tab') === tab); });
        if (tab === 'reg') {
          body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Nomor / Kode</th><th>Judul</th><th>Lokasi</th><th>Posisi / Pemegang</th><th>Aksi</th></tr></thead><tbody>' +
            arsip.map(function (a) {
              return '<tr><td class="mono text-cyan">' + esc(a.nomor || a.kode_arsip) + '</td><td>' + esc(a.judul) + '</td><td class="mono">' + esc(a.kode_lokasi || '-') + '</td><td>' + statusPill(a.posisi) + ' ' + esc(a.pemegang_nama) + '</td><td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                (canMove && a.status === 'AKTIF' ? '<button type="button" class="btn btn-primary btn-sm" data-serah="' + a.id + '">Serahkan ke…</button>' : '') +
                (canPinjam && a.status === 'AKTIF' && a.posisi !== 'DIPINJAM' ? '<button type="button" class="btn btn-secondary btn-sm" data-pinjam="' + a.id + '">Pinjam</button>' : '') +
                '<button type="button" class="btn btn-secondary btn-sm" data-label="' + a.id + '">🏷 Label</button>' +
                (['Super Admin', 'Admin'].indexOf(role) !== -1 && a.status === 'AKTIF' ? '<button type="button" class="btn btn-danger btn-sm" data-usul-musnah="' + a.id + '">Usul Musnah</button>' : '') +
                '</div></td></tr>';
            }).join('') + '</tbody></table></div>';

          body.querySelectorAll('[data-serah]').forEach(function (b) {
            b.addEventListener('click', function () { openSerahkanModal(b.getAttribute('data-serah')); });
          });
          body.querySelectorAll('[data-pinjam]').forEach(function (b) {
            b.addEventListener('click', async function () {
              const tenggat = prompt('Tenggat pengembalian (YYYY-MM-DD):', new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
              if (!tenggat) return;
              try {
                await global.Api.call('arsip.pinjam', { id_arsip: b.getAttribute('data-pinjam'), tenggat_kembali: tenggat });
                clearSwrCacheSafe_();
                toast('Peminjaman dicatat.', 'ok');
                renderArsip();
              } catch (err) { toast(err.message, 'danger'); }
            });
          });
          body.querySelectorAll('[data-label]').forEach(function (b) {
            b.addEventListener('click', function () {
              const a = arsip.find(function (x) { return x.id === b.getAttribute('data-label'); });
              global.StrukUI.pratinjau({
                kode: 'LABEL_LOKASI',
                data: {
                  PERUSAHAAN_NAMA: (STATE.boot && STATE.boot.config && STATE.boot.config.companyName) || 'Perusahaan',
                  KODE_LOKASI: a.kode_lokasi || 'BELUM-LOKASI',
                  KODE_ARSIP: a.kode_arsip, NOMOR: a.nomor || '-', JENIS: a.jenis, JUDUL: a.judul,
                  PAKET: a.id_paket || '-', RETENSI: a.masa_retensi, TANGGAL: a.tanggal
                }
              });
            });
          });
          body.querySelectorAll('[data-usul-musnah]').forEach(function (b) {
            b.addEventListener('click', async function () {
              const al = prompt('Alasan usulan pemusnahan arsip (min. 10 karakter):');
              if (!al || al.trim().length < 10) return;
              await global.Api.call('pemusnahan.usul', { id_arsip: b.getAttribute('data-usul-musnah'), alasan: al.trim() });
              toast('Usulan pemusnahan dikirim untuk persetujuan Pimpinan.', 'ok');
              renderArsip();
            });
          });
        } else if (tab === 'pinjam') {
          body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Peminjam</th><th>Tgl Pinjam</th><th>Tenggat</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
            (opData.peminjaman || []).map(function (pj) {
              return '<tr><td>' + esc(pj.peminjam_nama) + '</td><td>' + esc(pj.tanggal_pinjam) + '</td><td>' + esc(pj.tenggat_kembali) + '</td><td>' + statusPill(pj.status) + '</td><td>' + (pj.status === 'DIPINJAM' ? '<button type="button" class="btn btn-primary btn-sm" data-kembali="' + pj.id + '">Kembalikan</button>' : esc(pj.tanggal_kembali)) + '</td></tr>';
            }).join('') + '</tbody></table></div>';
          body.querySelectorAll('[data-kembali]').forEach(function (b) {
            b.addEventListener('click', async function () {
              try {
                await global.Api.call('arsip.kembali', { id_peminjaman: b.getAttribute('data-kembali') });
                clearSwrCacheSafe_();
                toast('Dokumen dikembalikan ke ruang arsip.', 'ok');
                renderArsip();
              } catch (err) { toast(err.message, 'danger'); }
            });
          });
        } else if (tab === 'opname') {
          body.innerHTML = (['Super Admin', 'Admin'].indexOf(role) !== -1 ? '<div style="margin-bottom:12px;"><button type="button" class="btn btn-primary btn-sm" id="op-mulai">+ Mulai Sesi Opname</button></div>' : '') +
            '<div class="table-wrap"><table><thead><tr><th>Periode</th><th>Lokasi</th><th>Petugas</th><th>Total</th><th>Sesuai / Selisih</th><th>Status</th></tr></thead><tbody>' +
            (opData.sessions || []).map(function (o) {
              return '<tr><td>' + esc(o.periode) + '</td><td>' + esc(o.kode_lokasi) + '</td><td>' + esc(o.petugas_nama) + '</td><td>' + o.total_item + '</td><td>' + o.sesuai + ' / ' + o.selisih + '</td><td>' + statusPill(o.status) + '</td></tr>';
            }).join('') + '</tbody></table></div>';
          const opBtn = body.querySelector('#op-mulai');
          if (opBtn) {
            opBtn.addEventListener('click', async function () {
              const lok = prompt('Kode lokasi yang diopname (atau SEMUA):', 'SEMUA') || 'SEMUA';
              await global.Api.call('opname.mulai', { kode_lokasi: lok });
              toast('Sesi opname dimulai.', 'ok');
              renderArsip();
            });
          }
        } else if (tab === 'musnah') {
          body.innerHTML = '<div class="table-wrap"><table><thead><tr><th>Nomor</th><th>Judul</th><th>Alasan</th><th>Pengusul</th><th>Status</th><th>Keputusan (Pimpinan)</th></tr></thead><tbody>' +
            pemusnahan.map(function (pm) {
              return '<tr><td class="mono">' + esc(pm.nomor) + '</td><td>' + esc(pm.judul) + '</td><td>' + esc(pm.alasan) + '</td><td>' + esc(pm.pengusul_nama) + '</td><td>' + statusPill(pm.status) + '</td><td>' + (isPimpinan && pm.status === 'MENUNGGU_PERSETUJUAN' ? '<button type="button" class="btn btn-primary btn-sm" data-pm-ok="' + pm.id + '">Setujui</button> <button type="button" class="btn btn-danger btn-sm" data-pm-no="' + pm.id + '">Tolak</button>' : esc(pm.pemutus_nama || '-')) + '</td></tr>';
            }).join('') + '</tbody></table></div>';
          body.querySelectorAll('[data-pm-ok]').forEach(function (b) {
            b.addEventListener('click', async function () {
              await global.Api.call('pemusnahan.putuskan', { id: b.getAttribute('data-pm-ok'), keputusan: 'DISETUJUI' });
              toast('Pemusnahan disetujui (baris tetap tercatat DIMUSNAHKAN).', 'ok');
              renderArsip();
            });
          });
          body.querySelectorAll('[data-pm-no]').forEach(function (b) {
            b.addEventListener('click', async function () {
              await global.Api.call('pemusnahan.putuskan', { id: b.getAttribute('data-pm-no'), keputusan: 'DITOLAK' });
              toast('Usulan pemusnahan ditolak.', 'info');
              renderArsip();
            });
          });
        }
      }
      main.querySelectorAll('[data-ar-tab]').forEach(function (b) {
        b.addEventListener('click', function () { show(b.getAttribute('data-ar-tab')); });
      });
      show('reg');
    });
  }

  function openSerahkanModal(idArsip) {
    const loks = (STATE.boot && STATE.boot.lokasiArsip) || [];
    const pegs = (STATE.boot && STATE.boot.pegawaiRingkas) || [];
    openModal({
      title: 'Serahkan Dokumen Fisik',
      html: `
        <form id="sr-form">
          <div class="field-group"><label class="field-label">Posisi Tujuan</label>
            <select id="sr-pos" class="input"><option>ARSIP</option><option>PEMEGANG</option><option>DALAM_PENGIRIMAN</option><option>DI_KLIEN</option></select>
          </div>
          <div class="field-group"><label class="field-label">Pemegang Baru (bila PEMEGANG)</label>
            <select id="sr-peg" class="input"><option value="">-</option>${pegs.map(function (p) { return '<option value="' + p.id + '">' + esc(p.nama) + '</option>'; }).join('')}</select>
          </div>
          <div class="field-group"><label class="field-label">Kode Lokasi Arsip (bila ARSIP)</label>
            <select id="sr-lok" class="input"><option value="">-</option>${loks.map(function (l) { return '<option value="' + esc(l.kode_lokasi) + '">' + esc(l.kode_lokasi + ' — ' + l.keterangan) + '</option>'; }).join('')}</select>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Catat Perpindahan</button>
        </form>
      `,
      onMount: function (box, close) {
        box.querySelector('#sr-form').addEventListener('submit', async function (e) {
          e.preventDefault();
          await global.Api.call('arsip.serahkan', {
            id_arsip: idArsip,
            ke_posisi: box.querySelector('#sr-pos').value,
            ke_pemegang_id: box.querySelector('#sr-peg').value,
            kode_lokasi: box.querySelector('#sr-lok').value
          });
          clearSwrCacheSafe_();
          close();
          toast('Posisi dokumen diperbarui.', 'ok');
          renderArsip();
        });
      }
    });
  }

  function renderLegalitas() {
    renderSkeletonView('Legalitas & Kualifikasi');
    global.Api.swr('legalitas.list', {}, draw).then(function (r) { draw(r.data); });

    function draw(data) {
      if (STATE.route !== 'legalitas') return;
      const items = (data && data.items) || [];
      const canEdit = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
      const main = document.getElementById('app-main');
      main.innerHTML = `
        <div class="panel-head">
          <div><h1 style="font-size:22px;">Legalitas & Kualifikasi</h1><div class="muted" style="font-size:12.5px;">Pengingat otomatis H-90, H-60, H-30, H-7</div></div>
          ${canEdit ? '<button type="button" class="btn btn-primary" id="lgl-add">+ Tambah Legalitas</button>' : ''}
        </div>
        <div class="glass-card panel">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Jenis</th><th>Nomor</th><th>Berakhir</th><th>Sisa</th><th>Status</th><th>Tahap Notif</th></tr></thead>
              <tbody>
                ${items.length ? items.map(function (l) {
                  return '<tr><td><strong>' + esc(l.jenis) + '</strong></td><td class="mono">' + esc(l.nomor) + '</td><td>' + esc(String(l.tanggal_berakhir).slice(0, 10)) + '</td><td>' + l.sisa_hari + ' hari</td><td>' + statusPill(l.status_otomatis) + '</td><td>' + esc(l.tahap_notif_terakhir || '-') + '</td></tr>';
                }).join('') : '<tr><td colspan="6" class="muted">Belum ada dokumen legalitas.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
      if (canEdit) {
        main.querySelector('#lgl-add').addEventListener('click', function () {
          openModal({
            title: 'Tambah Dokumen Legalitas',
            html: `
              <form id="lgl-form">
                <div class="field-group"><label class="field-label">Jenis (SBU / NIB / Jaminan / Akta) *</label><input id="lg-j" class="input" required></div>
                <div class="field-group"><label class="field-label">Nomor Dokumen *</label><input id="lg-n" class="input" required></div>
                <div class="field-group"><label class="field-label">Penerbit</label><input id="lg-p" class="input"></div>
                <div class="field-group"><label class="field-label">Tanggal Berakhir *</label><input id="lg-b" type="date" class="input" required></div>
                <button type="submit" class="btn btn-primary" style="width:100%;">Simpan Legalitas</button>
              </form>
            `,
            onMount: function (box, close) {
              box.querySelector('#lgl-form').addEventListener('submit', async function (e) {
                e.preventDefault();
                await global.Api.call('legalitas.save', {
                  jenis: box.querySelector('#lg-j').value,
                  nomor: box.querySelector('#lg-n').value,
                  penerbit: box.querySelector('#lg-p').value,
                  tanggal_berakhir: box.querySelector('#lg-b').value
                });
                clearSwrCacheSafe_();
                close();
                toast('Dokumen legalitas disimpan.', 'ok');
                renderLegalitas();
              });
            }
          });
        });
      }
    }
  }

  function renderRadarTenggat() {
    renderSkeletonView('Radar Tenggat');
    global.Api.swr('tenggat.list', {}, draw).then(function (r) { draw(r.data); });

    function draw(data) {
      if (STATE.route !== 'radar') return;
      const items = (data && data.items) || [];
      const canTunda = ['Super Admin', 'Admin'].indexOf(STATE.user.peran) !== -1;
      const main = document.getElementById('app-main');
      main.innerHTML = `
        <div class="panel-head"><h1 style="font-size:22px;">Radar Tenggat Gabungan</h1></div>
        <div class="glass-card panel">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Dokumen / Tugas</th><th>Sumber</th><th>Tenggat</th><th>Sisa</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                ${items.length ? items.map(function (r) {
                  return '<tr><td><strong>' + esc(r.nama) + '</strong></td><td>' + esc(r.sumber) + '</td><td>' + esc(r.tenggat) + '</td><td><span class="day-circle day-' + r.warna + '">' + r.sisa_hari + 'h</span></td><td>' + statusPill(r.status) + '</td><td>' + (canTunda ? '<button type="button" class="btn btn-secondary btn-sm" data-tunda-t="' + r.sumber_tipe + '" data-tunda-id="' + r.sumber_id + '" data-tunda-tgl="' + r.tenggat + '">Tunda</button>' : '-') + '</td></tr>';
                }).join('') : '<tr><td colspan="6" class="muted">Tidak ada tenggat aktif.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `;
      main.querySelectorAll('[data-tunda-id]').forEach(function (b) {
        b.addEventListener('click', async function () {
          const tglBaru = prompt('Tunda hingga tanggal (YYYY-MM-DD):');
          const alasan = prompt('Alasan penundaan (wajib min. 5 karakter):');
          if (!tglBaru || !alasan || alasan.trim().length < 5) return;
          try {
            await global.Api.call('tenggat.tunda', {
              sumber_tipe: b.getAttribute('data-tunda-t'),
              sumber_id: b.getAttribute('data-tunda-id'),
              tanggal_asal: b.getAttribute('data-tunda-tgl'),
              ditunda_hingga: tglBaru,
              alasan: alasan.trim()
            });
            clearSwrCacheSafe_();
            toast('Tenggat ditunda.', 'ok');
            renderRadarTenggat();
          } catch (err) { toast(err.message, 'danger'); }
        });
      });
    }
  }

  // ========================================================================
  // 8. CARI KILAT (Ctrl+K) + PEMINDAI QR, LAPORAN, LOG, & PENGATURAN
  // ========================================================================
  function openCariKilatModal(startCamera) {
    openModal({
      title: 'Cari Kilat Dokumen & Pemindai QR',
      wide: true,
      html: `
        <div style="display:flex;gap:8px;margin-bottom:14px;">
          <input id="ck-input" class="input" placeholder="Ketik nomor surat, perihal, mitra, atau kode lokasi…" autofocus>
          <button type="button" class="btn btn-secondary" id="ck-scan-btn">📷 Pindai QR</button>
        </div>
        <div id="ck-cam-wrap" class="hidden" style="margin-bottom:14px;text-align:center;">
          <video id="ck-video" autoplay playsinline style="width:100%;max-width:360px;border-radius:12px;border:2px solid var(--accent-cyan);"></video>
          <div class="muted" style="font-size:12px;margin-top:6px;">Arahkan kamera ke Barcode QR Surat Keluar</div>
        </div>
        <div id="ck-results" style="display:flex;flex-direction:column;gap:8px;"></div>
      `,
      onMount: function (box, close) {
        const inp = box.querySelector('#ck-input');
        const resEl = box.querySelector('#ck-results');
        let timer = null, stream = null;

        async function doSearch(q) {
          if (!q) { resEl.innerHTML = '<div class="muted">Masukkan kata kunci pencarian…</div>'; return; }
          const res = await global.Api.call('cari.kilat', { q: q });
          resEl.innerHTML = (res.items || []).length ? res.items.map(function (it) {
            return '<div class="glass-card" style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;"><div><span class="pill pill-muted">' + esc(it.tipe) + '</span> <strong class="mono text-cyan">' + esc(it.nomor) + '</strong><div>' + esc(it.judul) + '</div><div class="muted" style="font-size:11.5px;">' + esc(it.sub) + '</div></div><div style="text-align:right;">' + statusPill(it.posisi) + '<div class="mono text-cyan" style="font-size:12px;margin-top:4px;">Lokasi: ' + esc(it.kode_lokasi) + '</div></div></div>';
          }).join('') : '<div class="muted">Tidak ditemukan hasil yang cocok.</div>';
        }

        inp.addEventListener('input', function () {
          clearTimeout(timer);
          timer = setTimeout(function () { doSearch(inp.value.trim()); }, 200);
        });

        async function startScanner() {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            return toast('Kamera tidak tersedia di peramban ini.', 'warn');
          }
          box.querySelector('#ck-cam-wrap').classList.remove('hidden');
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            const video = box.querySelector('#ck-video');
            video.srcObject = stream;
            if ('BarcodeDetector' in global) {
              const det = new global.BarcodeDetector({ formats: ['qr_code'] });
              const loop = async function () {
                if (!stream) return;
                try {
                  const codes = await det.detect(video);
                  if (codes.length && codes[0].rawValue) {
                    const nomor = global.QrBarcode.extractNomorFromQrText(codes[0].rawValue);
                    stream.getTracks().forEach(function (t) { t.stop(); });
                    stream = null;
                    box.querySelector('#ck-cam-wrap').classList.add('hidden');
                    inp.value = nomor;
                    doSearch(nomor);
                    return;
                  }
                } catch (e) {}
                requestAnimationFrame(loop);
              };
              requestAnimationFrame(loop);
            } else {
              toast('Peramban tidak mendukung BarcodeDetector otomatis; masukkan nomor manual.', 'info');
            }
          } catch (err) { toast('Izin kamera ditolak: ' + err.message, 'danger'); }
        }

        box.querySelector('#ck-scan-btn').addEventListener('click', startScanner);
        const origClose = close;
        STATE.activeModalClose = function () {
          if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
          origClose();
        };
        if (startCamera) startScanner();
      }
    });
  }

  function renderLaporan() {
    renderSkeletonView('Laporan & Rekap');
    global.Api.swr('laporan.data', {}, draw).then(function (r) { draw(r.data); });

    function draw(data) {
      if (STATE.route !== 'laporan') return;
      const rows = (data && data.rows) || [];
      const ch = (data && data.charts) || {};
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head">
          <div><h1 style="font-size:22px;">Laporan & Rekap</h1></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" id="lap-csv">⬇ Unduh Excel (CSV)</button>
            <button type="button" class="btn btn-primary btn-sm" id="lap-pdf">📄 Unduh PDF (QR HMAC)</button>
          </div>
        </div>
        <div class="kpi-grid">
          <div class="glass-card kpi-card"><div class="muted" style="font-size:12px;">Ekspedisi ≤ 7 Hari</div><div class="kpi-num text-ok">${(ch.slaEkspedisi && ch.slaEkspedisi.tepatWaktu) || 0}</div></div>
          <div class="glass-card kpi-card"><div class="muted" style="font-size:12px;">Belum Tanda Terima > 7h</div><div class="kpi-num text-danger">${(ch.slaEkspedisi && ch.slaEkspedisi.belumTerimaOver7) || 0}</div></div>
          <div class="glass-card kpi-card"><div class="muted" style="font-size:12px;">Legalitas Berlaku</div><div class="kpi-num text-ok">${(ch.legalitas && ch.legalitas.BERLAKU) || 0}</div></div>
          <div class="glass-card kpi-card"><div class="muted" style="font-size:12px;">Legalitas Segera/Expired</div><div class="kpi-num text-warn">${((ch.legalitas && ch.legalitas.SEGERA) || 0) + ((ch.legalitas && ch.legalitas.KEDALUWARSA) || 0)}</div></div>
        </div>
        <div class="glass-card panel">
          <div class="filter-bar">
            <input type="search" id="lap-q" class="input" placeholder="Cari nomor, perihal, mitra…">
            <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="lap-nobukti"> Hanya tanpa bukti</label>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Kategori</th><th>Nomor</th><th>Tanggal</th><th>Perihal</th><th>Mitra</th><th>Status</th><th>Bukti</th></tr></thead>
              <tbody id="lap-tbody"></tbody>
            </table>
          </div>
        </div>
      `;

      let currentFiltered = rows;
      function fill() {
        const q = main.querySelector('#lap-q').value.toLowerCase();
        const nb = main.querySelector('#lap-nobukti').checked;
        currentFiltered = rows.filter(function (r) {
          if (nb && r.bukti > 0) return false;
          if (!q) return true;
          return [r.nomor, r.judul, r.mitra, r.status].join(' ').toLowerCase().indexOf(q) !== -1;
        });
        main.querySelector('#lap-tbody').innerHTML = currentFiltered.map(function (r) {
          return '<tr><td>' + esc(r.kategori) + '</td><td class="mono text-cyan">' + esc(r.nomor) + '</td><td>' + esc(r.tanggal) + '</td><td>' + esc(r.judul) + '</td><td>' + esc(r.mitra) + '</td><td>' + statusPill(r.status) + '</td><td>' + (r.bukti > 0 ? 'Ada (' + r.bukti + ')' : 'Belum') + '</td></tr>';
        }).join('');
      }
      fill();
      main.querySelector('#lap-q').addEventListener('input', fill);
      main.querySelector('#lap-nobukti').addEventListener('change', fill);

      main.querySelector('#lap-csv').addEventListener('click', function () {
        const header = ['Kategori', 'Nomor', 'Tanggal', 'Perihal', 'Mitra', 'Status', 'Bukti'];
        const csvLines = [header.join(',')].concat(currentFiltered.map(function (r) {
          return [r.kategori, r.nomor, r.tanggal, r.judul, r.mitra, r.status, r.bukti].map(function (c) {
            return '"' + String(c || '').replace(/"/g, '""') + '"';
          }).join(',');
        }));
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
        a.download = 'laporan-earsip-' + getLocalDateIso_() + '.csv';
        a.click();
      });

      main.querySelector('#lap-pdf').addEventListener('click', async function () {
        try {
          const meta = await global.Api.call('report.signPdf', { judul: 'Laporan Rekap e-Arsip' });
          global.LaporanPdf.generateReportPdf(meta, currentFiltered, 'Laporan Rekap Surat & Arsip');
        } catch (err) { toast(err.message, 'danger'); }
      });
    }
  }

  function renderLogAktivitas() {
    renderSkeletonView('Log Aktivitas');
    global.Api.call('log.list', {}).then(function (data) {
      if (STATE.route !== 'log') return;
      const items = data.items || [];
      document.getElementById('app-main').innerHTML = `
        <div class="panel-head"><h1 style="font-size:22px;">Log Aktivitas (Audit Trail)</h1></div>
        <div class="glass-card panel">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Waktu</th><th>Pelaku</th><th>Aksi</th><th>Entitas</th><th>Ringkasan</th></tr></thead>
              <tbody>
                ${items.map(function (l) {
                  return '<tr><td class="mono" style="font-size:11.5px;">' + esc(String(l.waktu).slice(0, 19).replace('T', ' ')) + '</td><td>' + esc(l.nama_pelaku) + '</td><td><span class="pill pill-cyan">' + esc(l.aksi) + '</span></td><td class="mono">' + esc(l.entitas) + '</td><td style="font-size:12px;">' + esc(l.ringkasan) + '</td></tr>';
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    });
  }

  // ========================================================================
  // 9. PENGATURAN, PENGGUNA (USR-01), RAHASIA, PRINTER & MIGRASI (SUPER ADMIN)
  // ========================================================================
  function renderPengaturan() {
    renderSkeletonView('Pengaturan & Master Data');
    Promise.all([
      global.Api.call('settings.get', {}),
      global.Api.call('users.list', {}),
      global.Api.call('settings.getSecrets', {})
    ]).then(function (arr) {
      if (STATE.route !== 'pengaturan') return;
      const cfgData = arr[0];
      const users = arr[1].items || [];
      const secrets = arr[2] || {};
      const st = cfgData.settings || {};
      const main = document.getElementById('app-main');

      main.innerHTML = `
        <div class="panel-head"><h1 style="font-size:22px;">Pengaturan & Master Data (Super Admin)</h1></div>
        <div class="tabs">
          <button type="button" class="tab-btn active" data-pg-tab="users">Pengguna (${users.length})</button>
          <button type="button" class="tab-btn" data-pg-tab="brand">Branding & Sistem</button>
          <button type="button" class="tab-btn" data-pg-tab="secrets">Kunci Rahasia</button>
          <button type="button" class="tab-btn" data-pg-tab="migrasi">Migrasi Database</button>
        </div>
        <div id="pg-body" class="glass-card panel"></div>
      `;

      const body = main.querySelector('#pg-body');
      function show(tab) {
        main.querySelectorAll('[data-pg-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-pg-tab') === tab); });
        if (tab === 'users') {
          body.innerHTML = `
            <div class="panel-head"><strong>Manajemen Pengguna (Khusus Super Admin)</strong><button type="button" class="btn btn-primary btn-sm" id="usr-add">+ Tambah Pengguna</button></div>
            <div class="table-wrap"><table><thead><tr><th>Nama</th><th>Username</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
              ${users.map(function (u) {
                return '<tr><td>' + esc((u.sapaan ? u.sapaan + ' ' : '') + u.nama) + '</td><td class="mono">' + esc(u.username) + '</td><td>' + esc(u.email) + '</td><td>' + esc(u.peran) + '</td><td>' + statusPill(u.status) + '</td><td><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn btn-secondary btn-sm" data-u-reset="' + u.id_pengguna + '">Reset Sandi</button><button type="button" class="btn btn-danger btn-sm" data-u-del="' + u.id_pengguna + '">Hapus</button></div></td></tr>';
              }).join('')}
            </tbody></table></div>
          `;
          body.querySelector('#usr-add').addEventListener('click', function () {
            openModal({
              title: 'Tambah Pengguna Baru',
              html: `
                <form id="u-add-form">
                  <div style="display:grid;grid-template-columns:100px 1fr;gap:10px;">
                    <div class="field-group"><label class="field-label">Sapaan</label><select id="ua-sap" class="input"><option>Bu</option><option>Pak</option><option>Mas</option><option>Mbak</option></select></div>
                    <div class="field-group"><label class="field-label">Nama Lengkap *</label><input id="ua-nama" class="input" required></div>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                    <div class="field-group"><label class="field-label">Username *</label><input id="ua-user" class="input" required></div>
                    <div class="field-group"><label class="field-label">Email *</label><input id="ua-email" type="email" class="input" required></div>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                    <div class="field-group"><label class="field-label">Peran *</label><select id="ua-role" class="input"><option>Admin</option><option>Staf</option><option>Keuangan</option><option>Pimpinan</option><option>Super Admin</option></select></div>
                    <div class="field-group"><label class="field-label">Sandi Sementara (≥10) *</label><input id="ua-pw" class="input" minlength="10" required></div>
                  </div>
                  <button type="submit" class="btn btn-primary" style="width:100%;">Buat Pengguna</button>
                </form>
              `,
              onMount: function (box, close) {
                box.querySelector('#u-add-form').addEventListener('submit', async function (e) {
                  e.preventDefault();
                  try {
                    await global.Api.call('users.create', {
                      sapaan: box.querySelector('#ua-sap').value,
                      nama: box.querySelector('#ua-nama').value,
                      username: box.querySelector('#ua-user').value,
                      email: box.querySelector('#ua-email').value,
                      peran: box.querySelector('#ua-role').value,
                      password: box.querySelector('#ua-pw').value
                    });
                    close();
                    toast('Pengguna baru ditambahkan (wajib ganti sandi saat login pertama).', 'ok');
                    renderPengaturan();
                  } catch (err) { toast(err.message, 'danger'); }
                });
              }
            });
          });
          body.querySelectorAll('[data-u-reset]').forEach(function (b) {
            b.addEventListener('click', async function () {
              const res = await global.Api.call('users.resetPassword', { id_pengguna: b.getAttribute('data-u-reset') });
              alert('Sandi sementara baru (catat sekali): ' + res.tempPassword);
            });
          });
          body.querySelectorAll('[data-u-del]').forEach(function (b) {
            b.addEventListener('click', async function () {
              if (!confirm('Hapus pengguna ini? Sesi login aktif akan langsung diakhiri.')) return;
              if (!confirm('Konfirmasi kedua: yakin menghapus permanen akses pengguna ini?')) return;
              try {
                await global.Api.call('users.update', { id_pengguna: b.getAttribute('data-u-del'), status: 'DIHAPUS' });
                toast('Pengguna dihapus & sesi dicabut seketika.', 'ok');
                renderPengaturan();
              } catch (err) { toast(err.message, 'danger'); }
            });
          });
        } else if (tab === 'brand') {
          body.innerHTML = `
            <form id="pg-set-form">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div class="field-group"><label class="field-label">Nama Aplikasi</label><input class="input" name="APP_NAME" value="${esc(st.APP_NAME)}"></div>
                <div class="field-group"><label class="field-label">Tagline</label><input class="input" name="APP_TAGLINE" value="${esc(st.APP_TAGLINE)}"></div>
                <div class="field-group"><label class="field-label">Nama Perusahaan</label><input class="input" name="COMPANY_NAME" value="${esc(st.COMPANY_NAME)}"></div>
                <div class="field-group"><label class="field-label">Singkatan (Nomor Surat)</label><input class="input" name="COMPANY_SHORT" value="${esc(st.COMPANY_SHORT)}"></div>
                <div class="field-group"><label class="field-label">Format Nomor Surat Keluar</label><input class="input mono" name="FORMAT_NOMOR_KELUAR" value="${esc(st.FORMAT_NOMOR_KELUAR)}"></div>
                <div class="field-group"><label class="field-label">Sertakan Perihal di QR</label><select class="input" name="BARCODE_SERTAKAN_PERIHAL"><option value="TRUE" ${st.BARCODE_SERTAKAN_PERIHAL === 'TRUE' ? 'selected' : ''}>TRUE</option><option value="FALSE" ${st.BARCODE_SERTAKAN_PERIHAL === 'FALSE' ? 'selected' : ''}>FALSE</option></select></div>
                <div class="field-group"><label class="field-label">Google Login Aktif</label><select class="input" name="GOOGLE_LOGIN_AKTIF"><option value="TRUE" ${st.GOOGLE_LOGIN_AKTIF === 'TRUE' ? 'selected' : ''}>TRUE</option><option value="FALSE" ${st.GOOGLE_LOGIN_AKTIF === 'FALSE' ? 'selected' : ''}>FALSE</option></select></div>
              </div>
              <button type="submit" class="btn btn-primary">Simpan Pengaturan</button>
            </form>
          `;
          body.querySelector('#pg-set-form').addEventListener('submit', async function (e) {
            e.preventDefault();
            const obj = {};
            new FormData(e.target).forEach(function (v, k) { obj[k] = v; });
            await global.Api.call('settings.save', { settings: obj });
            clearSwrCacheSafe_();
            toast('Pengaturan disimpan.', 'ok');
          });
        } else if (tab === 'secrets') {
          body.innerHTML = `
            <p class="muted" style="margin-top:0;">Kunci sensitif tersimpan eksklusif di Script Properties Google Apps Script dan tidak pernah dikirim mentah ke browser.</p>
            <form id="pg-sec-form">
              ${['FONNTE_TOKEN', 'GOOGLE_CLIENT_ID'].map(function (k) {
                const info = secrets[k] || {};
                return '<div class="field-group"><label class="field-label">' + k + ' (' + (info.ada ? 'Terisi: ' + esc(info.samaran) : 'Kosong') + ')</label><input class="input" name="' + k + '" placeholder="Biarkan kosong jika tidak diubah, atau __HAPUS__ untuk hapus"></div>';
              }).join('')}
              <button type="submit" class="btn btn-primary">Simpan Kunci Rahasia</button>
            </form>
          `;
          body.querySelector('#pg-sec-form').addEventListener('submit', async function (e) {
            e.preventDefault();
            const obj = {};
            new FormData(e.target).forEach(function (v, k) { if (v) obj[k] = v; });
            await global.Api.call('settings.saveSecrets', { secrets: obj });
            toast('Script Properties diperbarui.', 'ok');
            renderPengaturan();
          });
        } else if (tab === 'migrasi') {
          body.innerHTML = `
            <p class="muted" style="margin-top:0;">Migrasi database aman 3 langkah: <strong>1. Pindai → 2. Uji Tanpa Tulis (Dry-Run) → 3. Jalankan Idempoten</strong>.</p>
            <div class="field-group"><label class="field-label">ID / URL Spreadsheet Lama</label><input id="mg-ssid" class="input" placeholder="Tempel ID atau URL Google Spreadsheet lama"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
              <button type="button" class="btn btn-secondary" id="mg-scan">1. Pindai</button>
              <button type="button" class="btn btn-secondary" id="mg-dry">2. Uji Tanpa Tulis</button>
              <button type="button" class="btn btn-primary" id="mg-run">3. Jalankan Migrasi</button>
            </div>
            <pre id="mg-out" class="glass-card mono" style="padding:12px;font-size:12px;overflow:auto;">Hasil pindai akan tampil di sini…</pre>
          `;
          const out = body.querySelector('#mg-out');
          body.querySelector('#mg-scan').addEventListener('click', async function () {
            const res = await global.Api.call('migrasi.scan', { sourceId: body.querySelector('#mg-ssid').value });
            out.textContent = JSON.stringify(res, null, 2);
          });
          body.querySelector('#mg-dry').addEventListener('click', async function () {
            const res = await global.Api.call('migrasi.dryRun', { sourceId: body.querySelector('#mg-ssid').value });
            out.textContent = JSON.stringify(res, null, 2);
          });
          body.querySelector('#mg-run').addEventListener('click', async function () {
            if (!confirm('Jalankan migrasi data sekarang?')) return;
            const res = await global.Api.call('migrasi.run', { sourceId: body.querySelector('#mg-ssid').value });
            clearSwrCacheSafe_();
            out.textContent = JSON.stringify(res, null, 2);
            toast('Migrasi selesai & penomoran otomatis disinkronkan.', 'ok');
          });
        }
      }

      main.querySelectorAll('[data-pg-tab]').forEach(function (b) {
        b.addEventListener('click', function () { show(b.getAttribute('data-pg-tab')); });
      });
      show('users');
    });
  }

  // ========================================================================
  // 10. INISIALISASI APLIKASI & EVENT LISTENERS
  // ========================================================================
  async function init() {
    applyTheme(localStorage.getItem('earsip_theme') || 'dark');

    document.getElementById('btn-theme-landing').addEventListener('click', toggleTheme);
    document.getElementById('btn-theme-app').addEventListener('click', toggleTheme);
    document.querySelectorAll('[data-open-login]').forEach(function (btn) {
      btn.addEventListener('click', openLoginModal);
    });

    document.getElementById('btn-open-cari').addEventListener('click', function () { openCariKilatModal(false); });
    document.getElementById('btn-open-qr-scan').addEventListener('click', function () { openCariKilatModal(true); });
    document.getElementById('mnav-search').addEventListener('click', function () { openCariKilatModal(false); });
    document.getElementById('btn-sidebar-catat').addEventListener('click', openCatatCepatModal);
    document.getElementById('mnav-catat').addEventListener('click', openCatatCepatModal);
    document.getElementById('btn-notif-bell').addEventListener('click', function () { navigate('radar'); });

    document.getElementById('btn-mobile-menu').addEventListener('click', function () {
      document.getElementById('sidebar').classList.toggle('open');
    });
    document.getElementById('mnav-menu').addEventListener('click', function () {
      document.getElementById('sidebar').classList.toggle('open');
    });
    document.querySelectorAll('.mobile-bottom-nav [data-route]').forEach(function (b) {
      b.addEventListener('click', function () { navigate(b.getAttribute('data-route')); });
    });

    document.getElementById('btn-user-menu').addEventListener('click', function () {
      openModal({
        title: 'Profil Akun',
        html: `
          <p><strong>${esc(STATE.user.nama)}</strong> (${esc(STATE.user.peran)})</p>
          <p class="muted">${esc(STATE.user.email)}</p>
          <div style="display:flex;gap:10px;margin-top:16px;">
            <button type="button" class="btn btn-secondary" id="um-chg-pw">🔑 Ganti Sandi</button>
            <button type="button" class="btn btn-danger" id="um-logout">Keluar</button>
          </div>
        `,
        onMount: function (box, close) {
          box.querySelector('#um-chg-pw').addEventListener('click', function () {
            close();
            openForceChangePasswordModal(true);
          });
          box.querySelector('#um-logout').addEventListener('click', async function () {
            try { await global.Api.call('auth.logout', {}); } catch (e) {}
            global.Api.setSession(null);
            clearSwrCacheSafe_();
            global.Api.stopAdaptivePolling();
            close();
            document.getElementById('app-shell').classList.add('hidden');
            document.getElementById('landing-view').classList.remove('hidden');
          });
        }
      });
    });

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && STATE.user) {
        e.preventDefault();
        openCariKilatModal(false);
      }
      if (e.key === 'Escape') closeModal();
    });

    global.addEventListener('online', function () {
      global.Api.syncOfflineDrafts(function () {
        toast('Sinyal pulih — draf offline tersinkronisasi!', 'ok');
      });
    });

    global.addEventListener('earsip:unauthorized', function (e) {
      global.Api.stopAdaptivePolling();
      document.getElementById('app-shell').classList.add('hidden');
      document.getElementById('landing-view').classList.remove('hidden');
      toast((e.detail && e.detail.message) || 'Sesi berakhir.', 'warn');
    });

    // Cek verifikasi QR publik via hash (#verifikasi= / #kwitansi=)
    const hash = window.location.hash || '';
    if (hash.indexOf('#verifikasi=') === 0 || hash.indexOf('#kwitansi=') === 0) {
      const kode = decodeURIComponent(hash.split('=')[1] || '');
      try {
        const res = await global.Api.call('verifikasi', { kode: kode });
        openModal({
          title: 'Verifikasi Keaslian Dokumen',
          html: '<div class="pill pill-ok">✅ TERVERIFIKASI SAH</div><p style="margin-top:12px;">Nomor: <strong class="mono">' + esc(res.nomor) + '</strong></p><p class="muted">' + esc(res.pesan) + '</p>'
        });
      } catch (err) {
        openModal({ title: 'Verifikasi Gagal', html: '<div class="pill pill-danger">⛔ TIDAK VALID</div><p>' + esc(err.message) + '</p>' });
      }
    }

    if (global.Api.isConfigured()) {
      global.Api.call('auth.config', {}).then(function (cfg) {
        STATE.config = cfg;
        applyBranding(cfg);
      }).catch(function () {});

      const existing = global.Api.getSession();
      if (existing && existing.token) {
        try {
          const me = await global.Api.call('auth.me', {});
          STATE.user = me.user;
          STATE.config = me.config;
          applyBranding(me.config);
          await enterWorkspace();
        } catch (e) {
          global.Api.setSession(null);
        }
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
