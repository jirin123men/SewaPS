import { auth, db, authReady } from './firebase-init.js';

import {
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';

const $ = id => document.getElementById(id);
const money = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;',
  '<':'&lt;',
  '>':'&gt;',
  '"':'&quot;',
  "'":'&#39;'
}[c]));

let unitCache = new Map();

function errorMessage(error) {
  const messages = {
    'auth/invalid-credential': 'Email atau password salah.',
    'auth/invalid-email': 'Format email tidak valid.',
    'auth/user-not-found': 'Akun administrator tidak ditemukan.',
    'auth/wrong-password': 'Password lama salah.',
    'auth/weak-password': 'Password baru terlalu lemah.',
    'auth/requires-recent-login': 'Silakan login ulang sebelum mengganti password.',
    'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi nanti.',
    'permission-denied': 'Akses ditolak. Periksa dokumen admin dan Firestore Rules.',
    'unavailable': 'Firebase sedang tidak tersedia. Periksa koneksi internet.'
  };

  return messages[error.code] || error.message || 'Terjadi kesalahan.';
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 2600);
}

function todayLocal() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
}

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.hidden = true);
  $(page + 'Page').hidden = false;

  document.querySelectorAll('.nav').forEach(b =>
    b.classList.toggle('active', b.dataset.page === page)
  );

  const names = {
    dashboard:'Dashboard',
    units:'Data PlayStation',
    bookings:'Booking & Transaksi',
    public:'Booking Pelanggan',
    settings:'Keamanan Akun'
  };

  $('pageTitle').textContent = names[page] || 'SewaPS';
  $('sidebar').classList.remove('open');

  if (page === 'dashboard') loadDashboard().catch(e => toast(errorMessage(e)));
  if (page === 'units') loadUnits().catch(e => toast(errorMessage(e)));
  if (page === 'bookings') loadBookings().catch(e => toast(errorMessage(e)));
  if (page === 'public') loadBookingUnits().catch(e => toast(errorMessage(e)));
}

async function verifyAdmin(user) {
  const adminRef = doc(db, 'admins', user.uid);
  const adminSnap = await getDoc(adminRef);

  if (!adminSnap.exists()) {
    await signOut(auth);
    throw new Error('Akun ini belum terdaftar sebagai administrator SewaPS.');
  }

  return adminSnap.data();
}

async function checkLogin() {
  await authReady;

  const user = auth.currentUser;

  if (!user) {
    $('loginView').hidden = false;
    $('adminView').hidden = true;
    $('logout').hidden = true;
    return;
  }

  try {
    await verifyAdmin(user);
    startRealtimeNotifications();

    $('loginView').hidden = true;
    $('adminView').hidden = false;
    $('logout').hidden = false;
    $('adminName').textContent = user.email || 'Admin';

    showPage('dashboard');
  } catch (error) {
    $('loginView').hidden = false;
    $('adminView').hidden = true;
    $('logout').hidden = true;
    $('loginError').textContent = errorMessage(error);
  }
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginError').textContent = '';

  const email = $('username').value.trim();
  const password = $('password').value;

  try {
    await authReady;
    const result = await signInWithEmailAndPassword(auth, email, password);
    await verifyAdmin(result.user);
    startRealtimeNotifications();

    $('adminName').textContent = result.user.email || 'Admin';
    $('loginView').hidden = true;
    $('adminView').hidden = false;
    $('logout').hidden = false;
    $('password').value = '';

    showPage('dashboard');
    toast('Login berhasil');
  } catch (error) {
    $('loginError').textContent = errorMessage(error);
  }
});

$('logout').onclick = async () => {
  try {
    if (stopBookingWatch) stopBookingWatch();
    if (stopNotificationWatch) stopNotificationWatch();
    stopBookingWatch = null;
    stopNotificationWatch = null;
    await signOut(auth);
    $('adminView').hidden = true;
    $('loginView').hidden = false;
    $('logout').hidden = true;
    $('password').value = '';
    toast('Kamu sudah keluar');
  } catch (error) {
    toast(errorMessage(error));
  }
};

document.querySelectorAll('.nav').forEach(b =>
  b.addEventListener('click', () => showPage(b.dataset.page))
);

document.querySelectorAll('[data-goto]').forEach(b =>
  b.addEventListener('click', () => showPage(b.dataset.goto))
);

$('menu').onclick = () => $('sidebar').classList.toggle('open');


// ===== NOTIFIKASI REAL-TIME SEWAPS =====
let stopBookingWatch = null;
let stopNotificationWatch = null;
let notificationCache = [];
let knownBookingIds = new Set();
let bookingWatchReady = false;
let soundEnabled = localStorage.getItem("sewaps_sound_enabled") === "true";

const voiceFiles = {
  booking: "booking-baru.mp3",
  payment: "pembayaran-lunas.mp3",
  confirmed: "booking-dikonfirmasi.mp3",
  start: "mulai-bermain.mp3",
  extend: "sisa-15-menit.mp3",
  warning15: "sisa-15-menit.mp3",
  timeup: "waktu-habis.mp3",
  finish: "sesi-selesai.mp3"
};


