import { planById, type PlanId } from '../data/plans';

/** 依時段數換算最便宜的計價方式：滿 3 個時段時，單日租用比時租划算。 */
export function quoteSlots(count: number): { plan: PlanId; price: number; saved: number } {
  const bySlot = count * planById('trial').price;
  const byDay = planById('day').price;
  return bySlot > byDay
    ? { plan: 'day', price: byDay, saved: bySlot - byDay }
    : { plan: 'trial', price: bySlot, saved: 0 };
}

/** 一個月的場地費，取三種方案中最低的。 */
export function quoteMonth(days: number, slotsPerDay: number): { plan: PlanId; price: number } {
  const options: { plan: PlanId; price: number }[] = [
    { plan: 'trial', price: days * slotsPerDay * planById('trial').price },
    { plan: 'day', price: days * planById('day').price },
    { plan: 'month', price: planById('month').price },
  ];
  return options.reduce((best, o) => (o.price < best.price ? o : best));
}
