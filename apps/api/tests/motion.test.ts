import { describe, it, expect } from 'vitest';
import { detectMotionPeaks } from '../src/services/analyzer.js';
import type { MotionSample } from '@syncscore/shared';

describe('detectMotionPeaks', () => {
  it('should return empty for insufficient samples', () => {
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.5 },
      { tMs: 100, intensity: 0.8 },
    ];
    expect(detectMotionPeaks(motion)).toEqual([]);
  });

  it('should detect peaks above threshold', () => {
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.2 },
      { tMs: 100, intensity: 0.3 },
      { tMs: 200, intensity: 0.8 }, // peak
      { tMs: 300, intensity: 0.4 },
      { tMs: 400, intensity: 0.2 },
    ];

    const peaks = detectMotionPeaks(motion, 0.6);
    expect(peaks).toHaveLength(1);
    expect(peaks[0].tMs).toBe(200);
    expect(peaks[0].intensity).toBe(0.8);
  });

  it('should ignore peaks below threshold', () => {
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.1 },
      { tMs: 100, intensity: 0.3 },
      { tMs: 200, intensity: 0.4 }, // local peak but below threshold
      { tMs: 300, intensity: 0.2 },
      { tMs: 400, intensity: 0.1 },
    ];

    const peaks = detectMotionPeaks(motion, 0.6);
    expect(peaks).toHaveLength(0);
  });

  it('should enforce minimum spacing between peaks', () => {
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.2 },
      { tMs: 100, intensity: 0.7 }, // peak
      { tMs: 200, intensity: 0.5 },
      { tMs: 300, intensity: 0.9 }, // peak but within 300ms spacing
      { tMs: 400, intensity: 0.3 },
    ];

    const peaks = detectMotionPeaks(motion, 0.6, 300);
    expect(peaks).toHaveLength(1);
    // Should keep the stronger one (0.9 at 300ms)
    expect(peaks[0].intensity).toBe(0.9);
  });

  it('should classify impact vs ramp', () => {
    // Impact: sudden jump > 0.3
    const motion: MotionSample[] = [
      { tMs: 0, intensity: 0.1 },
      { tMs: 500, intensity: 0.2 },
      { tMs: 1000, intensity: 0.8 }, // jump of 0.6 from 0.2 → impact
      { tMs: 1500, intensity: 0.3 },
      { tMs: 2000, intensity: 0.1 },
    ];

    const peaks = detectMotionPeaks(motion, 0.6);
    expect(peaks[0].type).toBe('impact');

    // Ramp: gradual rise
    const gradual: MotionSample[] = [
      { tMs: 0, intensity: 0.3 },
      { tMs: 500, intensity: 0.5 },
      { tMs: 1000, intensity: 0.7 }, // jump of 0.2 → ramp
      { tMs: 1500, intensity: 0.5 },
      { tMs: 2000, intensity: 0.3 },
    ];

    const rampPeaks = detectMotionPeaks(gradual, 0.6);
    expect(rampPeaks[0].type).toBe('ramp');
  });
});
