/**
 * @jest-environment jsdom
 *
 * Covers the JSONP web branch of bookProviders. We can't trigger a real script load in jsdom,
 * so we intercept document.head.appendChild and invoke the callback ourselves with mock data.
 */
import { Platform } from 'react-native';

const originalOS = Platform.OS;
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = 'web';
});
afterAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = originalOS;
});

afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).fetch;
  // remove any lingering JSONP callbacks
  for (const key of Object.keys(globalThis)) {
    if (key.startsWith('__gbsFeed_')) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (globalThis as any)[key];
    }
  }
});

describe('bookProviders — web JSONP path', () => {
  it('feeds path: appendChild → callback resolves with mapped result', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { lookupBooks } = require('../bookProviders');
    // Intercept the script tag mount + run the callback with mock payload
    const orig = document.head.appendChild.bind(document.head);
    jest.spyOn(document.head, 'appendChild').mockImplementation((node: Node) => {
      const script = node as HTMLScriptElement;
      // pull the callback name from the URL
      const m = script.src.match(/callback=(__gbsFeed_\d+)/);
      if (m) {
        const name = m[1];
        // Defer the callback so the timer inside jsonpFetch isn't reaped first.
        setTimeout(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (globalThis as any)[name]({
            feed: {
              entry: [
                {
                  title: { $t: 'JsonpBook' },
                  'dc$identifier': [{ $t: 'ISBN:9780123456789' }],
                  'dc$creator': [{ $t: 'JP' }],
                },
              ],
            },
          });
        }, 0);
      }
      return orig(node);
    });
    const res = await lookupBooks('9780123456789');
    expect(res.results[0]?.title).toBe('JsonpBook');
    expect(res.source).toBe('google-feeds');
  });

  it('JSONP timeout path: when callback never fires, cleanup rejects then chain falls through', async () => {
    jest.useFakeTimers();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { lookupBooks } = require('../bookProviders');
    // Don't invoke the callback or onerror — let the timeout (10s) reject.
    jest.spyOn(document.head, 'appendChild').mockImplementation((n) => n);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const p = lookupBooks('9780123456789');
    await jest.advanceTimersByTimeAsync(11000);
    const res = await p;
    expect(res.source).toBe('none');
    jest.useRealTimers();
  });

  it('feeds path: script onerror branch falls through to next provider', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { lookupBooks } = require('../bookProviders');
    // Synchronously trigger onerror as soon as the script is appended. This must be a
    // microtask so the onerror property is already set by jsonpFetch.
    jest.spyOn(document.head, 'appendChild').mockImplementation((node: Node) => {
      const script = node as HTMLScriptElement;
      queueMicrotask(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ev = new Event('error') as any;
        if (typeof script.onerror === 'function') script.onerror(ev);
      });
      return node;
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const res = await lookupBooks('9780123456789');
    expect(res.source).toBe('none');
  });
});
