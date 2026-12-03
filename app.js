// Painokalenteri: merkinnät tallentuvat tämän laitteen selaimeen (localStorage).
// Painot: { "2026-12-02": 82.4, ... }, liikunta: { "2026-12-01": true, ... }
// Kirjautuessa (pilvi.js) samat merkinnät synkronoidaan lisäksi Firestoreen salattuina.

const AVAIN = 'painokalenteri.painot';
const LIIKUNTA_AVAIN = 'painokalenteri.liikunta';
const PILVI_AVAIN = 'painokalenteri.pilvi'; // '1' = kirjautunut; vain silloin Firebase ladataan
const SALAUS_AVAIN = 'painokalenteri.salaus'; // { uid, raaka }: salausavain, ettei lausetta kysytä joka kerta
const KIELI_AVAIN = 'painokalenteri.kieli'; // 'fi', 'en' (kg) tai 'us' (paunat)

// ---- Kieli: suomi, englanti (kg) tai amerikanenglanti (paunat). tr('suomeksi', 'in English'). ----
// Painot tallennetaan aina kiloina; paunat ovat vain näyttö- ja syöttöyksikkö.
// Ensimmäisellä kerralla kieli arvataan laitteen aikavyöhykkeestä ja kielestä (mitään ei lähetetä minnekään).
// Lipusta valittu kieli muistetaan ja ohittaa arvauksen.
function arvaaKieli() {
  let vyohyke = '';
  try { vyohyke = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ei tietoa */ }
  const kielet = (navigator.languages || [navigator.language || '']).map((x) => x.toLowerCase());
  if (vyohyke === 'Europe/Helsinki' || vyohyke === 'Europe/Mariehamn' || kielet.some((x) => x.startsWith('fi'))) return 'fi';
  if (US_VYOHYKKEET.test(vyohyke)) return 'us';
  return 'en';
}
// Yhdysvaltain aikavyöhykkeet (mantere, Alaska, Havaiji)
const US_VYOHYKKEET = /^(America\/(New_York|Detroit|Chicago|Denver|Phoenix|Boise|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu)$/;
const tallennettuKieli = localStorage.getItem(KIELI_AVAIN);
const KIELI = ['fi', 'en', 'us'].includes(tallennettuKieli) ? tallennettuKieli : arvaaKieli();
const EN = KIELI !== 'fi';
const US = KIELI === 'us';
const tr = (fi, en) => (EN ? en : fi);
const YKS = US ? 'lb' : 'kg';
const LB = 2.20462262;
const LOKAALI = US ? 'en-US' : EN ? 'en-GB' : 'fi-FI';

const KUUKAUDET = EN
  ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  : ['Tammikuu', 'Helmikuu', 'Maaliskuu', 'Huhtikuu', 'Toukokuu', 'Kesäkuu',
    'Heinäkuu', 'Elokuu', 'Syyskuu', 'Lokakuu', 'Marraskuu', 'Joulukuu'];
const LYHYET_KK = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VIIKONPAIVAT = EN
  ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  : ['Sunnuntai', 'Maanantai', 'Tiistai', 'Keskiviikko', 'Torstai', 'Perjantai', 'Lauantai'];
const LYHYET = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];

// HTML:n tekstit ovat suomeksi; englanniksi ne vaihdetaan data-en-määritteistä ja #info-en-pohjasta.
function kaannaSivu() {
  const lippu = document.getElementById(`lippu-${KIELI}`);
  document.getElementById('kieli').replaceChildren(lippu.content.cloneNode(true));
  document.querySelector(`#kieli-valikko [data-kieli="${KIELI}"]`).setAttribute('aria-current', 'true');
  for (const e of document.querySelectorAll('[data-lippu]')) {
    e.replaceChildren(document.getElementById(`lippu-${e.dataset.lippu}`).content.cloneNode(true));
  }
  if (!EN) return;
  document.documentElement.lang = 'en';
  document.title = 'Weight Calendar';
  for (const e of document.querySelectorAll('[data-en]')) e.textContent = e.dataset.en;
  for (const e of document.querySelectorAll('[data-en-aria]')) e.setAttribute('aria-label', e.dataset.enAria);
  for (const e of document.querySelectorAll('[data-en-title]')) e.title = e.dataset.enTitle;
  for (const e of document.querySelectorAll('[data-en-placeholder]')) e.placeholder = e.dataset.enPlaceholder;
  document.getElementById('info').replaceChildren(document.getElementById('info-en').content.cloneNode(true));
  if (US) { // paunat ja amerikkalainen terveyslähde
    document.querySelector('label[for="paino"]').textContent = 'Weight (lb)';
    document.getElementById('paino').placeholder = 'e.g. 180.4';
    document.getElementById('virhe').textContent = 'Enter the weight as a number, e.g. 180.4.';
    document.querySelector('#info .vaihtelu').textContent = '2–4 lb';
    const linkki = document.querySelector('#info .terveyslinkki');
    linkki.href = 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html';
    linkki.textContent = 'Steps for Losing Weight';
    document.querySelector('#info .lahde').textContent = 'CDC';
  }
}
kaannaSivu();
const PVM = /^\d{4}-\d{2}-\d{2}$/;

let painot = lataa(AVAIN);
let liikunta = lataa(LIIKUNTA_AVAIN);
let vuosi = new Date().getFullYear();
let kuukausi = new Date().getMonth();
let valittu = null; // muokattavan päivän avain

