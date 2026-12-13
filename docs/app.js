// MyLife web layer. Works in modern browsers and in the BB10 WebView.
// Demo accounts live in localStorage. This is NOT a secure account system.

var USERS_KEY = "mylife.users";
var SESSION_KEY = "mylife.session";
var LAST_EMAIL_KEY = "mylife.lastEmail";

function $(id) { return document.getElementById(id); }

// ---------- Accounts ----------
function loadUsers() {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || "{}"); }
  catch (e) { return {}; }
}
function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

// Hash with SHA-256 + a random salt when Web Crypto is available.
// Older browsers (including the BB10 WebView) fall back to storing the
// password in plain text, which is another reason this is demo-only.
function hashPassword(password, salt) {
  if (window.crypto && window.crypto.subtle && window.TextEncoder) {
    var data = new TextEncoder().encode(salt + ":" + password);
    return window.crypto.subtle.digest("SHA-256", data).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        hex += ("0" + bytes[i].toString(16)).slice(-2);
      }
      return "sha256:" + hex;
    });
  }
  return Promise.resolve("plain:" + password);
}

function randomSalt() {
  var s = "";
  for (var i = 0; i < 16; i++) { s += Math.floor(Math.random() * 16).toString(16); }
  return s;
}

// ---------- Auth screen ----------
var mode = "signin"; // or "signup"
var busy = false;

function setMode(next) {
  mode = next;
  var signup = mode === "signup";
  $("auth-name").classList.toggle("hidden", !signup);
  $("auth-subtitle").textContent = signup ? "Create your MyLife account" : "Sign in to continue";
  $("auth-submit").textContent = signup ? "Create Account" : "Sign In";
  $("auth-switch-text").textContent = signup ? "Have an account?" : "No account?";
  $("auth-switch").textContent = signup ? "Sign in" : "Create one";
  $("auth-password").autocomplete = signup ? "new-password" : "current-password";
  showError("");
}

function showError(msg) { $("auth-error").textContent = msg; }

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function handleAuth(e) {
  e.preventDefault();
  if (busy) return;

  var name = $("auth-name").value.trim();
  var email = $("auth-email").value.trim().toLowerCase();
  var password = $("auth-password").value;

  if (!isValidEmail(email)) { showError("Enter a valid email address."); return; }
  if (!password) { showError("Enter your password."); return; }
  if (mode === "signup" && password.length < 6) {
    showError("Password must be at least 6 characters.");
    return;
  }

  var users = loadUsers();
  busy = true;
  $("auth-submit").disabled = true;

  if (mode === "signup") {
    if (users[email]) {
      finishAuth(false, "An account with that email already exists.");
      return;
    }
    var salt = randomSalt();
    hashPassword(password, salt).then(function (hash) {
      users[email] = { name: name || email.split("@")[0], salt: salt, hash: hash };
      saveUsers(users);
      startSession(email);
      finishAuth(true);
    });
  } else {
    var user = users[email];
    if (!user) {
      finishAuth(false, "Wrong email or password.");
      return;
    }
    hashPassword(password, user.salt || "").then(function (hash) {
      if (hash === user.hash) {
        startSession(email);
        finishAuth(true);
      } else {
        finishAuth(false, "Wrong email or password.");
      }
    });
  }
}

function finishAuth(ok, msg) {
  busy = false;
  $("auth-submit").disabled = false;
  if (!ok) { showError(msg); }
}

function startSession(email) {
  localStorage.setItem(SESSION_KEY, email);
  localStorage.setItem(LAST_EMAIL_KEY, email);
  showHome(email);
}

function signOut() {
  localStorage.removeItem(SESSION_KEY);
  $("auth-password").value = "";
  showScreen("auth-screen");
  setMode("signin");
}

// ---------- Screens ----------
var SCREENS = ["auth-screen", "home-screen", "detail-screen"];

function showScreen(id) {
  SCREENS.forEach(function (s) {
    $(s).classList.toggle("hidden", s !== id);
  });
  window.scrollTo(0, 0);
}

function showHome(email) {
  var user = loadUsers()[email];
  $("user-name").textContent = user ? user.name : email;
  showScreen("home-screen");
  send("core.status");
}

// Each feature's detail screen. Text is written for the empty state.
var FEATURES = {
  core:  { title: "Core",  icon: "\u21BB", heading: "Sync is not set up yet",
           text: "Core will keep your MyLife data up to date across your devices." },
  vault: { title: "Vault", icon: "\uD83D\uDCC1", heading: "No files yet",
           text: "Vault will store your files, photos, and documents in one place." },
  mail:  { title: "Mail",  icon: "\u2709", heading: "No messages yet",
           text: "Mail will let you send and receive email from your MyLife address." },
  chat:  { title: "Chat",  icon: "\uD83D\uDCAC", heading: "No conversations yet",
           text: "Chat will let you message the people in your MyLife circle." }
};

function openFeature(view) {
  var f = FEATURES[view];
  if (!f) return;
  $("detail-title").textContent = f.title;
  $("detail-icon").textContent = f.icon;
  $("detail-heading").textContent = f.heading;
  $("detail-text").textContent = f.text;
  showScreen("detail-screen");
  send(view + ".list");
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
    $("mail-count").textContent = "Coming soon";
    $("chat-count").textContent = "Coming soon";
  }
}

// ---------- Wire up ----------
$("auth-form").addEventListener("submit", handleAuth);

$("auth-switch").addEventListener("click", function (e) {
  e.preventDefault();
  setMode(mode === "signin" ? "signup" : "signin");
});

$("toggle-password").addEventListener("click", function () {
  var input = $("auth-password");
  var showing = input.type === "text";
  input.type = showing ? "password" : "text";
  this.textContent = showing ? "Show" : "Hide";
  this.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

$("signout").addEventListener("click", signOut);
$("back").addEventListener("click", function () { showScreen("home-screen"); });

Array.prototype.forEach.call(document.querySelectorAll(".tile"), function (tile) {
  tile.addEventListener("click", function () {
    openFeature(tile.getAttribute("data-view"));
  });
});

// ---------- Start ----------
var lastEmail = localStorage.getItem(LAST_EMAIL_KEY);
if (lastEmail) { $("auth-email").value = lastEmail; }

var session = localStorage.getItem(SESSION_KEY);
if (session && loadUsers()[session]) {
  showHome(session);
} else {
  showScreen("auth-screen");
  setMode("signin");
}
setTimeout(markWebPreview, 1500);
