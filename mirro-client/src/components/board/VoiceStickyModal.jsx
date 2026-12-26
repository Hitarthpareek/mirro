import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Modal } from '@heroui/react';
import { Mic, MicOff, Plus, Trash2 } from 'lucide-react';
import { StatusChip } from '../../ui/StatusChip';
import { AlertMessage } from '../../ui/form/AlertMessage';
import { VOICE_STICKY_COLORS, splitTranscriptIntoStickies } from './canvas/voiceStickies';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function VoiceStickyModal({ isOpen, onOpenChange, onInsertStickies }) {
  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const [finalText, setFinalText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [mode, setMode] = useState('split');
  const [colorId, setColorId] = useState('yellow');
  const [error, setError] = useState('');

  const recognitionRef = useRef(null);

  const combinedText = interimText
    ? `${finalText}${finalText ? '\n' : ''}${interimText}`
    : finalText;

  const previewNotes = useMemo(
    () => splitTranscriptIntoStickies(combinedText, mode),
    [combinedText, mode]
  );

  const activeColor =
    VOICE_STICKY_COLORS.find((c) => c.id === colorId) || VOICE_STICKY_COLORS[0];

  const stopListening = () => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {
        // Ignore already-stopped recognition instance
      }
    }
    setInterimText('');
    setListening(false);
  };

  useEffect(() => {
    return () => {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          rec.stop();
        } catch {
          // Ignore already-stopped recognition instance
        }
      }
    };
  }, []);

  function startListening() {
    const SpeechRecognition = getSpeechRecognitionCtor();
    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. You can still type or paste notes below.');
      return;
    }

    setError('');
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';

    recognition.onresult = (event) => {
      const finalChunks = [];
      let currentInterim = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = (result[0]?.transcript || '').trim();
        if (!transcript) continue;
        if (result.isFinal) {
          finalChunks.push(transcript);
        } else {
          currentInterim += `${currentInterim ? ' ' : ''}${transcript}`;
        }
      }

      if (finalChunks.length > 0) {
        // Put each finalized speech phrase (pause) on a new line so Auto split works without punctuation
        const joined = finalChunks.join('\n');
        setFinalText((prev) => `${prev}${prev ? '\n' : ''}${joined}`);
      }
      setInterimText(currentInterim.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed') {
        setError('Microphone permission was denied. Allow mic access in your browser settings.');
      } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
        setError(`Voice capture error: ${event.error}`);
      }
      stopListening();
    };

    recognition.onend = () => {
      setInterimText('');
      setListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch (err) {
      setError(err?.message || 'Could not start microphone.');
      stopListening();
    }
  }

  function handleInsert() {
    stopListening();
    const notes = splitTranscriptIntoStickies(combinedText, mode);
    if (notes.length === 0) {
      setError('Speak or type at least one note before adding to the board.');
      return;
    }
    const created = onInsertStickies?.(notes, activeColor);
    if (!created) {
      setError('Board is still syncing. Please try again.');
      return;
    }
    setFinalText('');
    setInterimText('');
    setError('');
    onOpenChange(false);
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container>
        <Modal.Dialog className="sm:max-w-lg">
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading className="flex items-center gap-2 pr-6">
              <Mic className="size-4.5 text-accent" aria-hidden="true" />
              Voice to sticky notes
            </Modal.Heading>
          </Modal.Header>

          <Modal.Body className="space-y-4">
            {!supported && (
              <AlertMessage
                status="warning"
                title="Browser speech API unavailable"
                description="Use Chrome or Edge for live microphone dictation, or type/paste notes below to split them into stickies."
              />
            )}
            {error && <AlertMessage status="danger" title={error} role="alert" />}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-separator p-3">
              <div className="flex items-center gap-2.5">
                <Button
                  size="sm"
                  variant={listening ? 'danger' : 'primary'}
                  isDisabled={!supported}
                  onPress={listening ? stopListening : startListening}
                >
                  {listening ? (
                    <>
                      <MicOff className="size-4" aria-hidden="true" />
                      Stop recording
                    </>
                  ) : (
                    <>
                      <Mic className="size-4" aria-hidden="true" />
                      Start recording
                    </>
                  )}
                </Button>

                {listening && (
                  <StatusChip color="danger" size="sm">
                    Listening…
                  </StatusChip>
                )}
              </div>

              <Button
                size="sm"
                variant="ghost"
                isDisabled={!combinedText}
                onPress={() => {
                  setFinalText('');
                  setInterimText('');
                  setError('');
                }}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Clear
              </Button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted" htmlFor="voice-transcript">
                  Transcript (editable)
                </label>
                <span className="text-xs text-muted">
                  {previewNotes.length} {previewNotes.length === 1 ? 'sticky' : 'stickies'}
                </span>
              </div>
              <textarea
                id="voice-transcript"
                rows={4}
                value={combinedText}
                onChange={(e) => {
                  setFinalText(e.target.value);
                  setInterimText('');
                }}
                placeholder="Click Start recording and pause between ideas (or say 'next note' / press Enter) — each line becomes its own sticky note."
                className="w-full resize-none rounded-xl border border-separator bg-background px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={mode === 'split' ? 'primary' : 'secondary'}
                  onPress={() => setMode('split')}
                >
                  Auto split
                </Button>
                <Button
                  size="sm"
                  variant={mode === 'single' ? 'primary' : 'secondary'}
                  onPress={() => setMode('single')}
                >
                  Single sticky
                </Button>
              </div>

              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Sticky color">
                {VOICE_STICKY_COLORS.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    aria-label={swatch.label}
                    aria-checked={colorId === swatch.id}
                    role="radio"
                    onClick={() => setColorId(swatch.id)}
                    style={{ backgroundColor: swatch.fill, borderColor: swatch.stroke }}
                    className={`size-6 rounded-full border-2 transition-transform ${
                      colorId === swatch.id ? 'scale-110 ring-2 ring-accent ring-offset-1' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            {previewNotes.length > 0 && (
              <div className="grid max-h-36 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-separator p-2.5 sm:grid-cols-3">
                {previewNotes.map((note, idx) => (
                  <div
                    key={`${idx}-${note.slice(0, 12)}`}
                    style={{ backgroundColor: activeColor.fill, borderColor: activeColor.stroke }}
                    className="rounded-lg border p-2 text-xs leading-snug text-gray-900"
                  >
                    <p className="line-clamp-3">{note}</p>
                  </div>
                ))}
              </div>
            )}
          </Modal.Body>

          <Modal.Footer>
            <Button variant="secondary" onPress={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              isDisabled={previewNotes.length === 0}
              onPress={handleInsert}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add {previewNotes.length || ''} {previewNotes.length === 1 ? 'sticky' : 'stickies'}
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
