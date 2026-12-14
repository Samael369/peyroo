export function isPlaceholderMeetingUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed === 'https://meet.google.com/peyroo-room') return true;
  return /^https:\/\/meet\.google\.com\/peyroo-[a-z0-9-]+-demo$/i.test(trimmed);
}

export function generateJitsiMeetingUrl(seed: string): string {
  const slug = seed.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'session';
  return `https://meet.jit.si/peyroo-${slug}`;
}

export function resolveMeetingUrl(rawUrl: string | null | undefined, seed: string): string {
  if (!rawUrl || isPlaceholderMeetingUrl(rawUrl)) {
    return generateJitsiMeetingUrl(seed);
  }
  return rawUrl;
}
