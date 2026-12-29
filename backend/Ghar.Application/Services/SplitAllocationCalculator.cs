using Ghar.Domain.Enums;

namespace Ghar.Application.Services;

public record SplitItemInput(
    decimal Price,
    IReadOnlyList<Guid> BeneficiaryUserIds);

public record SplitMemberInput(
    Guid UserId,
    decimal? Amount,
    decimal? Percentage,
    decimal? QuantityWeight);

public record ComputedSplitAllocation(
    Guid UserId,
    decimal Amount,
    decimal? Percentage,
    decimal? QuantityWeight);

public static class SplitAllocationCalculator
{
    public static IReadOnlyList<ComputedSplitAllocation> Compute(
        SplitMethod method,
        decimal finalTotal,
        decimal itemsSubtotal,
        IReadOnlyCollection<Guid> activeMemberIds,
        IReadOnlyList<SplitItemInput> items,
        IReadOnlyList<SplitMemberInput> memberInputs)
    {
        if (finalTotal <= 0m)
            throw new ArgumentException("Checkout final total must be greater than zero.");

        if (activeMemberIds.Count == 0)
            throw new ArgumentException("Group has no active members to split with.");

        var activeSet = activeMemberIds.ToHashSet();
        var totalCents = ToCents(finalTotal);

        return method switch
        {
            SplitMethod.Equal => ComputeEqual(
                totalCents,
                activeMemberIds.Distinct().OrderBy(id => id.ToString("D"), StringComparer.Ordinal).ToList()),

            SplitMethod.SelectedMembers => ComputeSelectedMembers(
                totalCents,
                activeSet,
                memberInputs),

            SplitMethod.Custom => ComputeCustom(
                finalTotal,
                totalCents,
                activeSet,
                memberInputs),

            SplitMethod.Percentage => ComputePercentage(
                totalCents,
                activeSet,
                memberInputs),

            SplitMethod.QuantityBased => ComputeQuantityBased(
                totalCents,
                activeSet,
                memberInputs),

            SplitMethod.ItemBased => ComputeItemBased(
                totalCents,
                itemsSubtotal,
                activeSet,
                activeMemberIds.ToList(),
                items),

            _ => throw new ArgumentOutOfRangeException(nameof(method), "Unsupported split method.")
        };
    }

    private static IReadOnlyList<ComputedSplitAllocation> ComputeEqual(
        long totalCents,
        IReadOnlyList<Guid> memberIds)
    {
        if (memberIds.Count == 0)
            throw new ArgumentException("Select at least one member to split with.");

        var weights = memberIds.Select(id => (UserId: id, Weight: 1m)).ToList();
        var centsMap = AllocateByWeights(totalCents, weights);
        return memberIds
            .Select(id => new ComputedSplitAllocation(
                id,
                FromCents(centsMap[id]),
                null,
                null))
            .ToList();
    }

    private static IReadOnlyList<ComputedSplitAllocation> ComputeSelectedMembers(
        long totalCents,
        HashSet<Guid> activeSet,
        IReadOnlyList<SplitMemberInput> memberInputs)
    {
        var selected = memberInputs
            .Select(x => x.UserId)
            .Distinct()
            .Where(activeSet.Contains)
            .OrderBy(id => id.ToString("D"), StringComparer.Ordinal)
            .ToList();

        if (selected.Count == 0)
            throw new ArgumentException("Select at least one active member for Selected Members split.");

        return ComputeEqual(totalCents, selected);
    }

