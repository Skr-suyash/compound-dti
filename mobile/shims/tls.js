// Node `tls` for pg: upgrade the plain Postgres socket after SSLRequest.
const TcpSockets = require("react-native-tcp-socket");

function connect(options) {
  const opts = {};
  if (options.ca) opts.ca = options.ca;
  if (options.rejectUnauthorized === false) opts.rejectUnauthorized = false;
  const secure = new TcpSockets.TLSSocket(options.socket, opts);
  secure.writable = true;
  secure.once("close", () => { secure.writable = false; });
  secure.ref = () => secure;
  secure.unref = () => secure;
  const origKeep = secure.setKeepAlive?.bind(secure);
  secure.setKeepAlive = (...a) => { try { return origKeep?.(...a); } catch { return secure; } };
  return secure;
}

module.exports = { connect };
