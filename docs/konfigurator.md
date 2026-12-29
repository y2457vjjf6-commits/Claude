# Konfigurator produktów

Składa osłonę krok po kroku, jak samochód u dealera: produkt, wymiar, tkanina,
kolor, wykonanie, dodatki. Po lewej stoi podgląd okna i cena, która zmienia się
przy każdym kliknięciu.

## Gdzie to jest

- **Menu → Konfigurator** — składanie kilku okien z klientem. Gotowe pozycje
  trafiają do **zestawu**, a z niego jednym przyciskiem do nowej oferty.
- **Oferta → „Dodaj z konfiguratora”** — nowa pozycja w otwartej ofercie.
- **Oferta → „Skonfiguruj” / „Zmień w konfiguratorze”** przy pozycji — zmiana
  istniejącej. Zamknięcie okna niczego w ofercie nie rusza.

Zestaw przeżywa przejście do innej zakładki, ale znika po zamknięciu programu.
Na stałe zapisuje się **konfigurację** (bez wymiaru i ilości), przyciskiem
„Zapisz konfigurację”.

Gdy wszystkie pozycje zestawu mają ten sam wymiar i ilość, pojawia się przycisk
„Jako opcje do wyboru”: klient dostaje je obok siebie i wybiera jedną.

## Skąd bierze się cena

| Element | Źródło |
|---|---|
| Cena podstawowa | kratka cennika producenta, wymiar zaokrąglony w górę |
| Grupa cenowa | lista tkanin w cenniku; wybór tkaniny sam ustawia grupę |
| Narzut tkaniny | cennik: Softlux +15%, Apollo +25% |
| Kolor kasety UNI i DECOLUX | wybiera jeden z cenników (standard, antracyt, drewnopodobny) |
| Dodatki | dopłaty z cennika: stałe, procentowe i zależne od wymiaru |
| Verticale | m² tkaniny + mb szyny, z minimum producenta |
| Moskitiery, rzymskie, zewnętrzne | nie ma ich w cenniku, cenę wpisuje się ręcznie |

Wymiar poza cennikiem nie dostaje ceny. Program podpowiada wtedy modele, które
ten wymiar mieszczą.

Pozycja pamięta swoją tabelę cennika (`priceTable`) i konfigurację (`config`),
więc po zmianie wymiaru w ofercie liczy się z tej samej tabeli. Gdy ktoś wpisze
inny produkt albo inną tkaninę, pozycja traci to wskazanie i wycenia się jak
każda inna. Cena wpisana ręcznie zostaje nietknięta.

## Listy do sprawdzenia przez firmę

Cennik nie wymienia kolorów lameli, profili i ramek ani sposobów montażu, stron
sterowania i rodzajów siatek. Listy w programie są robocze. Nie wpływają na cenę,
a w każdej da się wpisać własną wartość. Poprawia się je w jednym miejscu:
`frontend/src/lib/konfigurator.ts`, stała `RODZINY`.

Kolory na ekranie i barwa tkaniny w podglądzie są poglądowe. Barwa z podglądu
nie trafia na dokument.
