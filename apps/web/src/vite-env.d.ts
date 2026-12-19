/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OBSIDIAN_ADDRESS?: string;
  readonly VITE_USDC_ADDRESS?: string;
  readonly VITE_CUSDC_ADDRESS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