function playVoice(type) {
  if (!soundEnabled) return;

  if (!("speechSynthesis" in window)) {
    toast("Browser belum mendukung suara otomatis.");
    return;
  }

  const messages = {
    booking: "Perhatian. Ada booking PlayStation baru masuk.",
    payment: "Pembayaran pelanggan berhasil dilunasi.",
    confirmed: "Booking pelanggan telah dikonfirmasi.",
    start: "Sesi bermain PlayStation telah dimulai.",
    extend: "Peringatan. Waktu bermain tersisa lima belas menit.",
    warning15: "Peringatan. Waktu bermain tersisa lima belas menit.",
    timeup: "Waktu bermain telah habis.",
    finish: "Sesi bermain telah selesai."
  };

  const message = messages[type];
  if (!message) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(message);
  speech.lang = "id-ID";
  speech.rate = 0.9;
  speech.pitch = 1;

  window.speechSynthesis.speak(speech);
}

async function saveSystemNotification(title, message, type, bookingId) {
  const data = {
    title,
    message,
    type,
    read: false,
    created_at: serverTimestamp()
  };

  if (bookingId) data.booking_id = bookingId;

  await addDoc(collection(db, "notifications"), data);

  await addDoc(collection(db, "activity_logs"), {
    actor: auth.currentUser?.email || "Admin",
    action: type,
    description: message,
    ...(bookingId ? { booking_id: bookingId } : {}),
    created_at: serverTimestamp()
  });
}

function renderNotifications() {
  const unread = notificationCache.filter(n => !n.read).length;
  $("notificationCount").textContent = unread > 99 ? "99+" : unread;

  $("notificationList").innerHTML = notificationCache.length
    ? notificationCache.slice(0, 30).map(n => {
        const date = n.created_at?.toDate?.();
        const dateText = date
          ? date.toLocaleString("id-ID")
          : "Baru saja";

        return `
          <div class="notification-item ${n.read ? "" : "unread"}">
            <strong>${esc(n.title || "Notifikasi")}</strong>
            <div>${esc(n.message || "")}</div>
            <small>${esc(dateText)}</small>
          </div>`;
      }).join("")
    : '<div class="notification-item">Belum ada notifikasi.</div>';
}

function startRealtimeNotifications() {
  if (stopBookingWatch) stopBookingWatch();
  if (stopNotificationWatch) stopNotificationWatch();

  bookingWatchReady = false;
  knownBookingIds = new Set();

  stopNotificationWatch = onSnapshot(
    collection(db, "notifications"),
    snapshot => {
      notificationCache = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      })).sort((a, b) =>
        (b.created_at?.toMillis?.() || 0) -
        (a.created_at?.toMillis?.() || 0)
      );

      renderNotifications();
    },
    error => toast("Notifikasi: " + errorMessage(error))
  );

  stopBookingWatch = onSnapshot(
    collection(db, "bookings"),
    async snapshot => {
      if (!bookingWatchReady) {
        snapshot.docs.forEach(item => knownBookingIds.add(item.id));
        bookingWatchReady = true;
        return;
      }

      for (const change of snapshot.docChanges()) {
        if (change.type !== "added") continue;

        const bookingId = change.doc.id;
        if (knownBookingIds.has(bookingId)) continue;
        knownBookingIds.add(bookingId);

        const booking = change.doc.data();
        const message =
          `Booking baru dari ${booking.customer_name || "Pelanggan"} ` +
          `untuk ${booking.unit_name || "unit PlayStation"}.`;

        try {
          await saveSystemNotification(
            "Booking baru masuk",
            message,
            "booking_baru",
            bookingId
          );
          playVoice("booking");
        } catch (error) {
          console.error("Gagal menyimpan notifikasi:", error);
        }
      }
    },
    error => toast("Pemantauan booking: " + errorMessage(error))
  );
}

$("notificationButton")?.addEventListener("click", () => {
  $("notificationPanel").hidden = !$("notificationPanel").hidden;
});

$("closeNotifications")?.addEventListener("click", () => {
  $("notificationPanel").hidden = true;
});

$("markNotificationsRead")?.addEventListener("click", async () => {
  try {
    const unread = notificationCache.filter(n => !n.read);
    await Promise.all(unread.map(n =>
      updateDoc(doc(db, "notifications", n.id), { read: true })
    ));
    toast("Semua notifikasi sudah dibaca.");
  } catch (error) {
    toast(errorMessage(error));
  }
});

$("enableSound")?.addEventListener("click", () => {
  soundEnabled = true;
  localStorage.setItem("sewaps_sound_enabled", "true");
  $("enableSound").textContent = "🔊 Suara Aktif";
  toast("Suara notifikasi berhasil diaktifkan.");
});

$("testSound")?.addEventListener("click", () => {
  if (!soundEnabled) {
    toast("Tekan Aktifkan Suara terlebih dahulu.");
    return;
  }
  playVoice("booking");
});

if (soundEnabled && $("enableSound")) {
  $("enableSound").textContent = "🔊 Suara Aktif";
}


