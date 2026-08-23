/* app.js — Hauptdatei von Yarnpile. Hier läuft das Programm zusammen. */

/* ⬇️ VERSIONSNUMMER — wird bei JEDER Änderung hochgezählt (v0.12 → v0.13 → …).
 *    Damit erkennst du nach dem Neuladen (Strg+F5) sofort, ob du wirklich
 *    den neuen Stand vor dir hast oder noch einen alten aus dem Cache. */
const VERSION = 'v0.67';

document.getElementById('version').textContent = VERSION;

/* Kurzer Funktionstest der zentralen Speicher-Stelle:
 * legt beim ersten Laden "yarnpile.meta" an, danach bleibt es einfach bestehen.
 * Sichtbar in den Entwicklertools unter Application → Local Storage. */
const meta = Speicher.ladeMeta();
Speicher.speichereMeta(meta);

console.log('Yarnpile', VERSION, '— Speicher bereit:', meta);

// Schritt F3: dieselbe Versionsprüfung wie beim Backup-Import, hier nur als
// Konsolen-Hinweis statt sichtbarem Dialog — bei den drei localStorage-
// Schlüsseln selbst legt Yarnpile die schemaVersion ja immer selbst an,
// ein Mismatch käme also nur durch eine von Hand bearbeitete Datenbank
// zustande. pruefeUndMigriere() ist als Funktionsdeklaration gehoisted,
// daher hier schon nutzbar, obwohl sie erst weiter unten im Code steht.
const metaVersionsErgebnis = pruefeUndMigriere(meta);
if (!metaVersionsErgebnis.ok) {
  console.warn('Yarnpile: gespeicherte Daten haben eine unerwartete Version.', metaVersionsErgebnis.hinweis);
}

/* --- Wollschrank (Schritt B2 + B5) ---
 * Solange keine Wolle gespeichert ist, zeigt der Wollschrank Bild und Text
 * statt einer leeren Fläche. Sobald etwas drin ist, erscheint stattdessen die
 * Kartenliste. */
const wollschrankLeer = document.getElementById('wollschrank-leer');
const wollschrankKeineTreffer = document.getElementById('wollschrank-keine-treffer');
const wollschrankListe = document.getElementById('wollschrank-liste');

// Zuletzt über das Wollfilter-Pop-up mit "Fertig" bestätigter Filter-Stand
// (Schritt G5). Leere Kategorien (leeres Array / null) bedeuten "kein Filter
// für diese Kategorie" — wolleErfuelltFilter() lässt sie dann durch, siehe
// unten. Verdrahtung mit dem Pop-up-Fertig-Knopf weiter unten im Wollfilter-
// Abschnitt.
let aktiverWollfilter = { material: [], farbe: [], gewicht: null, menge: null, nadel: null };

function zeichneWollschrank() {
  const wollen = Speicher.ladeWolle();
  const sichtbareWollen = wollen.filter(function (wolle) {
    return wolleErfuelltFilter(wolle, aktiverWollfilter);
  });

  // Drei sich gegenseitig ausschließende Zustände: gar keine Wolle vorhanden,
  // Wolle vorhanden aber nichts trifft den aktiven Filter, oder Treffer da.
  wollschrankLeer.hidden = wollen.length !== 0;
  wollschrankKeineTreffer.hidden = wollen.length === 0 || sichtbareWollen.length !== 0;
  wollschrankListe.hidden = sichtbareWollen.length === 0;

  if (sichtbareWollen.length !== 0) {
    zeichneWollListe(sortiereWollListe(sichtbareWollen));
  }
}

/* Farbe fürs Platzhalter-Feld ohne Foto. 13 der 14 Farbnamen aus dem
 * Farbe-Dropdown heißen genauso wie Farben in der 42-Farben-Palette der
 * Raster-Leinwand (siehe raster-leinwand.md) — deshalb hier bewusst
 * dieselben Hex-Werte statt neu erfundener Farben. Nur "Mehrfarbig/Meliert"
 * hat dort keine Entsprechung (ist ja keine Einzelfarbe) und bekommt
 * stattdessen einen kleinen Verlauf. */
const FARBEN_HEX = {
  'Weiß': '#FFFFFF',
  'Schwarz': '#1A1A1A',
  'Grau': '#9B9B93',
  'Beige': '#E3D5B8',
  'Braun': '#7B5233',
  'Rot': '#C1392B',
  'Orange': '#E07B39',
  'Gelb': '#F7C600',
  'Grün': '#4E8B5C',
  'Blau': '#3A6EA5',
  'Türkis': '#2E9E9E',
  'Violett': '#6B4C8A',
  'Rosa': '#E399B0',
};

/* Schritt aus code-review-2026-07-30.md → Tier 1, Punkt 1: photo muss eine
 * echte data:-URL sein, bevor sie als CSS-Hintergrundbild verwendet wird.
 * Ohne diese Prüfung könnte eine über ein Backup eingeschleuste externe
 * Adresse beim bloßen Anzeigen der Wolle einen echten Netzwerk-Request
 * auslösen (Datenschutz-Leck, siehe Review). Normal fotografierte Wolle
 * (verkleinereFoto()) erzeugt immer eine data:-URL und ist davon nie betroffen. */
function istGueltigeFotoDataUrl(photo) {
  return typeof photo === 'string' && photo.indexOf('data:image/') === 0;
}

function farbeAlsHintergrund(farbname) {
  if (farbname === 'Mehrfarbig/Meliert') {
    return 'linear-gradient(135deg, #C1392B, #F7C600, #4E8B5C, #3A6EA5, #6B4C8A)';
  }
  // Sand (#D9CBB0) als stille Rückfalloption, falls im Speicher ein
  // unbekannter Farbname steht (z. B. nach einer Datenänderung von Hand).
  return FARBEN_HEX[farbname] || '#D9CBB0';
}

/* "3 Knäuel · 4 mm" — fehlt eines der beiden, entfällt nur dieser Teil.
 * Die Knäuel-Zahl steht in einem eigenen <strong>, damit sie auf der Karte
 * mehr auffällt als die Nadelstärke. Füllt das übergebene Element direkt,
 * statt nur Text zurückzugeben — sonst ginge das Fettdrucken verloren. */
function befuelleMengeUndNadel(element, wolle) {
  element.textContent = '';

  const hatMenge = wolle.amount !== null && wolle.amount !== undefined;
  const hatNadel = wolle.needle !== null && wolle.needle !== undefined;

  if (hatMenge) {
    const stark = document.createElement('strong');
    stark.textContent = wolle.amount + ' Knäuel';
    element.appendChild(stark);
  }

  if (hatMenge && hatNadel) {
    element.appendChild(document.createTextNode(' · '));
  }

  if (hatNadel) {
    element.appendChild(document.createTextNode(wolle.needle + ' mm'));
  }
}

function erzeugeWollKarte(wolle) {
  const karte = document.createElement('article');
  karte.className = 'woll-karte';

  const stift = document.createElement('button');
  stift.type = 'button';
  stift.className = 'stift-knopf';
  stift.setAttribute('aria-label', 'Wolle bearbeiten');
  stift.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M4 20 L4.8 16.2 L15.5 5.5 a2 2 0 0 1 2.8 0 L19.5 6.7 a2 2 0 0 1 0 2.8 L8.8 20.2 Z M13.8 7.2 L16.8 10.2" />' +
    '</svg>';
  stift.addEventListener('click', function (ereignis) {
    // Ohne stopPropagation würde der Klick zur Karte durchreichen und
    // zusätzlich das Detail-Overlay aufreißen.
    ereignis.stopPropagation();
    oeffneFormularZumBearbeiten(wolle.id);
  });

  // Klick auf die Karte selbst (nicht den Stift) öffnet das Detail-Overlay.
  // Da eine <article> von Haus aus nicht per Tastatur bedienbar ist, macht
  // sie das hier selbst zu einem Knopf (role/tabindex/Enter+Leertaste).
  karte.tabIndex = 0;
  karte.setAttribute('role', 'button');
  karte.setAttribute('aria-label', 'Details zu ' + wolle.material + ' anzeigen');
  karte.addEventListener('click', function () {
    oeffneDetailOverlay(wolle.id);
  });
  karte.addEventListener('keydown', function (ereignis) {
    if (ereignis.key === 'Enter' || ereignis.key === ' ') {
      ereignis.preventDefault();
      oeffneDetailOverlay(wolle.id);
    }
  });

  const foto = document.createElement('div');
  foto.className = 'woll-karte-foto';
  if (wolle.photo && istGueltigeFotoDataUrl(wolle.photo)) {
    foto.style.backgroundImage = 'url(' + wolle.photo + ')';
  } else {
    foto.style.background = farbeAlsHintergrund(wolle.color);
  }

  const titel = document.createElement('h3');
  titel.className = 'woll-karte-material';
  titel.textContent = wolle.material;

  const farbe = document.createElement('p');
  farbe.className = 'woll-karte-farbe';
  farbe.textContent = wolle.color;

  const menge = document.createElement('p');
  menge.className = 'woll-karte-menge';
  befuelleMengeUndNadel(menge, wolle);

  const info = document.createElement('div');
  info.className = 'woll-karte-info';
  info.append(titel, farbe, menge);

  karte.append(stift, foto, info);
  return karte;
}

// Verkleinert den Materialnamen einer Wollkarte in 1px-Schritten, solange er
// (einzeilig, siehe .woll-karte-material → white-space: nowrap) zu nah an den
// Stift-Button heranreicht oder ihn sogar verdeckt. Reicht selbst die
// kleinste Schriftgröße nicht, übernimmt das per CSS gesetzte
// overflow/text-overflow: ellipsis (siehe style.css) den Rest — dafür bekommt
// der Titel hier ein hartes max-width bis zum Stift-Button, sonst hätte der
// Browser nichts, wogegen er "…" abschneiden könnte. Braucht echte
// Layout-Maße (getBoundingClientRect), funktioniert also erst, nachdem die
// Karte im DOM steckt — siehe Aufruf in zeichneWollListe() weiter unten.
const WOLL_TITEL_SCHRIFT_BASIS = 22; // Grundgröße aus .woll-karte-material
const WOLL_TITEL_SCHRIFT_MIN = 15;   // Fließtext-Mindestgröße, design-briefing.md
const WOLL_TITEL_ABSTAND_ZUM_STIFT = 10;

function passeWollKartenTitelAn(karte) {
  const titel = karte.querySelector('.woll-karte-material');
  const stift = karte.querySelector('.stift-knopf');
  if (!titel || !stift) return;

  // Linke Kante des Titels hängt nicht von seiner Schriftgröße ab (Foto +
  // Abstand davor sind fest) — deshalb reicht eine einmalige Messung, bevor
  // überhaupt verkleinert wird.
  const verfuegbareBreite = stift.getBoundingClientRect().left - titel.getBoundingClientRect().left - WOLL_TITEL_ABSTAND_ZUM_STIFT;
  titel.style.maxWidth = Math.max(0, verfuegbareBreite) + 'px';

  let groesse = WOLL_TITEL_SCHRIFT_BASIS;
  while (groesse > WOLL_TITEL_SCHRIFT_MIN && titel.scrollWidth > titel.clientWidth) {
    groesse -= 1;
    titel.style.fontSize = groesse + 'px';
  }
}

function zeichneWollListe(wollen) {
  wollschrankListe.innerHTML = '';
  wollen.forEach(function (wolle) {
    wollschrankListe.appendChild(erzeugeWollKarte(wolle));
  });
  wollschrankListe.querySelectorAll('.woll-karte').forEach(passeWollKartenTitelAn);
}

/* --- Navigation zwischen den Ansichten (Schritt B1) ---
 * Yarnpile ist eine einzige HTML-Seite. Alle Ansichten stehen gleichzeitig im
 * Dokument; "hidden" blendet die aus, die gerade nicht dran sind. Ein Klick auf
 * einen Menüpunkt tauscht also nur die sichtbare Ansicht — es wird nichts neu
 * geladen, und der Browser-Speicher bleibt unangetastet. */
const ansichten = document.querySelectorAll('.ansicht');
const pillen = document.querySelectorAll('.pille');

/* Welcher Menüpunkt oben leuchtet, wenn eine Ansicht offen ist. Die Startseite
 * gehört zu keinem Menüpunkt; das Wolle-Formular gehört zum Wollschrank. */
const PILLE_ZUR_ANSICHT = {
  start: null,
  leinwand: 'leinwand',
  'leinwand-editor': 'leinwand',
  wollschrank: 'wollschrank',
  'wolle-formular': 'wollschrank',
  projekte: 'projekte',
};

function zeigeAnsicht(name) {
  ansichten.forEach(function (ansicht) {
    ansicht.hidden = ansicht.id !== 'ansicht-' + name;
  });

  const hervorgehoben = PILLE_ZUR_ANSICHT[name];

  pillen.forEach(function (pille) {
    const istAktiv = pille.dataset.ansicht === hervorgehoben;
    pille.classList.toggle('pille--aktiv', istAktiv);
    if (istAktiv) {
      pille.setAttribute('aria-current', 'true');
    } else {
      pille.removeAttribute('aria-current');
    }
  });

  // Beim Öffnen des Wollschranks neu entscheiden, ob leerer Zustand oder Liste.
  if (name === 'wollschrank') {
    zeichneWollschrank();
  }

  // Der Leinwand-Startbildschirm beginnt bei jedem Aufruf wieder bei den
  // Standardwerten (35×40, kein Titel) statt Werte vom letzten Mal zu zeigen.
  if (name === 'leinwand') {
    document.getElementById('leinwand-start-formular').reset();
  }

  // Liste neu aufbauen, damit sie auch beim direkten Aufruf über den
  // Menüpunkt aktuell ist (nicht nur direkt nach dem Speichern).
  if (name === 'projekte') {
    zeichneProjekteListe();
  }

  window.scrollTo(0, 0);
}

/* Alles, was ein data-ansicht="…" trägt, schaltet auf diese Ansicht um:
 * die drei Pillen oben, die drei Kacheln auf der Startseite und die Wortmarke
 * (die zurück zur Startseite führt). So gibt es nur eine Stelle für die Navigation. */
document.querySelectorAll('[data-ansicht]').forEach(function (element) {
  element.addEventListener('click', function (ereignis) {
    ereignis.preventDefault();
    schliesseMenue();
    versucheAnsichtZuWechseln(element.dataset.ansicht);
  });
});

