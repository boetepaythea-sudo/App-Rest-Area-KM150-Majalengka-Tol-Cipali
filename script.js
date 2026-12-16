// REST AREA KM150 TOL CIPALI ( MAJALENGKA )
// Firebase Web SDK modular. Isi firebaseConfig dari Firebase Console > Project settings > Your apps.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, getIdTokenResult
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc,
  query, where, orderBy, serverTimestamp, limit
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// WAJIB ganti dengan konfigurasi project Firebase milik Anda.
// Firebase web config bukan password rahasia; keamanan data wajib ditegakkan lewat Firestore Rules.
const firebaseConfig = {
  apiKey: "AIzaSyBTDbgFcErNbBpr5Kxu08GA5mt1Z8iZ_b8",
  authDomain: "rest-area-km150-tolcipali.firebaseapp.com",
  projectId: "rest-area-km150-tolcipali",
  storageBucket: "rest-area-km150-tolcipali.firebasestorage.app",
  messagingSenderId: "784251858167",
  appId: "1:784251858167:web:852542ef5214748fadb7f2",
  measurementId: "G-FW90JVDS3S"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (id) => document.getElementById(id);
const rupiah = (value) => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0
}).format(Number(value || 0));
const safeText = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[c]));

let currentUser = null;
let currentIsAdmin = false;
let cachedUnits = [];
let authMode = "login";
let selectedUnit = null;

$("year").textContent = new Date().getFullYear();

function showOnly(viewId) {
  ["publicView", "customerView", "adminView"].forEach(id => {
    $(id).hidden = id !== viewId;
  });
}
function showAuth(mode = "login") {
  authMode = mode;
  $("authTitle").textContent = mode === "register" ? "Daftar Akun Customer" : "Login";
  $("nameField").hidden = mode !== "register";
  $("authName").required = mode === "register";
  $("authSubmit").textContent = mode === "register" ? "Buat Akun" : "Login";
  $("authModeToggle").hidden = mode === "admin";
  $("authModeToggle").textContent = mode === "register" ? "Sudah punya akun? Login" : "Belum punya akun? Daftar customer";
  $("authMessage").textContent = "";
  $("authDialog").showModal();
}
function setMessage(id, text, good = false) {
  const el = $(id);
  el.textContent = text;
  el.style.color = good ? "#13865b" : "#b13c43";
}

$("loginOpenBtn").addEventListener("click", () => showAuth("login"));
$("registerOpenBtn").addEventListener("click", () => showAuth("register"));
$("authModeToggle").addEventListener("click", () => showAuth(authMode === "register" ? "login" : "register"));
$("myBookingsBtn").addEventListener("click", openCustomerDashboard);
$("backToCatalogBtn").addEventListener("click", () => showOnly("publicView"));
$("homeLink").addEventListener("click", (event) => { event.preventDefault(); showOnly("publicView"); });
$("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
  showOnly("publicView");
});

$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage("authMessage", "Memproses...");
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  try {
    if (authMode === "register") {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        name: $("authName").value.trim(),
        email: credential.user.email,
        phone: "",
        createdAt: serverTimestamp()
      });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    $("authDialog").close();
    $("authForm").reset();
  } catch (error) {
    setMessage("authMessage", friendlyError(error));
  }
});

$("logoutBtn").hidden = true;
onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  currentIsAdmin = false;
  $("loginOpenBtn").hidden = !!user;
  $("registerOpenBtn").hidden = !!user;
  $("logoutBtn").hidden = !user;
  $("myBookingsBtn").hidden = !user;
  if (!user) {
    showOnly("publicView");
    return;
  }
  try {
    // Hak admin hanya dari custom claims yang ditetapkan oleh Admin SDK tepercaya.
    const token = await getIdTokenResult(user, true);
    currentIsAdmin = token.claims.admin === true;
    if (currentIsAdmin) {
      $("adminGreeting").textContent = `Login sebagai ${user.email} · Administrator`;
      showOnly("adminView");
      await loadAdminDashboard();
    } else {
      showOnly("publicView");
    }
  } catch (error) {
    console.error("Gagal memeriksa hak akses:", error);
    showOnly("publicView");
  }
  await loadUnits();
});

function friendlyError(error) {
  const map = {
    "auth/email-already-in-use":"Email sudah terdaftar.",
    "auth/invalid-email":"Format email tidak valid.",
    "auth/weak-password":"Password terlalu lemah. Gunakan minimal 8 karakter.",
    "auth/invalid-credential":"Email atau password tidak sesuai.",
    "auth/network-request-failed":"Koneksi internet bermasalah.",
    "permission-denied":"Akses ditolak oleh aturan keamanan Firebase."
  };
  return map[error.code] || error.message || "Terjadi kesalahan.";
}

