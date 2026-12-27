'use strict';
// Windows: tira a borda da janela do jogo, que pertence ao programa da Artix, e a
// prende sobre a janela do launcher: move, minimiza e fecha junto. O botão do
// launcher é outra janela, bem pequena, que fica por cima do jogo.
// O arquivo deles não muda. Não usa SetParent porque o motor para de desenhar
// quando vira janela filha. Um processo auxiliar faz as chamadas do Windows.
const { spawn } = require('node:child_process');
const readline = require('node:readline');

const SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Collections.Concurrent; using System.Runtime.InteropServices; using System.Text; using System.Threading;
public static class Embed {
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct Pos { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct Monitor { public int Size; public Rect All, Work; public uint Flags; }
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
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfoW(IntPtr m, ref Monitor i);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rect r);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Pos p);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmFlush();
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);

  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint flags);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out Pos p);
  [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h, ref Pos p);
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);

  // ---- "Sempre aceitar" na lista de drops do jogo ----
  // O jogo desenha o certo verde e o X vermelho so na linha com o mouse. Achar os dois diz
  // que a lista esta aberta e em que altura fica a linha. Medidas do palco, 960x550.
  const double Yes = 552.9, YesEdge = 546.5, NoEdge = 566.8, Always = 533.2;
  static IntPtr drop; static bool dropOn, dropHover, dropDown, dropFast, dropSure, dropPress; static int dropY, dropTick, dropLook, guessEnd, rowTop, rowEnd; static double rowStep, rowScale; static Pos dropMouse;

  // Meio da linha, contando do comeco da faixa, ou -1.
  public static int FindRow(Color[] green, Color[] red, double s) {
    for (int i = 0, run = 0; i <= green.Length; i++) {
      bool hit = i < green.Length && green[i].G > 95 && green[i].R < 70 && green[i].B < 70 && red[i].R > 85 && red[i].G < 50 && red[i].B < 50;
      if (hit) { run++; continue; }
      if (run > 9 * s && run < 18 * s) return i - 1 - run / 2;
      run = 0;
    }
    return -1;
  }

  // Mostra e esconde o icone daqui mesmo, pela opacidade: passar pelo Electron atrasa, e mostrar
  // a janela faz o Windows animar.
  static void DropState(bool on, bool hover) {
    if (on != dropOn) { dropOn = on; SetLayeredWindowAttributes(drop, 0, (byte)(on ? 255 : 0), 2); Console.WriteLine(on ? "drop on" : "drop off"); }
    if (hover != dropHover) { dropHover = hover; Console.WriteLine(hover ? "drop hover" : "drop out"); }
  }

  static void Drops(IntPtr game, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0), left = g.L + (g.R - 960 * s) / 2, top = g.T + (g.B - 550 * s) / 2;
    Pos m; GetCursorPos(out m); double x = (m.X - left) / s, y = (m.Y - top) / s;
    bool down = (GetAsyncKeyState(1) & 0x8000) != 0, pressed = down && !dropDown; dropDown = down;
    if (GetForegroundWindow() != game || x < 350 || x > 607 || y < 150 || y > 488) { DropState(false, false); return; }
    if (s != rowScale) { rowScale = s; rowStep = 0; rowTop = 0; }
    int time = Environment.TickCount;
    // A linha so muda com o mouse: olha sem parar logo depois de ele se mexer, e menos com ele parado.
    if (m.X != dropMouse.X || m.Y != dropMouse.Y) { dropMouse = m; dropLook = time + 250; }
    dropFast = dropLook - time > 0;

    // Esperar o jogo desenhar a linha atrasa o icone. Em uma linha ja vista, ou entre duas ja
    // vistas, mostra na hora e confere depois; se em 150 ms nao confirmar, esquece as linhas.
    int guess = GuessRow(m.Y, s);
    if (guess >= 0 && (!dropOn || Math.Abs(guess - dropY) > 2 * s)) { dropSure = false; guessEnd = time + 150; ShowDrop(guess, left, s, game); }

    bool over = dropOn && Math.Abs(x - Always) < 8.5 && Math.Abs(m.Y - dropY) < 8 * s;
    if (!over) dropPress = false; else if (pressed) dropPress = true;
    if (dropPress && dropSure) { dropPress = false; Accept(game, left, s, m); return; } // so clica com a linha confirmada
    if (++dropTick % 3 == 0 || dropFast || !dropSure) {
      int x0 = (int)(left + YesEdge * s), w = (int)((NoEdge - YesEdge) * s) + 1, y0 = (int)(m.Y - 24 * s), h = (int)(48 * s);
      var green = new Color[h]; var red = new Color[h];
      using (var b = new Bitmap(w, h)) {
        using (var q = Graphics.FromImage(b)) q.CopyFromScreen(x0, y0, 0, 0, b.Size);
        for (int i = 0; i < h; i++) { green[i] = b.GetPixel(0, i); red[i] = b.GetPixel(w - 1, i); }
      }
      int row = FindRow(green, red, s), found = row < 0 ? -1 : y0 + row;
      bool waiting = dropOn && !dropSure && guessEnd - Environment.TickCount > 0;
      if (waiting && (found < 0 || Math.Abs(found - dropY) > 2 * s)) { DropState(true, over); return; } // o jogo ainda nao mudou de linha
      if (dropOn && !dropSure && (found < 0 || Math.Abs(found - dropY) > 2 * s)) { rowTop = 0; rowStep = 0; }
      if (found < 0) { DropState(false, false); return; }
      LearnRow(found, s);
      dropSure = true;
      ShowDrop(found, left, s, game);
    }
    if (dropOn) DropState(true, over);
  }

  // Guarda as linhas ja vistas: a de cima, a de baixo e a distancia entre duas vizinhas.
  static void LearnRow(int y, double s) {
    if (rowTop == 0) { rowTop = rowEnd = y; return; }
    double gap = Math.Min(Math.Abs(y - rowTop), Math.Abs(y - rowEnd));
    if (gap > 10 * s && (rowStep == 0 || gap < rowStep - 2 * s)) rowStep = gap;
    rowTop = Math.Min(rowTop, y); rowEnd = Math.Max(rowEnd, y);
  }

  // A linha ja vista em que o mouse esta, ou -1.
  static int GuessRow(int y, double s) {
    if (rowTop == 0) return -1;
    double row = rowStep == 0 ? rowTop : rowTop + Math.Round((y - rowTop) / rowStep) * rowStep;
    return Math.Abs(y - row) < 7 * s && row > rowTop - 2 * s && row < rowEnd + 2 * s ? (int)Math.Round(row) : -1;
  }

  static void ShowDrop(int y, double left, double s, IntPtr game) {
    dropY = y;
    Rect r; GetWindowRect(drop, out r); // o icone fica no meio, com o centro a 12 medidas do fim da janela
    SetWindowPos(drop, IntPtr.Zero, (int)(left + Always * s - (r.R - r.L) / 2.0), (int)(dropY - (r.B - r.T) + 12 * s), 0, 0, dropOn ? 0x4015u : 0x0015u); // ao aparecer, espera chegar no lugar
    if (!dropOn) KeepAbove(drop, game);
    DropState(true, dropHover);
  }

  // Um clique do jogador no icone vira um clique no certo do proprio jogo, na mesma linha.
  static void Accept(IntPtr game, double left, double s, Pos back) {
    for (int i = 0; i < 100 && (GetAsyncKeyState(1) & 0x8000) != 0; i++) Thread.Sleep(10);
    Pos m; GetCursorPos(out m); dropDown = false;
    if (Math.Abs(m.X - back.X) + Math.Abs(m.Y - back.Y) > 20 * s) return; // arrastou para fora: desistiu
    Console.WriteLine("drop always");
    Tap(game, (int)(left + Yes * s), dropY);
    DropState(false, false);
  }

  static void Mouse(IntPtr game, uint what, int x, int y) {
    Pos p = new Pos { X = x, Y = y }; ScreenToClient(game, ref p);
    PostMessageW(game, what, (IntPtr)(what == 0x201 ? 1 : 0), (IntPtr)((p.Y << 16) | (p.X & 0xFFFF)));
  }

  // Clica so para o jogo: as mensagens vao para a janela dele, e o mouse do jogador nao se mexe.
  // Vai tudo junto porque o jogador pode mexer o mouse: um movimento no meio desfaz o clique.
  public static void Tap(IntPtr game, int x, int y) {
    Mouse(game, 0x200, x, y); Mouse(game, 0x201, x, y); Mouse(game, 0x200, x, y); Mouse(game, 0x202, x, y);
    Pos m; GetCursorPos(out m); Mouse(game, 0x200, m.X, m.Y);
  }

  // ---- Em que tela o jogo esta ----
  // O jogo nao avisa, entao procura cores fixas na tela. Jogando, o retrato do personagem, que
  // some nas cutscenes. Sem conta conectada, o painel de login, que some na escolha do servidor.
  // Cada ponto: x, y no palco e a cor. O fundo muda a cada evento e fica de fora.
  static readonly int[,] Portrait = {
    {110,22,129,121,113}, {144,22,129,121,113}, {180,22,129,121,113}, {84,35,104,98,92}, {202,47,105,99,93}, // moldura
    {150,30,38,38,38}, {190,30,38,38,38}, // fundo
    {9,53,243,228,192}, {16,54,243,228,192}, {51,85,192,149,69} // envelope e bolsa
  };
  static readonly int[,] Login = {
    {589,217,44,44,44}, {589,264,44,44,44}, {377,222,203,203,203}, {377,267,203,203,203}, // campos, boneco e cadeado
    {638,217,128,1,1}, {638,265,128,1,1}, {422,324,163,0,0}, {536,324,163,0,0}, // Save e Login
    {408,384,65,102,177}, {578,406,65,102,177} // Facebook
  };
  static string look = ""; static bool seen; static int seenCount, seenAt;

  // b mostra um pedaco do palco, a partir de ox,oy. Basta a maioria: um aviso ou um Save marcado muda um ponto.
  public static bool Shows(string view, Bitmap b, double ox, double oy, double s) {
    int[,] marks = view == "login" ? Login : Portrait; int hits = 0;
    for (int i = 0; i < marks.GetLength(0); i++) {
      int x0 = (int)Math.Round((marks[i,0] - ox - 0.5) * s), y0 = (int)Math.Round((marks[i,1] - oy - 0.5) * s), n = 0, r = 0, g = 0, u = 0;
      int side = Math.Max(1, (int)Math.Round(2 * s));
      for (int y = y0; y < y0 + side && y < b.Height; y++) for (int x = x0; x < x0 + side && x < b.Width; x++) {
        Color c = b.GetPixel(x, y); r += c.R; g += c.G; u += c.B; n++;
      }
      if (n > 0 && Math.Abs(r / n - marks[i,2]) < 32 && Math.Abs(g / n - marks[i,3]) < 32 && Math.Abs(u / n - marks[i,4]) < 32) hits++;
    }
    return hits >= (view == "login" ? 6 : 7);
  }

  // So olha com o jogo a vista; com outra janela na frente, vale a ultima resposta.
  static void Look(Rect g) {
    if (Environment.TickCount - seenAt < 120) return;
    seenAt = Environment.TickCount;
    double s = Math.Min(g.R / 960.0, g.B / 550.0), left = g.L + (g.R - 960 * s) / 2, top = g.T + (g.B - 550 * s) / 2; bool now;
    bool login = look == "login"; int ox = login ? 365 : 0, oy = login ? 205 : 0;
    using (var b = new Bitmap((int)((login ? 285 : 206) * s), (int)((login ? 212 : 92) * s))) {
      using (var q = Graphics.FromImage(b)) q.CopyFromScreen((int)Math.Round(left + ox * s), (int)Math.Round(top + oy * s), 0, 0, b.Size);
      now = Shows(look, b, ox, oy, s);
    }
    if (now == seen) { seenCount = 0; return; }
    if (++seenCount < 2) return;
    seen = now; seenCount = 0; Console.WriteLine("view " + look + (seen ? " on" : " off"));
  }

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

  // Clicar no jogo o leva para a frente do botao: poe o jogo de volta logo atras dele.
  static void KeepAbove(IntPtr button, IntPtr game) {
    IntPtr h = game;
    for (int i = 0; i < 50 && (h = GetWindow(h, 3)) != IntPtr.Zero; i++) if (h == button) return;
    SetWindowPos(game, button, 0, 0, 0, 0, 0x4013);
  }

  // O palco do jogo tem 960x550 e fica centralizado. O botao vai no vao do retrato do
  // personagem, na altura da caveira do outro lado. O tamanho, 21, e o mesmo de main.js.
  static void PlaceButton(IntPtr button, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0), size = 21 * s;
    double x = g.L + (g.R - 960 * s) / 2 + 25.6 * s, y = g.T + (g.B - 550 * s) / 2 + 23.9 * s;
    SetWindowPos(button, IntPtr.Zero, (int)Math.Round(x - size / 2), (int)Math.Round(y - size / 2), 0, 0, 0x4015);
  }

  // Na tela de login, no canto de baixo, a direita. Mede 150x34, como em main.js.
  static void PlaceConfig(IntPtr config, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0);
    double x = g.L + (g.R + 960 * s) / 2 - 164 * s, y = g.T + (g.B + 550 * s) / 2 - 48 * s;
    SetWindowPos(config, IntPtr.Zero, (int)Math.Round(x), (int)Math.Round(y), 0, 0, 0x4015);
  }

  static IntPtr Owner(IntPtr h) { return GetWindow(h, 4); }

  // Em tela cheia, o Chromium encolhe a janela em 1 pixel quando ela perde o foco, para a
  // barra de tarefas aparecer. Aqui o foco costuma estar no jogo ou nos plugins: desfaz.
  static void KeepFullScreen(IntPtr parent) {
    Rect r; GetWindowRect(parent, out r);
    var m = new Monitor(); m.Size = Marshal.SizeOf(m); GetMonitorInfoW(MonitorFromWindow(parent, 2), ref m);
    if (r.L == m.All.L && r.T == m.All.T && r.R == m.All.R && r.B == m.All.B - 1)
      SetWindowPos(parent, IntPtr.Zero, r.L, r.T, r.R - r.L, r.B - r.T + 1, 0x4014);
  }

  public static void Run(long parentValue) {
    SetThreadDpiAwarenessContext((IntPtr)(-4));
    var parent = (IntPtr)parentValue;
    var lines = new ConcurrentQueue<string>(); bool open = true;
    var reader = new Thread(() => { string s; while ((s = Console.In.ReadLine()) != null) lines.Enqueue(s); open = false; });
    reader.IsBackground = true; reader.Start();
    Console.WriteLine("ready");
    uint pid = 0; IntPtr game = IntPtr.Zero, button = IntPtr.Zero, config = IntPtr.Zero; Rect last = new Rect(); bool wantFocus = false, active = false;
    while (open && IsWindow(parent)) {
      string line;
      while (lines.TryDequeue(out line)) {
        var part = line.Split(' ');
        if (part[0] == "game") { pid = uint.Parse(part[1]); game = IntPtr.Zero; }
        else if (part[0] == "button") { button = (IntPtr)long.Parse(part[1]); last = new Rect(); }
        else if (part[0] == "focus") wantFocus = true;
        else if (part[0] == "config") { config = (IntPtr)long.Parse(part[1]); last = new Rect(); }
        else if (part[0] == "look") { look = part[1]; seen = false; seenCount = 0; }
        else if (part[0] == "drops") { drop = (IntPtr)long.Parse(part[1]); if (drop == IntPtr.Zero) DropState(false, false); }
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
        if (nowActive || Owner(front) == parent) KeepFullScreen(parent);
        Rect c; Pos o = new Pos(); GetClientRect(parent, out c); ClientToScreen(parent, ref o);
        Rect now = new Rect { L = o.X, T = o.Y, R = c.R, B = c.B };
        if (!IsIconic(parent) && now.R > 0 && now.B > 0 && !now.Equals(last)) {
          SetWindowPos(game, IntPtr.Zero, now.L, now.T, now.R, now.B, 0x4014); last = now;
          if (button != IntPtr.Zero) PlaceButton(button, now);
          if (config != IntPtr.Zero) PlaceConfig(config, now);
        }
        if (button != IntPtr.Zero && IsWindowVisible(button)) KeepAbove(button, game);
        if (config != IntPtr.Zero && IsWindowVisible(config)) KeepAbove(config, game);
        if (now.R > 0 && now.B > 0 && !IsIconic(parent)) {
          try {
            dropFast = false;
            if (drop != IntPtr.Zero) Drops(game, now);
            if (look != "" && nowActive) Look(now);
          } catch (System.ComponentModel.Win32Exception) { } // tela bloqueada: nao da para olhar
        }
        if (wantFocus) { if (GetForegroundWindow() == parent) Focus(parent, game); wantFocus = false; }
        if (dropFast) Thread.Sleep(1);
        else if (DwmFlush() != 0) Thread.Sleep(10); // uma vez por quadro da tela
      } else Thread.Sleep(pid == 0 ? 50 : 5);
    }
  }
}
'@
[Embed]::Run([long]$env:AQW_WINDOW)
`;

const handleNumber = (handle) => String(handle.length === 8 ? handle.readBigInt64LE() : handle.readInt32LE());

/**
 * Devolve { game(pid), button(handle), config(handle), drops(handle), look(tela), focus() }. Só funciona no Windows. Chame game()
 * com o jogo já rodando: se a janela mudar antes disso, o motor trava.
 */
function createEmbedder(handle, { onEmbedded, onActive, onDrop, onView, onProblem }) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-InputFormat', 'None', '-Command', SCRIPT], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, AQW_WINDOW: handleNumber(handle) },
  });
  let errors = '';
  let closing = false;
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
  child.stdin.on('error', () => { /* o processo saiu; o evento exit avisa */ });
  child.once('error', (error) => onProblem(error.message));
  child.once('exit', (code) => { if (!closing) onProblem(errors || `código ${code}`); });
  readline.createInterface({ input: child.stdout }).on('line', (line) => { 
    if (line === 'embedded') onEmbedded();
    else if (line.startsWith('drop ')) onDrop(line.slice(5));
    else if (line.startsWith('view ')) onView(line.split(' ')[1], line.endsWith(' on'));
    else if (line === 'active' || line === 'inactive') onActive(line === 'active');
  });
  const send = (line) => { if (child.stdin.writable) child.stdin.write(`${line}\n`); };
  return {
    game: (pid) => send(`game ${pid}`),
    button: (window) => send(`button ${handleNumber(window)}`),
    drops: (window) => send(`drops ${window ? handleNumber(window) : 0}`), // ícone na lista de drops; null desliga
    config: (window) => send(`config ${handleNumber(window)}`),
    look: (view) => send(`look ${view}`), // 'jogo' ou 'login': avisa em onView quando essa tela aparece ou some
    focus: () => send('focus'),
    close: () => { closing = true; child.stdin.end(); },
  };
}

module.exports = { createEmbedder };
