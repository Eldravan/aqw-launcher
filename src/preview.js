'use strict';
// Descobre qual item está na prévia do inventário do jogo, para o botão "Acompanhar". Clicar em um item não avisa o
// servidor, então um processo auxiliar olha a tela: acha a coluna de botões da prévia (estrela, W, lixeira) e lê o
// texto ao lado com o leitor do próprio Windows. Nada sai do computador, e o nome só vale se for de um item do jogador.
const { spawn } = require('node:child_process');
const readline = require('node:readline');

// Medidas do palco, 960x550. A coluna cresce para cima: a lixeira fica sempre no mesmo lugar.
const COLUMN = { x: 510, size: 25, pitch: 25.9, last: 291 };

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices;
public static class Preview {
  public struct Pos { public int X, Y; }
  public struct Rect { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Pos p);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  public struct Input { public int Size, Time; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref Input i);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out Pos p);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  static double s, left, top; static int last, inputAt, clickAt; static Pos at;
  // Cada foto da tela atrasa o jogo, e a previa so muda com um clique ou uma tecla: olha depressa depois do clique
  // e pouco no resto do tempo. Nao usa o bit baixo de GetAsyncKeyState, que apagaria o clique para o embed.js.
  public static void Rest(bool open) {
    int start = Environment.TickCount, rest = open ? 250 : 700;
    while (true) {
      int time = Environment.TickCount; var i = new Input { Size = 8 }; GetLastInputInfo(ref i); Pos p; GetCursorPos(out p);
      if ((GetAsyncKeyState(1) & 0x8000) != 0) clickAt = time;
      else if (i.Time != inputAt && p.X == at.X && p.Y == at.Y) rest = Math.Min(rest, open ? 120 : 300);
      inputAt = i.Time; at = p;
      if (clickAt != 0 && time - clickAt < 1000) rest = 120;
      if (time - start >= rest) return;
      System.Threading.Thread.Sleep(15);
    }
  }
  public static bool Place(IntPtr h) {
    SetThreadDpiAwarenessContext((IntPtr)(-4));
    Rect r; if (IsIconic(h) || !GetClientRect(h, out r) || r.R == 0 || r.B == 0) return false;
    var p = new Pos(); ClientToScreen(h, ref p);
    s = Math.Min(r.R / 960.0, r.B / 550.0); left = p.X + (r.R - 960 * s) / 2; top = p.Y + (r.B - 550 * s) / 2;
    return true;
  }
  static Bitmap Shot(double x, double y, double w, double h) {
    var b = new Bitmap(Math.Max(1, (int)(w * s)), Math.Max(1, (int)(h * s)));
    using (var g = Graphics.FromImage(b)) g.CopyFromScreen((int)Math.Round(left + x * s), (int)Math.Round(top + y * s), 0, 0, b.Size);
    return b;
  }
  // Quantos botoes a coluna tem, ou 0. Cada um tem o contorno preto em x=511, e o fundo da previa, em 506, e cinza.
  public static int Buttons() {
    using (var b = Shot(504, 155, 10, 165)) return Count(b, s);
  }
  public static int Count(Bitmap b, double s) {
    int n = 0;
    for (; n < 5; n++) {
      double y = 303.5 - 25.9 * n - 155; bool on = true;
      foreach (double d in new double[] { -5, 0, 5 }) {
        int j = (int)((y + d) * s), dark = 255;
        for (int i = (int)(5.8 * s); i <= (int)(7.6 * s); i++) { Color c = b.GetPixel(i, j); dark = Math.Min(dark, Math.Max(c.R, Math.Max(c.G, c.B))); }
        Color k = b.GetPixel((int)(2 * s), j);
        if (dark > 15 || k.R < 22 || k.R > 60 || Math.Abs(k.R - k.G) > 8 || Math.Abs(k.R - k.B) > 8) on = false;
      }
      if (!on) break;
    }
    return n < 2 ? 0 : n;
  }
  // O pedaco com o nome, ampliado para o leitor, ou null se nada mudou.
  public static byte[] Text(bool force) {
    using (var b = Shot(253, 130, 256, 188)) {
      int hash = 17; for (int y = 0; y < b.Height; y += 3) for (int x = 0; x < b.Width; x += 3) hash = hash * 31 + b.GetPixel(x, y).ToArgb();
      if (hash == last && !force) return null; last = hash;
      int z = s < 1.6 ? 3 : 2;
      using (var big = new Bitmap(b.Width * z, b.Height * z)) using (var m = new MemoryStream()) {
        using (var g = Graphics.FromImage(big)) { g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic; g.DrawImage(b, 0, 0, big.Width, big.Height); }
        big.Save(m, ImageFormat.Bmp); return m.ToArray();
      }
    }
  }
}
'@
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' } | Select-Object -First 1
function Wait-Result($operation, $type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation)); $task.Wait(); $task.Result }
$english = New-Object Windows.Globalization.Language 'en-US'
$reader = if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($english)) { [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($english) } else { [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if ($null -eq $reader) { [Console]::Error.WriteLine('sem leitor de texto'); exit 3 }
function Read-Lines($bytes) {
  $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  try {
    $writer = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($stream); $writer.Write($bytes, 0, $bytes.Length); $writer.Flush(); $stream.Seek(0)
    $decoder = Wait-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $image = Wait-Result ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Wait-Result ($reader.RecognizeAsync($image)) ([Windows.Media.Ocr.OcrResult])
    $image.Dispose()
    ($result.Lines | ForEach-Object { $_.Text -replace '\\s+', ' ' }) -join "\`t"
  } finally { $stream.Dispose() }
}
$window = [IntPtr][long]$env:AQW_WINDOW; $owner = [int]$env:AQW_OWNER; $before = 0; $told = ''
[Console]::WriteLine('ready')
while ([Preview]::IsWindow($window) -and (Get-Process -Id $owner -ErrorAction SilentlyContinue)) {
  try {
    $count = if ([Preview]::Place($window)) { [Preview]::Buttons() } else { 0 }
    $say = $told
    if ($count -eq 0) { $say = 'none' }
    else {
      $bytes = [Preview]::Text($before -ne $count)
      if ($null -ne $bytes) { $say = "item $count\`t" + (@(Read-Lines $bytes) | Select-Object -Last 1) }
    }
    $before = $count
    if ($say -ne $told) { $told = $say; [Console]::WriteLine($say) }
  } catch [System.ComponentModel.Win32Exception] { } # tela bloqueada
  [Preview]::Rest($before -gt 0)
}
`;

/** Deixa só letras e números, juntando as que o leitor confunde. */
const plain = (text) => text.normalize('NFD').toLowerCase().replace(/rn/g, 'm').replace(/[il|!]/g, '1').replace(/o/g, '0').replace(/[^a-z0-9]/g, '');

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Se `part` é `whole` com pedaços faltando, sem nada trocado. */
function missingBits(part, whole) {
  let i = 0;
  for (const letter of whole) if (letter === part[i]) i++;
  return i === part.length;
}

/** A quantidade escrita abaixo do nome ("Item - 99/99"), ou null. */
function amountIn(line) {
  const found = /(\d[\d.,]*) ?\/ ?(\d[\d.,]*)$/.exec((line ?? '').trim());
  return found && { qty: Number(found[1].replace(/\D/g, '')), max: Number(found[2].replace(/\D/g, '')) };
}

/**
 * O item do jogador que está escrito em uma das linhas lidas, ou null. O nome é a primeira; os compridos ocupam duas.
 * O leitor troca letras e come pedaços de alguns nomes ("Scroll of Ssikari's Breath" vira "Scroll of Ssik i's B"), por isso
 * a quantidade escrita embaixo também tem de bater. Na dúvida entre dois, não arrisca. `amounts`: nome -> { qty, max, banked }.
 */
function findItem(lines, names, amounts = new Map()) {
  const known = names.map((name) => ({ name, text: plain(name) })).filter(({ text }) => text);
  const agrees = ({ name }, seen) => {
    const has = amounts.get(name);
    return !has || (has.max === seen.max && (has.qty === seen.qty || has.qty - has.banked === seen.qty));
  };
  for (let i = 0; i < lines.length; i++) {
    let best = null;
    for (const used of [1, 2]) {
      const read = plain(lines.slice(i, i + used).join(' '));
      if (!read) continue;
      const seen = amountIn(lines[i + used]);
      for (const one of known) {
        const wrong = distance(read, one.text);
        if (wrong > Math.floor(one.text.length * 0.15)) continue;
        // Quantidade diferente: ou ela foi mal lida, ou este é o começo do nome de outro item.
        if (seen && !agrees(one, seen) && (wrong || known.some((other) => other !== one && missingBits(read, other.text)))) continue;
        if (!best || wrong < best.wrong) best = { name: one.name, wrong, tie: false };
        else if (wrong === best.wrong && one.name !== best.name) best.tie = true;
      }
    }
    if (best) return best.tie ? null : best.name;
  }
  for (let i = 0; i + 1 < lines.length; i++) { // nome pela metade: só com a quantidade
    const read = plain(lines[i]);
    const seen = amountIn(lines[i + 1]) ?? (/^(quest )?(item|resource|note)$/i.test(lines[i + 1].trim()) ? { qty: 1, max: 1 } : null); // quando só cabe um, o jogo não escreve
    if (!seen || read.length < 8) continue;
    const fits = known.filter((one) => amounts.has(one.name) && agrees(one, seen) && one.text.startsWith(read.slice(0, 6)) && missingBits(read, one.text));
    return fits.length === 1 ? fits[0].name : null;
  }
  return null;
}

/** onItem({ lines, count }) quando a prévia mostra um item, ou onItem(null). count é quantos botões do jogo há na coluna. */
function createPreview(handle, { onItem, onProblem }) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-InputFormat', 'None', '-EncodedCommand', Buffer.from('$ProgressPreference="SilentlyContinue"; . ([ScriptBlock]::Create($env:AQW_PREVIEW))', 'utf16le').toString('base64')], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, AQW_PREVIEW: SCRIPT, AQW_OWNER: String(process.pid), AQW_WINDOW: String(handle.length === 8 ? handle.readBigInt64LE() : handle.readInt32LE()) },
  });
  let errors = '';
  let closing = false;
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
  child.once('error', (error) => onProblem(error.message));
  child.once('exit', (code) => { if (!closing) onProblem(errors || `código ${code}`); });
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    if (closing) return;
    if (line === 'none') onItem(null);
    else if (line.startsWith('item ')) {
      const [count, ...lines] = line.slice(5).split('\t');
      onItem({ count: Number(count), lines });
    }
  });
  return { close: () => { closing = true; child.kill(); } };
}

module.exports = { COLUMN, SCRIPT, createPreview, findItem };
