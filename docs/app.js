// MyLife web layer. Accounts use Firebase Authentication (Email/Password).
var busy = false;
var mode = "signin";
var auth = null;
var currentUser = null;

function $(id) { return document.getElementById(id); }

// ---------- Firebase ----------
function initFirebase() {
  var cfg = window.MYLIFE_FIREBASE_CONFIG;
  if (!cfg || cfg.apiKey.indexOf("PASTE") === 0) {
    showAuthError("Firebase is not configured yet. Add your config to firebase-config.js.");
    return false;
  }
  if (!firebase.apps.length) { firebase.initializeApp(cfg); }
  auth = firebase.auth();
  return true;
}

// ---------- Screens ----------
var SCREENS = ["loading-screen", "auth-screen", "home-screen", "detail-screen", "account-screen", "vault-screen", "mail-screen", "settings-screen"];
function showScreen(id) {
  SCREENS.forEach(function (s) { $(s).classList.toggle("hidden", s !== id); });
  window.scrollTo(0, 0);
}

// ---------- Helpers ----------
function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

function friendlyError(err) {
  var code = err && err.code ? err.code : "";
  var map = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/email-already-in-use": "That email is already used by another account.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-credential": "Wrong email or password.",
    "auth/wrong-password": "That password is incorrect.",
    "auth/user-not-found": "Wrong email or password.",
    "auth/invalid-login-credentials": "Wrong email or password.",
    "auth/requires-recent-login": "For security, enter your current password and try again.",
    "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/unauthorized-domain": "This site is not allowed in Firebase yet. Add it under Authentication → Settings → Authorized domains.",
    "auth/operation-not-allowed": "Email/Password sign-in is turned off in Firebase."
  };
  return map[code] || (err && err.message) || "Something went wrong. Please try again.";
}