async function loadUnits() {
  try {
    const q = query(collection(db, "units"), where("active", "==", true));
    const snapshot = await getDocs(q);
    cachedUnits = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderUnits();
  } catch (error) {
    console.error(error);
    $("unitGrid").innerHTML = `<p class="muted">Unit belum dapat dimuat. Periksa konfigurasi Firebase dan Firestore Security Rules.</p>`;
  }
}

function renderUnits() {
  if (!cachedUnits.length) {
    $("unitGrid").innerHTML = `<p class="muted">Belum ada unit yang dipublikasikan. Silakan hubungi tim marketing.</p>`;
    return;
  }
  $("unitGrid").innerHTML = cachedUnits.map(unit => {
    const icon = unit.category === "Office" ? "🏢" :
      unit.category === "Food & Beverage" ? "🍽️" :
      unit.category === "Retail" ? "🏪" : "🏬";
    const image = unit.imageUrl
      ? `<img src="${safeText(unit.imageUrl)}" alt="${safeText(unit.name)}" loading="lazy">`
      : icon;
    return `<article class="unit-card">
      <div class="unit-image">${image}</div>
      <div class="unit-content">
        <span class="tag">${safeText(unit.category || "Area Komersial")}</span>
        <h3>${safeText(unit.name)}</h3>
        <div class="unit-meta"><span>${Number(unit.area || 0)} m²</span><span>·</span><span>${safeText(unit.floor || "Area Rest Area")}</span></div>
        <p>${safeText(unit.description || "Hubungi marketing untuk informasi unit.")}</p>
        <div class="unit-price">${rupiah(unit.price)} <small>/ bulan</small></div>
        <button class="btn btn-primary" data-book="${safeText(unit.id)}">Pilih & Booking</button>
      </div>
    </article>`;
  }).join("");
  $("unitGrid").querySelectorAll("[data-book]").forEach(button => {
    button.addEventListener("click", () => beginBooking(button.dataset.book));
  });
}

function beginBooking(unitId) {
  selectedUnit = cachedUnits.find(unit => unit.id === unitId);
  if (!selectedUnit) return;
  if (!currentUser) {
    showAuth("login");
    setMessage("authMessage", "Login atau daftar terlebih dahulu untuk melakukan booking.");
    return;
  }
  if (currentIsAdmin) {
    alert("Akun admin digunakan untuk pengelolaan kantor. Gunakan akun customer untuk mengajukan booking.");
    return;
  }
  $("bookingUnitId").value = unitId;
  $("bookingUnitInfo").textContent = `${selectedUnit.name} · ${selectedUnit.area || "-"} m² · ${rupiah(selectedUnit.price)}/bulan`;
  $("bookingStart").value = new Date().toISOString().slice(0, 10);
  $("bookingMessage").textContent = "";
  $("bookingDialog").showModal();
}

