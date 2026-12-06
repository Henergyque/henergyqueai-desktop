// Widget de discussion HenergyqueAI.
// <script src="https://henergyqueai.fr/widget.js" data-key="hwk_…" data-title="Assistant" data-color="#c4603f" async></script>
// Isolé dans un Shadow DOM : il n'hérite pas des styles du site et ne les
// modifie pas. La conversation reste dans l'onglet (sessionStorage).
(function () {
  var script = document.currentScript;
  if (!script || window.__henergyqueWidget) return;
  window.__henergyqueWidget = true;
  var key = script.getAttribute("data-key") || "";
  var title = (script.getAttribute("data-title") || "Assistant").slice(0, 40);
  var color = /^#[0-9a-fA-F]{6}$/.test(script.getAttribute("data-color") || "") ? script.getAttribute("data-color") : "#c4603f";
  var position = script.getAttribute("data-position") === "left" ? "left" : "right";
  var welcome = script.getAttribute("data-welcome") || "Bonjour ! Comment puis-je vous aider ?";
  var api = new URL(script.src).origin + "/api/widget/chat";
  var store = "henergyqueai-widget:" + key;
  var messages = [];
  try {
    messages = JSON.parse(sessionStorage.getItem(store) || "[]").slice(-12);
  } catch (e) {
    messages = [];
  }

  var host = document.createElement("div");
  host.setAttribute("data-henergyqueai-widget", "");
  var root = host.attachShadow({ mode: "open" });
  root.innerHTML =
    "<style>" +
    ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}" +
    ".launcher{position:fixed;bottom:20px;" + position + ":20px;z-index:2147483000;width:56px;height:56px;border:0;border-radius:50%;background:" + color + ";color:#fff;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);display:grid;place-items:center}" +
    ".launcher:focus-visible,.send:focus-visible,.close:focus-visible{outline:3px solid #2b1d18;outline-offset:2px}" +
    ".panel{position:fixed;bottom:88px;" + position + ":20px;z-index:2147483000;width:min(370px,calc(100vw - 24px));height:min(540px,calc(100vh - 110px));display:flex;flex-direction:column;background:#fffdf8;color:#2b1d18;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.28);overflow:hidden}" +
    ".panel[hidden]{display:none}" +
    ".head{display:flex;align-items:center;gap:8px;padding:12px 14px;background:" + color + ";color:#fff}" +
    ".head strong{flex:1;font-size:15px}" +
    ".close{border:0;background:transparent;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px}" +
    ".log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}" +
    ".msg{max-width:85%;padding:9px 12px;border-radius:12px;font-size:14.5px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".bot{align-self:flex-start;background:#f1ebdf}" +
    ".me{align-self:flex-end;background:" + color + ";color:#fff}" +
    ".error{align-self:center;color:#9a3f2a;font-size:13px;text-align:center}" +
    ".typing{align-self:flex-start;color:#76604f;font-size:13px}" +
    "form{display:flex;gap:8px;padding:10px;border-top:1px solid #e3d7c1}" +
    "textarea{flex:1;resize:none;border:1px solid #d9c6a6;border-radius:10px;padding:9px 10px;font-size:14.5px;max-height:120px;color:#2b1d18;background:#fff}" +
    ".send{border:0;border-radius:10px;background:" + color + ";color:#fff;padding:0 14px;font-size:14px;font-weight:600;cursor:pointer}" +
    ".send:disabled{opacity:.6;cursor:default}" +
    ".foot{padding:0 10px 8px;font-size:11px;color:#76604f;text-align:center}" +
    ".foot a{color:inherit}" +
    "code{background:rgba(0,0,0,.07);padding:0 4px;border-radius:4px}" +
    "</style>" +
    '<button class="launcher" type="button" aria-expanded="false" aria-controls="panel"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></button>' +
    '<section class="panel" id="panel" role="dialog" aria-modal="false" hidden>' +
    '<div class="head"><strong></strong><button class="close" type="button" aria-label="Fermer">×</button></div>' +
    '<div class="log" role="log" aria-live="polite"></div>' +
    '<form><textarea rows="1" maxlength="2000" placeholder="Votre message…" aria-label="Votre message"></textarea><button class="send" type="submit">Envoyer</button></form>' +
    '<div class="foot">Réponses générées par une IA, qui peut se tromper · <a href="https://henergyqueai.fr" target="_blank" rel="noopener">HenergyqueAI</a></div>' +
    "</section>";

  var launcher = root.querySelector(".launcher");
  var panel = root.querySelector(".panel");
  var log = root.querySelector(".log");
  var form = root.querySelector("form");
  var input = root.querySelector("textarea");
  var send = root.querySelector(".send");
  root.querySelector(".head strong").textContent = title;
  launcher.setAttribute("aria-label", "Ouvrir la discussion : " + title);
  panel.setAttribute("aria-label", title);

  // Text only: escaped, then **bold**, `code` and line breaks.
  function format(text) {
    var safe = String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
    return safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function bubble(role, text) {
    var item = document.createElement("div");
    item.className = "msg " + (role === "user" ? "me" : "bot");
    item.innerHTML = format(text);
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;
  }
  function note(className, text) {
    var item = document.createElement("div");
    item.className = className;
    item.textContent = text;
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;
    return item;
  }
  function render() {
    log.textContent = "";
    bubble("assistant", welcome);
    messages.forEach(function (m) {
      bubble(m.role, m.content);
    });
  }
  function toggle(open) {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    if (open) {
      render();
      input.focus();
    } else launcher.focus();
  }
  launcher.addEventListener("click", function () {
    toggle(panel.hidden);
  });
  root.querySelector(".close").addEventListener("click", function () {
    toggle(false);
  });
  panel.addEventListener("keydown", function (event) {
    if (event.key === "Escape") toggle(false);
  });
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text || send.disabled) return;
    input.value = "";
    messages.push({ role: "user", content: text });
    bubble("user", text);
    send.disabled = true;
    var typing = note("typing", "L’assistant écrit…");
    fetch(api, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: key, messages: messages.slice(-12) }),
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return { ok: response.ok, data: data };
        });
      })
      .then(function (result) {
        typing.remove();
        if (result.ok && result.data.reply) {
          messages.push({ role: "assistant", content: result.data.reply });
          bubble("assistant", result.data.reply);
        } else {
          messages.pop();
          note("error", (result.data && result.data.error) || "Le message n’a pas pu être envoyé.");
        }
      })
      .catch(function () {
        typing.remove();
        messages.pop();
        note("error", "Pas de connexion. Réessayez dans un instant.");
      })
      .then(function () {
        send.disabled = false;
        try {
          sessionStorage.setItem(store, JSON.stringify(messages.slice(-12)));
        } catch (e) {}
      });
  });
  (document.body || document.documentElement).appendChild(host);
})();
