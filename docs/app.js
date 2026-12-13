// MyLife web layer. Accounts use Firebase Authentication (Email/Password).
// Requires a modern browser. The old BB10 browser cannot run Firebase.

var busy = false;
var mode = "signin"; // or "signup"
var auth = null;

function $(id) { return document.getElementById(id); }

// ---------- Firebase setup ----------
function initFirebase() {
  var cfg = window.MYLIFE_FIREBASE_CONFIG;
  if (!cfg || cfg.apiKey.indexOf("PASTE") === 0) {
    showError("Firebase is not configured yet. Add your config to firebase-config.js.");
    return false;
  }
  if (!firebase.apps.length) { firebase.initializeApp(cfg); }
  auth = firebase.auth();
  return true;
}

// ---------- Screens ----------
var SCREENS = ["loading-screen", "auth-screen", "home-screen", "detail-screen"];

function showScreen(id) {
  SCREENS.forEach(function (s) { $(s).classList.toggle("hidden", s !== id); });
  window.scrollTo(0, 0);
}

// ---------- Auth screen ----------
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
  showError("");
  showInfo("");
}

function showError(msg) { $("auth-error").textContent = msg; }
function showInfo(msg) { $("auth-info").textContent = msg; }

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Turn Firebase error codes into plain messages.
function friendlyError(err) {
  var code = err && err.code ? err.code : "";
  var map = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/email-already-in-use": "An account with that email already exists.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-credential": "Wrong email or password.",
    "auth/wrong-password": "Wrong email or password.",
    "auth/user-not-found": "Wrong email or password.",
    "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    "auth/unauthorized-domain": "This website is not allowed in Firebase yet. Add it under Authentication → Settings → Authorized domains."
  };
  return map[code] || "Something went wrong. Please try again.";
}

function setBusy(on) {
  busy = on;
  $("auth-submit").disabled = on;
}

function handleAuth(e) {
  e.preventDefault();
  if (busy || !auth) return;

  var name = $("auth-name").value.trim();
  var email = $("auth-email").value.trim();
  var password = $("auth-password").value;

  showError("");
  showInfo("");

  if (!isValidEmail(email)) { showError("Enter a valid email address."); return; }
  if (!password) { showError("Enter your password."); return; }
  if (mode === "signup" && password.length < 6) {
    showError("Password must be at least 6 characters.");
    return;
  }

  setBusy(true);

  if (mode === "signup") {
    auth.createUserWithEmailAndPassword(email, password)
      .then(function (cred) {
        var displayName = name || email.split("@")[0];
        return cred.user.updateProfile({ displayName: displayName }).then(function () {
          return cred.user;
        });
      })
      .then(function () { setBusy(false); })
      .catch(function (err) {
        setBusy(false);
        showError(friendlyError(err));
      });
  } else {
    auth.signInWithEmailAndPassword(email, password)
      .then(function () { setBusy(false); })
      .catch(function (err) {
        setBusy(false);
        showError(friendlyError(err));
      });
  }
}

function sendReset(e) {
  e.preventDefault();
  var email = $("auth-email").value.trim();
  showError("");
  showInfo("");
  if (!isValidEmail(email)) {
    showError("Type your email above first, then tap Forgot password again.");
    return;
  }
  auth.sendPasswordResetEmail(email)
    .then(function () { showInfo("If an account exists for that email, a reset link is on its way."); })
    .catch(function (err) { showError(friendlyError(err)); });
}

// ---------- Home and features ----------
function showHome(user) {
  $("user-name").textContent = user.displayName || user.email;
  showScreen("home-screen");
  send("core.status");
}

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

$("forgot-link").addEventListener("click", sendReset);

$("toggle-password").addEventListener("click", function () {
  var input = $("auth-password");
  var showing = input.type === "text";
  input.type = showing ? "password" : "text";
  this.textContent = showing ? "Show" : "Hide";
  this.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

$("signout").addEventListener("click", function () {
  auth.signOut();
});

$("back").addEventListener("click", function () {
  showScreen("home-screen");
});

Array.prototype.forEach.call(document.querySelectorAll(".tile"), function (tile) {
  tile.addEventListener("click", function () {
    openFeature(tile.getAttribute("data-view"));
  });
});

// ---------- Start ----------
if (typeof firebase === "undefined") {
  showScreen("auth-screen");
  showError("Could not load Firebase. Check your internet connection or use a modern browser.");
} else if (initFirebase()) {
  // Keeps the user signed in across reloads and reacts to sign-in/out.
  auth.onAuthStateChanged(function (user) {
    if (user) {
      showHome(user);
    } else {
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
