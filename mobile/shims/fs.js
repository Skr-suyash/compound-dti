// Mobile has no server filesystem. Reads fail like a missing file.
const missing = () => { const e = new Error("File system is unavailable on mobile."); e.code = "ENOENT"; return e; };
const fail = async () => { throw missing(); };
const promises = { readFile: fail, writeFile: fail, mkdir: async () => {}, rm: async () => {}, unlink: fail, stat: fail, access: fail, open: fail, readdir: async () => [] };
module.exports = {
  ...promises,
  promises,
  existsSync: () => false,
  stat: (_p, cb) => cb(missing()),
  readFile: (_p, _o, cb) => (cb || _o)(missing()),
};
