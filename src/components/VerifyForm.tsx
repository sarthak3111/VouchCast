'use client';

import React, { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import {
  Anchor,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSearch,
  Globe,
  Loader2,
  Mic,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  buildAnchorTransaction,
  getSolscanTxUrl,
  getTreasuryPublicKey,
} from '@/lib/solana';
import { getSupabaseClient } from '@/lib/supabase';
import type {
  PipelineStage,
  VerifyResponse,
  VerifyStreamEvent,
} from '@/types/vouchcast';
import { getVerdictBarClass, VerdictBadge } from './VerdictBadge';

const PIPELINE_STEPS: Array<{
  id: Exclude<PipelineStage, 'idle' | 'complete' | 'error'>;
  label: string;
  Icon: typeof Globe;
}> = [
  { id: 'scraping', label: '1. Scraping via Firecrawl...', Icon: Globe },
  { id: 'verifying', label: '2. Verifying Evidence...', Icon: FileSearch },
  {
    id: 'synthesizing',
    label: '3. Synthesizing Voice Briefing...',
    Icon: Mic,
  },
];

const SAMPLE_CLAIMS = [
  {
    label: 'Solana Docs Check',
    url: 'https://solana.com/docs/core/fees',
    claim: 'Solana transactions have a base signature fee of 5,000 lamports per signature.',
  },
  {
    label: 'Bitcoin Whitepaper',
    url: 'https://bitcoin.org/bitcoin.pdf',
    claim: 'Bitcoin relies on proof-of-work to timestamp transactions into an ongoing hash-based chain.',
  },
];

export function VerifyForm({ onAnchored }: { onAnchored: () => void }) {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();

  const [url, setUrl] = useState('');
  const [claim, setClaim] = useState('');
  const [stage, setStage] = useState<PipelineStage>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [verifiedInput, setVerifiedInput] = useState<{
    url: string;
    claim: string;
  } | null>(null);

  const [anchoring, setAnchoring] = useState(false);
  const [anchorError, setAnchorError] = useState<string | null>(null);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const isRunning =
    stage === 'scraping' || stage === 'verifying' || stage === 'synthesizing';

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAnchorError(null);
    setTxSignature(null);
    setResult(null);
    setStage('scraping');

    try {
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ url: url.trim(), claim: claim.trim() }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok) {
        const errBody = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errBody?.error || `Verification failed (HTTP ${response.status})`
        );
      }

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const line = frame
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!line) continue;

            const event = JSON.parse(line.slice(6)) as VerifyStreamEvent;
            if (event.type === 'stage') {
              setStage(event.stage);
            } else if (event.type === 'result') {
              setResult(event.data);
              setVerifiedInput({ url: url.trim(), claim: claim.trim() });
              setStage('complete');
            } else if (event.type === 'error') {
              throw new Error(event.error);
            }
          }
        }
      } else {
        const data = (await response.json()) as VerifyResponse;
        setResult(data);
        setVerifiedInput({ url: url.trim(), claim: claim.trim() });
        setStage('complete');
      }
    } catch (err) {
      setStage('error');
      setError(
        err instanceof Error ? err.message : 'Unexpected verification error.'
      );
    }
  }

  async function handleAnchorOnChain() {
    if (!result || !verifiedInput) return;
    setAnchorError(null);

    if (!connected || !publicKey) {
      setWalletModalVisible(true);
      return;
    }

    setAnchoring(true);
    try {
      const treasury = getTreasuryPublicKey();
      const { transaction, blockhash, lastValidBlockHeight } =
        await buildAnchorTransaction({
          connection,
          payer: publicKey,
          treasury,
          verdict: result.verdict,
          reportHash: result.reportHash,
        });

      const signature = await sendTransaction(transaction, connection);
      await connection.confirmTransaction(
        {
          signature,
          blockhash,
          lastValidBlockHeight,
        },
        'confirmed'
      );

      const supabase = getSupabaseClient();
      const { error: dbError } = await supabase.from('verifications').insert({
        url: verifiedInput.url,
        claim: verifiedInput.claim,
        verdict: result.verdict,
        confidence: result.confidence,
        summary: result.summary,
        audio_base64: result.audioBase64,
        report_hash: result.reportHash,
        tx_signature: signature,
        wallet_address: publicKey.toBase58(),
      });

      if (dbError) {
        throw new Error(
          `On-chain proof confirmed (${signature.slice(0, 8)}...), but Supabase save failed: ${dbError.message}`
        );
      }

      setTxSignature(signature);
      onAnchored();
    } catch (err) {
      setAnchorError(
        err instanceof Error
          ? err.message
          : 'Failed to anchor verification proof on Devnet.'
      );
    } finally {
      setAnchoring(false);
    }
  }

  function handleCopyHash() {
    if (!result) return;
    navigator.clipboard.writeText(result.reportHash).catch(() => {});
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  }

  const activeStepIndex = PIPELINE_STEPS.findIndex((s) => s.id === stage);

  return (
    <section className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-900/55 p-5 shadow-2xl shadow-black/50 backdrop-blur-xl sm:p-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Live AI Newsroom Desk
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
            Verify Claims. Broadcast Audio.{' '}
            <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
              Anchor on Solana.
            </span>
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Scrape primary sources via Firecrawl, audit claims with Gemini 2.5
            Flash, synthesize an ElevenLabs voice briefing, and anchor the
            SHA-256 report hash on Solana Devnet.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_CLAIMS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              disabled={isRunning}
              onClick={() => {
                setUrl(sample.url);
                setClaim(sample.claim);
              }}
              className="rounded-xl border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-50"
            >
              Try: {sample.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleVerify} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label
              htmlFor="source-url"
              className="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Source URL
            </label>
            <input
              id="source-url"
              type="url"
              required
              disabled={isRunning}
              placeholder="https://example.com/article"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500/70 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
            />
          </div>

          <div className="md:col-span-7">
            <label
              htmlFor="claim-input"
              className="mb-1.5 block font-mono text-xs font-semibold uppercase tracking-wider text-slate-400"
            >
              Claim to Fact-Check
            </label>
            <input
              id="claim-input"
              type="text"
              required
              disabled={isRunning}
              placeholder="Paste the specific claim or headline you want verified..."
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-500/70 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="submit"
            disabled={isRunning || !url.trim() || !claim.trim()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Running Fact-Check Pipeline...
              </>
            ) : (
              <>
                <FileSearch className="h-4 w-4" />
                Verify & Generate Audio Briefing
              </>
            )}
          </button>

          <span className="font-mono text-xs text-slate-400">
            Anchoring costs 0.01 Devnet SOL + SPL Memo proof
          </span>
        </div>
      </form>

      {(isRunning || stage === 'complete') && (
        <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
          {PIPELINE_STEPS.map((step, index) => {
            const StepIcon = step.Icon;
            const isCompleted =
              stage === 'complete' ||
              (activeStepIndex !== -1 && index < activeStepIndex);
            const isActive = stage === step.id;

            return (
              <div
                key={step.id}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs font-medium transition ${
                  isCompleted
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : isActive
                    ? 'border-sky-500/50 bg-sky-500/10 text-sky-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-500'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : isActive ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
                ) : (
                  <StepIcon className="h-4 w-4 shrink-0" />
                )}
                <span>{step.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-rose-300">Pipeline Error</p>
            <p className="mt-0.5 text-rose-200/90">{error}</p>
          </div>
        </div>
      )}

      {result && (
        <div className="mt-6 space-y-5 rounded-2xl border border-slate-700/80 bg-slate-950/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <VerdictBadge
              verdict={result.verdict}
              confidence={result.confidence}
            />

            <button
              type="button"
              onClick={handleCopyHash}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-xs text-slate-300 transition hover:border-slate-600"
            >
              {copiedHash ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Hash Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  SHA-256: {result.reportHash.slice(0, 12)}...
                </>
              )}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-slate-400">
              <span>Evidence Confidence</span>
              <span>{result.confidence}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-500 ${getVerdictBarClass(
                  result.verdict
                )}`}
                style={{ width: `${result.confidence}%` }}
              />
            </div>
          </div>

          <p className="text-base leading-relaxed text-slate-100">
            {result.summary}
          </p>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
            <div className="mb-2 flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-slate-400">
              <Volume2 className="h-4 w-4 text-emerald-400" />
              ElevenLabs Voice Briefing
            </div>
            <audio
              controls
              src={result.audioBase64}
              className="h-10 w-full"
            />
          </div>

          {anchorError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {anchorError}
            </div>
          )}

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
            {txSignature ? (
              <a
                href={getSolscanTxUrl(txSignature)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-5 py-2.5 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500/25"
              >
                <CheckCircle2 className="h-4 w-4" />
                View Proof on Solscan
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : (
              <button
                type="button"
                disabled={anchoring}
                onClick={handleAnchorOnChain}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-5 py-2.5 text-sm font-bold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-50"
              >
                {anchoring ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirming on Devnet...
                  </>
                ) : (
                  <>
                    <Anchor className="h-4 w-4" />
                    {connected
                      ? 'Anchor Proof On-Chain (0.01 SOL)'
                      : 'Connect Wallet to Anchor (0.01 SOL)'}
                  </>
                )}
              </button>
            )}

            <span className="font-mono text-[11px] text-slate-400">
              Memo: VOUCHCAST|{result.verdict}|{result.reportHash.slice(0, 10)}...
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
