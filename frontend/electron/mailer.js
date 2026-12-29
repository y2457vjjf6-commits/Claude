// Wysyłka zwykłych wiadomości: masowych i raportów z wysyłki.
//
// Osobny plik, bo nie potrzebuje okna programu — dzięki temu da się go
// sprawdzić na lokalnym serwerze pocztowym bez uruchamiania Electrona.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/** Załączniki wskazane w oknie systemowym: identyfikator → ścieżka. Okno
 *  programu dostaje sam identyfikator, więc nie może poprosić o wysłanie
 *  dowolnego pliku z dysku — tylko tego, który ktoś przed chwilą wybrał. */
const wybrane = new Map();

function zapamietajPliki(sciezki) {
  return sciezki.map((sciezka) => {
    const id = crypto.randomUUID();
    wybrane.set(id, sciezka);
    return { id, name: path.basename(sciezka), size: fs.statSync(sciezka).size };
  });
}

/** Kody, po których nie ma sensu próbować następnych adresów: winna jest
 *  skrzynka albo sieć, a nie odbiorca. */
const BLEDY_SKRZYNKI = ['EAUTH', 'ECONNECTION', 'ESOCKET', 'EDNS', 'ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT'];

async function wyslij(payload, opiszBlad = (e) => String(e.message || e)) {
  const { smtp, to, subject, text, files = [], generated = [], unsubscribe } = payload || {};
  if (!smtp || !smtp.host || !smtp.user) {
    return { ok: false, code: 'EAUTH', error: 'Brak konfiguracji skrzynki. Uzupełnij ją w Ustawieniach → Poczta.' };
  }
  const attachments = generated.map((g) => ({ filename: g.filename, content: g.content }));
  for (const id of files) {
    const sciezka = wybrane.get(id);
    if (!sciezka || !fs.existsSync(sciezka)) {
      return { ok: false, code: 'EPLIK', error: 'Załącznik zniknął z dysku. Wybierz plik jeszcze raz.' };
    }
    attachments.push({ filename: path.basename(sciezka), path: sciezka });
  }

  const nodemailer = require('nodemailer');
  const port = Number(smtp.port) || 587;
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port,
    secure: port === 465,
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000
  });
  try {
    // Jedna wiadomość = jeden adresat. Obiekt zamiast napisu, żeby przecinek
    // w adresie nie rozbił go po cichu na dwóch odbiorców.
    const info = await transport.sendMail({
      from: smtp.from || smtp.user,
      to: [{ name: '', address: String(to).trim() }],
      subject,
      text,
      attachments,
      ...(unsubscribe ? { list: { unsubscribe: `mailto:${unsubscribe}?subject=rezygnacja` } } : {})
    });
    if ((info.rejected || []).length) {
      return { ok: false, code: 'EENVELOPE', error: 'Serwer odrzucił adres odbiorcy.' };
    }
    return { ok: true };
  } catch (err) {
    const kod = String(err.code || '');
    return { ok: false, code: BLEDY_SKRZYNKI.includes(kod) ? 'ESKRZYNKA' : kod, error: opiszBlad(err) };
  } finally {
    transport.close();
  }
}

module.exports = { wyslij, zapamietajPliki };
