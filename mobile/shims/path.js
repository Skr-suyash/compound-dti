// Minimal POSIX path helpers.
const normalize = (p) => {
  const abs = p.startsWith("/");
  const out = [];
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop(); else out.push(part);
  }
  return (abs ? "/" : "") + out.join("/");
};
const join = (...parts) => normalize(parts.filter(Boolean).join("/"));
const resolve = (...parts) => normalize(["/app", ...parts].reduce((acc, p) => (p.startsWith("/") ? p : acc + "/" + p)));
const basename = (p, ext) => { const b = p.split("/").pop() || ""; return ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; };
const dirname = (p) => p.split("/").slice(0, -1).join("/") || "/";
const extname = (p) => { const b = basename(p); const i = b.lastIndexOf("."); return i > 0 ? b.slice(i) : ""; };
module.exports = { join, resolve, normalize, basename, dirname, extname, sep: "/", relative: (_a, b) => b, isAbsolute: (p) => p.startsWith("/") };
module.exports.posix = module.exports;
