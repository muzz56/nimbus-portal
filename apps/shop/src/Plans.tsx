import { useMutation } from '@apollo/client/react';
import type { ReactRemoteProps } from '@nimbus/contracts';
import { Amount, Badge, Button, Dialog, Notice, formatDate, formatMoney } from '@nimbus/ui';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { CHANGE_PLAN, type Line, type Plan } from './queries';

type Timing = 'NOW' | 'NEXT_CYCLE';

export function Plans({ plans, line, props }: { plans: Plan[]; line: Line | null; props: ReactRemoteProps }) {
  const [target, setTarget] = useState<Plan | null>(null);
  const [timing, setTiming] = useState<Timing>('NOW');
  const [changePlan, { loading, error, reset }] = useMutation<{ changePlan: { id: string; plan: { id: string; name: string }; pendingPlan: { id: string; name: string } | null } }>(CHANGE_PLAN, {
    refetchQueries: ['ShopCatalog', 'AccountOverview', 'PaymentsOverview'],
  });
  const close = () => {
    setTarget(null);
    reset();
  };

  const confirm = async () => {
    if (!target || !line) return;
    const res = await changePlan({ variables: { input: { planId: target.id, subscriptionId: line.id, timing } } }).catch(() => null);
    if (!res?.data) return;
    // Account listens for this and refreshes its plan banner and usage rings. Shop never imports Account.
    props.bus.emit('plan:changed', { planId: target.id, planName: target.name, timing });
    props.bus.emit('toast', { message: timing === 'NOW' ? `You’re now on ${target.name}.` : `${target.name} starts on ${formatDate(line.cycleEnd)}.`, tone: 'success' });
    close();
  };

  const visible = plans.filter((p) => !p.isTrial);

  return (
    <>
      {!line && <Notice tone="info" title="Plans apply to an active line">Activate a line first, then pick a plan here.</Notice>}
      {line?.pendingPlan && (
        <Notice tone="info" title={`Switching to ${line.pendingPlan.name} on ${formatDate(line.cycleEnd)}`}>
          Pick {line.plan.name} again to cancel the switch.
        </Notice>
      )}
      <ul className="shop-plans" aria-label="Plans">
        {visible.map((p) => {
          const current = p.id === line?.plan.id;
          const pending = p.id === line?.pendingPlan?.id;
          const cancelsPending = current && !!line?.pendingPlan;
          return (
            <li key={p.id} className={`shop-plan${current ? ' is-current' : ''}`}>
              <div className="shop-plan__top">
                <h3>{p.name}</h3>
                {current ? <Badge tone="accent">Your plan</Badge> : pending ? <Badge tone="info">Next cycle</Badge> : p.popular ? <Badge tone="neutral">Most popular</Badge> : null}
              </div>
              <p className="shop-plan__tagline">{p.tagline}</p>
              <p className="shop-plan__price">
                <Amount cents={p.price.cents} size="lg" />
                <span>/mo</span>
              </p>
              <ul className="shop-plan__features">
                {p.perks.map((f) => (
                  <li key={f}>
                    <Check size={16} strokeWidth={2} aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                block
                variant={current && !cancelsPending ? 'ghost' : 'secondary'}
                disabled={!line || pending || (current && !cancelsPending)}
                onClick={() => {
                  setTiming(cancelsPending ? 'NEXT_CYCLE' : 'NOW');
                  setTarget(p);
                }}
              >
                {cancelsPending ? `Stay on ${p.name}` : current ? 'Current plan' : pending ? 'Switch scheduled' : `Switch to ${p.name}`}
              </Button>
            </li>
          );
        })}
      </ul>
      <Dialog
        open={target !== null}
        onClose={close}
        title={target ? (target.id === line?.plan.id ? `Stay on ${target.name}?` : `Switch to ${target.name}?`) : ''}
        description={target ? `New monthly price: ${formatMoney(target.price.cents)}.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button loading={loading} onClick={confirm}>
              Confirm
            </Button>
          </>
        }
      >
        {target && line && target.id !== line.plan.id && (
          <fieldset className="shop-paywith">
            <legend>When should it start?</legend>
            <label className="shop-radio">
              <input type="radio" name="shop-timing" checked={timing === 'NOW'} onChange={() => setTiming('NOW')} />
              <span>
                <strong>Right away</strong> <span className="shop-muted shop-small">Usage this month carries over.</span>
              </span>
            </label>
            <label className="shop-radio">
              <input type="radio" name="shop-timing" checked={timing === 'NEXT_CYCLE'} onChange={() => setTiming('NEXT_CYCLE')} />
              <span>
                <strong>Next bill, {formatDate(line.cycleEnd)}</strong> <span className="shop-muted shop-small">Keep {line.plan.name} until then.</span>
              </span>
            </label>
          </fieldset>
        )}
        {target && line && target.id === line.plan.id && <p>Your scheduled switch to {line.pendingPlan?.name} will be cancelled.</p>}
        {error && <Notice tone="bad" title="Couldn’t change your plan">{error.message}</Notice>}
      </Dialog>
    </>
  );
}