function initialsOf(name, email) {
  var source = (name || email || "?").trim();
  var parts = source.split(/[\s@._-]+/).filter(Boolean);
  var letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

function displayNameOf(user) {
  return user.displayName || (user.email ? user.email.split("@")[0] : "");
}

function setMsg(id, text, ok) {
  var el = $(id);
  el.textContent = text || "";
  el.classList.toggle("ok", !!ok);
  el.classList.toggle("bad", !ok && !!text);
}

// ---------- Auth screen ----------
function showAuthError(msg) { $("auth-error").textContent = msg; }
function showAuthInfo(msg) { $("auth-info").textContent = msg; }

function setMode(next) {
  mode = next;
  var signup = mode === "signup";
  $("auth-name").classList.toggle("hidden", !signup);
  $("auth-subtitle").textContent = signup ? "Create your MyLife account" : "Sign in to continue";
  $("auth-submit").textContent = signup ? "Create Account" : "Sign In";
  $("auth-switch-text").textContent = signup ? "Have an account?" : "No account?";
  $("auth-switch").textContent = signup ? "Sign in" : "Create one";
  $("auth-password").autocomplete = signup ? "new-password" : "current-password";
  $("forgot-row").classList.toggle("hidden", signup);
  showAuthError("");
  showAuthInfo("");
}

function setAuthBusy(on) { busy = on; $("auth-submit").disabled = on; }

function handleAuth(e) {
  e.preventDefault();
  if (busy || !auth) return;

  var name = $("auth-name").value.trim();
  var email = $("auth-email").value.trim().toLowerCase();
  var password = $("auth-password").value;

  showAuthError("");
  showAuthInfo("");

  if (!isValidEmail(email)) { showAuthError("Enter a valid email address."); return; }
  if (!password) { showAuthError("Enter your password."); return; }
  if (mode === "signup" && password.length < 6) {
    showAuthError("Password must be at least 6 characters.");
    return;
  }

  setAuthBusy(true);

  if (mode === "signup") {
    auth.createUserWithEmailAndPassword(email, password)
      .then(function (cred) {
        var displayName = name || email.split("@")[0];
        return cred.user.updateProfile({ displayName: displayName });
      })
      .then(function () { setAuthBusy(false); })
      .catch(function (err) { setAuthBusy(false); showAuthError(friendlyError(err)); });
  } else {
    auth.signInWithEmailAndPassword(email, password)
      .then(function () { setAuthBusy(false); })
      .catch(function (err) { setAuthBusy(false); showAuthError(friendlyError(err)); });
  }
}

function sendReset(e) {
  e.preventDefault();
  var email = $("auth-email").value.trim().toLowerCase();
  showAuthError("");
  showAuthInfo("");
  if (!isValidEmail(email)) {
    showAuthError("Type your email above first, then tap Forgot password again.");
    return;
  }
  auth.sendPasswordResetEmail(email)
    .then(function () { showAuthInfo("If an account exists for that email, a reset link is on its way."); })
    .catch(function (err) { showAuthError(friendlyError(err)); });
}

// ---------- Home ----------
function renderUser(user) {
  var name = displayNameOf(user);
  var initials = initialsOf(user.displayName, user.email);
  $("avatar-initials").textContent = initials;
  $("profile-initials").textContent = initials;
  $("account-initials").textContent = initials;
  $("profile-name").textContent = name;
  $("profile-email").textContent = user.email || "";
  $("account-name-big").textContent = name;
  $("account-email-big").textContent = user.email || "";
}

function showHome(user) {
  currentUser = user;
  (window.myLifeSignInHooks || []).forEach(function (fn) { fn(user); });
  renderUser(user);
  showScreen("home-screen");
  send("core.status");
}

// ---------- Feature screens ----------
var FEATURES = {
  core:  { title: "Core",  icon: "\u21BB", heading: "Sync is not set up yet",
           text: "Core keeps your MyLife data up to date across your devices." },
  vault: { title: "Vault", icon: "\uD83D\uDCC1", heading: "No files yet",
           text: "Vault stores your files, photos, and documents in one place." },
  mail:  { title: "Mail",  icon: "\u2709", heading: "No messages yet",
           text: "Mail lets you send and receive email from your MyLife address." },
  chat:  { title: "Chat",  icon: "\uD83D\uDCAC", heading: "No conversations yet",
           text: "Chat lets you message the people in your MyLife circle." }
};

function openFeature(view) {
  if (view === "vault" && window.openVault) { window.openVault(); return; }
  if (view === "mail" && window.openMail) { window.openMail(); return; }
  var f = FEATURES[view];
  if (!f) return;
  $("detail-title").textContent = f.title;
  $("detail-icon").textContent = f.icon;
  $("detail-heading").textContent = f.heading;
  $("detail-text").textContent = f.text;
  showScreen("detail-screen");
  send(view + ".list");
}

// ---------- Account management ----------
function openAccount() {
  if (!currentUser) return;
  $("edit-name").value = displayNameOf(currentUser);
  $("edit-email").value = currentUser.email || "";
  ["email-password", "pw-current", "pw-new", "pw-confirm", "delete-password", "delete-confirm"]
    .forEach(function (id) { $(id).value = ""; });
  ["profile-msg", "email-msg", "password-msg", "delete-msg"].forEach(function (id) { setMsg(id, "", true); });
  renderUser(currentUser);
  showScreen("account-screen");
}

function reauth(password) {
  var cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, password);
  return currentUser.reauthenticateWithCredential(cred);
}

function saveName(e) {
  e.preventDefault();
  var name = $("edit-name").value.trim();
  if (!name) { setMsg("profile-msg", "Name cannot be empty."); return; }
  if (name.length > 60) { setMsg("profile-msg", "Name must be 60 characters or fewer."); return; }
  currentUser.updateProfile({ displayName: name }).then(function () {
    renderUser(currentUser);
    setMsg("profile-msg", "Name saved.", true);
  }).catch(function (err) { setMsg("profile-msg", friendlyError(err)); });
}

function changeEmail(e) {
  e.preventDefault();
  var email = $("edit-email").value.trim().toLowerCase();
  var password = $("email-password").value;
  if (!isValidEmail(email)) { setMsg("email-msg", "Enter a valid email address."); return; }
  if (!password) { setMsg("email-msg", "Enter your current password to change your email."); return; }
  if (email === currentUser.email) { setMsg("email-msg", "That is already your email."); return; }

  setMsg("email-msg", "Saving...", true);
  reauth(password)
    .then(function () { return currentUser.updateEmail(email); })
    .then(function () {
      $("email-password").value = "";
      renderUser(currentUser);
      setMsg("email-msg", "Email changed.", true);
    })
    .catch(function (err) { setMsg("email-msg", friendlyError(err)); });
}

