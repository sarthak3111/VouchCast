'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Radio, ShieldCheck, Wallet } from 'lucide-react';
import { truncateAddress } from '@/lib/solana';

const WalletMultiButtonDynamic = dynamic(
  async () =>
    (await import('@solana/wallet-adapter-react-ui')).WalletMultiButton,
  {
    ssr: false,
    loading: () => (
      <div className="h-10 w-36 animate-pulse rounded-xl border border-slate-700/60 bg-slate-800/80" />
    ),
  }
);

export function Navbar() {
  const { connection } = useConnection();
  const { publicKey, connected } = useWallet();
  const [balance, setBalance] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!publicKey || !connected) {
      setBalance(null);
      return;
    }

    let active = true;

    const fetchBalance = async () => {
      try {
        const lamports = await connection.getBalance(publicKey, 'confirmed');
        if (active) {
          setBalance(lamports / LAMPORTS_PER_SOL);
        }
      } catch {
        if (active) {
          setBalance(null);
        }
      }
    };

    fetchBalance();

    const subscriptionId = connection.onAccountChange(
      publicKey,
      (accountInfo) => {
        if (active) {
          setBalance(accountInfo.lamports / LAMPORTS_PER_SOL);
        }
      },
      'confirmed'
    );

    return () => {
      active = false;
      connection.removeAccountChangeListener(subscriptionId).catch(() => {});
    };
  }, [connection, publicKey, connected]);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#05070b]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 shadow-inner shadow-emerald-500/10">
            <Radio className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                VouchCast
              </span>
              <span className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300 sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Devnet
              </span>
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              AI Broadcast Fact-Checking • On-Chain Proof
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {mounted && connected && publicKey && (
            <div className="hidden items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs sm:flex">
              <span className="inline-flex items-center gap-1.5 font-mono text-slate-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {truncateAddress(publicKey.toBase58())}
              </span>
              <span className="h-3.5 w-px bg-slate-700" />
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-300">
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                {balance !== null ? `${balance.toFixed(4)} SOL` : '... SOL'}
              </span>
            </div>
          )}

          <div className="vouch-wallet-btn">
            <WalletMultiButtonDynamic />
          </div>
        </div>
      </div>

      {mounted && connected && publicKey && (
        <div className="flex items-center justify-between border-t border-slate-800/70 bg-slate-900/50 px-4 py-1.5 text-xs sm:hidden">
          <span className="font-mono text-slate-300">
            Devnet: {truncateAddress(publicKey.toBase58())}
          </span>
          <span className="font-mono font-semibold text-emerald-300">
            {balance !== null ? `${balance.toFixed(4)} SOL` : '... SOL'}
          </span>
        </div>
      )}
    </header>
  );
}