async function getBookings() {
  const snap = await getDocs(collection(db, 'bookings'));

  return snap.docs.map(item => ({
    id: item.id,
    ...item.data()
  })).sort((a, b) => {
    const ta = a.created_at?.toMillis?.() || 0;
    const tb = b.created_at?.toMillis?.() || 0;
    return tb - ta;
  });
}

async function getUnits() {
  const snap = await getDocs(collection(db, 'units'));

  const units = snap.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));

  unitCache = new Map(units.map(unit => [unit.id, unit]));
  return units;
}


async function loadActivityLogs() {
  const target = $("activityLogList");
  if (!target) return;

  const snapshot = await getDocs(collection(db, "activity_logs"));
  const logs = snapshot.docs
    .map(item => ({ id: item.id, ...item.data() }))
    .sort((a, b) =>
      (b.created_at?.toMillis?.() || 0) -
      (a.created_at?.toMillis?.() || 0)
    )
    .slice(0, 15);

  target.innerHTML = logs.length
    ? logs.map(log => {
        const date = log.created_at?.toDate?.();
        const dateText = date
          ? date.toLocaleString("id-ID")
          : "Baru saja";
        const bookingText = log.booking_id
          ? `Booking #${esc(log.booking_id.slice(0, 8))}`
          : "Aktivitas sistem";

        return `
          <div class="activity-log-item">
            <div>
              <strong>${esc(log.description || log.action || "Aktivitas")}</strong>
              <small>${esc(bookingText)} · ${esc(log.actor || "Admin")}</small>
            </div>
            <time>${esc(dateText)}</time>
          </div>`;
      }).join("")
    : '<div class="notification-item">Belum ada riwayat aktivitas.</div>';
}

async function loadDashboard() {
  const [bookings, units] = await Promise.all([
    getBookings(),
    getUnits()
  ]);

  await loadActivityLogs();

  const revenue = bookings
    .filter(b => b.payment_status === 'lunas')
    .reduce((sum, b) => sum + Number(b.total || 0), 0);

  const pending = bookings.filter(
    b => b.booking_status === 'menunggu'
  ).length;

  $('statBookings').textContent = bookings.length;
  $('statRevenue').textContent = money(revenue);
  $('statPending').textContent = pending;
  $('statUnits').textContent = units.length;

  $('recentBookings').innerHTML = tableBookings(
    bookings.slice(0, 5),
    false
  );
}


function timerText(ms) {
  if (ms <= 0) return "WAKTU HABIS";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return [h, m, sec].map(n => String(n).padStart(2, "0")).join(":");
}

function tableBookings(rows, actions) {
  if (!rows.length) {
    return '<div class="empty">Belum ada booking.</div>';
  }

  return `<table>
    <thead><tr>
      <th>ID</th>
      <th>Pelanggan</th>
      <th>Unit</th>
      <th>Jadwal</th>
      <th>Total</th>
      <th>Status</th>
      <th>Timer</th>
      ${actions ? '<th>Aksi</th>' : ''}
    </tr></thead>
    <tbody>
    ${rows.map(b => {
      const end = b.ends_at?.toMillis?.() || 0;
      const session = b.session_status || "menunggu";

      let timer = "Belum dimulai";
      if (session === "berjalan") {
        timer = `<strong data-timer="${end}" data-booking-id="${esc(b.id)}">${timerText(end - Date.now())}</strong>`;
      } else if (session === "selesai") {
        timer = "Sesi selesai";
      }

      let buttons = "";
      if (actions) {
        buttons += `
          <button class="action" data-booking-id="${esc(b.id)}"
            data-status="dikonfirmasi" data-payment="${esc(b.payment_status)}">
            Konfirmasi
          </button>`;

        if (session === "berjalan") {
          buttons += `
            <button class="action" data-session-action="extend"
              data-booking-id="${esc(b.id)}">Tambah Waktu</button>
            <button class="action" data-session-action="finish"
              data-booking-id="${esc(b.id)}">Selesaikan Sesi</button>`;
        } else if (session !== "selesai" &&
                   b.booking_status === "dikonfirmasi") {
          buttons += `
            <button class="action" data-session-action="start"
              data-booking-id="${esc(b.id)}">Mulai Bermain</button>`;
        }

        buttons += `
          <button class="action" data-booking-id="${esc(b.id)}"
            data-status="dibatalkan" data-payment="${esc(b.payment_status)}">
            Batal
          </button>
          <button class="action" data-booking-id="${esc(b.id)}"
            data-status="${esc(b.booking_status)}" data-payment="lunas">
            Tandai Lunas
          </button>`;
      }

      return `<tr>
        <td>#${esc(b.id.slice(0, 8))}</td>
        <td>${esc(b.customer_name)}<br><small>${esc(b.phone)}</small></td>
        <td>${esc(b.unit_name || b.unit_id)}</td>
        <td>${esc(b.booking_date)}<br>${esc(b.start_time)}
          (${Number(b.duration)} jam)</td>
        <td>${money(b.total)}</td>
        <td>
          <span class="tag ${
            b.booking_status === "selesai" ? "green" :
            b.booking_status === "menunggu" ? "orange" : ""
          }">${esc(b.booking_status)}</span>
          <br><small>${esc(b.payment_status)}</small>
          <br><small>Sesi: ${esc(session)}</small>
        </td>
        <td>${timer}</td>
        ${actions ? `<td>${buttons}</td>` : ""}
      </tr>`;
    }).join("")}
    </tbody>
  </table>`;
}

