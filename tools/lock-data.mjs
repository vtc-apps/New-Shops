// Locks the two store lists into data/stores.enc, which is safe to publish.
// Usage: STORE_PASSWORD='a long random password' node tools/lock-data.mjs
// Use a long random password: anyone can download the locked file and try guesses against it.
import {readFileSync, writeFileSync} from 'node:fs';
const {subtle} = globalThis.crypto, password = process.env.STORE_PASSWORD || '';
if (password.length < 16) { console.error('Set STORE_PASSWORD to at least 16 random characters.'); process.exit(1); }
const read = (f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8');
const text = JSON.stringify({existing: read('existing-stores.csv'), fresh: read('new-stores.csv')});
const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
const locked = await subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(text));
writeFileSync(new URL('../data/stores.enc', import.meta.url), Buffer.concat([salt, iv, Buffer.from(locked)]));
console.log('Wrote data/stores.enc');
