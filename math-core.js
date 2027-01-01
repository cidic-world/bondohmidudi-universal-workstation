(function (root) {
  "use strict";

  function round(value, precision = 6) {
    if (!Number.isFinite(value)) return value;
    if (!Number.isInteger(precision) || precision < 0 || precision > 15) {
      throw new RangeError("Precision must be a whole number from 0 to 15.");
    }
    // Beyond 1e21, decimal places are smaller than the number's representable precision.
    if (Math.abs(value) >= 1e21) return value;
    const factor = Math.pow(10, precision);
    return Math.round(value * factor) / factor;
  }

  function factorial(n) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 170) {
      throw new RangeError("Factorial requires a whole number from 0 to 170.");
    }
    let result = 1;
    for (let i = 2; i <= n; i++) result *= i;
    return result;
  }

  function combinations(n, r) {
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(r) ||
        n < 0 || r < 0 || r > n || n > 170) {
      throw new RangeError("Use whole numbers with 0 ≤ r ≤ n ≤ 170.");
    }
    const k = Math.min(r, n - r);
    let result = 1;
    for (let i = 1; i <= k; i++) {
      result = result * (n - k + i) / i;
      if (!Number.isFinite(result)) throw new RangeError("Combination result exceeds the supported numeric range.");
    }
    return Math.round(result);
  }

  function permutations(n, r) {
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(r) ||
        n < 0 || r < 0 || r > n || n > 170) {
      throw new RangeError("Use whole numbers with 0 ≤ r ≤ n ≤ 170.");
    }
    let result = 1;
    for (let i = 0; i < r; i++) {
      result *= n - i;
      if (!Number.isFinite(result)) throw new RangeError("Permutation result exceeds the supported numeric range.");
    }
    return result;
  }

  function statistics(values) {
    if (!Array.isArray(values) || values.length === 0 || values.length > 10000 ||
        values.some(value => !Number.isFinite(value))) {
      throw new TypeError("Provide 1–10,000 finite numeric values.");
    }

    let sum = 0, compensation = 0, mean = 0, m2 = 0;
    const counts = new Map();
    let mode = values[0], maxCount = 0;

    values.forEach((value, index) => {
      // Kahan compensated sum limits avoidable floating-point accumulation error.
      const adjusted = value - compensation;
      const nextSum = sum + adjusted;
      compensation = (nextSum - sum) - adjusted;
      sum = nextSum;

      const delta = value - mean;
      mean += delta / (index + 1);
      m2 += delta * (value - mean);

      const count = (counts.get(value) || 0) + 1;
      counts.set(value, count);
      if (count > maxCount) {
        maxCount = count;
        mode = value;
      }
    });

    if (![sum, mean, m2].every(Number.isFinite)) {
      throw new RangeError("Dataset exceeds the supported numeric range.");
    }

    const sorted = values.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const median = sorted.length % 2
      ? sorted[middle]
      : sorted[middle - 1] / 2 + sorted[middle] / 2;
    const min = sorted[0], max = sorted[sorted.length - 1];
    const range = max - min;
    const variance = Math.max(0, m2 / values.length);
    const standardDeviation = Math.sqrt(variance);
    const sampleVariance = values.length > 1 ? Math.max(0, m2 / (values.length - 1)) : null;
    const sampleStandardDeviation = sampleVariance === null ? null : Math.sqrt(sampleVariance);

    if (![median, range, variance, standardDeviation, ...(sampleVariance === null ? [] : [sampleVariance, sampleStandardDeviation])].every(Number.isFinite)) {
      throw new RangeError("Dataset exceeds the supported numeric range.");
    }
    return Object.freeze({
      count: values.length, sum, mean, median, mode,
      variance, standardDeviation, sampleVariance, sampleStandardDeviation, min, max, range
    });
  }

  root.ZerashMathCore = Object.freeze({ round, factorial, combinations, permutations, statistics });
})(typeof window !== "undefined" ? window : globalThis);