async function loadBookings() {
  $("bookingList").innerHTML = "<p>Memuat transaksi...</p>";
  const bookings = await getBookings();
  $("bookingList").innerHTML = tableBookings(bookings, true);
  await getUnits();
  if ($("reportTable")) {
    $("reportPeriodLabel").textContent = "Pilih periode laporan, lalu tekan Tampilkan.";
    $("reportTable").innerHTML = "";
    $("reportPS3").textContent = "Rp0";
    $("reportPS4").textContent = "Rp0";
    $("reportTotal").textContent = "Rp0";
    $("reportCount").textContent = "0";
    $("exportExcel").disabled = true;
    $("exportPdf").disabled = true;
  }
  updateBookingTimers();
}

const warned15MinBookings = new Set();
const expiredBookings = new Set();

async function notifyActivity(title, message, type, bookingId, voice) {
  try {
    await saveSystemNotification(title, message, type, bookingId);
    if (voice) playVoice(voice);
  } catch (error) {
    console.error("Gagal menyimpan aktivitas:", error);
  }
}

function updateBookingTimers() {
  document.querySelectorAll("[data-timer]").forEach(el => {
    const end = Number(el.dataset.timer);
    const remaining = end - Date.now();
    const id = el.dataset.bookingId;
    el.textContent = timerText(remaining);

    if (id && remaining > 0 && remaining <= 15 * 60 * 1000 &&
        !warned15MinBookings.has(id)) {
      warned15MinBookings.add(id);
      notifyActivity(
        "Pengingat waktu bermain",
        `Booking #${id.slice(0, 8)} tersisa 15 menit.`,
        "pengingat_15_menit", id, "warning15"
      );
    }

    if (id && remaining <= 0 && !expiredBookings.has(id)) {
      expiredBookings.add(id);
      notifyActivity(
        "Waktu bermain habis",
        `Waktu bermain booking #${id.slice(0, 8)} telah habis.`,
        "waktu_habis", id, "timeup"
      );
    }

    if (remaining <= 0) el.classList.add("tag", "orange");
  });
}

if (window.bookingTimerInterval) {
  clearInterval(window.bookingTimerInterval);
}
window.bookingTimerInterval = setInterval(updateBookingTimers, 1000);

const expiringBookings = new Set();

$("bookingList").addEventListener("click", async e => {
  const sessionButton = e.target.closest("[data-session-action]");
  const button = e.target.closest("[data-booking-id]");
  if (!button) return;

  const id = button.dataset.bookingId;
  const bookingRef = doc(db, "bookings", id);

  try {
    if (sessionButton) {
      const action = sessionButton.dataset.sessionAction;
      const snap = await getDoc(bookingRef);
      if (!snap.exists()) throw new Error("Booking tidak ditemukan.");

      const booking = snap.data();

      if (action === "start") {
        if (booking.booking_status !== "dikonfirmasi") {
          throw new Error("Konfirmasi booking terlebih dahulu.");
        }
        if (booking.session_status === "berjalan") {
          throw new Error("Sesi sudah berjalan.");
        }

        const duration = Number(booking.duration);
        if (!Number.isInteger(duration) || duration < 1) {
          throw new Error("Durasi booking tidak valid.");
        }

        await updateDoc(bookingRef, {
          session_status: "berjalan",
          started_at: serverTimestamp(),
          ends_at: new Date(Date.now() + duration * 3600000)
        });
        await notifyActivity(
          "Sesi bermain dimulai",
          `Sesi ${booking.unit_name || "PlayStation"} untuk ${booking.customer_name || "pelanggan"} telah dimulai.`,
          "sesi_dimulai", id, "start"
        );
        toast("Sesi bermain dimulai!");
      }

      if (action === "extend") {
        if (booking.session_status !== "berjalan") {
          throw new Error("Sesi tidak sedang berjalan.");
        }

        const hours = Number(prompt("Tambah waktu berapa jam? (1-12)", "1"));
        if (!Number.isInteger(hours) || hours < 1 || hours > 12) {
          throw new Error("Masukkan tambahan waktu 1 sampai 12 jam.");
        }

        const currentEnd = booking.ends_at?.toMillis?.();
        if (!currentEnd) throw new Error("Waktu akhir sesi tidak ditemukan.");

        await updateDoc(bookingRef, {
          ends_at: new Date(Math.max(currentEnd, Date.now()) +
            hours * 3600000),
          extra_hours: Number(booking.extra_hours || 0) + hours
        });
        warned15MinBookings.delete(id);
        expiredBookings.delete(id);
        await notifyActivity(
          "Waktu bermain diperpanjang",
          `Durasi booking ${booking.customer_name || id} ditambah ${hours} jam.`,
          "waktu_ditambah", id
        );
        toast("Waktu bermain berhasil ditambah.");
      }

      if (action === "finish") {
        if (!confirm("Selesaikan sesi bermain sekarang?")) return;

        await updateDoc(bookingRef, {
          session_status: "selesai",
          booking_status: "selesai"
        });
        await notifyActivity(
          "Sesi bermain selesai",
          `Sesi bermain ${booking.customer_name || "pelanggan"} telah diselesaikan.`,
          "sesi_selesai", id, "finish"
        );
        toast("Sesi bermain selesai.");
      }

      await loadBookings();
      return;
    }

    const beforeSnap = await getDoc(bookingRef);
    if (!beforeSnap.exists()) throw new Error("Booking tidak ditemukan.");
    const bookingBefore = beforeSnap.data();
    const newStatus = button.dataset.status;
    const newPayment = button.dataset.payment;

    await updateDoc(bookingRef, {
      booking_status: newStatus,
      payment_status: newPayment
    });

    if (newStatus === "dikonfirmasi" &&
        bookingBefore.booking_status !== "dikonfirmasi") {
      await notifyActivity(
        "Booking dikonfirmasi",
        `Booking #${id.slice(0, 8)} telah dikonfirmasi.`,
        "booking_dikonfirmasi", id, "confirmed"
      );
    }

    if (newStatus === "dibatalkan" &&
        bookingBefore.booking_status !== "dibatalkan") {
      await notifyActivity(
        "Booking dibatalkan",
        `Booking #${id.slice(0, 8)} telah dibatalkan.`,
        "booking_dibatalkan", id
      );
    }

    if (newPayment === "lunas" &&
        bookingBefore.payment_status !== "lunas") {
      await notifyActivity(
        "Pembayaran diterima",
        `Pembayaran booking #${id.slice(0, 8)} telah ditandai lunas.`,
        "pembayaran_lunas", id, "payment"
      );
    }

    toast("Transaksi diperbarui");
    await loadBookings();
  } catch (error) {
    toast(errorMessage(error));
  }
});

