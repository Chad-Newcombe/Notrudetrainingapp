import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

/** Taps on the phone. Silent where the native plugin isn't in the build yet (it needs a new TestFlight build). */
const safe = (p: () => Promise<void>) => { void p().catch(() => {}); };
export const haptic = {
  key: () => safe(() => Haptics.impact({ style: ImpactStyle.Light })),
  signal: () => safe(() => Haptics.impact({ style: ImpactStyle.Heavy })),
  detent: () => safe(() => Haptics.selectionChanged()),
  error: () => safe(() => Haptics.notification({ type: NotificationType.Error })),
};
