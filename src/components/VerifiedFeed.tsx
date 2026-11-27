'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Buffer } from 'buffer';
import { Transaction } from '@solana/web3.js';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import {
  Check,
  Coins,
  Copy,
  ExternalLink,
  Loader2,
  Radio,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { getSolscanTxUrl, truncateAddress } from '@/lib/solana';
import { getSupabaseClient } from '@/lib/supabase';
import type { VerificationRecord } from '@/types/vouchcast';
import { VerdictBadge } from './VerdictBadge';

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function VerifiedFeed({ refreshTrigger }: { refreshTrigger: number }) {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();
  const { setVisible: setWalletModalVisible } = useWalletModal();

  const [records, setRecords] = useState<VerificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tippingId, setTippingId] = useState<string | null>(null);
  const [tipSuccessById, setTipSuccessById] = useState<Record<string, string>>(
    {}
  );
  const [tipError, setTipError] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: fetchError } = await supabase
        .from('verifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);

      if (fetchError) {
        throw new Error(fetchError.message);
      }

      setRecords((data ?? []) as VerificationRecord[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load verified feed from Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed, refreshTrigger]);

  function handleCopyBlink(id: string) {
    const actionUrl = `${window.location.origin}/api/actions/tip?id=${encodeURIComponent(id)}`;
    const blinkUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(
      actionUrl
    )}&cluster=devnet`;
    navigator.clipboard.writeText(blinkUrl).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  }

  async function handleTip(id: string) {
    setTipError(null);

    if (!connected || !publicKey) {
      setWalletModalVisible(true);
      return;
    }

    setTippingId(id);
    try {
      const response = await fetch(
        `/api/actions/tip?id=${encodeURIComponent(id)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account: publicKey.toBase58() }),
        }
      );

      const data = (await response.json()) as {
        transaction?: string;
        message?: string;
      };

      if (!response.ok || !data.transaction) {
        throw new Error(
          data.message || `Tip Action failed (HTTP ${response.status})`
        );
      }

      const txBuffer = Buffer.from(data.transaction, 'base64');
      const transaction = Transaction.from(txBuffer);
      const { blockhash, lastValidBlockHeight } =
        await connection.getLatestBlockhash('confirmed');

      const signature = await sendTransaction(transaction, connection);
      await connection.confirmTransaction(
        { signature, blockhash, lastValidBlockHeight },
        'confirmed'
      );

      setTipSuccessById((prev) => ({ ...prev, [id]: signature }));
    } catch (err) {
      setTipError(
        err instanceof Error ? err.message : 'Failed to send 0.05 SOL tip.'
      );
    } finally {
      setTippingId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Radio className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Verified On-Chain Feed
            </h2>
            <p className="text-xs text-slate-400">
              Immutable Solana Devnet proof-of-fact broadcasts stored in Supabase
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadFeed}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
          />
          Refresh Feed
        </button>
      </div>

      {tipError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {tipError}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          Supabase feed error: {error}
        </div>
      )}

      {loading && records.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="h-64 animate-pulse rounded-2xl border border-slate-800/70 bg-slate-900/50"
            />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
          <p className="text-sm font-medium text-slate-300">
            No anchored verifications in the feed yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Verify a claim above and click &ldquo;Anchor Proof On-Chain (0.01
            SOL)&rdquo; to publish the first broadcast.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {records.map((item) => {
            const tipTx = tipSuccessById[item.id];
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 backdrop-blur-xl transition hover:border-slate-700/80"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <VerdictBadge
                      verdict={item.verdict}
                      confidence={item.confidence}
                    />
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatTimestamp(item.created_at)}
                    </span>
                  </div>

                  <div>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs text-emerald-400 hover:underline"
                    >
                      {getDomain(item.url)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <h3 className="mt-1 text-sm font-semibold leading-snug text-white">
                      &ldquo;{item.claim}&rdquo;
                    </h3>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-300">
                    {item.summary}
                  </p>

                  {item.audio_base64 && (
                    <div className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-2.5">
                      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                        Broadcast Audio
                      </div>
                      <audio
                        controls
                        src={item.audio_base64}
                        className="h-9 w-full"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
                    <span>
                      Anchored by {truncateAddress(item.wallet_address)}
                    </span>
                    <a
                      href={getSolscanTxUrl(item.tx_signature)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                    >
                      View Proof on Solscan
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyBlink(item.id)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied Blink URL
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-slate-400" />
                          Copy Blink URL
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={tippingId === item.id}
                      onClick={() => handleTip(item.id)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
                    >
                      {tippingId === item.id ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Tipping...
                        </>
                      ) : (
                        <>
                          <Coins className="h-3.5 w-3.5 text-amber-300" />
                          Tip 0.05 SOL
                        </>
                      )}
                    </button>
                  </div>

                  {tipTx && (
                    <a
                      href={getSolscanTxUrl(tipTx)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1 font-mono text-[11px] text-emerald-300 hover:underline"
                    >
                      Tip confirmed! View on Solscan
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
