import AsyncStorage from '@react-native-async-storage/async-storage';

/** iOS/Android: the draft (including the ticket secret that proves the purchase) is kept in the app's own storage. */
export async function loadStored(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}
export async function saveStored(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // The app still works for this session without storage.
  }
}
