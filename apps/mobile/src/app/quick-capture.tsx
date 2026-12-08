import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { randomUUID } from 'expo-crypto';
import { parseReceipt, parseVoice, toISODate } from '@roomsplit/expense-core';
import { SPEECH_LANGS, QuickCaptureView, type QuickPhase } from '../features/QuickCaptureView';
import { ApiError, attachReceipt, callQuickExpense, undoExpense, useCurrentRoom, useMembers } from '../data/api';
import { useUserId } from '../auth/AuthProvider';
import { useDraftStore } from '../data/draft';
import { recognize } from '../lib/ocr';
import { closeScreen } from '../lib/nav';
import { hashImage } from '../lib/imageHash';
import { buildRequest, receiptPayload, savedLine, type Capture, type QuickAnswer, type QuickResponse } from '../lib/quickRequest';
import { widget } from '../lib/widget';

const UNDO_SECONDS = 10;
const PICKER = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.6, allowsEditing: false };
const SPEECH_ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone permission is off. Allow it in Settings, or type the sentence.',
  'no-speech': 'Nothing was heard. Try again, or type the sentence.',
  'audio-capture': 'No microphone was found. Type the sentence.',
  network: 'Speech recognition needs a connection on this device. Type the sentence.',
};

function defaultLang(): string {
  try {
    const l = Intl.DateTimeFormat().resolvedOptions().locale;
    return SPEECH_LANGS.find((x) => x.code.toLowerCase() === l.toLowerCase())?.code ?? 'en-IN';
  } catch {
    return 'en-IN';
  }
}

