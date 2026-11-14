// emapanel/app/frontend/src/services/dograh.ts
let loadPromise: Promise<DograhWidgetApi> | null = null;
let listenersAttached = false;

function normalizeStatus(status: string): DograhCallStatus {
  if (status === 'connecting' || status === 'connected' || status === 'failed') return status;
  return 'idle';
}

export interface DograhCallbacks {
  onStatus: (status: DograhCallStatus) => void;
  onError: (message: string) => void;
}

export function loadDograh(callbacks: DograhCallbacks): Promise<DograhWidgetApi> {
  if (window.DograhWidget) {
    attachCallbacks(window.DograhWidget, callbacks);
    return Promise.resolve(window.DograhWidget);
  }
  if (loadPromise) return loadPromise;

  const token = import.meta.env.VITE_DOGRAH_EMBED_TOKEN;
  const endpoint = (import.meta.env.VITE_DOGRAH_API_ENDPOINT || 'https://voice.emait.online').replace(/\/$/, '');
  const environment = import.meta.env.VITE_DOGRAH_ENVIRONMENT || 'production';
  if (!token) return Promise.reject(new Error('توکن Embed در فایل frontend/.env تنظیم نشده است.'));

  loadPromise = new Promise<DograhWidgetApi>((resolve, reject) => {
    const existing = document.getElementById('dograh-widget') as HTMLScriptElement | null;
    const script = existing || document.createElement('script');

    const onLoad = () => {
      if (!window.DograhWidget) {
        reject(new Error('اسکریپت Dograh بارگذاری شد، اما API در دسترس نیست.'));
        return;
      }
      attachCallbacks(window.DograhWidget, callbacks);
      resolve(window.DograhWidget);
    };
    const onError = () => reject(new Error('بارگذاری سرویس صوتی Dograh ناموفق بود.'));

    if (existing) {
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener('error', onError, { once: true });
    } else {
      script.id = 'dograh-widget';
      script.async = true;
      script.dataset.dograhContext = JSON.stringify({
        page_url: window.location.href,
        today: new Date().toISOString().slice(0, 10),
      });
      script.src = `${endpoint}/embed/dograh-widget.js?token=${encodeURIComponent(token)}&environment=${encodeURIComponent(environment)}&apiEndpoint=${encodeURIComponent(endpoint)}`;
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener('error', onError, { once: true });
      document.head.appendChild(script);
    }
  }).catch((error) => {
    loadPromise = null;
    throw error;
  });

  return loadPromise;
}

function attachCallbacks(widget: DograhWidgetApi, callbacks: DograhCallbacks) {
  if (listenersAttached) return;
  listenersAttached = true;
  widget.onStatusChange((status) => callbacks.onStatus(normalizeStatus(status)));
  widget.onCallStart(() => callbacks.onStatus('connecting'));
  widget.onCallEnd(() => callbacks.onStatus('idle'));
  widget.onError((error) => {
    callbacks.onStatus('failed');
    const message = error instanceof Error ? error.message : 'در برقراری تماس خطایی رخ داد.';
    callbacks.onError(message);
  });
}
