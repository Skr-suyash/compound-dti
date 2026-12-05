// Real pg, with settings that suit a phone: no channel binding (the socket
// polyfill can't expose the peer certificate) and a small pool.
const pg = require("pg/lib/index.js");
const BasePool = pg.Pool;

class Pool extends BasePool {
  constructor(config = {}) {
    super({
      ...config,
      enableChannelBinding: false,
      keepAlive: false,
      max: Math.min(Number(config.max ?? 3), 3),
      connectionTimeoutMillis: Math.max(Number(config.connectionTimeoutMillis ?? 0), 15000),
      idleTimeoutMillis: 30000,
    });
  }
}

module.exports = { ...pg, Pool, default: { ...pg, Pool } };
