const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathsFrom, readFiles } = require("../src/send-to");

// « Envoyer à HenergyqueAI » : les chemins de la ligne de commande, puis les
// fichiers lus (ou refusés, avec la raison).
test("the paths after --envoyer", () => {
  assert.deepEqual(pathsFrom(["HenergyqueAI.exe", "--envoyer", "C:\a b\note.pdf"]), ["C:\a b\note.pdf"]);
  assert.deepEqual(pathsFrom(["x", "--envoyer", "1.txt", "--hidden", "--envoyer", "2.txt"]), ["1.txt", "2.txt"]);
  assert.deepEqual(pathsFrom(["x", "--hidden"]), []);
  assert.deepEqual(pathsFrom(["x", "--envoyer"]), []);
});

test("files read, folders and missing files refused", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "envoyer-"));
  const file = path.join(dir, "rapport.txt");
  fs.writeFileSync(file, "Bonjour");
  const { files, refused } = readFiles([file, dir, path.join(dir, "absent.pdf")]);
  assert.equal(files.length, 1);
  assert.equal(files[0].name, "rapport.txt");
  assert.equal(Buffer.from(files[0].bytes).toString(), "Bonjour");
  assert.deepEqual(refused.map((r) => r.reason), ["pas un fichier", "illisible"]);
  fs.rmSync(dir, { recursive: true, force: true });
});
