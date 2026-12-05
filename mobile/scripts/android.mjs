// Build a standalone release APK and install it on the USB-connected phone.
//   npm run android            build + install
//   npm run android -- --local also forward the laptop's local Postgres (testing only)
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const android = path.join(root, "android");
const win = process.platform === "win32";
const args = new Set(process.argv.slice(2));

function run(cmd, cmdArgs, opts = {}) {
  console.log(`> ${cmd} ${cmdArgs.join(" ")}`);
  const r = spawnSync(cmd, cmdArgs, { stdio: "inherit", shell: win, ...opts });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const env = { ...process.env, NODE_USE_ENV_PROXY: "1" };

// Gradle needs JDK 17-21.
if (win && !env.JAVA_HOME?.includes("jdk-21") && fs.existsSync("C:/Program Files/Java/jdk-21")) env.JAVA_HOME = "C:/Program Files/Java/jdk-21";

// Android SDK location (prebuild does not write local.properties).
const sdkGuess = [env.ANDROID_HOME, env.ANDROID_SDK_ROOT, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Android", "Sdk")].find((p) => p && fs.existsSync(p));
if (sdkGuess) env.ANDROID_HOME = sdkGuess;

// Gradle ignores HTTP(S)_PROXY, so pass the proxy as JVM properties.
const proxy = env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy;
const gradleProps = [];
if (proxy) {
  const u = new URL(proxy);
  for (const scheme of ["http", "https"]) gradleProps.push(`-D${scheme}.proxyHost=${u.hostname}`, `-D${scheme}.proxyPort=${u.port || 80}`);
  env.GRADLE_OPTS = `${env.GRADLE_OPTS ?? ""} ${gradleProps.join(" ")}`.trim();
}

if (!fs.existsSync(path.join(root, "compound.env"))) {
  console.error("mobile/compound.env is missing. Copy compound.env.example and fill it in.");
  process.exit(1);
}

if (!fs.existsSync(android) || args.has("--clean")) run("npx", ["expo", "prebuild", "--platform", "android", "--no-install"], { cwd: root, env });

// The SDK's CMake ships ninja 1.10, which cannot write past Windows' 260-character path limit (react-native-worklets
// hits it). Use a project-local copy of that CMake with a long-path-aware ninja from PyPI instead.
const toPosix = (p) => p.split(path.sep).join("/");
let cmakeDir = null;
if (win && env.ANDROID_HOME) {
  const sdkCmake = path.join(env.ANDROID_HOME, "cmake", "3.22.1");
  const tools = path.join(root, ".tools");
  const localCmake = path.join(tools, "cmake");
  const ninja = path.join(tools, "py", "bin", "ninja.exe");
  if (fs.existsSync(sdkCmake)) {
    if (!fs.existsSync(ninja)) run("python", ["-m", "pip", "install", "--target", path.join(tools, "py"), "ninja"], { env });
    if (!fs.existsSync(path.join(localCmake, "bin", "cmake.exe"))) {
      fs.cpSync(sdkCmake, localCmake, { recursive: true });
      for (const dir of fs.readdirSync(path.join(root, "node_modules"), { withFileTypes: true }))
        if (dir.isDirectory()) fs.rmSync(path.join(root, "node_modules", dir.name, "android", ".cxx"), { recursive: true, force: true });
      fs.rmSync(path.join(android, "app", ".cxx"), { recursive: true, force: true });
    }
    fs.copyFileSync(ninja, path.join(localCmake, "bin", "ninja.exe"));
    cmakeDir = localCmake;
  }
}

if (env.ANDROID_HOME)
  fs.writeFileSync(path.join(android, "local.properties"), `sdk.dir=${toPosix(env.ANDROID_HOME)}\n${cmakeDir ? `cmake.dir=${toPosix(cmakeDir)}\n` : ""}`);

let abi = "arm64-v8a";
try {
  abi = execFileSync("adb", ["shell", "getprop", "ro.product.cpu.abi"], { encoding: "utf8" }).trim() || abi;
} catch {}

run(win ? path.join(android, "gradlew.bat") : "./gradlew", ["assembleRelease", `-PreactNativeArchitectures=${abi}`, ...gradleProps], { cwd: android, env });

const apk = path.join(android, "app", "build", "outputs", "apk", "release", "app-release.apk");
console.log(`APK: ${apk}`);
if (args.has("--no-install")) process.exit(0);
run("adb", ["install", "-r", apk]);
if (args.has("--local")) run("adb", ["reverse", "tcp:55432", "tcp:55432"]);
run("adb", ["shell", "monkey", "-p", "app.compound.mobile", "-c", "android.intent.category.LAUNCHER", "1"]);
