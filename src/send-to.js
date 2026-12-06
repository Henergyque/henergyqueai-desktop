// « Envoyer à HenergyqueAI » : le clic droit de l'Explorateur Windows lance
// l'application avec --envoyer et le chemin du fichier. Ces fichiers sont lus
// ici puis joints à la conversation ouverte.
const fs = require("node:fs");
const path = require("node:path");

const MAX_BYTES = 100 * 1024 * 1024;
const FLAG = "--envoyer";

// The paths that follow --envoyer in a command line.
function pathsFrom(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === FLAG && argv[i + 1]) out.push(argv[++i]);
  return out;
}

// Reads them: regular files only, under the size limit; the others are
// reported by name so the window can say why.
function readFiles(paths) {
  const files = [];
  const refused = [];
  for (const candidate of paths) {
    const name = path.basename(candidate);
    try {
      const stat = fs.statSync(candidate);
      if (!stat.isFile()) refused.push({ name, reason: "pas un fichier" });
      else if (stat.size > MAX_BYTES) refused.push({ name, reason: "plus de 100 Mo" });
      else files.push({ name, bytes: new Uint8Array(fs.readFileSync(candidate)) });
    } catch {
      refused.push({ name, reason: "illisible" });
    }
  }
  return { files, refused };
}

module.exports = { pathsFrom, readFiles, FLAG };
