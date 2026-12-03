// Google-kirjautuminen ja merkintöjen synkronointi Firestoreen.
// Tämä tiedosto (ja Firebase) ladataan vain, kun käyttäjä kirjautuu tai on aiemmin kirjautunut.
// Tietokanta: kayttajat/{uid} = { painot: {pvm: kg}, liikunta: {pvm: true}, muokattu }
// Säännöt (firestore.rules) sallivat jokaiselle vain oman dokumenttinsa.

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

async function alusta() {
  if (app) return;
  [fa, au, fs] = await Promise.all([
    import(`${SDK}firebase-app.js`),
    import(`${SDK}firebase-auth.js`),
    import(`${SDK}firebase-firestore.js`),
  ]);
  app = fa.initializeApp(ASETUKSET);
  auth = au.getAuth(app);
  auth.languageCode = 'fi';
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

// Pilven merkinnät palvelimelta (ei välimuistista), jotta yhdistäminen tehdään tuoreeseen dataan.
export async function lue() {
  const s = await fs.getDocFromServer(ref);
  return s.exists() ? s.data() : null;
}

export function kirjoitaKaikki({ painot, liikunta }) {
  return fs.setDoc(ref, { painot, liikunta, muokattu: fs.serverTimestamp() });
}

// Yksittäiset muutokset kenttäkohtaisesti, jotta kahden laitteen muutokset eivät jyrää toisiaan.
export function kirjaa(muutokset) {
  const parit = muutokset.flatMap(([laji, a, arvo]) => [new fs.FieldPath(laji, a), arvo ?? fs.deleteField()]);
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
  app = auth = db = ref = null;
}
