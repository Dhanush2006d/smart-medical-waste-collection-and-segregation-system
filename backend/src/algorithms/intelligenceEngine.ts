export interface DailySeriesPoint {
  date: string;
  actualKg: number;
}

export interface ForecastPoint {
  date: string;
  predictedKg: number;
  lowerBoundKg: number;
  upperBoundKg: number;
}

/**
 * Combines 7-day moving average and ordinary least-squares linear regression
 * to generate a 7-day statistical waste generation forecast.
 * Clearly marked as an estimate/prediction, never actual recorded quantities.
 */
export const forecastWasteGeneration = (
  series: DailySeriesPoint[],
  horizonDays = 7
): {
  historicalPoints: DailySeriesPoint[];
  predictedPoints: ForecastPoint[];
  slopePerDay: number;
  movingAverageKg: number;
} => {
  if (series.length === 0) {
    const today = new Date();
    const emptyForecast: ForecastPoint[] = Array.from({ length: horizonDays }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() + i + 1);
      return {
        date: d.toISOString().slice(0, 10),
        predictedKg: 0,
        lowerBoundKg: 0,
        upperBoundKg: 0
      };
    });
    return { historicalPoints: [], predictedPoints: emptyForecast, slopePerDay: 0, movingAverageKg: 0 };
  }

  const n = series.length;
  const recentWindow = series.slice(-Math.min(7, n));
  const movingAvg =
    recentWindow.reduce((sum, p) => sum + p.actualKg, 0) / Math.max(1, recentWindow.length);

  // Linear regression y = a + b * x
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += series[i].actualKg;
    sumXY += i * series[i].actualKg;
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  // Residual standard deviation for confidence band
  const residuals = series.map((p, i) => p.actualKg - (intercept + slope * i));
  const variance =
    residuals.reduce((acc, r) => acc + r * r, 0) / Math.max(1, n - 1);
  const stdDev = Math.sqrt(variance);

  const lastDate = new Date(series[series.length - 1].date);
  const predictedPoints: ForecastPoint[] = [];

  for (let k = 1; k <= horizonDays; k++) {
    const futureDate = new Date(lastDate);
    futureDate.setDate(futureDate.getDate() + k);
    const regVal = intercept + slope * (n - 1 + k);
    // Blend 50% linear trend + 50% moving average for stability on noisy small datasets
    const blended = Math.max(0, 0.5 * regVal + 0.5 * movingAvg);
    const band = Math.max(blended * 0.12, stdDev * 1.2);

    predictedPoints.push({
      date: futureDate.toISOString().slice(0, 10),
      predictedKg: Number(blended.toFixed(2)),
      lowerBoundKg: Number(Math.max(0, blended - band).toFixed(2)),
      upperBoundKg: Number((blended + band).toFixed(2))
    });
  }

  return {
    historicalPoints: series,
    predictedPoints,
    slopePerDay: Number(slope.toFixed(3)),
    movingAverageKg: Number(movingAvg.toFixed(2))
  };
};
