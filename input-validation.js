(function (root) {
  "use strict";
  function readNumber(value) {
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return NaN;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  function readInteger(value) {
    const raw = String(value == null ? "" : value).trim();
    if (!/^[+-]?\\d+$/.test(raw)) return NaN;
    const parsed = Number(raw);
    return Number.isSafeInteger(parsed) ? parsed : NaN;
  }
  function requireFinite(values, labels) {
    const missing = values.findIndex(value => !Number.isFinite(value));
    if (missing !== -1) {
      const label = labels && labels[missing] ? labels[missing] : "value";
      throw new Error(`Enter a valid number for ${label}.`);
    }
  }
  root.ZerashInputValidation = Object.freeze({ readNumber, readInteger, requireFinite });
})(typeof window !== "undefined" ? window : globalThis);
