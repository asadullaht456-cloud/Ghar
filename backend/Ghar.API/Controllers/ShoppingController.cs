using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using Ghar.API.Services;
using Ghar.Application.Services;
using Ghar.Domain.Entities;
using Ghar.Domain.Enums;
using Ghar.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Ghar.API.Controllers;

[ApiController]
[Route("api/groups/{groupId:guid}/shopping")]
[Authorize]
public class ShoppingController : ControllerBase
{
    private readonly GharDbContext _db;
    private readonly INotificationDispatcher _notifications;

    public ShoppingController(
        GharDbContext db,
        INotificationDispatcher notifications)
    {
        _db = db;
        _notifications = notifications;
    }

    // GET: api/groups/{groupId}/shopping/lists?status=Active|Completed|Archived|All
    [HttpGet("lists")]
    public async Task<IActionResult> GetLists(
        Guid groupId,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: false, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        ShoppingListStatus? filterStatus = null;
        if (!string.IsNullOrWhiteSpace(status) &&
            !string.Equals(status, "All", StringComparison.OrdinalIgnoreCase))
        {
            if (!Enum.TryParse<ShoppingListStatus>(status, ignoreCase: true, out var parsed))
                return BadRequest("Invalid shopping list status filter.");
            filterStatus = parsed;
        }

        var query = _db.ShoppingLists
            .Where(x => x.GroupId == groupId && x.IsActive);

        if (filterStatus.HasValue)
            query = query.Where(x => x.Status == filterStatus.Value);

        var lists = await query
            .OrderByDescending(x => x.UpdatedAt)
            .ToListAsync(cancellationToken);

        var listIds = lists.Select(x => x.Id).ToList();
        var userIds = lists
            .SelectMany(x => new[] { x.CreatedByUserId, x.AssignedShopperUserId ?? Guid.Empty })
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToList();

        var users = await _db.Users
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName, cancellationToken);

        var itemStats = await _db.ShoppingItems
            .Where(i => listIds.Contains(i.ShoppingListId))
            .GroupBy(i => i.ShoppingListId)
            .Select(g => new
            {
                ListId = g.Key,
                TotalCount = g.Count(),
                NeededCount = g.Count(i => i.Status == ShoppingItemStatus.Needed),
                PurchasedCount = g.Count(i =>
                    i.Status == ShoppingItemStatus.Purchased ||
                    i.Status == ShoppingItemStatus.PartiallyPurchased),
                PartialCount = g.Count(i => i.Status == ShoppingItemStatus.PartiallyPurchased),
                UnavailableCount = g.Count(i => i.Status == ShoppingItemStatus.Unavailable),
                NotNeededCount = g.Count(i => i.Status == ShoppingItemStatus.NotNeeded),
                EstimatedTotal = g.Where(i => i.Status != ShoppingItemStatus.NotNeeded)
                    .Sum(i => i.EstimatedPrice ?? 0m),
                ActualTotal = g.Where(i =>
                        i.Status == ShoppingItemStatus.Purchased ||
                        i.Status == ShoppingItemStatus.PartiallyPurchased)
                    .Sum(i => i.ActualPrice ?? i.EstimatedPrice ?? 0m),
                PendingCheckoutCount = g.Count(i =>
                    (i.Status == ShoppingItemStatus.Purchased ||
                     i.Status == ShoppingItemStatus.PartiallyPurchased) &&
                    i.CheckoutId == null)
            })
            .ToDictionaryAsync(x => x.ListId, cancellationToken);

        var payload = lists.Select(list =>
        {
            itemStats.TryGetValue(list.Id, out var stats);
            var total = stats?.TotalCount ?? 0;
            var needed = stats?.NeededCount ?? 0;
            var purchased = stats?.PurchasedCount ?? 0;
            var unavailable = stats?.UnavailableCount ?? 0;
            var notNeeded = stats?.NotNeededCount ?? 0;
            var actionable = needed + purchased + unavailable;
            var progress = actionable == 0
                ? 0
                : (int)Math.Round(purchased * 100.0 / actionable, MidpointRounding.AwayFromZero);

            return new
            {
                list.Id,
                list.GroupId,
                list.Name,
                list.Description,
                Status = list.Status.ToString(),
                list.CreatedByUserId,
                CreatedByName = users.GetValueOrDefault(list.CreatedByUserId, "Member"),
                list.AssignedShopperUserId,
                AssignedShopperName = list.AssignedShopperUserId.HasValue
                    ? users.GetValueOrDefault(list.AssignedShopperUserId.Value)
                    : null,
                list.DueDate,
                list.CreatedAt,
                list.UpdatedAt,
                list.CompletedAt,
                list.LastActivityText,
                list.LastActivityAt,
                TotalItemsCount = total,
                ActionableItemsCount = actionable,
                NeededCount = needed,
                PurchasedCount = purchased,
                PartialCount = stats?.PartialCount ?? 0,
                UnavailableCount = unavailable,
                NotNeededCount = notNeeded,
                PendingCheckoutCount = stats?.PendingCheckoutCount ?? 0,
                EstimatedTotal = stats?.EstimatedTotal ?? 0m,
                ActualTotal = stats?.ActualTotal ?? 0m,
                ProgressPercent = progress
            };
        });

