// The subset of Node `crypto` used by pg and src/server, in pure JS.
const { Buffer } = require("buffer");
const { sha256, sha512 } = require("@noble/hashes/sha2.js");
const { sha1, md5 } = require("@noble/hashes/legacy.js");
const { hmac } = require("@noble/hashes/hmac.js");
const { pbkdf2 } = require("@noble/hashes/pbkdf2.js");
const ExpoCrypto = require("expo-crypto");

const algorithms = { sha256, sha512, sha1, md5, "sha-256": sha256, "sha-512": sha512, "sha-1": sha1 };
const algo = (name) => {
  const fn = algorithms[String(name).toLowerCase()];
  if (!fn) throw new Error(`Unsupported hash: ${name}`);
  return fn;
};
const bytes = (data, encoding) => {
  if (typeof data === "string") return new Uint8Array(Buffer.from(data, encoding || "utf8"));
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  throw new TypeError("Unsupported data for hashing");
};
const output = (digest, encoding) => {
  const buf = Buffer.from(digest);
  return encoding ? buf.toString(encoding) : buf;
};

function createHash(name) {
  const h = algo(name).create();
  return {
    update(data, enc) { h.update(bytes(data, enc)); return this; },
    digest(enc) { return output(h.digest(), enc); },
  };
}

function createHmac(name, key) {
  const h = hmac.create(algo(name), bytes(key));
  return {
    update(data, enc) { h.update(bytes(data, enc)); return this; },
    digest(enc) { return output(h.digest(), enc); },
  };
}

function getRandomValues(array) {
  return ExpoCrypto.getRandomValues(array);
}

function randomBytes(size) {
  const buf = Buffer.alloc(size);
  getRandomValues(new Uint8Array(buf.buffer, buf.byteOffset, size));
  return buf;
}

function randomUUID() {
  return ExpoCrypto.randomUUID();
}

function randomInt(min, max) {
  if (max === undefined) {
    max = min;
    min = 0;
  }
  const range = max - min;
  const space = 2 ** 48;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || range <= 0 || range >= space) {
    throw new RangeError("Invalid random integer range");
  }
  const limit = space - (space % range);
  let value;
  do {
    value = randomBytes(6).readUIntBE(0, 6);
  } while (value >= limit);
  return min + value % range;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) throw new RangeError("Input buffers must have the same byte length");
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// WebCrypto subset used by pg's SCRAM-SHA-256 login.
const subtle = {
  async digest(name, data) {
    const n = typeof name === "string" ? name : name.name;
    return algo(n)(bytes(data)).buffer.slice(0);
  },
  async importKey(_format, keyData, algorithm) {
    return { raw: bytes(keyData).slice(), algorithm };
  },
  async sign(_algorithm, key, data) {
    const hashName = key.algorithm?.hash?.name ?? key.algorithm?.hash ?? "SHA-256";
    return hmac(algo(hashName), key.raw, bytes(data)).buffer.slice(0);
  },
  async deriveBits(params, key, length) {
    const hashName = params.hash?.name ?? params.hash ?? "SHA-256";
    const out = pbkdf2(algo(hashName), key.raw, bytes(params.salt), { c: params.iterations, dkLen: length / 8 });
    return out.buffer.slice(0);
  },
};

const webcrypto = { getRandomValues, randomUUID, subtle };

module.exports = { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual, getRandomValues, webcrypto, subtle };