/* --- Burger-Menü für die Handyansicht ---
 * Auf dem Desktop bleibt die Pillen-Reihe sichtbar und der Burger-Knopf
 * unsichtbar (siehe style.css); unter 860px übernimmt der Burger-Knopf die
 * Navigation, das Menü klappt als Fläche von links ein. */
const burgerKnopf = document.getElementById('burger-knopf');
const hauptmenue = document.getElementById('hauptmenue');
const menueHintergrund = document.getElementById('menue-hintergrund');

function oeffneMenue() {
  hauptmenue.classList.add('menue--offen');
  menueHintergrund.hidden = false;
  burgerKnopf.setAttribute('aria-expanded', 'true');
}

function schliesseMenue() {
  hauptmenue.classList.remove('menue--offen');
  menueHintergrund.hidden = true;
  burgerKnopf.setAttribute('aria-expanded', 'false');
}

burgerKnopf.addEventListener('click', function () {
  if (hauptmenue.classList.contains('menue--offen')) {
    schliesseMenue();
  } else {
    oeffneMenue();
  }
});

menueHintergrund.addEventListener('click', schliesseMenue);

/* --- Formular: neue Wolle anlegen (Schritt B3) --- */
const wolleFormular = document.getElementById('wolle-formular');
const feldFoto = document.getElementById('feld-foto');
const fotoDropzone = document.getElementById('foto-dropzone');
const fotoVorschau = document.getElementById('foto-dropzone-vorschau');

// Das zuletzt eingelesene Foto als Data-URL, oder null ohne Foto.
// Wird beim Auswählen einmal gelesen und beim Speichern einfach wiederverwendet.
let fotoDatenUrl = null;

// null = das Formular legt eine neue Wolle an. Sonst die id der Wolle, die
// gerade bearbeitet wird — dann wird beim Speichern ersetzt statt angehängt.
let bearbeiteteWolleId = null;

const formularTitel = document.getElementById('formular-titel');

// Füllt das Formular mit den Werten einer vorhandenen Wolle und öffnet es.
function oeffneFormularZumBearbeiten(id) {
  const wolle = Speicher.ladeWolle().find(function (eintrag) { return eintrag.id === id; });
  if (!wolle) return;

  bearbeiteteWolleId = id;
  formularTitel.textContent = 'Wolle bearbeiten';

  document.getElementById('feld-material').value = wolle.material;
  document.getElementById('feld-farbe').value = wolle.color;
  document.getElementById('feld-gewicht').value = wolle.weight ?? '';
  document.getElementById('feld-menge').value = wolle.amount ?? '';
  document.getElementById('feld-nadel').value = wolle.needle ?? '';
  document.getElementById('feld-notizen').value = wolle.notes || '';

  // Das Datei-Feld selbst lässt sich aus Sicherheitsgründen nie vorbelegen —
  // die Vorschau zeigt das vorhandene Foto trotzdem an.
  feldFoto.value = '';
  if (wolle.photo) {
    fotoDatenUrl = wolle.photo;
    fotoVorschau.src = wolle.photo;
    fotoVorschau.hidden = false;
    fotoDropzone.classList.add('foto-dropzone--gefuellt');
  } else {
    setzeFotoWidgetZurueck();
  }

  zeigeAnsicht('wolle-formular');
}

// Die Klickfläche stößt nur das (unsichtbare) echte Datei-Feld an.
fotoDropzone.addEventListener('click', function () {
  feldFoto.click();
});

feldFoto.addEventListener('change', function () {
  const datei = feldFoto.files[0];

  if (!datei) {
    setzeFotoWidgetZurueck();
    return;
  }

  verkleinereFoto(datei)
    .then(function (dataUrl) {
      fotoDatenUrl = dataUrl;
      fotoVorschau.src = fotoDatenUrl;
      fotoVorschau.hidden = false;
      fotoDropzone.classList.add('foto-dropzone--gefuellt');
    })
    .catch(function (fehler) {
      console.warn('Foto konnte nicht verkleinert werden.', fehler);
      setzeFotoWidgetZurueck();
    });
});

/* Verkleinert ein Foto vor dem Speichern auf maximal 400 px Kantenlänge
 * (Canvas-Resize, JPEG ~Qualität 0.7 — siehe technische-empfehlung.md).
 * Ist das Foto von Haus aus schon kleiner, wird es NICHT vergrößert:
 * Math.min(1, …) lässt den Verkleinerungs-Faktor nie über 1 steigen.
 * Gibt eine Promise zurück, die mit der fertigen Data-URL erfüllt wird. */
function verkleinereFoto(datei) {
  const MAX_KANTENLAENGE = 400;

  return new Promise(function (resolve, reject) {
    const leser = new FileReader();

    leser.onload = function () {
      const bild = new Image();

      bild.onload = function () {
        const faktor = Math.min(1, MAX_KANTENLAENGE / Math.max(bild.naturalWidth, bild.naturalHeight));
        const breite = Math.round(bild.naturalWidth * faktor);
        const hoehe = Math.round(bild.naturalHeight * faktor);

        const canvas = document.createElement('canvas');
        canvas.width = breite;
        canvas.height = hoehe;
        canvas.getContext('2d').drawImage(bild, 0, 0, breite, hoehe);

        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };

      bild.onerror = function () {
        reject(new Error('Bild konnte nicht geladen werden.'));
      };

      bild.src = leser.result;
    };

    leser.onerror = function () {
      reject(new Error('Datei konnte nicht gelesen werden.'));
    };

    leser.readAsDataURL(datei);
  });
}

function setzeFotoWidgetZurueck() {
  fotoDatenUrl = null;
  fotoVorschau.hidden = true;
  fotoVorschau.removeAttribute('src');
  fotoDropzone.classList.remove('foto-dropzone--gefuellt');
}

// Das Plus im Wollschrank öffnet das leere Formular zum Neu-Anlegen.
document.querySelector('.plus-knopf').addEventListener('click', function () {
  bearbeiteteWolleId = null;
  formularTitel.textContent = 'Neue Wolle';
  wolleFormular.reset();
  setzeFotoWidgetZurueck();
  zeigeAnsicht('wolle-formular');
});

document.getElementById('formular-abbrechen').addEventListener('click', function () {
  zeigeAnsicht('wollschrank');
});

/* --- Wollfilter-Pop-up (Schritt G2) ---
 * Grundgerüst: öffnet/schließt das Pop-up mit den fünf Kategorienamen und
 * regelt das Verwerfen aller Änderungen über "Abbrechen" (siehe Verdrahtung
 * weiter unten, nach den einzelnen Kategorie-Filtern). Das eigentliche
 * Anwenden des Filters auf die Kartenliste (G5) folgt erst im nächsten
 * Schritt. */
const wollfilterOverlay = document.getElementById('wollfilter-overlay');

// Schließt alle offenen Options-Listen (Material/Farbe, Schritt G3) — als
// Absicherung, damit nie eine Liste im Hintergrund offen zurückbleibt.
function schliesseAlleFilterOptionslisten() {
  offeneFilterMehrfachauswahlen.forEach(function (schliessen) { schliessen(); });
}

/* --- Material-/Farbfilter: Mehrfachauswahl (Schritt G3) ---
 * Holt die Optionen aus den vorhandenen Formular-Dropdowns (feld-material/
 * feld-farbe), statt die Werte hier ein zweites Mal zu pflegen. Jede
 * Mehrfachauswahl merkt sich ihre zuletzt bestätigte Auswahl; "Fertig"
 * übernimmt die aktuell angehakten Checkboxen als neue Bestätigung. Ein
 * eigenes Abbrechen gibt es auf dieser Ebene bewusst nicht (mehr) — beim
 * erneuten Öffnen werden die Checkboxen ohnehin auf den zuletzt bestätigten
 * Stand zurückgesetzt, Verwerfen der ganzen Filterauswahl läuft über das
 * Pop-up-Abbrechen aus Schritt G2. */
function optionenAusSelect(selectId) {
  return Array.from(document.getElementById(selectId).options)
    .map(function (option) { return option.value; })
    .filter(function (wert) { return wert !== ''; });
}

function baueFilterOptionsliste(containerId, optionen) {
  const container = document.getElementById(containerId);
  optionen.forEach(function (wert) {
    const zeile = document.createElement('label');
    zeile.className = 'filter-option';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = wert;

    zeile.appendChild(checkbox);
    zeile.appendChild(document.createTextNode(wert));
    container.appendChild(zeile);
  });
}

// Alle offenen Mehrfachauswahl-Listen — beim Öffnen einer wird jede andere
// zuerst geschlossen, damit sich die schwebenden Listen nicht überlappen.
const offeneFilterMehrfachauswahlen = [];

function initFilterMehrfachauswahl(praefix) {
  const knopf = document.getElementById(praefix + '-oeffnen-knopf');
  const text = document.getElementById(praefix + '-text');
  const optionenBox = document.getElementById(praefix + '-optionen');
  const fertigKnopf = document.getElementById(praefix + '-fertig');
  let bestaetigteAuswahl = [];
  // Schnappschuss des Stands beim Öffnen des GROSSEN Pop-ups (nicht dieser
  // Liste) — merkeStandVorOeffnen()/zuruecksetzenAufStandVorOeffnen() werden
  // von der Pop-up-Verdrahtung weiter unten aufgerufen.
  let standVorPopupOeffnen = [];

  function checkboxen() {
    return Array.from(optionenBox.querySelectorAll('input[type="checkbox"]'));
  }

  function checkboxenAufAuswahlSetzen(auswahl) {
    checkboxen().forEach(function (checkbox) {
      checkbox.checked = auswahl.indexOf(checkbox.value) !== -1;
    });
  }

  function zeigeAuswahlImFeld() {
    const hatAuswahl = bestaetigteAuswahl.length > 0;
    text.textContent = hatAuswahl ? bestaetigteAuswahl.join(', ') : 'Alle';
    text.classList.toggle('filter-auswahl-text--aktiv', hatAuswahl);
  }

  function schliessen() {
    optionenBox.hidden = true;
    knopf.setAttribute('aria-expanded', 'false');
  }

  knopf.addEventListener('click', function () {
    offeneFilterMehrfachauswahlen.forEach(function (andere) {
      if (andere !== schliessen) andere();
    });
    // Setzt die Checkboxen bei jedem Öffnen auf den zuletzt bestätigten Stand
    // zurück — dadurch braucht diese Liste kein eigenes Abbrechen: unfertige
    // Häkchen von einem vorherigen Öffnen (ohne "Fertig") werden so verworfen.
    checkboxenAufAuswahlSetzen(bestaetigteAuswahl);
    optionenBox.hidden = false;
    knopf.setAttribute('aria-expanded', 'true');
  });

  fertigKnopf.addEventListener('click', function () {
    bestaetigteAuswahl = checkboxen().filter(function (checkbox) { return checkbox.checked; })
      .map(function (checkbox) { return checkbox.value; });
    zeigeAuswahlImFeld();
    schliessen();
  });

  offeneFilterMehrfachauswahlen.push(schliessen);

  return {
    getAuswahl: function () { return bestaetigteAuswahl.slice(); },

    merkeStandVorOeffnen: function () {
      standVorPopupOeffnen = bestaetigteAuswahl.slice();
    },

    // Wirft alles weg, was seit dem Öffnen des großen Pop-ups über "Fertig"
    // dieser Liste bestätigt wurde, und stellt Feldtext + Checkboxen wieder
    // auf den davor gültigen Stand zurück.
    zuruecksetzenAufStandVorOeffnen: function () {
      bestaetigteAuswahl = standVorPopupOeffnen.slice();
      zeigeAuswahlImFeld();
      checkboxenAufAuswahlSetzen(bestaetigteAuswahl);
    },
  };
}

baueFilterOptionsliste('materialfilter-optionen-liste', optionenAusSelect('feld-material'));
baueFilterOptionsliste('farbfilter-optionen-liste', optionenAusSelect('feld-farbe'));
const materialfilterAuswahl = initFilterMehrfachauswahl('materialfilter');
const farbfilterAuswahl = initFilterMehrfachauswahl('farbfilter');

/* --- Zahlenfilter Gewicht/Menge/Nadelstärke (Schritt G4) ---
 * Erkennt die vier vorgegebenen Schreibweisen aus wollschrank.md → Wollfilter
 * → Gewicht, Menge, Nadelstärke — inklusive Komma als Dezimaltrennzeichen
 * (z. B. "0,5" oder "3,25"), damit es sich genauso eintippen lässt wie in den
 * Formularfeldern feld-gewicht/feld-nadel.
 *
 * Komma spielt hier zwei Rollen (Dezimaltrennzeichen UND Listen-Trenner wie
 * bei "3,5,7") — das ist bei genau einem Komma mehrdeutig ("3,5" könnte
 * Dezimalzahl 3,5 oder Liste [3, 5] sein). Bewusste Regel: **genau ein**
 * Komma wird als Dezimaltrennzeichen gelesen, **ab zwei** Kommas eindeutig
 * als Liste (eine einzelne Dezimalzahl hat nie zwei Kommas). Nebenwirkung:
 * eine Zwei-Werte-Liste wie "3,5" lässt sich dadurch nicht mehr eingeben —
 * als Ausweg funktioniert dafür weiterhin ein Von-Bis-Bereich oder eine
 * Liste mit mehr als zwei Werten. */
function parseEinzelzahl(text) {
  return /^\d+([.,]\d+)?$/.test(text) ? parseFloat(text.replace(',', '.')) : null;
}

function parseZahlfilter(text) {
  const bereinigt = text.trim();
  if (bereinigt === '') return null;

  const bereichTreffer = bereinigt.match(/^(\d+(?:[.,]\d+)?)-(\d+(?:[.,]\d+)?)$/);
  if (bereichTreffer) {
    return {
      typ: 'bereich',
      von: parseFloat(bereichTreffer[1].replace(',', '.')),
      bis: parseFloat(bereichTreffer[2].replace(',', '.')),
    };
  }

  if (bereinigt.charAt(0) === '<') {
    const wert = parseEinzelzahl(bereinigt.slice(1));
    if (wert !== null) return { typ: 'kleiner', wert: wert };
  }

  if (bereinigt.charAt(0) === '>') {
    const wert = parseEinzelzahl(bereinigt.slice(1));
    if (wert !== null) return { typ: 'groesser', wert: wert };
  }

  const kommaAnzahl = (bereinigt.match(/,/g) || []).length;
  if (kommaAnzahl >= 2) {
    const werte = bereinigt.split(',').map(function (teil) { return parseEinzelzahl(teil.trim()); });
    if (werte.every(function (wert) { return wert !== null; })) {
      return { typ: 'liste', werte: werte };
    }
    return null;
  }

  const einzelwert = parseEinzelzahl(bereinigt);
  return einzelwert !== null ? { typ: 'einzelwert', wert: einzelwert } : null;
}

