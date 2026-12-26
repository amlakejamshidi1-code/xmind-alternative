import { describe, expect, it } from 'vitest';
import {
  fitTransform,
  overlayOffset,
  panTransformByPixels,
  revealTransform,
  screenToWorld,
  worldToScreen,
  zoomTransformAround,
} from './viewMath';

const view = { scale: 2, x: 50, y: -20 };

describe('view transform math (screen = scale * (world + translate))', () => {
  it('round-trips points between world and screen', () => {
    const screen = worldToScreen(view, 10, 30);
    expect(screen).toEqual({ x: 120, y: 20 });
    expect(screenToWorld(view, screen.x, screen.y)).toEqual({ x: 10, y: 30 });
  });

  it('zooms around a fixed viewport point', () => {
    const anchor = { x: 300, y: 200 };
    const before = screenToWorld(view, anchor.x, anchor.y);
    const next = zoomTransformAround(view, 3, anchor.x, anchor.y);
    expect(next.scale).toBe(3);
    expect(worldToScreen(next, before.x, before.y)).toEqual({ x: 300, y: 200 });
    // Zooming out around screen origin keeps world (-50, 20) fixed at (0, 0).
    expect(zoomTransformAround(view, 1, 0, 0)).toEqual({ scale: 1, x: 50, y: -20 });
  });

  it('pans by screen pixels regardless of zoom', () => {
    const moved = panTransformByPixels(view, 100, 40);
    const before = worldToScreen(view, 10, 10);
    const after = worldToScreen(moved, 10, 10);
    expect(after.x - before.x).toBeCloseTo(100);
    expect(after.y - before.y).toBeCloseTo(40);
  });

  it('fits and centers layout bounds in the viewport', () => {
    const bounds = { x: 0, y: 0, width: 400, height: 200 };
    const fit = fitTransform(bounds, 1000, 800, 2);
    expect(worldToScreen(fit, bounds.x, bounds.y)).toEqual({ x: 100, y: 200 });
    expect(worldToScreen(fit, bounds.width, bounds.height)).toEqual({ x: 900, y: 600 });
    const offset = overlayOffset(fit);
    expect(worldToScreen(fit, 0, 0)).toEqual(offset);
  });

  it('reveals an off-screen rect with padding', () => {
    const vw = 1000;
    const vh = 700;
    const pad = 60;
    const rect = { x: -200, y: 10, width: 80, height: 40 };
    const revealed = revealTransform(view, rect, vw, vh, pad);
    const topLeft = worldToScreen(revealed, rect.x, rect.y);
    const bottomRight = worldToScreen(revealed, rect.x + rect.width, rect.y + rect.height);
    expect(topLeft.x).toBeCloseTo(pad);
    expect(bottomRight.x).toBeLessThan(vw - pad);
    expect(topLeft.y).toBeGreaterThanOrEqual(pad);

    // A rect already inside the padded viewport leaves the transform untouched.
    const inside = { x: 100, y: 50, width: 50, height: 50 };
    expect(revealTransform(view, inside, vw, vh, pad)).toEqual(view);

    // A rect beyond the far edge pans back inside.
    const far = { x: 600, y: 400, width: 100, height: 60 };
    const back = revealTransform(view, far, vw, vh, pad);
    expect(worldToScreen(back, far.x + far.width, far.y + far.height).x).toBeCloseTo(vw - pad);
  });
});
