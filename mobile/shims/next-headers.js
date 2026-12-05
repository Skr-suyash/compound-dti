// `next/headers` cookies(), backed by a persisted on-device jar.
const jar = require("./cookie-jar");

async function cookies() {
  return {
    get(name) {
      const value = jar.get(name);
      return value == null ? undefined : { name, value };
    },
    set(name, value, options) {
      jar.set(name, value, options);
    },
    delete(name) {
      jar.remove(name);
    },
    has(name) {
      return jar.get(name) != null;
    },
  };
}

async function headers() {
  return new Map();
}

module.exports = { cookies, headers };
