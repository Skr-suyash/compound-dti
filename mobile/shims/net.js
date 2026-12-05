// Node `net` for pg, backed by react-native-tcp-socket.
const TcpSockets = require("react-native-tcp-socket");
const Base = TcpSockets.Socket;

class Socket extends Base {
  constructor() {
    super();
    this.writable = false;
    this.once("connect", () => { this.writable = true; });
    this.once("close", () => { this.writable = false; });
  }
  connect(port, host, callback) {
    if (typeof port === "object") return super.connect(port, host);
    return super.connect({ port: Number(port), host: host || "localhost" }, callback);
  }
  setKeepAlive(enable, delay) {
    try { return super.setKeepAlive(enable, delay); } catch { return this; }
  }
  setNoDelay(v) {
    try { return super.setNoDelay(v); } catch { return this; }
  }
  ref() { return this; }
  unref() { return this; }
  cork() {}
  uncork() {}
}

function isIP(input) {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(input)) return 4;
  if (/^[0-9a-f:]+$/i.test(input) && input.includes(":")) return 6;
  return 0;
}

module.exports = { Socket, isIP, isIPv4: (s) => isIP(s) === 4, isIPv6: (s) => isIP(s) === 6, createConnection: (o, cb) => new Socket().connect(o, cb) };