    private static IReadOnlyList<ComputedSplitAllocation> ComputeCustom(
        decimal finalTotal,
        long totalCents,
        HashSet<Guid> activeSet,
        IReadOnlyList<SplitMemberInput> memberInputs)
    {
        var distinct = DeduplicateMembers(memberInputs, activeSet);
        if (distinct.Count == 0)
            throw new ArgumentException("Provide custom split amounts for at least one member.");

        long sumCents = 0;
        var results = new List<ComputedSplitAllocation>(distinct.Count);

        foreach (var entry in distinct)
        {
            var amount = Math.Round(entry.Amount ?? 0m, 2, MidpointRounding.AwayFromZero);
            if (amount < 0m)
                throw new ArgumentException("Custom split amounts cannot be negative.");

            sumCents += ToCents(amount);
            if (amount > 0m)
            {
                results.Add(new ComputedSplitAllocation(entry.UserId, amount, null, null));
            }
        }

        if (sumCents != totalCents)
        {
            throw new ArgumentException(
                $"Custom split amounts ({FromCents(sumCents):0.00}) must equal the final total ({finalTotal:0.00}).");
        }

        if (results.Count == 0)
            throw new ArgumentException("At least one member must have a positive share.");

        return results;
    }

    private static IReadOnlyList<ComputedSplitAllocation> ComputePercentage(
        long totalCents,
        HashSet<Guid> activeSet,
        IReadOnlyList<SplitMemberInput> memberInputs)
    {
        var distinct = DeduplicateMembers(memberInputs, activeSet);
        if (distinct.Count == 0)
            throw new ArgumentException("Provide percentages for at least one member.");

        decimal sumPct = 0m;
        var positiveWeights = new List<(Guid UserId, decimal Weight)>();
        var pctMap = new Dictionary<Guid, decimal>();

        foreach (var entry in distinct)
        {
            var pct = Math.Round(entry.Percentage ?? 0m, 4, MidpointRounding.AwayFromZero);
            if (pct < 0m)
                throw new ArgumentException("Percentages cannot be negative.");

            sumPct += pct;
            if (pct > 0m)
            {
                positiveWeights.Add((entry.UserId, pct));
                pctMap[entry.UserId] = pct;
            }
        }

        if (Math.Abs(sumPct - 100m) > 0.01m)
        {
            throw new ArgumentException(
                $"Split percentages must total 100% (currently {sumPct:0.##}%).");
        }

        if (positiveWeights.Count == 0)
            throw new ArgumentException("At least one member must have a percentage greater than 0%.");

        var centsMap = AllocateByWeights(totalCents, positiveWeights);
        return positiveWeights
            .OrderBy(x => x.UserId.ToString("D"), StringComparer.Ordinal)
            .Select(x => new ComputedSplitAllocation(
                x.UserId,
                FromCents(centsMap[x.UserId]),
                pctMap[x.UserId],
                null))
            .ToList();
    }

    private static IReadOnlyList<ComputedSplitAllocation> ComputeQuantityBased(
        long totalCents,
        HashSet<Guid> activeSet,
        IReadOnlyList<SplitMemberInput> memberInputs)
    {
        var distinct = DeduplicateMembers(memberInputs, activeSet);
        var weights = new List<(Guid UserId, decimal Weight)>();
        var qtyMap = new Dictionary<Guid, decimal>();

        foreach (var entry in distinct)
        {
            var qty = Math.Round(entry.QuantityWeight ?? 0m, 3, MidpointRounding.AwayFromZero);
            if (qty < 0m)
                throw new ArgumentException("Member quantities cannot be negative.");

            if (qty > 0m)
            {
                weights.Add((entry.UserId, qty));
                qtyMap[entry.UserId] = qty;
            }
        }

        if (weights.Count == 0)
            throw new ArgumentException("Enter a quantity greater than 0 for at least one member.");

        var centsMap = AllocateByWeights(totalCents, weights);
        return weights
            .OrderBy(x => x.UserId.ToString("D"), StringComparer.Ordinal)
            .Select(x => new ComputedSplitAllocation(
                x.UserId,
                FromCents(centsMap[x.UserId]),
                null,
                qtyMap[x.UserId]))
            .ToList();
    }