export default function QuickCapture() {
  const { mode: modeParam, autostart, text: textParam } = useLocalSearchParams<{ mode?: string; autostart?: string; text?: string }>();
  const mode = modeParam === 'receipt' ? 'receipt' : 'voice';
  const me = useUserId();
  const qc = useQueryClient();
  const { room } = useCurrentRoom();
  const members = useMembers(room?.id);
  const setDraft = useDraftStore((s) => s.setDraft);

  const [phase, setPhase] = useState<QuickPhase>('idle');
  const [transcript, setTranscript] = useState('');
  const [lang, setLang] = useState(defaultLang);
  const [imageUri, setImageUri] = useState<string>();
  const [result, setResult] = useState<QuickResponse>();
  const [note, setNote] = useState<string>();
  const [error, setError] = useState<string>();
  const [undoLeft, setUndoLeft] = useState(0);

  const capture = useRef<Capture | null>(null);
  const ocrText = useRef<string | undefined>(undefined);
  const heard = useRef('');
  const expenseId = useRef<string | undefined>(undefined);

  // ---- speech
  useSpeechRecognitionEvent('result', (ev) => {
    const t = ev.results[0]?.transcript ?? '';
    heard.current = t;
    setTranscript(t);
  });
  useSpeechRecognitionEvent('error', (ev) => {
    setPhase('idle');
    setError(SPEECH_ERRORS[ev.error] ?? 'Could not hear that. Type the sentence.');
  });
  useSpeechRecognitionEvent('end', () => {
    // Speech ended: send what was heard. Nothing heard just returns to idle.
    setPhase((p) => (p === 'listening' ? (heard.current.trim() ? 'working' : 'idle') : p));
  });

  // ---- undo countdown
  useEffect(() => {
    if (undoLeft <= 0) return;
    const t = setTimeout(() => setUndoLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [undoLeft]);

  const send = useCallback(
    async (extra: { answer?: QuickAnswer; forceDuplicate?: boolean } = {}) => {
      const c = capture.current;
      if (!c) return;
      setPhase('working');
      setError(undefined);
      widget.update('processing');
      try {
        const res = await callQuickExpense(buildRequest(c, extra));
        widget.update(res.status === 'saved' ? 'saved' : 'idle', res.status === 'saved' ? savedLine(res.summary) : undefined);
        if (res.status === 'saved') {
          expenseId.current = res.expense_id;
          setUndoLeft(UNDO_SECONDS);
          void qc.invalidateQueries({ queryKey: ['expenses'] });
          if (c.receipt && room) {
            // The expense is saved. A failed photo upload must not lose it.
            try {
              await attachReceipt(room.id, res.expense_id, me, {
                source: 'receipt', name: '', amountPaise: null, category: c.receipt.category, date: c.clientDate, warnings: [],
                imageUri, ocrText: ocrText.current, imageHash: c.receipt.image_hash,
                items: c.receipt.items.map((i) => ({ name: i.name, quantity: i.quantity, pricePaise: i.price_paise })),
                taxPaise: c.receipt.tax_paise, discountPaise: c.receipt.discount_paise,
              });
            } catch {
              setNote('Saved, but the photo or items could not be uploaded. You can add them from the expense.');
            }
          }
        }
        setResult(res);
        setPhase('result');
      } catch (e) {
        widget.update('failed');
        setPhase('idle');
        setError(e instanceof ApiError && e.code === '42501' ? e.userMessage : 'Could not reach the server. Check your connection and try again. Nothing is added twice.');
      }
    },
    [qc, room, me, imageUri],
  );

  const newCapture = (source: Capture['source'], extra: Partial<Capture>) => {
    capture.current = { key: randomUUID(), source, roomId: room?.id ?? null, clientDate: toISODate(new Date()), ...extra };
  };

  // Speech ended with text: submit once.
  useEffect(() => {
    if (phase === 'working' && mode === 'voice' && !capture.current && heard.current.trim()) {
      newCapture('widget_voice', { transcript: heard.current.trim() });
      void send();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Opened from the home-screen widget: the tap on the widget is the user's explicit start, so begin at once.
  // Waits for the room so the request names it; runs once.
  const autostarted = useRef(false);
  useEffect(() => {
    if (autostarted.current || !room) return;
    // The widget mic heard this but the server needs a detail: continue here without listening again.
    if (textParam?.trim() && mode === 'voice') {
      autostarted.current = true;
      setTranscript(textParam);
      newCapture('widget_voice', { transcript: textParam.trim() });
      void send();
      return;
    }
    if (autostart === '1' && mode === 'voice') {
      autostarted.current = true;
      void startMic();
    } else if (autostart === 'camera' && mode === 'receipt') {
      autostarted.current = true;
      void pick(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, autostart, mode, textParam]);

  async function startMic() {
    setError(undefined);
    if (phase === 'listening') return ExpoSpeechRecognitionModule.stop();
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) return setError(SPEECH_ERRORS['not-allowed']);
      heard.current = '';
      capture.current = null;
      setTranscript('');
      setPhase('listening');
      ExpoSpeechRecognitionModule.start({ lang, interimResults: true, continuous: false });
    } catch {
      setPhase('idle');
      setError('Voice input is not available here. Type the sentence.');
    }
  }

  function sendTyped() {
    const t = transcript.trim();
    if (!t) return;
    newCapture('widget_voice', { transcript: t });
    void send();
  }

  async function pick(camera: boolean) {
    setError(undefined);
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return setError('Camera permission is off. Allow it in Settings or choose an image instead.');
      }
      const res = camera ? await ImagePicker.launchCameraAsync(PICKER) : await ImagePicker.launchImageLibraryAsync(PICKER);
      if (res.canceled) return;
      const uri = res.assets[0].uri;
      setImageUri(uri);
      setPhase('working');
      let text = '';
      try {
        text = await recognize(uri);
      } catch (e) {
        setPhase('idle');
        return setError('Could not read this receipt (' + String((e as Error)?.message ?? e).slice(0, 160) + '). Try a clearer photo, or fill in the full form.');
      }
      ocrText.current = text;
      const hash = await hashImage(uri);
      newCapture('widget_receipt', { receipt: receiptPayload(parseReceipt(text), hash) });
      void send();
    } catch {
      setPhase('idle');
      setError('Could not open the camera or gallery.');
    }
  }

  async function undo() {
    const id = expenseId.current;
    if (!id) return;
    try {
      await undoExpense(id);
      widget.update('idle', ''); // the removed expense must not stay on the home screen
      void qc.invalidateQueries({ queryKey: ['expenses'] });
      setUndoLeft(0);
      setPhase('undone');
    } catch {
      setError('Could not undo. Open the expense to delete it.');
    }
  }

  function again() {
    capture.current = null;
    expenseId.current = undefined;
    heard.current = '';
    ocrText.current = undefined;
    setTranscript('');
    setImageUri(undefined);
    setResult(undefined);
    setNote(undefined);
    setError(undefined);
    setUndoLeft(0);
    setPhase('idle');
  }

  /** Fall back to the review-first form, prefilled from the same input. */
  function openForm() {
    const c = capture.current;
    const today = toISODate(new Date());
    if (c?.transcript) {
      const m = parseVoice(c.transcript);
      setDraft({ source: 'voice', name: m.name, amountPaise: m.amountPaise, category: m.category, merchant: m.merchant, date: m.date, warnings: m.warnings });
    } else if (c?.receipt) {
      const r = parseReceipt(ocrText.current ?? '');
      setDraft({ source: 'receipt', name: r.store ?? 'Receipt', amountPaise: r.totalPaise, category: r.category, merchant: r.store, date: r.date ?? today, warnings: r.warnings, items: r.items, taxPaise: r.taxPaise, discountPaise: r.discountPaise, imageUri, ocrText: ocrText.current, imageHash: capture.current?.receipt?.image_hash ?? null });
    } else setDraft(null);
    router.replace('/expense-form');
  }

  return (
    <QuickCaptureView
      mode={mode}
      phase={phase}
      transcript={transcript}
      imageUri={imageUri}
      result={result}
      note={note}
      error={error}
      undoLeft={undoLeft}
      members={(members.data ?? []).map((m) => ({ id: m.userId, name: m.name }))}
      today={toISODate(new Date())}
      onTranscript={setTranscript}
      onMic={startMic}
      lang={lang}
      onLang={setLang}
      onSend={sendTyped}
      onCamera={() => pick(true)}
      onGallery={() => pick(false)}
      onAnswer={(a) => void send({ answer: a })}
      onForce={() => void send({ forceDuplicate: true })}
      onUndo={undo}
      onEdit={() => expenseId.current && router.replace({ pathname: '/expense-form', params: { id: expenseId.current } })}
      onAgain={again}
      onClose={closeScreen}
      onOpenForm={openForm}
    />
  );
}
