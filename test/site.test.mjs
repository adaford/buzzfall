// Checks on the files that ship: the word list, the offline list and the page.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { soundNames } from '../js/audio.js';
import { icon } from '../js/icons.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const exists = (file) => existsSync(new URL(`../${file}`, import.meta.url));
const list = (folder) => readdirSync(new URL(`../${folder}`, import.meta.url)).map((name) => `${folder}/${name}`);

// A * marks a word that counts but is never suggested.
const lines = read('data/words.txt').split('\n');
const all = new Set(lines.map((line) => line.replace('*', '')));

test('the word list is tidy: a to z, sorted, no repeats, 3 to 12 letters', () => {
  assert.equal(lines.pop(), '', 'ends with a new line');
  for (let i = 0; i < lines.length; i++) {
    assert.match(lines[i], /^[a-z]{3,12}\*?$/);
    if (i) assert.ok(lines[i - 1] < lines[i], `${lines[i - 1]} comes before ${lines[i]}`);
  }
  assert.equal(all.size - 1, lines.length, 'no word is there both with and without a *');
});

test('everyday words are in', () => {
  const everyday = `bee honey hive buzz letter word the and you are was she his her they them that this with have
    from what when where who why how yes not cat dog run ran running play played player apple bread water house
    school friend friends happy sad big small red green blue yellow orange purple black white one two three four
    five six seven eight nine ten came went said does goes doing myself yourself pies leaves children women men
    feet teeth mice quick quiet queen question pizza phone email website texting okay movie zoo jazz taxi wow
    yum hmm mom dad grandma birthday tomorrow yesterday beautiful favorite color center gray`;
  const missing = everyday.split(/\s+/).filter((word) => word.length > 2 && !all.has(word));
  assert.deepEqual(missing, []);
});

test('words that only Scrabble players know are out', () => {
  const obscure = `aal aas aba abo aga ahi ain alb ane ani auk ava avo azo bal bap bey bys cel cep cor cos cwm dap
    deb dee dei dex dit dol dup eau een eft eld emf eng eon erg ern ers eta eth fah fas fay feh fer fez fid fil
    foh fou gae gan ged gey ghi goa gox hae haj hao hep het hin hoy jeu jow jus kae kaf kas kat kea kep khi kir
    kop kor kos lac lar lat lav lek leu lev lum lwei mae mho mib mim moa moc mon mos mun mus nae nim nob noh nth
    ohm oka oke olla orc ort ose oud oxo pah pam pes phi pht pia piu pst psi pul pur pya pyx qat qoph rai raj ras
    reb ria rin rya sae sal sau sei sen ser sou sri suk suq tae taj tam tao tav teg tet tew til tod tui tup tut
    ugh uke ulu umm upo uta uts vac vas vau vav vaw vig vis voe wab wae waw wha wis wud wye xis yag yeh yin yod
    yom zax zek zoa zek qis zas euoi`.split(/\s+/);
  const found = obscure.filter((word) => all.has(word));
  // A few of these are real everyday words; the owner's rule is "common
  // dictionary words only", so anything else found here is a mistake.
  const fine = new Set(['eon', 'fez', 'ugh', 'orc', 'tut', 'ohm', 'nth', 'umm', 'yin', 'auk', 'dub']);
  assert.deepEqual(found.filter((word) => !fine.has(word)), []);
});

test('swear words count, but no hint ever shows one', () => {
  const swear = `fuck fucks fucked fucker fucking shit shits shitty shitting bullshit piss pissed pisses pissing asshole
    arsehole bitch bitches bastard cunt cock dick prick pussy tits twat wanker bollocks bugger damn goddamn crap`;
  for (const word of swear.split(/\s+/)) assert.ok(lines.includes(`${word}*`), word);
});

test('a word counts when its plural does', () => {
  for (const word of 'tonne plait skiff divan rupee franc islet knave torte owlet'.split(' ')) {
    assert.deepEqual([all.has(word), all.has(`${word}s`)], [true, true], word);
  }
});

test('the offline copy lists every file the game loads, and nothing missing', () => {
  const files = [...read('sw.js').match(/const FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const file of files) if (file !== './') assert.ok(exists(file), `${file} is listed in sw.js but missing`);
  const styles = readdirSync(new URL('..', import.meta.url)).filter((name) => name.endsWith('.css'));
  const shipped = [...list('js'), 'data/words.txt', ...list('fonts').filter((name) => name.endsWith('.woff2')), ...styles, 'manifest.webmanifest'];
  for (const file of shipped) assert.ok(files.includes(file), `add ${file} to FILES in sw.js`);
});

test('every sound that is played exists', () => {
  const used = new Set(['pick', 'unpick', 'bomb', 'bolt', 'queen']); // what play(how) and play(power) can be
  for (const file of list('js')) {
    for (const [, call] of read(file).matchAll(/\bplay\((.*)/g)) {
      for (const [, name] of call.matchAll(/(?<!=== )'(\w+)'/g)) used.add(name);
    }
  }
  assert.ok(used.size > 30);
  assert.deepEqual([...used].filter((name) => !soundNames.includes(name)), []);
});

test('every icon the page asks for exists', () => {
  const used = ['pause', 'boom', 'star', 'sound', 'mute', 'map', 'book', 'help', 'home', 'back', 'close'];
  for (const name of used) assert.match(icon(name), /<(path|circle|rect|g)/, name);
});

test('every link in the page points at a real file, from any folder', () => {
  const page = read('index.html');
  const links = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length > 5);
  for (const link of links) {
    assert.ok(!link.startsWith('/'), `${link} would break in a sub-folder`);
    assert.ok(exists(link), `${link} is missing`);
  }
  for (const icon of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(exists(icon.src), icon.src);
});
