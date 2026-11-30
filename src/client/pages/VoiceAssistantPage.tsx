import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { formatINR } from '@shared/currency';
import { SUPPORTED_LANGUAGES, TRANSACTION_TYPE_LABELS } from '@shared/i18n';
import type {
  LanguageCode,
  PendingTransactionDraft,
  VoiceAssistantState,
  VoiceInterpretResponse,
} from '@shared/types';
import { api } from '../lib/api';
import {
  getSpeechSupportInfo,
  speakText,
  startSpeechRecognition,
  stopSpeaking,
} from '../lib/speech';

interface ConversationMessage {
  id: string;
  role: 'merchant' | 'assistant';
  text: string;
  timestamp: string;
}

interface VoiceAssistantPageProps {
  language: LanguageCode;
  voiceEnabled: boolean;
  onToggleVoice: (enabled: boolean) => void;
  onTransactionSaved: () => void;
}

const EXAMPLE_COMMANDS = [
  'Sold groceries worth 500 rupees in cash',
  'Ramesh took groceries worth 450 rupees on credit',
  'Ramesh paid back 200 rupees today',
  'Bought 20 kilos of rice for 1200 rupees',
  'Paid 300 rupees for electricity',
  'How much does Ramesh owe me?',
  'How much money do customers owe me?',
  'What were my sales today?',
  'What was my profit this week?',
  'How much rice is left?',
  'Aaj 500 rupaye ki sale hui',
  'Ivattu 500 rupayi sale aaytu',
];

const STATE_BADGES: Record<
  VoiceAssistantState,
  { label: string; classes: string }
> = {
  idle: { label: 'Idle • Ready', classes: 'bg-slate-100 text-slate-700' },
  listening: { label: 'Listening...', classes: 'bg-emerald-100 text-[#047857]' },
  processing: { label: 'Processing...', classes: 'bg-blue-100 text-blue-800' },
  clarification_required: {
    label: 'Clarification Required',
    classes: 'bg-amber-100 text-amber-800',
  },
  awaiting_confirmation: {
    label: 'Awaiting Confirmation',
    classes: 'bg-amber-100 text-amber-900',
  },
  saving: { label: 'Saving...', classes: 'bg-emerald-100 text-emerald-800' },
  success: { label: 'Saved Successfully', classes: 'bg-emerald-100 text-[#047857]' },
  error: { label: 'Error / Fallback Ready', classes: 'bg-red-100 text-red-700' },
};