    private static IReadOnlyList<ComputedSplitAllocation> ComputeItemBased(
        long totalCents,
        decimal itemsSubtotal,
        HashSet<Guid> activeSet,
        IReadOnlyList<Guid> fallbackMembers,
        IReadOnlyList<SplitItemInput> items)
    {
        if (items.Count == 0)
            throw new ArgumentException("At least one item is required for item-based splitting.");

        var memberWeights = new Dictionary<Guid, decimal>();

        foreach (var item in items)
        {
            if (item.Price < 0m)
                throw new ArgumentException("Item prices cannot be negative.");

            var beneficiaries = item.BeneficiaryUserIds
                .Where(activeSet.Contains)
                .Distinct()
                .ToList();

            if (beneficiaries.Count == 0)
                beneficiaries = fallbackMembers.Distinct().ToList();

            if (beneficiaries.Count == 0)
                throw new ArgumentException("Each item needs at least one beneficiary.");

            // If item price is 0, give minimal tie-break participation weight so extras/tax can still split fairly.
            var perMemberShare = item.Price > 0m
                ? item.Price / beneficiaries.Count
                : 0.0001m / beneficiaries.Count;

            foreach (var uid in beneficiaries)
            {
                memberWeights[uid] = memberWeights.GetValueOrDefault(uid) + perMemberShare;
            }
        }

        var positiveWeights = memberWeights
            .Where(kv => kv.Value > 0m)
            .Select(kv => (UserId: kv.Key, Weight: kv.Value))
            .ToList();

        if (positiveWeights.Count == 0 || itemsSubtotal < 0m)
        {
            return ComputeEqual(
                totalCents,
                fallbackMembers.Distinct().OrderBy(id => id.ToString("D"), StringComparer.Ordinal).ToList());
        }

        var centsMap = AllocateByWeights(totalCents, positiveWeights);
        return positiveWeights
            .OrderBy(x => x.UserId.ToString("D"), StringComparer.Ordinal)
            .Select(x => new ComputedSplitAllocation(
                x.UserId,
                FromCents(centsMap[x.UserId]),
                null,
                null))
            .ToList();
    }

    private static List<SplitMemberInput> DeduplicateMembers(
        IReadOnlyList<SplitMemberInput> inputs,
        HashSet<Guid> activeSet)
    {
        var seen = new HashSet<Guid>();
        var list = new List<SplitMemberInput>();

        foreach (var input in inputs)
        {
            if (!activeSet.Contains(input.UserId))
                throw new ArgumentException("Split includes a user who is not an active member of this group.");

            if (seen.Add(input.UserId))
                list.Add(input);
        }

        return list;
    }

    private static Dictionary<Guid, long> AllocateByWeights(
        long totalCents,
        IReadOnlyList<(Guid UserId, decimal Weight)> weights)
    {
        var sumWeights = weights.Sum(x => x.Weight);
        if (sumWeights <= 0m)
            throw new ArgumentException("Total split weight must be greater than zero.");

        var rows = new List<(Guid UserId, long FloorCents, decimal Remainder)>(weights.Count);
        long allocated = 0;

        foreach (var (userId, weight) in weights)
        {
            var exactCents = totalCents * weight / sumWeights;
            var floored = (long)Math.Floor(exactCents);
            var remainder = exactCents - floored;
            allocated += floored;
            rows.Add((userId, floored, remainder));
        }

        var leftover = totalCents - allocated;
        var orderedForRemainder = rows
            .OrderByDescending(r => r.Remainder)
            .ThenBy(r => r.UserId.ToString("D"), StringComparer.Ordinal)
            .ToList();

        var result = rows.ToDictionary(r => r.UserId, r => r.FloorCents);
        for (var i = 0; i < leftover; i++)
        {
            var target = orderedForRemainder[i % orderedForRemainder.Count];
            result[target.UserId] += 1;
        }

        return result;
    }

    private static long ToCents(decimal amount) =>
        (long)Math.Round(amount * 100m, 0, MidpointRounding.AwayFromZero);

    private static decimal FromCents(long cents) =>
        Math.Round(cents / 100m, 2, MidpointRounding.AwayFromZero);
}