function changePassword(e) {
  e.preventDefault();
  var current = $("pw-current").value;
  var next = $("pw-new").value;
  var confirm = $("pw-confirm").value;
  if (!current) { setMsg("password-msg", "Enter your current password."); return; }
  if (next.length < 6) { setMsg("password-msg", "New password must be at least 6 characters."); return; }
  if (next !== confirm) { setMsg("password-msg", "The new passwords do not match."); return; }
  if (next === current) { setMsg("password-msg", "Choose a password you have not used here."); return; }

  setMsg("password-msg", "Saving...", true);
  reauth(current)
    .then(function () { return currentUser.updatePassword(next); })
    .then(function () {
      ["pw-current", "pw-new", "pw-confirm"].forEach(function (id) { $(id).value = ""; });
      setMsg("password-msg", "Password changed.", true);
    })
    .catch(function (err) { setMsg("password-msg", friendlyError(err)); });
}

function deleteAccount(e) {
  e.preventDefault();
  var password = $("delete-password").value;
  if ($("delete-confirm").value !== "DELETE") { setMsg("delete-msg", "Type DELETE to confirm."); return; }
  if (!password) { setMsg("delete-msg", "Enter your password to delete your account."); return; }

  setMsg("delete-msg", "Deleting...", true);
  reauth(password)
    .then(function () { return currentUser.delete(); })
    .catch(function (err) { setMsg("delete-msg", friendlyError(err)); });
}

// ---------- Bridge to native C++ (BB10). Falls back to a web preview. ----------
var hasNative = false;

function send(action, payload) {
  if (window.postMessage) {
    window.postMessage(JSON.stringify({ action: action, payload: payload || {} }), "*");
  }
}

window.addEventListener("message", function (event) {
  var msg;
  try { msg = JSON.parse(event.data); } catch (e) { return; }
  hasNative = true;

  if (msg.action === "core.status") {
    $("core-status").textContent = msg.data.online ? "Online" : "Offline";
  } else if (msg.action === "vault.list") {
    $("vault-count").textContent = msg.data.length + " files";
  } else if (msg.action === "mail.list") {
    $("mail-count").textContent = msg.data.length + " messages";
  } else if (msg.action === "chat.list") {
    $("chat-count").textContent = msg.data.length + " chats";
  }
});

function markWebPreview() {
  if (!hasNative) {
    $("core-status").textContent = "Web preview";
    $("vault-count").textContent = "Native only";
    $("chat-count").textContent = "Soon";
  }
}

// ---------- Wire up ----------
$("auth-form").addEventListener("submit", handleAuth);
$("auth-switch").addEventListener("click", function (e) {
  e.preventDefault();
  setMode(mode === "signin" ? "signup" : "signin");
});
$("forgot-link").addEventListener("click", sendReset);
$("toggle-password").addEventListener("click", function () {
  var input = $("auth-password");
  var showing = input.type === "text";
  input.type = showing ? "password" : "text";
  this.textContent = showing ? "Show" : "Hide";
  this.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

$("avatar-btn").addEventListener("click", openAccount);
$("open-account").addEventListener("click", openAccount);
$("app-account").addEventListener("click", openAccount);
$("account-back").addEventListener("click", function () { showScreen("home-screen"); });
$("back").addEventListener("click", function () { showScreen("home-screen"); });

Array.prototype.forEach.call(document.querySelectorAll(".app[data-view]"), function (btn) {
  btn.addEventListener("click", function () { openFeature(btn.getAttribute("data-view")); });
});

$("profile-form").addEventListener("submit", saveName);
$("email-form").addEventListener("submit", changeEmail);
$("password-form").addEventListener("submit", changePassword);
$("delete-form").addEventListener("submit", deleteAccount);
$("account-signout").addEventListener("click", function () { auth.signOut(); });



$("settings-btn").addEventListener("click", function () { if (window.openSettings) window.openSettings(); });

// ---------- Start ----------
if (typeof firebase === "undefined") {
  showScreen("auth-screen");
  showAuthError("Could not load Firebase. Check your internet connection or use a modern browser.");
} else if (initFirebase()) {
  auth.onAuthStateChanged(function (user) {
    if (user) {
      showHome(user);
    } else {
      currentUser = null;
      (window.myLifeSignOutHooks || []).forEach(function (fn) { fn(); });
      $("auth-password").value = "";
      showScreen("auth-screen");
      setMode("signin");
    }
  });
} else {
  showScreen("auth-screen");
  setMode("signin");
}
setTimeout(markWebPreview, 1500);
