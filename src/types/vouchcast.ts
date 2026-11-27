export type Verdict = 'TRUE' | 'MISLEADING' | 'FALSE';

export type PipelineStage =
  | 'idle'
  | 'scraping'
  | 'verifying'
  | 'synthesizing'
  | 'complete'
  | 'error';

export interface VerifyRequest {
  url: string;
  claim: string;
}

export interface VerifyResponse {
  verdict: Verdict;
  confidence: number;
  summary: string;
  audioBase64: string;
  reportHash: string;
}

export interface VerificationRecord {
  id: string;
  url: string;
  claim: string;
  verdict: Verdict;
  confidence: number;
  summary: string;
  audio_base64: string;
  report_hash: string;
  tx_signature: string;
  wallet_address: string;
  created_at: string;
}

export type VerifyStreamEvent =
  | { type: 'stage'; stage: Exclude<PipelineStage, 'idle' | 'complete' | 'error'>; message: string }
  | { type: 'result'; data: VerifyResponse }
  | { type: 'error'; error: string };
