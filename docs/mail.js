// MyLife Mail: messages between MyLife accounts, stored in the top-level "mail" collection.
(function () {
  var inbox = [];
  var sent = [];
  var tab = "inbox";
  var openId = null;

  function $(id) { return document.getElementById(id); }
  function me() { return firebase.auth().currentUser; }
  function myEmail() { return ((me() && me().email) || "").toLowerCase(); }
  function mailRef() { return firebase.firestore().collection("mail"); }

  function setMsg(id, text, ok) {
    var el = $(id);
    el.textContent = text || "";
    el.classList.toggle("ok", !!ok);
    el.classList.toggle("bad", !ok && !!text);
  }

  function friendly(err) {
    var code = err && err.code ? err.code : "";
    if (code === "permission-denied") return "Mail is not allowed yet. Check your Firestore rules.";
    if (code === "unavailable") return "Cannot reach Mail right now. Check your internet connection.";
    if (code === "failed-precondition") return "Firestore is not set up yet. Create the database in the Firebase console.";
    return (err && err.message) || "Something went wrong. Please try again.";
  }

  function millis(ts) { return ts && ts.toMillis ? ts.toMillis() : Date.now(); }

  function formatDate(ts) {
    if (!ts || !ts.toDate) return "Sending...";
    var d = ts.toDate();
    if (d.toDateString() === new Date().toDateString()) {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  function toItems(snap) {
    var out = [];
    snap.forEach(function (doc) { out.push(Object.assign({ id: doc.id }, doc.data())); });
    out.sort(function (a, b) { return millis(b.createdAt) - millis(a.createdAt); });
    return out;
  }

  function updateCount() {
    var unread = inbox.filter(function (m) { return !m.read; }).length;
    $("mail-count").textContent = unread > 0 ? unread + " unread" : inbox.length + " messages";
  }

  function loadMail() {
    if (!me()) return Promise.resolve();
    setMsg("mail-msg", "Loading...", true);
    return Promise.all([
      mailRef().where("toEmail", "==", myEmail()).get(),
      mailRef().where("fromUid", "==", me().uid).get()
    ]).then(function (results) {
      inbox = toItems(results[0]);
      sent = toItems(results[1]);
      setMsg("mail-msg", "", true);
      updateCount();
      renderList();
    }).catch(function (err) {
      setMsg("mail-msg", friendly(err));
    });
  }

  function currentList() { return tab === "inbox" ? inbox : sent; }

  function renderList() {
    var list = $("mail-list");
    list.innerHTML = "";
    var items = currentList();
    if (items.length === 0) {
      var empty = document.createElement("p");
      empty.className = "muted empty-list";
      empty.textContent = tab === "inbox" ? "Your inbox is empty." : "You have not sent any mail yet.";
      list.appendChild(empty);
      return;
    }
    items.forEach(function (m) {
      var row = document.createElement("button");
      row.type = "button";
      row.className = "mail-row";

      var dot = document.createElement("span");
      dot.className = "dot" + (tab === "inbox" && !m.read ? "" : " off");

      var main = document.createElement("span");
      main.className = "mail-main";
      var who = document.createElement("span");
      who.className = "who";
      who.textContent = tab === "inbox" ? (m.fromName || m.fromEmail) : ("To: " + m.toEmail);
      var subj = document.createElement("span");
      subj.className = "subj";
      subj.textContent = m.subject || "(no subject)";
      var snip = document.createElement("span");
      snip.className = "snip";
      snip.textContent = (m.body || "").replace(/\s+/g, " ").slice(0, 80);
      main.appendChild(who);
      main.appendChild(subj);
      main.appendChild(snip);

      var date = document.createElement("span");
      date.className = "mail-date";
      date.textContent = formatDate(m.createdAt);

      row.appendChild(dot);
      row.appendChild(main);
      row.appendChild(date);
      row.addEventListener("click", function () { openMessage(m.id); });
      list.appendChild(row);
    });
  }

  function showView(view) {
    $("mail-list-view").classList.toggle("hidden", view !== "list");
    $("mail-read-view").classList.toggle("hidden", view !== "read");
    $("mail-compose-view").classList.toggle("hidden", view !== "compose");
    window.scrollTo(0, 0);
  }

  function setTab(next) {
    tab = next;
    $("tab-inbox").classList.toggle("active", tab === "inbox");
    $("tab-sent").classList.toggle("active", tab === "sent");
    renderList();
  }

  function openMail() {
    if (!me()) return;
    ["home-screen", "detail-screen", "account-screen", "vault-screen", "settings-screen", "auth-screen", "loading-screen"]
      .forEach(function (id) { $(id).classList.add("hidden"); });
    $("mail-screen").classList.remove("hidden");
    showView("list");
    setTab("inbox");
    loadMail();
  }

  function findById(id) {
    return inbox.concat(sent).filter(function (m) { return m.id === id; })[0];
  }

  function openMessage(id) {
    var m = findById(id);
    if (!m) return;
    openId = id;
    $("read-subject").textContent = m.subject || "(no subject)";
    $("read-meta").textContent = (tab === "inbox"
      ? "From " + (m.fromName || m.fromEmail) + " <" + m.fromEmail + ">"
      : "To " + m.toEmail) + " \u00B7 " + formatDate(m.createdAt);
    $("read-body").textContent = m.body || "";
    $("read-reply").classList.toggle("hidden", tab !== "inbox");
    showView("read");

    // Mark as read when the recipient opens it.
    if (tab === "inbox" && !m.read) {
      m.read = true;
      mailRef().doc(id).update({ read: true }).catch(function () {});
      updateCount();
      renderList();
    }
  }

  function signature() {
    var p = window.MyLifePrefs || {};
    return p.signature ? "\n\n-- \n" + p.signature : "";
  }

  function openCompose(prefill) {
    $("compose-to").value = prefill ? prefill.to : "";
    $("compose-subject").value = prefill ? prefill.subject : "";
    $("compose-body").value = prefill && prefill.body ? prefill.body : signature();
    setMsg("compose-msg", "", true);
    showView("compose");
  }

  function send(e) {
    e.preventDefault();
    var to = $("compose-to").value.trim().toLowerCase();
    var subject = $("compose-subject").value.trim();
    var body = $("compose-body").value;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setMsg("compose-msg", "Enter a valid recipient email."); return; }
    if (to === myEmail()) { setMsg("compose-msg", "You cannot send mail to yourself."); return; }
    if (!subject && !body.trim()) { setMsg("compose-msg", "Add a subject or a message."); return; }

    var user = me();
    setMsg("compose-msg", "Sending...", true);
    mailRef().add({
      fromUid: user.uid,
      fromEmail: myEmail(),
      fromName: user.displayName || myEmail(),
      toEmail: to,
      subject: subject,
      body: body,
      read: false,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).then(function () {
      setMsg("compose-msg", "Sent.", true);
      return loadMail().then(function () {
        setTab("sent");
        showView("list");
      });
    }).catch(function (err) {
      setMsg("compose-msg", friendly(err));
    });
  }

  // ---------- Wire up ----------
  $("mail-back").addEventListener("click", function () {
    $("mail-screen").classList.add("hidden");
    $("home-screen").classList.remove("hidden");
    window.scrollTo(0, 0);
  });
  $("mail-compose-btn").addEventListener("click", function () { openCompose(null); });
  $("tab-inbox").addEventListener("click", function () { setTab("inbox"); showView("list"); });
  $("tab-sent").addEventListener("click", function () { setTab("sent"); showView("list"); });
  $("read-back").addEventListener("click", function () { showView("list"); });
  $("read-reply").addEventListener("click", function () {
    var m = findById(openId);
    if (!m) return;
    var quoted = "\n\n\nOn " + formatDate(m.createdAt) + ", " + (m.fromName || m.fromEmail) + " wrote:\n> " +
      (m.body || "").split("\n").join("\n> ");
    openCompose({
      to: m.fromEmail,
      subject: /^re:/i.test(m.subject || "") ? m.subject : "Re: " + (m.subject || ""),
      body: quoted + signature()
    });
  });
  $("compose-cancel").addEventListener("click", function () { showView("list"); });
  $("compose-form").addEventListener("submit", send);

  window.openMail = openMail;
  window.myLifeSignOutHooks = window.myLifeSignOutHooks || [];
  window.myLifeSignOutHooks.push(function () {
    inbox = []; sent = []; openId = null;
    $("mail-list").innerHTML = "";
  });
})();
