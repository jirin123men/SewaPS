const $ = id => document.getElementById(id);
const money = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type':'application/json', ...(options.headers || {}) }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  setTimeout(() => $('toast').classList.remove('show'), 2600);
}
function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.hidden = true);
  $(page + 'Page').hidden = false;
  document.querySelectorAll('.nav').forEach(b =>
    b.classList.toggle('active', b.dataset.page === page));
  const names = {dashboard:'Dashboard',units:'Data PlayStation',
    bookings:'Booking & Transaksi',public:'Booking Pelanggan',settings:'Keamanan Akun'};
  $('pageTitle').textContent = names[page];
  $('sidebar').classList.remove('open');
  if (page === 'dashboard') loadDashboard();
  if (page === 'units') loadUnits();
  if (page === 'bookings') loadBookings();
  if (page === 'public') loadBookingUnits();
}
async function checkLogin() {
  const me = await api('/api/me');
  $('loginView').hidden = me.loggedIn;
  $('adminView').hidden = !me.loggedIn;
  $('logout').hidden = !me.loggedIn;
  if (me.loggedIn) {
    $('adminName').textContent = me.username;
    showPage('dashboard');
  }
}
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginError').textContent = '';
  try {
    const result = await api('/api/login', {method:'POST',body:JSON.stringify({
      username:$('username').value,password:$('password').value
    })});
    $('adminName').textContent = result.username;
    $('loginView').hidden = true;
    $('adminView').hidden = false;
    showPage('dashboard');
    toast('Login berhasil');
  } catch(err) { $('loginError').textContent = err.message; }
});
$('logout').onclick = async () => {
  await api('/api/logout',{method:'POST'});
  $('adminView').hidden = true;
  $('loginView').hidden = false;
  $('password').value = '';
  toast('Kamu sudah keluar');
};
document.querySelectorAll('.nav').forEach(b =>
  b.addEventListener('click', () => showPage(b.dataset.page)));
document.querySelectorAll('[data-goto]').forEach(b =>
  b.addEventListener('click', () => showPage(b.dataset.goto)));
$('menu').onclick = () => $('sidebar').classList.toggle('open');

