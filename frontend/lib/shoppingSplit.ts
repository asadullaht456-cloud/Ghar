export type ShoppingSplitMethod =
  | 'Equal'
  | 'Custom'
  | 'Percentage'
  | 'ItemBased'
  | 'QuantityBased'
  | 'SelectedMembers';

export interface SplitItemDraft {
  id: string;
  price: number;
  beneficiaryUserIds: string[];
}

export interface SplitMemberDraft {
  userId: string;
  fullName: string;
  selected: boolean;
  customAmount: number;
  percentage: number;
  quantityWeight: number;
}

export interface ComputedSplitShare {
  userId: string;
  amount: number;
  percentage?: number;
  quantityWeight?: number;
}

export interface SplitCalculationResult {
  valid: boolean;
  error?: string;
  shares: ComputedSplitShare[];
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

function allocateByWeights(
  totalCents: number,
  weights: { userId: string; weight: number }[]
): Record<string, number> {
  const totalWeight = weights.reduce((acc, w) => acc + w.weight, 0);
  if (totalWeight <= 0) return {};

  let allocated = 0;
  const rows = weights.map((item) => {
    const exact = (totalCents * item.weight) / totalWeight;
    const floored = Math.floor(exact);
    allocated += floored;
    return {
      userId: item.userId,
      floored,
      remainder: exact - floored,
    };
  });

  const leftover = totalCents - allocated;
  const sorted = [...rows].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.userId.localeCompare(b.userId);
  });

  const map: Record<string, number> = {};
  for (const row of rows) {
    map[row.userId] = row.floored;
  }

  for (let i = 0; i < leftover; i++) {
    const target = sorted[i % sorted.length];
    map[target.userId] += 1;
  }

  return map;
}