        return Ok(payload);
    }

    // GET: api/groups/{groupId}/shopping/frequent-items
    // Returns frequently purchased/added items in this group for quick reuse.
    [HttpGet("frequent-items")]
    public async Task<IActionResult> GetFrequentItems(
        Guid groupId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: false, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var items = await _db.ShoppingItems
            .Where(i => i.GroupId == groupId)
            .OrderByDescending(i => i.UpdatedAt)
            .Take(300)
            .ToListAsync(cancellationToken);

        var frequent = items
            .GroupBy(i => i.Name.Trim().ToLowerInvariant())
            .Select(g =>
            {
                var latest = g.OrderByDescending(x => x.UpdatedAt).First();
                return new
                {
                    Name = latest.Name,
                    Description = latest.Description,
                    DefaultQuantity = latest.Quantity,
                    Unit = latest.Unit,
                    EstimatedPrice = latest.ActualPrice ?? latest.EstimatedPrice,
                    Category = latest.Category,
                    Priority = latest.Priority.ToString(),
                    UsageCount = g.Count(),
                    LastUsedAt = latest.UpdatedAt
                };
            })
            .OrderByDescending(x => x.UsageCount)
            .ThenByDescending(x => x.LastUsedAt)
            .Take(24)
            .ToList();

        return Ok(frequent);
    }

    // POST: api/groups/{groupId}/shopping/lists
    [HttpPost("lists")]
    public async Task<IActionResult> CreateList(
        Guid groupId,
        [FromBody] CreateShoppingListRequest request,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
            return BadRequest("Shopping list name is required.");

        if (request.AssignedShopperUserId.HasValue)
        {
            var validShopper = await IsActiveGroupMemberAsync(
                groupId, request.AssignedShopperUserId.Value, cancellationToken);
            if (!validShopper)
                return BadRequest("Assigned shopper must be an active member of this group.");
        }

        var now = DateTime.UtcNow;
        var list = new ShoppingList
        {
            GroupId = groupId,
            Name = name,
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim(),
            CreatedByUserId = auth.User!.Id,
            AssignedShopperUserId = request.AssignedShopperUserId,
            DueDate = NormalizeUtcDate(request.DueDate),
            CreatedAt = now,
            UpdatedAt = now,
            LastActivityText = $"{auth.User.FullName} created this list",
            LastActivityAt = now
        };

        _db.ShoppingLists.Add(list);
        await _db.SaveChangesAsync(cancellationToken);

        await NotifyGroupShoppingAsync(
            groupId,
            auth.User.Id,
            list.Id,
            list.AssignedShopperUserId,
            NotificationType.ShoppingListCreated,
            $"New shopping list: {list.Name}",
            $"{auth.User.FullName} created \"{list.Name}\".",
            assignmentTitle: $"Shopping assigned: {list.Name}",
            assignmentBody: $"{auth.User.FullName} assigned you to shop for \"{list.Name}\".",
            cancellationToken: cancellationToken);

        await BroadcastShoppingSyncAsync(groupId, list.Id, "ListCreated", cancellationToken);

        return Ok(new
        {
            message = "Shopping list created.",
            list.Id,
            list.Name
        });
    }

    // GET: api/groups/{groupId}/shopping/lists/{listId}
    [HttpGet("lists/{listId:guid}")]
    public async Task<IActionResult> GetListDetails(
        Guid groupId,
        Guid listId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: false, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var items = await _db.ShoppingItems
            .Where(x => x.ShoppingListId == listId && x.GroupId == groupId)
            .ToListAsync(cancellationToken);

        var checkouts = await _db.ShoppingCheckouts
            .Where(c => c.ShoppingListId == listId && c.GroupId == groupId)
            .OrderByDescending(c => c.CheckedOutAt)
            .ToListAsync(cancellationToken);

        var userIds = new HashSet<Guid> { list.CreatedByUserId };
        if (list.AssignedShopperUserId.HasValue)
            userIds.Add(list.AssignedShopperUserId.Value);

        foreach (var item in items)
        {
            userIds.Add(item.AddedByUserId);
            if (item.AssignedShopperUserId.HasValue)
                userIds.Add(item.AssignedShopperUserId.Value);
            if (item.PurchasedByUserId.HasValue)
                userIds.Add(item.PurchasedByUserId.Value);
        }

        foreach (var checkout in checkouts)
        {
            userIds.Add(checkout.PaidByUserId);
            userIds.Add(checkout.CheckedOutByUserId);
        }

        var users = await _db.Users
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName, cancellationToken);

        var orderedItems = items
            .OrderBy(i => i.Status switch
            {
                ShoppingItemStatus.Needed => 0,
                ShoppingItemStatus.PartiallyPurchased => 1,
                ShoppingItemStatus.Purchased => 2,
                ShoppingItemStatus.Unavailable => 3,
                _ => 4
            })
            .ThenBy(i => i.Priority switch
            {
                ShoppingItemPriority.High => 0,
                ShoppingItemPriority.Normal => 1,
                _ => 2
            })
            .ThenByDescending(i => i.UpdatedAt)
            .Select(item => new
            {
                item.Id,
                item.ShoppingListId,
                item.Name,
                item.Description,
                item.PhotoUrl,
                item.Quantity,
                item.Unit,
                item.EstimatedPrice,
                item.ActualQuantity,
                item.ActualPrice,
                item.Category,
                Priority = item.Priority.ToString(),
                Status = item.Status.ToString(),
                item.IsUnplanned,
                item.AddedByUserId,
                AddedByName = users.GetValueOrDefault(item.AddedByUserId, "Member"),
                item.AssignedShopperUserId,
                AssignedShopperName = item.AssignedShopperUserId.HasValue
                    ? users.GetValueOrDefault(item.AssignedShopperUserId.Value)
                    : null,
                item.PurchasedByUserId,
                PurchasedByName = item.PurchasedByUserId.HasValue
                    ? users.GetValueOrDefault(item.PurchasedByUserId.Value)
                    : null,
                item.DueDate,
                item.Notes,
                item.CheckoutId,
                item.CreatedAt,
                item.UpdatedAt,
                item.PurchasedAt
            });

        var needed = items.Count(i => i.Status == ShoppingItemStatus.Needed);
        var purchased = items.Count(i =>
            i.Status == ShoppingItemStatus.Purchased ||
            i.Status == ShoppingItemStatus.PartiallyPurchased);
        var partial = items.Count(i => i.Status == ShoppingItemStatus.PartiallyPurchased);
        var unavailable = items.Count(i => i.Status == ShoppingItemStatus.Unavailable);
        var notNeeded = items.Count(i => i.Status == ShoppingItemStatus.NotNeeded);
        var actionable = needed + purchased + unavailable;
        var progress = actionable == 0
            ? 0
            : (int)Math.Round(purchased * 100.0 / actionable, MidpointRounding.AwayFromZero);

        return Ok(new
        {
            List = new
            {
                list.Id,
                list.GroupId,
                list.Name,
                list.Description,
                Status = list.Status.ToString(),
                list.CreatedByUserId,
                CreatedByName = users.GetValueOrDefault(list.CreatedByUserId, "Member"),
                list.AssignedShopperUserId,
                AssignedShopperName = list.AssignedShopperUserId.HasValue
                    ? users.GetValueOrDefault(list.AssignedShopperUserId.Value)
                    : null,
                list.DueDate,
                list.CreatedAt,
                list.UpdatedAt,
                list.CompletedAt,
                list.LastActivityText,
                list.LastActivityAt,
                TotalItemsCount = items.Count,
                ActionableItemsCount = actionable,
                NeededCount = needed,
                PurchasedCount = purchased,
                PartialCount = partial,
                UnavailableCount = unavailable,
                NotNeededCount = notNeeded,
                PendingCheckoutCount = items.Count(i =>
                    (i.Status == ShoppingItemStatus.Purchased ||
                     i.Status == ShoppingItemStatus.PartiallyPurchased) &&
                    i.CheckoutId == null),
                EstimatedTotal = items
                    .Where(i => i.Status != ShoppingItemStatus.NotNeeded)
                    .Sum(i => i.EstimatedPrice ?? 0m),
                ActualTotal = items
                    .Where(i =>
                        i.Status == ShoppingItemStatus.Purchased ||
                        i.Status == ShoppingItemStatus.PartiallyPurchased)
                    .Sum(i => i.ActualPrice ?? i.EstimatedPrice ?? 0m),
                ProgressPercent = progress
            },
            Items = orderedItems,
            Checkouts = checkouts.Select(c => new
            {
                c.Id,
                c.ExpenseId,
                c.PaidByUserId,
                PaidByName = users.GetValueOrDefault(c.PaidByUserId, "Member"),
                c.CheckedOutByUserId,
                CheckedOutByName = users.GetValueOrDefault(c.CheckedOutByUserId, "Member"),
                c.ItemsSubtotal,
                c.DeliveryCharge,
                c.TaxAmount,
                c.ExtraCharges,
                c.DiscountAmount,
                c.FinalTotal,
                SplitMethod = c.SplitMethod.ToString(),
                c.ReceiptPhotoUrl,
                c.Notes,
                c.CheckedOutAt
            })
        });
    }

    // GET: api/groups/{groupId}/shopping/checkouts/{checkoutId}
    [HttpGet("checkouts/{checkoutId:guid}")]
    public async Task<IActionResult> GetCheckoutDetails(
        Guid groupId,
        Guid checkoutId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: false, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var checkout = await _db.ShoppingCheckouts.FirstOrDefaultAsync(
            c => c.Id == checkoutId && c.GroupId == groupId,
            cancellationToken);

        if (checkout == null)
            return NotFound("Checkout record not found.");

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            l => l.Id == checkout.ShoppingListId,
            cancellationToken);

        var group = await _db.Groups.FirstOrDefaultAsync(
            g => g.Id == groupId,
            cancellationToken);

        var items = await _db.ShoppingCheckoutItems
            .Where(i => i.ShoppingCheckoutId == checkoutId)
            .ToListAsync(cancellationToken);

        var splits = await _db.ExpenseSplits
            .Where(s => s.ExpenseId == checkout.ExpenseId)
            .ToListAsync(cancellationToken);

        var userIds = new HashSet<Guid> { checkout.PaidByUserId, checkout.CheckedOutByUserId };
        foreach (var s in splits)
            userIds.Add(s.UserId);

        var users = await _db.Users
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.FullName, cancellationToken);

        return Ok(new
        {
            checkout.Id,
            checkout.ShoppingListId,
            ListName = list?.Name ?? "Shopping List",
            checkout.ExpenseId,
            Currency = group?.Currency ?? "PKR",
            checkout.PaidByUserId,
            PaidByName = users.GetValueOrDefault(checkout.PaidByUserId, "Member"),
            checkout.CheckedOutByUserId,
            CheckedOutByName = users.GetValueOrDefault(checkout.CheckedOutByUserId, "Member"),
            checkout.ItemsSubtotal,
            checkout.DeliveryCharge,
            checkout.TaxAmount,
            checkout.ExtraCharges,
            checkout.DiscountAmount,
            checkout.FinalTotal,
            SplitMethod = checkout.SplitMethod.ToString(),
            checkout.ReceiptPhotoUrl,
            checkout.Notes,
            checkout.CheckedOutAt,
            Items = items.Select(i => new
            {
                i.Id,
                i.ShoppingItemId,
                i.Name,
                i.Quantity,
                i.Unit,
                i.Price
            }),
            Splits = splits.Select(s => new
            {
                s.UserId,
                FullName = users.GetValueOrDefault(s.UserId, "Member"),
                s.Amount,
                s.Percentage,
                s.QuantityWeight
            })
        });
    }

    // PUT: api/groups/{groupId}/shopping/lists/{listId}
    [HttpPut("lists/{listId:guid}")]
    public async Task<IActionResult> UpdateList(
        Guid groupId,
        Guid listId,
        [FromBody] UpdateShoppingListRequest request,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
            return BadRequest("Shopping list name is required.");

        if (request.AssignedShopperUserId.HasValue)
        {
            var validShopper = await IsActiveGroupMemberAsync(
                groupId, request.AssignedShopperUserId.Value, cancellationToken);
            if (!validShopper)
                return BadRequest("Assigned shopper must be an active member of this group.");
        }

        var previousShopper = list.AssignedShopperUserId;
        var previousStatus = list.Status;

        list.Name = name;
        list.Description = string.IsNullOrWhiteSpace(request.Description)
            ? null
            : request.Description.Trim();
        list.AssignedShopperUserId = request.AssignedShopperUserId;
        list.DueDate = NormalizeUtcDate(request.DueDate);

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            if (!Enum.TryParse<ShoppingListStatus>(request.Status, ignoreCase: true, out var nextStatus))
                return BadRequest("Invalid shopping list status.");

            list.Status = nextStatus;
            list.CompletedAt = nextStatus == ShoppingListStatus.Completed
                ? list.CompletedAt ?? DateTime.UtcNow
                : null;
        }

        var now = DateTime.UtcNow;
        list.UpdatedAt = now;
        list.LastActivityText = list.Status == ShoppingListStatus.Completed && previousStatus != ShoppingListStatus.Completed
            ? $"{auth.User!.FullName} completed this list"
            : $"{auth.User!.FullName} updated list details";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);

        Guid? newlyAssignedShopper =
            list.AssignedShopperUserId.HasValue && list.AssignedShopperUserId != previousShopper
                ? list.AssignedShopperUserId
                : null;

        if (list.Status == ShoppingListStatus.Completed && previousStatus != ShoppingListStatus.Completed)
        {
            await NotifyGroupShoppingAsync(
                groupId,
                auth.User.Id,
                list.Id,
                newlyAssignedShopper,
                NotificationType.ShoppingCompleted,
                $"Shopping completed: {list.Name}",
                $"{auth.User.FullName} marked \"{list.Name}\" as completed.",
                cancellationToken: cancellationToken);
        }
        else if (newlyAssignedShopper.HasValue || list.Name != name)
        {
            await NotifyGroupShoppingAsync(
                groupId,
                auth.User.Id,
                list.Id,
                newlyAssignedShopper,
                NotificationType.ShoppingListUpdated,
                $"List updated: {list.Name}",
                $"{auth.User.FullName} updated \"{list.Name}\".",
                assignmentTitle: $"Shopping assigned: {list.Name}",
                assignmentBody: $"{auth.User.FullName} assigned you to shop for \"{list.Name}\".",
                cancellationToken: cancellationToken);
        }

        await BroadcastShoppingSyncAsync(groupId, list.Id, "ListUpdated", cancellationToken);

        return Ok(new { message = "Shopping list updated.", list.Id });
    }

    // POST: api/groups/{groupId}/shopping/lists/{listId}/duplicate
    [HttpPost("lists/{listId:guid}/duplicate")]
    public async Task<IActionResult> DuplicateList(
        Guid groupId,
        Guid listId,
        [FromBody] DuplicateShoppingListRequest? request,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var source = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (source == null)
            return NotFound("Shopping list not found.");

        var sourceItems = await _db.ShoppingItems
            .Where(x => x.ShoppingListId == listId && x.GroupId == groupId)
            .ToListAsync(cancellationToken);

        var now = DateTime.UtcNow;
        var customName = request?.Name?.Trim();
        var nextName = string.IsNullOrWhiteSpace(customName)
            ? $"{source.Name} (Copy)"
            : customName;
        if (nextName.Length > 120)
            nextName = nextName[..120];

        var copy = new ShoppingList
        {
            GroupId = groupId,
            Name = nextName,
            Description = source.Description,
            Status = ShoppingListStatus.Active,
            CreatedByUserId = auth.User!.Id,
            AssignedShopperUserId = source.AssignedShopperUserId,
            DueDate = source.DueDate,
            CreatedAt = now,
            UpdatedAt = now,
            LastActivityText = $"{auth.User.FullName} duplicated from {source.Name}",
            LastActivityAt = now
        };

        await using var transaction =
            await _db.Database.BeginTransactionAsync(cancellationToken);

        _db.ShoppingLists.Add(copy);

        foreach (var item in sourceItems)
        {
            _db.ShoppingItems.Add(new ShoppingItem
            {
                ShoppingListId = copy.Id,
                GroupId = groupId,
                Name = item.Name,
                Description = item.Description,
                PhotoUrl = item.PhotoUrl,
                Quantity = item.Quantity,
                Unit = item.Unit,
                EstimatedPrice = item.EstimatedPrice,
                Category = item.Category,
                Priority = item.Priority,
                Status = ShoppingItemStatus.Needed,
                IsUnplanned = false,
                AddedByUserId = auth.User.Id,
                AssignedShopperUserId = item.AssignedShopperUserId,
                DueDate = item.DueDate,
                Notes = item.Notes,
                CreatedAt = now,
                UpdatedAt = now
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        await BroadcastShoppingSyncAsync(groupId, copy.Id, "ListDuplicated", cancellationToken);

        return Ok(new
        {
            message = "Shopping list duplicated.",
            copy.Id,
            copy.Name
        });
    }

    // POST: api/groups/{groupId}/shopping/lists/{listId}/archive
    [HttpPost("lists/{listId:guid}/archive")]
    public async Task<IActionResult> ArchiveList(
        Guid groupId,
        Guid listId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var now = DateTime.UtcNow;
        list.Status = ShoppingListStatus.Archived;
        list.UpdatedAt = now;
        list.LastActivityText = $"{auth.User!.FullName} archived this list";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);
        await BroadcastShoppingSyncAsync(groupId, list.Id, "ListArchived", cancellationToken);

        return Ok(new { message = "Shopping list archived." });
    }

    // POST: api/groups/{groupId}/shopping/lists/{listId}/restore
    [HttpPost("lists/{listId:guid}/restore")]
    public async Task<IActionResult> RestoreList(
        Guid groupId,
        Guid listId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var now = DateTime.UtcNow;
        list.Status = ShoppingListStatus.Active;
        list.CompletedAt = null;
        list.UpdatedAt = now;
        list.LastActivityText = $"{auth.User!.FullName} reopened this list";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);
        await BroadcastShoppingSyncAsync(groupId, list.Id, "ListRestored", cancellationToken);

        return Ok(new { message = "Shopping list restored to Active." });
    }

    // DELETE: api/groups/{groupId}/shopping/lists/{listId}
    [HttpDelete("lists/{listId:guid}")]
    public async Task<IActionResult> DeleteList(
        Guid groupId,
        Guid listId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var isAdmin = auth.Membership!.Role == GroupRole.Owner ||
                      auth.Membership.Role == GroupRole.Admin;

        if (!isAdmin && list.CreatedByUserId != auth.User!.Id)
            return Forbid();

        list.IsActive = false;
        list.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        await BroadcastShoppingSyncAsync(groupId, list.Id, "ListDeleted", cancellationToken);

        return Ok(new { message = "Shopping list deleted." });
    }

    // POST: api/groups/{groupId}/shopping/lists/{listId}/items
    [HttpPost("lists/{listId:guid}/items")]
    public async Task<IActionResult> AddItem(
        Guid groupId,
        Guid listId,
        [FromBody] UpsertShoppingItemRequest request,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
            return BadRequest("Item name is required.");

        if (request.Quantity <= 0m)
            return BadRequest("Quantity must be greater than zero.");

        if (request.EstimatedPrice.HasValue && request.EstimatedPrice.Value < 0m)
            return BadRequest("Estimated price cannot be negative.");

        if (request.ActualPrice.HasValue && request.ActualPrice.Value < 0m)
            return BadRequest("Actual price cannot be negative.");

        if (request.AssignedShopperUserId.HasValue)
        {
            var validShopper = await IsActiveGroupMemberAsync(
                groupId, request.AssignedShopperUserId.Value, cancellationToken);
            if (!validShopper)
                return BadRequest("Assigned shopper must be an active member of this group.");
        }

        var priority = ShoppingItemPriority.Normal;
        if (!string.IsNullOrWhiteSpace(request.Priority) &&
            !Enum.TryParse(request.Priority, ignoreCase: true, out priority))
        {
            return BadRequest("Invalid item priority.");
        }

        var status = ShoppingItemStatus.Needed;
        if (!string.IsNullOrWhiteSpace(request.Status) &&
            !Enum.TryParse(request.Status, ignoreCase: true, out status))
        {
            return BadRequest("Invalid item status.");
        }

        var isCollected = status == ShoppingItemStatus.Purchased ||
                          status == ShoppingItemStatus.PartiallyPurchased;
        var now = DateTime.UtcNow;

        var item = new ShoppingItem
        {
            ShoppingListId = listId,
            GroupId = groupId,
            Name = name,
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim(),
            PhotoUrl = string.IsNullOrWhiteSpace(request.PhotoUrl)
                ? null
                : request.PhotoUrl.Trim(),
            Quantity = Math.Round(request.Quantity, 3, MidpointRounding.AwayFromZero),
            Unit = string.IsNullOrWhiteSpace(request.Unit)
                ? "pcs"
                : request.Unit.Trim(),
            EstimatedPrice = request.EstimatedPrice.HasValue
                ? Math.Round(request.EstimatedPrice.Value, 2, MidpointRounding.AwayFromZero)
                : null,
            ActualQuantity = request.ActualQuantity.HasValue
                ? Math.Round(request.ActualQuantity.Value, 3, MidpointRounding.AwayFromZero)
                : (isCollected ? Math.Round(request.Quantity, 3) : null),
            ActualPrice = request.ActualPrice.HasValue
                ? Math.Round(request.ActualPrice.Value, 2, MidpointRounding.AwayFromZero)
                : (isCollected ? request.EstimatedPrice : null),
            Category = string.IsNullOrWhiteSpace(request.Category)
                ? "Other"
                : request.Category.Trim(),
            Priority = priority,
            Status = status,
            IsUnplanned = request.IsUnplanned,
            AddedByUserId = auth.User!.Id,
            AssignedShopperUserId = request.AssignedShopperUserId,
            PurchasedByUserId = isCollected ? auth.User.Id : null,
            PurchasedAt = isCollected ? now : null,
            DueDate = NormalizeUtcDate(request.DueDate),
            Notes = string.IsNullOrWhiteSpace(request.Notes)
                ? null
                : request.Notes.Trim(),
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.ShoppingItems.Add(item);
        list.UpdatedAt = now;
        list.LastActivityText = request.IsUnplanned
            ? $"{auth.User.FullName} added unplanned {item.Name}"
            : $"{auth.User.FullName} added {item.Name}";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);

        await NotifyGroupShoppingAsync(
            groupId,
            auth.User.Id,
            list.Id,
            item.AssignedShopperUserId,
            NotificationType.ShoppingListUpdated,
            $"Item added to {list.Name}",
            $"{auth.User.FullName} added {item.Name} ({item.Quantity:0.##} {item.Unit}).",
            assignmentTitle: $"Item assigned: {item.Name}",
            assignmentBody: $"{auth.User.FullName} assigned you to buy {item.Name} in \"{list.Name}\".",
            cancellationToken: cancellationToken);

        await BroadcastShoppingSyncAsync(groupId, list.Id, "ItemAdded", cancellationToken);

        return Ok(new
        {
            message = "Shopping item added.",
            item.Id,
            item.Name,
            Status = item.Status.ToString()
        });
    }

    // PUT: api/groups/{groupId}/shopping/lists/{listId}/items/{itemId}
    [HttpPut("lists/{listId:guid}/items/{itemId:guid}")]
    public async Task<IActionResult> UpdateItem(
        Guid groupId,
        Guid listId,
        Guid itemId,
        [FromBody] UpdateShoppingItemRequest request,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var item = await _db.ShoppingItems.FirstOrDefaultAsync(
            x => x.Id == itemId && x.ShoppingListId == listId && x.GroupId == groupId,
            cancellationToken);

        if (item == null)
            return NotFound("Shopping item not found.");

        if (item.CheckoutId.HasValue)
            return Conflict("This item has already been checked out into an expense and cannot be modified.");

        var previousStatus = item.Status;
        var previousShopper = item.AssignedShopperUserId;

        if (request.Name != null)
        {
            var trimmedName = request.Name.Trim();
            if (string.IsNullOrWhiteSpace(trimmedName))
                return BadRequest("Item name cannot be empty.");
            item.Name = trimmedName;
        }

        if (request.Description != null)
        {
            item.Description = string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim();
        }

        if (request.ClearPhoto)
        {
            item.PhotoUrl = null;
        }
        else if (request.PhotoUrl != null)
        {
            item.PhotoUrl = string.IsNullOrWhiteSpace(request.PhotoUrl)
                ? null
                : request.PhotoUrl.Trim();
        }

        if (request.Quantity.HasValue)
        {
            if (request.Quantity.Value <= 0m)
                return BadRequest("Quantity must be greater than zero.");
            item.Quantity = Math.Round(request.Quantity.Value, 3, MidpointRounding.AwayFromZero);
        }

        if (request.Unit != null && !string.IsNullOrWhiteSpace(request.Unit))
            item.Unit = request.Unit.Trim();

        if (request.ClearEstimatedPrice)
            item.EstimatedPrice = null;
        else if (request.EstimatedPrice.HasValue)
        {
            if (request.EstimatedPrice.Value < 0m)
                return BadRequest("Estimated price cannot be negative.");
            item.EstimatedPrice = Math.Round(request.EstimatedPrice.Value, 2, MidpointRounding.AwayFromZero);
        }

        if (request.ActualQuantity.HasValue)
        {
            if (request.ActualQuantity.Value <= 0m)
                return BadRequest("Actual quantity must be greater than zero.");
            item.ActualQuantity = Math.Round(request.ActualQuantity.Value, 3, MidpointRounding.AwayFromZero);
        }

        if (request.ActualPrice.HasValue)
        {
            if (request.ActualPrice.Value < 0m)
                return BadRequest("Actual price cannot be negative.");
            item.ActualPrice = Math.Round(request.ActualPrice.Value, 2, MidpointRounding.AwayFromZero);
        }

        if (request.Category != null && !string.IsNullOrWhiteSpace(request.Category))
            item.Category = request.Category.Trim();

        if (!string.IsNullOrWhiteSpace(request.Priority))
        {
            if (!Enum.TryParse<ShoppingItemPriority>(request.Priority, ignoreCase: true, out var priority))
                return BadRequest("Invalid priority.");
            item.Priority = priority;
        }

        if (request.ClearAssignedShopper)
        {
            item.AssignedShopperUserId = null;
        }
        else if (request.AssignedShopperUserId.HasValue)
        {
            var validShopper = await IsActiveGroupMemberAsync(
                groupId, request.AssignedShopperUserId.Value, cancellationToken);
            if (!validShopper)
                return BadRequest("Assigned shopper must be an active member of this group.");
            item.AssignedShopperUserId = request.AssignedShopperUserId.Value;
        }

        if (request.ClearDueDate)
            item.DueDate = null;
        else if (request.DueDate.HasValue)
            item.DueDate = NormalizeUtcDate(request.DueDate);

        if (request.Notes != null)
        {
            item.Notes = string.IsNullOrWhiteSpace(request.Notes)
                ? null
                : request.Notes.Trim();
        }

        var now = DateTime.UtcNow;
        var activityVerb = "updated";

        if (!string.IsNullOrWhiteSpace(request.Status))
        {
            if (!Enum.TryParse<ShoppingItemStatus>(request.Status, ignoreCase: true, out var nextStatus))
                return BadRequest("Invalid item status.");

            if (item.Status != nextStatus)
            {
                item.Status = nextStatus;
                if (nextStatus == ShoppingItemStatus.Purchased ||
                    nextStatus == ShoppingItemStatus.PartiallyPurchased)
                {
                    item.PurchasedByUserId = auth.User!.Id;
                    item.PurchasedAt = now;
                    item.ActualQuantity ??= item.Quantity;
                    item.ActualPrice ??= item.EstimatedPrice ?? 0m;
                    activityVerb = nextStatus == ShoppingItemStatus.PartiallyPurchased
                        ? "partially purchased"
                        : "purchased";
                }
                else
                {
                    item.PurchasedByUserId = null;
                    item.PurchasedAt = null;
                    activityVerb = nextStatus == ShoppingItemStatus.Unavailable
                        ? "marked unavailable:"
                        : nextStatus == ShoppingItemStatus.NotNeeded
                            ? "marked not needed:"
                            : "re-added";
                }
            }
        }

        item.UpdatedAt = now;
        list.UpdatedAt = now;
        list.LastActivityText = $"{auth.User!.FullName} {activityVerb} {item.Name}";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);

        Guid? newShopper =
            item.AssignedShopperUserId.HasValue && item.AssignedShopperUserId != previousShopper
                ? item.AssignedShopperUserId
                : null;

        if (item.Status != previousStatus &&
            (item.Status == ShoppingItemStatus.Purchased ||
             item.Status == ShoppingItemStatus.PartiallyPurchased))
        {
            await NotifyGroupShoppingAsync(
                groupId,
                auth.User.Id,
                list.Id,
                newShopper,
                NotificationType.ShoppingItemPurchased,
                $"{item.Name} {activityVerb}",
                $"{auth.User.FullName} {activityVerb} {item.Name} in \"{list.Name}\".",
                cancellationToken: cancellationToken);
        }
        else if (newShopper.HasValue || item.Status != previousStatus)
        {
            await NotifyGroupShoppingAsync(
                groupId,
                auth.User.Id,
                list.Id,
                newShopper,
                NotificationType.ShoppingListUpdated,
                $"{list.Name} updated",
                $"{auth.User.FullName} {activityVerb} {item.Name}.",
                assignmentTitle: $"Item assigned: {item.Name}",
                assignmentBody: $"{auth.User.FullName} assigned you to buy {item.Name} in \"{list.Name}\".",
                cancellationToken: cancellationToken);
        }

        await BroadcastShoppingSyncAsync(groupId, list.Id, "ItemUpdated", cancellationToken);

        return Ok(new
        {
            message = "Shopping item updated.",
            item.Id,
            Status = item.Status.ToString()
        });
    }

    // DELETE: api/groups/{groupId}/shopping/lists/{listId}/items/{itemId}
    [HttpDelete("lists/{listId:guid}/items/{itemId:guid}")]
    public async Task<IActionResult> DeleteItem(
        Guid groupId,
        Guid listId,
        Guid itemId,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        var item = await _db.ShoppingItems.FirstOrDefaultAsync(
            x => x.Id == itemId && x.ShoppingListId == listId && x.GroupId == groupId,
            cancellationToken);

        if (item == null)
            return NotFound("Shopping item not found.");

        if (item.CheckoutId.HasValue)
            return Conflict("Checked-out items cannot be deleted.");

        var now = DateTime.UtcNow;
        var removedName = item.Name;
        _db.ShoppingItems.Remove(item);

        list.UpdatedAt = now;
        list.LastActivityText = $"{auth.User!.FullName} removed {removedName}";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);
        await BroadcastShoppingSyncAsync(groupId, list.Id, "ItemDeleted", cancellationToken);

        return Ok(new { message = "Shopping item deleted." });
    }

    // POST: api/groups/{groupId}/shopping/lists/{listId}/checkout
    [HttpPost("lists/{listId:guid}/checkout")]
    public async Task<IActionResult> ConfirmCheckout(
        Guid groupId,
        Guid listId,
        [FromBody] ConfirmCheckoutRequest request,
        CancellationToken cancellationToken = default)
    {
        var auth = await AuthorizeGroupAccessAsync(groupId, requireWrite: true, cancellationToken);
        if (auth.ErrorResult != null) return auth.ErrorResult;

        var group = await _db.Groups.FirstOrDefaultAsync(
            x => x.Id == groupId && x.IsActive,
            cancellationToken);

        if (group == null)
            return NotFound("House not found.");

        var list = await _db.ShoppingLists.FirstOrDefaultAsync(
            x => x.Id == listId && x.GroupId == groupId && x.IsActive,
            cancellationToken);

        if (list == null)
            return NotFound("Shopping list not found.");

        if (request.Items == null || request.Items.Count == 0)
            return BadRequest("Select at least one purchased item to check out.");

        if (request.DeliveryCharge < 0m ||
            request.TaxAmount < 0m ||
            request.ExtraCharges < 0m ||
            request.DiscountAmount < 0m)
        {
            return BadRequest("Delivery, tax, extra charges, and discount cannot be negative.");
        }

        if (!Enum.TryParse<SplitMethod>(request.SplitMethod, ignoreCase: true, out var splitMethod))
            return BadRequest("Invalid expense-splitting method.");

        var activeMembers = await _db.GroupMemberships
            .Where(m => m.GroupId == groupId && m.IsActive)
            .Select(m => m.UserId)
            .ToListAsync(cancellationToken);

        var activeMemberSet = activeMembers.ToHashSet();
        if (!activeMemberSet.Contains(request.PaidByUserId))
            return BadRequest("Payer must be an active member of this group.");

        var linkedItemIds = request.Items
            .Where(i => i.ShoppingItemId.HasValue)
            .Select(i => i.ShoppingItemId!.Value)
            .Distinct()
            .ToList();

        var dbItems = await _db.ShoppingItems
            .Where(x => x.ShoppingListId == listId &&
                        x.GroupId == groupId &&
                        linkedItemIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, cancellationToken);

        if (dbItems.Count != linkedItemIds.Count)
            return BadRequest("One or more shopping items were not found in this list.");

        foreach (var dbItem in dbItems.Values)
        {
            if (dbItem.CheckoutId.HasValue)
                return Conflict($"\"{dbItem.Name}\" has already been checked out.");
        }

        decimal itemsSubtotal = 0m;
        var splitItemInputs = new List<SplitItemInput>(request.Items.Count);
        var normalizedItems = new List<(CheckoutItemRequest Request, ShoppingItem? DbItem)>(request.Items.Count);

        foreach (var itemReq in request.Items)
        {
            var itemName = itemReq.Name.Trim();
            if (string.IsNullOrWhiteSpace(itemName))
                return BadRequest("Every checkout item must have a name.");

            if (itemReq.Quantity <= 0m)
                return BadRequest($"Quantity for \"{itemName}\" must be greater than zero.");

            if (itemReq.Price < 0m)
                return BadRequest($"Price for \"{itemName}\" cannot be negative.");

            var roundedPrice = Math.Round(itemReq.Price, 2, MidpointRounding.AwayFromZero);
            itemsSubtotal += roundedPrice;

            var beneficiaries = (itemReq.BeneficiaryUserIds ?? [])
                .Where(activeMemberSet.Contains)
                .Distinct()
                .ToList();

            splitItemInputs.Add(new SplitItemInput(roundedPrice, beneficiaries));
            dbItems.TryGetValue(itemReq.ShoppingItemId ?? Guid.Empty, out var dbItem);
            normalizedItems.Add((itemReq, dbItem));
        }

        var delivery = Math.Round(request.DeliveryCharge, 2, MidpointRounding.AwayFromZero);
        var tax = Math.Round(request.TaxAmount, 2, MidpointRounding.AwayFromZero);
        var extraCharges = Math.Round(request.ExtraCharges, 2, MidpointRounding.AwayFromZero);
        var discount = Math.Round(request.DiscountAmount, 2, MidpointRounding.AwayFromZero);
        var finalTotal = Math.Round(
            itemsSubtotal + delivery + tax + extraCharges - discount,
            2,
            MidpointRounding.AwayFromZero);

        if (finalTotal <= 0m)
            return BadRequest("Final checkout total must be greater than zero.");

        var memberInputs = (request.Allocations ?? [])
            .Select(a => new SplitMemberInput(a.UserId, a.Amount, a.Percentage, a.QuantityWeight))
            .ToList();

        IReadOnlyList<ComputedSplitAllocation> computedSplits;
        try
        {
            computedSplits = SplitAllocationCalculator.Compute(
                splitMethod,
                finalTotal,
                itemsSubtotal,
                activeMembers,
                splitItemInputs,
                memberInputs);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }

        var now = DateTime.UtcNow;
        var expenseTitle = string.IsNullOrWhiteSpace(request.ExpenseTitle)
            ? $"Shopping: {list.Name}"
            : request.ExpenseTitle.Trim();
        if (expenseTitle.Length > 150)
            expenseTitle = expenseTitle[..150];

        var checkoutId = Guid.NewGuid();
        var expense = new Expense
        {
            GroupId = groupId,
            PaidByUserId = request.PaidByUserId,
            CreatedByUserId = auth.User!.Id,
            Title = expenseTitle,
            Description = string.IsNullOrWhiteSpace(request.Notes)
                ? $"Checked out {normalizedItems.Count} item(s) from {list.Name}"
                : request.Notes.Trim(),
            Category = "Shopping",
            Amount = finalTotal,
            Currency = group.Currency,
            SplitMethod = splitMethod,
            SourceType = "Shopping",
            SourceShoppingListId = list.Id,
            SourceCheckoutId = checkoutId,
            ReceiptPhotoUrl = string.IsNullOrWhiteSpace(request.ReceiptPhotoUrl)
                ? null
                : request.ReceiptPhotoUrl.Trim(),
            ExpenseDate = now,
            CreatedAt = now,
            UpdatedAt = now
        };

        var checkout = new ShoppingCheckout
        {
            Id = checkoutId,
            ShoppingListId = list.Id,
            GroupId = groupId,
            PaidByUserId = request.PaidByUserId,
            CheckedOutByUserId = auth.User.Id,
            ExpenseId = expense.Id,
            ItemsSubtotal = itemsSubtotal,
            DeliveryCharge = delivery,
            TaxAmount = tax,
            ExtraCharges = extraCharges,
            DiscountAmount = discount,
            FinalTotal = finalTotal,
            SplitMethod = splitMethod,
            ReceiptPhotoUrl = expense.ReceiptPhotoUrl,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            CheckedOutAt = now
        };

        await using var transaction =
            await _db.Database.BeginTransactionAsync(cancellationToken);

        _db.Expenses.Add(expense);
        _db.ShoppingCheckouts.Add(checkout);

        foreach (var split in computedSplits)
        {
            _db.ExpenseSplits.Add(new ExpenseSplit
            {
                ExpenseId = expense.Id,
                UserId = split.UserId,
                Amount = split.Amount,
                Percentage = split.Percentage,
                QuantityWeight = split.QuantityWeight,
                CreatedAt = now
            });
        }

        foreach (var (itemReq, dbItem) in normalizedItems)
        {
            var qty = Math.Round(itemReq.Quantity, 3, MidpointRounding.AwayFromZero);
            var price = Math.Round(itemReq.Price, 2, MidpointRounding.AwayFromZero);
            var unit = string.IsNullOrWhiteSpace(itemReq.Unit) ? "pcs" : itemReq.Unit.Trim();
            var beneficiaries = (itemReq.BeneficiaryUserIds ?? [])
                .Where(activeMemberSet.Contains)
                .Distinct()
                .ToList();

            ShoppingItem targetItem;
            if (dbItem != null)
            {
                targetItem = dbItem;
                targetItem.ActualQuantity = qty;
                targetItem.ActualPrice = price;
                if (targetItem.Status != ShoppingItemStatus.PartiallyPurchased)
                    targetItem.Status = ShoppingItemStatus.Purchased;
                targetItem.PurchasedByUserId ??= request.PaidByUserId;
                targetItem.PurchasedAt ??= now;
                targetItem.CheckoutId = checkout.Id;
                targetItem.UpdatedAt = now;
            }
            else
            {
                targetItem = new ShoppingItem
                {
                    ShoppingListId = list.Id,
                    GroupId = groupId,
                    Name = itemReq.Name.Trim(),
                    Quantity = qty,
                    ActualQuantity = qty,
                    Unit = unit,
                    EstimatedPrice = price,
                    ActualPrice = price,
                    Category = "Other",
                    Priority = ShoppingItemPriority.Normal,
                    Status = ShoppingItemStatus.Purchased,
                    IsUnplanned = true,
                    AddedByUserId = auth.User.Id,
                    PurchasedByUserId = request.PaidByUserId,
                    PurchasedAt = now,
                    CheckoutId = checkout.Id,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                _db.ShoppingItems.Add(targetItem);
            }

            _db.ShoppingCheckoutItems.Add(new ShoppingCheckoutItem
            {
                ShoppingCheckoutId = checkout.Id,
                ShoppingItemId = targetItem.Id,
                Name = targetItem.Name,
                Quantity = qty,
                Unit = unit,
                Price = price,
                BeneficiaryUserIdsJson = beneficiaries.Count > 0
                    ? JsonSerializer.Serialize(beneficiaries)
                    : null
            });
        }

        await _db.SaveChangesAsync(cancellationToken);

        if (request.MarkListCompleted)
        {
            var hasRemainingNeeded = await _db.ShoppingItems.AnyAsync(
                x => x.ShoppingListId == list.Id &&
                     x.Status == ShoppingItemStatus.Needed,
                cancellationToken);

            if (!hasRemainingNeeded)
            {
                list.Status = ShoppingListStatus.Completed;
                list.CompletedAt = now;
            }
        }

        list.UpdatedAt = now;
        list.LastActivityText =
            $"{auth.User.FullName} checked out ({group.Currency} {finalTotal:0.##})";
        list.LastActivityAt = now;

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // Notify participating members about the checkout & created expense.
        var participantIds = computedSplits
            .Select(s => s.UserId)
            .Append(request.PaidByUserId)
            .Where(uid => uid != auth.User.Id)
            .Distinct()
            .ToList();

        if (participantIds.Count > 0)
        {
            var splitByUser = computedSplits.ToDictionary(s => s.UserId, s => s.Amount);
            await _notifications.DispatchAsync(
                participantIds.Select(uid =>
                {
                    var shareText = splitByUser.TryGetValue(uid, out var share)
                        ? $" Your share: {group.Currency} {share:0.##}."
                        : string.Empty;
                    return new NotificationDispatchItem(
                        uid,
                        groupId,
                        auth.User.Id,
                        NotificationType.ShoppingCheckout,
                        $"Checkout: {list.Name} ({group.Currency} {finalTotal:0.##})",
                        $"{auth.User.FullName} confirmed checkout.{shareText}",
                        "ShoppingCheckout",
                        checkout.Id,
                        $"/shopping/checkout-details?checkoutId={checkout.Id}");
                }),
                cancellationToken);
        }

        await BroadcastShoppingSyncAsync(groupId, list.Id, "CheckoutConfirmed", cancellationToken);

        return Ok(new
        {
            message = "Checkout confirmed and expense created.",
            CheckoutId = checkout.Id,
            ExpenseId = expense.Id,
            Currency = group.Currency,
            ItemsSubtotal = itemsSubtotal,
            DeliveryCharge = delivery,
            TaxAmount = tax,
            ExtraCharges = extraCharges,
            DiscountAmount = discount,
            FinalTotal = finalTotal,
            SplitMethod = splitMethod.ToString(),
            ListStatus = list.Status.ToString(),
            Splits = computedSplits.Select(s => new
            {
                s.UserId,
                s.Amount,
                s.Percentage,
                s.QuantityWeight
            })
        });
    }

    private async Task NotifyGroupShoppingAsync(
        Guid groupId,
        Guid actorUserId,
        Guid listId,
        Guid? assignedUserId,
        NotificationType groupEventType,
        string title,
        string body,
        string? assignmentTitle = null,
        string? assignmentBody = null,
        CancellationToken cancellationToken = default)
    {
        var memberIds = await _db.GroupMemberships
            .Where(m => m.GroupId == groupId && m.IsActive && m.UserId != actorUserId)
            .Select(m => m.UserId)
            .ToListAsync(cancellationToken);

        if (memberIds.Count == 0) return;

        var route = $"/shopping/{listId}";
        var dispatchItems = new List<NotificationDispatchItem>(memberIds.Count);

        foreach (var memberId in memberIds)
        {
            if (assignedUserId.HasValue && memberId == assignedUserId.Value &&
                !string.IsNullOrWhiteSpace(assignmentTitle))
            {
                dispatchItems.Add(new NotificationDispatchItem(
                    memberId,
                    groupId,
                    actorUserId,
                    NotificationType.ShoppingListAssigned,
                    assignmentTitle,
                    assignmentBody ?? body,
                    "ShoppingList",
                    listId,
                    route));
            }
            else
            {
                dispatchItems.Add(new NotificationDispatchItem(
                    memberId,
                    groupId,
                    actorUserId,
                    groupEventType,
                    title,
                    body,
                    "ShoppingList",
                    listId,
                    route));
            }
        }

        await _notifications.DispatchAsync(dispatchItems, cancellationToken);
    }

    private Task BroadcastShoppingSyncAsync(
        Guid groupId,
        Guid listId,
        string action,
        CancellationToken cancellationToken)
    {
        return _notifications.BroadcastGroupSyncAsync(
            groupId,
            "ShoppingUpdated",
            new { groupId, listId, action, timestamp = DateTime.UtcNow },
            cancellationToken);
    }

    private async Task<(User? User, GroupMembership? Membership, IActionResult? ErrorResult)>
        AuthorizeGroupAccessAsync(
            Guid groupId,
            bool requireWrite,
            CancellationToken cancellationToken)
    {
        var firebaseUid = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(firebaseUid))
            return (null, null, Unauthorized());

        var user = await _db.Users.FirstOrDefaultAsync(
            x => x.FirebaseUid == firebaseUid && x.IsActive,
            cancellationToken);

        if (user == null)
            return (null, null, Unauthorized("User profile not found. Sync your account first."));

        var groupExists = await _db.Groups.AnyAsync(
            x => x.Id == groupId && x.IsActive,
            cancellationToken);

        if (!groupExists)
            return (user, null, NotFound("House not found."));

        var membership = await _db.GroupMemberships.FirstOrDefaultAsync(
            x => x.GroupId == groupId && x.UserId == user.Id && x.IsActive,
            cancellationToken);

        if (membership == null)
            return (user, null, Forbid());

        if (requireWrite && membership.Role == GroupRole.Viewer)
            return (user, membership, Forbid());

        return (user, membership, null);
    }

    private Task<bool> IsActiveGroupMemberAsync(
        Guid groupId,
        Guid userId,
        CancellationToken cancellationToken)
    {
        return _db.GroupMemberships.AnyAsync(
            x => x.GroupId == groupId && x.UserId == userId && x.IsActive,
            cancellationToken);
    }

    private static DateTime? NormalizeUtcDate(DateTime? value)
    {
        if (!value.HasValue) return null;
        return value.Value.Kind switch
        {
            DateTimeKind.Utc => value.Value,
            DateTimeKind.Local => value.Value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value.Value, DateTimeKind.Utc)
        };
    }
}

