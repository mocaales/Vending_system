/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_HEARTBEAT_URL_ALES: string;
  readonly VITE_HEARTBEAT_URL_NEJC: string;
  readonly VITE_HEARTBEAT_URL_DARKO: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
