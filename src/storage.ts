/** Web: the draft lives in localStorage and is read synchronously in App.tsx. Nothing to do here. */
export async function loadStored(_key: string): Promise<string | null> {
  return null;
}
export async function saveStored(_key: string, _value: string): Promise<void> {}
