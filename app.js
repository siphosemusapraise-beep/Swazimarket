import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup,
  updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore, collection, addDoc, getDocs, getDoc, doc, query, where,
  limit, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const CATEGORIES = [
  "Vehicles", "Property", "Phones & Electronics", "Fashion", "Home & Garden", "Furniture",
  "Building Materials", "Farm Produce & Food", "Books & Education", "Services", "Jobs", "Other"
];
export const TOWNS = [
  "Mbabane", "Manzini", "Big Bend", "Nhlangano", "Siteki", "Piggs Peak",
  "Hlatikulu", "Mhlume", "Lobamba", "Mankayane", "Other"
];
export const CONDITIONS = ["New", "Used", "Refurbished"];

const configured = Boolean(firebaseConfig?.apiKey && firebaseConfig?.projectId);
let auth = null, db = null;
if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const configNotice = "EswaTrade is not connected to its database yet. Please try again later.";
const priceFmt = new Intl.NumberFormat("en-SZ", { maximumFractionDigits: 0 });

const pinIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const waIcon = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.4A8.5 8.5 0 1 1 21 12z"/></svg>';
const phoneIcon = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h3l2 5-2.5 1.5a11 11 0 0 0 7 7L16 14l5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>';
const alertIcon = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>';

function formatPrice(item) {
  if (item.price === null || item.price === undefined || item.price === "" || Number(item.price) === 0) return "Free";
  return `E ${priceFmt.format(Number(item.price))}`;
}
function toDate(ts) { return ts?.toDate ? ts.toDate() : null; }
function timeAgo(ts) {
  const d = toDate(ts);
  if (!d) return "";
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days < 1) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function safeImage(url) {
  try { const u = new URL(url); return u.protocol === "https:" ? u.href : ""; } catch { return ""; }
}
function whatsappNumber(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 8) return "268" + digits;
  if (digits.startsWith("268") && digits.length === 11) return digits;
  return "";
}
function initials(name) {
  return (name || "E").trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
}

function card(item, { showStatus = false } = {}) {
  const img = safeImage(item.imageUrl);
  const media = img
    ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async">`
    : `<div class="listing-placeholder" aria-hidden="true">${esc(initials(item.category))}</div>`;
  const badge = item.condition ? `<span class="badge">${esc(item.condition)}</span>` : "";
  const status = showStatus
    ? `<span class="status-pill ${item.status === "approved" ? "approved" : ""}">${item.status === "approved" ? "Live" : "Waiting for review"}</span>`
    : "";
  const negotiable = item.negotiable ? "<small>Negotiable</small>" : "";
  return `<a class="listing-card" href="listing.html?id=${encodeURIComponent(item.id)}">
    <div class="listing-media">${media}${badge}</div>
    <div class="listing-body">
      <span class="price">${formatPrice(item)}${negotiable}</span>
      <h3>${esc(item.title)}</h3>
      <span class="meta">${pinIcon}${esc(item.town)}${item.createdAt ? ` &middot; ${esc(timeAgo(item.createdAt))}` : ""}</span>
      ${status}
    </div>
  </a>`;
}

function fillSelects() {
  const lists = { categories: CATEGORIES, towns: TOWNS, conditions: CONDITIONS };
  document.querySelectorAll("select[data-options]").forEach(sel => {
    const list = lists[sel.dataset.options] || [];
    sel.insertAdjacentHTML("beforeend", list.map(v => `<option>${esc(v)}</option>`).join(""));
  });
}
fillSelects();

// Firestore rules only expose approved listings publicly, so every public query must filter by status.
let approvedCache = null;
async function fetchApproved(max = 100) {
  if (approvedCache) return approvedCache;
  const snap = await getDocs(query(collection(db, "listings"), where("status", "==", "approved"), limit(max)));
  approvedCache = snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0));
  return approvedCache;
}

function emptyState(html) { return `<div class="empty-state">${html}</div>`; }

// Home
if ($("category-grid")) {
  $("category-grid").innerHTML = CATEGORIES.map(c =>
    `<a class="category" href="listings.html?category=${encodeURIComponent(c)}"><i aria-hidden="true">${esc(c[0])}</i>${esc(c)}</a>`
  ).join("");
}
if ($("home-listings")) {
  const target = $("home-listings");
  if (!db) target.innerHTML = emptyState(esc(configNotice));
  else fetchApproved().then(items => {
    target.innerHTML = items.length
      ? items.slice(0, 8).map(i => card(i)).join("")
      : emptyState("No listings yet. Be the first to <strong>sell something</strong> today.");
  }).catch(err => {
    console.error(err);
    target.innerHTML = emptyState("Could not load listings. Check your connection and try again.");
  });
}

