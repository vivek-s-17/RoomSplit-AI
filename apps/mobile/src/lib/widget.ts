import { requireOptionalNativeModule } from 'expo';

type WidgetStatus = 'idle' | 'processing' | 'saved' | 'failed';

interface Native {
  update(latest: string | null, status: WidgetStatus): void;
  clear(): void;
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
  /** Wipes the last expense from the home screen. Call on sign-out. */
  clear() {
    try {
      native?.clear();
    } catch {
      // ignore
    }
  },
};