// Das Eingabefeld sitzt direkt in der Pop-up-Zeile (kein Klick-zum-Öffnen-
// Panel wie bei Material/Farbe) — es gibt hier also nichts zu öffnen/
// schließen. Die Fehlermeldung erscheint bewusst NICHT live beim Tippen
// (das störte mitten in der Eingabe, z. B. bei "0," kurz bevor die "5" noch
// folgt), sondern erst wenn pruefeUndZeigeFehlerFallsUngueltig() von außen
// aufgerufen wird — das passiert beim Klick auf das große Pop-up-"Fertig"
// (siehe Verdrahtung weiter unten).
function initZahlfilter(praefix) {
  const eingabe = document.getElementById(praefix + '-eingabe');
  const fehlerText = document.getElementById(praefix + '-fehler');
  let standVorPopupOeffnen = '';

  function zeigeFehler(zeigen) {
    eingabe.classList.toggle('feld-ungueltig', zeigen);
    fehlerText.hidden = !zeigen;
  }

  return {
    getFilter: function () { return parseZahlfilter(eingabe.value); },

    pruefeUndZeigeFehlerFallsUngueltig: function () {
      const gueltig = eingabe.value.trim() === '' || parseZahlfilter(eingabe.value) !== null;
      zeigeFehler(!gueltig);
      return gueltig;
    },

    merkeStandVorOeffnen: function () {
      standVorPopupOeffnen = eingabe.value;
    },

    zuruecksetzenAufStandVorOeffnen: function () {
      eingabe.value = standVorPopupOeffnen;
      zeigeFehler(false);
    },
  };
}

const gewichtfilterAuswahl = initZahlfilter('gewichtfilter');
const mengefilterAuswahl = initZahlfilter('mengefilter');
const nadelfilterAuswahl = initZahlfilter('nadelfilter');

const alleFilterAuswahlen = [
  materialfilterAuswahl, farbfilterAuswahl,
  gewichtfilterAuswahl, mengefilterAuswahl, nadelfilterAuswahl,
];

/* --- Filter tatsächlich anwenden (Schritt G5) ---
 * Verknüpfung laut wollschrank.md → Wollfilter → Verknüpfungslogik:
 * innerhalb einer Kategorie ODER (z. B. mehrere angehakte Farben, oder eine
 * Zahlenliste wie "3,5,7"), zwischen Kategorien UND (Material UND Farbe UND
 * Gewicht UND …, jeweils nur wenn für die Kategorie überhaupt etwas
 * eingestellt ist). */
function zahlErfuelltFilter(wert, filter) {
  if (wert === null || wert === undefined) return false;
  switch (filter.typ) {
    case 'einzelwert': return wert === filter.wert;
    case 'liste': return filter.werte.indexOf(wert) !== -1;
    case 'bereich': return wert >= filter.von && wert <= filter.bis;
    case 'kleiner': return wert < filter.wert;
    case 'groesser': return wert > filter.wert;
    default: return true;
  }
}

function wolleErfuelltFilter(wolle, filter) {
  if (filter.material.length > 0 && filter.material.indexOf(wolle.material) === -1) return false;
  if (filter.farbe.length > 0 && filter.farbe.indexOf(wolle.color) === -1) return false;
  if (filter.gewicht && !zahlErfuelltFilter(wolle.weight, filter.gewicht)) return false;
  if (filter.menge && !zahlErfuelltFilter(wolle.amount, filter.menge)) return false;
  if (filter.nadel && !zahlErfuelltFilter(wolle.needle, filter.nadel)) return false;
  return true;
}

function baueAktivenFilter() {
  return {
    material: materialfilterAuswahl.getAuswahl(),
    farbe: farbfilterAuswahl.getAuswahl(),
    gewicht: gewichtfilterAuswahl.getFilter(),
    menge: mengefilterAuswahl.getFilter(),
    nadel: nadelfilterAuswahl.getFilter(),
  };
}

// Öffnen: aktuellen Stand aller Kategorie-Filter merken, damit "Abbrechen"
// weiß, wohin es zurückspringen soll. Fertig: den aktuellen Stand als neuen
// aktiven Filter übernehmen und die Kartenliste damit neu zeichnen — bis
// hierhin (nicht schon bei den einzelnen Kategorie-Fertig-Knöpfen) wird laut
// wollschrank.md → Ergebnis tatsächlich gefiltert. Abbrechen: alle Kategorie-
// Filter auf den gemerkten Stand zurücksetzen, ohne die Liste anzufassen.
document.getElementById('wollfilter-oeffnen-knopf').addEventListener('click', function () {
  schliesseAlleFilterOptionslisten();
  schliesseWollsortierungPanel();
  alleFilterAuswahlen.forEach(function (filter) { filter.merkeStandVorOeffnen(); });
  wollfilterOverlay.hidden = false;
});

document.getElementById('wollfilter-fertig').addEventListener('click', function () {
  // Erst hier, beim Klick auf "Fertig", werden die drei Zahlenfilter
  // geprüft — nicht während des Tippens. .map() vor .every(), damit
  // wirklich alle drei geprüft werden (und ihre Fehlermeldung ggf. zeigen),
  // statt bei der ersten ungültigen Eingabe abzubrechen.
  const zahlfilterGueltig = [gewichtfilterAuswahl, mengefilterAuswahl, nadelfilterAuswahl]
    .map(function (filter) { return filter.pruefeUndZeigeFehlerFallsUngueltig(); })
    .every(function (gueltig) { return gueltig; });
  if (!zahlfilterGueltig) return; // Pop-up bleibt offen, Fehler sind jetzt sichtbar.

  schliesseAlleFilterOptionslisten();
  aktiverWollfilter = baueAktivenFilter();
  zeichneWollschrank();
  wollfilterOverlay.hidden = true;
});

document.getElementById('wollfilter-abbrechen').addEventListener('click', function () {
  schliesseAlleFilterOptionslisten();
  alleFilterAuswahlen.forEach(function (filter) { filter.zuruecksetzenAufStandVorOeffnen(); });
  wollfilterOverlay.hidden = true;
});

/* --- Wollsortierung (Schritt G6) ---
 * Eigenständiges Werkzeug neben dem Wollfilter (siehe wollschrank.md →
 * Sortierung) — ändert nur die Reihenfolge der (ggf. bereits gefilterten)
 * Kartenliste, blendet nichts aus. Anders als der Filter gibt es kein
 * Fertig/Abbrechen: jede Änderung im Panel wirkt sich sofort aus.
 *
 * Datum ist immer aktiv und nicht abschaltbar, nur die Richtung ist wählbar.
 * Höchstens eines der drei Zahlenfelder (zusatzfeld) darf zusätzlich aktiv
 * sein — ist eines aktiv, sortiert es primär, Datum entscheidet dann nur noch
 * bei Gleichstand (z. B. zwei Wollen mit derselben Menge). */
let aktiveWollSortierung = {
  datumRichtung: 'absteigend', // Grundeinstellung: neueste Wolle zuerst
  zusatzfeld: null,            // 'menge' | 'gewicht' | 'nadel' | null
  zusatzRichtung: 'aufsteigend',
};

const SORTIER_ZUSATZFELD_ZU_WOLLFELD = { menge: 'amount', gewicht: 'weight', nadel: 'needle' };

function sortiereWollListe(wollen) {
  const { datumRichtung, zusatzfeld, zusatzRichtung } = aktiveWollSortierung;
  const datumVorzeichen = datumRichtung === 'absteigend' ? -1 : 1;
  const zusatzVorzeichen = zusatzRichtung === 'aufsteigend' ? 1 : -1;
  const wollfeld = zusatzfeld ? SORTIER_ZUSATZFELD_ZU_WOLLFELD[zusatzfeld] : null;

  return wollen.slice().sort(function (a, b) {
    if (wollfeld) {
      const diff = (a[wollfeld] - b[wollfeld]) * zusatzVorzeichen;
      if (diff !== 0) return diff;
    }
    return a.updatedAt.localeCompare(b.updatedAt) * datumVorzeichen;
  });
}

const wollsortierungKnopf = document.getElementById('wollsortierung-oeffnen-knopf');
const wollsortierungPanel = document.getElementById('wollsortierung-panel');

function schliesseWollsortierungPanel() {
  wollsortierungPanel.hidden = true;
  wollsortierungKnopf.setAttribute('aria-expanded', 'false');
}

wollsortierungKnopf.addEventListener('click', function () {
  const warOffen = !wollsortierungPanel.hidden;
  schliesseAlleFilterOptionslisten();
  schliesseWollsortierungPanel();
  if (!warOffen) {
    wollsortierungPanel.hidden = false;
    wollsortierungKnopf.setAttribute('aria-expanded', 'true');
  }
});

// Schließt das Panel bei Klick irgendwo außerhalb — es gibt hier bewusst kein
// eigenes Abbrechen, jede Änderung ist ja schon sofort übernommen.
document.addEventListener('click', function (ereignis) {
  if (wollsortierungPanel.hidden) return;
  if (wollsortierungPanel.contains(ereignis.target) || ereignis.target === wollsortierungKnopf) return;
  schliesseWollsortierungPanel();
});

/* Ein Richtung-Knopf pro Sortierfeld: zeigt Pfeil + Text, schaltet beim Klick
 * zwischen den beiden Richtungen um. Gibt die zeichne()-Funktion zurück, damit
 * sie sich bei den drei Zusatzfeldern auch von außen (Aktivieren/Deaktivieren
 * über den Schalter) neu zeichnen lässt. */
function initSortierRichtungKnopf(knopfId, textId, texte, holeRichtung, setzeRichtung) {
  const knopf = document.getElementById(knopfId);
  const text = document.getElementById(textId);

  function zeichne() {
    const richtung = holeRichtung();
    knopf.dataset.richtung = richtung;
    text.textContent = texte[richtung];
  }

  knopf.addEventListener('click', function () {
    const naechsteRichtung = holeRichtung() === 'aufsteigend' ? 'absteigend' : 'aufsteigend';
    setzeRichtung(naechsteRichtung);
    zeichne();
    zeichneWollschrank();
  });

  zeichne();
  return zeichne;
}

initSortierRichtungKnopf(
  'sortierung-datum-richtung-knopf', 'sortierung-datum-richtung-text',
  { absteigend: 'Neueste zuerst', aufsteigend: 'Älteste zuerst' },
  function () { return aktiveWollSortierung.datumRichtung; },
  function (richtung) { aktiveWollSortierung.datumRichtung = richtung; }
);

const ZUSATZ_RICHTUNG_TEXTE = { aufsteigend: 'Aufsteigend', absteigend: 'Absteigend' };

// Höchstens eines von Menge/Gewicht/Nadelstärke darf aktiv sein — jeder
// initSortierZusatzfeld()-Aufruf meldet sich hier an, damit sich die drei
// Schalter beim Aktivieren gegenseitig ausgrauen können (siehe
// wollschrank.md → Sortierung).
const zusatzfeldSchalter = [];

function aktualisiereZusatzfeldSchalter() {
  const aktivesFeld = aktiveWollSortierung.zusatzfeld;
  zusatzfeldSchalter.forEach(function (eintrag) {
    const istAktiv = eintrag.feld === aktivesFeld;
    eintrag.schalter.checked = istAktiv;
    eintrag.schalter.disabled = aktivesFeld !== null && !istAktiv;
    eintrag.richtungKnopf.disabled = !istAktiv;
    eintrag.zeichneRichtung();
  });
}

function initSortierZusatzfeld(feld, schalterId, richtungKnopfId, richtungTextId) {
  const schalter = document.getElementById(schalterId);
  const richtungKnopf = document.getElementById(richtungKnopfId);

  const zeichneRichtung = initSortierRichtungKnopf(
    richtungKnopfId, richtungTextId, ZUSATZ_RICHTUNG_TEXTE,
    function () { return aktiveWollSortierung.zusatzfeld === feld ? aktiveWollSortierung.zusatzRichtung : 'aufsteigend'; },
    function (richtung) { aktiveWollSortierung.zusatzRichtung = richtung; }
  );

  schalter.addEventListener('change', function () {
    aktiveWollSortierung.zusatzfeld = schalter.checked ? feld : null;
    aktiveWollSortierung.zusatzRichtung = 'aufsteigend';
    aktualisiereZusatzfeldSchalter();
    zeichneWollschrank();
  });

  zusatzfeldSchalter.push({ feld: feld, schalter: schalter, richtungKnopf: richtungKnopf, zeichneRichtung: zeichneRichtung });
}

initSortierZusatzfeld('menge', 'sortierung-menge-schalter', 'sortierung-menge-richtung-knopf', 'sortierung-menge-richtung-text');
initSortierZusatzfeld('gewicht', 'sortierung-gewicht-schalter', 'sortierung-gewicht-richtung-knopf', 'sortierung-gewicht-richtung-text');
initSortierZusatzfeld('nadel', 'sortierung-nadel-schalter', 'sortierung-nadel-richtung-knopf', 'sortierung-nadel-richtung-text');

// Initiale Anzeige: alle drei Richtung-Knöpfe starten deaktiviert, solange
// kein Zusatzfeld aktiv ist (Grundeinstellung laut wollschrank.md).
aktualisiereZusatzfeldSchalter();

/* --- Mobiles Mini-Menü für Filter/Sortieren (Handy-Feinschliff, 21.08.2026) ---
 * Auf schmalen Handys sahen sich Filter- und Sortier-Symbol direkt
 * nebeneinander zu ähnlich (beide runde Umriss-Knöpfe, siehe .filter-knopf).
 * Ab 560px Breite (siehe @media in style.css) ersetzt dieser eine Knopf beide
 * Symbole. Seine Menüpunkte duplizieren keine eigene Filter-/Sortierlogik,
 * sondern lösen nur einen echten Klick auf die jetzt unsichtbaren
 * Original-Knöpfe aus — Filter-Pop-up und Sortier-Panel funktionieren dadurch
 * unverändert genau wie auf dem Desktop. */
const werkzeugeKnopf = document.getElementById('werkzeuge-oeffnen-knopf');
const werkzeugeMenue = document.getElementById('werkzeuge-menue');

function schliesseWerkzeugeMenue() {
  werkzeugeMenue.hidden = true;
  werkzeugeKnopf.setAttribute('aria-expanded', 'false');
}

