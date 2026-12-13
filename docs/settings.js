// MyLife Settings: preferences stored at users/{uid}/settings/prefs.
(function () {
  var DEFAULTS = { theme: "system", showStatus: true, signature: "", vaultSort: "newest" };
  window.MyLifePrefs = Object.assign({}, DEFAULTS);

  function $(id) { return document.getElementById(id); }

  function applyPrefs() {
    var p = window.MyLifePrefs;
    var light = p.theme === "light" ||
      (p.theme === "system" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
    document.documentElement.setAttribute("data-theme", light ? "light" : "dark");
    document.documentElement.classList.toggle("hide-status", !p.showStatus);
  }

  function prefsRef(uid) {
    return firebase.firestore().collection("users").doc(uid).collection("settings").doc("prefs");
  }

  function loadPrefs(user) {
    return prefsRef(user.uid).get().then(function (snap) {
      if (snap.exists) { window.MyLifePrefs = Object.assign({}, DEFAULTS, snap.data()); }
      applyPrefs();
    }).catch(function () { applyPrefs(); });
  }

  function setMsg(text, ok) {
    var el = $("settings-msg");
    el.textContent = text || "";
    el.classList.toggle("ok", !!ok);
    el.classList.toggle("bad", !ok && !!text);
  }

  function fillForm() {
    var p = window.MyLifePrefs;
    $("set-theme").value = p.theme;
    $("set-status").checked = !!p.showStatus;
    $("set-signature").value = p.signature || "";
    $("set-sort").value = p.vaultSort;
    setMsg("");
  }

  function openSettings() {
    fillForm();
    ["home-screen", "detail-screen", "account-screen", "vault-screen", "mail-screen", "auth-screen", "loading-screen"]
      .forEach(function (id) { $(id).classList.add("hidden"); });
    $("settings-screen").classList.remove("hidden");
    window.scrollTo(0, 0);
  }

  function saveSettings() {
    var user = firebase.auth().currentUser;
    if (!user) return;
    var prefs = {
      theme: $("set-theme").value,
      showStatus: $("set-status").checked,
      signature: $("set-signature").value.slice(0, 300),
      vaultSort: $("set-sort").value
    };
    setMsg("Saving...", true);
    prefsRef(user.uid).set(prefs, { merge: true }).then(function () {
      window.MyLifePrefs = Object.assign({}, DEFAULTS, prefs);
      applyPrefs();
      setMsg("Settings saved.", true);
    }).catch(function (err) {
      setMsg(err && err.code === "permission-denied"
        ? "Settings are not allowed yet. Check your Firestore rules."
        : (err && err.message) || "Could not save settings.");
    });
  }

  // Preview theme and status bar as the user changes them.
  $("set-theme").addEventListener("change", function () {
    window.MyLifePrefs.theme = this.value;
    applyPrefs();
  });
  $("set-status").addEventListener("change", function () {
    window.MyLifePrefs.showStatus = this.checked;
    applyPrefs();
  });

  $("settings-save").addEventListener("click", saveSettings);
  $("settings-back").addEventListener("click", function () {
    $("settings-screen").classList.add("hidden");
    $("home-screen").classList.remove("hidden");
    window.scrollTo(0, 0);
  });

  window.openSettings = openSettings;
  window.myLifeSignInHooks = window.myLifeSignInHooks || [];
  window.myLifeSignInHooks.push(loadPrefs);
  window.myLifeSignOutHooks = window.myLifeSignOutHooks || [];
  window.myLifeSignOutHooks.push(function () {
    window.MyLifePrefs = Object.assign({}, DEFAULTS);
    applyPrefs();
  });

  applyPrefs();
})();