async function loadUnits() {
  const units = await getUnits();

  $('unitList').innerHTML = units.length ? `
    <table>
      <thead><tr>
        <th>Nama Unit</th>
        <th>Tipe</th>
        <th>Tarif/Jam</th>
        <th>Status</th>
        <th>Aksi</th>
      </tr></thead>
      <tbody>
      ${units.map(u => `
        <tr>
          <td>${esc(u.name)}<br><small>${esc(u.description || '')}</small></td>
          <td>${esc(u.console_type)}</td>
          <td>${money(u.price_per_hour)}</td>
          <td><span class="tag ${u.status === 'tersedia' ? 'green' : 'orange'}">${esc(u.status)}</span></td>
          <td>
            <button class="action" data-edit-unit="${esc(u.id)}">Edit</button>
            <button class="action" data-delete-unit="${esc(u.id)}">Hapus</button>
          </td>
        </tr>
      `).join('')}
      </tbody>
    </table>
  ` : '<p>Belum ada unit.</p>';
}

$('unitList').addEventListener('click', async e => {
  const edit = e.target.closest('[data-edit-unit]');
  const remove = e.target.closest('[data-delete-unit]');

  if (edit) {
    window.editUnit(edit.dataset.editUnit);
  }

  if (remove) {
    await window.deleteUnit(remove.dataset.deleteUnit);
  }
});

window.editUnit = id => {
  const u = unitCache.get(id);
  if (!u) return;

  const f = $('unitForm');
  f.elements.id.value = id;
  f.elements.name.value = u.name || '';
  f.elements.console_type.value = u.console_type || 'PS5';
  f.elements.price_per_hour.value = u.price_per_hour || 0;
  f.elements.status.value = u.status || 'tersedia';
  f.elements.description.value = u.description || '';

  $('modalTitle').textContent = 'Edit Unit';
  $('modal').hidden = false;
};

window.deleteUnit = async id => {
  if (!confirm('Hapus unit ini?')) return;

  try {
    const used = await getDocs(query(
      collection(db, 'bookings'),
      where('unit_id', '==', id)
    ));

    if (!used.empty) {
      toast('Unit memiliki riwayat booking. Nonaktifkan saja.');
      return;
    }

    await deleteDoc(doc(db, 'units', id));
    toast('Unit dihapus');
    await loadUnits();
  } catch (error) {
    toast(errorMessage(error));
  }
};

$('addUnit').onclick = () => {
  $('unitForm').reset();
  $('unitForm').elements.id.value = '';
  $('unitForm').elements.status.value = 'tersedia';
  $('modalTitle').textContent = 'Tambah Unit';
  $('modal').hidden = false;
};

$('closeModal').onclick = () => $('modal').hidden = true;

$('unitForm').addEventListener('submit', async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const b = Object.fromEntries(new FormData(f));
  const id = b.id;
  delete b.id;

  b.name = String(b.name || '').trim();
  b.console_type = String(b.console_type || '').trim();
  b.price_per_hour = Number(b.price_per_hour);
  b.status = b.status || 'tersedia';
  b.description = String(b.description || '').trim();

  if (!b.name || !b.console_type ||
      !Number.isInteger(b.price_per_hour) ||
      b.price_per_hour < 0) {
    toast('Data unit tidak valid');
    return;
  }

  try {
    if (id) {
      await updateDoc(doc(db, 'units', id), b);
    } else {
      await addDoc(collection(db, 'units'), {
        ...b,
        created_at: serverTimestamp()
      });
    }

    $('modal').hidden = true;
    toast('Data unit berhasil disimpan');
    await loadUnits();
  } catch (error) {
    toast(errorMessage(error));
  }
});

