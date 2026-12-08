import { requireOptionalNativeModule } from 'expo';

type WidgetStatus = 'idle' | 'processing' | 'saved' | 'failed';

interface Native {
  update(latest: string | null, status: WidgetStatus): void;
  clear(): void;
  setSession(url: string, key: string, token: string, expiresAt: number): void;
  setRoom(roomId: string | null): void;
}

// Android only, and only in a build that includes modules/roomsplit-widget. Elsewhere (web, Expo Go) this is null.
const native = requireOptionalNativeModule<Native>('RoomSplitWidget');

/** Widget calls must never break a capture, so every failure is swallowed. */
export const widget = {
  /** latest: undefined keeps the current line, '' clears it. */
  update(status: WidgetStatus, latest?: string) {
    try {
      native?.update(latest ?? null, status);
    } catch {
      // ignore
    }
  },
  /** Hands the widget mic the access token so it can save without opening the app. Called on every session change. */
  setSession(token: string, expiresAt: number) {
    try {
      native?.setSession(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '', token, expiresAt);
    } catch {
      // ignore
    }
  },
  setRoom(roomId: string | undefined) {
    try {
      native?.setRoom(roomId ?? null);
    } catch {
      // ignore
    }
  },
  /** Wipes the last expense from the home screen. Call on sign-out. */
  clear() {
    try {
      native?.clear();
    } catch {
      // ignore
    }
  },
};
