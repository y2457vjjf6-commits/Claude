# Wycena pozycji z cennika

Po wpisaniu nazwy, materiału i wymiaru program sam znajduje tabelę producenta
i podstawia cenę. Pod pozycją stoi, z której tabeli i kratki pochodzi.

## Jak wybierana jest tabela

- Liczby z wymiaru nie biorą udziału w szukaniu. „C 200, 100 x 150 cm” to
  tkanina C 200, a nie „C 100”.
- Szerokość lameli z nazwy rozstrzyga: „Żaluzja aluminiowa 50 mm” liczy się
  z cennika 50 mm także przy wysokości 25 cm.
- Kolor kasety UNI wybiera cennik tylko wtedy, gdy stoi przy słowie „kaseta”
  albo „UNI”. Czarna tkanina w białej kasecie nie podnosi ceny. Wyjątkami są
  słowa „antracyt”, „anoda” i „drewnopodobne”, które działają w całym opisie.

## Narzut na tkaninę

Softlux (+15%) i Apollo (+25%) kosztują więcej niż ich grupa. Narzut dolicza się
sam i widać go pod pozycją. Znika po zmianie tkaniny. Do ceny wpisanej ręcznie
się nie dolicza: wpisana kwota jest ostateczna.

## Co przelicza się po zmianie

| Zmiana | Skutek |
|---|---|
| Nazwa, materiał albo wymiar | nowa cena z cennika, jeśli nie wpisano jej ręcznie |
| Cena | dopłaty procentowe liczą się od nowej kwoty |
| Produkt | znikają dopłaty, których nowy produkt nie ma w cenniku |
| Wymiar w ofercie z opcjami | przeliczają się wszystkie opcje |

Zapisane oferty nie zmieniają cen same. Pozycja przelicza się dopiero, gdy ktoś
poprawi jej opis, wymiar lub parametry.

## Gdzie to jest

`frontend/src/lib/pricing.ts` (wybór tabeli i kratki) oraz
`frontend/src/lib/offerPricing.ts` (przeliczanie pozycji w ofercie).
