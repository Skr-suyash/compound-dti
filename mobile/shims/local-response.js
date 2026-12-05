// Small in-process Response used between the bundled API router and the app.
const { Buffer } = require("buffer");

class LocalHeaders {
  constructor(init) {
    this.map = {};
    if (init) for (const [k, v] of Object.entries(init)) this.map[k.toLowerCase()] = String(v);
  }
  get(name) { return this.map[name.toLowerCase()] ?? null; }
  set(name, value) { this.map[name.toLowerCase()] = String(value); }
  has(name) { return name.toLowerCase() in this.map; }
  forEach(fn) { for (const [k, v] of Object.entries(this.map)) fn(v, k); }
}

class LocalResponse {
  constructor(body, init = {}) {
    this.status = init.status ?? 200;
    this.ok = this.status >= 200 && this.status < 300;
    this.headers = new LocalHeaders(init.headers);
    this._body = body ?? null;
  }
  static json(data, init = {}) {
    return new LocalResponse(JSON.stringify(data), { ...init, headers: { "content-type": "application/json", ...(init.headers || {}) } });
  }
  static redirect(url, status = 307) {
    return new LocalResponse(null, { status, headers: { location: String(url) } });
  }
  async text() {
    if (this._body == null) return "";
    if (typeof this._body === "string") return this._body;
    return Buffer.from(this._body).toString("utf8");
  }
  async json() { return JSON.parse(await this.text()); }
  async arrayBuffer() {
    if (this._body == null) return new ArrayBuffer(0);
    const buf = typeof this._body === "string" ? Buffer.from(this._body) : Buffer.from(this._body);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  }
  async base64() {
    if (this._body == null) return "";
    return Buffer.from(this._body).toString("base64");
  }
}

module.exports = { LocalResponse, LocalHeaders };
