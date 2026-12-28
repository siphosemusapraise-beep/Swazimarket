import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup,
  updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore, collection, addDoc, getDocs, query, where,
  orderBy, limit, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const configured = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("PASTE_") &&
  firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_");
let auth = null, db = null;
if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}
const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
function configNotice() {
  return "Firebase is not connected yet. Add your Firebase Web App settings to firebase-config.js.";
}
function card(item) {
  const image = item.imageUrl ? `<img src="${esc(item.imageUrl)}" alt="" loading="lazy">` : `<div class="listing-placeholder">🇸🇿</div>`;
  const price = item.price !== null && item.price !== undefined && item.price !== "" ? `<strong class="price">E ${esc(item.price)}</strong>` : "";
  return `<article class="listing-card">${image}<div class="listing-body"><span class="tag">${esc(item.category)}</span><h3>${esc(item.title)}</h3><p class="muted">${esc(item.town)}</p>${price}<p class="description">${esc(item.description)}</p></div></article>`;
}
async function loadListings(target, filters = {}, max = 30) {
  if (!target) return;
  if (!db) { target.innerHTML = `<div class="empty-state">${esc(configNotice())}</div>`; return; }
  try {
    const snap = await getDocs(query(collection(db, "listings"), orderBy("createdAt", "desc"), limit(max)));
    let items = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    if (filters.category) items = items.filter(x => x.category === filters.category);
    if (filters.town) items = items.filter(x => (x.town || "").toLowerCase() === filters.town.toLowerCase());
    if (filters.query) {
      const term = filters.query.toLowerCase();
      items = items.filter(x => [x.title,x.description,x.category,x.town].join(" ").toLowerCase().includes(term));
    }
    target.innerHTML = items.length ? items.map(card).join("") : `<div class="empty-state">No listings found yet. Check back soon.</div>`;
  } catch (e) {
    target.innerHTML = `<div class="empty-state">Could not load listings. Check your Firebase setup and Firestore rules.</div>`;
    console.error(e);
  }
}

// Home search and public feed
$("home-search")?.addEventListener("submit", e => {
  e.preventDefault();
  location.href = "listings.html?search=" + encodeURIComponent($("home-query").value.trim());
});
loadListings($("home-listings"), {}, 6);

// Explore page
if ($("all-listings")) {
  const params = new URLSearchParams(location.search);
  $("query").value = params.get("search") || "";
  $("category").value = params.get("category") || "";
  $("town").value = params.get("town") || "";
  const run = () => loadListings($("all-listings"), {
    query:$("query").value.trim(), category:$("category").value, town:$("town").value
  });
  $("listing-search").addEventListener("submit", e => { e.preventDefault(); run(); });
  run();
}

// Sign in / registration
let createMode = false;
function setAuthMode() {
  if (!$("auth-title")) return;
  $("auth-title").textContent = createMode ? "Create account" : "Sign in";
  $("auth-submit").textContent = createMode ? "Create account" : "Sign in";
  $("name-wrap").classList.toggle("hidden", !createMode);
  $("full-name").required = createMode;
  $("switch-copy").textContent = createMode ? "Already registered?" : "New to EswaTrade?";
  $("switch-mode").textContent = createMode ? "Sign in" : "Create account";
}
$("switch-mode")?.addEventListener("click", () => { createMode = !createMode; setAuthMode(); });
$("auth-form")?.addEventListener("submit", async e => {
  e.preventDefault();
  const message = $("auth-message");
  if (!auth) { message.textContent = configNotice(); return; }
  const email = $("email").value.trim(), password = $("password").value;
  try {
    $("auth-submit").disabled = true;
    if (createMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName:$("full-name").value.trim() });
      location.href = "profile.html";
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      location.href = "profile.html";
    }
  } catch (err) { message.textContent = err.message; }
  finally { $("auth-submit").disabled = false; }
});
$("google-signin")?.addEventListener("click", async () => {
  if (!auth) { $("auth-message").textContent = configNotice(); return; }
  try { await signInWithPopup(auth, new GoogleAuthProvider()); location.href = "profile.html"; }
  catch (err) { $("auth-message").textContent = err.message; }
});
setAuthMode();

// Profile, publishing and own listings
if ($("profile-content")) {
  onAuthStateChanged(auth, async user => {
    if (!user) {
      $("profile-content").innerHTML = `<h2>You are not signed in</h2><p class="muted">Sign in to manage your profile and listings.</p><a class="button" href="signin.html">Sign in</a>`;
      $("my-listings").innerHTML = "";
      return;
    }
    $("profile-content").innerHTML = `<h2>${esc(user.displayName || "EswaTrade member")}</h2><p>${esc(user.email)}</p><button id="logout" class="button outline">Sign out</button>`;
    $("logout").addEventListener("click", () => signOut(auth).then(() => location.reload()));
    if (!db) { $("my-listings").innerHTML = `<p class="muted">${esc(configNotice())}</p>`; return; }
    try {
      const snap = await getDocs(query(collection(db,"listings"), where("ownerId","==",user.uid), limit(50)));
      const items = snap.docs.map(d => d.data());
      $("my-listings").innerHTML = items.length ? items.map(card).join("") : `<div class="empty-state">You have not published any listings yet.</div>`;
    } catch (e) { $("my-listings").innerHTML = `<p class="muted">Could not load your listings.</p>`; }
  });
  $("show-post-form").addEventListener("click", () => $("post-form").classList.toggle("hidden"));
  $("post-form").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("post-message");
    if (!auth?.currentUser) { msg.textContent = "Please sign in first."; return; }
    if (!db) { msg.textContent = configNotice(); return; }
    try {
      const priceText = $("post-price").value;
      await addDoc(collection(db,"listings"), {
        title:$("post-title").value.trim(),
        category:$("post-category").value,
        town:$("post-town").value.trim(),
        price:priceText === "" ? null : Number(priceText),
        description:$("post-description").value.trim(),
        imageUrl:$("post-image").value.trim(),
        ownerId:auth.currentUser.uid,
        ownerName:auth.currentUser.displayName || "",
        createdAt:serverTimestamp(),
        status:"pending_review"
      });
      msg.textContent = "Listing submitted. It is saved for review before public display.";
      $("post-form").reset();
      $("post-form").classList.add("hidden");
    } catch (err) { msg.textContent = "Could not submit listing: " + err.message; }
  });
}