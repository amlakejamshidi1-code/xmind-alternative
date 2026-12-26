/**
 * Pure view-transform math shared by the canvas.
 *
 * maxGraph maps world coordinates to viewport (screen) pixels as
 * `screen = scale * (world + translate)` (its `translate` is stored in world
 * units). The single inline-editor overlay is positioned with CSS, which maps
 * points as `screen = scale * world + offset`, so overlay offsets are
 * `translate * scale`. Keeping these helpers in one place prevents mixing the
 * two conventions.
 */

export interface ViewTransform {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

export interface WorldRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function screenToWorld(view: ViewTransform, screenX: number, screenY: number): ScreenPoint {
  return {
    x: screenX / view.scale - view.x,
    y: screenY / view.scale - view.y,
  };
}

export function worldToScreen(view: ViewTransform, worldX: number, worldY: number): ScreenPoint {
  return {
    x: (worldX + view.x) * view.scale,
    y: (worldY + view.y) * view.scale,
  };
}

/** New transform that zooms around a viewport point, keeping it fixed on screen. */
export function zoomTransformAround(
  view: ViewTransform,
  nextScale: number,
  pointX: number,
  pointY: number,
): ViewTransform {
  const world = screenToWorld(view, pointX, pointY);
  return {
    scale: nextScale,
    x: pointX / nextScale - world.x,
    y: pointY / nextScale - world.y,
  };
}

/** Pan by a delta in screen pixels. */
export function panTransformByPixels(view: ViewTransform, dx: number, dy: number): ViewTransform {
  return {
    scale: view.scale,
    x: view.x + dx / view.scale,
    y: view.y + dy / view.scale,
  };
}

/** Transform that fits `bounds` centered in the viewport at the given scale. */
export function fitTransform(
  bounds: WorldRect,
  viewportWidth: number,
  viewportHeight: number,
  scale: number,
): ViewTransform {
  return {
    scale,
    x: (viewportWidth / scale - bounds.width) / 2 - bounds.x,
    y: (viewportHeight / scale - bounds.height) / 2 - bounds.y,
  };
}

/** Transform that pans just enough to bring `rect` inside the padded viewport. */
export function revealTransform(
  view: ViewTransform,
  rect: WorldRect,
  viewportWidth: number,
  viewportHeight: number,
  padding: number,
): ViewTransform {
  const topLeft = worldToScreen(view, rect.x, rect.y);
  const bottomRight = worldToScreen(view, rect.x + rect.width, rect.y + rect.height);

  let dx = 0;
  let dy = 0;
  if (topLeft.x < padding) dx = padding - topLeft.x;
  else if (bottomRight.x > viewportWidth - padding) dx = viewportWidth - padding - bottomRight.x;
  if (topLeft.y < padding) dy = padding - topLeft.y;
  else if (bottomRight.y > viewportHeight - padding) dy = viewportHeight - padding - bottomRight.y;

  return panTransformByPixels(view, dx, dy);
}

/** CSS overlay offset (in CSS pixels) matching the graph transform. */
export function overlayOffset(view: ViewTransform): ScreenPoint {
  return { x: view.x * view.scale, y: view.y * view.scale };
}
