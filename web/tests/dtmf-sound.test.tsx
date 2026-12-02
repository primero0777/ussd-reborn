import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SoundToggle } from '../src/components/SoundToggle';
import { SOUND_STORAGE_KEY, useSoundPreference } from '../src/hooks/useSoundPreference';
import type { KeyToken } from '../src/components/Keypad';

const EXPECTED: Record<KeyToken, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('DTMF tones', () => {
  it('uses the real dual frequencies of the telephone keypad', async () => {
    const { dtmfFrequencies } = await import('../src/lib/dtmf');
    for (const [key, freqs] of Object.entries(EXPECTED)) {
      expect(dtmfFrequencies(key as KeyToken)).toEqual(freqs);
    }
  });

  it('plays two sine oscillators for 120 ms', async () => {
    vi.resetModules();
    const oscillators: { frequency: { value: number }; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; type: string }[] = [];
    class FakeAudioContext {
      currentTime = 2;
      state = 'running';
      destination = {};
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      createOscillator() {
        const osc = { frequency: { value: 0 }, type: '', connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
        oscillators.push(osc);
        return osc;
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const { playDtmf } = await import('../src/lib/dtmf');
    playDtmf('5');
    expect(oscillators.map((o) => o.frequency.value)).toEqual([770, 1336]);
    for (const o of oscillators) {
      expect(o.type).toBe('sine');
      expect(o.start).toHaveBeenCalledWith(2);
      expect(o.stop.mock.calls[0]![0]).toBeCloseTo(2.12, 5);
    }
  });

  it('stays silent and does not throw without Web Audio', async () => {
    vi.resetModules();
    vi.stubGlobal('AudioContext', undefined);
    const { playDtmf } = await import('../src/lib/dtmf');
    expect(() => playDtmf('1')).not.toThrow();
  });

  it('never throws when the audio graph fails', async () => {
    vi.resetModules();
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('blocked');
        }
      },
    );
    const { playDtmf } = await import('../src/lib/dtmf');
    expect(() => playDtmf('1')).not.toThrow();
  });
});

describe('sound preference', () => {
  beforeEach(() => window.localStorage.clear());

  it('is off by default', () => {
    const { result } = renderHook(() => useSoundPreference());
    expect(result.current.soundOn).toBe(false);
  });

  it('is remembered in localStorage', () => {
    const first = renderHook(() => useSoundPreference());
    act(() => void first.result.current.toggleSound());
    expect(first.result.current.soundOn).toBe(true);
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('on');
    first.unmount();
    const second = renderHook(() => useSoundPreference());
    expect(second.result.current.soundOn).toBe(true);
    act(() => void second.result.current.toggleSound());
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('off');
  });

  it('works when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const { result } = renderHook(() => useSoundPreference());
    expect(result.current.soundOn).toBe(false);
    act(() => void result.current.toggleSound());
    expect(result.current.soundOn).toBe(true);
  });
});

describe('SoundToggle', () => {
  it('exposes its state and calls back on click', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<SoundToggle soundOn={false} onToggle={onToggle} />);
    const button = screen.getByRole('button', { name: 'Key tones' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<SoundToggle soundOn onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: 'Key tones' }).getAttribute('aria-pressed')).toBe('true');
  });
});
