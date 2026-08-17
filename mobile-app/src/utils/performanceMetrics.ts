type MetricEntry = {
  name: string;
  durationMs: number;
  at: string;
  meta?: Record<string, unknown>;
};

const marks = new Map<string, number>();
const entries: MetricEntry[] = [];
let startupMarked = false;

function nowMs(): number {
  return Date.now();
}

function record(name: string, durationMs: number, meta?: Record<string, unknown>): void {
  entries.push({
    name,
    durationMs: Math.round(durationMs),
    at: new Date().toISOString(),
    meta,
  });
  if (__DEV__) {
    console.log(`[perf] ${name}: ${Math.round(durationMs)}ms`, meta ?? '');
  }
}

export function markStartup(): void {
  if (startupMarked) return;
  startupMarked = true;
  marks.set('app.startup', nowMs());
}

export function markStartupComplete(): void {
  const start = marks.get('app.startup');
  if (start == null) return;
  record('app.startup', nowMs() - start);
}

export function startMeasure(name: string): void {
  marks.set(name, nowMs());
}

export function endMeasure(name: string, meta?: Record<string, unknown>): number {
  const start = marks.get(name);
  if (start == null) return 0;
  const duration = nowMs() - start;
  record(name, duration, meta);
  marks.delete(name);
  return duration;
}

export function measureScreenRender(screenName: string): () => void {
  const key = `screen.${screenName}`;
  startMeasure(key);
  return () => endMeasure(key, { screen: screenName });
}

export function recordSearchLatency(query: string, durationMs: number, resultCount: number): void {
  record('search.latency', durationMs, { query: query.slice(0, 40), resultCount });
}

export function recordImageLoad(uri: string | undefined, durationMs: number, success: boolean): void {
  record('image.load', durationMs, {
    success,
    uri: uri ? uri.slice(-48) : undefined,
  });
}

export function getPerformanceReport(): {
  metrics: MetricEntry[];
  summary: {
    startupMs: number | null;
    avgSearchMs: number | null;
    avgImageLoadMs: number | null;
    screenRenders: Record<string, number>;
  };
} {
  const startup = entries.find((e) => e.name === 'app.startup');
  const searches = entries.filter((e) => e.name === 'search.latency');
  const images = entries.filter((e) => e.name === 'image.load' && e.meta?.success === true);
  const screens = entries.filter((e) => e.name.startsWith('screen.'));

  const avg = (list: MetricEntry[]) =>
    list.length ? Math.round(list.reduce((s, e) => s + e.durationMs, 0) / list.length) : null;

  const screenRenders: Record<string, number> = {};
  screens.forEach((e) => {
    const screen = String(e.meta?.screen ?? e.name);
    screenRenders[screen] = e.durationMs;
  });

  return {
    metrics: [...entries],
    summary: {
      startupMs: startup?.durationMs ?? null,
      avgSearchMs: avg(searches),
      avgImageLoadMs: avg(images),
      screenRenders,
    },
  };
}

export function resetPerformanceMetrics(): void {
  marks.clear();
  entries.length = 0;
  startupMarked = false;
}