werkzeugeKnopf.addEventListener('click', function () {
  const warOffen = !werkzeugeMenue.hidden;
  schliesseAlleFilterOptionslisten();
  schliesseWollsortierungPanel();
  schliesseWerkzeugeMenue();
  if (!warOffen) {
    werkzeugeMenue.hidden = false;
    werkzeugeKnopf.setAttribute('aria-expanded', 'true');
  }
});

// Schließt das Mini-Menü bei Klick irgendwo außerhalb — gleiches Muster wie
// beim Sortier-Panel weiter oben.
document.addEventListener('click', function (ereignis) {
  if (werkzeugeMenue.hidden) return;
  if (werkzeugeMenue.contains(ereignis.target) || ereignis.target === werkzeugeKnopf) return;
  schliesseWerkzeugeMenue();
});

document.getElementById('werkzeuge-menue-filtern').addEventListener('click', function (ereignis) {
  // stopPropagation ist hier kein Stil-Detail, sondern nötig: ohne das würde
  // dieser Klick nach dem simulierten .click() unten weiter bis zum document
  // hochblubbern und dort den "Klick außerhalb schließt"-Handler des
  // Filter-Overlays/Sortier-Panels mit dem falschen ereignis.target erreichen
  // — das Overlay/Panel ginge dadurch sofort wieder zu.
  ereignis.stopPropagation();
  schliesseWerkzeugeMenue();
  document.getElementById('wollfilter-oeffnen-knopf').click();
});

document.getElementById('werkzeuge-menue-sortieren').addEventListener('click', function (ereignis) {
  ereignis.stopPropagation();
  schliesseWerkzeugeMenue();
  document.getElementById('wollsortierung-oeffnen-knopf').click();
});

/* Zahl aus einem Feld holen. Ein leeres Feld wird null, nicht 0 — "nichts
 * angegeben" und "null Knäuel" sind zwei verschiedene Dinge. Komma wird vor
 * dem Umwandeln durch Punkt ersetzt, damit "0,5" oder "3,25" genauso
 * funktionieren wie "0.5"/"3.25" (feld-gewicht/feld-nadel sind deshalb
 * type="text" statt "number" — native Zahlenfelder lehnen Kommas meist ab). */
function zahlOderNull(id) {
  const wert = document.getElementById(id).value.trim().replace(',', '.');
  if (wert === '') return null;
  const zahl = Number(wert);
  return Number.isFinite(zahl) ? zahl : null;
}

// Baut aus den Feldern einen Eintrag im Format aus dem Umsetzungs-Handoff.
// Beim Bearbeiten wird die vorhandene id übergeben, sonst entsteht eine neue.
function formularAlsWolle(fotoDatenUrl, vorhandeneId) {
  return {
    id: vorhandeneId || crypto.randomUUID(),
    material: document.getElementById('feld-material').value,
    color: document.getElementById('feld-farbe').value,
    weight: zahlOderNull('feld-gewicht'),
    amount: zahlOderNull('feld-menge'),
    needle: zahlOderNull('feld-nadel'),
    notes: document.getElementById('feld-notizen').value.trim(),
    photo: fotoDatenUrl,
    updatedAt: new Date().toISOString(),
  };
}

/* --- Speicher-voll-Hinweis (Schritt B7, seit code-review-2026-07-30.md →
 * Tier 2, Punkt 4 auch für den kompletten Speicher-Fehlschlag von Wolle und
 * Leinwand-Projekt genutzt, nicht nur für den Foto-Rettungsversuch) ---
 * Verschwindet von selbst nach ein paar Sekunden oder sofort per Klick. */
const speicherHinweis = document.getElementById('speicher-hinweis');
let speicherHinweisTimer = null;

function zeigeSpeicherVollHinweis(text) {
  speicherHinweis.textContent = text;
  speicherHinweis.hidden = false;
  clearTimeout(speicherHinweisTimer);
  speicherHinweisTimer = setTimeout(function () {
    speicherHinweis.hidden = true;
  }, 6000);
}

speicherHinweis.addEventListener('click', function () {
  speicherHinweis.hidden = true;
  clearTimeout(speicherHinweisTimer);
});

// Versucht, eine bestimmte Version der Wolle (mit oder ohne Foto) zu
// speichern. Arbeitet auf einer Kopie der Liste, damit ein fehlgeschlagener
// Versuch den Ausgangszustand nicht verändert.
function versucheWolleZuSpeichern(wollenVorher, index, kandidat) {
  const wollen = wollenVorher.slice();
  if (index === -1) {
    wollen.push(kandidat);
  } else {
    wollen[index] = kandidat;
  }
  return { ergebnis: Speicher.speichereWolle(wollen), wollen: wollen };
}

// Legt die Wolle neu an oder ersetzt den vorhandenen Eintrag mit derselben id
// (Bearbeiten). Gibt zurück, ob es geklappt hat.
//
// Speicher-voll-Fall (Schritt B7): Läuft der Speicher beim Foto-Upload voll,
// wird automatisch ein zweiter Versuch OHNE Foto unternommen — die Wolle
// selbst soll nicht verloren gehen, nur das Bild fehlt dann (siehe
// speicherprinzip.md → Speicherlimit bei Wollschrank-Fotos).
function legeWolleAb(wolle) {
  const wollenVorher = Speicher.ladeWolle();
  const index = wollenVorher.findIndex(function (eintrag) { return eintrag.id === wolle.id; });

  let versuch = versucheWolleZuSpeichern(wollenVorher, index, wolle);

  if (!versuch.ergebnis.ok && wolle.photo) {
    const wolleOhneFoto = Object.assign({}, wolle, { photo: null });
    versuch = versucheWolleZuSpeichern(wollenVorher, index, wolleOhneFoto);
    if (versuch.ergebnis.ok) {
      zeigeSpeicherVollHinweis('Der Speicher ist voll — aus Speicherplatzgründen konnte kein weiteres Foto gespeichert werden. Die Wolle wurde trotzdem ohne Bild angelegt.');
    }
  }

  // Schritt aus code-review-2026-07-30.md → Tier 2, Punkt 4: schlägt auch der
  // Versuch ohne Foto fehl (oder gibt es gar kein Foto zu entfernen), soll das
  // nicht mehr stillschweigend im Konsolenfenster verschwinden — dieselbe
  // Hinweisfläche wie oben, nur mit passendem Text für den Totalausfall.
  if (!versuch.ergebnis.ok) {
    console.warn('Wolle konnte nicht gespeichert werden:', versuch.ergebnis.grund);
    zeigeSpeicherVollHinweis('Der Speicher ist voll — die Wolle konnte nicht gespeichert werden.');
    return false;
  }
  return true;
}

function abschliessen(wolle) {
  if (legeWolleAb(wolle)) {
    zeigeAnsicht('wollschrank');
  }
}

wolleFormular.addEventListener('submit', function (ereignis) {
  ereignis.preventDefault();

  /* Das Foto wurde schon beim Auswählen eingelesen und verkleinert
   * (siehe fotoDatenUrl / verkleinereFoto oben) — hier wird es nur verwendet. */
  abschliessen(formularAlsWolle(fotoDatenUrl, bearbeiteteWolleId));
});

/* --- Detail-Overlay + Löschen (Schritt B6) --- */
const wolleDetailOverlay = document.getElementById('wolle-detail-overlay');
const wolleDetailFoto = document.getElementById('wolle-detail-foto');
const wolleDetailMaterial = document.getElementById('wolle-detail-material');
const wolleDetailFarbe = document.getElementById('wolle-detail-farbe');
const wolleDetailGewicht = document.getElementById('wolle-detail-gewicht');
const wolleDetailMenge = document.getElementById('wolle-detail-menge');
const wolleDetailNadel = document.getElementById('wolle-detail-nadel');
const wolleDetailNotizen = document.getElementById('wolle-detail-notizen');
const loeschenOverlay = document.getElementById('loeschen-overlay');

// id der Wolle, die gerade im Detail-Overlay steht — wird beim Löschen gebraucht.
let angezeigteWolleId = null;

// "3.5 mm", oder ein Gedankenstrich, wenn nichts angegeben wurde.
function textOderStrich(wert, einheit) {
  return (wert !== null && wert !== undefined) ? wert + einheit : '–';
}

function oeffneDetailOverlay(id) {
  const wolle = Speicher.ladeWolle().find(function (eintrag) { return eintrag.id === id; });
  if (!wolle) return;

  angezeigteWolleId = id;

  wolleDetailMaterial.textContent = wolle.material;
  wolleDetailFarbe.textContent = wolle.color;
  wolleDetailGewicht.textContent = textOderStrich(wolle.weight, ' g/m');
  wolleDetailMenge.textContent = textOderStrich(wolle.amount, ' Knäuel');
  wolleDetailNadel.textContent = textOderStrich(wolle.needle, ' mm');
  wolleDetailNotizen.textContent = wolle.notes ? wolle.notes : '–';

  if (wolle.photo && istGueltigeFotoDataUrl(wolle.photo)) {
    wolleDetailFoto.style.backgroundImage = 'url(' + wolle.photo + ')';
  } else {
    wolleDetailFoto.style.backgroundImage = 'none';
    wolleDetailFoto.style.background = farbeAlsHintergrund(wolle.color);
  }

  wolleDetailOverlay.hidden = false;
}

function schliesseDetailOverlay() {
  wolleDetailOverlay.hidden = true;
  angezeigteWolleId = null;
}

document.getElementById('wolle-detail-schliessen').addEventListener('click', schliesseDetailOverlay);

// Klick auf den abgedunkelten Hintergrund schließt — Klick auf die Karte
// darin nicht (deshalb die Prüfung, WO genau geklickt wurde).
wolleDetailOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === wolleDetailOverlay) schliesseDetailOverlay();
});

// "Löschen" im Detail-Overlay öffnet erst die Sicherheitsabfrage —
// gelöscht wird nur nach deren Bestätigung (siehe unten).
document.getElementById('wolle-detail-loeschen').addEventListener('click', function () {
  loeschenOverlay.hidden = false;
});

document.getElementById('loeschen-abbrechen').addEventListener('click', function () {
  loeschenOverlay.hidden = true;
});

loeschenOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === loeschenOverlay) loeschenOverlay.hidden = true;
});

document.getElementById('loeschen-bestaetigen').addEventListener('click', function () {
  const wollenOhneGeloeschte = Speicher.ladeWolle().filter(function (eintrag) {
    return eintrag.id !== angezeigteWolleId;
  });

  Speicher.speichereWolle(wollenOhneGeloeschte);
  loeschenOverlay.hidden = true;
  schliesseDetailOverlay();
  zeichneWollschrank();
});

/* --- Raster-Leinwand: Startbildschirm (Schritt C1) --- */

// "Unbenannt 1", "Unbenannt 2", … — der Zähler dafür liegt in yarnpile.meta
// und zählt über die ganze Nutzungsdauer hoch, nicht nur pro Sitzung.
function generiereUnbenanntTitel() {
  const meta = Speicher.ladeMeta();
  meta.counterUnbenannt = (meta.counterUnbenannt || 0) + 1;
  Speicher.speichereMeta(meta);
  return 'Unbenannt ' + meta.counterUnbenannt;
}

document.getElementById('leinwand-start-formular').addEventListener('submit', function (ereignis) {
  ereignis.preventDefault();

  const breite = Number(document.getElementById('leinwand-breite').value);
  const hoehe = Number(document.getElementById('leinwand-hoehe').value);
  let titel = document.getElementById('leinwand-titel').value.trim();
  if (!titel) {
    titel = generiereUnbenanntTitel();
  }

  oeffneLeinwandEditor(breite, hoehe, titel);
});

/* --- Raster-Leinwand: Editor-Grundgerüst (Schritt C2) ---
 * Die Zeichenfläche ist ein <canvas>, kein Grid aus einzelnen HTML-Elementen —
 * bei 200×200 Kästchen wären das sonst bis zu 40.000 <div>s (siehe
 * technische-empfehlung.md → Canvas-Rendering statt DOM-Grid). */

// Feste Kästchengröße bei 0 % Zoom — der Zoom-Regler selbst kommt erst in C6.
const KAESTCHEN_GROESSE_BASIS = 20;

function zeichneEckfeld(canvas) {
  canvas.width = 30;
  canvas.height = 30;
  canvas.getContext('2d').fillStyle = '#EDE4D3';
  canvas.getContext('2d').fillRect(0, 0, 30, 30);
}

function zeichneNummerierungsleiste(canvas, anzahl, kaestchenGroesse, richtung, schritt) {
  const laenge = anzahl * kaestchenGroesse;
  canvas.width = richtung === 'waagerecht' ? laenge : 30;
  canvas.height = richtung === 'waagerecht' ? 30 : laenge;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#EDE4D3';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#6B5D4A';
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = schritt; i <= anzahl; i += schritt) {
    const mitte = (i - 0.5) * kaestchenGroesse;
    if (richtung === 'waagerecht') {
      ctx.fillText(String(i), mitte, 15);
    } else {
      ctx.fillText(String(i), 15, mitte);
    }
  }
}

/* Zustand der gerade offenen Leinwand. leinwandZellen ist absichtlich schon
 * im Format aus dem Umsetzungs-Handoff ("x,y" → Hex-Farbe, nur gefüllte
 * Kästchen) — genau das landet später unverändert im gespeicherten Projekt. */
const rasterCanvas = document.getElementById('leinwand-raster');
let aktuelleBreite = 0;
let aktuelleHoehe = 0;
let aktuelleKaestchenGroesse = KAESTCHEN_GROESSE_BASIS;
let leinwandZellen = {};

// Seit dem letzten Öffnen/Speichern gezeichnet, radiert oder gefüllt? Steuert
// die Verlassen-Warnung weiter unten (siehe versucheAnsichtZuWechseln()) —
// Tier 2, Punkt 3 aus code-review-2026-07-30.md. Wird bei jedem Undo-
// Schnappschuss auf true gesetzt (sichereUndoSchnappschuss(), Schritt C7) und
// beim Öffnen/Speichern eines Projekts wieder auf false zurückgesetzt.
let leinwandHatUngespeicherteAenderungen = false;

function dimensioniereRasterCanvas() {
  rasterCanvas.width = aktuelleBreite * aktuelleKaestchenGroesse;
  rasterCanvas.height = aktuelleHoehe * aktuelleKaestchenGroesse;
}