async function loadBookingUnits() {
  const availableQuery = query(
    collection(db, 'units'),
    where('status', '==', 'tersedia')
  );

  const snap = await getDocs(availableQuery);

  const units = snap.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));

  $('bookingUnit').innerHTML = units.length
    ? units.map(u => `
      <option value="${esc(u.id)}">
        ${esc(u.name)} — ${money(u.price_per_hour)}/jam
      </option>
    `).join('')
    : '<option value="">Belum ada unit tersedia</option>';
}

$('bookingForm').addEventListener('submit', async e => {
  e.preventDefault();

  const form = e.currentTarget;
  const b = Object.fromEntries(new FormData(form));

  b.customer_name = String(b.customer_name || '').trim();
  b.phone = String(b.phone || '').trim();
  b.duration = Number(b.duration);

  if (!b.customer_name || !b.phone ||
      !b.unit_id || !Number.isInteger(b.duration) ||
      b.duration < 1 || b.duration > 12) {
    $('bookingMessage').innerHTML =
      '<p class="error">Data booking belum lengkap atau tidak valid.</p>';
    return;
  }

  try {
    const unitRef = doc(db, 'units', b.unit_id);
    const unitSnap = await getDoc(unitRef);

    if (!unitSnap.exists() || unitSnap.data().status !== 'tersedia') {
      throw new Error('Unit tidak tersedia.');
    }

    const unit = unitSnap.data();
    const total = Number(unit.price_per_hour) * b.duration;

    const result = await addDoc(collection(db, 'bookings'), {
      customer_name: b.customer_name,
      phone: b.phone,
      unit_id: b.unit_id,
      unit_name: unit.name,
      booking_date: b.booking_date,
      start_time: b.start_time,
      duration: b.duration,
      total,
      payment_method: b.payment_method === 'gateway' ? 'gateway' : 'tunai',
      payment_status: 'belum_bayar',
      booking_status: 'menunggu',
      created_at: serverTimestamp()
    });

    $('bookingMessage').innerHTML =
      `<p class="tag green">Booking #${esc(result.id)} berhasil dibuat. Total ${money(total)}. Menunggu konfirmasi admin.</p>`;

    form.reset();
    $('bookingForm').elements.booking_date.min = todayLocal();

    await loadBookingUnits();

    if (auth.currentUser) {
      await loadDashboard();
    }
  } catch (error) {
    $('bookingMessage').innerHTML =
      `<p class="error">${esc(errorMessage(error))}</p>`;
  }
});

$('bookingForm').elements.booking_date.min = todayLocal();

$('passwordForm').addEventListener('submit', async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const oldPassword = f.elements.old_password.value;
  const newPassword = f.elements.new_password.value;
  const confirmPassword = f.elements.confirm_password.value;

  $('passwordMessage').textContent = '';

  if (newPassword !== confirmPassword) {
    $('passwordMessage').textContent = 'Konfirmasi password tidak sama.';
    return;
  }

  if (newPassword.length < 10) {
    $('passwordMessage').textContent = 'Password baru minimal 10 karakter.';
    return;
  }

  try {
    const user = auth.currentUser;

    if (!user || !user.email) {
      throw new Error('Silakan login kembali.');
    }

    const credential = EmailAuthProvider.credential(
      user.email,
      oldPassword
    );

    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);

    $('passwordMessage').textContent = 'Password berhasil diubah.';
    f.reset();
    toast('Password berhasil diperbarui');
  } catch (error) {
    $('passwordMessage').textContent = errorMessage(error);
  }
});

checkLogin().catch(error => {
  console.error(error);
  toast(errorMessage(error));
});


// ===== LAPORAN TRANSAKSI =====
let currentReportRows = [];
let currentReportRange = { start: "", end: "" };

function reportDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getReportRange() {
  const mode = $("reportPeriod").value;
  const selected = $("reportDate").value || todayLocal();
  const date = new Date(selected + "T12:00:00");
  let start = new Date(date);
  let end = new Date(date);

  if (mode === "week") {
    const day = (date.getDay() + 6) % 7;
    start.setDate(date.getDate() - day);
    end = new Date(start);
    end.setDate(start.getDate() + 6);
  } else if (mode === "month") {
    start = new Date(date.getFullYear(), date.getMonth(), 1);
    end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  } else if (mode === "year") {
    start = new Date(date.getFullYear(), 0, 1);
    end = new Date(date.getFullYear(), 11, 31);
  }

  return {
    start: reportDateString(start),
    end: reportDateString(end)
  };
}

function getConsoleType(booking) {
  const unit = unitCache.get(booking.unit_id);
  const raw = String(unit?.console_type || booking.unit_name || "").toUpperCase();

  if (raw.includes("PS3")) return "PS3";
  if (raw.includes("PS4")) return "PS4";
  return raw.match(/PS\s?[0-5]/)?.[0]?.replace(" ", "") || "Lainnya";
}

