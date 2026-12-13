// MyLife web layer. Runs in browsers and in the BB10 WebView.
// Demo accounts are kept in localStorage. This is NOT secure for real use.

var STORE_KEY = "mylife.users";
var SESSION_KEY = "mylife.session";

function $(id) { return document.getElementById(id); }

// ---------- Demo account storage ----------
function loadUsers() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); }
  catch (e) { return {}; }
}
function saveUsers(users) {
  localStorage.setItem(STORE_KEY, JSON.stringify(users));
}

// ---------- Auth screen ----------
var mode = "signin"; // or "signup"

function setMode(next) {
  mode = next;
  var signup = mode === "signup";
  $("auth-name").classList.toggle("hidden", !signup);
  $("auth-subtitle").textContent = signup ? "Create your MyLife account" : "Sign in to continue";
  $("auth-submit").textContent = signup ? "Create Account" : "Sign In";
  $("auth-switch-text").textContent = signup ? "Have an account?" : "No account?";
  $("auth-switch").textContent = signup ? "Sign in" : "Create one";
  $("auth-error").textContent = "";
}

function showError(msg) { $("auth-error").textContent = msg; }

function handleAuth(e) {
  e.preventDefault();
  var name = $("auth-name").value.trim();
  var email = $("auth-email").value.trim().toLowerCase();
  var password = $("auth-password").value;

  if (!email || !password) { showError("Enter your email and password."); return; }
  if (password.length < 6) { showError("Password must be at least 6 characters."); return; }

  var users = loadUsers();

  if (mode === "signup") {
    if (users[email]) { showError("An account with that email already exists."); return; }
    users[email] = { name: name || email.split("@")[0], password: password };
    saveUsers(users);
    startSession(email);
  } else {
    var user = users[email];
    if (!user || user.password !== password) { showError("Wrong email or password."); return; }
    startSession(email);
  }
}

function startSession(email) {
  localStorage.setItem(SESSION_KEY, email);
  showHome(email);
}

function signOut() {
  localStorage.removeItem(SESSION_KEY);
  $("auth-password").value = "";
  showAuth();
}

function showAuth() {
  $("home-screen").classList.add("hidden");
  $("auth-screen").classList.remove("hidden");
  setMode("signin");
}

function showHome(email) {
  var users = loadUsers();
  var user = users[email];
  $("user-name").textContent = user ? user.name : email;
  $("auth-screen").classList.add("hidden");
  $("home-screen").classList.remove("hidden");
  send("core.status");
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

// If the native bridge never answers, show a clear web-preview status.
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
$("signout").addEventListener("click", signOut);

Array.prototype.forEach.call(document.querySelectorAll(".tile"), function (tile) {
  tile.addEventListener("click", function () {
    var view = tile.getAttribute("data-view");
    send(view + ".list");
  });
});

// Start: go straight home if a session exists.
var session = localStorage.getItem(SESSION_KEY);
if (session && loadUsers()[session]) {
  showHome(session);
} else {
  showAuth();
}
setTimeout(markWebPreview, 1500);
