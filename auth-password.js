'use strict';
// Password hashing + credential generation/validation for the VENOM login system.
//
//  * Hashing: Argon2id (npm package "argon2") when it can be loaded. If the native module is not available the
//    code falls back to scrypt (memory-hard, OWASP-listed) so the app still works; the algorithm in use is shown
//    on the Admin Dashboard and logged at start-up. Stored hashes are self-describing, so both can coexist and a
//    scrypt hash is transparently upgraded to Argon2id on the user's next successful login.
//  * Plaintext passwords are never stored or logged anywhere in this code base.

const crypto = require('crypto');
const { promisify } = require('util');
const scryptAsync = promisify(crypto.scrypt);

let argon2 = null;
try { argon2 = require('argon2'); } catch (e) { argon2 = null; }

// OWASP-recommended Argon2id minimum: 19 MiB memory, 2 iterations, 1 lane.
const ARGON_OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
const SCRYPT = { N: 32768, r: 8, p: 1, keyLen: 64, maxmem: 80 * 1024 * 1024 };

const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

function algorithm() { return argon2 ? 'argon2id' : 'scrypt'; }

async function hashPassword(plain) {
    const pw = String(plain);
    if (argon2) {
        return argon2.hash(pw, Object.assign({ type: argon2.argon2id }, ARGON_OPTS));
    }
    const salt = crypto.randomBytes(16);
    const key = await scryptAsync(pw, salt, SCRYPT.keyLen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: SCRYPT.maxmem });
    return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyPassword(stored, plain) {
    try {
        const s = String(stored || '');
        const pw = String(plain == null ? '' : plain);
        if (s.startsWith('$argon2')) {
            if (!argon2) return false;                      // an Argon2 hash but no module: fail closed
            return await argon2.verify(s, pw);
        }
        if (s.startsWith('scrypt$')) {
            const [, N, r, p, saltB64, keyB64] = s.split('$');
            const expected = Buffer.from(keyB64, 'base64');
            const key = await scryptAsync(pw, Buffer.from(saltB64, 'base64'), expected.length,
                { N: Number(N), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem });
            return key.length === expected.length && crypto.timingSafeEqual(key, expected);
        }
        return false;
    } catch (e) {
        return false;
    }
}

// True when a stored hash should be replaced at the next successful login (scrypt -> Argon2id upgrade).
function needsRehash(stored) {
    return !!argon2 && !String(stored || '').startsWith('$argon2id$');
}

// Constant-ish work for unknown users / Telegram mismatches so response time does not reveal which case happened.
let dummyHashPromise = null;
async function dummyVerify(plain) {
    if (!dummyHashPromise) dummyHashPromise = hashPassword(crypto.randomBytes(18).toString('hex'));
    await verifyPassword(await dummyHashPromise, plain);
    return false;
}

// ---------- User ID / password rules ----------
const USER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{3,31}$/;
const RESERVED_IDS = new Set(['admin', 'administrator', 'root', 'superadmin', 'super-admin', 'support', 'system', 'owner', 'moderator', 'null', 'undefined']);
const COMMON_PASSWORDS = new Set(['password123', 'password1234', '1234567890', '12345678910', 'qwerty12345', 'qwertyuiop1', 'letmein1234', 'welcome1234', 'admin12345', 'iloveyou123', 'venom12345', 'venom@12345']);

function validateUserId(raw) {
    const id = String(raw == null ? '' : raw).trim();
    if (!USER_ID_RE.test(id)) return { ok: false, error: 'User ID must be 4 to 32 characters: letters, numbers, dot, dash or underscore, starting with a letter or number.' };
    if (RESERVED_IDS.has(id.toLowerCase())) return { ok: false, error: 'This User ID is reserved. Please choose another one.' };
    return { ok: true, userId: id, lower: id.toLowerCase() };
}

function validatePassword(raw, userId) {
    const pw = String(raw == null ? '' : raw);
    if (pw.length < PASSWORD_MIN) return { ok: false, error: `Password must be at least ${PASSWORD_MIN} characters.` };
    if (pw.length > PASSWORD_MAX) return { ok: false, error: `Password can be at most ${PASSWORD_MAX} characters.` };
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return { ok: false, error: 'Password must contain at least one letter and one number.' };
    if (/^(.)\1+$/.test(pw)) return { ok: false, error: 'Password is too simple.' };
    if (COMMON_PASSWORDS.has(pw.toLowerCase())) return { ok: false, error: 'This password is too common. Choose a stronger one.' };
    if (userId && String(userId).length >= 4 && pw.toLowerCase().includes(String(userId).toLowerCase())) {
        return { ok: false, error: 'Password must not contain the User ID.' };
    }
    return { ok: true };
}

// ---------- Generators (crypto.randomInt: uniform, no modulo bias) ----------
const AMBIGUOUS_FREE = {
    upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    lower: 'abcdefghijkmnpqrstuvwxyz',
    digit: '23456789'
};
const pick = (set) => set[crypto.randomInt(set.length)];

// 16 characters (>= 90 bits), at least one upper, lower and digit, shown in 4 groups: "Xk7P-m2Qd-9Rwt-Hs4N".
function generatePassword() {
    const all = AMBIGUOUS_FREE.upper + AMBIGUOUS_FREE.lower + AMBIGUOUS_FREE.digit;
    for (;;) {
        const chars = [];
        for (let i = 0; i < 16; i++) chars.push(pick(all));
        const s = chars.join('');
        if (/[A-Z]/.test(s) && /[a-z]/.test(s) && /\d/.test(s)) return s.match(/.{4}/g).join('-');
    }
}

function generateUserId() {
    const set = AMBIGUOUS_FREE.lower + AMBIGUOUS_FREE.digit;
    let s = '';
    for (let i = 0; i < 6; i++) s += pick(set);
    return 'venom-' + s;
}

module.exports = {
    algorithm, hashPassword, verifyPassword, needsRehash, dummyVerify,
    validateUserId, validatePassword, generatePassword, generateUserId,
    PASSWORD_MIN, PASSWORD_MAX
};
