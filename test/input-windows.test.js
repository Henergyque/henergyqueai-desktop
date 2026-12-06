const { test } = require("node:test");
const assert = require("node:assert/strict");
const { escapeText, parseKeys, createWindowsInput } = require("../src/input-windows");

// Le clavier du contrôle de l'ordinateur : texte écrit tel quel, touches et
// combinaisons traduites pour SendKeys, la touche Windows à part.
test("text is written literally", () => {
  assert.equal(escapeText("2+2=4 (oui) {ok} 100%"), "2{+}2=4 {(}oui{)} {{}ok{}} 100{%}");
  assert.equal(escapeText("ligne 1\nligne 2"), "ligne 1{ENTER}ligne 2");
  assert.equal(escapeText("café ~ [x]"), "café {~} {[}x{]}");
});

test("keys and combinations", () => {
  assert.deepEqual(parseKeys("Entrée"), { keys: "{ENTER}" });
  assert.deepEqual(parseKeys("Ctrl+C"), { keys: "^c" });
  assert.deepEqual(parseKeys("Ctrl + Maj + T"), { keys: "^+t" });
  assert.deepEqual(parseKeys("Alt+F4"), { keys: "%{F4}" });
  assert.deepEqual(parseKeys("Échap"), { keys: "{ESC}" });
  assert.deepEqual(parseKeys("Win+R"), { win: true, letter: "R" });
  assert.deepEqual(parseKeys("Win"), { win: true, letter: null });
  assert.equal(parseKeys("Ctrl+Truc"), null);
  assert.equal(parseKeys("Suppr+C"), null);
});

// Only on Windows: the helper answers, and the pointer goes back where it was.
test("the Windows helper reads and sets the pointer", { skip: process.platform !== "win32" }, async () => {
  const input = createWindowsInput();
  try {
    const before = await input.position();
    assert.equal(before.ok, true);
    assert.equal((await input.move(before.x, before.y)).ok, true);
    const after = await input.position();
    assert.deepEqual([after.x, after.y], [before.x, before.y]);
    assert.equal((await input.press("Ctrl+Truc")).ok, false);
  } finally {
    input.close();
  }
});