// Eine Linie ist entweder "mittig" (dickste Variante, nur wenn die Hälfte
// genau auf eine Kästchengrenze fällt — bei ungerader Breite/Höhe läge die
// Mitte auf einem halben Kästchen, dann gibt es bewusst keine Mittellinie),
// "kräftig" (jede 5.) oder normal. Gibt { breite, farbe } zurück.
function ermittleLinienStil(index, mitteIndex) {
  if (mitteIndex !== null && index === mitteIndex) {
    return { breite: 2, farbe: 'rgba(46,37,65,0.55)' };
  }
  if (index % 5 === 0) {
    return { breite: 1, farbe: 'rgba(46,37,65,0.4)' };
  }
  return { breite: 1, farbe: 'rgba(46,37,65,0.16)' };
}

// Zeichnet die Gitterlinien auf einen beliebigen Kontext, versetzt um
// (versatzX, versatzY) — genutzt vom Editor-Canvas (Versatz 0) und vom
// PNG-Export (versetzt um die Linealbreite, siehe exportiereAlsPng).
// Unter 6px Kästchengröße keine Linien mehr (sonst wirkt es nur grau).
//
// Liniensegmente, die beidseitig an ein dunkles Kästchen grenzen (z. B. eine
// schwarz ausgemalte Fläche), gehen in der üblichen halbtransparenten
// Linienfarbe unter — die betroffenen Segmente werden deshalb weiß gezeichnet.
// "Dunkel" wird über dieselbe Helligkeitsprüfung ermittelt wie beim Rand des
// aktiven Farbfelds in der Palette (siehe ermittleHelligkeit(), erzeugeFarbfeld()).
function zeichneGitterlinien(ctx, breite, hoehe, k, versatzX, versatzY, zellen) {
  if (k < 6) return;

  // Mittellinie nur bei gerader Breite/Höhe — sonst läge sie auf einem
  // halben Kästchen statt auf einer echten Kästchengrenze (siehe Magda,
  // 30.07.2026: in dem Fall lieber weglassen als ungenau markieren).
  const mitteX = breite % 2 === 0 ? breite / 2 : null;
  const mitteY = hoehe % 2 === 0 ? hoehe / 2 : null;

  // Einmal vorab ermitteln, welche Kästchen dunkel sind, statt das für jede
  // angrenzende Linie erneut zu berechnen. Die Zellen kommen als Parameter,
  // nicht aus der globalen leinwandZellen — der Export eines Projekts aus
  // der Projektübersicht (Schritt D3) zeichnet ggf. ein anderes Projekt als
  // das gerade im Editor geöffnete.
  const dunkleZellen = new Set();
  Object.keys(zellen).forEach(function (schluessel) {
    if (ermittleHelligkeit(zellen[schluessel]) < SCHWELLENWERT_DUNKEL) {
      dunkleZellen.add(schluessel);
    }
  });

  // Liniensegmente nach (Breite, Farbe) gruppieren: pro Kästchengrenze wird
  // zwar einzeln geprüft, ob sie weiß werden muss, gezeichnet wird trotzdem
  // in wenigen gesammelten Stroke-Aufrufen statt Tausenden einzelnen.
  const gruppen = new Map();
  function segmentHinzufuegen(linienbreite, farbe, x1, y1, x2, y2) {
    const gruppenschluessel = linienbreite + ':' + farbe;
    if (!gruppen.has(gruppenschluessel)) {
      gruppen.set(gruppenschluessel, { breite: linienbreite, farbe: farbe, punkte: [] });
    }
    gruppen.get(gruppenschluessel).punkte.push([x1, y1, x2, y2]);
  }

  // Senkrechte Linien: pro Spaltengrenze x ein Segment je Zeile y, damit die
  // Farbe je nach den beiden angrenzenden Kästchen (links/rechts) wechseln kann.
  for (let x = 0; x <= breite; x++) {
    const stil = ermittleLinienStil(x, mitteX);
    // Ungerade Linienbreite (1px) braucht +0.5 für eine scharfe Linie,
    // gerade Linienbreite (2px) sitzt ohne Versatz genauso scharf.
    const versatz = stil.breite % 2 === 0 ? 0 : 0.5;
    const px = versatzX + x * k + versatz;

    for (let y = 0; y < hoehe; y++) {
      const beideDunkel = x > 0 && x < breite
        && dunkleZellen.has((x - 1) + ',' + y)
        && dunkleZellen.has(x + ',' + y);
      const farbe = beideDunkel ? '#FFFFFF' : stil.farbe;
      segmentHinzufuegen(stil.breite, farbe, px, versatzY + y * k, px, versatzY + (y + 1) * k);
    }
  }

  // Waagerechte Linien: analog, mit oben/unten statt links/rechts.
  for (let y = 0; y <= hoehe; y++) {
    const stil = ermittleLinienStil(y, mitteY);
    const versatz = stil.breite % 2 === 0 ? 0 : 0.5;
    const py = versatzY + y * k + versatz;

    for (let x = 0; x < breite; x++) {
      const beideDunkel = y > 0 && y < hoehe
        && dunkleZellen.has(x + ',' + (y - 1))
        && dunkleZellen.has(x + ',' + y);
      const farbe = beideDunkel ? '#FFFFFF' : stil.farbe;
      segmentHinzufuegen(stil.breite, farbe, versatzX + x * k, py, versatzX + (x + 1) * k, py);
    }
  }

  gruppen.forEach(function (gruppe) {
    ctx.lineWidth = gruppe.breite;
    ctx.strokeStyle = gruppe.farbe;
    ctx.beginPath();
    gruppe.punkte.forEach(function (punkt) {
      ctx.moveTo(punkt[0], punkt[1]);
      ctx.lineTo(punkt[2], punkt[3]);
    });
    ctx.stroke();
  });
}

// Zeichnet das komplette Raster neu: weißer Hintergrund, dann alle gefüllten
// Kästchen aus leinwandZellen, zuletzt die Gitterlinien darüber (die halb-
// durchsichtigen Linien sollen ja auch auf farbigen Kästchen sichtbar bleiben).
function zeichneRasterInhalt() {
  const ctx = rasterCanvas.getContext('2d');
  const k = aktuelleKaestchenGroesse;

  ctx.clearRect(0, 0, rasterCanvas.width, rasterCanvas.height);

  // Ohne Vorlagenbild sind leere Kästchen weiß (wie bisher). Mit Vorlagenbild
  // bleibt der Hintergrund durchsichtig, damit man das Bild darunter durch
  // die leeren Kästchen hindurch sieht und nachzeichnen kann.
  if (!vorlagenBildAktiv) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rasterCanvas.width, rasterCanvas.height);
  }

  Object.keys(leinwandZellen).forEach(function (schluessel) {
    const teile = schluessel.split(',');
    const x = Number(teile[0]);
    const y = Number(teile[1]);
    ctx.fillStyle = leinwandZellen[schluessel];
    ctx.fillRect(x * k, y * k, k, k);
  });

  zeichneGitterlinien(ctx, aktuelleBreite, aktuelleHoehe, k, 0, 0, leinwandZellen);
}

/* --- Zoom (Schritt C6) ---
 * Formel und Tabelle aus raster-leinwand.md → Zoom: Basisgröße 20px bei 0%,
 * -100% = 5px, +100% = 80px. Math.max(2, …) verhindert eine Kästchengröße
 * von 0 oder negativ bei sehr weit heruntergezoomten großen Rastern. */
const zoomRegler = document.getElementById('zoom-regler');
const zoomAnzeige = document.getElementById('zoom-anzeige');

function berechneKaestchenGroesse(reglerWert) {
  const roh = KAESTCHEN_GROESSE_BASIS * Math.pow(4, reglerWert / 100);
  return Math.max(2, Math.round(roh));
}

// Wird sowohl vom Regler selbst als auch beim Öffnen einer neuen Leinwand
// (Zoom-Rücksetzung auf 0%) benutzt — daher als eigene Funktion statt nur
// im "input"-Ereignis.
function wendeZoomAn(reglerWert) {
  aktuelleKaestchenGroesse = berechneKaestchenGroesse(reglerWert);
  zoomAnzeige.textContent = reglerWert + ' % · ' + aktuelleKaestchenGroesse + ' px';

  const wrapper = document.getElementById('leinwand-gitter-wrapper');
  wrapper.style.gridTemplateColumns = '30px ' + (aktuelleBreite * aktuelleKaestchenGroesse) + 'px';
  wrapper.style.gridTemplateRows = '30px ' + (aktuelleHoehe * aktuelleKaestchenGroesse) + 'px';

  /* Ab Zoomstufe -10% (also -10 und weiter herausgezoomt) wird nur noch jede
   * 5. Zeile/Spalte beschriftet, sonst wird es zu eng (Magda, 30.07.2026).
   * Gilt bewusst nur im Editor — der PNG-Export benutzt immer die feste
   * Basisgröße und bleibt bei "jede Zeile", siehe exportiereAlsPng. */
  const beschriftungsSchritt = reglerWert <= -10 ? 5 : 1;
  zeichneNummerierungsleiste(document.getElementById('leinwand-spalten'), aktuelleBreite, aktuelleKaestchenGroesse, 'waagerecht', beschriftungsSchritt);
  zeichneNummerierungsleiste(document.getElementById('leinwand-zeilen'), aktuelleHoehe, aktuelleKaestchenGroesse, 'senkrecht', beschriftungsSchritt);
  dimensioniereRasterCanvas();
  zeichneRasterInhalt();
}

zoomRegler.addEventListener('input', function () {
  wendeZoomAn(Number(zoomRegler.value));
});

/* --- Rückgängig (Schritt C7) ---
 * Ein Schritt ist ein ganzer Strich (von Aufsetzen bis Loslassen) oder ein
 * Eimer-Klick, nicht einzelne Kästchen — deshalb wird der Schnappschuss
 * einmal am ANFANG von wendeMalwerkzeugAufEreignisAn/fuelleZusammenhaengende-
 * Flaeche genommen (siehe pointerdown weiter unten), nicht bei jeder Zelle. */
const UNDO_MAX_SCHRITTE = 40;
let undoStapel = [];

const rueckgaengigKnopf = document.getElementById('rueckgaengig-knopf');

function aktualisiereRueckgaengigKnopf() {
  rueckgaengigKnopf.disabled = undoStapel.length === 0;
}

function sichereUndoSchnappschuss() {
  undoStapel.push(JSON.parse(JSON.stringify(leinwandZellen)));
  if (undoStapel.length > UNDO_MAX_SCHRITTE) {
    undoStapel.shift(); // ältesten Schnappschuss verwerfen, wenn die Grenze überschritten wird
  }
  aktualisiereRueckgaengigKnopf();
  leinwandHatUngespeicherteAenderungen = true;
}

rueckgaengigKnopf.addEventListener('click', function () {
  if (undoStapel.length === 0) return;
  leinwandZellen = undoStapel.pop();
  zeichneRasterInhalt();
  aktualisiereRueckgaengigKnopf();
  leinwandHatUngespeicherteAenderungen = true;
});

function oeffneLeinwandEditor(breite, hoehe, titel) {
  document.getElementById('leinwand-editor-titel').textContent = titel;
  document.getElementById('leinwand-editor-groesse').textContent = breite + ' × ' + hoehe + ' Kästchen';

  aktuelleBreite = breite;
  aktuelleHoehe = hoehe;
  leinwandZellen = {};
  undoStapel = [];
  aktualisiereRueckgaengigKnopf();
  leinwandHatUngespeicherteAenderungen = false;

  // Eine id pro geöffneter Leinwand — Speichern schreibt darüber immer
  // denselben Projekt-Eintrag fort, statt bei jedem Klick ein neues Projekt
  // anzulegen (wichtig, sobald D3 bestehende Projekte zum Bearbeiten öffnet).
  aktuellesProjektId = crypto.randomUUID();
  aktuellesProjektTitel = titel;

  vorlagenBildAktiv = false;
  vorlagenBildElement.hidden = true;
  vorlagenBildElement.removeAttribute('src');
  vorlagenDateiFeld.value = '';

  zeichneEckfeld(document.getElementById('leinwand-ecke'));

  zoomRegler.value = 0;
  wendeZoomAn(0);

  zeigeAnsicht('leinwand-editor');
}

/* --- Speichern (Schritt C9) ---
 * Datenformat exakt wie im Umsetzungs-Handoff: cells als "x,y" → Hex-Map
 * (nur gefüllte Kästchen), thumb als 12×12-Vorschau (144 Hex-Werte). */
let aktuellesProjektId = null;
let aktuellesProjektTitel = '';

// 12×12-Vorschau per Nearest-Neighbor aus dem echten Raster abtasten.
function erzeugeVorschauSnapshot() {
  const thumb = [];
  for (let ty = 0; ty < 12; ty++) {
    for (let tx = 0; tx < 12; tx++) {
      const quellX = Math.floor((tx * aktuelleBreite) / 12);
      const quellY = Math.floor((ty * aktuelleHoehe) / 12);
      thumb.push(leinwandZellen[quellX + ',' + quellY] || '#FFFFFF');
    }
  }
  return thumb;
}

function speichereAktuellesProjekt() {
  const projekt = {
    id: aktuellesProjektId,
    title: aktuellesProjektTitel,
    width: aktuelleBreite,
    height: aktuelleHoehe,
    cells: Object.assign({}, leinwandZellen),
    thumb: erzeugeVorschauSnapshot(),
    updatedAt: new Date().toISOString(),
  };

  const projekte = Speicher.ladeProjekte();
  const index = projekte.findIndex(function (eintrag) { return eintrag.id === projekt.id; });
  if (index === -1) {
    projekte.push(projekt);
  } else {
    projekte[index] = projekt;
  }

  const ergebnis = Speicher.speichereProjekte(projekte);
  if (!ergebnis.ok) {
    // Speicher-voll-Fall fürs Raster-Leinwand-Projekt war ursprünglich nicht
    // Teil von C9 (die Fotos im Wollschrank sind der übliche Speicherfresser,
    // siehe B7) — seit code-review-2026-07-30.md → Tier 2, Punkt 4 zeigt auch
    // dieser Fehlschlag denselben Hinweis statt nur in der Konsole zu warnen.
    console.warn('Projekt konnte nicht gespeichert werden:', ergebnis.grund);
    zeigeSpeicherVollHinweis('Der Speicher ist voll — das Projekt konnte nicht gespeichert werden.');
    return;
  }

  leinwandHatUngespeicherteAenderungen = false;
  zeigeAnsicht('projekte');
}

document.getElementById('speichern-knopf').addEventListener('click', function () {
  speichereAktuellesProjekt();
});