$("bookingForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser || currentIsAdmin || !selectedUnit) return;
  const duration = Number($("bookingDuration").value);
  const startDate = $("bookingStart").value;
  if (!Number.isInteger(duration) || duration < 1 || duration > 120 || !startDate) {
    setMessage("bookingMessage", "Periksa tanggal dan durasi sewa.");
    return;
  }
  const total = Number(selectedUnit.price || 0) * duration;
  const bookingCode = `KM150-${Date.now().toString(36).toUpperCase()}`;
  try {
    await addDoc(collection(db, "bookings"), {
      bookingCode,
      userId: currentUser.uid,
      customerEmail: currentUser.email,
      customerName: currentUser.displayName || "",
      unitId: selectedUnit.id,
      unitName: selectedUnit.name,
      startDate,
      durationMonths: duration,
      monthlyPrice: Number(selectedUnit.price || 0),
      estimatedTotal: total,
      notes: $("bookingNotes").value.trim(),
      status: "Menunggu Verifikasi",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    $("bookingDialog").close();
    $("bookingForm").reset();
    alert(`Permintaan booking berhasil dikirim. Kode: ${bookingCode}`);
    await openCustomerDashboard();
  } catch (error) {
    setMessage("bookingMessage", friendlyError(error));
  }
});

async function openCustomerDashboard() {
  if (!currentUser) return showAuth("login");
  showOnly("customerView");
  $("customerGreeting").textContent = currentUser.email;
  $("customerBookings").innerHTML = `<div class="loading">Memuat riwayat...</div>`;
  try {
    const q = query(
      collection(db, "bookings"),
      where("userId", "==", currentUser.uid),
      orderBy("createdAt", "desc")
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      $("customerBookings").innerHTML = `<p class="muted">Anda belum memiliki booking.</p>`;
      return;
    }
    $("customerBookings").innerHTML = snapshot.docs.map(d => {
      const b = d.data();
      return `<article class="booking-row">
        <div><strong>${safeText(b.bookingCode || d.id)} · ${safeText(b.unitName)}</strong>
          <small>${safeText(b.startDate)} · ${Number(b.durationMonths || 0)} bulan · Estimasi ${rupiah(b.estimatedTotal)}</small></div>
        <span class="status ${["Disetujui","Lunas"].includes(b.status) ? "ok" : ""}">${safeText(b.status || "Diproses")}</span>
      </article>`;
    }).join("");
  } catch (error) {
    $("customerBookings").innerHTML = `<p class="form-message">${safeText(friendlyError(error))}</p>`;
  }
}

// ---------------- ADMIN AREA ----------------
$("adminRefreshBtn").addEventListener("click", loadAdminDashboard);

async function loadAdminDashboard() {
  if (!currentUser || !currentIsAdmin) return;
  try {
    const [usersSnap, bookingsSnap] = await Promise.all([
      getDocs(query(collection(db, "users"), limit(500))),
      getDocs(query(collection(db, "bookings"), orderBy("createdAt", "desc"), limit(200)))
    ]);
    const bookings = bookingsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const totalValue = bookings.reduce((sum, b) => sum + Number(b.estimatedTotal || 0), 0);
    const pending = bookings.filter(b => !["Disetujui", "Ditolak", "Lunas"].includes(b.status)).length;
    $("statCustomers").textContent = usersSnap.size;
    $("statBookings").textContent = bookings.length;
    $("statValue").textContent = rupiah(totalValue);
    $("statPending").textContent = pending;
    renderAdminBookings(bookings);
    renderAdminCustomers(usersSnap.docs.map(d => d.data()));
  } catch (error) {
    console.error(error);
    $("adminBookings").innerHTML = `<p class="form-message">${safeText(friendlyError(error))}</p>`;
  }
}

function renderAdminBookings(bookings) {
  if (!bookings.length) {
    $("adminBookings").innerHTML = `<p class="muted">Belum ada permintaan booking.</p>`;
    return;
  }
  $("adminBookings").innerHTML = bookings.map(b => `
    <article class="booking-row admin-booking">
      <div><strong>${safeText(b.bookingCode || b.id)} · ${safeText(b.unitName)}</strong>
        <small>${safeText(b.customerEmail)} · ${safeText(b.startDate)} · ${Number(b.durationMonths || 0)} bulan</small>
        <small>Estimasi nilai: ${rupiah(b.estimatedTotal)}</small></div>
      <div class="admin-booking-actions">
        <span class="status">${safeText(b.status || "Menunggu Verifikasi")}</span>
        <select aria-label="Status booking" data-status="${safeText(b.id)}">
          ${["Menunggu Verifikasi","Diproses Marketing","Negosiasi","Menunggu Pembayaran","Disetujui","Ditolak","Lunas"].map(s => `<option ${b.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
        <button class="btn btn-primary" data-save-booking="${safeText(b.id)}">Simpan</button>
      </div>
    </article>`).join("");
  $("adminBookings").querySelectorAll("[data-save-booking]").forEach(button => {
    button.addEventListener("click", async () => {
      const id = button.dataset.saveBooking;
      const status = $("adminBookings").querySelector(`[data-status="${CSS.escape(id)}"]`).value;
      try {
        await updateDoc(doc(db, "bookings", id), {
          status, updatedAt: serverTimestamp(), lastUpdatedBy: currentUser.uid
        });
        await loadAdminDashboard();
      } catch (error) {
        alert(friendlyError(error));
      }
    });
  });
}

function renderAdminCustomers(customers) {
  $("adminCustomers").innerHTML = customers.length ? customers.map(user => `
    <article class="customer-row"><div><strong>${safeText(user.name || "Customer")}</strong>
      <small>${safeText(user.email || "")}</small></div></article>`).join("") :
    `<p class="muted">Belum ada customer.</p>`;
}

$("unitForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentIsAdmin) return;
  const id = $("unitId").value.trim();
  const unit = {
    name: $("unitName").value.trim(),
    category: $("unitCategory").value,
    area: Number($("unitArea").value),
    price: Number($("unitPrice").value),
    imageUrl: $("unitImage").value.trim(),
    description: $("unitDescription").value.trim(),
    active: $("unitActive").checked,
    updatedAt: serverTimestamp(),
    updatedBy: currentUser.uid
  };
  try {
    await setDoc(doc(db, "units", id), unit, { merge: true });
    setMessage("unitFormMessage", "Unit berhasil disimpan.", true);
    $("unitForm").reset();
    $("unitActive").checked = true;
    await loadUnits();
  } catch (error) {
    setMessage("unitFormMessage", friendlyError(error));
  }
});

// Catatan: akun admin tidak dibuat melalui form pendaftaran publik.
// Admin harus dibuat di Firebase Authentication lalu diberi custom claim { admin: true }
// melalui Firebase Admin SDK pada lingkungan tepercaya.