async function loadDashboard() {
  const d = await api('/api/dashboard');
  $('statBookings').textContent = d.bookings;
  $('statRevenue').textContent = money(d.revenue);
  $('statPending').textContent = d.pending;
  $('statUnits').textContent = d.units;
  const bookings = await api('/api/bookings');
  $('recentBookings').innerHTML = tableBookings(bookings.slice(0,5), false);
}
function tableBookings(rows, actions) {
  if (!rows.length) return '<div class="empty">Belum ada booking.</div>';
  return `<table><thead><tr><th>ID</th><th>Pelanggan</th><th>Unit</th><th>Jadwal</th><th>Total</th><th>Status</th>${actions?'<th>Aksi</th>':''}</tr></thead><tbody>${
    rows.map(b => `<tr><td>#${b.id}</td><td>${esc(b.customer_name)}<br><small>${esc(b.phone)}</small></td><td>${esc(b.unit_name)}</td><td>${esc(b.booking_date)}<br>${esc(b.start_time)} (${b.duration} jam)</td><td>${money(b.total)}</td><td><span class="tag ${b.booking_status==='selesai'?'green':b.booking_status==='menunggu'?'orange':''}">${esc(b.booking_status)}</span><br><small>${esc(b.payment_status)}</small></td>${actions?`<td><button class="action" onclick="updateBooking(${b.id},'dikonfirmasi','${b.payment_status}')">Konfirmasi</button><button class="action" onclick="updateBooking(${b.id},'selesai','lunas')">Selesai + Lunas</button><button class="action" onclick="updateBooking(${b.id},'dibatalkan','${b.payment_status}')">Batal</button><button class="action" onclick="updateBooking(${b.id},'${b.booking_status}','lunas')">Tandai Lunas</button></td>`:''}</tr>`).join('')
  }</tbody></table>`;
}
async function loadBookings() {
  $('bookingList').innerHTML = '<p>Memuat transaksi...</p>';
  $('bookingList').innerHTML = tableBookings(await api('/api/bookings'), true);
}
window.updateBooking = async (id, status, payment) => {
  try {
    await api('/api/bookings/'+id,{method:'PATCH',body:JSON.stringify({
      booking_status:status,payment_status:payment
    })});
    toast('Transaksi diperbarui');
    loadBookings();
  } catch(e) { toast(e.message); }
};
async function loadUnits() {
  const units = await api('/api/units');
  $('unitList').innerHTML = units.length ? `<table><thead><tr><th>Nama Unit</th><th>Tipe</th><th>Tarif/Jam</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${
    units.map(u=>`<tr><td>${esc(u.name)}<br><small>${esc(u.description)}</small></td><td>${esc(u.console_type)}</td><td>${money(u.price_per_hour)}</td><td><span class="tag ${u.status==='tersedia'?'green':'orange'}">${esc(u.status)}</span></td><td><button class="action" onclick='editUnit(${JSON.stringify(u)})'>Edit</button><button class="action" onclick="deleteUnit(${u.id})">Hapus</button></td></tr>`).join('')
  }</tbody></table>` : '<p>Belum ada unit.</p>';
}
window.editUnit = u => {
  const f = $('unitForm');
  f.elements.id.value = u.id;
  f.elements.name.value = u.name;
  f.elements.console_type.value = u.console_type;
  f.elements.price_per_hour.value = u.price_per_hour;
  f.elements.status.value = u.status;
  f.elements.description.value = u.description || '';
  $('modalTitle').textContent = 'Edit Unit';
  $('modal').hidden = false;
};
window.deleteUnit = async id => {
  if (!confirm('Hapus unit ini?')) return;
  try {
    await api('/api/units/'+id,{method:'DELETE'});
    toast('Unit dihapus');
    loadUnits();
  } catch(e) { toast(e.message); }
};
$('addUnit').onclick = () => {
  $('unitForm').reset();
  $('unitForm').elements.id.value = '';
  $('unitForm').elements.status.value = 'tersedia';
  $('modalTitle').textContent = 'Tambah Unit';
  $('modal').hidden = false;
};
$('closeModal').onclick = () => $('modal').hidden = true;
$('unitForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const f = e.currentTarget;
  const b = Object.fromEntries(new FormData(f));
  const id = b.id;
  delete b.id;
  b.price_per_hour = Number(b.price_per_hour);
  try {
    await api(id?'/api/units/'+id:'/api/units',{
      method:id?'PUT':'POST',body:JSON.stringify(b)
    });
    $('modal').hidden = true;
    toast('Data unit berhasil disimpan');
    loadUnits();
  } catch(err) { toast(err.message); }
});
async function loadBookingUnits() {
  const units = await api('/api/units');
  $('bookingUnit').innerHTML = units.filter(u=>u.status==='tersedia')
    .map(u=>`<option value="${u.id}">${esc(u.name)} — ${money(u.price_per_hour)}/jam</option>`).join('');
}
$('bookingForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const form = e.currentTarget;
  const b = Object.fromEntries(new FormData(form));
  b.unit_id = Number(b.unit_id);
  b.duration = Number(b.duration);
  try {
    const result = await api('/api/bookings',{method:'POST',body:JSON.stringify(b)});
    $('bookingMessage').innerHTML =
      `<p class="tag green">Booking #${result.booking_id} berhasil dibuat. Total ${money(result.total)}. Menunggu konfirmasi admin.</p>`;
    form.reset();
    loadDashboard();
  } catch(err) {
    $('bookingMessage').innerHTML = `<p class="error">${esc(err.message)}</p>`;
  }
});
$('bookingForm').elements.booking_date.min = new Date().toLocaleDateString('en-CA');
checkLogin().catch(e=>toast(e.message));


$('passwordForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget;
  const oldPassword = f.elements.old_password.value;
  const newPassword = f.elements.new_password.value;
  const confirmPassword = f.elements.confirm_password.value;

  if (newPassword !== confirmPassword) {
    $('passwordMessage').textContent = 'Konfirmasi password tidak sama.';
    return;
  }

  try {
    const result = await api('/api/change-password', {
      method:'POST',
      body:JSON.stringify({
        old_password:oldPassword,
        new_password:newPassword
      })
    });
    $('passwordMessage').textContent = result.message;
    f.reset();
    toast('Password berhasil diperbarui');
  } catch(err) {
    $('passwordMessage').textContent = err.message;
  }
});
