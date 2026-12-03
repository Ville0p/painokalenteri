// Google-kirjautuminen ja merkintöjen synkronointi Firestoreen.
// Tämä tiedosto (ja Firebase) ladataan vain, kun käyttäjä kirjautuu tai on aiemmin kirjautunut.
// Tietokanta: kayttajat/{uid} = { avain: {suola, tarkiste}, merkinnat: {tunniste: salattu}, muokattu }
// Merkinnät salataan laitteella käyttäjän salauslauseella (salaus.js) ennen lähettämistä, joten
// pilvessä ei ole luettavana painoja eikä päivämääriä. Säännöt (firestore.rules) sallivat lisäksi
// jokaiselle vain oman dokumenttinsa.

import * as S from './salaus.js';

// Firebase-konsoli → Project settings → Your apps → firebaseConfig (julkisia tietoja; suojana säännöt)
const ASETUKSET = {
  apiKey: 'AIzaSyCUcT8vUF8dZTsFvVRPhjBBUscbT_ZZqhE',
  authDomain: 'painokalenteri.firebaseapp.com',
  projectId: 'painokalenteri',
  storageBucket: 'painokalenteri.firebasestorage.app',
  messagingSenderId: '868235996571',
  appId: '1:868235996571:web:6036a87f089bf79b17853e',
};

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';
export const kaytossa = !!ASETUKSET;

let app, auth, db, au, fs, fa, ref;
let lopetaKuuntelu = null;
let k = null; // salausavaimet

async function alusta() {
  if (app) return;
  [fa, au, fs] = await Promise.all([
    import(`${SDK}firebase-app.js`),
    import(`${SDK}firebase-auth.js`),
    import(`${SDK}firebase-firestore.js`),
  ]);
  app = fa.initializeApp(ASETUKSET);
  auth = au.getAuth(app);
  auth.languageCode = document.documentElement.lang; // fi tai en
  // Offline-välimuisti: muutokset odottavat verkkoa ja lähtevät, kun yhteys palaa.
  db = fs.initializeFirestore(app, {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
  });
}

function kayttajaksi(u) {
  ref = fs.doc(db, 'kayttajat', u.uid);
  return { uid: u.uid, email: u.email };
}

// Aiemmin kirjautunut käyttäjä (Firebase muistaa istunnon) tai null.
export async function nykyinenKayttaja() {
  if (!kaytossa) return null;
  await alusta();
  await auth.authStateReady();
  return auth.currentUser ? kayttajaksi(auth.currentUser) : null;
}

export async function kirjaudu() {
  await alusta();
  const tarjoaja = new au.GoogleAuthProvider();
  tarjoaja.setCustomParameters({ prompt: 'select_account' });
  const { user } = await au.signInWithPopup(auth, tarjoaja);
  return kayttajaksi(user);
}

// Pilven dokumentti palvelimelta (ei välimuistista), jotta yhdistäminen tehdään tuoreeseen dataan.
export async function lue() {
  const s = await fs.getDocFromServer(ref);
  return s.exists() ? s.data() : null;
}

// ---- Salauslause ----

// Uusi salauslause: palauttaa { raaka, avain: {suola, tarkiste} }.
export async function uusiAvain(lause) {
  const suola = S.uusiSuola();
  const raaka = await S.johdaAvain(lause, suola);
  return { raaka, avain: { suola, tarkiste: await S.teeTarkiste(await S.avaimet(raaka)) } };
}

// Olemassa oleva salauslause: palauttaa avaimen tai null, jos lause on väärä.
export async function avaaAvain(lause, avain) {
  const raaka = await S.johdaAvain(lause, avain.suola);
  return (await S.tarkista(await S.avaimet(raaka), avain.tarkiste)) ? raaka : null;
}

export async function asetaAvain(raaka) {
  k = await S.avaimet(raaka);
}

// Purkaa pilven merkinnät: { painot, liikunta }. Null, jos dokumentti on salattu eri avaimella.
export async function puraKaikki(data) {
  if (!data?.avain || !(await S.tarkista(k, data.avain.tarkiste))) return null;
  const painot = {}, liikunta = {};
  for (const teksti of Object.values(data.merkinnat || {})) {
    try {
      const { l, a, v } = await S.pura(k, teksti);
      if (l === 'p') painot[a] = v; else if (l === 'l') liikunta[a] = v;
    } catch { /* vioittunut merkintä ohitetaan */ }
  }
  return { painot, liikunta };
}

const merkinta = async (laji, a, arvo) =>
  [await S.kenttanimi(k, laji, a), await S.salaa(k, { l: laji === 'painot' ? 'p' : 'l', a, v: arvo })];

// Korvaa koko dokumentin (myös mahdolliset vanhat salaamattomat kentät).
export async function kirjoitaKaikki(avain, { painot, liikunta }) {
  const parit = await Promise.all([
    ...Object.entries(painot).map(([a, v]) => merkinta('painot', a, v)),
    ...Object.entries(liikunta).map(([a, v]) => merkinta('liikunta', a, v)),
  ]);
  return fs.setDoc(ref, { avain, merkinnat: Object.fromEntries(parit), muokattu: fs.serverTimestamp() });
}

// Yksittäiset muutokset kenttäkohtaisesti, jotta kahden laitteen muutokset eivät jyrää toisiaan.
export async function kirjaa(muutokset) {
  const parit = [];
  for (const [laji, a, arvo] of muutokset) {
    if (arvo == null) parit.push(new fs.FieldPath('merkinnat', await S.kenttanimi(k, laji, a)), fs.deleteField());
    else {
      const [nimi, teksti] = await merkinta(laji, a, arvo);
      parit.push(new fs.FieldPath('merkinnat', nimi), teksti);
    }
  }
  return fs.updateDoc(ref, ...parit, 'muokattu', fs.serverTimestamp());
}

export function kuuntele(kasittele) {
  lopetaKuuntelu?.();
  lopetaKuuntelu = fs.onSnapshot(ref, (s) => { if (s.exists()) kasittele(s.data()); }, () => {});
}

// Uloskirjautuminen poistaa myös Firebasen välimuistin tältä laitteelta.
// Merkinnät jäävät sovelluksen omaan tallennukseen (käyttäjän valinta).
export async function ulos() {
  lopetaKuuntelu?.();
  lopetaKuuntelu = null;
  await au.signOut(auth);
  await fs.terminate(db);
  await fs.clearIndexedDbPersistence(db).catch(() => {});
  await fa.deleteApp(app);
  app = auth = db = ref = k = null;
}
