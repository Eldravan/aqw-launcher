'use strict';
// Windows: percebe quando o jogador escreve "/join ..." no chat, que fica dentro do
// programa da Artix, e escreve ali o nome escolhido com Tab.
// Só escuta com a conta conectada (depois da senha) e com o jogo na frente. Guarda só o
// que começa com "/j"; do resto, apenas quantas letras são. O Enter é sempre do jogador.
// O texto fica no chat quando o jogador clica fora ou troca de janela, então aqui também.
const { spawn } = require('node:child_process');
const readline = require('node:readline');

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Collections.Concurrent; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class JoinHelper {
  const string Command = "/join ";
  static readonly IntPtr Mine = (IntPtr)0x41515721; // marca as teclas que nos mesmos escrevemos
  [StructLayout(LayoutKind.Sequential)] struct Key { public uint Vk, Scan, Flags, Time; public IntPtr Extra; }
  [StructLayout(LayoutKind.Sequential)] struct Msg { public IntPtr H; public uint M; public IntPtr W, L; public uint T; public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct Stroke { public ushort Vk, Scan; public uint Flags, Time; public IntPtr Extra; public long Pad; }
  [StructLayout(LayoutKind.Sequential)] struct Input { public uint Type; public Stroke K; }
  [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
  delegate IntPtr Hook(int code, IntPtr w, IntPtr l);
  [DllImport("user32.dll", SetLastError=true)] static extern IntPtr SetWindowsHookExW(int id, Hook h, IntPtr m, uint t);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int c, IntPtr w, IntPtr l);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern IntPtr GetModuleHandleW(string n);
  [DllImport("user32.dll")] static extern bool PeekMessageW(out Msg m, IntPtr h, uint a, uint b, uint r);
  [DllImport("user32.dll")] static extern uint MsgWaitForMultipleObjects(uint n, IntPtr p, bool all, uint ms, uint mask);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out Point p);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern short GetKeyState(int k);
  [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint t);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int ToUnicodeEx(uint vk, uint sc, byte[] st, StringBuilder b, int n, uint f, IntPtr hkl);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern short VkKeyScanExW(char c, IntPtr hkl);
  [DllImport("user32.dll")] static extern uint MapVirtualKeyExW(uint c, uint t, IntPtr hkl);
  [DllImport("user32.dll")] static extern uint SendInput(uint n, Input[] i, int size);

  static uint pid; static bool hasItems, tabDown, wasDown;
  static string line = ""; static int caret; // o que esta no chat e onde esta o cursor
  static bool all;                           // Ctrl+A: a proxima letra troca tudo
  static bool focused, shown;                // o chat recebe as letras; a lista esta na tela
  static readonly ConcurrentQueue<string> output = new ConcurrentQueue<string>();
  static Hook hook = OnKey;

  static bool Down(int k) { return (GetAsyncKeyState(k) & 0x8000) != 0; }
  static bool InFront(out IntPtr layout) {
    uint owner, thread = GetWindowThreadProcessId(GetForegroundWindow(), out owner);
    layout = GetKeyboardLayout(thread); return owner == pid;
  }
  static bool Joining { get { return line.StartsWith(Command); } }
  static void Hide() { if (shown) output.Enqueue("end"); shown = false; hasItems = false; }
  static void Show() {
    if (!focused || !Joining || caret != line.Length) { Hide(); return; }
    shown = true; output.Enqueue("text " + line.Substring(Command.Length));
  }
  static void Set(string text, int at) {
    // Fora do "/j", troca as letras por pontos: so importa quantas sao.
    if (text.Length > 1 && !text.StartsWith("/j")) text = text[0] == '/' ? "/" + new string('.', text.Length - 1) : new string('.', text.Length);
    line = text; caret = Math.Max(0, Math.Min(at, text.Length)); Show();
  }

  static IntPtr OnKey(int code, IntPtr w, IntPtr l) {
    if (code == 0) {
      var k = (Key)Marshal.PtrToStructure(l, typeof(Key));
      bool down = (int)w == 0x100 || (int)w == 0x104;
      if (k.Extra != Mine) {
        if (k.Vk == 9 && !down && tabDown) { tabDown = false; return (IntPtr)1; }
        if (down && Press(k)) return (IntPtr)1;
      }
    }
    return CallNextHookEx(IntPtr.Zero, code, w, l);
  }

  // Devolve true so para o Tab usado na lista, que o jogo nao deve receber.
  static bool Press(Key k) {
    int vk = (int)k.Vk;
    if (vk == 0x10 || vk == 0x11 || vk == 0x12 || vk == 0x14 || (vk >= 0xA0 && vk <= 0xA5)) return false; // Shift, Ctrl, Alt, Caps
    IntPtr layout; if (!InFront(out layout)) return false;
    bool ctrl = Down(0x11), alt = Down(0x12), shift = Down(0x10);
    if (vk == 9 && shown && hasItems && !ctrl && !alt) { tabDown = true; output.Enqueue(shift ? "tab -1" : "tab 1"); return true; }
    if (vk == 13) { // fora do chat, Enter entra nele; dentro, envia
      if (focused) { Set("", 0); focused = false; Hide(); } else { focused = true; Show(); }
      return false;
    }
    if (vk == 27) { focused = false; Hide(); return false; }
    var state = new byte[256]; if (shift) state[0x10] = 0x80; if (ctrl) state[0x11] = state[0x12] = 0x80;
    if ((GetKeyState(0x14) & 1) != 0) state[0x14] = 1;
    if ((GetKeyState(0x90) & 1) != 0) state[0x90] = 1;
    var text = new StringBuilder(8);
    int n = ctrl != alt ? 0 : ToUnicodeEx(k.Vk, k.Scan, state, text, 8, 4, layout); // 4: nao mexe nos acentos pendentes
    char c = n == 1 && text[0] >= ' ' ? char.ToLowerInvariant(text[0]) : (char)0;
    if (!focused) { if (c == '/') { focused = true; Set("/", 1); } return false; } // a barra tambem abre o chat
    if (ctrl && !alt) { if (vk == 'A') { all = true; } else if (vk == 'X' && all) { all = false; Set("", 0); } return false; }
    if (all && (c != (char)0 || vk == 8 || vk == 0x2E)) { Set(c == (char)0 ? "" : c.ToString(), 1); all = false; return false; }
    all = false;
    if (c == '/') { Set("/", 1); return false; } // recomeca, caso a conta tenha se perdido
    if (vk == 8) { if (caret > 0) Set(line.Remove(caret - 1, 1), caret - 1); }
    else if (vk == 0x2E) { if (caret < line.Length) Set(line.Remove(caret, 1), caret); }
    else if (vk == 0x25) { caret = Math.Max(0, caret - 1); Show(); }
    else if (vk == 0x27) { caret = Math.Min(line.Length, caret + 1); Show(); }
    else if (vk == 0x24) { caret = 0; Show(); }
    else if (vk == 0x23) { caret = line.Length; Show(); }
    else if (c != (char)0 && line.Length < 150) Set(line.Insert(caret, c.ToString()), caret + 1);
    return false;
  }

  // Um clique no chat entra nele; em outro lugar do jogo, sai. Medidas do palco, 960x550.
  static void Click() {
    IntPtr layout, game = GetForegroundWindow(); if (!InFront(out layout)) return;
    Point p; Rect r; GetCursorPos(out p); GetWindowRect(game, out r);
    if (p.X < r.L || p.X >= r.R || p.Y < r.T || p.Y >= r.B) return;
    double w = r.R - r.L, h = r.B - r.T, s = Math.Min(w / 960, h / 550);
    double x = (p.X - r.L - (w - 960 * s) / 2) / s, y = (p.Y - r.T - (h - 550 * s) / 2) / s;
    bool bar = y >= 505 && y <= 531; focused = bar && x >= 72 && x <= 287; all = false;
    if (bar && x >= 289 && x <= 331) Set("", 0); // botao SEND
    if (focused) caret = line.Length;
    Show();
  }

  static void Add(System.Collections.Generic.List<Input> list, int vk, IntPtr layout) {
    var i = new Input { Type = 1, K = new Stroke { Vk = (ushort)vk, Scan = (ushort)MapVirtualKeyExW((uint)vk, 0, layout), Extra = Mine } };
    list.Add(i); i.K.Flags = 2; list.Add(i);
  }

  static void Write(int erase, string text) {
    IntPtr layout; if (!shown || !InFront(out layout)) return;
    var list = new System.Collections.Generic.List<Input>();
    for (int i = 0; i < erase; i++) Add(list, 8, layout);
    foreach (char c in text) { short s = VkKeyScanExW(c, layout); if (s == -1 || (s >> 8) != 0) return; Add(list, s & 0xFF, layout); }
    if (Down(0x10)) { // Shift+Tab: solta o Shift para as letras sairem certas
      var up = new Input { Type = 1, K = new Stroke { Vk = 0x10, Scan = 0x2A, Flags = 2, Extra = Mine } }; list.Insert(0, up);
      up.K.Flags = 0; list.Add(up);
    }
    if (list.Count > 0) SendInput((uint)list.Count, list.ToArray(), Marshal.SizeOf(typeof(Input)));
    line = line.Substring(0, Math.Max(Command.Length, line.Length - erase)) + text; caret = line.Length;
  }

  public static void Run(uint game) {
    SetThreadDpiAwarenessContext((IntPtr)(-4)); pid = game; bool open = true; var lines = new ConcurrentQueue<string>();
    var reader = new Thread(() => { string s; while ((s = Console.In.ReadLine()) != null) lines.Enqueue(s); open = false; });
    reader.IsBackground = true; reader.Start();
    // A escrita fica fora do gancho, para nunca atrasar o teclado.
    var writer = new Thread(() => { string s; while (true) { if (output.TryDequeue(out s)) Console.WriteLine(s); else Thread.Sleep(5); } });
    writer.IsBackground = true; writer.Start();
    if (SetWindowsHookExW(13, hook, GetModuleHandleW(null), 0) == IntPtr.Zero) throw new Exception("teclado: " + Marshal.GetLastWin32Error());
    output.Enqueue("ready"); int away = 0;
    while (open) {
      MsgWaitForMultipleObjects(0, IntPtr.Zero, false, 10, 0x04FF);
      Msg m; while (PeekMessageW(out m, IntPtr.Zero, 0, 0, 1)) { }
      string s;
      while (lines.TryDequeue(out s)) {
        var p = s.Split(' ');
        if (p[0] == "items") hasItems = p[1] == "1" && shown;
        else if (p[0] == "write") Write(int.Parse(p[1]), p[2]);
      }
      bool down = Down(1); if (down && !wasDown) Click(); wasDown = down;
      // Saiu do jogo: esconde, e mostra de novo na volta. A frente pode piscar quando a
      // lista aparece, entao espera um pouco.
      IntPtr layout; bool here = InFront(out layout);
      if (here) { if (away > 15) Show(); away = 0; } else if (++away == 16) Hide();
    }
  }
}
'@
[JoinHelper]::Run([uint32]$env:AQW_GAME)
`;

/** Devolve { items(tem), write(apagar, texto), close() }. */
function createTyping(pid, { onText, onTab, onEnd, onReady, onProblem }) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-InputFormat', 'None', '-Command', SCRIPT], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, AQW_GAME: String(pid) },
  });
  let errors = '';
  let closing = false;
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
  child.stdin.on('error', () => { /* o processo saiu; o evento exit avisa */ });
  child.once('error', (error) => onProblem(error.message));
  child.once('exit', (code) => { if (!closing) onProblem(errors || `código ${code}`); });
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    if (closing) return;
    if (line === 'ready') onReady?.();
    else if (line === 'end') onEnd();
    else if (line.startsWith('text ')) onText(line.slice(5));
    else if (line.startsWith('tab ')) onTab(Number(line.slice(4)));
  });
  const send = (line) => { if (child.stdin.writable) child.stdin.write(`${line}\n`); };
  return {
    items: (some) => send(`items ${some ? 1 : 0}`),
    write: (erase, text) => send(`write ${erase} ${text}`),
    close: () => { closing = true; child.stdin.end(); },
  };
}

module.exports = { createTyping };
