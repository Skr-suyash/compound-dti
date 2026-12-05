// Node's util/types, the parts pg uses.
const tag = (v) => Object.prototype.toString.call(v);
module.exports = {
  isDate: (v) => v instanceof Date || tag(v) === "[object Date]",
  isRegExp: (v) => v instanceof RegExp || tag(v) === "[object RegExp]",
  isUint8Array: (v) => v instanceof Uint8Array,
  isArrayBuffer: (v) => v instanceof ArrayBuffer,
};
