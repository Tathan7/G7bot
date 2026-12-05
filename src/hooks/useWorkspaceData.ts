import { useCallback, useEffect, useState } from 'react';
import type { WorkspaceApiResponse } from '../types/research';

export function useWorkspaceData() {
  const [workspaceData, setWorkspaceData] = useState<WorkspaceApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchWorkspace = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setFetchError(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20_000);

    try {
      const res = await fetch(
        forceRefresh ? '/api/research/workspace?refresh=1' : '/api/research/workspace',
        { signal: controller.signal }
      );
      if (!res.ok) {
        throw new Error(`Server HTTP ${res.status}`);
      }
      const json = (await res.json()) as WorkspaceApiResponse;
      setWorkspaceData(json);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setFetchError('Workspace request timed out (20s). Please retry.');
      } else {
        setFetchError(err instanceof Error ? err.message : 'Workspace loading failed');
      }
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchWorkspace(false);
  }, [fetchWorkspace]);

  return {
    workspaceData,
    loading,
    refreshing,
    fetchError,
    fetchWorkspace,
  };
}
