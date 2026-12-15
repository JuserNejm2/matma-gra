// "Co nowego" — shown on the rules page. Newest first. Keep CHANGELOG.md in step.

export interface Release { version: string; date: string; items: string[] }

export const CHANGELOG: Release[] = [
  {
    version: '0.6',
    date: '2026-12-15',
    items: [
      'Nowe światy: ×10 ×100 (także ułamki dziesiętne), Reszta (dzielenie z resztą), Zaokrąglanie, Ułamki (skracanie, rozszerzanie, całości, na dziesiętne), Ujemne (dodawanie i odejmowanie do 20), Kolejność działań.',
      'Klawiatura w grze ma przecinek i minus tam, gdzie są potrzebne.',
      'Nowe ⚙️ Ustawienia: dźwięk i wysyłanie danych do autora gry (domyślnie włączone, można wyłączyć).',
      'Gra wysyła autorowi także dane techniczne (wersja, typ telefonu, błędy) i szczegóły odpowiedzi, żeby lepiej stroić trudność.',
    ],
  },
  {
    version: '0.5',
    date: '2026-12-15',
    items: [
      'Panel rodzica otwiera stały kod rodzica (podaje go autor gry) zamiast PIN-u ustawianego na telefonie.',
      'Za zgodą rodzica wyniki trafiają do autora gry (nick, numer urządzenia, wynik biegu). Bez zgody zostają na telefonie.',
    ],
  },
  {
    version: '0.4',
    date: '2026-12-15',
    items: ['Stopień Normalny ma dwie ścieżki do wyboru: A — 3 odpowiedzi w 3 s, B — 4 odpowiedzi w 4 s. Każda zalicza stopień i otwiera dalsze poziomy.'],
  },
  {
    version: '0.3',
    date: '2026-12-15',
    items: [
      'Nowe światy: Potęgi (kwadraty do 20², sześciany do 10³), Podzielność (cechy przez 2, 3, 4, 5, 9, 10, 100), Pierwsze (liczby pierwsze do 100 i rozkład na czynniki), NWD i NWW.',
      'Strona „Zasady”: jak działa gra, jak otwierają się światy, po co są bloki.',
      'Zablokowany świat pokazuje, co trzeba zaliczyć, żeby go otworzyć.',
      'Dźwięk na iPhonie gra też w trybie cichym (iOS 17+) i wraca po powrocie do gry.',
    ],
  },
  {
    version: '0.2',
    date: '2026-12-15',
    items: [
      'Mnożenie i dzielenie do 15×15 (o sekundę więcej na pytanie), ściana 15×15.',
      '„Cała tabliczka” otwarta od początku.',
      'Poprawki: liczniki czasu po wyjściu z biegu, powtórki, wysyłanie wyników.',
    ],
  },
  {
    version: '0.1',
    date: '2026-12-15',
    items: ['Pierwsza wersja: tabliczka mnożenia i dzielenia do 100, stopnie od Łatwego do Demona, powtórki, ściana, kuźnia, panel rodzica.'],
  },
];
