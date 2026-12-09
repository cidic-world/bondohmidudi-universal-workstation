/* Strict validation helpers for advanced plot, OCR and date/time inputs. */
(function (root) {
  "use strict";

  function finiteNumber(value, label) {
    if (value === null || value === undefined || String(value).trim() === "") throw new Error(label + " is required.");
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Error(label + " must be a finite number.");
    return n;
  }

  function wholeNumber(value, label, min, max) {
    const raw = String(value ?? "");
    if (!/^[+-]?\d+$/.test(raw)) throw new Error(label + " must be a whole number.");
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n < min || n > max) {
      throw new Error(label + " must be between " + min + " and " + max + ".");
    }
    return n;
  }

  function validatePlot(config) {
    const expression = String(config.expression ?? "").trim();
    if (!expression) throw new Error("Enter a function.");
    if (expression.length > 500) throw new Error("Function is too long (maximum 500 characters).");
    const xmin = finiteNumber(config.xmin, "x min");
    const xmax = finiteNumber(config.xmax, "x max");
    if (!(xmax > xmin)) throw new Error("x max must be greater than x min.");
    if (xmax - xmin > 1000000) throw new Error("The x-axis range is too wide (maximum span 1,000,000).");
    const samples = wholeNumber(config.samples, "Samples", 50, 2000);
    const parameter = String(config.parameter ?? "a").trim() || "a";
    if (!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(parameter)) {
      throw new Error("Parameter name must start with a letter and contain only letters, numbers or underscores.");
    }
    if (["x", "pi", "e", "i", "true", "false", "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "sqrt", "log", "ln", "abs", "exp", "min", "max", "pow"].includes(parameter.toLowerCase())) {
      throw new Error("Choose a parameter name other than x or a reserved constant.");
    }
    const parameterValue = finiteNumber(config.parameterValue, "Parameter value");
    return { expression, xmin, xmax, samples, parameter, parameterValue };
  }

  function validateSurface(config) {
    const expression = String(config.expression ?? "").trim();
    if (!expression) throw new Error("Enter a surface function.");
    if (expression.length > 500) throw new Error("Function is too long (maximum 500 characters).");
    const xmin = finiteNumber(config.xmin, "x min");
    const xmax = finiteNumber(config.xmax, "x max");
    const ymin = finiteNumber(config.ymin, "y min");
    const ymax = finiteNumber(config.ymax, "y max");
    if (!(xmax > xmin) || !(ymax > ymin)) throw new Error("Each axis maximum must be greater than its minimum.");
    if (xmax - xmin > 100000 || ymax - ymin > 100000) throw new Error("Axis range is too wide (maximum span 100,000).");
    const steps = wholeNumber(config.steps, "Grid steps", 5, 120);
    return { expression, xmin, xmax, ymin, ymax, steps };
  }

  function validateImageFile(file, maxBytes = 10 * 1024 * 1024) {
    if (!file) throw new Error("Choose an image first.");
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/bmp"];
    if (!allowed.includes(String(file.type || "").toLowerCase())) {
      throw new Error("Use a JPEG, PNG, WebP or BMP image.");
    }
    if (!Number.isFinite(file.size) || file.size <= 0) throw new Error("The selected image is empty.");
    if (file.size > maxBytes) throw new Error("Image is too large. Maximum size is 10 MB.");
    return true;
  }

  function validateImageDimensions(width, height, maxPixels = 24000000) {
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
      throw new Error("Image dimensions could not be read.");
    }
    if (width * height > maxPixels) throw new Error("Image dimensions are too large. Maximum is 24 megapixels.");
    return true;
  }

  function parseISODate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return { year, month, day };
  }

  function dateStamp(parts) {
    return Date.UTC(parts.year, parts.month - 1, parts.day);
  }

  function daysBetween(from, to) {
    const a = parseISODate(from), b = parseISODate(to);
    if (!a || !b) throw new Error("Enter two valid calendar dates.");
    return Math.round((dateStamp(b) - dateStamp(a)) / 86400000);
  }

  function addDays(value, amount) {
    const parts = parseISODate(value);
    if (!parts) throw new Error("Choose a valid base date.");
    const shift = wholeNumber(amount, "Day shift", -1000000, 1000000);
    const date = new Date(dateStamp(parts) + shift * 86400000);
    if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
      throw new Error("The shifted date is outside the supported range.");
    }
    return date.toISOString().slice(0, 10);
  }

  function ageOn(birthValue, todayValue) {
    const birth = parseISODate(birthValue);
    if (!birth) throw new Error("Choose a valid birthdate.");
    const now = todayValue instanceof Date ? todayValue : new Date(todayValue);
    if (!Number.isFinite(now.getTime())) throw new Error("Current date is invalid.");
    const today = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
    if (dateStamp(birth) > Date.UTC(today.year, today.month - 1, today.day)) {
      throw new Error("Birthdate cannot be in the future.");
    }
    let totalMonths = (today.year - birth.year) * 12 + (today.month - birth.month);
    const candidateYear = birth.year + Math.floor((birth.month - 1 + totalMonths) / 12);
    const candidateMonth = ((birth.month - 1 + totalMonths) % 12) + 1;
    const candidateDay = Math.min(birth.day, new Date(Date.UTC(candidateYear, candidateMonth, 0)).getUTCDate());
    if (Date.UTC(candidateYear, candidateMonth - 1, candidateDay) > Date.UTC(today.year, today.month - 1, today.day)) {
      totalMonths--;
    }
    const anniversaryYear = birth.year + Math.floor((birth.month - 1 + totalMonths) / 12);
    const anniversaryMonth = ((birth.month - 1 + totalMonths) % 12) + 1;
    const anniversaryDay = Math.min(birth.day, new Date(Date.UTC(anniversaryYear, anniversaryMonth, 0)).getUTCDate());
    const days = Math.round((Date.UTC(today.year, today.month - 1, today.day) -
      Date.UTC(anniversaryYear, anniversaryMonth - 1, anniversaryDay)) / 86400000);
    return { years: Math.floor(totalMonths / 12), months: totalMonths % 12, days };
  }

  function validateTimeZones(value) {
    const zones = String(value ?? "").split(",").map(z => z.trim()).filter(Boolean);
    if (!zones.length) throw new Error("Enter at least one time zone.");
    if (zones.length > 10) throw new Error("Enter no more than 10 time zones.");
    return zones;
  }

  const api = {
    finiteNumber, wholeNumber, validatePlot, validateSurface,
    validateImageFile, validateImageDimensions,
    parseISODate, daysBetween, addDays, ageOn, validateTimeZones
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ZerashSpecialInputValidation = api;
})(typeof window !== "undefined" ? window : globalThis);
