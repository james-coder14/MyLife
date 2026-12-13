// Sends a message to C++ and handles replies.
function send(action, payload) {
  window.postMessage(JSON.stringify({ action: action, payload: payload || {} }), "*");
}

// C++ -> JS replies arrive here.
window.addEventListener("message", function (event) {
  var msg;
  try { msg = JSON.parse(event.data); } catch (e) { return; }

  if (msg.action === "core.status") {
    document.getElementById("core-status").textContent =
      msg.data.online ? "Online" : "Offline";
  } else if (msg.action === "vault.list") {
    document.getElementById("vault-count").textContent = msg.data.length + " files";
  } else if (msg.action === "mail.list") {
    document.getElementById("mail-count").textContent = msg.data.length + " messages";
  } else if (msg.action === "chat.list") {
    document.getElementById("chat-count").textContent = msg.data.length + " chats";
  }
});

// Card taps request data for that section.
Array.prototype.forEach.call(document.querySelectorAll(".card"), function (card) {
  card.addEventListener("click", function () {
    var view = card.getAttribute("data-view");
    if (view === "core") send("core.status");
    if (view === "vault") send("vault.list");
    if (view === "mail") send("mail.list");
    if (view === "chat") send("chat.list");
  });
});

// Load initial state on start.
send("core.status");
