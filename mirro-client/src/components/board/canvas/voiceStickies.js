export const VOICE_STICKY_COLORS = [
  { id: 'yellow', label: 'Yellow', fill: '#fef08a', stroke: '#eab308' },
  { id: 'blue', label: 'Blue', fill: '#bfdbfe', stroke: '#2563eb' },
  { id: 'green', label: 'Green', fill: '#bbf7d0', stroke: '#16a34a' },
  { id: 'rose', label: 'Rose', fill: '#fecdd3', stroke: '#e11d48' },
  { id: 'purple', label: 'Purple', fill: '#e9d5ff', stroke: '#9333ea' },
];

/**
 * Splits a voice transcript into clean sticky-note strings.
 * - mode: 'split' breaks on newlines (each speech pause), sentence punctuation (. ! ? ;),
 *   and spoken separators like "next note" / "new note" / "next sticky".
 * - mode: 'single' keeps everything on one sticky note.
 */
export function splitTranscriptIntoStickies(transcript, mode = 'split') {
  const cleaned = String(transcript || '').trim();
  if (!cleaned) return [];

  if (mode === 'single') {
    return [cleaned.slice(0, 600)];
  }

  return cleaned
    .split(/(?:\r?\n)+|(?<=[.!?;])\s+|\b(?:next note|new note|next sticky|new sticky)\b[.,:;]?\s*/i)
    .map((part) => part.replace(/^[,.\s]+|[,.\s]+$/g, '').trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((part) => part.slice(0, 400));
}
