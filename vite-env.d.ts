/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_FIREBASE_API_KEY: string;
    readonly VITE_FIREBASE_AUTH_DOMAIN: string;
    readonly VITE_FIREBASE_PROJECT_ID: string;
    readonly VITE_FIREBASE_STORAGE_BUCKET: string;
    readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string;
    readonly VITE_FIREBASE_APP_ID: string;
    readonly VITE_EMAILJS_SERVICE_ID: string;
    readonly VITE_EMAILJS_TEMPLATE_ID: string;
    readonly VITE_EMAILJS_PUBLIC_KEY: string;
    readonly VITE_SENTRY_DSN: string;
    readonly VITE_FIREBASE_VAPID_KEY: string;
    readonly VITE_RECAPTCHA_SITE_KEY: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

// PWA standalone detection
interface Navigator {
    standalone?: boolean;
}

// Screen Orientation API (일부 브라우저에서 타입 누락)
interface ScreenOrientation {
    lock(orientation: string): Promise<void>;
    unlock(): void;
}

// createPortal container element
declare module 'react-dom' {
    export function createPortal(
        children: React.ReactNode,
        container: Element | DocumentFragment | null,
        key?: string
    ): React.ReactPortal;
}

// vite-plugin-pwa virtual module
declare module 'virtual:pwa-register' {
    export function registerSW(options?: {
        immediate?: boolean;
        onNeedRefresh?: () => void;
        onOfflineReady?: () => void;
        onRegisteredSW?: (swScriptUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
        onRegisterError?: (error: any) => void;
    }): (reloadPage?: boolean) => Promise<void>;
}
