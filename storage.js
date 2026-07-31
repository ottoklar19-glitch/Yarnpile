/* storage.js — die EINZIGE Stelle, an der Yarnpile in den Browser-Speicher schreibt.
 *
 * Warum an einer einzigen Stelle?
 * Falls Yarnpile später doch einen Server bekommt, muss nur diese Datei geändert werden
 * und nicht zwanzig Stellen im ganzen Programm.
 * Siehe mein-projekt/technik/speicherprinzip.md → "Bauweise für später".
 *
 * REGEL: Nirgends sonst im Code localStorage.setItem / localStorage.getItem benutzen —
 * immer über Speicher.* gehen.
 */

const Speicher = (function () {
  // Version des Speicherformats. Ändert sich das Format später, wird diese Zahl erhöht
  // und beim Laden geprüft (Phase F3).
  const SCHEMA_VERSION = 1;

  // Die drei Schubladen im Browser-Speicher (laut Umsetzungs-Handoff).
  const SCHLUESSEL = {
    projekte: 'yarnpile.projects',
    wolle: 'yarnpile.yarns',
    meta: 'yarnpile.meta',
  };

  // Liest einen Eintrag. Ist nichts gespeichert oder ist der Inhalt kaputt,
  // kommt der Standardwert zurück, statt dass die Seite abstürzt.
  function lesen(schluessel, standardwert) {
    try {
      const rohtext = localStorage.getItem(schluessel);
      if (rohtext === null) return standardwert;
      return JSON.parse(rohtext);
    } catch (fehler) {
      console.warn('Speicher: "' + schluessel + '" konnte nicht gelesen werden.', fehler);
      return standardwert;
    }
  }

  // Wie lesen(), garantiert aber eine Liste. Steht im Speicher versehentlich
  // etwas anderes (z. B. von Hand hineingeschrieben), gibt es eine leere Liste
  // statt eines Fehlers weiter unten im Programm.
  function listeLesen(schluessel) {
    const wert = lesen(schluessel, []);
    if (!Array.isArray(wert)) {
      console.warn('Speicher: "' + schluessel + '" ist keine Liste. Wird als leer behandelt.');
      return [];
    }
    return wert;
  }

  // Schreibt einen Eintrag. Rückgabe: { ok: true } oder { ok: false, grund: 'speicher-voll' }.
  // Der Fall "Speicher voll" tritt vor allem bei Wollschrank-Fotos auf und wird dort
  // sichtbar behandelt (Phase B7) — deshalb kein stiller Absturz, sondern eine Antwort.
  function schreiben(schluessel, wert) {
    try {
      localStorage.setItem(schluessel, JSON.stringify(wert));
      return { ok: true };
    } catch (fehler) {
      console.warn('Speicher: "' + schluessel + '" konnte nicht geschrieben werden.', fehler);
      return { ok: false, grund: 'speicher-voll', fehler: fehler };
    }
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,

    // Projekte (gezeichnete Muster)
    ladeProjekte: function () {
      return listeLesen(SCHLUESSEL.projekte);
    },
    speichereProjekte: function (liste) {
      return schreiben(SCHLUESSEL.projekte, liste);
    },

    // Wollschrank
    ladeWolle: function () {
      return listeLesen(SCHLUESSEL.wolle);
    },
    speichereWolle: function (liste) {
      return schreiben(SCHLUESSEL.wolle, liste);
    },

    // Kleinigkeiten, die sich Yarnpile merken muss (z. B. Zähler für "Unbenannt 1, 2, 3 …")
    ladeMeta: function () {
      return lesen(SCHLUESSEL.meta, { schemaVersion: SCHEMA_VERSION, counterUnbenannt: 0 });
    },
    speichereMeta: function (meta) {
      return schreiben(SCHLUESSEL.meta, meta);
    },
  };
})();
