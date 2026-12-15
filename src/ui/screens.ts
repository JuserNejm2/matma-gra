// Screens: welcome, map, level sheet, wall, forge, parent panel.

import { LEVELS, MASTER_CODE_SHA256, MISTRZ, modeText, ORES, PARENT_CODE_SHA256, SKINS, SOON, TIERS, unlockHint, WORLDS, type OreId, type WorldId } from '../config';
import { CHANGELOG } from '../changelog';
import { divId, factLabel, factsForLevel, mulId, range } from '../facts';
import { setMuted, unlockAudio } from '../game/audio';
import {
  addDays, canCraft, craft, currentStreak, dayKey, dayPassed, dayStat, dueReviews, factLevel, levelKnown, levelState,
  levelUnlocked, median, newSave, reviewDue, stat, tiersFor, tierUnlocked, weakest, worldUnlocked, type Save,
} from '../progress';
import { centralAvailable, flush, sendTest } from '../remote';
import { exportJson, migrate, persist } from '../storage';
import { cubeHtml, esc, on } from './dom';
import { APP_VERSION } from '../telemetry';
import { startRun } from './run';

let root: HTMLElement;
let save: Save;
let world: WorldId = 'mul';

export function mount(el: HTMLElement, s: Save): void {
  root = el;
  save = s;
  setMuted(save.settings.muted);
  if (!save.nick) welcome();
  else home();
}

// ---------- welcome ----------

function welcome(): void {
  root.innerHTML = `
    <div class="screen center welcome">
      <div class="logo">${cubeHtml('#22d3ee', '#0e7490', '#22d3ee', 72)}</div>
      <h1>Tabliczkowy Bieg</h1>
      <p class="lead">Kostka biegnie w rytm muzyki. Każda przeszkoda to działanie — odpowiedz, zanim w nią wjedziesz!</p>
      <label class="field">Jak mam Cię nazywać?<input data-ref="nick" maxlength="16" autocomplete="off" placeholder="Twój nick (bez nazwiska)"></label>
      <button class="big-btn" data-act="start">Gramy!</button>
      <p class="hint privacy">${SHARE_NOTICE} Można to wyłączyć w ⚙️ Ustawieniach.</p>
    </div>`;
  const input = root.querySelector<HTMLInputElement>('[data-ref=nick]')!;
  const go = () => {
    const nick = input.value.trim();
    if (!nick) return input.focus();
    unlockAudio();
    save.nick = nick;
    persist(save);
    home();
  };
  root.querySelector('[data-act=start]')!.addEventListener('click', go);
  input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
}

// ---------- home / map ----------

