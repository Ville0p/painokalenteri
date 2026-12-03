// Päästä päähän -salaus: merkinnät salataan laitteella käyttäjän salauslauseella ennen pilveen
// lähettämistä. Pilvessä (ja Firebase-konsolissa) on vain salattua tekstiä, jota ei voi lukea ilman
// salauslausetta – ei myöskään sovelluksen ylläpitäjä.
//
// Salauslauseesta johdetaan PBKDF2:lla (SHA-256, 600 000 kierrosta, satunnainen suola) 512 bittiä:
// 256 bittiä AES-GCM-salaukseen ja 256 bittiä HMAC-avaimeksi, jolla päivämäärät muutetaan
// kenttänimiksi (pilvestä ei siis näe edes punnituspäiviä).

const KIERROKSET = 600000;
const TARKISTE = 'painokalenteri';
const koodaa = new TextEncoder();
const avaa = new TextDecoder();

const b64 = (tavut) => btoa(String.fromCharCode(...tavut));
const tavuiksi = (teksti) => Uint8Array.from(atob(teksti), (c) => c.charCodeAt(0));

export const uusiSuola = () => b64(crypto.getRandomValues(new Uint8Array(16)));

// Palauttaa avaimen tallennettavassa muodossa (base64), jotta salauslausetta ei kysytä joka kerta.
export async function johdaAvain(lause, suola) {
  const pohja = await crypto.subtle.importKey('raw', koodaa.encode(lause.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bitit = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: tavuiksi(suola), iterations: KIERROKSET }, pohja, 512);
  return b64(new Uint8Array(bitit));
}

export async function avaimet(raaka) {
  const t = tavuiksi(raaka);
  return {
    aes: await crypto.subtle.importKey('raw', t.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    mac: await crypto.subtle.importKey('raw', t.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  };
}

export async function salaa(k, arvo) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salattu = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.aes, koodaa.encode(JSON.stringify(arvo))));
  const kaikki = new Uint8Array(iv.length + salattu.length);
  kaikki.set(iv);
  kaikki.set(salattu, iv.length);
  return b64(kaikki);
}

// Heittää virheen, jos avain on väärä tai teksti on muuttunut.
export async function pura(k, teksti) {
  const t = tavuiksi(teksti);
  const selko = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: t.slice(0, 12) }, k.aes, t.slice(12));
  return JSON.parse(avaa.decode(selko));
}

// Pilven kenttänimi merkinnälle: HMAC(laji:päivä), josta päivää ei voi päätellä.
export async function kenttanimi(k, laji, paiva) {
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k.mac, koodaa.encode(`${laji}:${paiva}`)));
  return [...s.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const teeTarkiste = (k) => salaa(k, TARKISTE);

export async function tarkista(k, tarkiste) {
  try { return (await pura(k, tarkiste)) === TARKISTE; }
  catch { return false; }
}