export function VoiceAssistantPage({
  language,
  voiceEnabled,
  onToggleVoice,
  onTransactionSaved,
}: VoiceAssistantPageProps) {
  const [state, setState] = useState<VoiceAssistantState>('idle');
  const [transcriptInput, setTranscriptInput] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [pendingDraft, setPendingDraft] = useState<PendingTransactionDraft | null>(
    null
  );
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [reminderPreview, setReminderPreview] =
    useState<VoiceInterpretResponse['reminderPreview']>();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste! Tap the microphone or type a command to record sales, udhaar, repayments, expenses, or ask about your business.',
      timestamp: new Date().toISOString(),
    },
  ]);

  const stopRecognitionRef = useRef<(() => void) | null>(null);
  const speechSupport = getSpeechSupportInfo();

  useEffect(() => {
    return () => {
      stopRecognitionRef.current?.();
      stopSpeaking();
    };
  }, []);

  function addMessage(role: 'merchant' | 'assistant', text: string) {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role,
        text,
        timestamp: new Date().toISOString(),
      },
    ]);
  }

  async function processCommand(rawText: string) {
    const clean = rawText.trim();
    if (!clean) return;

    setErrorMessage(null);
    setLiveTranscript('');
    addMessage('merchant', clean);
    setState('processing');

    try {
      const res = await api.interpretVoice({
        transcript: clean,
        language,
        pendingDraft,
      });

      if (res.status === 'confirm_action' && res.pendingDraft) {
        await confirmAndSave(res.pendingDraft);
        return;
      }

      if (res.status === 'cancel_action') {
        setPendingDraft(null);
        setPendingKey(null);
        setReminderPreview(undefined);
        setState('idle');
        addMessage('assistant', res.displayMessage);
        speakText(res.spokenResponse, language, voiceEnabled);
        return;
      }

      if (res.status === 'awaiting_confirmation' && res.pendingDraft) {
        setPendingDraft(res.pendingDraft);
        setPendingKey(
          `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        );
        setReminderPreview(undefined);
        setState('awaiting_confirmation');
        addMessage('assistant', res.displayMessage);
        speakText(res.spokenResponse, language, voiceEnabled);
        return;
      }

      if (res.status === 'clarification_required' && res.pendingDraft) {
        setPendingDraft(res.pendingDraft);
        setReminderPreview(undefined);
        setState('clarification_required');
        addMessage('assistant', res.displayMessage);
        speakText(res.spokenResponse, language, voiceEnabled);
        return;
      }

      if (res.status === 'reminder_prepared' && res.reminderPreview) {
        setPendingDraft(null);
        setPendingKey(null);
        setReminderPreview(res.reminderPreview);
        setState('idle');
        addMessage('assistant', res.displayMessage);
        speakText(res.spokenResponse, language, voiceEnabled);
        return;
      }

      if (res.status === 'query_answered') {
        setPendingDraft(null);
        setPendingKey(null);
        setReminderPreview(undefined);
        setState('idle');
        addMessage('assistant', res.displayMessage);
        speakText(res.spokenResponse, language, voiceEnabled);
        return;
      }

      // Unknown
      setState('error');
      setErrorMessage(res.displayMessage);
      addMessage('assistant', res.spokenResponse);
      speakText(res.spokenResponse, language, voiceEnabled);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to interpret command';
      setState('error');
      setErrorMessage(msg);
      addMessage('assistant', msg);
    }
  }

  async function confirmAndSave(draftToSave: PendingTransactionDraft | null = pendingDraft) {
    if (!draftToSave || !draftToSave.amountPaise) return;
    if (state === 'saving') return; // Prevent duplicate clicks

    setState('saving');
    setErrorMessage(null);

    try {
      const result = await api.createTransaction({
        type: draftToSave.transactionType,
        amountPaise: draftToSave.amountPaise,
        customerId: draftToSave.customerId,
        customerName: draftToSave.customerName,
        productId: draftToSave.productId,
        productName: draftToSave.productName,
        quantity: draftToSave.quantity,
        unit: draftToSave.unit,
        paymentMethod: draftToSave.paymentMethod,
        expenseCategory: draftToSave.expenseCategory,
        description: draftToSave.description,
        source: 'voice',
        idempotencyKey:
          pendingKey ?? `voice-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        transactionDate: draftToSave.transactionDate,
      });

      let successText = `Transaction saved: ${result.transaction.description} (${formatINR(result.transaction.amountPaise)}).`;

      // If credit sale or repayment, fetch actual stored customer balance
      if (result.transaction.customerId) {
        try {
          const ledger = await api.getCustomerLedger(result.transaction.customerId);
          successText = `Transaction saved. ${ledger.customer.name}'s outstanding balance is now ${formatINR(ledger.customer.outstandingBalancePaise)}.`;
        } catch {
          // Keep default success text
        }
      } else if (result.transaction.productId) {
        try {
          const prods = await api.getProducts();
          const updatedProd = prods.products.find(
            (p) => p.id === result.transaction.productId
          );
          if (updatedProd) {
            successText = `Transaction saved. ${updatedProd.name} stock is now ${updatedProd.currentStock} ${updatedProd.unit}.`;
          }
        } catch {
          // Keep default
        }
      }

      setPendingDraft(null);
      setPendingKey(null);
      setState('success');
      addMessage('assistant', successText);
      speakText(successText, language, voiceEnabled);
      onTransactionSaved();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to save transaction';
      setState('error');
      setErrorMessage(msg);
      addMessage('assistant', `Could not save: ${msg}`);
      speakText(msg, language, voiceEnabled);
    }
  }

  function cancelPending() {
    setPendingDraft(null);
    setPendingKey(null);
    setState('idle');
    const msg = 'Pending transaction cancelled. Nothing was saved.';
    addMessage('assistant', msg);
    speakText(msg, language, voiceEnabled);
  }

  function handleMicToggle() {
    if (state === 'listening') {
      stopRecognitionRef.current?.();
      stopRecognitionRef.current = null;
      setState(pendingDraft ? 'awaiting_confirmation' : 'idle');
      return;
    }

    stopSpeaking();
    setErrorMessage(null);
    setLiveTranscript('');

    const stopFn = startSpeechRecognition({
      language,
      onStart: () => setState('listening'),
      onInterim: (text) => {
        setLiveTranscript(text);
        setTranscriptInput(text);
      },
      onFinal: (finalText) => {
        setTranscriptInput(finalText);
        setLiveTranscript('');
        stopRecognitionRef.current = null;
        void processCommand(finalText);
      },
      onError: (msg, code) => {
        stopRecognitionRef.current = null;
        if (code === 'aborted') {
          setState(pendingDraft ? 'awaiting_confirmation' : 'idle');
          return;
        }
        setState('error');
        setErrorMessage(msg);
      },
      onEnd: () => {
        stopRecognitionRef.current = null;
        setState((cur) => (cur === 'listening' ? 'idle' : cur));
      },
    });

    stopRecognitionRef.current = stopFn;
  }

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!transcriptInput.trim()) return;
    const text = transcriptInput;
    setTranscriptInput('');
    void processCommand(text);
  }

  const badge = STATE_BADGES[state];
  const langMeta = SUPPORTED_LANGUAGES[language];

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#064E3B]">
            VyapaarVoice Assistant
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Listening locale: <span className="font-semibold text-slate-700">{langMeta.nativeLabel} ({langMeta.speechLocale})</span> • Deterministic offline intent engine
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.classes}`}>
            {badge.label}
          </span>
          <button
            type="button"
            onClick={() => {
              if (voiceEnabled) stopSpeaking();
              onToggleVoice(!voiceEnabled);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {voiceEnabled ? (
              <>
                <Volume2 className="h-4 w-4 text-[#047857]" />
                Spoken Reply On
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4 text-slate-400" />
                Muted
              </>
            )}
          </button>
        </div>
      </div>

      {/* Browser Speech Capability Notice */}
      {(!speechSupport.recognitionSupported || !speechSupport.isSecureContext) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-semibold">Voice Fallback Active: </span>
            {speechSupport.browserNote}
          </div>
        </div>
      )}

      {/* Main Microphone Stage */}
      <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-card border border-slate-100 flex flex-col items-center text-center">
        <div className="relative flex items-center justify-center my-2">
          {state === 'listening' && (
            <span className="pulse-ring absolute h-28 w-28 rounded-full bg-emerald-400/35" />
          )}
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={state === 'processing' || state === 'saving'}
            aria-label={state === 'listening' ? 'Stop listening' : 'Start voice input'}
            className={`relative flex h-24 w-24 items-center justify-center rounded-full shadow-elevated transition transform active:scale-95 ${
              state === 'listening'
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#047857] text-white hover:bg-[#064E3B]'
            } disabled:opacity-60`}
          >
            {state === 'processing' || state === 'saving' ? (
              <Loader2 className="h-9 w-9 animate-spin" />
            ) : state === 'listening' ? (
              <MicOff className="h-9 w-9" />
            ) : (
              <Mic className="h-9 w-9" />
            )}
          </button>
        </div>

        {/* Waveform animation while listening */}
        {state === 'listening' && (
          <div className="mt-4 flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
            {[0, 0.15, 0.3, 0.1, 0.25, 0.05, 0.2].map((delay, idx) => (
              <span
                key={idx}
                className="voice-bar w-1.5 h-7 rounded-full bg-[#047857]"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </div>
        )}

        <p className="mt-3 text-sm font-medium text-slate-700">
          {state === 'listening'
            ? liveTranscript || 'Speak clearly in English, Hindi, or Kannada...'
            : 'Tap the microphone to speak, or edit/type your command below'}
        </p>

        {errorMessage && (
          <div className="mt-3 w-full max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs sm:text-sm text-red-700">
            {errorMessage}
          </div>
        )}

        {/* Editable Transcription / Text Fallback Input */}
        <form
          onSubmit={handleTextSubmit}
          className="mt-5 w-full max-w-2xl flex items-center gap-2"
        >
          <input
            type="text"
            value={transcriptInput}
            onChange={(e) => setTranscriptInput(e.target.value)}
            placeholder="Type or edit command (e.g. Ramesh took groceries worth 450 rupees on credit)"
            aria-label="Voice command text input"
            className="flex-1 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-[#047857] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          <button
            type="submit"
            disabled={!transcriptInput.trim() || state === 'processing' || state === 'saving'}
            className="flex items-center gap-1.5 rounded-2xl bg-[#047857] px-5 py-3 text-sm font-semibold text-white hover:bg-[#064E3B] transition disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      {/* Pending Transaction Confirmation Card */}
      {pendingDraft && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 uppercase tracking-wide">
                {pendingDraft.missingFields.length > 0
                  ? 'Needs Clarification'
                  : 'Pending Confirmation — Not Saved Yet'}
              </span>
              <h2 className="mt-1.5 text-base font-bold text-slate-900">
                {TRANSACTION_TYPE_LABELS[pendingDraft.transactionType]}
              </h2>
            </div>
            <div className="text-2xl font-extrabold text-[#064E3B]">
              {pendingDraft.amountPaise
                ? formatINR(pendingDraft.amountPaise)
                : 'Amount ?'}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-white p-2.5 border border-amber-200/70">
              <div className="text-slate-500">Customer</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {pendingDraft.customerName || '—'}
              </div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-amber-200/70">
              <div className="text-slate-500">Product / Qty</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {pendingDraft.productName
                  ? `${pendingDraft.quantity ?? ''} ${pendingDraft.unit ?? ''} ${pendingDraft.productName}`.trim()
                  : 'Amount only'}
              </div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-amber-200/70">
              <div className="text-slate-500">Payment / Category</div>
              <div className="font-semibold text-slate-900 mt-0.5 uppercase">
                {pendingDraft.expenseCategory || pendingDraft.paymentMethod || '—'}
              </div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-amber-200/70">
              <div className="text-slate-500">Description</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">
                {pendingDraft.description}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            {pendingDraft.missingFields.length === 0 && (
              <button
                type="button"
                onClick={() => void confirmAndSave(pendingDraft)}
                disabled={state === 'saving'}
                className="flex items-center gap-2 rounded-xl bg-[#047857] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#064E3B] transition disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {state === 'saving' ? 'Saving...' : 'Confirm & Save'}
              </button>
            )}
            <button
              type="button"
              onClick={cancelPending}
              disabled={state === 'saving'}
              className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <XCircle className="h-4 w-4 text-red-600" />
              Cancel
            </button>
            <span className="text-xs text-amber-900">
              You can also say or type <strong>&ldquo;Yes&rdquo;</strong> to confirm or <strong>&ldquo;No&rdquo;</strong> to cancel.
            </span>
          </div>
        </div>
      )}

      {/* WhatsApp Reminder Preview Card */}
      {reminderPreview && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-card">
          <h3 className="text-sm font-bold text-[#064E3B]">
            Payment Reminder Preview — {reminderPreview.customerName}
          </h3>
          <p className="mt-2 rounded-xl bg-white p-3 text-sm text-slate-800 border border-emerald-100">
            {reminderPreview.messageText}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {reminderPreview.whatsappUrl ? (
              <a
                href={reminderPreview.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#047857] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064E3B]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Confirm & Open WhatsApp
              </a>
            ) : (
              <span className="text-xs font-medium text-amber-800">
                No phone number saved for {reminderPreview.customerName}. Add one in Customer Ledger to open WhatsApp.
              </span>
            )}
            <button
              type="button"
              onClick={() => setReminderPreview(undefined)}
              className="text-xs font-semibold text-slate-600 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Conversation History + Suggested Commands */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 rounded-2xl bg-white p-5 shadow-card border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              Conversation History
            </h2>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: 'reset',
                    role: 'assistant',
                    text: 'Conversation cleared. Ready for your next command.',
                    timestamp: new Date().toISOString(),
                  },
                ])
              }
              className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === 'merchant' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    m.role === 'merchant'
                      ? 'bg-[#047857] text-white rounded-br-xs'
                      : 'bg-slate-100 text-slate-800 rounded-bl-xs'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => speakText(m.text, language, true)}
                      aria-label="Replay spoken response"
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#047857] hover:underline"
                    >
                      <Volume2 className="h-3 w-3" />
                      Speak
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-card border border-slate-100">
          <h2 className="text-sm font-bold text-slate-900 mb-2">
            Try Example Commands
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            Tap any phrase to run it immediately:
          </p>
          <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
            {EXAMPLE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => {
                  setTranscriptInput(cmd);
                  void processCommand(cmd);
                }}
                className="text-left rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700 hover:border-[#047857] hover:bg-emerald-50/50 transition"
              >
                &ldquo;{cmd}&rdquo;
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
