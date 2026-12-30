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
  const string User = "user32.dll"; // nomes curtos: o codigo todo vai numa linha de comando, que tem limite
  static void Say(string line) { Console.WriteLine(line); }
  static int Now { get { return Environment.TickCount; } }
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct Pos { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct Monitor { public int Size; public Rect All, Work; public uint Flags; }
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport(User)] static extern bool EnumWindows(EnumProc e, IntPtr l);
  [DllImport(User)] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport(User, CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport(User, CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport(User)] static extern bool IsWindow(IntPtr h);
  [DllImport(User)] static extern bool IsWindowVisible(IntPtr h);
  [DllImport(User)] static extern bool IsIconic(IntPtr h);
  [DllImport(User, EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetLong(IntPtr h, int i);
  [DllImport(User, EntryPoint="SetWindowLongPtrW")] static extern IntPtr SetLong(IntPtr h, int i, IntPtr v);
  [DllImport(User)] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  [DllImport(User)] static extern bool GetWindowRect(IntPtr h, out Rect r);
  [DllImport(User)] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport(User)] static extern bool GetMonitorInfoW(IntPtr m, ref Monitor i);
  [DllImport(User)] static extern bool GetClientRect(IntPtr h, out Rect r);
  [DllImport(User)] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport(User)] static extern IntPtr GetForegroundWindow();
  [DllImport(User)] static extern bool ShowOwnedPopups(IntPtr h, bool on);
  [DllImport(User)] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport(User)] static extern bool ClientToScreen(IntPtr h, ref Pos p);
  [DllImport(User)] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmFlush();
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport(User)] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);

  [DllImport(User)] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte alpha, uint flags);
  [DllImport(User)] static extern bool GetCursorPos(out Pos p);
  [DllImport(User)] static extern bool ScreenToClient(IntPtr h, ref Pos p);
  [DllImport(User)] static extern short GetAsyncKeyState(int k);
  public struct Input { public int Size, Time; }
  [DllImport(User)] static extern bool GetLastInputInfo(ref Input i);
  [DllImport(User)] static extern int SetWindowRgn(IntPtr h, IntPtr region, bool redraw);
  [DllImport("gdi32.dll")] static extern IntPtr CreateRectRgn(int l, int t, int r, int b);
  [DllImport("gdi32.dll")] static extern IntPtr CreateRoundRectRgn(int l, int t, int r, int b, int w, int h);
  [DllImport("gdi32.dll")] static extern int CombineRgn(IntPtr to, IntPtr a, IntPtr b, int mode);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
  [DllImport(User)] static extern IntPtr WindowFromPoint(Pos p);
  [DllImport(User)] static extern IntPtr GetAncestor(IntPtr h, uint k);
  [DllImport(User)] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);

  // ---- "Sempre aceitar" na lista de drops do jogo ----
  // O jogo desenha o certo verde e o X vermelho so na linha com o mouse. Achar os dois diz
  // que a lista esta aberta e em que altura fica a linha. Medidas do palco, 960x550.
  const double Yes = 552.9, YesEdge = 546.5, Always = 533.2;
  static IntPtr drop; static bool dropOn, dropHover, dropDown, dropFast, dropSure, dropPress; static int dropY, dropTick, dropLook, dropSeen, guessEnd, rowTop, rowEnd, dropAt; static double rowStep, rowScale; static Pos dropMouse;

  // Meio da linha, contando do comeco da foto, ou -1. Olha quatro colunas de cada botao, longe do desenho do meio, e bastam
  // duas: um defeito em uma coluna, como o entalhe preto que o X as vezes tem, nao esconde a linha.
  static readonly double[] RowSpots = { .8, 2.3, 10.7, 12.2, 20, 21.5, 29.7, 31.2 };
  public static int FindRow(Bitmap b, double s) {
    for (int y = 0, run = 0, reds = 0; y <= b.Height; y++) {
      int green = 0, red = 0;
      for (int i = 0; y < b.Height && i < 8; i++) {
        Color c = b.GetPixel((int)(RowSpots[i] * s), y);
        if (i < 4) { if (c.G > 95 && c.R < 70 && c.B < 70) green++; } else if (c.R > 85 && c.G < 50 && c.B < 50) red++;
      }
      if (green > 1) { run++; if (red > 1) reds++; continue; }
      if (run > 9 * s && run < 18 * s && reds * 2 > run && InList(b, (y - run) / s, y / s, s)) return y - 1 - run / 2;
      run = reds = 0;
    }
    return -1;
  }

  // O mapa tem uma seta verde ao lado de um botao vermelho. Na lista, o fundo em volta dos dois botoes e entre eles e
  // cinza-escuro. O que cai fora da foto nao conta.
  static bool InList(Bitmap b, double top, double end, double s) {
    foreach (double x in new double[] { 2.3, 10.7, 21.5, 29.7 }) foreach (double y in new double[] { top - 2, end + 2 })
      if (y > 0 && y * s < b.Height && Light(b, x, y, s) > 75) return false;
    return Light(b, 16.3, (top + end) / 2, s) < 75;
  }

  // Mostra e esconde o icone daqui mesmo, pela opacidade: passar pelo Electron atrasa, e mostrar
  // a janela faz o Windows animar.
  static void DropState(bool on, bool hover) {
    if (on != dropOn) { dropOn = on; SetLayeredWindowAttributes(drop, 0, (byte)(on ? 255 : 0), 2); Say(on ? "drop on" : "drop off"); }
    if (hover != dropHover) { dropHover = hover; Say(hover ? "drop hover" : "drop out"); }
  }

  static void Drops(IntPtr game, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0), left = g.L + (g.R - 960 * s) / 2, top = g.T + (g.B - 550 * s) / 2;
    Pos m; GetCursorPos(out m); double x = (m.X - left) / s, y = (m.Y - top) / s;
    bool down = MouseDown(), pressed = down && !dropDown; dropDown = down;
    if (GetForegroundWindow() != game || x < 350 || x > 607 || y < 150 || y > 488) { DropState(false, false); return; }
    if (s != rowScale) { rowScale = s; rowStep = 0; rowTop = 0; }
    int time = Now;
    // A linha so muda com o mouse: olha sem parar logo depois de ele se mexer, e menos com ele parado.
    if (m.X != dropMouse.X || m.Y != dropMouse.Y) { dropMouse = m; dropLook = time + 250; }
    dropFast = dropLook - time > 0;

    // Esperar o jogo desenhar a linha atrasa o icone. Em uma linha ja vista, ou entre duas ja
    // vistas, mostra na hora e confere depois; se em 150 ms nao confirmar, esquece as linhas.
    int guess = GuessRow(m.Y, s);
    if (guess >= 0 && (!dropOn || Math.Abs(guess - dropY) > 2 * s)) { dropSure = false; guessEnd = time + 150; ShowDrop(guess, left, s, game); }

    // Sem a lista aberta, o mouse passa por aqui o tempo todo: olha pouco ate achar uma linha.
    if (!dropOn && (rowTop == 0 || time - dropSeen > 1500)) {
      int rest = dropFast ? 100 : 250; dropFast = false;
      if (time - dropAt < rest) return;
      dropAt = time; dropSure = false;
    }

    bool over = dropOn && Math.Abs(x - Always) < 8.5 && Math.Abs(m.Y - dropY) < 8 * s;
    if (!over) dropPress = false; else if (pressed) dropPress = true;
    if (dropPress && dropSure) { dropPress = false; Accept(game, left, s, m); return; } // so clica com a linha confirmada
    if (++dropTick % 3 == 0 || dropFast || !dropSure) {
      int row, y0 = (int)(m.Y - 24 * s);
      using (var b = new Bitmap((int)(32 * s) + 1, (int)(48 * s))) {
        using (var q = Graphics.FromImage(b)) q.CopyFromScreen((int)(left + YesEdge * s), y0, 0, 0, b.Size);
        row = FindRow(b, s);
      }
      int found = row < 0 ? -1 : y0 + row;
      bool waiting = dropOn && !dropSure && guessEnd - Now > 0;
      if (waiting && (found < 0 || Math.Abs(found - dropY) > 2 * s)) { DropState(true, over); return; } // o jogo ainda nao mudou de linha
      if (dropOn && !dropSure && (found < 0 || Math.Abs(found - dropY) > 2 * s)) { rowTop = 0; rowStep = 0; }
      if (found < 0) { // uma leitura que falha sozinha nao apaga o icone
        if (!dropOn || !dropSure || Now - dropSeen > 80) DropState(false, false);
        return;
      }
      dropSeen = Now;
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
    if (!dropOn) Above(drop, game);
    DropState(true, dropHover);
  }

  // Um clique do jogador no icone vira um clique no certo do proprio jogo, na mesma linha.
  static void Accept(IntPtr game, double left, double s, Pos back) {
    for (int i = 0; i < 100 && MouseDown(); i++) Thread.Sleep(10);
    Pos m; GetCursorPos(out m); dropDown = false;
    if (Math.Abs(m.X - back.X) + Math.Abs(m.Y - back.Y) > 20 * s) return; // arrastou para fora: desistiu
    Say("drop always");
    Tap(game, (int)(left + Yes * s), dropY);
    DropState(false, false);
  }

  static void Mouse(IntPtr game, uint what, int x, int y) {
    Pos p = new Pos { X = x, Y = y }; ScreenToClient(game, ref p);
    PostMessageW(game, what, (IntPtr)(what == 0x201 ? 1 : 0), (IntPtr)((p.Y << 16) | (p.X & 0xFFFF)));
  }

  // Clica so para o jogo: as mensagens vao para a janela dele, e o mouse do jogador nao se mexe.
  // Vai tudo junto porque o jogador pode mexer o mouse: um movimento no meio desfaz o clique.
  static void Press(IntPtr game, int x, int y) { Mouse(game, 0x200, x, y); Mouse(game, 0x201, x, y); Mouse(game, 0x200, x, y); Mouse(game, 0x202, x, y); }
  public static void Tap(IntPtr game, int x, int y) {
    Press(game, x, y);
    Pos m; GetCursorPos(out m); Mouse(game, 0x200, m.X, m.Y);
  }

  // ---- Descricao das skills ----
  // O jogo abre o quadro branco com o mouse em cima da skill. Uma janela invisivel cobre a barra e recebe o mouse no lugar
  // dele. Cada clique do jogador ali vira um clique no mesmo ponto do jogo, que depois ve o mouse fora do palco.
  // Um toque rapido demais escapa de MouseDown; a pagina da janela avisa ao soltar (tap), e skillSent evita repetir o clique.
  static IntPtr skills; static bool skillDown, skillIn, skillTap, skillSent; static Pos skillPos; static int skillTaps, skillX, skillY, skillAt;
  static void Skills(IntPtr game, Rect g, bool on) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0); // a area, 270x43, e a mesma de main.js
    int x = on ? (int)(g.L + (g.R - 960 * s) / 2 + 345 * s) : -32000, y = (int)(g.T + (g.B - 550 * s) / 2 + 485 * s);
    if (x != skillX || y != skillY) { skillX = x; skillY = y; SetWindowPos(skills, IntPtr.Zero, x, y, 0, 0, 0x4015); }
    bool down = MouseDown(), click = (down && !skillDown) || taps != skillTaps; skillDown = down; skillTaps = taps;
    if (on) Above(skills, game);
    Pos m; GetCursorPos(out m); bool over = on && GetAncestor(WindowFromPoint(m), 2) == skills;
    if (over) skillPos = m;
    if (down) skillAt = Now; else if (Now - skillAt > 400) skillSent = false;
    if (skillTap) { skillTap = false; if (!click && !skillSent) { click = over = on; m = skillPos; } else if (!click) skillSent = false; }
    else if (click) { skillSent = over; skillAt = Now; }
    if (over && click) Press(game, m.X, m.Y);
    if (over && (click || !skillIn)) Mouse(game, 0x200, g.L - 9, g.T - 9);
    skillIn = over;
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
  // Com a moldura de um plugin por cima, a do jogo some. Estes pontos ficam onde ela nunca desenha.
  // Os sete do fundo escuro nao bastam: uma cena toda escura tambem os teria.
  static readonly int[,] Framed = {
    {120,26,39,39,39}, {160,26,39,39,39}, {110,37,39,39,39}, {170,37,39,39,39}, {196,36,39,39,39}, {91,33,39,39,39}, {91,40,39,39,39},
    {9,53,243,228,192}, {16,54,243,228,192}, {93,52,255,21,21}, {25,74,255,255,0} // envelope, vida e "!"
  };
  // O bit baixo diz que houve um clique desde a ultima pergunta, mesmo que ja tenha acabado.
  static bool tapped; static int taps;
  static bool MouseDown() { int k = GetAsyncKeyState(1); if ((k & 1) != 0) { tapped = true; taps++; } return (k & 0x8000) != 0; }

  // Cada foto da tela segura o Windows por ate dois quadros, e muitas por segundo travam o jogo. So olha depressa
  // depois de um clique, ou no meio de uma mudanca; uma tecla conta menos, porque as skills nao param. Sem nada, de vez em quando.
  static int clickEnd, keyEnd, inputAt; static Pos inputPos;
  static int Pace(Pos m, bool click) {
    var i = new Input { Size = 8 }; GetLastInputInfo(ref i); int time = Now;
    if (click) clickEnd = time + 600;
    else if (i.Time != inputAt && m.X == inputPos.X && m.Y == inputPos.Y) keyEnd = time + 300; // sem o mouse andar: uma tecla
    inputAt = i.Time; inputPos = m;
    if (clickEnd - time > 0 || !seen || seenRun > 0 || pinCount > 0 || menu || over != null || tipFirm || edgeX != None) return pin != "" ? 25 : 50;
    return keyEnd - time > 0 ? 120 : 400; // o jogo tambem muda sozinho, como em uma cutscene
  }

  static string look = ""; static bool seen; static int seenRun, seenAt;
  static IntPtr frame; static bool frameOn, bag, menu, menuOn, menuLost, plateDown; static int plateEnd, menuAt; static double clickX, clickY, mouseX, mouseY, menuX, menuY;

  // Mostra e esconde a moldura pela opacidade, para sumir na hora em que uma cutscene comeca.
  static void FrameState() {
    bool on = frame != IntPtr.Zero && look == "jogo" && seen && !(menu && menuLost); // sem saber onde o menu esta, some inteira
    if (on == frameOn) return;
    frameOn = on; if (frame != IntPtr.Zero) SetLayeredWindowAttributes(frame, 0, (byte)(on ? 255 : 0), 2);
  }

  static bool Near(Bitmap b, double x, double y, double size, double s, int red, int green, int blue) {
    int x0 = (int)Math.Round(x * s), y0 = (int)Math.Round(y * s), side = Math.Max(1, (int)Math.Round(size * s)), n = 0, r = 0, g = 0, u = 0;
    for (int j = y0; j < y0 + side && j < b.Height; j++) for (int i = x0; i < x0 + side && i < b.Width; i++) {
      Color c = b.GetPixel(i, j); r += c.R; g += c.G; u += c.B; n++;
    }
    return n > 0 && Math.Abs(r / n - red) < 32 && Math.Abs(g / n - green) < 32 && Math.Abs(u / n - blue) < 32;
  }

  // O menu do personagem (Char Page...) abre embaixo do mouse, dentro do jogo, e a moldura ficaria na
  // frente dele. Ele mede 82x93 e escurece o fundo da placa, de 39 para 6. A linha logo abaixo da ultima
  // barra nunca fica escura sem ele; bastam tres pontos, porque as letras do menu cobrem alguns.
  // A carta continua visivel e separa o menu de uma cena escura.
  static bool Card(Bitmap b, double x, double s) { return Near(b, x, 52.5, 2, s, 243, 228, 192); }
  public static bool HasMenu(Bitmap b, double s) {
    int dark = 0;
    for (int at = 94; at <= 195; at++) {
      if (at > 138 && at < 154) continue; // sombra do numero da barra
      if (Dim(b, at, 79, s)) dark++;
    }
    return dark >= 3 && Card(b, 8.5, s); // o outro lado da carta o menu pode cobrir
  }

  static int Light(Bitmap b, double x, double y, double s) {
    int i = (int)(x * s), j = (int)(y * s); if (i >= b.Width || j >= b.Height) return 255;
    Color c = b.GetPixel(i, j); return Math.Max(c.R, Math.Max(c.G, c.B));
  }
  static bool Dark(Bitmap b, double x, double y, double s) { return Light(b, x, y, s) < 24; }

  // A parte gasta de uma barra e preta, e em alguns tamanhos a linha entre as barras cai em cima dela: parecia o menu.
  // Ao lado de uma barra vazia, vale a mais clara das linhas vizinhas que for cinza, como o fundo. Embaixo da ultima
  // barra, a linha seguinte so vale se terminar antes de 80, onde a moldura comeca.
  static bool Empty(Bitmap b, double x, double y, double s) { return Light(b, x, y, s) < 6; }
  static int Gap(Bitmap b, double x, double y, double s) {
    int v = Light(b, x, y, s), j = (int)(y * s); if (v > 29 || y < 58 || !(Empty(b, x, y - 4, s) || y < 78 && Empty(b, x, y + 4, s))) return v;
    v = v < 9 ? 0 : 24; // o menu deixa o fundo em 6
    foreach (int k in new int[] { j - 1, j + 1 }) if (y < 78 || k < 80.05 * s - 1) {
      Color c = b.GetPixel((int)(x * s), k); if (c.R > 19 && c.R < 61 && Math.Abs(c.R - c.G) + Math.Abs(c.R - c.B) < 14) v = 39;
    }
    return v;
  }
  static bool Dim(Bitmap b, double x, double y, double s) { return Gap(b, x, y, s) < 24; }
  static bool Bare(Bitmap b, double x, double y, double s) { int v = Gap(b, x, y, s); return v >= 30 && v <= 60; }

  // Mede o menu pela mancha escura na placa: { esquerda, cima }, com -1 no que nao der para saber, e a faixa
  // { de, ate } em que o topo esta. So e borda se antes dela houver o fundo limpo da placa: as letras do menu
  // tambem separam trechos escuros. As linhas de Gaps sao o fundo entre o nome e as barras.
  static readonly double[] Gaps = { 27.5, 38.5, 48.5, 59, 69.5, 79 };
  static bool Shadow(double x, double y) { return y == 79 && x > 137 && x < 155; } // do numero da barra
  static double[] Measure(Bitmap b, double s) {
    if (s < 1) return new double[] { -1, -1, 0, 79 }; // janela pequena: faltam pixels entre as barras, vale o clique
    double left = 999, right = -1;
    foreach (double y in new double[] { 59, 59.5, 69.5, 70, 79 }) { // de meio em meio: em janela pequena, um deles cai na barra
      double x = 91; while (x < 196 && (Bare(b, x, y, s) || Shadow(x, y))) x += 0.5;
      if (x > 91 && x < 196 && !Shadow(x - 1, y) && Dim(b, x + 1, y, s) && Dim(b, x + 2, y, s) && Dim(b, x + 3, y, s)) left = Math.Min(left, x);
      x = 196.5; while (x > 94 && // depois dai comeca a moldura
        (Bare(b, x, y, s) || Shadow(x, y))) x -= 0.5;
      if (x < 196.5 && x > 94 && !Shadow(x + 1, y) && Dim(b, x - 1, y, s) && Dim(b, x - 2, y, s) && Dim(b, x - 3, y, s)) right = Math.Max(right, x + 0.5);
    }
    if (left == 999) left = right > 0 ? right - MenuWide : -1;
    if (left < 0) { // o menu so aparece embaixo das barras, ou a janela e pequena demais para medir
      double x = 91; while (x < 196 && Bare(b, x, 69.5, s)) x += 0.5;
      return new double[] { -1, -1, x < 196 ? 0 : 69.5, 79 };
    }
    // Uma coluna na margem do menu, onde nao ha letras acima da primeira linha.
    double at = left + 9 < 91 ? Math.Min(90.25, left + MenuWide - 4) : Math.Min(left + 9, 196), low = 0, high = 79, top = -1;
    foreach (double y in Gaps) {
      if (Shadow(at, y) || (at > 187 && y < 48)) continue; // no canto de cima, a moldura pode ser curva
      if (Bare(b, at, y, s)) low = y; else { high = y; break; }
    }
    if (low > 0 && !(low > 48 && Empty(b, at, (low + high) / 2, s))) { // numa barra vazia, o topo do menu nao aparece
      bool name = high < 41 && at > 90.5; // no nome, uma letra clara atras do menu parece o fundo: so o fundo se repete
      top = high;
      while (top - 0.5 > low && Light(b, at, top - 0.5, s) < (at < 90.5 ? 24 : 50) &&
        !(name && Plain(b, at, top - 0.5, s) && Plain(b, at, top - 1.5, s) && Plain(b, at, top - 2.5, s))) top -= 0.5;
    }
    return new double[] { left, top, low, high, high < 41 && at > 90.5 ? 7 : 2.5 }; // no nome, a medida do topo e menos exata
  }
  static bool Fits(double[] m, double x, double y) {
    return (m[0] < 0 || Math.Abs(m[0] - x) <= 2.5) && (m[1] < 0 ? y >= m[2] - 2 && y <= m[3] + 2 : Math.Abs(m[1] - y) <= m[4]);
  }

  // Canto de cima do menu, no palco. O jogo abre o menu no clique (MenuShift); entre os palpites (x, y, x, y...), vale o
  // primeiro que combina com a medida. Sem nenhum, vale a medida, ou null se ela nao bastar.
  public static double[] MenuCorner(Bitmap b, double s, params double[] guesses) {
    double[] m = Measure(b, s);
    for (int i = 0; i + 1 < guesses.Length; i += 2) if (guesses[i] > None && Fits(m, guesses[i], guesses[i + 1]))
      return new double[] { m[0] < 0 ? guesses[i] : m[0], m[1] < 0 || m[4] > 3 ? guesses[i + 1] : m[1] };
    return m[0] < 0 || m[1] < 0 ? null : new double[] { m[0], m[1] };
  }
  static bool Plain(Bitmap b, double x, double y, double s) { int v = Light(b, x, y, s); return v >= 30 && v <= 60; }
  const double MenuWide = 82.5, MenuTall = 93, MenuShift = 5, None = -99; // o canto fica 5 pontos acima e a esquerda do mouse

  // Com o clique na propria borda, o menu mal encosta na placa e nao ha fundo dela para medir. Ai vale o clique,
  // enquanto as duas margens do menu, onde nao ha letras, estiverem escuras fora da moldura (215x104).
  static double edgeX = None, edgeY; static bool edgeOn; static int edgeAt;
  static double seekX = None, seekY; static bool seekClear;
  static void EdgeMenu(double left, double top, double s) {
    if (edgeX == None && !menu) { // toque rapido demais: vale se as margens escureceram com o mouse parado ali
      if (!OnPlate(mouseX, mouseY) || (mouseX <= 194 && mouseY <= 78)) { seekX = None; return; }
      double x = mouseX - MenuShift, y = mouseY - MenuShift; bool still = x == seekX && y == seekY, dark = Margins(x, y, left, top, s);
      if (still && seekClear && dark) { edgeX = x; edgeY = y; menuAt = Now; }
      seekX = x; seekY = y; seekClear = !dark;
    }
    if (edgeX == None) return;
    bool on = Margins(edgeX, edgeY, left, top, s);
    int time = Now; if (on) edgeAt = time;
    if (!on && edgeOn && time - edgeAt < 120) return; // um quadro ruim nao fecha o menu
    if (!on && time - menuAt > (edgeOn ? 250 : 1500)) edgeX = None; // fechou, ou nem abriu
    edgeOn = on;
  }
  static bool Margins(double atX, double atY, double left, double top, double s) {
    int dark = 0, all = 0, tall = (int)(74 * s);
    foreach (double x in new double[] { atX + 3, atX + MenuWide - 3 }) using (var b = new Bitmap(1, tall)) {
      using (var q = Graphics.FromImage(b)) q.CopyFromScreen((int)Math.Round(left + x * s), (int)Math.Round(top + (atY + 10) * s), 0, 0, b.Size);
      for (int y = 0; y < tall; y += 4) if (x > 215 || atY + 10 + y / s > 105) { Color c = b.GetPixel(0, y); all++; if (Math.Max(c.R, Math.Max(c.G, c.B)) < 48) dark++; }
    }
    return all > 0 && dark >= all * 0.95;
  }

  // Janelas do jogo com borda marrom, como a Mailbox, entram pelo canto de baixo da placa. Devolve o canto delas,
  // { x, y }, ou null. So olha pontos que nenhuma moldura cobre: elas tem o mesmo marrom, e o corte ficaria piscando.
  // Nenhuma cobre a carta. Sem ela, o marrom e do cenario de uma cutscene.
  public static double[] WindowCorner(Bitmap b, double s) {
    if (!Card(b, 8.5, s) || !Card(b, 15.5, s)) return null;
    double x = 91;
    while (x < 197 && !(Brown(b, x, 79, s) && Brown(b, x, 76, s))) x += 0.5;
    if (x >= 197) return LeftWindow(b, s) ?? LowWindow(b, s);
    double side = x < 180 ? 186 : 196, y = x < 180 ? 31 : 48;
    while (y < 79 && !Brown(b, side, y, s) && !Brown(b, side - 3, y, s)) y += 0.5;
    return new double[] { x - 2.5, y >= 79 ? 0 : y - 3, 20 };
  }
  // Uma janela que comeca em cima do retrato, como o banco: a borda e uma linha reta no lugar do rosto, onde nenhuma
  // moldura desenha, e a barra de vida some. O canto e um arco de raio 35: o desvio da borda em y=40 diz onde ele comeca.
  static double[] LeftWindow(Bitmap b, double s) {
    Color c = b.GetPixel((int)(93 * s), (int)(52 * s)); if (c.R > c.G + 15) return null;
    for (double x = 20; x < 78; x += 0.5) {
      int y = 54; while (y < 65 && Brown(b, x, y, s)) y += 2;
      if (y < 65 || !Plain(b, x + 11, 54, s)) continue;
      double t = 0; while (t < 12 && !Brown(b, x + t, 40, s)) t += 0.5;
      return new double[] { x - 1.5, 5 + Math.Sqrt(1225 - (35 - t) * (35 - t)), 33 };
    }
    return null;
  }
  // As que abrem embaixo da placa e cobrem so a cauda da moldura, sempre no mesmo lugar. Os pontos ficam abaixo da
  // moldura, que nao desenha neles. A Class Overview tem a borda marrom; a lista de quests, um enfeite dourado no
  // canto e o painel ao lado: sao dois furos.
  static double[] LowWindow(Bitmap b, double s) {
    if (Brown(b, 17, 105, s) && Brown(b, 17, 108, s) && Brown(b, 17, 111, s) && Near(b, 39.5, 103.5, 1, s, 122, 0, 0)) return new double[] { -20, 68, 6, 30, 82, 4 };
    // O mapa do mundo comeca na ponta direita da placa, com uma faixa dourada e o papel.
    if (Near(b, 201.7, 90, 1, s, 190, 137, 42) && Near(b, 201.7, 100, 1, s, 193, 143, 45) && Near(b, 201.7, 110, 1, s, 197, 149, 50) && Near(b, 204.7, 110, 1, s, 234, 206, 166)) return new double[] { 199.7, -20, 1 };
    // Dos submenus do balao do chat, so dois sobem ate aqui: Emotes, estreito, e Exclamations, que passa da placa.
    if (Line(b, 105, s) && Line(b, 112, s) && Gray(b, 99.5, 105, s) && Gray(b, 99.5, 112, s) && Gray(b, 140, 105, s) && Gray(b, 163, 112, s) && Gray(b, 120, 106, s) && Gray(b, 150, 112, s) && !Gray(b, 94, 105, s) && !Gray(b, 94, 112, s)) // o risco entre as linhas do menu some em alguns tamanhos
      return Gray(b, 175, 105, s) && Gray(b, 190, 112, s) ? new double[] { 97, 86.7, 1 } : new double[] { 97, 39.7, 1, 70 };
    for (double y = 85; y < 91; y += 0.5) if (Brown(b, 160, y, s) && Brown(b, 175, y, s) && Brown(b, 190, y, s) && Plain(b, 175, y + 7, s)) return new double[] { 3, y - 2, 33 };
    return null;
  }
  static bool Line(Bitmap b, double y, double s) { for (double x = 96; x < 98.6; x += 0.4) if (Light(b, x, y, s) < 38) return true; return false; } // a borda do menu tem 1 ponto
  static bool Gray(Bitmap b, double x, double y, double s) { Color c = b.GetPixel((int)(x * s), Math.Min(b.Height - 1, (int)(y * s))); return Math.Abs(c.R - 51) < 6 && c.R == c.G && c.G == c.B; }
  static bool Brown(Bitmap b, double x, double y, double s) {
    int i = (int)(x * s), j = (int)(y * s); if (i >= b.Width || j >= b.Height) return false;
    Color c = b.GetPixel(i, j); return Math.Abs(c.R - 93) < 14 && Math.Abs(c.G - 51) < 12 && Math.Abs(c.B - 24) < 12;
  }

  // Esconde o pedaco da moldura atras do menu, da janela ou do aviso, para parecer que eles estao na frente dela.
  // Sao dois cortes. O da pagina (nameplate.js) e suave e pode vir antes, no palpite. O da janela, com SetWindowRgn,
  // e seco e so entra com a peca do jogo ja na tela: passar so pela pagina atrasava uns quadros, e a moldura piscava.
  static string cut = ""; static int lostAt; static double nextX = None, nextY; static int nextAt, nextFrom, openAt, menuSeen; static bool skipNext, menuWas; static double openX = None, openY;
  static string Hole(double x, double y, double w, double h, double r) { // no palco
    return string.Format(System.Globalization.CultureInfo.InvariantCulture, "{0:0.0} {1:0.0} {2:0.0} {3:0.0} {4}", x, y, w, h, r);
  }
  static string MenuHole(double x, double y) { return Hole(x, y, MenuWide, MenuTall, 8); }
  static string want = "", early = "", tip = "", told = ""; static bool tipFirm; static double zoom = 1;
  static void Cut(params string[] holes) { want = string.Join("/", holes); early = ""; Apply(); }
  static void Apply() {
    string end = (tip + "/" + pin).Trim('/'), soft = (want + "/" + early + "/" + end).Replace("//", "/").Trim('/'), key = (want + "/" + (tipFirm ? end : pin)).Trim('/');
    if (soft != told) { told = soft; Say("cut " + soft); }
    if (key == cut || frame == IntPtr.Zero) return;
    cut = key;
    if (key == "") { SetWindowRgn(frame, IntPtr.Zero, true); return; }
    IntPtr all = CreateRectRgn(0, 0, 9999, 9999);
    foreach (string one in key.Split('/')) {
      double[] c = Array.ConvertAll(one.Split(' '), v => double.Parse(v, System.Globalization.CultureInfo.InvariantCulture) * zoom);
      IntPtr hole = CreateRoundRectRgn((int)Math.Round(c[0]), (int)Math.Round(c[1]), (int)Math.Round(c[0] + c[2]) + 1, (int)Math.Round(c[1] + c[3]) + 1, (int)(2 * c[4]), (int)(2 * c[4]));
      CombineRgn(all, all, hole, 4); DeleteObject(hole);
    }
    SetWindowRgn(frame, all, true); // o Windows passa a cuidar do recorte
  }

  // Com o mouse na carta, o jogo abre o aviso "Mailbox" uns 250 ms depois. Ele fica colado a esquerda, 41.5 acima de
  // onde o mouse cruzou o ultimo contorno (aro, miolo ou envelope), e nao anda mais. Da para abrir o espaco antes.
  // Depois vale a medida, na faixa da esquerda. Se o aviso nao vier, a moldura volta e espera o mouse sair e entrar.
  static bool onMail, tipShown, tipOff, overOn; static int mailAt, tipSeen, mailZone; static double tipTop;
  static void Mail(double x, double y) {
    double far = Math.Sqrt(Math.Pow(x - 12.7, 2) + Math.Pow(y - 52, 2)); bool on = far < 12.2; int time = Now;
    int zone = !on ? 0 : Math.Abs(x - 12.7) < 7.1 && Math.Abs(y - 52.2) < 5.2 ? 3 : far < 9.5 ? 2 : 1;
    if (zone != mailZone) { mailZone = zone; if (on && !tipFirm) tipTop = y - 41.5; }
    if (on == onMail) return;
    onMail = on; mailAt = time; plateEnd = time + (on ? 900 : 400);
    if (on) { tipTop = y - 41.5; tipFirm = false; tipOff = false; }
  }
  static void Tip(Bitmap b, double s) {
    int time = Now, since = time - mailAt; double top = onMail || tipFirm ? TipTop(b, s) : None;
    if (top > None && (tipFirm || since > 150)) { tipFirm = true; tipSeen = time; if (Math.Abs(top - tipTop) > 0.8) tipTop = top; }
    bool open = tipFirm ? time - tipSeen < 70 && (onMail || since < 300) : onMail && !tipOff && since > 110 && since < 520;
    if (!open && (tipFirm || since >= 520)) { tipFirm = false; tipOff = true; }
    tip = open ? Hole(0.9, tipTop, 53, 26.1, 7) : ""; Apply();
    if (open != tipShown) { tipShown = open; Say(open ? "tip on" : "tip off"); }
  }
  // O topo do aviso, ou None: um trecho branco que comeca de repente na coluna 4, antes das letras.
  public static double TipTop(Bitmap b, double s) {
    int x = (int)(4 * s), run = 0, need = (int)(5 * s);
    for (int y = 0; y < 27 * s && y < b.Height; y++) {
      Color c = b.GetPixel(x, y);
      if (Math.Min(c.R, Math.Min(c.G, c.B)) < 236) run = 0;
      else if (++run >= need) { double at = (y - run + 1) / s; return at < 0.5 ? None : at - 2.1; } // 2.1 e a curva do canto
    }
    return None;
  }

  // Um clique na placa abre o menu, ou o muda de lugar: abre espaco para ele antes de o jogo o desenhar.
  // Nos botoes em volta do retrato (e no nosso) ele nao abre, nem no primeiro clique depois de escolher uma opcao.
  // Medido no jogo com 2572 cliques; os circulos de baixo completam a forma dos botoes.
  static readonly double[,] Buttons = { {25.6,23.9,10.5}, {76.9,25.4,10}, {12.7,52,12.2}, {25.7,77,11.5}, {51.2,85.3,11.5},
    {55,84.5,11.4}, {28,74.5,9.5}, {47,73.5,3.7}, {71.5,81.5,2.6}, {82,30.5,4.4}, {75,81.5,2.7}, {33.5,85.5,7.8}, {70.5,33,2} };
  // O contorno da placa, sem a sombra em volta, que nao recebe cliques.
  static bool OnPlate(double x, double y) {
    double u = x - 198.8, v = Math.Max(26 - y, y - 78.3); // canto arredondado, raio 6
    bool face = Math.Pow(x - 49.1, 2) + Math.Pow(y - 48.3, 2) <= 34.5 * 34.5;
    bool panel = x >= 70 && u <= 6 && v <= 6 && !(u > 0 && v > 0 && u * u + v * v > 36);
    if (!face && !panel) return false;
    for (int i = 0; i < Buttons.GetLength(0); i++) if (Math.Pow(x - Buttons[i,0], 2) + Math.Pow(y - Buttons[i,1], 2) < Buttons[i,2] * Buttons[i,2]) return false;
    return true;
  }
  static bool InMenu(double x, double y) { return x > menuX && x < menuX + MenuWide && y > menuY && y < menuY + MenuTall; }
  static void Moving(double x, double y) {
    if (menuOn && InMenu(x, y)) { skipNext = true; return; }
    if (!OnPlate(x, y)) return;
    if (skipNext && !menuOn) { skipNext = false; return; }
    nextX = x - MenuShift; nextY = y - MenuShift; nextAt = nextFrom = Now;
  }

  static double[] Corner(Bitmap b, double s, bool clicked) {
    return MenuCorner(b, s, clicked ? clickX - MenuShift : None, clickY - MenuShift, menuOn ? menuX : None, menuY, openX, openY, clickX - MenuShift, clickY - MenuShift);
  }

  static double[] over;
  static void CutFrame(Bitmap b, double s) {
    int time = Now; bool clicked = time - menuAt < 1500;
    double newX = 0, newY = 0; menuLost = false;
    if ((over != null) != overOn) { overOn = over != null; tipOff = true; } // a Mailbox abriu ou fechou: foi um clique na carta
    if (over != null) { menuOn = menuWas = edgeOn = false; nextX = edgeX = None; lostAt = 0; string h = Hole(over[0], over[1], over.Length == 4 ? over[3] : 960, 550, over[2]); if (over.Length > 4) h = Hole(over[0], over[1], 65, 550, over[2]) + "/" + Hole(over[3], over[4], 960, 550, over[5]); Cut(h); return; }
    if (!menu) menuWas = false;
    if (menu) {
      // Um toque rapido demais (touchpad) nao aparece como clique. O menu acabou de abrir: o mouse ainda esta no lugar.
      if (!menuWas) { openX = mouseX - MenuShift; openY = mouseY - MenuShift; }
      double[] at = Corner(b, s, clicked);
      if (at == null && lostAt == 0) { openX = mouseX - MenuShift; openY = mouseY - MenuShift; at = Corner(b, s, clicked); }
      menuWas = true;
      // Sem medida, vale o corte que ja existe; sem corte, espera um pouco antes de esconder a moldura inteira.
      if (at == null) { if (lostAt == 0) lostAt = time; menuLost = !menuOn && time - lostAt > 250; return; }
      newX = at[0]; newY = at[1];
    } else if (edgeOn) { newX = edgeX; newY = edgeY; }
    lostAt = 0;
    // Mudando de lugar, o jogo apaga o menu e o desenha no clique uns quadros depois. Ate la, os dois lugares
    // ficam abertos: a moldura nao volta por um instante nem passa na frente do menu novo.
    if (nextX != None) {
      if ((menu || edgeOn) && Math.Abs(newX - nextX) < 4 && Math.Abs(newY - nextY) < 8) { nextX = None; openAt = time; skipNext = false; }
      else if (time - nextAt > 250) { nextX = None; if (!menu && !edgeOn) menuOn = false; }
      else {
        string next = MenuHole(nextX, nextY), old = menuOn ? MenuHole(menuX, menuY) + "/" : "";
        if (time - nextFrom < 60) { want = old.Trim('/'); early = next; Apply(); } else Cut(old + next); // a pagina comeca antes
        return;
      }
    }
    if (menuOn && !menu && !edgeOn && time - openAt < 150) return; // logo depois de abrir, o menu ainda some por um quadro
    // Sumiu com o mouse em outro ponto da placa: pode ter mudado de lugar com um toque que nao vimos. Espera um instante.
    if (menuOn && !menu && !edgeOn && time - menuSeen < 220 && OnPlate(mouseX, mouseY) && !InMenu(mouseX, mouseY)) return;
    if (menu || edgeOn) { if (!menuOn || Math.Abs(newX - menuX) > 4 || Math.Abs(newY - menuY) > 4) openAt = time; menuOn = true; menuSeen = time; menuX = newX; menuY = newY; Cut(MenuHole(menuX, menuY)); return; }
    menuOn = false; Cut();
  }

  // Minimizado, o Travel Menu vira um quadrado vermelho no canto, embaixo do nosso botao e da ponta da moldura. Abre
  // espaco para ele e poe o botao ao lado, ate ele sumir. Nenhuma moldura desenha nestes pontos.
  static string pin = ""; static int pinCount; static bool pinMoved;
  public static bool HasPin(Bitmap b, double s) { return Pinned(b, 9.5, s) && Pinned(b, 12.5, s); }
  // A faixa clara de cima e o vermelho escuro embaixo dela. Com o mouse em cima, o jogo clareia os dois, em degrade.
  static bool Pinned(Bitmap b, double x, double s) {
    Color d = b.GetPixel((int)(x * s), (int)(11.3 * s)); if (d.R < 85 || d.R > 180 || d.G > 25 || d.B > 25) return false;
    for (double y = 5.4; y < 8; y += 0.4) {
      Color c = b.GetPixel((int)(x * s), (int)(y * s));
      if (c.R > 195 && (c.G > 50 && c.G < 90 && c.B < 70 || c.G > 180 && c.G < 220 && c.B > 130 && c.B < 180)) return true;
    }
    return false;
  }
  // Aberto, o Travel Menu tem um botao no mesmo quadrado e cobre a placa: o nosso botao muda de lugar nessa hora, ja
  // escondido. So muda com a tela parada, e so volta com a placa a vista, para nao ficar indo e voltando.
  static void Pin(bool on, bool now) {
    if (!seen && (on || now)) pinCount = 9; // com o botao escondido, muda na hora: ele ja reaparece no lugar certo
    else if (on == (pin != "") || now != seen || !(on || now)) { pinCount = 0; return; }
    if (++pinCount < 4) return;
    pinCount = 0;
    if (on == (pin != "")) return;
    pin = on ? Hole(6.3, 2.4, 21.3, 25.2, 2) : ""; Buttons[0, 0] = on ? 39 : 25.6; Buttons[0, 1] = on ? 12.6 : 23.9;
    pinMoved = true; Apply();
  }

  // A bolsa de drops so aparece as vezes, embaixo do retrato. As molduras deixam um furo ali.
  static bool Hides(Bitmap b, double x, double y, double s) { return Near(b, x, y, 1, s, 255, 0, 254); } // a janela de plugins esta neste ponto
  // O icone de drops do jogo. Atras da janela de plugins, nao da para saber: vale a ultima resposta, senao a moldura o tapa.
  public static bool HasBag(Bitmap b, double s, bool was) { return was && Hides(b, 50.5, 86, s) || Near(b, 50.5, 86, 1, s, 192, 149, 69); }

  // b mostra um pedaco do palco, a partir de ox,oy. Basta a maioria: um aviso ou um Save marcado muda um ponto.
  public static bool Shows(string view, Bitmap b, double ox, double oy, double s) {
    int[,] marks = view == "login" ? Login : view == "moldura" ? Framed : Portrait; int hits = 0, hid = 0, lost = 0;
    for (int i = 0; i < marks.GetLength(0); i++) {
      if (Hides(b, marks[i,0] - ox - 0.5, marks[i,1] - oy - 0.5, s)) hid++;
      else if (Near(b, marks[i,0] - ox - 0.5, marks[i,1] - oy - 0.5, 2, s, marks[i,2], marks[i,3], marks[i,4])) hits++;
      else if (view == "moldura" && i == 9 && b.GetPixel((int)(93 * s), (int)(54 * s)).G < 30) hits++; // vida no fim ou zerada
      else if (view == "moldura" && i > 7) lost++;
    }
    if (lost > 1) return false; // carta, vida e "!": sem dois deles, algo do jogo cobre a placa, mesmo com o fundo parecido
    if (hid > 0 && hits < 4) return seen; // quase tudo atras da janela de plugins: vale a ultima resposta
    return hits + hid >= (view == "login" ? 6 : view == "moldura" ? 8 : 7);
  }

  // So olha com o jogo a vista; com outra janela na frente, vale a ultima resposta.
  // A janela de plugins fica por cima do jogo e sairia na foto, com um fundo escuro igual ao do menu: o que ela cobre
  // e pintado de uma cor que o jogo nao usa, e um clique nela nao e um clique na placa.
  static IntPtr cover; static readonly Brush Paint = new SolidBrush(Color.FromArgb(255, 0, 254));
  static void Look(Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0), left = g.L + (g.R - 960 * s) / 2, top = g.T + (g.B - 550 * s) / 2; bool now;
    Rect l = new Rect(); if (IsWindowVisible(cover)) GetWindowRect(cover, out l);
    Pos p; GetCursorPos(out p); if (p.X >= l.L && p.X < l.R && p.Y >= l.T && p.Y < l.B) p.X = -99999;
    Mail((p.X - left) / s, (p.Y - top) / s); zoom = s;
    if (onMail && (MouseDown() || tapped)) tipOff = true; // com um clique na carta, o jogo desiste do aviso
    int pace = Pace(p, MouseDown() || tapped);
    if (frame != IntPtr.Zero) { // um clique na placa pode abrir o menu: olha sem parar por um instante
      Pos m = p; bool down = MouseDown(), click = (down || tapped) && !plateDown; tapped = false;
      if ((click || down != plateDown) && (menu || (m.X - left < 215 * s && m.Y - top < 104 * s))) plateEnd = Now + 300;
      double px = (m.X - left) / s, py = (m.Y - top) / s;
      if (click) {
        menuAt = Now; Moving(px, py);
        if (OnPlate(px, py)) { clickX = px; clickY = py; }
        if (OnPlate(px, py)) { edgeX = px > 194 || py > 78 ? px - MenuShift : None; edgeY = py - MenuShift; edgeOn = false; }
      }
      if (down && nextX != None) nextAt = Now; // o jogo abre o menu ao soltar
      plateDown = down; mouseX = px; mouseY = py;
    }
    int wait = plateEnd - Now > 0 ? 0 : frame == IntPtr.Zero ? Math.Max(pace, 120) : pace; // a moldura e grande: some mais depressa
    if (Now - seenAt < wait) return;
    seenAt = Now;
    bool login = look == "login", framed = !login && frame != IntPtr.Zero; int ox = login ? 365 : 0, oy = login ? 205 : 0;
    using (var b = new Bitmap((int)((login ? 285 : 206) * s), (int)((login ? 212 : framed ? 114 : 92) * s))) {
      int bx = (int)Math.Round(left + ox * s), by = (int)Math.Round(top + oy * s);
      using (var q = Graphics.FromImage(b)) { q.CopyFromScreen(bx, by, 0, 0, b.Size); q.FillRectangle(Paint, l.L - bx, l.T - by, l.R - l.L, l.B - l.T); }
      over = framed ? WindowCorner(b, s) : null; // antes do menu: o fundo escuro de uma janela parece o dele
      menu = framed && over == null && HasMenu(b, s);
      if (!login) Tip(b, s);
      if (framed) { EdgeMenu(left, top, s); CutFrame(b, s); }
      now = menu || over != null || Shows(framed ? "moldura" : look, b, ox, oy, s);
      if (!login) Pin(HasPin(b, s), now);
      if (framed && now && HasBag(b, s, bag) != bag) { bag = !bag; Say(bag ? "bag on" : "bag off"); }
    }
    if (now == seen) { seenRun = 0; return; }
    if (++seenRun < 2) return;
    seen = now; seenRun = 0; Say("view " + look + (seen ? " on" : " off"));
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

  // Poe h logo acima de low, e so h: mover o jogo leva junto o launcher e as janelas dele, e um guia aberto ia para tras.
  // Quem fica atras de uma janela sempre visivel (8) viraria uma: nesse caso, vai para o topo das normais.
  static void Above(IntPtr h, IntPtr low) {
    if (!IsWindowVisible(h)) return;
    IntPtr p = low;
    for (int i = 0; i < 50 && (p = GetWindow(p, 3)) != IntPtr.Zero; i++) if (p == h) return;
    p = GetWindow(low, 3);
    SetWindowPos(h, (GetLong(p, -20).ToInt64() & 8) != 0 ? IntPtr.Zero : p, 0, 0, 0, 0, 0x4213);
  }

  // O palco do jogo tem 960x550 e fica centralizado. O botao vai no vao do retrato do
  // personagem, na altura da caveira do outro lado. O tamanho, 21, e o mesmo de main.js.
  static void PlaceButton(IntPtr button, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0), size = 21 * s;
    double x = g.L + (g.R - 960 * s) / 2 + Buttons[0, 0] * s, y = g.T + (g.B - 550 * s) / 2 + Buttons[0, 1] * s;
    SetWindowPos(button, IntPtr.Zero, (int)Math.Round(x - size / 2), (int)Math.Round(y - size / 2), 0, 0, 0x4015);
  }

  // A moldura comeca no canto de cima do palco, a esquerda. O tamanho vem de main.js.
  static void PlaceFrame(IntPtr h, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0);
    SetWindowPos(h, IntPtr.Zero, (int)Math.Round(g.L + (g.R - 960 * s) / 2), (int)Math.Round(g.T + (g.B - 550 * s) / 2), 0, 0, 0x4015);
  }

  // Os botoes da tela de login, no canto de baixo, a direita. Medem 190x64 com o nome em cima, como ENTRY em main.js.
  static void PlaceConfig(IntPtr config, Rect g) {
    double s = Math.Min(g.R / 960.0, g.B / 550.0);
    double x = g.L + (g.R + 960 * s) / 2 - 204 * s, y = g.T + (g.B + 550 * s) / 2 - 78 * s;
    SetWindowPos(config, IntPtr.Zero, (int)Math.Round(x), (int)Math.Round(y), 0, 0, 0x4015);
  }

  static IntPtr button, config, scene; static IntPtr[] panels = new IntPtr[0]; // menus dos plugins sobre o jogo; main.js cuida do lugar e do tamanho
  static IntPtr Owner(IntPtr h) { return GetWindow(h, 4); }

  // Tudo que fica sobre o jogo tem a janela dele como dona: o Windows nunca poe a dona na frente. Com o launcher como
  // dono, o jogo passava na frente por um quadro a cada troca de janela, e tudo piscava. Sem o jogo, volta ao launcher.
  static void Own(IntPtr h, IntPtr low) {
    if (h == IntPtr.Zero) return;
    if (Owner(h) != low) SetLong(h, -8, low);
    Above(h, low);
  }
  static void OwnAll(IntPtr low) { foreach (var h in new[] { scene, frame, button, config, drop, skills, cover }) Own(h, low); foreach (var h in panels) Own(h, low); }

  // Em tela cheia, o Chromium encolhe a janela em 1 pixel quando ela perde o foco, para a
  // barra de tarefas aparecer. Aqui o foco costuma estar no jogo ou nos plugins: desfaz.
  static void KeepFull(IntPtr parent) {
    Rect r; GetWindowRect(parent, out r);
    var m = new Monitor(); m.Size = Marshal.SizeOf(m); GetMonitorInfoW(MonitorFromWindow(parent, 2), ref m);
    if (r.L == m.All.L && r.T == m.All.T && r.R == m.All.R && r.B == m.All.B - 1)
      SetWindowPos(parent, IntPtr.Zero, r.L, r.T, r.R - r.L, r.B - r.T + 1, 0x4014);
  }

  // O botao Full Screen do jogo estica ou encolhe so a janela dele, que se solta da nossa. Se ela ficar uns quadros
  // fora do lugar, avisa o launcher para entrar ou sair da tela cheia junto, e o encaixe se refaz. Enquanto o motor
  // se acha em tela cheia, ele nao aceita outro tamanho: so sai pelo botao ou pelo Alt+Enter dele, e poe a borda.
  static int loose; static bool gameFull;
  static void Full(bool on) { gameFull = on; Say(on ? "full on" : "full off"); }
  static bool Loose(IntPtr parent, IntPtr game, Rect now) {
    Rect r; GetWindowRect(game, out r); int w = r.R - r.L, h = r.B - r.T;
    if (Math.Abs(w - now.R) < 9 && Math.Abs(h - now.B) < 9) { loose = 0; return false; }
    if (++loose < 12) return false;
    loose = 0;
    var m = new Monitor(); m.Size = Marshal.SizeOf(m); GetMonitorInfoW(MonitorFromWindow(parent, 2), ref m);
    if (w >= m.All.R - m.All.L && h >= m.All.B - m.All.T) Full(true); else if (gameFull) Full(false);
    return true;
  }

  public static void Run(long parentValue) {
    SetThreadDpiAwarenessContext((IntPtr)(-4));
    var parent = (IntPtr)parentValue;
    var lines = new ConcurrentQueue<string>(); bool open = true;
    var reader = new Thread(() => { string s; while ((s = Console.In.ReadLine()) != null) lines.Enqueue(s); open = false; });
    reader.IsBackground = true; reader.Start();
    Say("ready");
    uint pid = 0; IntPtr game = IntPtr.Zero; Rect last = new Rect(); bool wantFocus = false, active = false, away = false;
    while (open && IsWindow(parent)) {
      string line;
      while (lines.TryDequeue(out line)) {
        var part = line.Split(' ');
        if (part[0] == "game") { pid = uint.Parse(part[1]); game = IntPtr.Zero; }
        else if (part[0] == "button") { button = (IntPtr)long.Parse(part[1]); last = new Rect(); }
        else if (part[0] == "focus") wantFocus = true;
        else if (part[0] == "cover") { Own(cover, parent); cover = (IntPtr)long.Parse(part[1]); } // so a que esta aberta fica presa ao jogo
        else if (part[0] == "config") { config = (IntPtr)long.Parse(part[1]); last = new Rect(); }
        else if (part[0] == "scene") { scene = (IntPtr)long.Parse(part[1]); last = new Rect(); }
        else if (part[0] == "frame") {
          var next = (IntPtr)long.Parse(part[1]); if (next == frame) continue;
          if (next != IntPtr.Zero) SetWindowRgn(next, IntPtr.Zero, true);
          frame = next; frameOn = false; bag = false; menu = false; edgeOn = false; edgeX = None; menuOn = false; nextX = None; skipNext = false; openX = None; menuWas = false; lostAt = 0; cut = ""; want = early = tip = told = ""; tipFirm = false; last = new Rect();
        }
        else if (part[0] == "look") { look = part[1]; seen = false; seenRun = 0; }
        else if (part[0] == "skills") { skills = (IntPtr)long.Parse(part[1]); skillX = 0; }
        else if (part[0] == "tap") skillTap = true;
        else if (part[0] == "panel") { Array.Resize(ref panels, panels.Length + 1); panels[panels.Length - 1] = (IntPtr)long.Parse(part[1]); }
        else if (part[0] == "drops") { drop = (IntPtr)long.Parse(part[1]); if (drop == IntPtr.Zero) DropState(false, false); }
      }
      // Avisa quando o jogo ou o launcher vai para a frente ou deixa de estar.
      IntPtr front = GetForegroundWindow();
      bool ours = front != IntPtr.Zero && (front == parent || front == game);
      if (ours != active) { active = ours; Say(active ? "active" : "inactive"); }
      if (game != IntPtr.Zero && !IsWindow(game)) { game = IntPtr.Zero; pid = 0; away = false; OwnAll(parent); if (gameFull) Full(false); }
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
          last = new Rect(); Say("embedded"); if (gameFull) Full(false);
        }
        if (ours || Owner(front) == game) KeepFull(parent);
        Rect c; Pos o = new Pos(); GetClientRect(parent, out c); ClientToScreen(parent, ref o);
        Rect now = new Rect { L = o.X, T = o.Y, R = c.R, B = c.B };
        if (!IsIconic(parent) && now.R > 0 && now.B > 0 && !now.Equals(last)) {
          SetWindowPos(game, IntPtr.Zero, now.L, now.T, now.R, now.B, 0x4014); last = now;
          if (button != IntPtr.Zero) PlaceButton(button, now);
          if (config != IntPtr.Zero) PlaceConfig(config, now);
          if (frame != IntPtr.Zero) PlaceFrame(frame, now); if (scene != IntPtr.Zero) PlaceFrame(scene, now);
        } else if (!IsIconic(parent) && IsWindowVisible(game) && Loose(parent, game, now)) last = new Rect();
        if (pinMoved) { pinMoved = false; if (button != IntPtr.Zero) PlaceButton(button, now); }
        if (IsWindowVisible(frame)) Above(button, frame); // o botao do launcher fica sempre por cima da moldura
        OwnAll(game);
        if (IsWindowVisible(scene)) { Above(config, scene); Above(cover, scene); } // o fundo do login fica por baixo de tudo que e nosso
        // Minimizar so esconde o jogo, que e do launcher, e nao o que e do jogo.
        if (IsIconic(parent) != away) { away = !away; ShowOwnedPopups(game, !away); foreach (var h in panels) ShowOwnedPopups(h, !away); }
        if (now.R > 0 && now.B > 0 && !IsIconic(parent)) {
          try {
            dropFast = false;
            if (drop != IntPtr.Zero) Drops(game, now);
            if (look != "" && (ours || Owner(front) == game)) Look(now); // tambem com a janela de plugins na frente
            FrameState();
            if (skills != IntPtr.Zero) Skills(game, now, ours && look == "jogo" && seen);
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

// O código vai em duas variáveis de ambiente, porque o Windows recusa uma com mais de 32767 letras. Vai sem os
// comentários, os recuos e os espaços em volta de sinais, menos dentro de aspas.
const tight = (line) => line.replace(/"[^"]*"|'[^']*'|\s*([,;{}()=<>*+/?:]|!=|&&|\|\|)\s*/g, (all, sign) => sign || all);
const COMMAND = SCRIPT.split(/\r?\n/).map((line) => line.replace(/\s\/\/ .*$/, '').trim()).filter((line) => line && !line.startsWith('//')).map(tight).join('\n');

const HALF = 30000;
const LOADER = '. ([ScriptBlock]::Create($env:AQW_CODE1 + $env:AQW_CODE2))';

const handleNumber = (handle) => String(handle.length === 8 ? handle.readBigInt64LE() : handle.readInt32LE());

/**
 * Devolve { game(pid), button(handle), config(handle), cover(handle), drops(handle), skills(handle), tap(), panel(handle), frame(handle), look(tela), focus() }. Só funciona no Windows. Chame game()
 * com o jogo já rodando: se a janela mudar antes disso, o motor trava.
 */
function createEmbedder(handle, { onEmbedded, onActive, onFull, onDrop, onView, onBag, onCut, onTip, onProblem }) {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-InputFormat', 'None', '-Command', LOADER], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, AQW_WINDOW: handleNumber(handle), AQW_CODE1: COMMAND.slice(0, HALF), AQW_CODE2: COMMAND.slice(HALF) },
  });
  let errors = '';
  let closing = false;
  child.stderr.on('data', (data) => { errors = (errors + data).slice(-2000); });
  child.stdin.on('error', () => { /* o processo saiu; o evento exit avisa */ });
  child.once('error', (error) => onProblem(error.message));
  child.once('exit', (code) => { if (!closing) onProblem(errors || `código ${code}`); });
  readline.createInterface({ input: child.stdout }).on('line', (line) => { 
    if (line === 'embedded') onEmbedded();
    else if (line.startsWith('full ')) onFull(line === 'full on');
    else if (line.startsWith('drop ')) onDrop(line.slice(5));
    else if (line.startsWith('bag ')) onBag(line === 'bag on');
    else if (line.startsWith('cut')) onCut(line.slice(4));
    else if (line.startsWith('tip ')) onTip(line === 'tip on');
    else if (line.startsWith('view ')) onView(line.split(' ')[1], line.endsWith(' on'));
    else if (line === 'active' || line === 'inactive') onActive(line === 'active');
  });
  const send = (line) => { if (child.stdin.writable) child.stdin.write(`${line}\n`); };
  return {
    game: (pid) => send(`game ${pid}`),
    button: (window) => send(`button ${handleNumber(window)}`),
    drops: (window) => send(`drops ${window ? handleNumber(window) : 0}`), // ícone na lista de drops; null desliga
    skills: (window) => send(`skills ${window ? handleNumber(window) : 0}`), // camada sobre a barra de skills; null tira
    tap: () => send('tap'), // o jogador soltou o mouse nessa camada
    frame: (window) => send(`frame ${window ? handleNumber(window) : 0}`), // moldura da placa do personagem; null tira
    cover: (window) => send(`cover ${window ? handleNumber(window) : 0}`), // janela de plugins, que pode ficar em cima da placa
    panel: (window) => send(`panel ${handleNumber(window)}`), // mais um menu de plugin sobre o jogo
    config: (window) => send(`config ${handleNumber(window)}`),
    scene: (window) => send(`scene ${window ? handleNumber(window) : 0}`), // o fundo do login se mexendo; null tira
    look: (view) => send(`look ${view}`), // 'jogo' ou 'login': avisa em onView quando essa tela aparece ou some
    focus: () => send('focus'),
    close: () => { closing = true; child.stdin.end(); },
  };
}

module.exports = { COMMAND, HALF, createEmbedder };