const $ = (id) => document.getElementById(id);

function lataa(a) {
  try { return JSON.parse(localStorage.getItem(a)) || {}; }
  catch { return {}; }
}
function tallenna() {
  localStorage.setItem(AVAIN, JSON.stringify(painot));
  localStorage.setItem(LIIKUNTA_AVAIN, JSON.stringify(liikunta));
}

// ---- Päivämäärät ja muotoilu ----

const kaksi = (n) => String(n).padStart(2, '0');
const avain = (d) => `${d.getFullYear()}-${kaksi(d.getMonth() + 1)}-${kaksi(d.getDate())}`;
const tanaan = () => avain(new Date());
const paivays = (a) => { const [v, k, p] = a.split('-').map(Number); return new Date(v, k - 1, p); };
const pvmTeksti = (a) => {
  const d = paivays(a);
  if (US) return `${LYHYET_KK[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  return EN ? `${d.getDate()} ${LYHYET_KK[d.getMonth()]} ${d.getFullYear()}` : `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
};
const lyhytPvm = (p, kk) => (US ? `${LYHYET_KK[kk]} ${p}` : EN ? `${p} ${LYHYET_KK[kk]}` : `${p}.${kk + 1}.`);
const pitkaPvm = (a) => `${VIIKONPAIVAT[paivays(a).getDay()]}${US ? ',' : ''} ${pvmTeksti(a)}`;
// Näytettävä paino (kg tai lb) yhden desimaalin tarkkuudella
const yksikkoon = (kg) => Math.round((US ? kg * LB : kg) * 10) / 10;
const luku = (x) => x.toLocaleString(LOKAALI, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });
const muotoile = (kg) => luku(yksikkoon(kg));
// Muutos näyttöyksikössä (kahden näytetyn painon erotus)
const ero = (kg, aiempi) => Math.round((yksikkoon(kg) - yksikkoon(aiempi)) * 10) / 10;
const etumerkki = (m) => (m > 0 ? '+' : m < 0 ? '−' : '±') + luku(Math.abs(m));
// Tallennus kiloina kahden desimaalin tarkkuudella, jotta paunoina syötetty arvo säilyy täsmälleen.
const pyorista = (kg) => Math.round(kg * 100) / 100;

function tilastot(arvot) {
  return {
    ka: arvot.reduce((s, x) => s + x, 0) / arvot.length,
    pienin: Math.min(...arvot),
    suurin: Math.max(...arvot),
    muutos: ero(arvot[arvot.length - 1], arvot[0]),
  };
}

// ---- Kaikki muutokset kulkevat tätä kautta ----
// muutokset: [['painot' | 'liikunta', päivä, arvo tai null (= poisto)], ...]

function kirjaa(muutokset, { pilveen = true } = {}) {
  if (!muutokset.length) return;
  for (const [laji, a, arvo] of muutokset) {
    const kohde = laji === 'painot' ? painot : liikunta;
    if (arvo == null) delete kohde[a]; else kohde[a] = arvo;
  }
  tallenna();
  piirra();
  if (pilveen && kayttaja) pilvi.kirjaa(muutokset).catch(() => {});
}

// ---- Lista ----

function solu(teksti, luokka) {
  const s = document.createElement('span');
  s.setAttribute('role', 'cell');
  s.className = luokka;
  s.textContent = teksti;
  return s;
}

function piirra() {
  $('otsikko').textContent = `${KUUKAUDET[kuukausi]} ${vuosi}`;
  // Kuukauden omat pastellivärit (style.css) ja puhelimen yläpalkin väri
  document.documentElement.dataset.kk = kuukausi + 1;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--teema').trim();
  const lista = $('lista');
  lista.replaceChildren();

  const nyt = tanaan();
  const punnitut = Object.keys(painot).sort();
  const paivia = new Date(vuosi, kuukausi + 1, 0).getDate();

  for (let p = 1; p <= paivia; p++) {
    const pvm = new Date(vuosi, kuukausi, p);
    const a = avain(pvm);
    if (a > nyt) break; // tulevia päiviä ei näytetä

    const rivi = document.createElement('div');
    rivi.className = 'rivi' + (a === nyt ? ' tanaan' : '');
    rivi.setAttribute('role', 'row');

    // Päivä ja paino avaavat muokkauksen
    const paiva = document.createElement('button');
    paiva.type = 'button';
    paiva.className = 'muokkaa';
    paiva.setAttribute('role', 'cell');
    paiva.setAttribute('aria-label', `${VIIKONPAIVAT[pvm.getDay()]} ${lyhytPvm(p, kuukausi)}, ${tr('muokkaa painoa', 'edit weight')}`);
    const pv = document.createElement('b');
    pv.textContent = lyhytPvm(p, kuukausi);
    const vp = document.createElement('span');
    vp.className = 'vp' + (pvm.getDay() % 6 === 0 ? ' vkl' : '');
    vp.textContent = VIIKONPAIVAT[pvm.getDay()];
    paiva.append(pv, vp);
    paiva.addEventListener('click', () => avaa(a));

    const kg = painot[a];
    const painoSolu = kg != null ? solu(muotoile(kg), 'oikea paino') : solu('–', 'oikea tyhja');
    painoSolu.addEventListener('click', () => avaa(a));

    // Muutos edelliseen punnitukseen (voi olla aiemmassa kuussa)
    const muutosSolu = solu('', 'oikea');
    const i = punnitut.indexOf(a);
    if (kg != null && i > 0) {
      const m = ero(kg, painot[punnitut[i - 1]]);
      const lappu = document.createElement('span');
      lappu.className = 'lappu ' + (m > 0 ? 'ylos' : m < 0 ? 'alas' : 'sama');
      lappu.textContent = etumerkki(m);
      muutosSolu.append(lappu);
    }

    // Liikunta-merkki: napautus vaihtaa päälle/pois
    const lk = solu('', 'keski');
    const nappi = document.createElement('button');
    nappi.type = 'button';
    nappi.className = 'liikunta';
    nappi.setAttribute('aria-pressed', String(!!liikunta[a]));
    nappi.setAttribute('aria-label', `${tr('Liikunta', 'Exercise')} ${lyhytPvm(p, kuukausi)}`);
    nappi.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    nappi.addEventListener('click', () => kirjaa([['liikunta', a, liikunta[a] ? null : true]]));
    lk.append(nappi);

    rivi.append(paiva, painoSolu, muutosSolu, lk);
    lista.append(rivi);
  }

  if (!lista.children.length) {
    const t = document.createElement('p');
    t.className = 'ei-paivia';
    t.textContent = tr('Tämä kuukausi ei ole vielä alkanut.', 'This month has not started yet.');
    lista.append(t);
  }

  piirraYhteenveto();
}

