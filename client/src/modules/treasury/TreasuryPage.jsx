import React, { useEffect, useState } from 'react';
import { Wallet, ArrowDownLeft } from 'lucide-react';
import api from '../../api/axios';
import { ModulePlaceholderPage } from '../navigation/ModulePlaceholderPage';

export default function TreasuryPage() {
  const [feed, setFeed] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get('/conquest/treasury-feed')
      .then((res) => {
        if (active) setFeed(res.data?.data || null);
      })
      .catch(() => {
        if (active) setFeed(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const items = feed?.items || [];

  return (
    <div className="space-y-6">
      <ModulePlaceholderPage
        id="treasury"
        title="Treasury"
        eyebrow="Personal Finance · Beside Calendar"
        description="Private encrypted Naira tracking, non-judgmental spending insight, savings targets, and Telegram /finance chat."
        icon={Wallet}
        phaseBadge="Phase 4 Target"
        highlights={[
          'Field-level encryption at rest for amounts and personal notes',
          'Quick-add entries + Telegram /finance bot & bank alert parser',
          'Category and recipient breakdowns (Myself, Girlfriend, Responsibilities)',
          'Daily spending badge layer on the Calendar + export & delete controls',
        ]}
        note="Positioned immediately beside Calendar in the navbar. Full encrypted ledgers and Telegram /finance chat arrive in Phase 4."
      />

      {/* Live Conquest -> Treasury Income Queue (Category: Meta Ads) */}
      <section
        data-testid="treasury-meta-ads-income-queue"
        className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-sm)] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowDownLeft className="w-4 h-4 text-[var(--success)] shrink-0" />
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Incoming Income Queue · Meta Ads
            </h2>
          </div>
          <span className="font-mono text-sm font-bold tabular-nums text-[var(--success)]">
            ₦{Math.round(feed?.totalNaira || 0).toLocaleString('en-US')}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No Meta Ads payments logged yet. Deposits and balances marked paid in Conquest land here
            automatically under income category &quot;Meta Ads&quot;.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">{item.client}</span>
                  <span className="text-[var(--text-muted)]">
                    {' '}
                    · {item.category} ({item.paymentKind})
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <span className="font-bold text-[var(--success)]">
                    +₦{Math.round(item.nairaAmount || 0).toLocaleString('en-US')}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] capitalize">
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
