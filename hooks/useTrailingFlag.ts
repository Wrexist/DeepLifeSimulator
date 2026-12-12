import { useEffect, useState } from 'react';

/**
 * True while `flag` is true, and for `ms` after it turns false.
 *
 * For a surface that must not present while another RN Modal is still
 * dismissing: iOS refuses or strands a presentation started during another's
 * exit (see `MODAL_HANDOFF_MS` in `lib/config/motion.ts`). The wedding sheet
 * is gated by its own flag rather than the interruption queue, so the moment
 * that flag drops nothing else would wait for its exit; this is the wait.
 *
 * Starts at `flag`, so a surface mounted while the flag is already false is
 * not held. The timer is cleared on unmount and whenever the flag rises again.
 */
export function useTrailingFlag(flag: boolean, ms: number): boolean {
  const [trailing, setTrailing] = useState(flag);

  useEffect(() => {
    if (flag) {
      setTrailing(true);
      return undefined;
    }
    const id = setTimeout(() => setTrailing(false), ms);
    return () => clearTimeout(id);
  }, [flag, ms]);

  return flag || trailing;
}

export default useTrailingFlag;
