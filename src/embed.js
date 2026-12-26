'use strict';
// Windows: tira a borda da janela do jogo, que pertence ao programa da Artix, e a
// prende sobre a área livre da janela do launcher: move, minimiza e fecha junto.
// O arquivo deles não muda. Não usa SetParent porque o motor para de desenhar
// quando vira janela filha. Um processo auxiliar faz as chamadas do Windows.
const { spawn } = require('node:child_process');
const readline = require('node:readline');

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Collections.Concurrent; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Embed {
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc e, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetLong(IntPtr h, int i);
  [DllImport("user32.dll", EntryPoint="SetWindowLongPtrW")] static extern IntPtr SetLong(IntPtr h, int i, IntPtr v);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Point p);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmFlush();
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);

  static IntPtr Find(uint pid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint owner; GetWindowThreadProcessId(h, out owner);
      if (owner != pid || !IsWindowVisible(h)) return true;
      // O motor cria antes janelas internas; a do jogo tem esta classe e um titulo.
      var name = new StringBuilder(64); GetClassName(h, name, 64);
      var title = new StringBuilder(64); GetWindowText(h, title, 64);
      if (name.ToString() != "Window Class" || title.Length == 0) return true;
      found = h; return false;
    }, IntPtr.Zero);
    return found;
  }

  static void Focus(IntPtr from, IntPtr h) {
    uint pid, target = GetWindowThreadProcessId(from, out pid), self = GetCurrentThreadId();
    AttachThreadInput(self, target, true); SetForegroundWindow(h); AttachThreadInput(self, target, false);
  }

  public static void Run(long parentValue) {
    SetThreadDpiAwarenessContext((IntPtr)(-4));
    var parent = (IntPtr)parentValue;
    var lines = new ConcurrentQueue<string>(); bool open = true;
    var reader = new Thread(() => { string s; while ((s = Console.In.ReadLine()) != null) lines.Enqueue(s); open = false; });
    reader.IsBackground = true; reader.Start();
    Console.WriteLine("ready");
    uint pid = 0; int left = 0; IntPtr game = IntPtr.Zero; Rect last = new Rect(); bool wantFocus = false, active = false;
    while (open && IsWindow(parent)) {
      string line;
      while (lines.TryDequeue(out line)) {
        var part = line.Split(' ');
        if (part[0] == "game") { pid = uint.Parse(part[1]); game = IntPtr.Zero; }
        else if (part[0] == "left") { left = int.Parse(part[1]); last = new Rect(); }
        else if (part[0] == "focus") wantFocus = true;
      }
      // Avisa quando o jogo ou o launcher vai para a frente ou deixa de estar.
      IntPtr front = GetForegroundWindow();
      bool nowActive = front != IntPtr.Zero && (front == parent || front == game);
      if (nowActive != active) { active = nowActive; Console.WriteLine(active ? "active" : "inactive"); }
      if (game != IntPtr.Zero && !IsWindow(game)) { game = IntPtr.Zero; pid = 0; }
      if (pid != 0 && game == IntPtr.Zero) {
        game = Find(pid);
        if (game != IntPtr.Zero) { last = new Rect(); wantFocus = true; }
      }
      if (game != IntPtr.Zero) {
        // Repete se o motor puser a borda de volta, por exemplo ao sair da tela cheia.
        long style = GetLong(game, -16).ToInt64();
        if ((style & 0x00C40000L) != 0) {
          SetLong(game, -16, (IntPtr)((style & ~0x00CF0000L & 0xFFFFFFFFL) | 0x80000000L));
          SetLong(game, -20, (IntPtr)(GetLong(game, -20).ToInt64() & ~0x00040100L)); // sem botao proprio na barra de tarefas
          SetLong(game, -8, parent); // dona da janela
          SetWindowPos(game, IntPtr.Zero, 0, 0, 0, 0, 0x0037); // aplica o estilo
          last = new Rect(); Console.WriteLine("embedded");
        }
        Rect c; Point o = new Point(); GetClientRect(parent, out c); ClientToScreen(parent, ref o);
        Rect now = new Rect { L = o.X + left, T = o.Y, R = c.R - left, B = c.B };
        if (!IsIconic(parent) && now.R > 0 && now.B > 0 && !now.Equals(last)) {
          SetWindowPos(game, IntPtr.Zero, now.L, now.T, now.R, now.B, 0x4014); last = now;
        }
        if (wantFocus) { if (GetForegroundWindow() == parent) Focus(parent, game); wantFocus = false; }
        if (DwmFlush() != 0) Thread.Sleep(10); // uma vez por quadro da tela
      } else Thread.Sleep(pid == 0 ? 50 : 5);
    }
  }
}
'@
[Embed]::Run([long]$env:AQW_WINDOW)
`;

/**
 * Devolve { game(pid), left(px), focus() }. Só funciona no Windows. Chame game()
 * com o jogo já rodando: se a janela mudar antes disso, o motor trava.
 */
function createEmbedder(handle, { onEmbedded, onActive, onProblem }) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-InputFormat', 'None', '-Command', SCRIPT], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, AQW_WINDOW: String(handle.length === 8 ? handle.readBigInt64LE() : handle.readInt32LE()) },
  });
  let errors = '';
  let closing = false;
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
  child.stdin.on('error', () => { /* o processo saiu; o evento exit avisa */ });
  child.once('error', (error) => onProblem(error.message));
  child.once('exit', (code) => { if (!closing) onProblem(errors || `código ${code}`); });
  readline.createInterface({ input: child.stdout }).on('line', (line) => { 
    if (line === 'embedded') onEmbedded();
    else if (line === 'active' || line === 'inactive') onActive(line === 'active');
  });
  const send = (line) => { if (child.stdin.writable) child.stdin.write(`${line}\n`); };
  return {
    game: (pid) => send(`game ${pid}`),
    left: (px) => send(`left ${Math.round(px)}`),
    focus: () => send('focus'),
    close: () => { closing = true; child.stdin.end(); },
  };
}

module.exports = { createEmbedder };
