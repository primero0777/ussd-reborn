import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Keypad } from '../src/components/Keypad';
import { LcdScreen } from '../src/components/LcdScreen';
import { MSG_LOADING } from '../src/hooks/useUssdSession';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Keypad', () => {
  it('prints the letter groups under the digits', () => {
    const { container } = render(<Keypad onKey={() => {}} onCall={() => {}} onEnd={() => {}} />);
    const letters = (d: string) =>
      container.querySelector(`[data-key="${d}"] .keypad__letters`)?.textContent ?? '';
    expect(letters('2')).toBe('ABC');
    expect(letters('7')).toBe('PQRS');
    expect(letters('9')).toBe('WXYZ');
    expect(letters('1')).toBe('');
    expect(container.querySelector('[data-key="0"] .keypad__space')).not.toBeNull();
  });

  it('labels Call and End and hides the handset icons from assistive technology', () => {
    render(<Keypad onKey={() => {}} onCall={() => {}} onEnd={() => {}} />);
    const call = screen.getByRole('button', { name: 'Call' });
    const end = screen.getByRole('button', { name: 'End call' });
    for (const key of [call, end]) {
      expect(key.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    }
    expect(screen.getByRole('button', { name: '5' })).toBeTruthy();
  });
});

describe('LcdScreen', () => {
  it('is a polite live region in French', () => {
    const { container } = render(<LcdScreen body="1. Solde" />);
    expect(container.querySelector('.lcd-screen')?.getAttribute('lang')).toBe('fr');
    expect(container.querySelector('[aria-live="polite"]')).not.toBeNull();
  });

  it('shows the USSD execution text with scrolling dots while loading', () => {
    vi.useFakeTimers();
    const { container } = render(<LcdScreen body={MSG_LOADING} loading />);
    const dots = () => container.querySelector('.lcd-screen__body [aria-hidden="true"]')?.textContent;
    expect(container.querySelector('.lcd-screen__body')?.textContent).toContain('Exécution du code');
    expect(dots()).toBe('.');
    act(() => void vi.advanceTimersByTime(400));
    expect(dots()).toBe('..');
    act(() => void vi.advanceTimersByTime(400));
    expect(dots()).toBe('...');
    act(() => void vi.advanceTimersByTime(400));
    expect(dots()).toBe('.');
  });

  it('keeps the dots fixed under prefers-reduced-motion', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { container } = render(<LcdScreen body={MSG_LOADING} loading />);
    act(() => void vi.advanceTimersByTime(1200));
    expect(container.querySelector('.lcd-screen__body [aria-hidden="true"]')?.textContent).toBe('...');
    vi.unstubAllGlobals();
  });
});