public class CreateShoppingListRequest
{
    [Required]
    [StringLength(120, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(1000)]
    public string? Description { get; set; }

    public Guid? AssignedShopperUserId { get; set; }

    public DateTime? DueDate { get; set; }
}

public class UpdateShoppingListRequest
{
    [Required]
    [StringLength(120, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(1000)]
    public string? Description { get; set; }

    public Guid? AssignedShopperUserId { get; set; }

    public DateTime? DueDate { get; set; }

    [StringLength(30)]
    public string? Status { get; set; }
}

public class DuplicateShoppingListRequest
{
    [StringLength(120)]
    public string? Name { get; set; }
}

public class UpsertShoppingItemRequest
{
    [Required]
    [StringLength(150, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(500)]
    public string? Description { get; set; }

    [StringLength(2048)]
    public string? PhotoUrl { get; set; }

    public decimal Quantity { get; set; } = 1m;

    [StringLength(30)]
    public string? Unit { get; set; } = "pcs";

    public decimal? EstimatedPrice { get; set; }

    public decimal? ActualQuantity { get; set; }

    public decimal? ActualPrice { get; set; }

    [StringLength(60)]
    public string? Category { get; set; } = "Other";

    [StringLength(20)]
    public string? Priority { get; set; } = "Normal";

    [StringLength(20)]
    public string? Status { get; set; } = "Needed";

    public bool IsUnplanned { get; set; }

    public Guid? AssignedShopperUserId { get; set; }

    public DateTime? DueDate { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }
}

public class UpdateShoppingItemRequest
{
    [StringLength(150, MinimumLength = 1)]
    public string? Name { get; set; }

