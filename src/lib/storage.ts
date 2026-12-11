import { del, get, set, keys } from 'idb-keyval';

export interface HistoryItem {
  id: string;
  name: string;
  blob: Blob;
  tool: string;
  timestamp: number;
}

export interface RecentProcessedFile {
  id: string;
  name: string;
  tool: string;
  timestamp: number;
  size?: number;
}

const HISTORY_KEY_PREFIX = 'history_';
const MAX_HISTORY = 100;
export const RECENT_FILES_STORAGE_KEY = 'recent_processed_files';
export const MAX_RECENT_FILES = 5;

/**
 * Retrieve the last 5 processed file records stored in localStorage.
 */
export const getRecentFilesFromLocalStorage = (): RecentProcessedFile[] => {
  try {
    const raw = localStorage.getItem(RECENT_FILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.slice(0, MAX_RECENT_FILES);
    }
    return [];
  } catch (error) {
    console.error('Failed to parse recent files from localStorage', error);
    return [];
  }
};

/**
 * Stores the last 5 processed file names in localStorage for quick access.
 */
export const saveRecentFileToLocalStorage = (name: string, tool: string, size?: number): RecentProcessedFile[] => {
  try {
    const current = getRecentFilesFromLocalStorage();
    // Remove duplicates with the same file name so the latest operation appears at the top
    const filtered = current.filter(item => item.name.toLowerCase() !== name.toLowerCase());
    const newItem: RecentProcessedFile = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name,
      tool,
      timestamp: Date.now(),
      size,
    };
    const updated = [newItem, ...filtered].slice(0, MAX_RECENT_FILES);
    localStorage.setItem(RECENT_FILES_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('recent-files-updated', { detail: updated }));
    return updated;
  } catch (error) {
    console.error('Failed to save recent file to localStorage', error);
    return [];
  }
};

/**
 * Remove a specific item from the recent files localStorage list.
 */
export const removeRecentFileFromLocalStorage = (id: string): RecentProcessedFile[] => {
  try {
    const current = getRecentFilesFromLocalStorage();
    const updated = current.filter(item => item.id !== id);
    localStorage.setItem(RECENT_FILES_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('recent-files-updated', { detail: updated }));
    return updated;
  } catch (error) {
    console.error('Failed to remove recent file from localStorage', error);
    return [];
  }
};

/**
 * Clear all recent processed files from localStorage.
 */
export const clearRecentFilesFromLocalStorage = (): void => {
  try {
    localStorage.removeItem(RECENT_FILES_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('recent-files-updated', { detail: [] }));
  } catch (error) {
    console.error('Failed to clear recent files from localStorage', error);
  }
};

/**
 * Synchronize localStorage with IndexedDB if localStorage is currently empty.
 */
export const syncRecentFilesIfEmpty = async (): Promise<RecentProcessedFile[]> => {
  const current = getRecentFilesFromLocalStorage();
  if (current.length > 0) return current;

  try {
    const historyItems = await getHistory();
    if (historyItems && historyItems.length > 0) {
      const top5 = historyItems.slice(0, MAX_RECENT_FILES).map(item => ({
        id: item.id,
        name: item.name,
        tool: item.tool,
        timestamp: item.timestamp,
        size: item.blob ? item.blob.size : undefined,
      }));
      localStorage.setItem(RECENT_FILES_STORAGE_KEY, JSON.stringify(top5));
      window.dispatchEvent(new CustomEvent('recent-files-updated', { detail: top5 }));
      return top5;
    }
  } catch (err) {
    console.warn('Could not sync recent files from history', err);
  }
  return [];
};

export const saveToHistory = async (name: string, blob: Blob, tool: string) => {
  try {
    // 1. Save to localStorage for quick access (stores last 5 processed files)
    saveRecentFileToLocalStorage(name, tool, blob ? blob.size : undefined);

    // 2. Persist in IndexedDB
    const id = Date.now().toString();
    const item: HistoryItem = {
      id,
      name,
      blob,
      tool,
      timestamp: Date.now(),
    };
    
    await set(`${HISTORY_KEY_PREFIX}${id}`, item);
    
    // Cleanup old items to keep only the last MAX_HISTORY
    const allKeys = await keys();
    const historyKeys = allKeys.filter(k => typeof k === 'string' && k.startsWith(HISTORY_KEY_PREFIX)) as string[];
    
    if (historyKeys.length > MAX_HISTORY) {
      const items = await Promise.all(historyKeys.map(k => get<HistoryItem>(k)));
      const validItems = items.filter(Boolean) as HistoryItem[];
      validItems.sort((a, b) => b.timestamp - a.timestamp);
      
      const toDelete = validItems.slice(MAX_HISTORY);
      await Promise.all(toDelete.map(item => del(`${HISTORY_KEY_PREFIX}${item.id}`)));
    }
  } catch (error) {
    console.error('Failed to save to history', error);
  }
};

export const getHistory = async (): Promise<HistoryItem[]> => {
  try {
    const allKeys = await keys();
    const historyKeys = allKeys.filter(k => typeof k === 'string' && k.startsWith(HISTORY_KEY_PREFIX)) as string[];
    
    const items = await Promise.all(historyKeys.map(k => get<HistoryItem>(k)));
    const validItems = items.filter(Boolean) as HistoryItem[];
    validItems.sort((a, b) => b.timestamp - a.timestamp);
    
    return validItems;
  } catch (error) {
    console.error('Failed to get history', error);
    return [];
  }
};

export const clearHistory = async () => {
  try {
    const allKeys = await keys();
    const historyKeys = allKeys.filter(k => typeof k === 'string' && k.startsWith(HISTORY_KEY_PREFIX)) as string[];
    await Promise.all(historyKeys.map(k => del(k)));
  } catch (error) {
    console.error('Failed to clear history', error);
  }
};
