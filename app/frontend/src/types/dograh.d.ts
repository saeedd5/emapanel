// emapanel/app/frontend/src/types/dograh.d.ts
export {};

declare global {
  type DograhCallStatus = 'idle' | 'connecting' | 'connected' | 'failed';

  interface DograhWidgetApi {
    start: () => void | Promise<void>;
    end: () => void | Promise<void>;
    setContext: (context: Record<string, unknown>) => void;
    onCallStart: (callback: (...args: unknown[]) => void) => void;
    onCallEnd: (callback: (...args: unknown[]) => void) => void;
    onStatusChange: (callback: (status: string) => void) => void;
    onError: (callback: (error: unknown) => void) => void;
  }

  interface Window {
    DograhWidget?: DograhWidgetApi;
  }
}