function piirraYhteenveto() {
  const etuliite = `${vuosi}-${kaksi(kuukausi + 1)}-`;
  const arvot = Object.keys(painot).filter((a) => a.startsWith(etuliite)).sort().map((a) => painot[a]);
  const liikuntaPaivia = Object.keys(liikunta).filter((a) => a.startsWith(etuliite)).length;
  const osa = $('yhteenveto');

  if (!arvot.length && !liikuntaPaivia) {
    osa.innerHTML = `<p>${tr('Ei merkintöjä tässä kuussa. Lisää paino napauttamalla päivää.', 'No entries this month. Tap a day to add your weight.')}</p>`;
    return;
  }

  const rivit = [];
  if (arvot.length) {
    const t = tilastot(arvot);
    rivit.push(
      [tr('Merkintöjä', 'Entries'), `${arvot.length}`],
      [tr('Keskiarvo', 'Average'), `${muotoile(t.ka)} ${YKS}`],
      [tr('Pienin', 'Lowest'), `${muotoile(t.pienin)} ${YKS}`],
      [tr('Suurin', 'Highest'), `${muotoile(t.suurin)} ${YKS}`],
    );
    if (arvot.length > 1) rivit.push([tr('Muutos kuun aikana', 'Change this month'), `${etumerkki(t.muutos)} ${YKS}`]);
  }
  rivit.push([tr('Liikuntapäiviä', 'Exercise days'), `${liikuntaPaivia}`]);

  const dl = document.createElement('dl');
  for (const [nimi, arvo] of rivit) {
    const dt = document.createElement('dt');
    dt.textContent = nimi;
    const dd = document.createElement('dd');
    dd.textContent = arvo;
    dl.append(dt, dd);
  }
  osa.replaceChildren(dl);
}

// ---- Painon muokkaus ----

function avaa(a) {
  valittu = a;
  $('paiva-otsikko').textContent = pitkaPvm(a);
  $('paino').value = painot[a] != null ? muotoile(painot[a]) : '';
  $('poista').hidden = painot[a] == null;
  $('virhe').hidden = true;
  $('ikkuna').showModal();
  $('paino').focus();
  $('paino').select();
}

$('lomake').addEventListener('submit', (e) => {
  e.preventDefault();
  const teksti = $('paino').value.replace(',', '.').replace(/\s/g, '');
  const arvo = Number(teksti);
  const kg = US ? arvo / LB : arvo;
  if (!teksti || !Number.isFinite(kg) || kg <= 0 || kg > 500) {
    $('virhe').hidden = false;
    return;
  }
  $('ikkuna').close();
  kirjaa([['painot', valittu, pyorista(kg)]]);
});
$('poista').addEventListener('click', () => {
  $('ikkuna').close();
  kirjaa([['painot', valittu, null]]);
});
$('peruuta').addEventListener('click', () => $('ikkuna').close());

$('edellinen').addEventListener('click', () => {
  if (--kuukausi < 0) { kuukausi = 11; vuosi--; }
  piirra();
});
$('seuraava').addEventListener('click', () => {
  if (++kuukausi > 11) { kuukausi = 0; vuosi++; }
  piirra();
});

// Sovellus voi olla auki yön yli: piirretään uudelleen, kun siihen palataan.
document.addEventListener('visibilitychange', () => { if (!document.hidden) piirra(); });

// ---- Tiedostot: lataus laitteelle ja jakaminen ----

function ilmoita(teksti, kohde = 'ilmoitus') {
  $(kohde).textContent = teksti;
  $(kohde).hidden = false;
}

const voiJakaa = (() => {
  let tulos;
  return () => {
    if (tulos === undefined) {
      try {
        const testi = new File(['x'], 'testi.txt', { type: 'text/plain' });
        tulos = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [testi] }));
      } catch { tulos = false; }
    }
    return tulos;
  };
})();

