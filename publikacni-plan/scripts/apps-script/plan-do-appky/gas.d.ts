/** The few Google Apps Script services the script uses, typed as far as it uses them. */
interface GasResponse {
  getResponseCode(): number
  getContentText(): string
}

interface GasBlob {
  getBytes(): number[]
  setDataFromString(data: string, charset: string): GasBlob
}

declare const UrlFetchApp: {
  fetch(url: string, params?: { method?: string; contentType?: string; payload?: string; headers?: Record<string, string>; muteHttpExceptions?: boolean }): GasResponse
}

declare const ScriptApp: {
  getOAuthToken(): string
  getProjectTriggers(): { getHandlerFunction(): string }[]
  deleteTrigger(trigger: unknown): void
  newTrigger(fn: string): {
    forSpreadsheet(id: string): { onChange(): { create(): unknown } }
    timeBased(): { everyMinutes(n: number): { create(): unknown } }
  }
}

declare const Utilities: {
  newBlob(data: string): GasBlob
  gzip(blob: GasBlob): GasBlob
  base64Encode(data: number[]): string
  computeDigest(algorithm: unknown, value: string, charset: unknown): number[]
  DigestAlgorithm: { SHA_256: unknown }
  Charset: { UTF_8: unknown }
}

declare const LockService: {
  getScriptLock(): { tryLock(ms: number): boolean; releaseLock(): void }
}

declare const CacheService: {
  getScriptCache(): { get(key: string): string | null; put(key: string, value: string, seconds: number): void; remove(key: string): void }
}

declare const PropertiesService: {
  getScriptProperties(): { getProperty(key: string): string | null; setProperty(key: string, value: string): void }
}

/** Set by the build at the end of plan-do-appky.gs. */
declare const VERZE_SKRIPTU: string | undefined