export function computeShoppingSplit(
  method: ShoppingSplitMethod,
  finalTotal: number,
  items: SplitItemDraft[],
  members: SplitMemberDraft[]
): SplitCalculationResult {
  const roundedTotal = fromCents(toCents(finalTotal));
  if (roundedTotal <= 0) {
    return {
      valid: false,
      error: 'Final total must be greater than zero.',
      shares: [],
    };
  }

  const totalCents = toCents(roundedTotal);
  if (members.length === 0) {
    return {
      valid: false,
      error: 'No group members available to split with.',
      shares: [],
    };
  }

  if (method === 'Equal') {
    const sortedIds = [...members]
      .map((m) => m.userId)
      .sort((a, b) => a.localeCompare(b));
    const map = allocateByWeights(
      totalCents,
      sortedIds.map((userId) => ({ userId, weight: 1 }))
    );
    return {
      valid: true,
      shares: sortedIds.map((userId) => ({
        userId,
        amount: fromCents(map[userId] ?? 0),
      })),
    };
  }

  if (method === 'SelectedMembers') {
    const selectedIds = members
      .filter((m) => m.selected)
      .map((m) => m.userId)
      .sort((a, b) => a.localeCompare(b));

    if (selectedIds.length === 0) {
      return {
        valid: false,
        error: 'Select at least one member to split this checkout.',
        shares: [],
      };
    }

    const map = allocateByWeights(
      totalCents,
      selectedIds.map((userId) => ({ userId, weight: 1 }))
    );
    return {
      valid: true,
      shares: selectedIds.map((userId) => ({
        userId,
        amount: fromCents(map[userId] ?? 0),
      })),
    };
  }

  if (method === 'Custom') {
    let sumCents = 0;
    const shares: ComputedSplitShare[] = [];

    for (const member of members) {
      const amt = fromCents(toCents(Math.max(0, member.customAmount || 0)));
      if (member.customAmount < 0) {
        return {
          valid: false,
          error: 'Custom amounts cannot be negative.',
          shares: [],
        };
      }
      sumCents += toCents(amt);
      if (amt > 0) {
        shares.push({ userId: member.userId, amount: amt });
      }
    }

    if (sumCents !== totalCents) {
      const diff = fromCents(totalCents - sumCents);
      return {
        valid: false,
        error:
          diff > 0
            ? `Remaining to assign: ${diff.toFixed(2)}`
            : `Assigned amounts exceed total by ${Math.abs(diff).toFixed(2)}`,
        shares,
      };
    }

    return { valid: shares.length > 0, shares };
  }

  if (method === 'Percentage') {
    let sumPct = 0;
    const positiveWeights: { userId: string; weight: number }[] = [];
    const pctMap: Record<string, number> = {};

    for (const member of members) {
      const pct = Math.round((member.percentage || 0) * 10000) / 10000;
      if (pct < 0) {
        return {
          valid: false,
          error: 'Percentages cannot be negative.',
          shares: [],
        };
      }
      sumPct += pct;
      if (pct > 0) {
        positiveWeights.push({ userId: member.userId, weight: pct });
        pctMap[member.userId] = pct;
      }
    }

    if (Math.abs(sumPct - 100) > 0.01) {
      return {
        valid: false,
        error: `Percentages currently sum to ${sumPct.toFixed(1)}% (must equal 100%).`,
        shares: [],
      };
    }

    const map = allocateByWeights(totalCents, positiveWeights);
    const shares = positiveWeights
      .sort((a, b) => a.userId.localeCompare(b.userId))
      .map((w) => ({
        userId: w.userId,
        amount: fromCents(map[w.userId] ?? 0),
        percentage: pctMap[w.userId],
      }));

    return { valid: true, shares };
  }

  if (method === 'QuantityBased') {
    const weights: { userId: string; weight: number }[] = [];
    const qtyMap: Record<string, number> = {};

    for (const member of members) {
      const qty = Math.round((member.quantityWeight || 0) * 1000) / 1000;
      if (qty < 0) {
        return {
          valid: false,
          error: 'Quantities cannot be negative.',
          shares: [],
        };
      }
      if (qty > 0) {
        weights.push({ userId: member.userId, weight: qty });
        qtyMap[member.userId] = qty;
      }
    }

    if (weights.length === 0) {
      return {
        valid: false,
        error: 'Enter a quantity greater than 0 for at least one member.',
        shares: [],
      };
    }

    const map = allocateByWeights(totalCents, weights);
    const shares = weights
      .sort((a, b) => a.userId.localeCompare(b.userId))
      .map((w) => ({
        userId: w.userId,
        amount: fromCents(map[w.userId] ?? 0),
        quantityWeight: qtyMap[w.userId],
      }));

    return { valid: true, shares };
  }

  // ItemBased
  if (items.length === 0) {
    return {
      valid: false,
      error: 'At least one item is required for item-based splitting.',
      shares: [],
    };
  }

  const activeSet = new Set(members.map((m) => m.userId));
  const fallbackIds = members.map((m) => m.userId);
  const memberWeights: Record<string, number> = {};

  for (const item of items) {
    const beneficiaries = item.beneficiaryUserIds.filter((id) =>
      activeSet.has(id)
    );
    const targets = beneficiaries.length > 0 ? beneficiaries : fallbackIds;
    const perMember =
      item.price > 0
        ? item.price / targets.length
        : 0.0001 / targets.length;

    for (const uid of targets) {
      memberWeights[uid] = (memberWeights[uid] ?? 0) + perMember;
    }
  }

  const positive = Object.entries(memberWeights)
    .filter(([, w]) => w > 0)
    .map(([userId, weight]) => ({ userId, weight }));

  if (positive.length === 0) {
    return {
      valid: false,
      error: 'Assign at least one member to an item.',
      shares: [],
    };
  }

  const map = allocateByWeights(totalCents, positive);
  const shares = positive
    .sort((a, b) => a.userId.localeCompare(b.userId))
    .map((w) => ({
      userId: w.userId,
      amount: fromCents(map[w.userId] ?? 0),
    }));

  return { valid: true, shares };
}
