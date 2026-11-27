'use client';

import React, { useState } from 'react';
import { VerifyForm } from './VerifyForm';
import { VerifiedFeed } from './VerifiedFeed';

export function VouchCastDashboard() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-10">
      <VerifyForm onAnchored={() => setRefreshTrigger((prev) => prev + 1)} />
      <VerifiedFeed refreshTrigger={refreshTrigger} />
    </main>
  );
}
