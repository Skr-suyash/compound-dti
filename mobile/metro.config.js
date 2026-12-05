// Bundles the shared web code in ../src with Node and Next.js shims.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, "..");
const shims = path.join(projectRoot, "shims");
const sharedSrc = path.join(repoRoot, "src") + path.sep;
const config = getDefaultConfig(projectRoot);

config.watchFolders = [path.join(repoRoot, "src")];
config.resolver.nodeModulesPaths = [path.join(projectRoot, "node_modules")];

const aliases = {
  net: "net.js",
  tls: "tls.js",
  crypto: "crypto.js",
  fs: "fs.js",
  "fs/promises": "fs-promises.js",
  path: "path.js",
  os: "os.js",
  dns: "dns.js",
  "timers/promises": "timers-promises.js",
  "util/types": "util-types.js",
  nodemailer: "nodemailer.js",
  "pg-native": "empty.js",
  "pg-cloudflare": "empty.js",
  "next/server": "next-server.js",
  "next/headers": "next-headers.js",
};
const packages = {
  stream: "readable-stream",
  events: "events",
  util: "util",
  string_decoder: "string_decoder",
  buffer: "buffer",
  process: "process",
};

const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = upstream ?? context.resolveRequest;
  const bare = moduleName.startsWith("node:") ? moduleName.slice(5) : moduleName;
  if (aliases[bare]) return { type: "sourceFile", filePath: path.join(shims, aliases[bare]) };
  if (packages[bare] && bare !== moduleName) return context.resolveRequest(context, packages[bare], platform);
  if (bare === "stream") return context.resolveRequest(context, "readable-stream", platform);
  if (moduleName === "pg" && !context.originModulePath.startsWith(shims))
    return { type: "sourceFile", filePath: path.join(shims, "pg.js") };
  if (moduleName.startsWith("@/")) return context.resolveRequest(context, path.join(repoRoot, "src", moduleName.slice(2)), platform);
  if (moduleName.startsWith("@m/")) return context.resolveRequest(context, path.join(projectRoot, "src", moduleName.slice(3)), platform);
  // Bare imports from the shared web code resolve from mobile/, never from the web app's node_modules.
  if (!moduleName.startsWith(".") && !path.isAbsolute(moduleName) && context.originModulePath.startsWith(sharedSrc))
    return context.resolveRequest({ ...context, originModulePath: path.join(projectRoot, "package.json") }, moduleName, platform);
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
