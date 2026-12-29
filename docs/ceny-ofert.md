# Ceny ofert a cennik

**Oferty cenowe → „Sprawdź ceny”.** Lista zapisanych ofert, w których cena
różni się od dzisiejszego cennika. Program niczego w nich nie zmienia.

1. **Ceny z cennika** — kwoty, które podstawił program. Różnica znaczy, że
   cennik się zmienił albo dawna wycena była błędna.
2. **Wpisane ręcznie** — kwoty podane przez człowieka, więc różnica może być
   zamierzona. Oferty zrobione, zanim program zaczął podstawiać ceny, są tutaj.

Przy pozycji stoi cena z oferty, cena z cennika i tabela, z której pochodzi.
Ceny sztuki są z dopłatami, przed rabatem. „Wartość oferty” jest po rabacie
i z wybraną opcją.

„Otwórz” przenosi do oferty, a „Wróć” z powrotem na listę. Pozycja przelicza
się po poprawieniu opisu lub wymiaru. Poprawiona oferta znika z listy.

## Czego tu nie ma

- ofert odrzuconych,
- pozycji bez ceny,
- produktów spoza cennika z ceną wpisaną ręcznie, np. moskitier.

Oznaczenie „WZ” przy kliencie mówi, że z oferty wystawiono już dokument.

## Gdzie to jest

`frontend/src/lib/priceCheck.ts` (porównanie) i
`frontend/src/views/PriceCheckView.tsx` (ekran).
