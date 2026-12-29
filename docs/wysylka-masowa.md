# Wysyłka masowa z potwierdzeniem

**Menu → Wysyłka masowa.** Jedna treść do wielu firm. Każdy dostaje osobną
wiadomość i nie widzi pozostałych adresów.

1. Rodzaj wiadomości: **informacyjna** (przerwa urlopowa, zmiana adresu) albo
   **handlowa** (promocja, nowość).
2. Temat i treść. `{firma}` zamieni się na nazwę odbiorcy, `{telefon}` na numer
   firmy. Załączniki razem do 15 MB.
3. Adresaci z bazy kontrahentów i z ofert, można też dopisać własne adresy.
   Przy firmie, której nie da się zaznaczyć, stoi powód.
4. „Wyślij”. Pasek postępu działa też po przejściu do innej zakładki, a wysyłkę
   da się przerwać.

## Potwierdzenie

Po każdej wysyłce na **główny adres firmy** (Ustawienia → Poczta, domyślnie
`lechrol@lechrol.pl`) idzie jeden raport: ile wysłano, do kogo, komu się nie
udało i dlaczego, treść wiadomości oraz lista w pliku CSV. To samo dostaje się
po seryjnej wysyłce dokumentów WZ i ofert.

Wynik zostaje w historii na dole zakładki. Stamtąd można ponowić samych
nieudanych albo jeszcze raz wysłać raport.

„Wysłano” znaczy, że serwer pocztowy przyjął wiadomość. Zwrotki o nieistniejących
adresach przychodzą osobno na skrzynkę nadawcy.

## Zgody

Wiadomość handlowa idzie tylko do firm z zaznaczoną zgodą w karcie kontrahenta
(data i sposób jej otrzymania) i zawiera sposób rezygnacji. Firma z zaznaczeniem
„nie wysyłać” jest pomijana zawsze. Program pilnuje samego zaznaczenia; czy zgoda
jest ważna, ocenia firma, najlepiej z prawnikiem.

## Limity

Dostawcy poczty ograniczają liczbę wiadomości na godzinę lub dobę. Program robi
przerwy między wiadomościami, a przy błędzie samej skrzynki (hasło, połączenie)
przestaje próbować zamiast zaliczać kolejne porażki.