// Browse
if ($("all-listings")) {
  const params = new URLSearchParams(location.search);
  $("query").value = params.get("search") || "";
  $("category").value = params.get("category") || "";
  $("town").value = params.get("town") || "";
  const target = $("all-listings");

  const run = async () => {
    if (!db) { target.innerHTML = emptyState(esc(configNotice)); return; }
    try {
      let items = await fetchApproved();
      const term = $("query").value.trim().toLowerCase();
      const category = $("category").value, town = $("town").value, condition = $("condition").value;
      if (category) items = items.filter(x => x.category === category);
      if (town) items = items.filter(x => x.town === town);
      if (condition) items = items.filter(x => x.condition === condition);
      if (term) items = items.filter(x => [x.title, x.description, x.category, x.town].join(" ").toLowerCase().includes(term));
      if ($("sort").value === "price") items = [...items].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
      $("result-count").textContent = `${items.length} ${items.length === 1 ? "listing" : "listings"}`;
      target.innerHTML = items.length
        ? items.map(i => card(i)).join("")
        : emptyState("No listings match your search. Try another word or <strong>All towns</strong>.");
    } catch (err) {
      console.error(err);
      target.innerHTML = emptyState("Could not load listings. Check your connection and try again.");
    }
  };
  $("listing-search").addEventListener("submit", e => { e.preventDefault(); run(); });
  ["category", "town", "condition", "sort"].forEach(id => $(id).addEventListener("change", run));
  let t;
  $("query").addEventListener("input", () => { clearTimeout(t); t = setTimeout(run, 300); });
  run();
}

// Listing detail
if ($("listing-detail")) {
  const target = $("listing-detail");
  const id = new URLSearchParams(location.search).get("id");
  const notFound = () => {
    target.innerHTML = emptyState('This listing was not found or is no longer available. <a href="listings.html">Browse other listings</a>.');
  };
  if (!db) target.innerHTML = emptyState(esc(configNotice));
  else if (!id) notFound();
  else getDoc(doc(db, "listings", id)).then(snap => {
    if (!snap.exists()) return notFound();
    const item = { id: snap.id, ...snap.data() };
    document.title = `${item.title} | EswaTrade`;
    const img = safeImage(item.imageUrl);
    const wa = whatsappNumber(item.phone);
    const msg = encodeURIComponent(`Hi, I saw your listing "${item.title}" (${formatPrice(item)}) on EswaTrade. Is it still available?`);
    const contact = wa
      ? `<div class="contact-actions">
          <a class="button whatsapp" href="https://wa.me/${wa}?text=${msg}" target="_blank" rel="noopener">${waIcon}WhatsApp</a>
          <a class="button dark" href="tel:+${wa}">${phoneIcon}Call</a>
        </div>`
      : `<p class="muted">The seller has not added a contact number.</p>`;
    target.innerHTML = `<article class="detail">
      <div class="detail-media">${img ? `<img src="${esc(img)}" alt="${esc(item.title)}">` : `<div class="listing-placeholder" aria-hidden="true">${esc(initials(item.category))}</div>`}</div>
      <div class="detail-info">
        <div><span class="tag">${esc(item.category)}</span>${item.condition ? ` <span class="tag">${esc(item.condition)}</span>` : ""}</div>
        <h1>${esc(item.title)}</h1>
        <span class="price">${formatPrice(item)}${item.negotiable ? "<small>Negotiable</small>" : ""}</span>
        <span class="meta">${pinIcon}${esc(item.town)}${item.createdAt ? ` &middot; Posted ${esc(timeAgo(item.createdAt))}` : ""}</span>
        ${contact}
        <div class="warning" role="note">${alertIcon}<span>Never pay before you see the item. Be careful of anyone who asks for a deposit first. <a href="safety.html">Safety tips</a></span></div>
        <p class="detail-desc">${esc(item.description)}</p>
        <div class="seller-row"><span class="avatar" aria-hidden="true">${esc(initials(item.ownerName))}</span><div><strong>${esc(item.ownerName || "EswaTrade seller")}</strong><br><span class="muted">${esc(item.town)}</span></div></div>
        <details>
          <summary class="text-button">Report listing</summary>
          <form id="report-form" class="report-form">
            <label for="report-reason">Why are you reporting this listing?</label>
            <textarea id="report-reason" required maxlength="500" placeholder="e.g. Asked me to pay a deposit first"></textarea>
            <button class="button outline" type="submit">Send report</button>
            <p id="report-message" class="message" role="status"></p>
          </form>
        </details>
      </div>
    </article>`;
    $("report-form").addEventListener("submit", async e => {
      e.preventDefault();
      const out = $("report-message");
      if (!auth.currentUser) { out.innerHTML = 'Please <a href="signin.html">sign in</a> to report a listing.'; return; }
      try {
        await addDoc(collection(db, "reports"), {
          listingId: item.id,
          reporterId: auth.currentUser.uid,
          reason: $("report-reason").value.trim(),
          status: "open",
          createdAt: serverTimestamp()
        });
        out.textContent = "Thank you. Our team will check this listing.";
        e.target.reset();
      } catch (err) { console.error(err); out.textContent = "Could not send your report. Please try again."; }
    });
  }).catch(err => { console.error(err); notFound(); });
}