function tekstitiedosto(alku, sisalto) {
  return new File([sisalto], `${alku}-${tanaan()}.txt`, { type: 'text/plain' });
}

function lataaTiedosto(f) {
  const url = URL.createObjectURL(f);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Palauttaa true, jos jako onnistui; false, jos käyttäjä perui. Muut virheet heitetään eteenpäin.
async function jaaTiedosto(f, otsikko) {
  try {
    await navigator.share({ files: [f], title: otsikko });
    return true;
  } catch (e) {
    if (e.name === 'AbortError') return false;
    throw e;
  }
}

// ---- Varmuuskopio ----
// .txt-tiedosto (sisältö JSONia), koska Androidin jakotoiminto ei hyväksy .json-tiedostoja.

function varmuuskopio() {
  return tekstitiedosto('painot', JSON.stringify({
    kuvaus: tr('Painokalenterin varmuuskopio. "painot": päivämäärä (VVVV-KK-PP) ja paino kiloina, '
      + 'enintään yksi merkintä päivässä. "liikunta": päivät, joina käyttäjä on oman arvionsa mukaan '
      + 'liikkunut tarpeeksi. Tiedosto palautetaan Painokalenterin Lataa-napilla.',
    'Weight Calendar backup. "painot": date (YYYY-MM-DD) and weight in kilograms, at most one entry '
      + 'per day. "liikunta": days on which the user, in their own view, exercised enough. '
      + 'Restore the file with the Load button in Weight Calendar.'),
    sovellus: 'painokalenteri',
    versio: 1,
    tallennettu: new Date().toISOString(),
    painot,
    liikunta,
  }, null, 2));
}

function suljeTallennusvalikko() {
  $('tallenna-valikko').hidden = true;
  $('vie').setAttribute('aria-expanded', 'false');
}

// Tallenna avaa valikon. "Lähetä tai jaa" näkyy vain, jos selain osaa jakaa tiedostoja (puhelimet).
$('vie').addEventListener('click', (e) => {
  e.stopPropagation();
  $('vie-jaa').hidden = !voiJakaa();
  const auki = $('tallenna-valikko').hidden;
  $('tallenna-valikko').hidden = !auki;
  $('vie').setAttribute('aria-expanded', String(auki));
});
$('vie-laite').addEventListener('click', () => {
  suljeTallennusvalikko();
  const f = varmuuskopio();
  lataaTiedosto(f);
  ilmoita(tr(`Tallennettu tiedostoon ${f.name}.`, `Saved to ${f.name}.`));
});
$('vie-jaa').addEventListener('click', async () => {
  suljeTallennusvalikko();
  const f = varmuuskopio();
  try {
    if (await jaaTiedosto(f, tr('Painokalenterin varmuuskopio', 'Weight Calendar backup'))) ilmoita(tr(`Jaettu tiedosto ${f.name}.`, `Shared ${f.name}.`));
  } catch {
    ilmoita(tr('Jakaminen ei onnistunut. Kokeile Tallenna laitteelle.', 'Sharing failed. Try Save to device.'));
  }
});
$('vie-tekoaly').addEventListener('click', () => { suljeTallennusvalikko(); avaaTekoaly(); });
document.addEventListener('click', (e) => {
  if (!$('tallenna-valikko').hidden && !$('tallenna-valikko').contains(e.target)) suljeTallennusvalikko();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') suljeTallennusvalikko(); });

$('tuo').addEventListener('click', () => {
  $('tiedosto').value = '';
  $('tiedosto').click();
});

$('tiedosto').addEventListener('change', async () => {
  const f = $('tiedosto').files[0];
  if (!f) return;
  let data;
  try {
    const d = JSON.parse(await f.text());
    if (d?.sovellus !== 'painokalenteri') throw new Error('muoto');
    data = lueKopio(d);
  } catch {
    ilmoita(tr('Tiedostoa ei voitu lukea. Valitse Painokalenterista tallennettu tiedosto.', 'The file could not be read. Choose a file saved from Weight Calendar.'));
    return;
  }
  const muutokset = await yhdista(data, 'Tiedosto');
  if (!muutokset) { ilmoita(tr('Lataus peruttu, mitään ei muutettu.', 'Loading cancelled, nothing was changed.')); return; }
  kirjaa(muutokset);
  ilmoita(muutokset.length
    ? tr(`Ladattu tiedostosta: ${muutokset.length} merkintää lisätty tai päivitetty.`, `Loaded from file: ${muutokset.length} entries added or updated.`)
    : tr('Tiedostossa ei ollut uusia merkintöjä.', 'The file had no new entries.'));
});

// Tarkistaa tiedoston (tai pilven datan) ja ottaa siitä vain kelvolliset merkinnät.
function lueKopio(d) {
  if (!d || typeof d.painot !== 'object') throw new Error('muoto');
  const p = {}, l = {};
  for (const [a, kg] of Object.entries(d.painot || {})) {
    if (PVM.test(a) && typeof kg === 'number' && kg > 0 && kg <= 500) p[a] = pyorista(kg);
  }
  for (const [a, x] of Object.entries(d.liikunta || {})) {
    if (PVM.test(a) && x === true) l[a] = true;
  }
  return { painot: p, liikunta: l };
}

// Vertaa tuotuja merkintöjä (tiedosto tai pilvi) laitteen merkintöihin ja palauttaa tarvittavat
// muutokset. Jos samalle päivälle on eri paino, käyttäjä valitsee yhdellä napilla, kumman painot jäävät.
// Liikuntamerkinnät yhdistetään (kumpi tahansa riittää). Peruttaessa palauttaa null.
async function yhdista(uudet, lahde) {
  const muutokset = [];
  const ristiriidat = [];
  for (const [a, kg] of Object.entries(uudet.painot)) {
    if (painot[a] == null) muutokset.push(['painot', a, kg]);
    else if (painot[a] !== kg) ristiriidat.push(a);
  }
  for (const a of Object.keys(uudet.liikunta)) {
    if (!liikunta[a]) muutokset.push(['liikunta', a, true]);
  }
  if (!ristiriidat.length) return muutokset;

  const valinta = await kysyRistiriidat(ristiriidat.length, lahde);
  if (!valinta) return null;
  if (valinta === 'uusi') for (const a of ristiriidat) muutokset.push(['painot', a, uudet.painot[a]]);
  return muutokset;
}

// Palauttaa 'laite' tai 'uusi', tai null, jos peruttiin.
function kysyRistiriidat(maara, lahde) {
  const onPilvi = lahde === 'Pilvi';
  $('ristiriita-teksti').textContent = k(
    `${maara} päivälle on eri paino tällä laitteella ja ${onPilvi ? 'pilvessä' : 'tiedostossa'}. `
      + 'Valitse, kumman painot jäävät. Muut merkinnät yhdistetään.',
    `${maara} ${maara === 1 ? 'day has' : 'days have'} a different weight on this device and in the ${onPilvi ? 'cloud' : 'file'}. `
      + 'Choose which weights to keep. All other entries are merged.');
  $('ristiriita-uusi').textContent = onPilvi ? tr('Pidä pilven painot', 'Keep cloud weights') : tr('Pidä tiedoston painot', 'Keep file weights');
  const ikkuna = $('ristiriidat');
  return new Promise((valmis) => {
    const valitse = (v) => { ikkuna.onclose = null; ikkuna.close(); valmis(v); };
    $('ristiriita-laite').onclick = () => valitse('laite');
    $('ristiriita-uusi').onclick = () => valitse('uusi');
    $('ristiriita-peruuta').onclick = () => ikkuna.close();
    ikkuna.onclose = () => valmis(null); // Peruuta tai Esc
    ikkuna.showModal();
  });
}

// ---- Tekoälylle: luettava teksti merkinnöistä ----
// Ei nimeä eikä muita tunnistetietoja, ei arvioita eikä valmista pyyntöä tekoälylle.

function tekoalyTeksti(jakso) {
  const loppu = tanaan();
  const kaikki = [...new Set([...Object.keys(painot), ...Object.keys(liikunta)])].sort();
  let alku;
  if (jakso === 'kaikki') {
    alku = kaikki[0] || loppu;
  } else {
    const d = new Date();
    d.setDate(d.getDate() - (Number(jakso) - 1));
    alku = avain(d);
  }
  const paivat = kaikki.filter((a) => a >= alku && a <= loppu);
  const punnitut = paivat.filter((a) => painot[a] != null);

  const rivit = [
    tr(`Painokalenterin merkinnät ${pvmTeksti(alku)}–${pvmTeksti(loppu)}.`, `Weight Calendar entries ${pvmTeksti(alku)}–${pvmTeksti(loppu)}.`),
    tr('Paino on kirjattu kiloina, enintään yksi merkintä päivässä. "Liikunta" tarkoittaa, että käyttäjä on oman arvionsa mukaan liikkunut sinä päivänä tarpeeksi.',
      `Weight is recorded in ${US ? 'pounds' : 'kilograms'}, at most one entry per day. "Exercise" means the user, in their own view, exercised enough that day.`),
    '',
  ];
  if (!paivat.length) {
    rivit.push(tr('Valitulla jaksolla ei ole merkintöjä.', 'There are no entries in the selected period.'));
    return rivit.join('\n');
  }

  if (punnitut.length) {
    const ensin = punnitut[0], viim = punnitut[punnitut.length - 1];
    const t = tilastot(punnitut.map((a) => painot[a]));
    let y = tr(`Yhteenveto: ${punnitut.length} punnitusta. Ensimmäinen ${muotoile(painot[ensin])} ${YKS} (${pvmTeksti(ensin)}), viimeisin ${muotoile(painot[viim])} ${YKS} (${pvmTeksti(viim)})`,
      `Summary: ${punnitut.length} weigh-ins. First ${muotoile(painot[ensin])} ${YKS} (${pvmTeksti(ensin)}), latest ${muotoile(painot[viim])} ${YKS} (${pvmTeksti(viim)})`);
    if (punnitut.length > 1) y += tr(`, muutos ${etumerkki(t.muutos)} ${YKS}`, `, change ${etumerkki(t.muutos)} ${YKS}`);
    y += tr(`. Keskiarvo ${muotoile(t.ka)} ${YKS}, pienin ${muotoile(t.pienin)} ${YKS}, suurin ${muotoile(t.suurin)} ${YKS}.`,
      `. Average ${muotoile(t.ka)} ${YKS}, lowest ${muotoile(t.pienin)} ${YKS}, highest ${muotoile(t.suurin)} ${YKS}.`);
    rivit.push(y);
  } else {
    rivit.push(tr('Yhteenveto: ei punnituksia tällä jaksolla.', 'Summary: no weigh-ins in this period.'));
  }
  rivit.push(`${tr('Liikuntapäiviä', 'Exercise days')} ${paivat.filter((a) => liikunta[a]).length}.`, '', tr('Merkinnät:', 'Entries:'));

  for (const a of paivat) {
    const osat = [`${pvmTeksti(a)} ${LYHYET[paivays(a).getDay()]}`];
    osat.push(painot[a] != null ? `${muotoile(painot[a])} ${YKS}` : tr('ei punnitusta', 'no weigh-in'));
    if (liikunta[a]) osat.push(tr('liikunta ✓', 'exercise ✓'));
    rivit.push(osat.join(', '));
  }
  return rivit.join('\n');
}

function paivitaTekoalyTeksti() {
  $('tekoaly-teksti').value = tekoalyTeksti(document.querySelector('input[name="jakso"]:checked').value);
}

function avaaTekoaly() {
  paivitaTekoalyTeksti();
  // Puhelimella tiedosto jaetaan jakovalikolla (esim. suoraan tekoälysovellukseen), muuten se ladataan.
  $('tekoaly-tiedosto').textContent = voiJakaa() ? tr('Jaa tiedosto…', 'Share file…') : tr('Tallenna tiedosto', 'Save file');
  $('tekoaly-ilmoitus').hidden = true;
  $('tekoaly').showModal();
}

document.querySelectorAll('input[name="jakso"]').forEach((r) => r.addEventListener('change', paivitaTekoalyTeksti));

$('tekoaly-kopioi').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('tekoaly-teksti').value);
  } catch {
    $('tekoaly-teksti').select();
    document.execCommand('copy');
  }
  ilmoita(tr('Kopioitu. Liitä teksti haluamaasi palveluun ja kirjoita perään, mitä haluat kysyä.', 'Copied. Paste the text into the service you want and add your question after it.'), 'tekoaly-ilmoitus');
});

