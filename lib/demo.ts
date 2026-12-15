/**
 * Public demo mode: the app runs on sample data kept in memory only.
 * Nothing is read from or written to Supabase, so visitors can't fill the database.
 * Entered with /?demo (or the button on the sign-in screen); lasts for the browser tab.
 */
const KEY = 'gymratting_demo';

const readFlag = () => {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has('demo')) {
      sessionStorage.setItem(KEY, '1');
      params.delete('demo');
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
    }
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/** Read once at startup: the mode can't change without a reload. */
export const IS_DEMO = typeof window !== 'undefined' && readFlag();

export const enterDemo = () => {
  sessionStorage.setItem(KEY, '1');
  window.location.reload();
};

export const exitDemo = () => {
  sessionStorage.removeItem(KEY);
  window.location.replace('/');
};
