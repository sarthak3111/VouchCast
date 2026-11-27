import { Buffer } from 'buffer';
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import type { Verdict } from '@/types/vouchcast';

export const DEVNET_RPC_URL = 'https://api.devnet.solana.com';
export const SOLANA_DEVNET_CAIP2 = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
export const MEMO_PROGRAM_ID = new PublicKey(
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
);

export const ANCHOR_LAMPORTS = 10_000_000; // 0.01 SOL
export const TIP_LAMPORTS = 50_000_000; // 0.05 SOL

/**
 * Parses and validates the configured Devnet treasury public key.
 */
export function getTreasuryPublicKey(): PublicKey {
  const wallet = process.env.NEXT_PUBLIC_TREASURY_WALLET?.trim();
  if (!wallet) {
    throw new Error('Missing NEXT_PUBLIC_TREASURY_WALLET environment variable.');
  }
  return new PublicKey(wallet);
}

/**
 * Truncates a Solana base58 public key for compact UI display.
 */
export function truncateAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 3) {
    return address;
  }
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

/**
 * Builds a Solscan Devnet transaction explorer URL.
 */
export function getSolscanTxUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}?cluster=devnet`;
}

/**
 * Constructs a 2-instruction Solana Devnet transaction:
 * 1) 0.01 SOL transfer to the VouchCast treasury wallet
 * 2) SPL Memo instruction containing VOUCHCAST|<verdict>|<reportHash>
 */
export async function buildAnchorTransaction(params: {
  connection: Connection;
  payer: PublicKey;
  treasury: PublicKey;
  verdict: Verdict;
  reportHash: string;
}): Promise<{
  transaction: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
}> {
  const { connection, payer, treasury, verdict, reportHash } = params;
  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash('confirmed');

  const transferIx = SystemProgram.transfer({
    fromPubkey: payer,
    toPubkey: treasury,
    lamports: ANCHOR_LAMPORTS,
  });

  const memoPayload = `VOUCHCAST|${verdict}|${reportHash}`;
  const memoIx = new TransactionInstruction({
    keys: [{ pubkey: payer, isSigner: true, isWritable: true }],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(memoPayload, 'utf-8'),
  });

  const transaction = new Transaction({
    feePayer: payer,
    recentBlockhash: blockhash,
  }).add(transferIx, memoIx);

  return { transaction, blockhash, lastValidBlockHeight };
}
