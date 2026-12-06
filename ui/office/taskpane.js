// Le complément Word : le texte sélectionné (ou le document) part vers
// l'assistant avec une consigne ; la réponse remplace la sélection ou se place
// après. Connexion d'appareil : une preuve gardée ici, un code qui attend
// l'autorisation donnée dans une fenêtre du site.
const $ = (id) => document.getElementById(id);
const KEY = "hq-office-secret";
let lastMode = "rewrite";
let busy = false;
const inWord = () => typeof Word !== "undefined" && typeof Office !== "undefined" && Office.context?.document;

const show = (message) => {
  $("error").textContent = message || "";
  $("error").hidden = !message;
};
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function render() {
  const signed = !!localStorage.getItem(KEY);
  $("signin").hidden = signed;
  $("work").hidden = !signed;
  $("logout").hidden = !signed;
}

async function connect() {
  show("");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const url = `${location.origin}/extension/connexion?${new URLSearchParams({ defi: challenge, retour: "attente", nom: "Complément Word" })}`;
  if (inWord() && Office.context.ui?.displayDialogAsync) Office.context.ui.displayDialogAsync(url, { height: 70, width: 40 });
  else window.open(url, "_blank", "noopener");
  $("waiting").hidden = false;
  // The code appears once the user has authorized, for three minutes at most.
  for (let i = 0; i < 90; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const waiting = await fetch("/api/appareils/attente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ challenge }) }).then((r) => r.json()).catch(() => ({}));
    if (!waiting.ready) continue;
    const made = await fetch("/api/appareils/echange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exchange: waiting.exchange, verifier }) }).then((r) => r.json());
    $("waiting").hidden = true;
    if (!made.secret) return show(made.error || "La connexion a échoué.");
    localStorage.setItem(KEY, made.secret);
    return render();
  }
  $("waiting").hidden = true;
  show("La connexion n’a pas été autorisée à temps. Recommencez.");
}

async function readText() {
  if (!inWord()) return { text: "", whole: true };
  return Word.run(async (context) => {
    const selection = context.document.getSelection();
    selection.load("text");
    await context.sync();
    if (selection.text.trim()) return { text: selection.text, whole: false };
    const body = context.document.body;
    body.load("text");
    await context.sync();
    return { text: body.text, whole: true };
  });
}

async function run(instruction, mode) {
  if (busy) return;
  busy = true;
  show("");
  lastMode = mode;
  $("result").hidden = false;
  $("output").textContent = "…";
  try {
    const { text, whole } = await readText();
    if (!text.trim()) throw new Error("Le document est vide.");
    const ready = mode === "answer" ? "" : " Réponds uniquement par le texte final.";
    const content = `${whole ? "Texte du document" : "Passage sélectionné"} :\n<<<\n${text.slice(0, 60000)}\n>>>\n\n${instruction}${ready}`;
    const response = await fetch("/api/v1/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem(KEY)}` },
      body: JSON.stringify({ messages: [{ role: "user", content }], tools: [], surface: "document" }),
    });
    if (response.status === 401) {
      localStorage.removeItem(KEY);
      render();
      throw new Error("La connexion a été retirée : reconnectez le complément.");
    }
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "La réponse n’a pas pu être obtenue.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let output = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop();
      for (const block of blocks) {
        const event = /^event: (.+)$/m.exec(block)?.[1];
        const data = /^data: (.+)$/m.exec(block)?.[1];
        if (event === "delta" && data) {
          output += JSON.parse(data).text || "";
          $("output").textContent = output;
        }
      }
    }
    $("replace").hidden = mode === "answer" || whole;
    $("after").hidden = mode === "answer";
  } catch (error) {
    $("result").hidden = true;
    show(error.message);
  } finally {
    busy = false;
  }
}

async function insert(where) {
  const text = $("output").textContent;
  if (!inWord() || !text) return;
  await Word.run(async (context) => {
    const selection = context.document.getSelection();
    selection.insertText(where === "Replace" ? text : `\n${text}`, where === "Replace" ? "Replace" : "After");
    await context.sync();
  });
}

$("connect").addEventListener("click", connect);
$("logout").addEventListener("click", () => {
  localStorage.removeItem(KEY);
  render();
});
document.querySelectorAll("[data-ask]").forEach((button) => button.addEventListener("click", () => run(button.dataset.ask, button.dataset.mode)));
$("ask").addEventListener("submit", (event) => {
  event.preventDefault();
  const instruction = $("instruction").value.trim();
  if (instruction) run(instruction, "rewrite");
});
$("replace").addEventListener("click", () => insert("Replace"));
$("after").addEventListener("click", () => insert("After"));
$("copy").addEventListener("click", () => navigator.clipboard?.writeText($("output").textContent));
if (typeof Office !== "undefined" && Office.onReady) Office.onReady(render);
else render();