/* --- Leinwand verlassen (Tier 2, Punkt 3 aus code-review-2026-07-30.md) ---
 * Die einzige Stelle, an der eine Ansicht gewechselt wird (siehe die
 * data-ansicht-Verdrahtung weiter oben) — prüft vorher, ob dabei eine
 * ungespeicherte Leinwand verlassen würde, und zeigt in dem Fall die Warnung
 * statt sofort zu wechseln. "Speichern" im Dialog nutzt dieselbe
 * speichereAktuellesProjekt() wie der normale Speichern-Knopf und landet
 * damit automatisch in der Projektübersicht — das ursprüngliche Ziel des
 * Klicks (z. B. "Wollschrank") spielt dann keine Rolle mehr. */
const leinwandVerlassenOverlay = document.getElementById('leinwand-verlassen-overlay');
let naechsteAnsichtNachVerlassen = null;

function versucheAnsichtZuWechseln(ziel) {
  const leinwandOffen = !document.getElementById('ansicht-leinwand-editor').hidden;
  if (leinwandOffen && leinwandHatUngespeicherteAenderungen) {
    naechsteAnsichtNachVerlassen = ziel;
    leinwandVerlassenOverlay.hidden = false;
    return;
  }
  zeigeAnsicht(ziel);
}

document.getElementById('leinwand-verlassen-bestaetigen').addEventListener('click', function () {
  leinwandVerlassenOverlay.hidden = true;
  const ziel = naechsteAnsichtNachVerlassen;
  naechsteAnsichtNachVerlassen = null;
  zeigeAnsicht(ziel);
});

document.getElementById('leinwand-verlassen-speichern').addEventListener('click', function () {
  leinwandVerlassenOverlay.hidden = true;
  naechsteAnsichtNachVerlassen = null;
  speichereAktuellesProjekt();
});

// Klick auf den abgedunkelten Hintergrund schließt den Dialog, ohne die
// Leinwand zu verlassen — wie bei allen anderen Overlays, hier zugleich das
// einzige "doch bleiben" (siehe Hinweis im HTML-Kommentar).
leinwandVerlassenOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === leinwandVerlassenOverlay) {
    leinwandVerlassenOverlay.hidden = true;
    naechsteAnsichtNachVerlassen = null;
  }
});

// Zusätzliches Sicherheitsnetz fürs Schließen des Browser-Tabs/Fensters — das
// native Overlay hier lässt sich nicht anpassen (Browser zeigen dafür immer
// ihren eigenen, nicht individualisierbaren Text), daher nur als Rückfallebene
// zusätzlich zum eigentlichen Dialog oben, der die App-interne Navigation abdeckt.
window.addEventListener('beforeunload', function (ereignis) {
  const leinwandOffen = !document.getElementById('ansicht-leinwand-editor').hidden;
  if (leinwandOffen && leinwandHatUngespeicherteAenderungen) {
    ereignis.preventDefault();
    ereignis.returnValue = '';
  }
});

/* --- Projektübersicht (Schritt D1 + D2 + D3) ---
 * Karten aus yarnpile.projects, neuestes zuerst; ohne gespeicherte Projekte
 * erscheint stattdessen der leere Zustand (wie beim Wollschrank, siehe
 * zeichneWollschrank()). Stift-Button öffnet das Detail-Overlay mit allen
 * Aktionen (Bearbeiten, Umbenennen, Duplizieren, Export, Löschen). */
const projekteLeer = document.getElementById('projekte-leer');
const projekteListeElement = document.getElementById('projekte-liste');

// Füllt einen Container mit dem 12×12-Vorschaubild aus dem gespeicherten
// thumb-Array (144 Hex-Werte, siehe erzeugeVorschauSnapshot()) — genutzt für
// die kleine Karten-Vorschau und das große Bild im Detail-Overlay.
function fuelleVorschauZellen(container, thumb) {
  container.innerHTML = '';
  thumb.forEach(function (hex) {
    const feld = document.createElement('div');
    feld.style.background = hex;
    container.appendChild(feld);
  });
}

function erzeugeProjektVorschau(thumb) {
  const vorschau = document.createElement('div');
  vorschau.className = 'projekt-karte-vorschau';
  fuelleVorschauZellen(vorschau, thumb);
  return vorschau;
}

function erzeugeProjektKarte(projekt) {
  const karte = document.createElement('article');
  karte.className = 'projekt-karte';

  const stift = document.createElement('button');
  stift.type = 'button';
  stift.className = 'stift-knopf';
  stift.setAttribute('aria-label', 'Projekt-Details anzeigen');
  stift.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path d="M4 20 L4.8 16.2 L15.5 5.5 a2 2 0 0 1 2.8 0 L19.5 6.7 a2 2 0 0 1 0 2.8 L8.8 20.2 Z M13.8 7.2 L16.8 10.2" />' +
    '</svg>';
  stift.addEventListener('click', function () {
    oeffneProjektDetailOverlay(projekt.id);
  });

  const titel = document.createElement('h3');
  titel.className = 'projekt-karte-titel';
  titel.textContent = projekt.title;

  const groesse = document.createElement('p');
  groesse.className = 'projekt-karte-groesse';
  groesse.textContent = projekt.width + '×' + projekt.height + ' Kästchen';

  const datum = document.createElement('p');
  datum.className = 'projekt-karte-datum';
  datum.textContent = new Date(projekt.updatedAt).toLocaleDateString('de-DE');

  const info = document.createElement('div');
  info.className = 'projekt-karte-info';
  info.append(titel, groesse, datum);

  karte.append(stift, erzeugeProjektVorschau(projekt.thumb), info);
  return karte;
}

// Gleiches Vorgehen wie passeWollKartenTitelAn() im Wollschrank-Abschnitt
// oben: bei langen Projekttiteln reicht die Karte sonst nicht bis zum
// Stift-Button, ohne dass sich Titel und Symbol überlappen.
const PROJEKT_TITEL_SCHRIFT_BASIS = 22; // Grundgröße aus .projekt-karte-titel
const PROJEKT_TITEL_SCHRIFT_MIN = 15;   // Fließtext-Mindestgröße, design-briefing.md
const PROJEKT_TITEL_ABSTAND_ZUM_STIFT = 10;

function passeProjektKartenTitelAn(karte) {
  const titel = karte.querySelector('.projekt-karte-titel');
  const stift = karte.querySelector('.stift-knopf');
  if (!titel || !stift) return;

  // Linke Kante des Titels hängt nicht von seiner Schriftgröße ab (Vorschau +
  // Abstand davor sind fest) — deshalb reicht eine einmalige Messung, bevor
  // überhaupt verkleinert wird. Reicht selbst die kleinste Schrift nicht,
  // übernimmt das per CSS gesetzte overflow/text-overflow: ellipsis (siehe
  // style.css) den Rest — der Kartentitel bleibt gekürzt mit "…", der volle
  // Titel ist weiterhin im Detail-Overlay einsehbar (dort ganz normaler
  // Umbruch statt Abschneiden, andere CSS-Klasse: .overlay-titel).
  const verfuegbareBreite = stift.getBoundingClientRect().left - titel.getBoundingClientRect().left - PROJEKT_TITEL_ABSTAND_ZUM_STIFT;
  titel.style.maxWidth = Math.max(0, verfuegbareBreite) + 'px';

  let groesse = PROJEKT_TITEL_SCHRIFT_BASIS;
  while (groesse > PROJEKT_TITEL_SCHRIFT_MIN && titel.scrollWidth > titel.clientWidth) {
    groesse -= 1;
    titel.style.fontSize = groesse + 'px';
  }
}

function zeichneProjekteListe() {
  const projekte = Speicher.ladeProjekte().slice().sort(function (a, b) {
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  const istLeer = projekte.length === 0;

  projekteLeer.hidden = !istLeer;
  projekteListeElement.hidden = istLeer;

  if (istLeer) return;

  projekteListeElement.innerHTML = '';
  projekte.forEach(function (projekt) {
    // Schritt aus code-review-2026-07-30.md → Tier 1, Punkt 2: ein einzelner
    // kaputter Eintrag (z. B. fehlendes/falsches thumb-Array aus einem alten
    // oder von Hand bearbeiteten Backup) darf nicht den Aufbau der gesamten
    // Liste abbrechen — dieser eine Eintrag wird übersprungen, der Rest der
    // Projektübersicht bleibt nutzbar.
    try {
      projekteListeElement.appendChild(erzeugeProjektKarte(projekt));
    } catch (fehler) {
      console.warn('Projekt-Karte konnte nicht erzeugt werden, wird übersprungen:', projekt && projekt.id, fehler);
    }
  });

  projekteListeElement.querySelectorAll('.projekt-karte').forEach(passeProjektKartenTitelAn);
}

// Öffnet ein gespeichertes Projekt im Editor — im Unterschied zu einer neuen
// Leinwand (Schritt C1) mit dessen vorhandenen Zellen statt leer, und
// speichert über dieselbe id weiter statt ein zweites Projekt anzulegen.
function oeffneProjektInEditor(projekt) {
  oeffneLeinwandEditor(projekt.width, projekt.height, projekt.title);
  aktuellesProjektId = projekt.id;
  leinwandZellen = Object.assign({}, projekt.cells);
  zeichneRasterInhalt();
}

function ermittleProjekt(id) {
  return Speicher.ladeProjekte().find(function (eintrag) { return eintrag.id === id; });
}

/* --- Detail-Overlay eines Projekts (Schritt D3) --- */
const projektDetailOverlay = document.getElementById('projekt-detail-overlay');
const projektDetailVorschau = document.getElementById('projekt-detail-vorschau');
const projektDetailTitel = document.getElementById('projekt-detail-titel');
const projektDetailGroesse = document.getElementById('projekt-detail-groesse');
const projektDetailDatum = document.getElementById('projekt-detail-datum');

// id des Projekts, das gerade im Detail-Overlay steht — wird von Umbenennen,
// Duplizieren, Export und Löschen gebraucht.
let angezeigtesProjektId = null;

function oeffneProjektDetailOverlay(id) {
  const projekt = ermittleProjekt(id);
  if (!projekt) return;

  angezeigtesProjektId = id;
  fuelleVorschauZellen(projektDetailVorschau, projekt.thumb);
  projektDetailTitel.textContent = projekt.title;
  projektDetailGroesse.textContent = projekt.width + '×' + projekt.height + ' Kästchen';
  projektDetailDatum.textContent = new Date(projekt.updatedAt).toLocaleDateString('de-DE');

  projektDetailOverlay.hidden = false;
}

function schliesseProjektDetailOverlay() {
  projektDetailOverlay.hidden = true;
  angezeigtesProjektId = null;
}

document.getElementById('projekt-detail-schliessen').addEventListener('click', schliesseProjektDetailOverlay);

// Klick auf den abgedunkelten Hintergrund schließt, Klick auf die Karte darin nicht.
projektDetailOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === projektDetailOverlay) schliesseProjektDetailOverlay();
});

// Großes Vorschaubild und "Zum Bearbeiten öffnen" lösen dieselbe Aktion aus
// (siehe projektuebersicht.md → Bekannter Stand: "Klick aufs Bild = direkt weiterbearbeiten").
function oeffneAngezeigtesProjektInEditor() {
  const projekt = ermittleProjekt(angezeigtesProjektId);
  if (!projekt) return;
  schliesseProjektDetailOverlay();
  oeffneProjektInEditor(projekt);
}

projektDetailVorschau.addEventListener('click', oeffneAngezeigtesProjektInEditor);
document.getElementById('projekt-detail-bearbeiten').addEventListener('click', oeffneAngezeigtesProjektInEditor);

/* --- Umbenennen --- */
const projektUmbenennenOverlay = document.getElementById('projekt-umbenennen-overlay');
const projektUmbenennenFormular = document.getElementById('projekt-umbenennen-formular');
const projektUmbenennenTitelFeld = document.getElementById('projekt-umbenennen-titel');

document.getElementById('projekt-detail-umbenennen').addEventListener('click', function () {
  const projekt = ermittleProjekt(angezeigtesProjektId);
  if (!projekt) return;
  projektUmbenennenTitelFeld.value = projekt.title;
  projektUmbenennenOverlay.hidden = false;
});

document.getElementById('projekt-umbenennen-abbrechen').addEventListener('click', function () {
  projektUmbenennenOverlay.hidden = true;
});

projektUmbenennenOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === projektUmbenennenOverlay) projektUmbenennenOverlay.hidden = true;
});

projektUmbenennenFormular.addEventListener('submit', function (ereignis) {
  ereignis.preventDefault();
  const neuerTitel = projektUmbenennenTitelFeld.value.trim();
  if (!neuerTitel) return;

  const projekte = Speicher.ladeProjekte();
  const projekt = projekte.find(function (eintrag) { return eintrag.id === angezeigtesProjektId; });
  if (!projekt) return;

  projekt.title = neuerTitel;
  projekt.updatedAt = new Date().toISOString();
  Speicher.speichereProjekte(projekte);

  projektUmbenennenOverlay.hidden = true;
  oeffneProjektDetailOverlay(projekt.id);
  zeichneProjekteListe();
});

/* --- Duplizieren ---
 * Standardname der Kopie: "Originaltitel (n)" — n zählt anhand aller
 * bestehenden Kopien mit demselben Basistitel hoch, damit auch das
 * Duplizieren einer bereits kopierten Karte nicht kollidiert. */
function ermittleBasistitel(titel) {
  const treffer = titel.match(/^(.*) \((\d+)\)$/);
  return treffer ? treffer[1] : titel;
}

function generiereDuplikatTitel(originalTitel, alleProjekte) {
  const basistitel = ermittleBasistitel(originalTitel);

  let hoechsteNummer = 0;
  alleProjekte.forEach(function (projekt) {
    const treffer = projekt.title.match(/^(.*) \((\d+)\)$/);
    if (treffer && treffer[1] === basistitel) {
      hoechsteNummer = Math.max(hoechsteNummer, Number(treffer[2]));
    }
  });

  return basistitel + ' (' + (hoechsteNummer + 1) + ')';
}

document.getElementById('projekt-detail-duplizieren').addEventListener('click', function () {
  const projekte = Speicher.ladeProjekte();
  const original = projekte.find(function (eintrag) { return eintrag.id === angezeigtesProjektId; });
  if (!original) return;

  const kopie = {
    id: crypto.randomUUID(),
    title: generiereDuplikatTitel(original.title, projekte),
    width: original.width,
    height: original.height,
    cells: Object.assign({}, original.cells),
    thumb: original.thumb.slice(),
    updatedAt: new Date().toISOString(),
  };

  projekte.push(kopie);
  Speicher.speichereProjekte(projekte);

  schliesseProjektDetailOverlay();
  zeichneProjekteListe();
});

