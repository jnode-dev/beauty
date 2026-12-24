import { quoteMonth } from './quote';

export interface CalculatorInput {
  days: number;
  slotsPerDay: number;
  guestsPerDay: number;
  ticket: number;
  materialRate: number;
  rent: number;
  utilities: number;
  renovation: number;
  months: number;
}

export interface Scenario {
  material: number;
  venue: number;
  kept: number;
  /** 占營收百分比，畫長條用；成本超過營收時依比例壓在 100% 內 */
  share: { material: number; venue: number; kept: number };
}

/** 企劃書沒有自行開店的成本，rent 以下四項是可調整的假設值。 */
export const defaults: CalculatorInput = {
  days: 14,
  slotsPerDay: 2,
  guestsPerDay: 3,
  ticket: 1200,
  materialRate: 10,
  rent: 22000,
  utilities: 5000,
  renovation: 300000,
  months: 36,
};

function scenario(revenue: number, material: number, venue: number): Scenario {
  const kept = revenue - material - venue;
  const total = Math.max(revenue, material + venue, 1);
  return {
    material,
    venue,
    kept,
    share: {
      material: (material / total) * 100,
      venue: (venue / total) * 100,
      kept: (Math.max(kept, 0) / total) * 100,
    },
  };
}

export function compare(input: CalculatorInput) {
  const revenue = input.days * input.guestsPerDay * input.ticket;
  const material = revenue * (input.materialRate / 100);
  const { plan, price } = quoteMonth(input.days, input.slotsPerDay);
  const hub = scenario(revenue, material, price);
  const shop = scenario(
    revenue,
    material,
    input.rent + input.utilities + input.renovation / input.months,
  );
  return { revenue, plan, hub, shop, difference: hub.kept - shop.kept };
}