$('tekoaly-tiedosto').addEventListener('click', async () => {
  const f = tekstitiedosto(tr('painokalenteri-tekoalylle', 'weight-calendar-for-ai'), $('tekoaly-teksti').value);
  if (!voiJakaa()) {
    lataaTiedosto(f);
    ilmoita(tr(`Tallennettu tiedostoon ${f.name}. Liitä se keskusteluun ja kirjoita, mitä haluat kysyä.`, `Saved to ${f.name}. Attach it to a chat and write your question.`), 'tekoaly-ilmoitus');
    return;
  }
  try {
    if (await jaaTiedosto(f, tr('Painokalenterin merkinnät', 'Weight Calendar entries'))) {
      ilmoita(tr('Jaettu. Kirjoita keskusteluun, mitä haluat kysyä.', 'Shared. Write your question in the chat.'), 'tekoaly-ilmoitus');
    }
  } catch {
    ilmoita(tr('Jakaminen ei onnistunut. Kokeile Kopioi-nappia.', 'Sharing failed. Try the Copy button.'), 'tekoaly-ilmoitus');
  }
});

$('tekoaly-sulje').addEventListener('click', () => $('tekoaly').close());

// ---- Ohjeet ----

$('info-nappi').addEventListener('click', () => naytaOhjeet($('info').hidden));
// Varmuuskopio-rivin i-merkki avaa valikon ja ohjeet suoraan.
$('info-merkki').addEventListener('click', (e) => {
  e.preventDefault();
  $('info-merkki').closest('details').open = true;
  naytaOhjeet(true);
});
function naytaOhjeet(auki) {
  $('info').hidden = !auki;
  $('info-nappi').setAttribute('aria-expanded', String(auki));
}