/* --- Als PNG exportieren (direkt aus der Projektübersicht) ---
 * Detail-Overlay vorher schließen: es liegt im Markup nach png-export-overlay
 * und würde dessen Bestätigung sonst optisch verdecken (beide Overlays haben
 * denselben abgedunkelten Hintergrund). */
document.getElementById('projekt-detail-export').addEventListener('click', function () {
  const projekt = ermittleProjekt(angezeigtesProjektId);
  if (!projekt) return;
  schliesseProjektDetailOverlay();
  zeichnePngExport(projekt.width, projekt.height, projekt.cells, projekt.title);
});

/* --- Löschen ---
 * Eigenes Overlay statt Wiederverwendung von loeschen-overlay (Wollschrank),
 * dessen Wortlaut fest auf "Wolle" zugeschnitten ist. */
const projektLoeschenOverlay = document.getElementById('projekt-loeschen-overlay');

document.getElementById('projekt-detail-loeschen').addEventListener('click', function () {
  projektLoeschenOverlay.hidden = false;
});

document.getElementById('projekt-loeschen-abbrechen').addEventListener('click', function () {
  projektLoeschenOverlay.hidden = true;
});

projektLoeschenOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === projektLoeschenOverlay) projektLoeschenOverlay.hidden = true;
});

document.getElementById('projekt-loeschen-bestaetigen').addEventListener('click', function () {
  const projekteOhneGeloeschtes = Speicher.ladeProjekte().filter(function (eintrag) {
    return eintrag.id !== angezeigtesProjektId;
  });

  Speicher.speichereProjekte(projekteOhneGeloeschtes);
  projektLoeschenOverlay.hidden = true;
  schliesseProjektDetailOverlay();
  zeichneProjekteListe();
});

/* --- PNG-Export (Schritt C10) ---
 * Läuft über ein eigenes, unsichtbares Offscreen-Canvas statt über das
 * echte Editor-Canvas — so bleibt das Vorlagenbild automatisch außen vor
 * (es liegt nur im sichtbaren DOM, nie auf diesem Offscreen-Canvas) und
 * der Export hängt nicht vom aktuellen Zoom ab: feste Kästchengröße. */
const pngExportOverlay = document.getElementById('png-export-overlay');

// Macht aus einem Projekttitel einen Dateinamen ohne Sonderzeichen/Leerzeichen.
function dateinameFuerExport(titel) {
  const sichererTitel = (titel || 'Muster').replace(/[^\w-]+/g, '_');
  return 'yarnpile-' + sichererTitel + '.png';
}

/* Breite des Nummerierungsrands im Export — wie im Editor 30px, aber ohne die
 * beige Fläche dahinter (Magda-Entscheidung 30.07.2026): nur die Zahlen,
 * auf demselben weißen Hintergrund wie der Rest des Bildes. */
const EXPORT_LINEAL_BREITE = 30;

/* Nimmt Breite/Höhe/Zellen/Titel als Parameter statt der Editor-Globalen —
 * so kann sowohl der offene Editor (exportiereAlsPng) als auch die
 * Projektübersicht ein beliebiges gespeichertes Projekt direkt exportieren,
 * ohne es vorher öffnen zu müssen (Schritt D3). */
function zeichnePngExport(breite, hoehe, zellen, titel) {
  const k = KAESTCHEN_GROESSE_BASIS;

  const offscreen = document.createElement('canvas');
  offscreen.width = EXPORT_LINEAL_BREITE + breite * k;
  offscreen.height = EXPORT_LINEAL_BREITE + hoehe * k;
  const ctx = offscreen.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, offscreen.width, offscreen.height);

  Object.keys(zellen).forEach(function (schluessel) {
    const teile = schluessel.split(',');
    const x = Number(teile[0]);
    const y = Number(teile[1]);
    ctx.fillStyle = zellen[schluessel];
    ctx.fillRect(EXPORT_LINEAL_BREITE + x * k, EXPORT_LINEAL_BREITE + y * k, k, k);
  });

  zeichneGitterlinien(ctx, breite, hoehe, k, EXPORT_LINEAL_BREITE, EXPORT_LINEAL_BREITE, zellen);

  // Nummerierung wie im Editor, aber ohne die beige Lineal-Fläche dahinter —
  // nur die Zahlen auf dem weißen Hintergrund.
  ctx.fillStyle = '#6B5D4A';
  ctx.font = '10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let x = 1; x <= breite; x++) {
    ctx.fillText(String(x), EXPORT_LINEAL_BREITE + (x - 0.5) * k, EXPORT_LINEAL_BREITE / 2);
  }
  for (let y = 1; y <= hoehe; y++) {
    ctx.fillText(String(y), EXPORT_LINEAL_BREITE / 2, EXPORT_LINEAL_BREITE + (y - 0.5) * k);
  }

  const link = document.createElement('a');
  link.href = offscreen.toDataURL('image/png');
  link.download = dateinameFuerExport(titel);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  pngExportOverlay.hidden = false;
}

function exportiereAlsPng() {
  zeichnePngExport(aktuelleBreite, aktuelleHoehe, leinwandZellen, aktuellesProjektTitel);
}

document.getElementById('export-knopf').addEventListener('click', exportiereAlsPng);

document.getElementById('png-export-schliessen').addEventListener('click', function () {
  pngExportOverlay.hidden = true;
});

pngExportOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === pngExportOverlay) pngExportOverlay.hidden = true;
});

/* --- Vorlagenbild (Schritt C8) ---
 * Fest bei 75 % sichtbar (25 % transparent) hinter dem Raster, kein Regler —
 * siehe raster-leinwand.md → Bildvorlage – Ebenen-Konzept. Die Ausblendung
 * beim PNG-Export kommt erst in Schritt C10. */
const vorlagenBildElement = document.getElementById('leinwand-vorlage');
const vorlagenDateiFeld = document.getElementById('vorlage-datei');
let vorlagenBildAktiv = false;

document.getElementById('vorlage-waehlen-knopf').addEventListener('click', function () {
  vorlagenDateiFeld.click();
});

vorlagenDateiFeld.addEventListener('change', function () {
  const datei = vorlagenDateiFeld.files[0];
  if (!datei) return;

  const leser = new FileReader();

  leser.onload = function () {
    vorlagenBildElement.src = leser.result;
    vorlagenBildElement.hidden = false;
    vorlagenBildAktiv = true;
    zeichneRasterInhalt();
  };

  leser.onerror = function () {
    console.warn('Vorlagenbild konnte nicht gelesen werden.');
  };

  leser.readAsDataURL(datei);
});

/* --- Farbpalette (Schritt C4) ---
 * Exakte Werte aus raster-leinwand.md → Farbpalette (42 Farben), 6 Gruppen
 * à 7 Farben, bewusst kein freies Farbrad. */
const LEINWAND_FARBPALETTE = [
  { gruppe: 'Neutrale', farben: [['Weiß', '#FFFFFF'], ['Creme', '#EFE1C0'], ['Beige', '#E3D5B8'], ['Hellgrau', '#C9C7BE'], ['Grau', '#9B9B93'], ['Anthrazit', '#4A4A46'], ['Schwarz', '#1A1A1A']] },
  { gruppe: 'Braun-/Erdtöne', farben: [['Braun', '#7B5233'], ['Taupe', '#A68A6D'], ['Sand', '#D9C29B'], ['Karamell', '#C68B45'], ['Kupfer', '#B06A38'], ['Kastanie', '#6B3F2A'], ['Schokobraun', '#4A2E1F']] },
  { gruppe: 'Rot-/Orangetöne', farben: [['Rot', '#C1392B'], ['Kirschrot', '#A32424'], ['Bordeaux', '#6E2A34'], ['Koralle', '#E8735A'], ['Terracotta', '#C97B5B'], ['Orange', '#E07B39'], ['Apricot', '#F0B27A']] },
  { gruppe: 'Gelb-/Grüntöne', farben: [['Gelb', '#F7C600'], ['Warmgelb', '#E8A33D'], ['Zitronengelb', '#F5E050'], ['Olivgrün', '#6B7A3A'], ['Grün', '#4E8B5C'], ['Waldgrün', '#2E5233'], ['Mint', '#A8D5BA']] },
  { gruppe: 'Blau-/Türkistöne', farben: [['Blau', '#3A6EA5'], ['Marineblau', '#223A5E'], ['Himmelblau', '#7FB2D9'], ['Türkis', '#2E9E9E'], ['Petrol', '#2E6B6B'], ['Taubenblau', '#8FA8C4'], ['Eisblau', '#C9E4EF']] },
  { gruppe: 'Violett-/Rosatöne', farben: [['Violett', '#6B4C8A'], ['Flieder', '#A78BC4'], ['Lavendel', '#C9B8E0'], ['Rosa', '#E399B0'], ['Altrosa', '#D3A0A8'], ['Pink', '#D14D8A'], ['Puderrosa', '#F0D0D8']] },
];

// Für die kompakte Leiste in der Handyansicht: dieselben Hex-Werte wie in
// LEINWAND_FARBPALETTE (z. B. "Lila" = derselbe Ton wie "Violett" oben),
// nur als eine flache Liste von neun Grundfarben statt sechs Gruppen.
const LEINWAND_GRUNDFARBEN = [
  ['Weiß', '#FFFFFF'],
  ['Grau', '#9B9B93'],
  ['Schwarz', '#1A1A1A'],
  ['Rot', '#C1392B'],
  ['Orange', '#E07B39'],
  ['Gelb', '#F7C600'],
  ['Grün', '#4E8B5C'],
  ['Blau', '#3A6EA5'],
  ['Lila', '#6B4C8A'],
];

// Schwarz als Startfarbe: gut sichtbar auf weißem Grund, anders als Weiß
// wirkt ein erster Klick damit nicht wie ein versehentliches Radieren.
let aktiveFarbe = '#1A1A1A';

/* Bei sehr dunklen Farben (z. B. Schwarz) geht ein dunkler Rand optisch
 * unter — dort wird der Rand der aktiven Farbe stattdessen hell/weiß.
 * "Sehr dunkel" wird über die wahrgenommene Helligkeit (Luma) ermittelt,
 * statt einzelne Farben von Hand aufzulisten. */
const SCHWELLENWERT_DUNKEL = 0.3;

function ermittleHelligkeit(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function waehleFarbe(hex) {
  aktiveFarbe = hex;
  // Über data-hex statt der anklickten Schaltfläche selbst: dieselbe Farbe
  // kommt jetzt an mehreren Stellen vor (Menü, kompakte Leiste, Fenster mit
  // der vollständigen Palette) und soll überall gemeinsam als aktiv gelten.
  document.querySelectorAll('.farbfeld--aktiv').forEach(function (element) {
    element.classList.remove('farbfeld--aktiv');
  });
  document.querySelectorAll('.farbfeld[data-hex="' + hex + '"]').forEach(function (element) {
    element.classList.add('farbfeld--aktiv');
  });
}

function erzeugeFarbfeld(name, hex) {
  const feld = document.createElement('button');
  feld.type = 'button';
  feld.className = 'farbfeld';
  feld.style.background = hex;
  feld.title = name;
  feld.dataset.hex = hex;
  feld.setAttribute('aria-label', name);
  if (ermittleHelligkeit(hex) < SCHWELLENWERT_DUNKEL) {
    feld.classList.add('farbfeld--dunkler-untergrund');
  }
  if (hex === aktiveFarbe) {
    feld.classList.add('farbfeld--aktiv');
  }
  feld.addEventListener('click', function () {
    waehleFarbe(hex);
  });
  return feld;
}

function baueVollstaendigePalette(container) {
  LEINWAND_FARBPALETTE.forEach(function (gruppe) {
    const zeile = document.createElement('div');
    zeile.className = 'farbpalette-zeile';

    const gruppenname = document.createElement('p');
    gruppenname.className = 'farbpalette-gruppenname';
    gruppenname.textContent = gruppe.gruppe;
    zeile.appendChild(gruppenname);

    const felder = document.createElement('div');
    felder.className = 'farbpalette-felder';

    gruppe.farben.forEach(function (eintrag) {
      felder.appendChild(erzeugeFarbfeld(eintrag[0], eintrag[1]));
    });

    zeile.appendChild(felder);
    container.appendChild(zeile);
  });
}

// Vollständige Palette zweimal aufgebaut: einmal fest im Menü (Desktop),
// einmal im Fenster für die Handyansicht (Schritt farbpalette-overlay).
baueVollstaendigePalette(document.getElementById('farbpalette'));
baueVollstaendigePalette(document.getElementById('farbpalette-popup'));

/* --- Kompakte Farbleiste für die Handyansicht ---
 * Neun Grundfarben plus ein Knopf ("mehrfarbig"), der die vollständige
 * Palette in einem eigenen Fenster öffnet — ersetzt die vorherige
 * waagerecht scrollbare Farbpalette aus Schritt C11. */
(function baueKompaktePalette() {
  const container = document.getElementById('farbpalette-kompakt');

  LEINWAND_GRUNDFARBEN.forEach(function (eintrag) {
    container.appendChild(erzeugeFarbfeld(eintrag[0], eintrag[1]));
  });

  const mehrKnopf = document.createElement('button');
  mehrKnopf.type = 'button';
  mehrKnopf.className = 'farbfeld farbfeld-mehrfarbig';
  mehrKnopf.title = 'Weitere Farben';
  mehrKnopf.setAttribute('aria-label', 'Weitere Farben');
  mehrKnopf.addEventListener('click', function () {
    farbpaletteOverlay.hidden = false;
  });
  container.appendChild(mehrKnopf);
})();

const farbpaletteOverlay = document.getElementById('farbpalette-overlay');

document.getElementById('farbpalette-schliessen').addEventListener('click', function () {
  farbpaletteOverlay.hidden = true;
});

farbpaletteOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === farbpaletteOverlay) farbpaletteOverlay.hidden = true;
});

// Eine Farbe im Fenster gewählt → Fenster schließt gleich mit, statt eine
// weitere Bestätigung zu verlangen (der Knopf "Schließen" bleibt für den
// Fall, dass man ohne Auswahl wieder zurück will).
document.getElementById('farbpalette-popup').addEventListener('click', function (ereignis) {
  if (ereignis.target.classList.contains('farbfeld')) {
    farbpaletteOverlay.hidden = true;
  }
});

/* --- Werkzeugwahl (Schritt C5) --- */
const leinwandScroll = document.querySelector('.leinwand-scroll');
let aktivesWerkzeug = 'stift';