function home(): void {
  const day = dayKey();
  const worldDef = WORLDS.find((w) => w.id === world)!;
  const worldOpen = worldUnlocked(save, world);
  const skin = SKINS.find((s) => s.id === save.skin) ?? SKINS[0];
  const streak = currentStreak(save, day);
  const due = dueReviews(save, day);
  const passedToday = dayPassed(save, day);
  const d = dayStat(save, day);
  const totalOre = Object.values(save.ores).reduce((a, b) => a + (b ?? 0), 0);
  const levels = LEVELS.filter((l) => l.world === world);

  const dayText = passedToday
    ? '🔥 Dzień zaliczony! Możesz grać dalej dla bloków i rekordów.'
    : [
        d.known ? '✓ bieg Mistrz zaliczony' : '• zalicz dziś jeden bieg na stopniu <b>Mistrz</b>',
        due.length ? `• powtórki: <b>${due.map((id) => LEVELS.find((l) => l.id === id)!.title).join(', ')}</b>` : '',
      ].filter(Boolean).join('<br>');

  root.innerHTML = `
    <div class="screen home">
      <header class="top">
        <div class="me">${cubeHtml(skin.fill, skin.inner, skin.glow, 30)}<b>${esc(save.nick)}</b>${save.settings.testMode ? '<span class="chip test">🧪 TEST</span>' : ''}</div>
        <div class="stats">
          <span class="chip" title="Seria dni">🔥 ${streak}</span>
          <span class="chip" title="Bloki">🧱 ${totalOre}</span>
          <button class="icon-btn" data-act="mute" aria-label="Dźwięk">${save.settings.muted ? '🔇' : '🔊'}</button>
          <button class="icon-btn" data-act="settings" aria-label="Ustawienia">⚙️</button>
        </div>
      </header>
      <section class="day ${passedToday ? 'done' : ''}">
        <div class="day-title">Zadanie dnia</div>
        <div>${dayText}</div>
      </section>
      <nav class="tabs worlds">
        ${WORLDS.map((w) => {
          const open = worldUnlocked(save, w.id as WorldId);
          return `<button class="tab ${w.id === world ? 'active' : ''} ${open ? '' : 'locked'}" data-world="${w.id}">${open ? '' : '🔒 '}${w.name}</button>`;
        }).join('')}
      </nav>
      ${worldOpen ? '' : `<div class="note lock-note">🔒 <b>${worldDef.name}</b> — żeby otworzyć: ${unlockHint(worldDef)}.</div>`}
      <div class="path ${worldOpen ? '' : 'dimmed'}">
        ${levels.map((l, i) => levelNode(l.id, i)).join('')}
      </div>
      <div class="soon" ${SOON.length ? '' : 'hidden'}>
        <div class="soon-title">Następne światy</div>
        ${SOON.map((n) => `<span class="chip dim">🔒 ${n}</span>`).join('')}
      </div>
      <footer class="bottom">
        <button class="nav-btn" data-act="wall">🧱<span>Ściana</span></button>
        <button class="nav-btn" data-act="forge">⚒️<span>Kuźnia</span></button>
        <button class="nav-btn" data-act="rules">❓<span>Zasady</span></button>
        <button class="nav-btn" data-act="parent">👤<span>Rodzic</span></button>
      </footer>
    </div>`;

  on(root, '[data-world]', (el) => {
    world = el.dataset.world as WorldId;
    home();
  });
  on(root, '[data-level]', (el) => levelSheet(el.dataset.level!));
  on(root, '[data-act=mute]', () => {
    save.settings.muted = !save.settings.muted;
    setMuted(save.settings.muted);
    persist(save);
    home();
  });
  on(root, '[data-act=wall]', () => wall());
  on(root, '[data-act=forge]', () => forge());
  on(root, '[data-act=parent]', () => parentGate());
  on(root, '[data-act=rules]', () => rules());
  on(root, '[data-act=settings]', () => settings());
  root.querySelector('.tab.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function levelNode(id: string, i: number): string {
  const l = LEVELS.find((x) => x.id === id)!;
  const open = levelUnlocked(save, id);
  const s = levelState(save, id);
  const known = levelKnown(save, id);
  const due = reviewDue(save, id, dayKey());
  const tiers = tiersFor(l);
  const pips = tiers.map((t) => `<i class="${s.passed >= t ? 'on' : ''}" style="--c:${TIERS[t].color}"></i>`).join('');
  const side = i % 2 === 0 ? 'left' : 'right';
  return `
    <button class="node ${side} ${open ? '' : 'locked'} ${known ? 'known' : ''} ${l.demon ? 'boss' : ''}" data-level="${id}" ${open ? '' : 'disabled'}
      style="--ore:${ORES[l.ore].color}">
      <span class="node-title">${open ? '' : '🔒 '}${esc(l.title)}</span>
      <span class="pips">${pips}</span>
      ${known ? '<span class="badge">👑</span>' : ''}
      ${due ? '<span class="badge due">🔁</span>' : ''}
      ${s.refresh ? '<span class="badge due">!</span>' : ''}
    </button>`;
}

// ---------- level sheet ----------

function levelSheet(id: string): void {
  const l = LEVELS.find((x) => x.id === id)!;
  const s = levelState(save, id);
  const tiers = tiersFor(l);
  const due = reviewDue(save, id, dayKey());
  let selected = due || s.refresh
    ? MISTRZ
    : tiers.find((t) => tierUnlocked(save, id, t) && s.passed < t) ?? Math.max(...tiers.filter((t) => tierUnlocked(save, id, t)));
  let variant = save.settings.normalVariant || 'b';

  const render = () => {
    const sheet = document.createElement('div');
    sheet.className = 'sheet-wrap';
    sheet.innerHTML = `
      <div class="sheet" style="--ore:${ORES[l.ore].color}">
        <div class="sheet-head">
          <div><div class="sheet-title">${esc(l.title)}</div><div class="hint">${factsForLevel(l).length} pytań · ruda: ${ORES[l.ore].name}</div></div>
          <button class="icon-btn" data-act="close">✕</button>
        </div>
        ${due ? '<div class="note">🔁 Czas na powtórkę: zalicz Mistrza, żeby to zostało w głowie.</div>' : ''}
        ${s.refresh ? '<div class="note">! Powtórka nie wyszła — zalicz Mistrza jeszcze raz.</div>' : ''}
        <div class="tiers">
          ${tiers.map((t) => {
            const T = TIERS[t];
            const open = tierUnlocked(save, id, t);
            const best = Math.round((s.best[t] ?? 0) * 100);
            const mode = l.mode === 'yesno' ? 'tak / nie' : l.mode === 'factor' ? 'rozkład' : modeText(T.mode);
            const bonus = l.timeBonusMs ?? 0;
            const status = `<span class="tier-best">${s.passed >= t ? '✓' : best ? `${best}%` : ''}</span>`;
            if (T.variants && !l.mode) {
              // Two ways to pass this tier: the child picks one.
              return `
              <div class="tier variants ${t === selected ? 'sel' : ''} ${open ? '' : 'locked'}" style="--c:${T.color}">
                <span class="tier-name">${open ? '' : '🔒 '}${T.name} — wybierz ścieżkę</span>
                <span class="variant-row">${T.variants.map((v) => `
                  <button class="variant ${t === selected && v.id === variant ? 'on' : ''}" data-tier="${t}" data-variant="${v.id}" ${open ? '' : 'disabled'}>
                    <b>${v.label}</b> ${modeText(v.mode)} · ${(v.timeMs + bonus) / 1000} s
                  </button>`).join('')}</span>
                <span class="tier-rule">${T.runLength} z rzędu, każda ścieżka zalicza stopień</span>
                ${status}
              </div>`;
            }
            return `
              <button class="tier ${t === selected ? 'sel' : ''} ${open ? '' : 'locked'}" data-tier="${t}" ${open ? '' : 'disabled'} style="--c:${T.color}">
                <span class="tier-name">${open ? '' : '🔒 '}${T.name}${T.known ? ' 👑' : ''}</span>
                <span class="tier-rule">${mode} · ${(T.timeMs + bonus) / 1000} s · ${T.runLength} z rzędu</span>
                ${status}
              </button>`;
          }).join('')}
        </div>
        <div class="row">
          <button class="big-btn" data-act="play">Graj</button>
          <button class="big-btn ghost" data-act="practice">Trening</button>
        </div>
      </div>`;
    document.querySelector('.sheet-wrap')?.remove();
    document.body.appendChild(sheet);
    const close = () => sheet.remove();
    sheet.addEventListener('click', (e) => e.target === sheet && close());
    on(sheet, '[data-act=close]', close);
    on(sheet, '[data-tier]', (el) => {
      selected = Number(el.dataset.tier);
      if (el.dataset.variant) {
        variant = el.dataset.variant;
        save.settings.normalVariant = variant;
        persist(save);
      }
      render();
    });
    const play = (practice: boolean) => {
      close();
      unlockAudio();
      run(id, selected, practice, variant);
    };
    on(sheet, '[data-act=play]', () => play(false));
    on(sheet, '[data-act=practice]', () => play(true));
  };
  render();
}

function run(levelId: string, tier: number, practice: boolean, variant?: string): void {
  const level = LEVELS.find((l) => l.id === levelId)!;
  const v = variant ?? save.settings.normalVariant;
  startRun(root, {
    save, level, tier, practice, variant: v,
    onExit: () => home(),
    onNextTier: (t) => run(levelId, t, false, v),
  });
}

// ---------- the wall (mastery map) ----------

const WALL_COLORS = ['#1e1b3a', '#b91c1c', '#ca8a04', '#16a34a', '#22d3ee'];
const WALL_NAMES = ['jeszcze nie było', 'są pomyłki', 'dobrze', 'dobrze i szybko', 'na pamięć'];

type WallKind = 'mul' | 'div';

function wallIds(kind: WallKind, n: number): string[] {
  return range(1, n).flatMap((a) => range(1, n).map((b) => (kind === 'mul' ? mulId(a, b) : divId(a * b, a))));
}

function wallGrid(kind: WallKind, n: number): string {
  const head = `<div class="wcell head">${kind === 'mul' ? '×' : ':'}</div>${range(1, n).map((b) => `<div class="wcell head">${b}</div>`).join('')}`;
  const rows = range(1, n).map((a) => {
    const cells = range(1, n).map((b) => {
      // Multiplication: row a, column b. Division: row = divisor a, column = quotient b, so (a·b) : a = b.
      const id = kind === 'mul' ? mulId(a, b) : divId(a * b, a);
      const lv = factLevel(save, id);
      return `<button class="wcell l${lv}" data-fact="${id}" style="--c:${WALL_COLORS[lv]}">${lv ? a * b : ''}</button>`;
    }).join('');
    return `<div class="wcell head">${a}</div>${cells}`;
  }).join('');
  return `<div class="wall-grid ${n > 10 ? 'big' : ''}" style="--n:${n + 1}">${head}${rows}</div>`;
}

function wallLegend(): string {
  return `<div class="legend">${WALL_NAMES.map((name, i) => `<span><i style="background:${WALL_COLORS[i]}"></i>${name}</span>`).join('')}</div>`;
}

function factInfo(id: string): string {
  const s = stat(save, id);
  if (!s.seen) return `${factLabel(id)} — jeszcze nie było`;
  const med = median(s.last.filter((a) => a.ok).map((a) => a.ms));
  return `${factLabel(id)} · odpowiedzi: ${s.seen}, dobrze: ${s.correct}${med ? ` · zwykle ${(med / 1000).toFixed(1)} s` : ''}`;
}

function wall(kind: WallKind = 'mul', back: () => void = home, n = 10): void {
  // Counted per cell of the wall (7×8 and 8×7 are two cells), as the child sees it.
  const cells = wallIds(kind, n);
  const count = cells.filter((id) => factLevel(save, id) === 4).length;
  const tab = (k: WallKind, size: number, label: string) =>
    `<button class="tab ${kind === k && n === size ? 'active' : ''}" data-kind="${k}" data-n="${size}">${label}</button>`;
  root.innerHTML = `
    <div class="screen">
      <header class="top"><button class="icon-btn" data-act="back">←</button><h2>Twoja ściana</h2><span></span></header>
      <p class="hint center">Każde działanie umiane na pamięć to świecący blok. Zbuduj całą ścianę!</p>
      <nav class="tabs">${tab('mul', 10, '× do 10')}${tab('div', 10, ': do 10')}${tab('mul', 15, '× do 15')}${tab('div', 15, ': do 15')}</nav>
      <div class="wall-count">${count} / ${cells.length} na pamięć</div>
      ${wallGrid(kind, n)}
      <div class="fact-info hint center" data-ref="info">Dotknij bloku, żeby zobaczyć szczegóły.</div>
      ${wallLegend()}
    </div>`;
  on(root, '[data-act=back]', back);
  on(root, '[data-kind]', (el) => wall(el.dataset.kind as WallKind, back, Number(el.dataset.n)));
  on(root, '[data-fact]', (el) => {
    root.querySelector('[data-ref=info]')!.textContent = factInfo(el.dataset.fact!);
  });
}

// ---------- sending to the author (D11) ----------

const SHARE_NOTICE = 'Gra wysyła autorowi nick, losowy numer urządzenia, wyniki biegów i dane techniczne (wersja, typ telefonu i przeglądarki, ekran, błędy), żeby ją naprawiać i ulepszać. Bez imienia, nazwiska i lokalizacji.';

function shareControl(): string {
  if (!centralAvailable()) return '<p class="hint">Wysyłanie do autora nie jest włączone w tej wersji gry.</p>';
  return `
    <p class="hint">${SHARE_NOTICE} Numer tego urządzenia: <b>${esc(save.device)}</b> — podaj go autorowi, jeśli chcesz usunąć wysłane dane.</p>
    <label class="consent"><input type="checkbox" data-ref="share" ${save.settings.shareWithAuthor ? 'checked' : ''}> Wysyłaj dane do autora gry</label>
    <p class="hint" data-ref="smsg">${shareStatus()}</p>`;
}

function shareStatus(): string {
  return save.settings.shareWithAuthor ? 'Wysyłanie włączone.' : 'Wysyłanie wyłączone: wszystko zostaje na tym telefonie.';
}

function bindShareControl(): void {
  root.querySelector<HTMLInputElement>('[data-ref=share]')?.addEventListener('change', (e) => {
    save.settings.shareWithAuthor = (e.target as HTMLInputElement).checked;
    save.settings.shareDecided = true;
    if (!save.settings.shareWithAuthor) save.centralQueue = [];
    persist(save);
    root.querySelector('[data-ref=smsg]')!.textContent = shareStatus();
  });
}

// ---------- settings (no code needed) ----------

function settings(): void {
  root.innerHTML = `
    <div class="screen parent">
      <header class="top"><button class="icon-btn" data-act="back">←</button><h2>Ustawienia</h2><span></span></header>
      <section class="card">
        <h3>Dźwięk</h3>
        <label class="consent"><input type="checkbox" data-ref="sound" ${save.settings.muted ? '' : 'checked'}> Muzyka i efekty</label>
        <p class="hint">Na iPhonie z iOS starszym niż 17 dźwięk gra tylko przy wyłączonym trybie cichym.</p>
      </section>
      ${testModeControl()}
      <section class="card">
        <h3>Wysyłanie do autora gry</h3>
        ${shareControl()}
      </section>
      <p class="hint center">Wersja ${APP_VERSION}</p>
    </div>`;
  on(root, '[data-act=back]', home);
  root.querySelector<HTMLInputElement>('[data-ref=sound]')!.addEventListener('change', (e) => {
    save.settings.muted = !(e.target as HTMLInputElement).checked;
    setMuted(save.settings.muted);
    persist(save);
  });
  bindShareControl();
  bindTestMode(settings);
}

/** Shown only while test mode is on (it is switched on by the master code). */
function testModeControl(): string {
  if (!save.settings.testMode) return '';
  return `
    <section class="card test-card">
      <h3>🧪 Tryb testowy</h3>
      <p class="hint">Wszystkie światy, poziomy i stopnie są otwarte. Postęp zapisuje się normalnie, a dane do autora mają dopisek „-test” przy wersji.</p>
      <button class="small-btn" data-act="testOff">Wyłącz tryb testowy</button>
    </section>`;
}

function bindTestMode(rerender: () => void): void {
  on(root, '[data-act=testOff]', () => {
    save.settings.testMode = false;
    persist(save);
    rerender();
  });
}

// ---------- rules and what's new ----------

function rules(): void {
  const tierRows = TIERS.map((t) => {
    if (t.variants) {
      return t.variants.map((v) => `<tr><td style="color:${t.color}"><b>${t.name} ${v.label}</b></td><td>${modeText(v.mode)}</td><td>${v.timeMs / 1000} s</td><td>${t.runLength}</td></tr>`).join('');
    }
    return `<tr><td style="color:${t.color}"><b>${t.name}</b></td><td>${modeText(t.mode)}</td><td>${t.timeMs / 1000} s</td><td>${t.runLength}</td></tr>`;
  }).join('');
  root.innerHTML = `
    <div class="screen rules">
      <header class="top"><button class="icon-btn" data-act="back">←</button><h2>Zasady</h2><span></span></header>

      <section class="card">
        <h3>🏃 Bieg</h3>
        <p>Kostka biegnie w rytm muzyki. Każda przeszkoda to jedno pytanie. Odpowiedz, zanim kostka w nią wjedzie — im bliżej przeszkoda, tym mniej czasu.</p>
        <p>Pomyłka albo za wolno = <b>rozbicie</b> i bieg od nowa. Po rozbiciu zobaczysz poprawną odpowiedź i ją przepiszesz — to pytanie wróci na początku następnego biegu.</p>
        <p><b>Trening</b> to bieg z punktami kontrolnymi co 5: po pomyłce wracasz do punktu, a nie na start. Daje mniej bloków i nie zalicza stopnia.</p>
      </section>

      <section class="card">
        <h3>⭐ Stopnie</h3>
        <p>Każdy poziom ma stopnie. Następny stopień otwiera się po zaliczeniu poprzedniego.</p>
        <table class="days"><tr><th>Stopień</th><th>Odpowiedź</th><th>Czas</th><th>Z rzędu</th></tr>${tierRows}</table>
        <p class="hint">Demon jest tylko na poziomach „cała…”. W trudniejszych światach jest więcej czasu na pytanie (widać to przy poziomie). W Podzielności i Pierwszych odpowiadasz TAK albo NIE, a w Rozkładzie stukasz kolejne dzielniki pierwsze.</p>
        <p><b>Normalny</b> ma dwie ścieżki — wybierasz jedną: <b>A</b> (3 odpowiedzi, 3 s) albo <b>B</b> (4 odpowiedzi, 4 s). Każda zalicza stopień.</p>
        <p>Zaliczony <b>Mistrz 👑</b> znaczy: ten poziom umiesz na pamięć.</p>
      </section>

      <section class="card">
        <h3>🗺️ Jak otwierają się poziomy i światy</h3>
        <p>Następny poziom w świecie otwiera się po zaliczeniu stopnia <b>Normalny</b>. Poziom „cała…” na końcu świata wymaga wszystkich wcześniejszych.</p>
        <ul class="list">${WORLDS.map((w) => `<li><b>${w.name}</b>: ${unlockHint(w)}${worldUnlocked(save, w.id as WorldId) ? ' ✓' : ''}</li>`).join('')}</ul>
      </section>

      <section class="card">
        <h3>🔥 Zadanie dnia i seria</h3>
        <p>Dzień jest zaliczony, gdy zdasz jeden bieg na stopniu <b>Mistrz</b> (albo Demon) i zrobisz wszystkie powtórki na dziś. Dni zaliczone pod rząd to seria 🔥.</p>
        <p><b>Powtórki 🔁</b>: poziom zaliczony na Mistrzu wraca po 1, 3, 7, 14 i 30 dniach, żeby nie wyleciał z głowy. Jeśli powtórka nie wyjdzie, zalicz Mistrza jeszcze raz — nic nie tracisz.</p>
      </section>

      <section class="card">
        <h3>🧱 Bloki i Kuźnia</h3>
        <p>Każdy zaliczony bieg daje bloki rudy — im wyższy stopień, tym więcej (Łatwy 5, Mistrz 45, Demon 125). Rozbicie też daje trochę.</p>
        <p>Każdy poziom ma swoją rudę: na przykład ×7 daje <b>diament</b>, ×8 <b>rubin</b>. W <b>Kuźni</b> wymieniasz rudę na skórki kostki. Najlepsze skórki wymagają rudy z trudnych poziomów — więc żeby je mieć, trzeba ćwiczyć właśnie te.</p>
      </section>

      <section class="card">
        <h3>🧱 Ściana</h3>
        <p>Ściana pokazuje każde działanie z tabliczki: czerwone — są pomyłki, żółte — dobrze, zielone — dobrze i szybko, <b>niebieskie świecące — na pamięć</b> (szybko w dwa różne dni). Cel: cała ściana niebieska.</p>
      </section>

      <section class="card">
        <h3>📤 Dane</h3>
        <p>${SHARE_NOTICE} Wysyłanie wyłączasz w ⚙️ Ustawieniach.</p>
      </section>

      <section class="card">
        <h3>🆕 Co nowego</h3>
        ${CHANGELOG.map((r) => `<div class="release"><b>Wersja ${r.version}</b> <small>${r.date}</small><ul class="list">${r.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}
      </section>
    </div>`;
  on(root, '[data-act=back]', home);
}

// ---------- forge (skins from ores) ----------

function forge(): void {
  root.innerHTML = `
    <div class="screen">
      <header class="top"><button class="icon-btn" data-act="back">←</button><h2>Kuźnia</h2><span></span></header>
      <p class="hint center">Bloki zdobywasz w biegach. Każdy poziom daje swoją rudę.</p>
      <div class="ores">
        ${(Object.keys(ORES) as OreId[]).map((o) => `
          <div class="ore"><span class="ore-block" style="--c:${ORES[o].color}"></span><b>${save.ores[o] ?? 0}</b><small>${ORES[o].name}</small></div>`).join('')}
      </div>
      <div class="skins">
        ${SKINS.map((s) => {
          const owned = save.skins.includes(s.id);
          const recipe = Object.entries(s.recipe).map(([o, n]) => `${n} ${ORES[o as OreId].name}`).join(' + ') || 'za darmo';
          return `
            <div class="skin ${save.skin === s.id ? 'sel' : ''}">
              ${cubeHtml(s.fill, s.inner, s.glow, 46)}
              <div class="skin-text"><b>${s.name}</b><small>${owned ? 'masz' : recipe}</small></div>
              ${owned
                ? `<button class="small-btn" data-pick="${s.id}" ${save.skin === s.id ? 'disabled' : ''}>${save.skin === s.id ? 'wybrana' : 'wybierz'}</button>`
                : `<button class="small-btn" data-craft="${s.id}" ${canCraft(save, s.id) ? '' : 'disabled'}>wykuj</button>`}
            </div>`;
        }).join('')}
      </div>
    </div>`;
  on(root, '[data-act=back]', home);
  on(root, '[data-pick]', (el) => {
    save.skin = el.dataset.pick!;
    persist(save);
    forge();
  });
  on(root, '[data-craft]', (el) => {
    if (craft(save, el.dataset.craft!)) persist(save);
    forge();
  });
}

// ---------- parent panel ----------

/** sha256("matma-gra:" + code) as hex; needs a secure context (https or localhost). */
async function codeHash(code: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`matma-gra:${code}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function parentGate(): void {
  root.innerHTML = `
    <div class="screen center">
      <header class="top"><button class="icon-btn" data-act="back">←</button><h2>Panel rodzica</h2><span></span></header>
      <p class="lead">Podaj kod rodzica.</p>
      <input class="pin code" data-ref="pin" inputmode="numeric" maxlength="8" type="password" autocomplete="off">
      <button class="big-btn" data-act="ok">OK</button>
      <p class="hint" data-ref="msg">Kod rodzica daje autor gry.</p>
      <p class="hint privacy">${SHARE_NOTICE} Wysyłanie wyłączysz w ⚙️ Ustawieniach (bez kodu) albo w panelu rodzica.</p>
    </div>`;
  const input = root.querySelector<HTMLInputElement>('[data-ref=pin]')!;
  const msg = root.querySelector<HTMLElement>('[data-ref=msg]')!;
  input.focus();
  const ok = async () => {
    const v = input.value.trim();
    if (!/^\d{6,8}$/.test(v)) {
      msg.textContent = 'Kod ma 6 cyfr.';
      return;
    }
    const hash = await codeHash(v);
    if (hash === MASTER_CODE_SHA256) {
      save.settings.testMode = true;
      persist(save);
      parent();
    } else if (hash === PARENT_CODE_SHA256) parent();
    else {
      msg.textContent = 'Zły kod.';
      input.value = '';
    }
  };
  on(root, '[data-act=ok]', () => void ok());
  input.addEventListener('keydown', (e) => e.key === 'Enter' && void ok());
  on(root, '[data-act=back]', home);
}

function parent(): void {
  const today = dayKey();
  const days = range(0, 13).map((i) => addDays(today, -i));
  const weak = weakest(save, 10);
  const known = LEVELS.filter((l) => levelKnown(save, l.id)).map((l) => l.title);
  root.innerHTML = `
    <div class="screen parent">
      <header class="top"><button class="icon-btn" data-act="back">←</button><h2>Panel rodzica</h2><span></span></header>

      <section class="card">
        <h3>Ostatnie 14 dni</h3>
        <table class="days">
          <tr><th>Dzień</th><th>Minuty</th><th>Biegi</th><th>Zaliczone</th><th>Dzień</th></tr>
          ${days.map((d) => {
            const s = dayStat(save, d);
            return `<tr class="${s.runs ? '' : 'dim'}"><td>${d.slice(5)}</td><td>${Math.round(s.ms / 60000)}</td><td>${s.runs}</td><td>${s.passedRuns}</td><td>${s.known && dueReviewsDone(d) ? '✓' : ''}</td></tr>`;
          }).join('')}
        </table>
        <p class="hint">Seria: ${currentStreak(save, today)} dni. Poziomy na pamięć: ${known.length ? esc(known.join(', ')) : 'jeszcze żaden'}.</p>
      </section>

      <section class="card">
        <h3>Najsłabsze działania</h3>
        ${weak.length ? `<ol class="weak">${weak.map((w) => `<li>${esc(factLabel(w.id))} <small>pomyłki: ${w.errors}${w.medianMs ? ` · zwykle ${(w.medianMs / 1000).toFixed(1)} s` : ''}</small></li>`).join('')}</ol>` : '<p class="hint">Na razie brak.</p>'}
        <button class="small-btn" data-act="wall">Pokaż ściany ×  i  :</button>
      </section>

      ${testModeControl()}
      <section class="card">
        <h3>Wysyłanie do autora gry</h3>
        ${shareControl()}
      </section>

      <section class="card">
        <h3>Wyniki do własnego arkusza (opcjonalnie)</h3>
        <p class="hint">Adres skryptu Apps Script (instrukcja w README repozytorium). Zapisany tylko na tym urządzeniu.</p>
        <label class="field">URL<input data-ref="url" value="${esc(save.settings.remoteUrl)}" placeholder="https://script.google.com/macros/s/…/exec"></label>
        <label class="field">Token<input data-ref="token" value="${esc(save.settings.remoteToken)}" autocomplete="off"></label>
        <div class="row"><button class="small-btn" data-act="saveRemote">Zapisz</button><button class="small-btn" data-act="test">Wyślij test</button></div>
        <p class="hint" data-ref="rmsg">W kolejce do wysłania: ${save.queue.length}</p>
      </section>

      <section class="card">
        <h3>Kopia i ustawienia</h3>
        <div class="row">
          <button class="small-btn" data-act="export">Eksport JSON</button>
          <label class="small-btn file">Import JSON<input type="file" accept="application/json" data-ref="import" hidden></label>
        </div>
        <label class="field">Nick gracza<input data-ref="nick" value="${esc(save.nick)}" maxlength="16"></label>
        <div class="row"><button class="small-btn" data-act="saveNick">Zapisz nick</button><button class="small-btn danger" data-act="reset">Wyczyść postęp</button></div>
      </section>
    </div>`;

  const val = (ref: string) => root.querySelector<HTMLInputElement>(`[data-ref=${ref}]`)!.value.trim();
  const rmsg = root.querySelector<HTMLElement>('[data-ref=rmsg]')!;
  on(root, '[data-act=back]', home);
  on(root, '[data-act=wall]', () => wall('mul', parent));
  on(root, '[data-act=saveRemote]', () => {
    save.settings.remoteUrl = val('url');
    save.settings.remoteToken = val('token');
    persist(save);
    rmsg.textContent = 'Zapisane.';
    void flush(save, persist);
  });
  on(root, '[data-act=test]', async () => {
    save.settings.remoteUrl = val('url');
    save.settings.remoteToken = val('token');
    persist(save);
    rmsg.textContent = (await sendTest(save)) ? 'Wysłane — sprawdź, czy w arkuszu pojawił się wiersz TEST.' : 'Nie udało się wysłać (sprawdź adres i sieć).';
  });
  bindShareControl();
  bindTestMode(parent);
  on(root, '[data-act=export]', () => exportJson(save));
  root.querySelector<HTMLInputElement>('[data-ref=import]')!.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const data = migrate(JSON.parse(await file.text()));
      if (!confirm('Zastąpić obecny postęp zapisem z pliku?')) return;
      // Keep this device's settings (sheet URL, token, PIN) and its unsent rows.
      Object.assign(save, data, { settings: save.settings, queue: save.queue, centralQueue: save.centralQueue, device: save.device });
      persist(save);
      parent();
    } catch (err) {
      alert(`Nie udało się wczytać: ${(err as Error).message}`);
    }
  });
  on(root, '[data-act=saveNick]', () => {
    if (val('nick')) save.nick = val('nick');
    persist(save);
    parent();
  });
  on(root, '[data-act=reset]', () => {
    if (!confirm('Na pewno wyczyścić cały postęp? Tego nie da się cofnąć (chyba że masz eksport JSON).')) return;
    const keep = save.settings;
    Object.assign(save, newSave(), { settings: keep });
    persist(save);
    welcome();
  });
}

function dueReviewsDone(day: string): boolean {
  return day !== dayKey() || dayPassed(save, day);
}