function renderBookingReport(bookings) {
  if (!$("reportDate")) return;

  if (!$("reportDate").value) {
    $("reportDate").value = todayLocal();
  }

  const range = getReportRange();
  currentReportRange = range;

  const rows = bookings
    .filter(b =>
      String(b.booking_date || "") >= range.start &&
      String(b.booking_date || "") <= range.end
    )
    .sort((a, b) =>
      String(a.booking_date || "").localeCompare(String(b.booking_date || ""))
    );

  currentReportRows = rows;

  const paid = rows.filter(b => b.payment_status === "lunas");

  const sumType = type => paid
    .filter(b => getConsoleType(b) === type)
    .reduce((sum, b) => sum + Number(b.total || 0), 0);

  $("reportPS3").textContent = money(sumType("PS3"));
  $("reportPS4").textContent = money(sumType("PS4"));
  $("reportTotal").textContent = money(
    paid.reduce((sum, b) => sum + Number(b.total || 0), 0)
  );
  $("reportCount").textContent = paid.length;
  $("reportPeriodLabel").textContent =
    `Periode: ${range.start} sampai ${range.end}`;

  $("reportTable").innerHTML = rows.length ? `
    <table>
      <thead><tr>
        <th>Tanggal</th><th>Pelanggan</th><th>Konsol</th>
        <th>Durasi</th><th>Harga/Jam</th><th>Total</th><th>Pembayaran</th>
      </tr></thead>
      <tbody>
        ${rows.map(b => {
          const unit = unitCache.get(b.unit_id);
          const type = getConsoleType(b);
          const price = Number(unit?.price_per_hour ||
            (Number(b.duration) ? Number(b.total || 0) / Number(b.duration) : 0));

          return `<tr>
            <td>${esc(b.booking_date || "-")}</td>
            <td>${esc(b.customer_name || "-")}</td>
            <td>${esc(type)}</td>
            <td>${Number(b.duration || 0)} jam</td>
            <td>${money(price)}</td>
            <td>${money(b.total)}</td>
            <td><span class="tag ${b.payment_status === "lunas" ? "green" : "orange"}">${esc(b.payment_status || "-")}</span></td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>` : '<div class="empty">Tidak ada transaksi pada periode ini.</div>';
}

async function refreshBookingReport() {
  try {
    renderBookingReport(await getBookings());
  } catch (e) {
    toast(errorMessage(e));
  }
}

$("applyReport")?.addEventListener("click", async () => {
  await refreshBookingReport();
  $("exportExcel").disabled = false;
  $("exportPdf").disabled = false;
});


function reportPeriodName() {
  const names = {
    day: "HARIAN",
    week: "MINGGUAN",
    month: "BULANAN",
    year: "TAHUNAN"
  };
  return names[$("reportPeriod")?.value] || "LAPORAN";
}

function reportPrintDate() {
  return new Date().toLocaleDateString("id-ID", {
    day: "2-digit", month: "long", year: "numeric"
  });
}

function reportExportRows() {
  return currentReportRows.map((b, i) => {
    const unit = unitCache.get(b.unit_id);
    const duration = Number(b.duration || 0);
    const price = Number(unit?.price_per_hour ||
      (duration ? Number(b.total || 0) / duration : 0));

    return [
      i + 1,
      b.booking_date || "-",
      b.customer_name || "-",
      b.phone || "-",
      getConsoleType(b),
      b.unit_name || unit?.name || b.unit_id || "-",
      duration,
      price,
      Number(b.total || 0),
      b.payment_status || "-",
      b.booking_status || "-"
    ];
  });
}

$("exportExcel")?.addEventListener("click", async () => {
  try {
    const XLSX = await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");

    const title = "LAPORAN PENYEWAAN PLAYSTATION";
    const subtitle = `SEWAPS - PLAYSTATION RENTAL | LAPORAN ${reportPeriodName()}`;
    const headers = [
      "No", "Tanggal", "Nama Pelanggan", "WhatsApp", "Konsol",
      "Unit", "Durasi (Jam)", "Harga/Jam (Rp)", "Total (Rp)",
      "Pembayaran", "Status Booking"
    ];

    const data = [
      [title],
      [subtitle],
      [`Periode: ${currentReportRange.start} s.d. ${currentReportRange.end}`],
      [`Tanggal Cetak: ${reportPrintDate()}`],
      [],
      ["RINGKASAN PENDAPATAN"],
      ["Pendapatan PS3", $("reportPS3").textContent],
      ["Pendapatan PS4", $("reportPS4").textContent],
      ["Total Pendapatan Lunas", $("reportTotal").textContent],
      ["Jumlah Transaksi Lunas", Number($("reportCount").textContent || 0)],
      [],
      headers,
      ...reportExportRows()
    ];

    const sheet = XLSX.utils.aoa_to_sheet(data);
    sheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 10 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 10 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 10 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 10 } },
      { s: { r: 5, c: 0 }, e: { r: 5, c: 10 } }
    ];

    sheet["!cols"] = [
      { wch: 6 }, { wch: 14 }, { wch: 24 }, { wch: 18 },
      { wch: 12 }, { wch: 22 }, { wch: 13 }, { wch: 18 },
      { wch: 18 }, { wch: 18 }, { wch: 18 }
    ];
    sheet["!autofilter"] = {
      ref: `A12:K${12 + currentReportRows.length}`
    };
    sheet["!freeze"] = { xSplit: 0, ySplit: 12 };

    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Laporan Penyewaan");

    const summary = XLSX.utils.aoa_to_sheet([
      ["SEWAPS - PLAYSTATION RENTAL"],
      ["RINGKASAN LAPORAN PENYEWAAN"],
      [`Jenis: ${reportPeriodName()}`],
      [`Periode: ${currentReportRange.start} s.d. ${currentReportRange.end}`],
      [`Dicetak: ${reportPrintDate()}`],
      [],
      ["Keterangan", "Nilai"],
      ["Pendapatan PS3", $("reportPS3").textContent],
      ["Pendapatan PS4", $("reportPS4").textContent],
      ["Total Pendapatan Lunas", $("reportTotal").textContent],
      ["Jumlah Transaksi Lunas", Number($("reportCount").textContent || 0)]
    ]);
    summary["!cols"] = [{ wch: 32 }, { wch: 28 }];
    XLSX.utils.book_append_sheet(book, summary, "Ringkasan");

    XLSX.writeFile(
      book,
      `Laporan-SewaPS-${reportPeriodName()}-${currentReportRange.start}-sd-${currentReportRange.end}.xlsx`
    );
  } catch (e) {
    toast("Gagal membuat Excel: " + e.message);
  }
});

$("exportPdf")?.addEventListener("click", () => {
  const w = window.open("", "_blank");

  if (!w) {
    toast("Izinkan pop-up browser untuk mencetak PDF.");
    return;
  }

  const table = $("reportTable").innerHTML || "<p>Tidak ada transaksi.</p>";
  const summary = `
    <div class="summary-grid">
      <div><small>PENDAPATAN PS3</small><strong>${$("reportPS3").textContent}</strong></div>
      <div><small>PENDAPATAN PS4</small><strong>${$("reportPS4").textContent}</strong></div>
      <div><small>TOTAL PENDAPATAN LUNAS</small><strong>${$("reportTotal").textContent}</strong></div>
      <div><small>TRANSAKSI LUNAS</small><strong>${$("reportCount").textContent}</strong></div>
    </div>`;

  w.document.write(`<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan SewaPS ${reportPeriodName()}</title>
<style>
  @page{size:A4 landscape;margin:14mm}
  *{box-sizing:border-box}
  body{font-family:Arial,sans-serif;color:#202033;margin:0;font-size:10px}
  .header{border-bottom:3px solid #4f46a5;padding-bottom:13px;margin-bottom:15px}
  .brand{font-size:25px;font-weight:800;letter-spacing:2px;color:#30286d}
  .tagline{font-size:10px;color:#666;margin-top:4px}
  h1{font-size:17px;margin:17px 0 5px}
  .meta{color:#555;line-height:1.8}
  .summary-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:17px 0}
  .summary-grid div{border:1px solid #ddd;border-left:4px solid #5146a5;padding:10px}
  .summary-grid small{display:block;color:#666;font-size:8px;margin-bottom:7px}
  .summary-grid strong{font-size:14px;color:#30286d}
  table{width:100%;border-collapse:collapse;font-size:9px}
  th,td{border:1px solid #d6d6df;padding:7px 6px;text-align:left}
  th{background:#30286d;color:white;font-weight:700}
  tr:nth-child(even){background:#f4f4f8}
  .signatures{display:flex;justify-content:flex-end;margin-top:35px}
  .signature{width:220px;text-align:center;line-height:1.7}
  .signature-space{height:55px}
  .footer{border-top:1px solid #ddd;margin-top:25px;padding-top:7px;color:#777;font-size:8px}
  @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style>
</head>
<body>
  <div class="header">
    <div class="brand">SEWAPS</div>
    <div class="tagline">PLAYSTATION RENTAL | SISTEM MANAJEMEN PENYEWAAN</div>
  </div>
  <h1>LAPORAN PENYEWAAN PLAYSTATION - ${reportPeriodName()}</h1>
  <div class="meta">
    Periode: ${currentReportRange.start} s.d. ${currentReportRange.end}<br>
    Tanggal cetak: ${reportPrintDate()}
  </div>
  ${summary}
  <h3>DETAIL TRANSAKSI PENYEWAAN</h3>
  ${table}
  <div class="signatures">
    <div class="signature">
      Pengelola / Admin SewaPS
      <div class="signature-space"></div>
      <strong>(________________________)</strong>
    </div>
  </div>
  <div class="footer">
    Dokumen laporan resmi internal SewaPS - Dicetak pada ${reportPrintDate()}
  </div>
  <script>window.onload=()=>window.print();<\/script>
</body>
</html>`);

  w.document.close();
});

if ($("reportDate") && !$("reportDate").value) {
  $("reportDate").value = todayLocal();
}
