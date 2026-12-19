import "expo-sqlite/localStorage/install";

/** Synchronous key-value storage: SQLite-backed on iOS and Android, window.localStorage on web. */
export const storage = globalThis.localStorage;
