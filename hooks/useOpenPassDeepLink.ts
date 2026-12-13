/**
 * The Legacy Pass deep link (`/(tabs)/progression?openPass=1`), consumed once
 * per push (WLP-15).
 *
 * The effect used to key on the param's VALUE, and the value stays on the
 * route entry: the first push set it to '1', a second push set it to '1'
 * again, nothing changed, and the pass did not open. The param is now cleared
 * as soon as it has been acted on (the Apps tab's `initialApp` pattern), so
 * every later push is a real change and opens the pass again.
 */
import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

export function useOpenPassDeepLink(onOpen: () => void): void {
  const router = useRouter();
  const params = useLocalSearchParams<{ openPass?: string }>();
  const openPass = params?.openPass;
  useEffect(() => {
    if (openPass !== '1') return;
    onOpen();
    router.setParams({ openPass: undefined });
    // Pass a stable `onOpen` (useCallback): the effect is keyed on it.
  }, [openPass, router, onOpen]);
}
