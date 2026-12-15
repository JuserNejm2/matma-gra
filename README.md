# Tabliczkowy Bieg

Gra w przeglądarce do nauki tabliczki mnożenia i dzielenia do 100 na pamięć. Kostka biegnie w rytm muzyki, a każda przeszkoda to jedno działanie. Trzeba odpowiedzieć, zanim kostka w nią wjedzie.

Zasady oparte na podstawie programowej klasy 5 (Dz.U. 2024 poz. 996) i na badaniach o nauce faktów matematycznych (powtórki rozłożone w czasie, szybkie przypominanie ok. 3 s).

## Jak grać

- Każdy poziom ma kilka stopni trudności. Pierwszy jest odblokowany od razu, każdy kolejny po zaliczeniu poprzedniego.

| Stopień | Odpowiedź | Czas | Seria bez pomyłki |
|---|---|---|---|
| Łatwy | wybór z 3 | 5 s | 5 |
| Normalny A | wybór z 3 | 3 s | 10 |
| Normalny B | wybór z 4 | 4 s | 10 |
| Trudny | wpisywanie | 4 s | 10 |
| Mistrz 👑 | wpisywanie | 3 s | 15 |
| Demon | wpisywanie | 2,5 s | 25 (tylko poziomy „cała tabliczka”) |

- Normalny ma dwie ścieżki (A albo B); każda zalicza stopień.
- Następny poziom otwiera się po zaliczeniu stopnia Normalny.
- Zaliczony Mistrz oznacza, że poziom jest umiany na pamięć. Wraca potem jako powtórka po 1, 3, 7, 14 i 30 dniach.
- Dzień jest zaliczony po jednym biegu na stopniu Mistrz (albo wyższym), gdy nie zostały żadne zaległe powtórki. Zaliczone dni pod rząd tworzą serię 🔥.
- Po pomyłce gra pokazuje poprawny wynik. Trzeba go przepisać, a to działanie wraca na początku następnego biegu.
- Tryb Trening ma punkty kontrolne co 5 odpowiedzi.
- Bloki z biegów wymienia się w Kuźni na skórki kostki. Niczego zdobytego nie da się stracić.
- Wszystkie progi gry są w pliku `src/config.ts`.

## Panel rodzica

Przycisk 👤 Rodzic. Panel otwiera stały 6-cyfrowy **kod rodzica**, który podaje autor gry. W kodzie jest tylko jego skrót SHA-256 (`PARENT_CODE_SHA256` w `src/config.ts`), więc żeby zmienić kod, zmienia się skrót: `sha256("matma-gra:" + kod)`. Panel pokazuje:

- minuty i biegi z ostatnich 14 dni,
- najsłabsze działania,
- ściany × i : (zielone: dobrze i szybko; niebieskie: na pamięć, czyli szybko w 2 różne dni),
- eksport i import postępu (JSON).

## Wyniki w Arkuszu Google

Po każdym biegu gra wysyła jeden wiersz do Twojego arkusza. Bez sieci wiersze czekają w kolejce i wysyłają się, gdy sieć wróci.

1. Na **prywatnym** koncie Google utwórz nowy arkusz, np. „Tabliczkowy Bieg — wyniki”.
2. W arkuszu otwórz **Rozszerzenia → Apps Script**. Wklej zawartość pliku [apps-script/Code.gs](apps-script/Code.gs) i zapisz.
3. Wejdź w **Ustawienia projektu → Właściwości skryptu** i dodaj właściwość `TOKEN` z dowolnym długim hasłem (np. 20 losowych znaków).
4. Kliknij **Wdróż → Nowe wdrożenie → Aplikacja internetowa**. Ustaw „Wykonaj jako: Ja” i „Kto ma dostęp: Każdy”, potem zatwierdź uprawnienia.
5. Skopiuj adres URL kończący się na `/exec`.
6. Na telefonie syna otwórz grę, wejdź w **Rodzic** i wpisz URL oraz token. Kliknij **Wyślij test**: w arkuszu powinien pojawić się wiersz `TEST`.

Adres i token są zapisane tylko na tym urządzeniu i nie trafiają do repozytorium.

## Panel autora (wyniki wszystkich graczy)

Wysyłanie do autora gry jest **domyślnie włączone**, z informacją przy pierwszym uruchomieniu i przy kodzie rodzica. Wyłącza się je w ⚙️ Ustawieniach (bez kodu) albo w panelu rodzica. Wysyłane są: nick, losowy numer urządzenia, wynik każdego biegu ze szczegółami odpowiedzi, a przy starcie gry i przy błędach dane techniczne (wersja, system i przeglądarka, ekran, język, strefa czasowa). Imienia, nazwiska, lokalizacji ani adresu IP gra nie wysyła.

1. Na prywatnym koncie Google utwórz arkusz „Tabliczkowy Bieg — wszyscy gracze” i wdróż w nim skrypt z [apps-script/Code.gs](apps-script/Code.gs) jak w punktach 2, 4 i 5 sekcji powyżej. Bez `TOKEN`: adres i tak jest publiczny w kodzie gry.
2. Wpisz adres `/exec` do `CENTRAL_URL` w `src/config.ts` i opublikuj grę (`npm run deploy`).
3. Zakładki: **Wyniki** (każdy bieg, z wersją gry i odpowiedziami), **Gracze** (podsumowanie dla każdego dziecka i poziomy umiane na pamięć), **Sesje** (każde uruchomienie: telefon, ekran, postęp) i **Błędy** (błędy gry).
4. Gdy rodzic poprosi o usunięcie danych, usuń wiersze z jego numerem urządzenia (widać go w panelu rodzica).

## Instalacja na telefonie

Otwórz adres gry w przeglądarce.

- iPhone: Safari → Udostępnij → **Do ekranu początkowego**.
- Android: Chrome → menu → **Dodaj do ekranu głównego**.

Gra uruchamia się wtedy na pełnym ekranie i działa bez internetu.

## Dla programisty

```bash
npm install
npm run dev     # serwer deweloperski
npm test        # testy logiki (Vitest)
npm run build   # build do dist/
npm run deploy  # testy + build + publikacja na GitHub Pages
```

`npm run deploy` uruchamia testy, buduje grę i publikuje ją na gałąź `gh-pages`, którą serwuje GitHub Pages.

Muzyka, dźwięki i grafika są wygenerowane w kodzie. Gra nie używa cudzych grafik, muzyki ani nazw.