// ---- Google-kirjautuminen ja pilvisynkronointi (pilvi.js, ladataan vain tarvittaessa) ----

let pilvi = null;    // pilvi.js-moduuli, kun ladattu
let kayttaja = null; // kirjautunut käyttäjä { uid, email }

async function lataaPilvi() {
  pilvi ??= await import('./pilvi.js');
  return pilvi;
}

function paivitaTili() {
  $('google').classList.toggle('kirjautunut', !!kayttaja);
  $('google').setAttribute('aria-label', kayttaja ? `${tr('Kirjautunut', 'Signed in')}: ${kayttaja.email}` : tr('Kirjaudu Google-tilillä', 'Sign in with Google'));
  $('tili-tila').hidden = !kayttaja;
  if (kayttaja) $('tili-tila').textContent = `${tr('Synkronoidaan tilille', 'Syncing to')} ${kayttaja.email}`;
}

// Pilven muutokset (myös muilta laitteilta) korvaavat laitteen merkinnät.
let kierros = 0; // purku on asynkroninen: vain uusin tilannekuva otetaan käyttöön
function aloitaSynkronointi(k) {
  kayttaja = k;
  localStorage.setItem(PILVI_AVAIN, '1');
  pilvi.kuuntele(async (data) => {
    const n = ++kierros;
    const d = await pilvi.puraKaikki(data);
    if (n !== kierros || !kayttaja) return;
    if (!d) { // salauslause vaihdettu toisella laitteella
      await kirjauduUlos();
      ilmoita(tr('Salauslause on vaihtunut. Kirjaudu uudelleen. Merkinnät jäivät tälle laitteelle.', 'The passphrase has changed. Please sign in again. Your entries stayed on this device.'));
      return;
    }
    const uudet = lueKopio(d);
    painot = uudet.painot;
    liikunta = uudet.liikunta;
    tallenna();
    piirra();
  });
  paivitaTili();
}