// Sign in / registration
let createMode = false;
function setAuthMode() {
  if (!$("auth-title")) return;
  $("auth-title").textContent = createMode ? "Create account" : "Sign in";
  $("auth-submit").textContent = createMode ? "Create account" : "Sign in";
  $("name-wrap").classList.toggle("hidden", !createMode);
  $("full-name").required = createMode;
  $("password").autocomplete = createMode ? "new-password" : "current-password";
  $("switch-copy").textContent = createMode ? "Already have an account?" : "New to EswaTrade?";
  $("switch-mode").textContent = createMode ? "Sign in" : "Create account";
}
function friendlyAuthError(err) {
  const map = {
    "auth/invalid-credential": "Email or password is wrong.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Use a password with at least 8 characters.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/popup-closed-by-user": "Google sign-in was closed before finishing.",
    "auth/network-request-failed": "No internet connection. Please try again."
  };
  return map[err?.code] || "Something went wrong. Please try again.";
}
$("switch-mode")?.addEventListener("click", () => { createMode = !createMode; setAuthMode(); });
$("auth-form")?.addEventListener("submit", async e => {
  e.preventDefault();
  const message = $("auth-message");
  if (!auth) { message.textContent = configNotice; return; }
  const email = $("email").value.trim(), password = $("password").value;
  try {
    $("auth-submit").disabled = true;
    message.textContent = "";
    if (createMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: $("full-name").value.trim() });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    location.href = "profile.html";
  } catch (err) { message.textContent = friendlyAuthError(err); }
  finally { $("auth-submit").disabled = false; }
});
$("google-signin")?.addEventListener("click", async () => {
  if (!auth) { $("auth-message").textContent = configNotice; return; }
  try { await signInWithPopup(auth, new GoogleAuthProvider()); location.href = "profile.html"; }
  catch (err) { $("auth-message").textContent = friendlyAuthError(err); }
});
setAuthMode();

// Account, posting and own listings
if ($("profile-content")) {
  const toggleForm = open => {
    $("post-form").classList.toggle("hidden", !open);
    $("show-post-form").setAttribute("aria-expanded", String(open));
    $("show-post-form").textContent = open ? "Close" : "New listing";
  };
  $("show-post-form").addEventListener("click", () => toggleForm($("post-form").classList.contains("hidden")));

  const signedOut = () => {
    $("profile-content").innerHTML = `<div class="profile-head"><span class="avatar" aria-hidden="true">E</span><div><h2>You are not signed in</h2><p>Sign in to sell items and manage your listings.</p></div><a class="button" href="signin.html">Sign in</a></div>`;
    $("my-listings").innerHTML = emptyState("Sign in to see your listings.");
    $("show-post-form").classList.add("hidden");
  };

  if (!auth) { $("profile-content").innerHTML = `<p class="muted" style="margin:0">${esc(configNotice)}</p>`; }
  else onAuthStateChanged(auth, async user => {
    if (!user) return signedOut();
    $("show-post-form").classList.remove("hidden");
    if (location.hash === "#sell") toggleForm(true);
    $("profile-content").innerHTML = `<div class="profile-head"><span class="avatar" aria-hidden="true">${esc(initials(user.displayName || user.email))}</span><div><h2>${esc(user.displayName || "EswaTrade member")}</h2><p>${esc(user.email)}</p></div><button id="logout" class="button outline small" type="button">Sign out</button></div>`;
    $("logout").addEventListener("click", () => signOut(auth).then(() => location.reload()));
    try {
      const snap = await getDocs(query(collection(db, "listings"), where("ownerId", "==", user.uid), limit(50)));
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      $("my-listings").innerHTML = items.length
        ? items.map(i => card(i, { showStatus: true })).join("")
        : emptyState("You have not posted anything yet. Tap <strong>New listing</strong> to start selling.");
    } catch (err) { console.error(err); $("my-listings").innerHTML = emptyState("Could not load your listings."); }
  });

  $("post-form").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("post-message");
    if (!auth?.currentUser) { msg.innerHTML = 'Please <a href="signin.html">sign in</a> first.'; return; }
    const phone = whatsappNumber($("post-phone").value);
    if (!phone) { msg.textContent = "Enter a valid Eswatini number, for example +268 7612 3456."; return; }
    const imageUrl = $("post-image").value.trim();
    if (imageUrl && !safeImage(imageUrl)) { msg.textContent = "The photo link must start with https://"; return; }
    const priceText = $("post-price").value;
    const submit = e.target.querySelector("button[type=submit]");
    try {
      submit.disabled = true;
      await addDoc(collection(db, "listings"), {
        title: $("post-title").value.trim(),
        category: $("post-category").value,
        condition: $("post-condition").value,
        town: $("post-town").value,
        price: priceText === "" ? null : Math.round(Number(priceText)),
        currency: "E",
        negotiable: $("post-negotiable").checked,
        phone,
        description: $("post-description").value.trim(),
        imageUrl,
        ownerId: auth.currentUser.uid,
        ownerName: auth.currentUser.displayName || "",
        createdAt: serverTimestamp(),
        status: "pending_review"
      });
      msg.textContent = "Listing sent. It will appear publicly after a quick review.";
      e.target.reset();
      setTimeout(() => location.reload(), 1500);
    } catch (err) { console.error(err); msg.textContent = "Could not publish your listing. Please try again."; }
    finally { submit.disabled = false; }
  });
}
