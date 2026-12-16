// Chiffrement du coffre : clé ECDH P-256 + AES-GCM.
// La clé publique (dans keys.json) sert à chiffrer les fiches ;
// la clé privée n'existe en clair que dans le navigateur, déchiffrée avec le mot de passe.
const Vault = (() => {
  const C = globalThis.crypto.subtle;
  const te = new TextEncoder();
  const SALT0 = new Uint8Array(32);
  const INFO = te.encode('cartes-v1');
  const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
  const ITER = 600000;

  const b64 = (buf) => {
    const u = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

  async function pwKey(pw, salt, iter) {
    const base = await C.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
    return C.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function boxKey(myPriv, theirPub) {
    const bits = await C.deriveBits({ name: 'ECDH', public: theirPub }, myPriv, 256);
    const hk = await C.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return C.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SALT0, info: INFO }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  // Crée un coffre : renvoie le contenu de keys.json
  async function create(pw) {
    const kp = await C.generateKey(CURVE, true, ['deriveBits']);
    const pub = b64(await C.exportKey('raw', kp.publicKey));
    const pk8 = await C.exportKey('pkcs8', kp.privateKey);
    const salt = rand(16), iv = rand(12);
    const ct = await C.encrypt({ name: 'AES-GCM', iv }, await pwKey(pw, salt, ITER), pk8);
    return { v: 1, pub, priv: { kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) } };
  }

  // Déverrouille : renvoie la clé privée (lève une erreur si mauvais mot de passe)
  async function unlock(keys, pw) {
    const p = keys.priv;
    const k = await pwKey(pw, unb64(p.salt), p.iter);
    const pk8 = await C.decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, k, unb64(p.ct));
    return C.importKey('pkcs8', pk8, CURVE, false, ['deriveBits']);
  }

  // Clé privée brute (pkcs8) protégée par un secret : mot de passe du propriétaire ou secret d'un lien de partage
  async function wrap(pk8, secret, iter = ITER) {
    const salt = rand(16), iv = rand(12);
    const ct = await C.encrypt({ name: 'AES-GCM', iv }, await pwKey(secret, salt, iter), pk8);
    return { kdf: 'PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  }
  async function unwrap(w, secret) {
    const k = await pwKey(secret, unb64(w.salt), w.iter);
    return new Uint8Array(await C.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, k, unb64(w.ct)));
  }
  const importPriv = (pk8) => C.importKey('pkcs8', pk8, CURVE, false, ['deriveBits']);
  const randomSecret = () => b64(rand(18)).replace(/\+/g, '-').replace(/\//g, '_');

  // Chiffre des octets pour le coffre (même format que tools/ajout.py)
  async function seal(keys, bytes) {
    const pub = await C.importKey('raw', unb64(keys.pub), CURVE, false, []);
    const eph = await C.generateKey(CURVE, true, ['deriveBits']);
    const iv = rand(12);
    const ct = await C.encrypt({ name: 'AES-GCM', iv }, await boxKey(eph.privateKey, pub), bytes);
    return { v: 1, epk: b64(await C.exportKey('raw', eph.publicKey)), iv: b64(iv), ct: b64(ct) };
  }

  async function open(priv, box) {
    const epk = await C.importKey('raw', unb64(box.epk), CURVE, false, []);
    return new Uint8Array(await C.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, await boxKey(priv, epk), unb64(box.ct)));
  }

  // Chiffrement symétrique pour un lien de partage : clé aléatoire placée dans le # du lien, jamais envoyée au serveur
  const b64u = (buf) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const newKey = () => b64u(rand(32));
  async function symEnc(key, bytes) {
    const k = await C.importKey('raw', unb64u(key), 'AES-GCM', false, ['encrypt']), iv = rand(12);
    return { iv: b64(iv), ct: b64(await C.encrypt({ name: 'AES-GCM', iv }, k, bytes)) };
  }
  async function symDec(key, box) {
    const k = await C.importKey('raw', unb64u(key), 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await C.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct)));
  }

  return { create, unlock, seal, open, wrap, unwrap, importPriv, randomSecret, b64, unb64, newKey, symEnc, symDec };
})();
if (typeof module !== 'undefined') module.exports = Vault;
