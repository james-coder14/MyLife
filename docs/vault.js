// MyLife Vault: private notes stored in Firestore at users/{uid}/vault/{noteId}.
// Requires the Firestore rules shown in the setup guide.

(function () {
  var notes = [];
  var currentId = null; // null means a new note

  function $(id) { return document.getElementById(id); }

  function uid() {
    var user = firebase.auth().currentUser;
    return user ? user.uid : null;
  }

  function vaultRef() {
    return firebase.firestore().collection("users").doc(uid()).collection("vault");
  }

  function setMsg(id, text, ok) {
    var el = $(id);
    el.textContent = text || "";
    el.classList.toggle("ok", !!ok);
    el.classList.toggle("bad", !ok && !!text);
  }

  function friendly(err) {
    var code = err && err.code ? err.code : "";
    if (code === "permission-denied") {
      return "Vault is not allowed yet. Check your Firestore rules in the Firebase console.";
    }
    if (code === "unavailable") {
      return "Cannot reach Vault right now. Check your internet connection.";
    }
    if (code === "failed-precondition") {
      return "Firestore is not set up yet. Create the database in the Firebase console.";
    }
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  function showView(view) {
    $("vault-list-view").classList.toggle("hidden", view !== "list");
    $("vault-editor-view").classList.toggle("hidden", view !== "editor");
    window.scrollTo(0, 0);
  }

  function showVaultScreen() {
    var screens = ["loading-screen", "auth-screen", "home-screen", "detail-screen", "account-screen", "vault-screen"];
    screens.forEach(function (id) {
      $(id).classList.toggle("hidden", id !== "vault-screen");
    });
  }

  function formatDate(ts) {
    if (!ts || !ts.toDate) return "";
    var d = ts.toDate();
    return d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function sortNotes() {
    var mode = (window.MyLifePrefs && window.MyLifePrefs.vaultSort) || "newest";
    notes.sort(function (a, b) {
      if (mode === "title") { return (a.title || "").localeCompare(b.title || ""); }
      var ta = a.updatedAt && a.updatedAt.toMillis ? a.updatedAt.toMillis() : Date.now();
      var tb = b.updatedAt && b.updatedAt.toMillis ? b.updatedAt.toMillis() : Date.now();
      return mode === "oldest" ? ta - tb : tb - ta;
    });
  }

  function renderList() {
    sortNotes();
    var list = $("vault-list");
    list.innerHTML = "";
    if (notes.length === 0) {
      var empty = document.createElement("p");
      empty.className = "muted empty-list";
      empty.textContent = "No notes yet. Tap New to add one.";
      list.appendChild(empty);
    }
    notes.forEach(function (n) {
      var row = document.createElement("button");
      row.className = "list-row";
      row.type = "button";
      var title = document.createElement("strong");
      title.textContent = n.title || "Untitled";
      var meta = document.createElement("small");
      meta.className = "muted";
      meta.textContent = formatDate(n.updatedAt);
      row.appendChild(title);
      row.appendChild(meta);
      row.addEventListener("click", function () { openEditor(n.id); });
      list.appendChild(row);
    });
    var countEl = document.getElementById("vault-count");
    if (countEl) { countEl.textContent = notes.length + (notes.length === 1 ? " note" : " notes"); }
  }

  function loadNotes() {
    setMsg("vault-msg", "Loading...", true);
    return vaultRef().orderBy("updatedAt", "desc").get().then(function (snap) {
      notes = [];
      snap.forEach(function (doc) {
        var d = doc.data();
        notes.push({ id: doc.id, title: d.title || "", body: d.body || "", updatedAt: d.updatedAt });
      });
      setMsg("vault-msg", "", true);
      renderList();
    }).catch(function (err) {
      setMsg("vault-msg", friendly(err));
    });
  }

  function openVault() {
    if (!uid()) return;
    showVaultScreen();
    showView("list");
    loadNotes();
  }

  function openEditor(id) {
    currentId = id || null;
    var note = null;
    if (id) {
      note = notes.filter(function (n) { return n.id === id; })[0];
    }
    $("note-title").value = note ? note.title : "";
    $("note-body").value = note ? note.body : "";
    $("note-delete").classList.toggle("hidden", !id);
    setMsg("note-msg", "", true);
    showView("editor");
  }

  function saveNote(e) {
    e.preventDefault();
    var title = $("note-title").value.trim();
    var body = $("note-body").value;
    if (!title && !body.trim()) {
      setMsg("note-msg", "Write a title or some text before saving.");
      return;
    }
    var data = {
      title: title,
      body: body,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    setMsg("note-msg", "Saving...", true);

    var write = currentId
      ? vaultRef().doc(currentId).update(data).then(function () { return currentId; })
      : vaultRef().add(data).then(function (ref) { return ref.id; });

    write.then(function () {
      setMsg("note-msg", "Saved.", true);
      return loadNotes().then(function () { showView("list"); });
    }).catch(function (err) {
      setMsg("note-msg", friendly(err));
    });
  }

  function deleteNote() {
    if (!currentId) return;
    if (!window.confirm("Delete this note? This cannot be undone.")) return;
    setMsg("note-msg", "Deleting...", true);
    vaultRef().doc(currentId).delete().then(function () {
      return loadNotes().then(function () { showView("list"); });
    }).catch(function (err) {
      setMsg("note-msg", friendly(err));
    });
  }

  // ---------- Wire up ----------
  $("vault-back").addEventListener("click", function () {
    $("home-screen").classList.remove("hidden");
    ["vault-screen"].forEach(function (id) { $(id).classList.add("hidden"); });
    window.scrollTo(0, 0);
  });
  $("vault-new").addEventListener("click", function () { openEditor(null); });
  $("note-cancel").addEventListener("click", function () { showView("list"); });
  $("note-delete").addEventListener("click", deleteNote);
  $("note-form").addEventListener("submit", saveNote);

  // Reset when someone signs out.
  window.myLifeSignOutHooks = window.myLifeSignOutHooks || [];
  window.myLifeSignOutHooks.push(function () {
    notes = [];
    currentId = null;
    $("vault-list").innerHTML = "";
  });

  window.openVault = openVault;
})();
