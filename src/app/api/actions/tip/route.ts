import { Buffer } from 'buffer';
import { NextRequest, NextResponse } from 'next/server';
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  DEVNET_RPC_URL,
  MEMO_PROGRAM_ID,
  SOLANA_DEVNET_CAIP2,
  TIP_LAMPORTS,
  getTreasuryPublicKey,
} from '@/lib/solana';

export const dynamic = 'force-dynamic';

const ACTION_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'Access-Control-Expose-Headers': 'X-Action-Version, X-Blockchain-Ids',
  'X-Action-Version': '2.1.3',
  'X-Blockchain-Ids': SOLANA_DEVNET_CAIP2,
  'Content-Type': 'application/json',
};

function getOrigin(request: NextRequest): string {
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (proto && host) {
    return `${proto}://${host}`;
  }
  return request.nextUrl.origin;
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: ACTION_HEADERS,
  });
}

export async function GET(request: NextRequest) {
  const origin = getOrigin(request);
  const verificationId = request.nextUrl.searchParams.get('id')?.trim();
  const postHref = verificationId
    ? `${origin}/api/actions/tip?id=${encodeURIComponent(verificationId)}`
    : `${origin}/api/actions/tip`;

  const payload = {
    type: 'action',
    icon: `${origin}/vouchcast-icon.png`,
    title: 'Support VouchCast Verified Fact-Checks',
    description: verificationId
      ? `Tip 0.05 Devnet SOL to support verified fact-check #${verificationId.slice(0, 8)} anchored on Solana.`
      : 'Tip 0.05 Devnet SOL to support decentralized, AI-verified newsroom broadcasts anchored on Solana.',
    label: 'Tip 0.05 SOL',
    links: {
      actions: [
        {
          type: 'transaction',
          label: 'Tip 0.05 SOL',
          href: postHref,
        },
      ],
    },
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: ACTION_HEADERS,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      account?: string;
    } | null;

    if (!body?.account || typeof body.account !== 'string') {
      return NextResponse.json(
        { message: 'Missing required "account" public key in request body.' },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    let sender: PublicKey;
    try {
      sender = new PublicKey(body.account);
    } catch {
      return NextResponse.json(
        { message: 'Invalid Solana "account" public key provided.' },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const treasury = getTreasuryPublicKey();
    const verificationId = request.nextUrl.searchParams.get('id')?.trim();
    const connection = new Connection(DEVNET_RPC_URL, 'confirmed');
    const { blockhash } = await connection.getLatestBlockhash('confirmed');

    const transferIx = SystemProgram.transfer({
      fromPubkey: sender,
      toPubkey: treasury,
      lamports: TIP_LAMPORTS,
    });

    const memoText = verificationId
      ? `VOUCHCAST|TIP|${verificationId}`
      : 'VOUCHCAST|TIP|NEWSROOM';

    const memoIx = new TransactionInstruction({
      keys: [{ pubkey: sender, isSigner: true, isWritable: true }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, 'utf-8'),
    });

    const transaction = new Transaction({
      feePayer: sender,
      recentBlockhash: blockhash,
    }).add(transferIx, memoIx);

    const serialized = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    return NextResponse.json(
      {
        type: 'transaction',
        transaction: Buffer.from(serialized).toString('base64'),
        message: 'Thank you for tipping 0.05 Devnet SOL to VouchCast!',
      },
      {
        status: 200,
        headers: ACTION_HEADERS,
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to construct Solana Action tip transaction.';
    return NextResponse.json(
      { message },
      { status: 500, headers: ACTION_HEADERS }
    );
  }
}
