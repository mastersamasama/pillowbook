// Platform entry for TypeScript. Metro resolves Scanner.web.tsx (browser, BarcodeDetector)
// or Scanner.native.tsx (expo-camera) at bundle time; this base is never actually bundled.
export function Scanner(_props: { onDetected: (code: string) => void }): null {
  return null;
}
