// Session cookies stored on the phone so sign-in survives restarts.
const AsyncStorage = require("@react-native-async-storage/async-storage").default;
const KEY = "compound.cookies.v1";
let store = {};
let loaded = false;

async function load() {
  if (loaded) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    store = raw ? JSON.parse(raw) : {};
  } catch {
    store = {};
  }
  const now = Date.now();
  for (const [k, v] of Object.entries(store)) if (v.expires && v.expires < now) delete store[k];
  loaded = true;
}

function persist() {
  AsyncStorage.setItem(KEY, JSON.stringify(store)).catch(() => {});
}

function get(name) {
  const entry = store[name];
  if (!entry) return null;
  if (entry.expires && entry.expires < Date.now()) {
    delete store[name];
    persist();
    return null;
  }
  return entry.value;
}

function set(name, value, options = {}) {
  let expires = null;
  if (options.expires) expires = new Date(options.expires).getTime();
  else if (options.maxAge != null) expires = Date.now() + Number(options.maxAge) * 1000;
  store[name] = { value: String(value), expires };
  persist();
}

function remove(name) {
  delete store[name];
  persist();
}

module.exports = { load, get, set, remove };
