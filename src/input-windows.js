// Souris et clavier sous Windows, pour le contrôle de l'ordinateur : un petit
// assistant PowerShell (fonctions de user32 et SendKeys) qui reste ouvert
// pendant la tâche et reçoit une commande par ligne. Aucun module natif à
// compiler.
const { spawn } = require("node:child_process");

// SendKeys gives a meaning to these characters: they are written literally.
function escapeText(text) {
  return String(text)
    .replace(/\r\n?/g, "\n")
    .split("")
    .map((char) => (char === "\n" ? "{ENTER}" : /[+^%~(){}[\]]/.test(char) ? `{${char}}` : char))
    .join("");
}

const NAMED = {
  entree: "{ENTER}", enter: "{ENTER}", return: "{ENTER}",
  tab: "{TAB}", tabulation: "{TAB}",
  echap: "{ESC}", esc: "{ESC}", escape: "{ESC}",
  retour: "{BACKSPACE}", backspace: "{BACKSPACE}",
  suppr: "{DELETE}", delete: "{DELETE}", del: "{DELETE}",
  haut: "{UP}", up: "{UP}", bas: "{DOWN}", down: "{DOWN}",
  gauche: "{LEFT}", left: "{LEFT}", droite: "{RIGHT}", right: "{RIGHT}",
  debut: "{HOME}", home: "{HOME}", fin: "{END}", end: "{END}",
  pageup: "{PGUP}", pagehaut: "{PGUP}", pagedown: "{PGDN}", pagebas: "{PGDN}",
  espace: " ", space: " ", insert: "{INSERT}",
};
const MODIFIERS = { ctrl: "^", control: "^", alt: "%", maj: "+", shift: "+" };
const plain = (text) => String(text).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "");

// "Ctrl+C", "Entrée", "Alt+F4", "Win+R" → a SendKeys string, or the Windows
// key with an optional letter (SendKeys cannot press it).
function parseKeys(combo) {
  const parts = String(combo).split("+").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  const keys = parts.map(plain);
  if (keys.includes("win") || keys.includes("windows")) {
    const rest = keys.filter((key) => key !== "win" && key !== "windows");
    if (rest.length > 1 || (rest[0] && !/^[a-z0-9]$/.test(rest[0]))) return null;
    return { win: true, letter: rest[0] ? rest[0].toUpperCase() : null };
  }
  let prefix = "";
  for (const key of keys.slice(0, -1)) {
    if (!MODIFIERS[key]) return null;
    prefix += MODIFIERS[key];
  }
  const last = keys.at(-1);
  let main = NAMED[last];
  if (!main && /^f([1-9]|1[0-2])$/.test(last)) main = `{${last.toUpperCase()}}`;
  if (!main && last.length === 1) main = /[+^%~(){}[\]]/.test(last) ? `{${last}}` : last;
  if (!main) return null;
  return { keys: prefix + main };
}

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class HqInput {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint f, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
[HqInput]::SetProcessDPIAware() | Out-Null
function Press($down, $up, $times) { for ($i = 0; $i -lt $times; $i++) { [HqInput]::mouse_event($down,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [HqInput]::mouse_event($up,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 60 } }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  try {
    $c = $line | ConvertFrom-Json
    $out = @{ ok = $true }
    switch ($c.op) {
      'pos' { $p = [System.Windows.Forms.Cursor]::Position; $out.x = $p.X; $out.y = $p.Y }
      'move' { [HqInput]::SetCursorPos([int]$c.x, [int]$c.y) | Out-Null }
      'click' {
        [HqInput]::SetCursorPos([int]$c.x, [int]$c.y) | Out-Null; Start-Sleep -Milliseconds 60
        if ($c.button -eq 'right') { Press 0x08 0x10 1 } else { Press 0x02 0x04 ([int]$c.times) }
      }
      'scroll' {
        if ($c.x -ne $null) { [HqInput]::SetCursorPos([int]$c.x, [int]$c.y) | Out-Null }
        [HqInput]::mouse_event(0x0800, 0, 0, [int]$c.amount, [UIntPtr]::Zero)
      }
      'keys' { [System.Windows.Forms.SendKeys]::SendWait([string]$c.keys) }
      'win' {
        [HqInput]::keybd_event(0x5B, 0, 0, [UIntPtr]::Zero)
        if ($c.letter) { $vk = [byte][char]([string]$c.letter); [HqInput]::keybd_event($vk, 0, 0, [UIntPtr]::Zero); [HqInput]::keybd_event($vk, 0, 2, [UIntPtr]::Zero) }
        [HqInput]::keybd_event(0x5B, 0, 2, [UIntPtr]::Zero)
      }
    }
    [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
  } catch {
    [Console]::Out.WriteLine((@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress))
  }
}
`;

// The helper process: one command at a time, one answer per line.
function createWindowsInput() {
  // The script is passed encoded; stdin carries only the commands.
  const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buffer = "";
  const waiting = [];
  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line.startsWith("{")) continue;
      const next = waiting.shift();
      try {
        next?.resolve(JSON.parse(line));
      } catch (error) {
        next?.reject(error);
      }
    }
  });
  child.on("exit", () => waiting.splice(0).forEach((item) => item.reject(new Error("assistant arrêté"))));
  const send = (command) =>
    new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      child.stdin.write(`${JSON.stringify(command)}\n`);
    });
  return {
    position: () => send({ op: "pos" }),
    move: (x, y) => send({ op: "move", x, y }),
    click: (x, y, { button = "left", times = 1 } = {}) => send({ op: "click", x, y, button, times }),
    scroll: (x, y, notches) => send({ op: "scroll", x, y, amount: Math.round(notches * 120) }),
    type: (text) => send({ op: "keys", keys: escapeText(text) }),
    press(combo) {
      const parsed = parseKeys(combo);
      if (!parsed) return Promise.resolve({ ok: false, error: `Touche inconnue : ${combo}` });
      return parsed.win ? send({ op: "win", letter: parsed.letter }) : send({ op: "keys", keys: parsed.keys });
    },
    close: () => {
      child.stdin.end();
      setTimeout(() => child.kill(), 1000).unref?.();
    },
  };
}

module.exports = { escapeText, parseKeys, createWindowsInput };