document.querySelectorAll('.werkzeug-knopf').forEach(function (knopf) {
  knopf.addEventListener('click', function () {
    aktivesWerkzeug = knopf.dataset.werkzeug;

    document.querySelectorAll('.werkzeug-knopf').forEach(function (element) {
      element.classList.toggle('werkzeug-knopf--aktiv', element === knopf);
    });
    rasterCanvas.classList.toggle('leinwand-raster--verschieben', aktivesWerkzeug === 'verschieben');
  });
});

/* --- Werkzeuge Stift, Radierer, Eimer, Verschieben (Schritt C3 + C5) ---
 * Pointer Events statt Maus-Events, weil die damit sowohl Maus als auch
 * Touch in einem einzigen Code-Pfad abdecken (siehe technische-empfehlung.md).
 * setPointerCapture sorgt dafür, dass eine "gedrückt gehalten"-Bewegung auch
 * dann noch beim Canvas ankommt, wenn der Zeiger kurz über den Rand
 * hinausrutscht — wichtig sowohl beim Malen als auch beim Verschieben. */
let zeigerMaltGerade = false;
let verschiebenStart = null;

function zellKoordinateAusEreignis(ereignis) {
  return {
    x: Math.floor(ereignis.offsetX / aktuelleKaestchenGroesse),
    y: Math.floor(ereignis.offsetY / aktuelleKaestchenGroesse),
  };
}

function istZelleImRaster(x, y) {
  return x >= 0 && x < aktuelleBreite && y >= 0 && y < aktuelleHoehe;
}

// Stift und Radierer teilen sich diese Funktion: Stift trägt die aktive
// Farbe ein, Radierer entfernt den Eintrag wieder (= leer/transparent,
// nicht "weiß" — ein bewusst weiß gemaltes Kästchen bleibt sonst nicht von
// einem radierten zu unterscheiden).
function wendeMalwerkzeugAufEreignisAn(ereignis) {
  const zelle = zellKoordinateAusEreignis(ereignis);
  if (!istZelleImRaster(zelle.x, zelle.y)) return;

  const schluessel = zelle.x + ',' + zelle.y;
  if (aktivesWerkzeug === 'radierer') {
    delete leinwandZellen[schluessel];
  } else {
    leinwandZellen[schluessel] = aktiveFarbe;
  }
  zeichneRasterInhalt();
}

// Eimer: klassisches Flood-Fill über die 4er-Nachbarschaft (oben/unten/
// links/rechts, nicht diagonal). Läuft als Breadth-First-Suche über eine
// Warteschlange, damit auch sehr große zusammenhängende Flächen nicht den
// Aufruf-Stapel sprengen (was bei einer rekursiven Lösung passieren könnte).
function fuelleZusammenhaengendeFlaeche(startX, startY) {
  if (!istZelleImRaster(startX, startY)) return;

  const startSchluessel = startX + ',' + startY;
  const zielFarbe = leinwandZellen[startSchluessel]; // undefined = leeres Kästchen
  if (zielFarbe === aktiveFarbe) return; // schon diese Farbe — nichts zu tun

  const warteschlange = [[startX, startY]];
  const besucht = new Set([startSchluessel]);

  while (warteschlange.length > 0) {
    const zelle = warteschlange.shift();
    const x = zelle[0];
    const y = zelle[1];
    leinwandZellen[x + ',' + y] = aktiveFarbe;

    [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].forEach(function (nachbar) {
      const nx = nachbar[0];
      const ny = nachbar[1];
      if (!istZelleImRaster(nx, ny)) return;

      const nSchluessel = nx + ',' + ny;
      if (besucht.has(nSchluessel)) return;
      if (leinwandZellen[nSchluessel] !== zielFarbe) return;

      besucht.add(nSchluessel);
      warteschlange.push([nx, ny]);
    });
  }

  zeichneRasterInhalt();
}

rasterCanvas.addEventListener('pointerdown', function (ereignis) {
  rasterCanvas.setPointerCapture(ereignis.pointerId);

  if (aktivesWerkzeug === 'verschieben') {
    verschiebenStart = {
      x: ereignis.clientX,
      y: ereignis.clientY,
      scrollLeft: leinwandScroll.scrollLeft,
      scrollTop: leinwandScroll.scrollTop,
    };
    return;
  }

  if (aktivesWerkzeug === 'eimer') {
    sichereUndoSchnappschuss();
    const zelle = zellKoordinateAusEreignis(ereignis);
    fuelleZusammenhaengendeFlaeche(zelle.x, zelle.y);
    return;
  }

  sichereUndoSchnappschuss();
  zeigerMaltGerade = true;
  wendeMalwerkzeugAufEreignisAn(ereignis);
});

rasterCanvas.addEventListener('pointermove', function (ereignis) {
  if (aktivesWerkzeug === 'verschieben') {
    if (!verschiebenStart) return;
    leinwandScroll.scrollLeft = verschiebenStart.scrollLeft - (ereignis.clientX - verschiebenStart.x);
    leinwandScroll.scrollTop = verschiebenStart.scrollTop - (ereignis.clientY - verschiebenStart.y);
    return;
  }

  if (!zeigerMaltGerade) return;
  wendeMalwerkzeugAufEreignisAn(ereignis);
});

rasterCanvas.addEventListener('pointerup', function () {
  zeigerMaltGerade = false;
  verschiebenStart = null;
});

rasterCanvas.addEventListener('pointercancel', function () {
  zeigerMaltGerade = false;
  verschiebenStart = null;
});

/* --- Backup: Sichern & Wiederherstellen (Schritte D4-D6) ---
 * Die beiden Knöpfe aus Phase A3 (Startseite) sind der einzige Ort im ganzen
 * Programm, an dem Sichern/Einspielen ausgelöst wird (siehe speicherprinzip.md
 * → "Wo das auf dem Startbildschirm auftaucht") — D4/D5 werden deshalb direkt
 * an sie angeschlossen, es gibt keine zweite, separate Stelle zum Verknüpfen. */

// "2026-07-30" für den Dateinamen (siehe technische-empfehlung.md → Backup/Import).
function heutigesDatumFuerDateiname() {
  const jetzt = new Date();
  const jahr = jetzt.getFullYear();
  const monat = String(jetzt.getMonth() + 1).padStart(2, '0');
  const tag = String(jetzt.getDate()).padStart(2, '0');
  return jahr + '-' + monat + '-' + tag;
}

/* --- Backup herunterladen (Schritt D4) --- */
const backupDownloadOverlay = document.getElementById('backup-download-overlay');
const backupDownloadDateiname = document.getElementById('backup-download-dateiname');

document.getElementById('backup-herunterladen-knopf').addEventListener('click', function () {
  const backup = {
    schemaVersion: Speicher.SCHEMA_VERSION,
    projects: Speicher.ladeProjekte(),
    yarns: Speicher.ladeWolle(),
    meta: Speicher.ladeMeta(),
  };

  const dateiname = 'yarnpile-backup-' + heutigesDatumFuerDateiname() + '.json';
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = dateiname;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  backupDownloadDateiname.textContent = 'Gespeichert als „' + dateiname + '".';
  backupDownloadOverlay.hidden = false;
});

document.getElementById('backup-download-schliessen').addEventListener('click', function () {
  backupDownloadOverlay.hidden = true;
});

backupDownloadOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === backupDownloadOverlay) backupDownloadOverlay.hidden = true;
});

/* --- Backup hochladen (Schritt D5) ---
 * Reihenfolge laut Plan: Datei einlesen → gegen Pflichtfelder/schemaVersion
 * prüfen → nur bei Erfolg die Sicherheitsabfrage zeigen → erst nach deren
 * Bestätigung ersetzen (kein Zusammenführen mit den vorhandenen Daten). */
const backupUploadOverlay = document.getElementById('backup-upload-overlay');
const backupDateiFeld = document.getElementById('backup-datei-feld');
const backupFehlerHinweis = document.getElementById('backup-fehler-hinweis');
let backupFehlerTimer = null;
let eingelesenesBackup = null;

/* --- Popup "Datei nicht zulässig" (Schritt aus code-review-2026-07-30.md
 * → Tier 1, Punkt 1) — eigenes Overlay statt des Fehlerhinweis-Banners
 * (backupFehlerHinweis), weil es sich um einen eigenständigen Ablehnungsgrund
 * handelt (unzulässiger Fotoinhalt), nicht um einen Format-/Versionsfehler. */
const backupFotoUnzulaessigOverlay = document.getElementById('backup-foto-unzulaessig-overlay');

document.getElementById('backup-foto-unzulaessig-schliessen').addEventListener('click', function () {
  backupFotoUnzulaessigOverlay.hidden = true;
});

backupFotoUnzulaessigOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === backupFotoUnzulaessigOverlay) backupFotoUnzulaessigOverlay.hidden = true;
});

function zeigeBackupFehler(text) {
  backupFehlerHinweis.textContent = text;
  backupFehlerHinweis.hidden = false;
  clearTimeout(backupFehlerTimer);
  backupFehlerTimer = setTimeout(function () {
    backupFehlerHinweis.hidden = true;
  }, 6000);
}

backupFehlerHinweis.addEventListener('click', function () {
  backupFehlerHinweis.hidden = true;
  clearTimeout(backupFehlerTimer);
});

// Prüft nur die Grundform (Pflichtfelder) — keine tiefe Validierung der
// einzelnen Projekte/Wolleinträge, siehe technische-empfehlung.md →
// Backup/Import. Die schemaVersion selbst prüft pruefeUndMigriere() weiter
// unten, weil sie bei unbekannter Version einen eigenen, genaueren Hinweis
// braucht statt nur "keine gültige Sicherung".
function hatBackupPflichtfelder(daten) {
  return !!daten
    && typeof daten === 'object'
    && Array.isArray(daten.projects)
    && Array.isArray(daten.yarns)
    && typeof daten.meta === 'object' && daten.meta !== null;
}

// Zusätzlich zur Grobstruktur (siehe hatBackupPflichtfelder): kein
// yarns-Eintrag darf ein photo-Feld haben, das keine echte data:-URL ist
// (siehe code-review-2026-07-30.md → Tier 1, Punkt 1, und istGueltigeFotoDataUrl()
// weiter oben) — sonst könnte eine eingeschleuste externe Adresse beim
// späteren Anzeigen der Wolle einen Netzwerk-Request auslösen.
function hatNurGueltigeFotos(daten) {
  return daten.yarns.every(function (eintrag) {
    const photo = eintrag ? eintrag.photo : undefined;
    return photo === null || photo === undefined || istGueltigeFotoDataUrl(photo);
  });
}

/* --- Migrationsgerüst (Schritt F3) ---
 * Aktuell gibt es nur schemaVersion 1, deshalb migriert hier noch nichts
 * wirklich — die Kette ist bewusst schon vorbereitet, damit ein künftiger
 * migrateV1toV2() hier ergänzt werden kann, ohne die Aufrufer (Backup-Import,
 * künftig auch das normale Laden) anfassen zu müssen. Siehe technische-
 * empfehlung.md → Datenmodell. */
const SCHEMA_MIGRATIONEN = {
  // 1: migrateV1toV2,
};

// Prüft die schemaVersion eines geladenen Datensatzes und wendet, falls
// nötig und vorhanden, die passende Migrationskette an. Ergebnis immer
// { ok: true, daten } oder { ok: false, hinweis } — nie ein Absturz bei
// unbekannter oder fehlender Version.
function pruefeUndMigriere(daten) {
  const version = daten ? daten.schemaVersion : undefined;

  if (typeof version !== 'number') {
    return { ok: false, hinweis: 'Diese Datei hat keine erkennbare Versionsangabe.' };
  }
  if (version === Speicher.SCHEMA_VERSION) {
    return { ok: true, daten: daten };
  }
  if (version > Speicher.SCHEMA_VERSION) {
    return { ok: false, hinweis: 'Diese Datei stammt aus einer neueren Yarnpile-Version und kann hier nicht eingelesen werden.' };
  }

  let aktuelleDaten = daten;
  for (let v = version; v < Speicher.SCHEMA_VERSION; v++) {
    const migriere = SCHEMA_MIGRATIONEN[v];
    if (!migriere) {
      return { ok: false, hinweis: 'Diese Datei stammt aus einer älteren Yarnpile-Version, die noch nicht automatisch aktualisiert werden kann.' };
    }
    aktuelleDaten = migriere(aktuelleDaten);
  }
  return { ok: true, daten: aktuelleDaten };
}

document.getElementById('backup-hochladen-knopf').addEventListener('click', function () {
  backupDateiFeld.click();
});

backupDateiFeld.addEventListener('change', function () {
  const datei = backupDateiFeld.files[0];
  backupDateiFeld.value = '';
  if (!datei) return;

  const leser = new FileReader();
  leser.onload = function () {
    let daten;
    try {
      daten = JSON.parse(leser.result);
    } catch (fehler) {
      zeigeBackupFehler('Diese Datei ist keine gültige Yarnpile-Sicherung.');
      return;
    }

    if (!hatBackupPflichtfelder(daten)) {
      zeigeBackupFehler('Diese Datei ist keine gültige Yarnpile-Sicherung.');
      return;
    }

    if (!hatNurGueltigeFotos(daten)) {
      backupFotoUnzulaessigOverlay.hidden = false;
      return;
    }

    const versionsErgebnis = pruefeUndMigriere(daten);
    if (!versionsErgebnis.ok) {
      zeigeBackupFehler(versionsErgebnis.hinweis);
      return;
    }

    eingelesenesBackup = versionsErgebnis.daten;
    backupUploadOverlay.hidden = false;
  };
  leser.readAsText(datei);
});

document.getElementById('backup-upload-abbrechen').addEventListener('click', function () {
  backupUploadOverlay.hidden = true;
  eingelesenesBackup = null;
});

backupUploadOverlay.addEventListener('click', function (ereignis) {
  if (ereignis.target === backupUploadOverlay) {
    backupUploadOverlay.hidden = true;
    eingelesenesBackup = null;
  }
});

document.getElementById('backup-upload-bestaetigen').addEventListener('click', function () {
  if (!eingelesenesBackup) return;

  Speicher.speichereProjekte(eingelesenesBackup.projects);
  Speicher.speichereWolle(eingelesenesBackup.yarns);
  Speicher.speichereMeta(eingelesenesBackup.meta);

  eingelesenesBackup = null;
  backupUploadOverlay.hidden = true;
});

zeigeAnsicht('start');
