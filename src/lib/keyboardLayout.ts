export function keyboardOverlap(viewportBottom: number, keyboardTop: number | null): number {
  return keyboardTop === null ? 0 : Math.max(0, viewportBottom - keyboardTop);
}

export function getChatPanelLayout({ width, windowHeight, viewportHeight, overlap, keyboardOpen, top, right, bottom, left }: {
  width: number; windowHeight: number; viewportHeight: number; overlap: number;
  keyboardOpen: boolean; top: number; right: number; bottom: number; left: number;
}) {
  const compact = width < 600;
  const availableHeight = Math.max(0, viewportHeight - overlap - top - 16);
  const height = keyboardOpen && compact ? availableHeight : Math.min(windowHeight * 0.75, 640, availableHeight);
  return {
    width: Math.max(0, Math.min(520, width - 32 - left - right)),
    height,
    marginBottom: overlap + 8,
    paddingBottom: keyboardOpen ? 8 : Math.max(bottom, 8),
    compactHeight: height < 300,
  };
}
