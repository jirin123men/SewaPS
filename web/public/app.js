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
  serverTimestamp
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

async function loadDashboard() {
  const [bookings, units] = await Promise.all([
    getBookings(),
    getUnits()
  ]);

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
        timer = `<strong data-timer="${end}">${timerText(end - Date.now())}</strong>`;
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
  updateBookingTimers();
}

function updateBookingTimers() {
  document.querySelectorAll("[data-timer]").forEach(el => {
    const end = Number(el.dataset.timer);
    const remaining = end - Date.now();
    el.textContent = timerText(remaining);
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
        toast("Waktu bermain berhasil ditambah.");
      }

      if (action === "finish") {
        if (!confirm("Selesaikan sesi bermain sekarang?")) return;

        await updateDoc(bookingRef, {
          session_status: "selesai",
          booking_status: "selesai"
        });
        toast("Sesi bermain selesai.");
      }

      await loadBookings();
      return;
    }

    await updateDoc(bookingRef, {
      booking_status: button.dataset.status,
      payment_status: button.dataset.payment
    });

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
