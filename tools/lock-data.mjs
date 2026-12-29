// Locks the two store lists into data/stores.enc, which is safe to publish.
// Usage: STORE_PASSWORD='...' node tools/lock-data.mjs
// Anyone can download the locked file and try guesses against it, so a short password gives little
// protection. Phone numbers are always left out for that reason.
import {readFileSync, writeFileSync} from 'node:fs';
const {subtle} = globalThis.crypto, password = process.env.STORE_PASSWORD || '';
if (password.length < 8) { console.error('Set STORE_PASSWORD.'); process.exit(1); }
const read = (f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8');
// Blank the phone column. Fields are quoted only when they hold a comma or quote.
const noPhones = (csv) => {
  const [head, ...rows] = csv.trimEnd().split(/\r?\n/), at = head.split(',').indexOf('phone');
  if (at < 0) return csv;
  return [head, ...rows.map((r) => r.match(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g).slice(0, head.split(',').length).map((c, i) => i === at ? ',' : c).join(''))].join('\n') + '\n';
};
const text = JSON.stringify({existing: noPhones(read('existing-stores.csv')), fresh: read('new-stores.csv')});
const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
const locked = await subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(text));
writeFileSync(new URL('../data/stores.enc', import.meta.url), Buffer.concat([salt, iv, Buffer.from(locked)]));
console.log('Wrote data/stores.enc');
