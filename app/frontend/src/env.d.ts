/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_DOGRAH_EMBED_TOKEN?: string;
  readonly VITE_DOGRAH_API_ENDPOINT?: string;
  readonly VITE_DOGRAH_ENVIRONMENT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
