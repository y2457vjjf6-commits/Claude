# Wygląd programu i dokumentów

**Ustawienia → Wygląd.** Zmiany widać od razu.

- **Kolory programu**: Lechrol (pomarańcz z katalogu), morska, niebieska. Każda
  w jasnym i ciemnym motywie.
- **Kolory dokumentów**: Lechrol, morska albo czarno-biała, do drukarki bez
  koloru. Dotyczy WZ, ofert i zleceń, na wydruku i w PDF.

Kolory są w `frontend/src/index.css` (program) i `frontend/src/print.css`
(dokumenty). Kontrast tekstu, ramek i obwódek fokusu we wszystkich paletach
pilnuje test `src/lib/palety.test.ts`.

Na dokumencie nagłówek tabeli powtarza się na każdej stronie, wiersz nie
rozdziela się między strony, a pozycja bez ceny ma „—” zamiast „0,00 zł”.

Animacje trwają do 240 ms i wyłączają się, gdy w systemie włączone jest
ograniczenie ruchu.
