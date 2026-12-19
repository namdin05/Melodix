import { createMockBackend, type MockBackend } from "@melodix/shared/mock";
import { storage } from "./storage";

// Mock mode: the backend runs inside the app on demo data kept on this device.

const DEFAULT_LATENCY_MS = 200;
let backend: MockBackend | undefined;

function latency(): number {
  const value = Number(process.env.EXPO_PUBLIC_MOCK_LATENCY_MS ?? DEFAULT_LATENCY_MS);
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_LATENCY_MS;
}

/** The on-device demo backend (created on first use). */
export function mockBackend(): MockBackend {
  backend ??= createMockBackend({ storage, latencyMs: latency() });
  return backend;
}