function tallennettuAvain(uid) {
  try {
    const t = JSON.parse(localStorage.getItem(SALAUS_AVAIN));
    return t?.uid === uid ? t.raaka : null;
  } catch { return null; }
}

// Kysyy salauslauseen. tila 'uusi' = luodaan, 'avaa' = olemassa olevan avaimen lause.
// Palauttaa { raaka, avain, uusi } tai null, jos peruttiin.
function kysySalauslause(tila, avain, email) {
  const ikkuna = $('salaus');
  $('salaus-tunnus').value = email;
  const asetaTila = (t) => {
    tila = t;
    const uusi = t === 'uusi';
    $('salaus-otsikko').textContent = uusi ? tr('Luo salauslause', 'Create a passphrase') : tr('Kirjoita salauslause', 'Enter your passphrase');
    $('salaus-uusi').hidden = !uusi;
    $('salaus-avaa').hidden = uusi;
    $('salaus-unohdin').hidden = uusi;
    $('salaus-toisto-rivi').hidden = !uusi;
    $('salaus-lause').autocomplete = uusi ? 'new-password' : 'current-password';
    $('salaus-ok').textContent = uusi ? tr('Luo', 'Create') : tr('Avaa', 'Open');
    $('salaus-virhe').hidden = true;
    $('salaus-lause').value = $('salaus-toisto').value = '';
  };
  const virhe = (t) => { $('salaus-virhe').textContent = t; $('salaus-virhe').hidden = false; };
  asetaTila(tila);

  return new Promise((valmis) => {
    let uusiAlusta = false;
    $('salaus-unohdin').onclick = () => {
      if (!confirm(tr('Pilveen tallennetut merkinnät poistetaan, ja luot uuden salauslauseen. '
        + 'Tämän laitteen merkinnät säilyvät ja tallentuvat pilveen uudella lauseella. Jatketaanko?',
      'Your entries in the cloud will be deleted and you will create a new passphrase. '
        + 'The entries on this device are kept and saved to the cloud with the new passphrase. Continue?'))) return;
      uusiAlusta = true;
      asetaTila('uusi');
      $('salaus-lause').focus();
    };
    $('salaus-lomake').onsubmit = async (e) => {
      e.preventDefault();
      const lause = $('salaus-lause').value;
      if (tila === 'uusi') {
        if (lause.length < 8) { virhe(tr('Salauslauseessa pitää olla vähintään 8 merkkiä.', 'The passphrase must be at least 8 characters.')); return; }
        if (lause !== $('salaus-toisto').value) { virhe(tr('Salauslauseet eivät täsmää.', 'The passphrases do not match.')); return; }
      }
      $('salaus-ok').disabled = true;
      $('salaus-ok').textContent = tila === 'uusi' ? tr('Luodaan…', 'Creating…') : tr('Avataan…', 'Opening…');
      let tulos = null;
      try {
        if (tila === 'uusi') tulos = { ...(await pilvi.uusiAvain(lause)), uusi: true };
        else {
          const raaka = await pilvi.avaaAvain(lause, avain);
          if (raaka) tulos = { raaka, avain, uusi: false };
        }
      } catch { /* käsitellään alla */ }
      $('salaus-ok').disabled = false;
      $('salaus-ok').textContent = tila === 'uusi' ? tr('Luo', 'Create') : tr('Avaa', 'Open');
      if (!tulos) { virhe(tila === 'uusi' ? tr('Salauslauseen luonti ei onnistunut.', 'Creating the passphrase failed.') : tr('Väärä salauslause.', 'Wrong passphrase.')); return; }
      if (uusiAlusta) tulos.uusi = true;
      ikkuna.onclose = null;
      ikkuna.close();
      valmis(tulos);
    };
    $('salaus-peruuta').onclick = () => ikkuna.close();
    ikkuna.onclose = () => valmis(null);
    ikkuna.showModal();
    $('salaus-lause').focus();
  });
}

// Avaa (tai luo) salauksen, yhdistää laitteen ja pilven merkinnät ja aloittaa synkronoinnin.
async function yhdistaPilveen(p, k) {
  const pilvessa = await p.lue();
  const salaus = await kysySalauslause(pilvessa?.avain ? 'avaa' : 'uusi', pilvessa?.avain, k.email);
  if (!salaus) {
    await p.ulos();
    localStorage.removeItem(PILVI_AVAIN);
    ilmoita(tr('Kirjautuminen peruttu, mitään ei muutettu.', 'Sign-in cancelled, nothing was changed.'));
    return;
  }
  await p.asetaAvain(salaus.raaka);
  // Pilven merkinnät: salatut, tai aiemman version salaamattomat (ne korvataan salatuilla).
  let vanhat = null;
  if (!salaus.uusi) vanhat = await p.puraKaikki(pilvessa);
  else if (pilvessa?.painot) vanhat = pilvessa;
  if (vanhat) {
    const muutokset = await yhdista(lueKopio(vanhat), 'Pilvi');
    if (!muutokset) {
      await p.ulos();
      localStorage.removeItem(PILVI_AVAIN);
      ilmoita(tr('Kirjautuminen peruttu, mitään ei muutettu.', 'Sign-in cancelled, nothing was changed.'));
      return;
    }
    kirjaa(muutokset, { pilveen: false });
  }
  await p.kirjoitaKaikki(salaus.avain, { painot, liikunta });
  localStorage.setItem(SALAUS_AVAIN, JSON.stringify({ uid: k.uid, raaka: salaus.raaka }));
  aloitaSynkronointi(k);
  ilmoita(tr('Kirjautunut. Merkinnät synkronoituvat nyt salattuina kaikille laitteillesi.', 'Signed in. Your entries now sync, encrypted, to all your devices.'));
}

