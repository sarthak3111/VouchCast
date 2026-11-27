<!-- Animated Header Banner -->
<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0F172A,50:0D9488,100:10B981&height=200&section=header&text=VouchCast&fontSize=60&fontColor=FFFFFF&animation=fadeIn&fontAlignY=38&desc=Verify%20Claims.%20Broadcast%20Audio.%20Anchor%20on%20Solana.&descAlignY=58&descSize=18" width="100%" />

  <!-- Animated Typing SVG -->
  <a href="https://github.com/sarthak3111/vouchcast">
    <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=20&duration=3000&pause=1000&color=10B981&center=true&vCenter=true&multiline=false&width=750&lines=Scrape+Primary+Sources+with+Firecrawl+%F0%9F%94%8D;Fact-Check+Claims+with+Google+Gemini+AI+%F0%9F%A7%A0;Synthesize+Voice+Briefings+with+ElevenLabs+%F0%9F%8E%99%EF%B8%8F;Anchor+SHA-256+Proofs+on+Solana+Devnet+%E2%9B%93%EF%B8%8F" alt="Typing SVG" />
  </a>

  <br />

  <!-- Tech Stack Badges -->
  <p>
    <img src="https://img.shields.io/badge/Solana-Devnet-9945FF?style=for-the-badge&logo=solana&logoColor=white" alt="Solana Devnet" />
    <img src="https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 14" />
    <img src="https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Gemini_AI-Fact_Check-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini AI" />
    <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  </p>
</div>

---

## Live Demo Preview

> **Tip:** Once you record your 15-second demo GIF (using ScreenToGif or Kap), save it as `public/demo.gif` and push it to automatically display your live app preview right here!

<div align="center">
  <img src="./public/demo.gif" alt="VouchCast Live Demo Preview" width="85%" />
</div>

---

## How It Works (Architecture Flow)

```mermaid
flowchart LR
    A[🌐 Source URL + Claim] -->|POST /api/verify| B[🔥 Firecrawl Scrape]
    B -->|8,000 chars| C[🧠 Gemini AI Audit]
    C -->|Verdict + Confidence| D[🎙️ ElevenLabs TTS]
    D -->|MP3 Audio| E[🔐 SHA-256 Hash]
    E -->|0.01 SOL + SPL Memo| F[(⛓️ Solana Devnet)]
    F -->|Tx Signature| G[(🗄️ Supabase Feed)]
