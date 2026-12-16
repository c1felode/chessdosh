export const themeStorageKey = "chessdosh.theme.v1";

export const restoreTheme = `try {
  document.documentElement.dataset.theme = localStorage.getItem(${JSON.stringify(themeStorageKey)}) === 'light' ? 'light' : 'dark';
} catch {}`;