async function kirjaudu() {
  const p = await lataaPilvi();
  if (!p.kaytossa) {
    ilmoita(tr('Google-kirjautuminen ei ole vielä käytössä. Sitä ennen merkinnät siirtyvät tiedostolla.', 'Google sign-in is not available yet. Until then, move entries with a file.'));
    return;
  }
  let k;
  try {
    k = await p.kirjaudu();
  } catch (e) {
    if (e?.code === 'auth/popup-blocked') {
      ilmoita(tr('Selain esti kirjautumisikkunan. Salli ponnahdusikkunat tälle sivulle ja yritä uudelleen.', 'The browser blocked the sign-in window. Allow pop-ups for this page and try again.'));
    } else if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request') {
      ilmoita(tr('Kirjautuminen ei onnistunut. Yritä uudelleen.', 'Sign-in failed. Please try again.'));
    }
    return;
  }
  try {
    await yhdistaPilveen(p, k);
  } catch {
    await p.ulos().catch(() => {});
    localStorage.removeItem(PILVI_AVAIN);
    ilmoita(tr('Pilveen yhdistäminen ei onnistunut. Yritä uudelleen.', 'Connecting to the cloud failed. Please try again.'));
  }
}

async function kirjauduUlos() {
  await pilvi.ulos();
  kayttaja = null;
  localStorage.removeItem(PILVI_AVAIN);
  localStorage.removeItem(SALAUS_AVAIN);
  paivitaTili();
}

$('google').addEventListener('click', () => {
  if (!kayttaja) { kirjaudu(); return; }
  $('tili-email').textContent = kayttaja.email;
  $('tili').showModal();
});
$('tili-sulje').addEventListener('click', () => $('tili').close());
$('tili-ulos').addEventListener('click', async () => {
  $('tili').close();
  await kirjauduUlos();
  ilmoita(tr('Kirjauduttu ulos. Merkinnät jäivät tälle laitteelle.', 'Signed out. Your entries stayed on this device.'));
});

// Aiemmin kirjautunut: palautetaan istunto. Muuten Firebasea ei ladata lainkaan.
// Salausavain on tallessa tällä laitteella, joten salauslausetta ei kysytä uudelleen.
if (localStorage.getItem(PILVI_AVAIN)) {
  lataaPilvi()
    .then((p) => p.nykyinenKayttaja())
    .then(async (k) => {
      if (!k) { localStorage.removeItem(PILVI_AVAIN); return; }
      const raaka = tallennettuAvain(k.uid);
      if (raaka) {
        await pilvi.asetaAvain(raaka);
        aloitaSynkronointi(k);
      } else {
        await yhdistaPilveen(pilvi, k); // esim. aiempi salaamaton versio: luodaan salauslause
      }
    })
    .catch(() => {}); // ei verkkoa: jatketaan laitteen merkinnöillä
}

// Lippunappi vaihtaa kielen; valinta muistetaan tällä laitteella.
// Lippunappi avaa kielivalikon. Sivu ladataan uudelleen, mutta Varmuuskopio-valikko,
// ohjeet ja vierityskohta pysyvät ennallaan.
$('kieli').addEventListener('click', (e) => {
  e.stopPropagation();
  suljeTallennusvalikko();
  const auki = $('kieli-valikko').hidden;
  $('kieli-valikko').hidden = !auki;
  $('kieli').setAttribute('aria-expanded', String(auki));
});
for (const b of document.querySelectorAll('#kieli-valikko [data-kieli]')) {
  b.addEventListener('click', () => {
    $('kieli-valikko').hidden = true;
    if (b.dataset.kieli === KIELI) return;
    localStorage.setItem(KIELI_AVAIN, b.dataset.kieli);
    sessionStorage.setItem('painokalenteri.nakyma', JSON.stringify({ ohjeet: !$('info').hidden, y: scrollY }));
    location.reload();
  });
}
document.addEventListener('click', (e) => {
  if (!$('kieli-valikko').hidden && !$('kieli-valikko').contains(e.target)) $('kieli-valikko').hidden = true;
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('kieli-valikko').hidden = true; });
try {
  const n = JSON.parse(sessionStorage.getItem('painokalenteri.nakyma'));
  sessionStorage.removeItem('painokalenteri.nakyma');
  if (n) {
    document.querySelector('.varmuuskopio').open = true;
    naytaOhjeet(n.ohjeet);
    history.scrollRestoration = 'manual';
    requestAnimationFrame(() => scrollTo(0, n.y));
  }
} catch { /* ei tallennettua näkymää */ }

// Pyydetään selainta säilyttämään tiedot pysyvästi (ei siivota automaattisesti tilan loppuessa).
navigator.storage?.persist?.().catch(() => {});

piirra();
