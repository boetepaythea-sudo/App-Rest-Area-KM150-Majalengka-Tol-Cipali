// ADMIN WEBSITE — Firebase project dan Firestore yang SAMA dengan customer website.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, getIdTokenResult } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, doc, getDocs, setDoc, updateDoc, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBTDbgFcErNbBpr5Kxu08GA5mt1Z8iZ_b8",
  authDomain: "rest-area-km150-tolcipali.firebaseapp.com",
  projectId: "rest-area-km150-tolcipali",
  storageBucket: "rest-area-km150-tolcipali.firebasestorage.app",
  messagingSenderId: "784251858167",
  appId: "1:784251858167:web:852542ef5214748fadb7f2",
  measurementId: "G-FW90JVDS3S"
};
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const $=id=>document.getElementById(id);
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n||0));
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let adminUser=null;
function errorText(e){return ({"auth/invalid-credential":"Email atau password salah.","auth/user-not-found":"Akun tidak ditemukan.","auth/wrong-password":"Password salah.","permission-denied":"Akses ditolak oleh Firestore Security Rules."})[e.code]||e.message}
function say(id,t,ok=false){$(id).textContent=t;$(id).style.color=ok?"#13865b":"#b13c43"}
$("loginForm").onsubmit=async e=>{e.preventDefault();say("loginMessage","Memeriksa akun...");try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value)}catch(err){say("loginMessage",errorText(err))}};
$("logout").onclick=()=>signOut(auth);
$("refresh").onclick=loadDashboard;
onAuthStateChanged(auth,async user=>{adminUser=user;if(!user){$("loginScreen").hidden=false;$("dashboard").hidden=true;$("adminHeader").hidden=true;return}try{const token=await getIdTokenResult(user,true);if(token.claims.admin!==true){await signOut(auth);say("loginMessage","Akun ini belum memiliki hak administrator.");return}$("loginScreen").hidden=true;$("dashboard").hidden=false;$("adminHeader").hidden=false;$("adminEmail").textContent=user.email;await loadDashboard()}catch(e){console.error(e);say("loginMessage",errorText(e))}});
async function loadDashboard(){if(!adminUser)return;try{const [us,bs,units]=await Promise.all([getDocs(query(collection(db,"users"),limit(500))),getDocs(query(collection(db,"bookings"),orderBy("createdAt","desc"),limit(300))),getDocs(query(collection(db,"units"),limit(500)))]);let bookings=bs.docs.map(d=>({id:d.id,...d.data()}));$("totalCustomers").textContent=us.size;$("totalBookings").textContent=bs.size;$("bookingValue").textContent=money(bookings.reduce((s,b)=>s+Number(b.estimatedTotal||0),0));$("pendingBookings").textContent=bookings.filter(b=>!["Disetujui","Ditolak","Lunas"].includes(b.status)).length;renderBookings(bookings);renderCustomers(us.docs.map(d=>d.data()));renderUnits(units.docs.map(d=>({id:d.id,...d.data()})))}catch(e){console.error(e);$("bookingRows").innerHTML=`<tr><td colspan="6">${esc(errorText(e))}</td></tr>`}}
const statuses=["Menunggu Verifikasi","Diproses Marketing","Negosiasi","Menunggu Pembayaran","Disetujui","Ditolak","Lunas"];
function renderBookings(rows){if(!rows.length){$("bookingRows").innerHTML='<tr><td colspan="6">Belum ada booking.</td></tr>';return}$("bookingRows").innerHTML=rows.map(b=>`<tr><td><strong>${esc(b.bookingCode||b.id)}</strong><small>${esc(b.unitName)}</small></td><td>${esc(b.customerEmail)}</td><td>${esc(b.startDate)}<small>${Number(b.durationMonths||0)} bulan</small></td><td>${money(b.estimatedTotal)}</td><td><select class="status-select" data-status="${esc(b.id)}">${statuses.map(s=>`<option ${b.status===s?"selected":""}>${s}</option>`).join("")}</select></td><td><button class="save" data-save="${esc(b.id)}">Simpan</button></td></tr>`).join("");$("bookingRows").querySelectorAll("[data-save]").forEach(btn=>btn.onclick=async()=>{let id=btn.dataset.save,sel=$("bookingRows").querySelector(`[data-status="${CSS.escape(id)}"]`);try{await updateDoc(doc(db,"bookings",id),{status:sel.value,updatedAt:serverTimestamp(),lastUpdatedBy:adminUser.uid});await loadDashboard()}catch(e){alert(errorText(e))}})}
function renderCustomers(rows){$("customerRows").innerHTML=rows.length?rows.map(u=>`<div class="simpleitem"><span><b>${esc(u.name||"Customer")}</b><small>${esc(u.email||"")}</small></span></div>`).join(""):'<p class="muted">Belum ada customer.</p>'}
function renderUnits(rows){$("unitRows").innerHTML=rows.length?rows.map(u=>`<div class="simpleitem"><span><b>${esc(u.name)}</b><small>${esc(u.id)} · ${money(u.price)}/bulan · ${u.active?"Aktif":"Nonaktif"}</small></span><button class="save" data-edit="${esc(u.id)}">Edit</button></div>`).join(""):'<p class="muted">Belum ada unit.</p>';$("unitRows").querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{let u=rows.find(x=>x.id===b.dataset.edit);$("unitId").value=u.id;$("unitName").value=u.name||"";$("unitCategory").value=u.category||"Ruko";$("unitArea").value=u.area||"";$("unitPrice").value=u.price||"";$("unitImage").value=u.imageUrl||"";$("unitDescription").value=u.description||"";$("unitActive").checked=u.active===true;window.scrollTo({top:0,behavior:"smooth"})})}
$("unitForm").onsubmit=async e=>{e.preventDefault();if(!adminUser)return;let id=$("unitId").value.trim();if(!id){say("unitMessage","ID unit wajib diisi.");return}let data={name:$("unitName").value.trim(),category:$("unitCategory").value,area:Number($("unitArea").value),price:Number($("unitPrice").value),imageUrl:$("unitImage").value.trim(),description:$("unitDescription").value.trim(),active:$("unitActive").checked,updatedAt:serverTimestamp(),updatedBy:adminUser.uid};try{await setDoc(doc(db,"units",id),data,{merge:true});say("unitMessage","Unit berhasil disimpan.",true);$("unitForm").reset();$("unitActive").checked=true;await loadDashboard()}catch(err){say("unitMessage",errorText(err))}};
