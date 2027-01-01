import { useCallback, useEffect, useState } from 'react';

// Ignore late responses when a dialog closes or a newer refresh supersedes them.
export default function useResource(load, initialData, pollMs = 0) {
  const [state, setState] = useState({ data: initialData, loading: true, error: '' });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => { setState(s => ({ ...s, loading: true, error: '' })); setRevision(v => v + 1); }, []);
  useEffect(() => {
    let active = true;
    let timer;
    async function run() {
      try {
        const data = await load();
        if (active) setState({ data, loading: false, error: '' });
      } catch (error) {
        if (active) setState(s => ({ ...s, loading: false, error: error.message || 'Unable to load. Please try again.' }));
      } finally {
        if (active && pollMs) timer = setTimeout(run, pollMs);
      }
    }
    run();
    return () => { active = false; clearTimeout(timer); };
  }, [load, revision, pollMs]);
  return { ...state, refresh };
}