    [StringLength(500)]
    public string? Description { get; set; }

    [StringLength(2048)]
    public string? PhotoUrl { get; set; }

    public bool ClearPhoto { get; set; }

    public decimal? Quantity { get; set; }

    [StringLength(30)]
    public string? Unit { get; set; }

    public decimal? EstimatedPrice { get; set; }

    public bool ClearEstimatedPrice { get; set; }

    public decimal? ActualQuantity { get; set; }

    public decimal? ActualPrice { get; set; }

    [StringLength(60)]
    public string? Category { get; set; }

    [StringLength(20)]
    public string? Priority { get; set; }

    [StringLength(20)]
    public string? Status { get; set; }

    public Guid? AssignedShopperUserId { get; set; }

    public bool ClearAssignedShopper { get; set; }

    public DateTime? DueDate { get; set; }

    public bool ClearDueDate { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }
}

public class ConfirmCheckoutRequest
{
    [Required]
    public Guid PaidByUserId { get; set; }

    public decimal DeliveryCharge { get; set; }

    public decimal TaxAmount { get; set; }

    public decimal ExtraCharges { get; set; }

    public decimal DiscountAmount { get; set; }

    [Required]
    [StringLength(30)]
    public string SplitMethod { get; set; } = "Equal";

    [StringLength(2048)]
    public string? ReceiptPhotoUrl { get; set; }

    [StringLength(500)]
    public string? Notes { get; set; }

    [StringLength(150)]
    public string? ExpenseTitle { get; set; }

    public bool MarkListCompleted { get; set; } = true;

    [Required]
    public List<CheckoutItemRequest> Items { get; set; } = [];

    public List<CheckoutAllocationRequest>? Allocations { get; set; }
}

public class CheckoutItemRequest
{
    public Guid? ShoppingItemId { get; set; }

    [Required]
    [StringLength(150, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    public decimal Quantity { get; set; } = 1m;

    [StringLength(30)]
    public string Unit { get; set; } = "pcs";

    public decimal Price { get; set; }

    public List<Guid>? BeneficiaryUserIds { get; set; }
}

public class CheckoutAllocationRequest
{
    public Guid UserId { get; set; }
    public decimal? Amount { get; set; }
    public decimal? Percentage { get; set; }
    public decimal? QuantityWeight { get; set; }
}
