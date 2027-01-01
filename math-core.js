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

  function surfaceEstimator(length,width,coverage,coats=2){
    if(![length,width,coverage,coats].every(Number.isFinite)||length<=0||width<=0||coverage<=0||!Number.isInteger(coats)||coats<1||coats>100)throw new RangeError("Use positive dimensions and coverage, and 1–100 whole coats.");
    const area=length*width,totalArea=area*coats,units=Math.ceil(totalArea/coverage);
    if(![area,totalArea,units].every(Number.isFinite))throw new RangeError("Estimator result exceeds the supported numeric range.");
    return {area,totalArea,coats,coverage,units,formula:"Units = ceil((length × width × coats) / coverage per unit)",assumptions:"Rectangular single-surface estimate; assumes entered coverage applies to each coat and excludes waste, substrate absorption, openings, cuts and overlap."};
  }
  function fuel(distance,efficiency,pricePerLitre){
    if(![distance,efficiency,pricePerLitre].every(Number.isFinite)||distance<0||efficiency<=0||pricePerLitre<0)throw new RangeError("Distance and price must be non-negative; fuel efficiency must be positive.");
    const litres=distance/efficiency,cost=litres*pricePerLitre;
    if(![litres,cost].every(Number.isFinite))throw new RangeError("Fuel estimate exceeds the supported numeric range.");
    return {litres,cost,formula:"Fuel (L) = distance (km) / efficiency (km/L); cost = litres × price per litre",assumptions:"Assumes constant stated fuel efficiency and price; excludes idling, traffic, route, load, terrain and price changes."};
  }
  function baseConvert(raw,from){
    const value=String(raw??"").trim(),valid=from===2?/^[01]+$/:from===8?/^[0-7]+$/:from===10?/^\\d+$/:from===16?/^[0-9a-f]+$/i:null;
    if(!valid)throw new RangeError("Choose a supported base: 2, 8, 10 or 16.");
    if(!value||!valid.test(value))throw new TypeError("The value contains digits not valid for base "+from+".");
    const decimal=parseInt(value,from);if(!Number.isSafeInteger(decimal))throw new RangeError("Value exceeds the safe integer range.");
    return {decimal,binary:decimal.toString(2),octal:decimal.toString(8),hexadecimal:decimal.toString(16).toUpperCase()};
  }
  root.ZerashMathCore = Object.freeze({ round, factorial, combinations, permutations, statistics, surfaceEstimator, fuel, baseConvert });
})(typeof window !== "undefined" ? window : globalThis);
