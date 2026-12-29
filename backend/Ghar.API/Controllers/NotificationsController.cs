using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Ghar.API.Services;
using Ghar.Domain.Entities;
using Ghar.Domain.Enums;
using Ghar.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Ghar.API.Controllers;

[ApiController]
[Route("api/notifications")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly GharDbContext _db;
    private readonly INotificationDispatcher _dispatcher;

    public NotificationsController(
        GharDbContext db,
        INotificationDispatcher dispatcher)
    {
        _db = db;
        _dispatcher = dispatcher;
    }

    // GET: api/notifications?unreadOnly=false&groupId=...&limit=50
    [HttpGet]
    public async Task<IActionResult> GetNotifications(
        [FromQuery] bool unreadOnly = false,
        [FromQuery] Guid? groupId = null,
        [FromQuery] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var clampedLimit = Math.Clamp(limit, 1, 100);

        var query = _db.Notifications
            .Where(n => n.UserId == user.Id);

        if (unreadOnly)
            query = query.Where(n => !n.IsRead);

        if (groupId.HasValue)
            query = query.Where(n => n.GroupId == groupId.Value);

        var items = await query
            .OrderByDescending(n => n.CreatedAt)
            .Take(clampedLimit)
            .ToListAsync(cancellationToken);

        var unreadCount = await _db.Notifications
            .CountAsync(n => n.UserId == user.Id && !n.IsRead, cancellationToken);

        var groupIds = items
            .Where(i => i.GroupId.HasValue)
            .Select(i => i.GroupId!.Value)
            .Distinct()
            .ToList();

        var groupNames = await _db.Groups
            .Where(g => groupIds.Contains(g.Id))
            .ToDictionaryAsync(g => g.Id, g => g.Name, cancellationToken);

        return Ok(new
        {
            UnreadCount = unreadCount,
            Items = items.Select(n => new
            {
                n.Id,
                n.GroupId,
                GroupName = n.GroupId.HasValue
                    ? groupNames.GetValueOrDefault(n.GroupId.Value)
                    : null,
                n.ActorUserId,
                Type = n.Type.ToString(),
                n.Title,
                n.Body,
                n.ReferenceType,
                n.ReferenceId,
                n.DeepLinkRoute,
                n.IsRead,
                n.ReadAt,
                n.CreatedAt
            })
        });
    }

    // POST: api/notifications/{id}/read
    [HttpPost("{id:guid}/read")]
    public async Task<IActionResult> MarkRead(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var item = await _db.Notifications.FirstOrDefaultAsync(
            n => n.Id == id && n.UserId == user.Id,
            cancellationToken);

        if (item == null) return NotFound();

        if (!item.IsRead)
        {
            item.IsRead = true;
            item.ReadAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }

        return Ok(new { message = "Marked as read.", item.Id, item.IsRead });
    }

    // POST: api/notifications/{id}/unread
    [HttpPost("{id:guid}/unread")]
    public async Task<IActionResult> MarkUnread(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var item = await _db.Notifications.FirstOrDefaultAsync(
            n => n.Id == id && n.UserId == user.Id,
            cancellationToken);

        if (item == null) return NotFound();

        if (item.IsRead)
        {
            item.IsRead = false;
            item.ReadAt = null;
            await _db.SaveChangesAsync(cancellationToken);
        }

        return Ok(new { message = "Marked as unread.", item.Id, item.IsRead });
    }

    // POST: api/notifications/read-all
    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead(
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var unread = await _db.Notifications
            .Where(n => n.UserId == user.Id && !n.IsRead)
            .ToListAsync(cancellationToken);

        var now = DateTime.UtcNow;
        foreach (var item in unread)
        {
            item.IsRead = true;
            item.ReadAt = now;
        }

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { message = "All notifications marked as read.", Count = unread.Count });
    }

    // DELETE: api/notifications/{id}
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteNotification(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var item = await _db.Notifications.FirstOrDefaultAsync(
            n => n.Id == id && n.UserId == user.Id,
            cancellationToken);

        if (item == null) return NotFound();

        _db.Notifications.Remove(item);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { message = "Notification deleted." });
    }

    // DELETE: api/notifications/clear
    [HttpDelete("clear")]
    public async Task<IActionResult> ClearNotifications(
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var all = await _db.Notifications
            .Where(n => n.UserId == user.Id)
            .ToListAsync(cancellationToken);

        _db.Notifications.RemoveRange(all);
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { message = "Notifications cleared.", Count = all.Count });
    }

    // GET: api/notifications/preferences
    [HttpGet("preferences")]
    public async Task<IActionResult> GetPreferences(
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var pref = await EnsurePreferenceAsync(user.Id, cancellationToken);
        return Ok(MapPreference(pref));
    }

    // PUT: api/notifications/preferences
    [HttpPut("preferences")]
    public async Task<IActionResult> UpdatePreferences(
        [FromBody] UpdateNotificationPreferencesRequest request,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var pref = await EnsurePreferenceAsync(user.Id, cancellationToken);
        pref.InAppEnabled = request.InAppEnabled;
        pref.PushEnabled = request.PushEnabled;
        pref.EmailEnabled = request.EmailEnabled;
        pref.GroupInvitesEnabled = request.GroupInvitesEnabled;
        pref.ShoppingUpdatesEnabled = request.ShoppingUpdatesEnabled;
        pref.ShoppingAssignmentsEnabled = request.ShoppingAssignmentsEnabled;
        pref.CheckoutExpenseEnabled = request.CheckoutExpenseEnabled;
        pref.SettlementsEnabled = request.SettlementsEnabled;
        pref.BudgetsEnabled = request.BudgetsEnabled;
        pref.TasksEnabled = request.TasksEnabled;
        pref.InventoryEnabled = request.InventoryEnabled;
        pref.AnnouncementsEnabled = request.AnnouncementsEnabled;
        pref.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(MapPreference(pref));
    }

    // POST: api/notifications/devices
    [HttpPost("devices")]
    public async Task<IActionResult> RegisterDevice(
        [FromBody] RegisterDeviceTokenRequest request,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var token = request.Token.Trim();
        if (string.IsNullOrWhiteSpace(token))
            return BadRequest("Device token is required.");

        var tokenType = string.Equals(request.TokenType, "Fcm", StringComparison.OrdinalIgnoreCase)
            ? "Fcm"
            : "Expo";

        var platform = string.IsNullOrWhiteSpace(request.Platform)
            ? "android"
            : request.Platform.Trim().ToLowerInvariant();

        var existing = await _db.UserDeviceTokens.FirstOrDefaultAsync(
            t => t.UserId == user.Id && t.Token == token,
            cancellationToken);

        var now = DateTime.UtcNow;
        if (existing != null)
        {
            existing.TokenType = tokenType;
            existing.Platform = platform;
            existing.DeviceName = string.IsNullOrWhiteSpace(request.DeviceName)
                ? existing.DeviceName
                : request.DeviceName.Trim();
            existing.IsActive = true;
            existing.UpdatedAt = now;
        }
        else
        {
            _db.UserDeviceTokens.Add(new UserDeviceToken
            {
                UserId = user.Id,
                Token = token,
                TokenType = tokenType,
                Platform = platform,
                DeviceName = string.IsNullOrWhiteSpace(request.DeviceName)
                    ? null
                    : request.DeviceName.Trim(),
                IsActive = true,
                CreatedAt = now,
                UpdatedAt = now
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(new { message = "Device push token registered.", tokenType, platform });
    }

    // DELETE: api/notifications/devices
    [HttpDelete("devices")]
    public async Task<IActionResult> UnregisterDevice(
        [FromQuery] string token,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var trimmed = token?.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
            return BadRequest("Token is required.");

        var record = await _db.UserDeviceTokens.FirstOrDefaultAsync(
            t => t.UserId == user.Id && t.Token == trimmed,
            cancellationToken);

        if (record != null)
        {
            record.IsActive = false;
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }

        return Ok(new { message = "Device push token unregistered." });
    }

    // POST: api/notifications/groups/{groupId}/announce
    [HttpPost("groups/{groupId:guid}/announce")]
    public async Task<IActionResult> SendGroupAnnouncement(
        Guid groupId,
        [FromBody] GroupAnnouncementRequest request,
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        var membership = await _db.GroupMemberships.FirstOrDefaultAsync(
            m => m.GroupId == groupId && m.UserId == user.Id && m.IsActive,
            cancellationToken);

        if (membership == null) return Forbid();
        if (membership.Role != GroupRole.Owner && membership.Role != GroupRole.Admin)
            return Forbid();

        var group = await _db.Groups.FirstOrDefaultAsync(
            g => g.Id == groupId && g.IsActive,
            cancellationToken);
        if (group == null) return NotFound("House not found.");

        var recipientIds = await _db.GroupMemberships
            .Where(m => m.GroupId == groupId && m.IsActive && m.UserId != user.Id)
            .Select(m => m.UserId)
            .ToListAsync(cancellationToken);

        var title = string.IsNullOrWhiteSpace(request.Title)
            ? $"{group.Name} Announcement"
            : request.Title.Trim();

        var items = recipientIds.Select(uid => new NotificationDispatchItem(
            uid,
            groupId,
            user.Id,
            NotificationType.GroupAnnouncement,
            title,
            $"{user.FullName}: {request.Message.Trim()}",
            "Group",
            groupId,
            "/(tabs)"));

        await _dispatcher.DispatchAsync(items, cancellationToken);

        return Ok(new { message = "Announcement sent to house members.", Recipients = recipientIds.Count });
    }

    // POST: api/notifications/test
    [HttpPost("test")]
    public async Task<IActionResult> SendTestNotification(
        CancellationToken cancellationToken = default)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null) return Unauthorized();

        await _dispatcher.DispatchAsync(new[]
        {
            new NotificationDispatchItem(
                user.Id,
                null,
                user.Id,
                NotificationType.System,
                "GHAR Notifications Active",
                "Real-time SignalR and device push notifications are connected for your account.",
                "System",
                null,
                "/notifications")
        }, cancellationToken);

        return Ok(new { message = "Test notification dispatched." });
    }

    private async Task<NotificationPreference> EnsurePreferenceAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var pref = await _db.NotificationPreferences
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        if (pref == null)
        {
            pref = new NotificationPreference { UserId = userId };
            _db.NotificationPreferences.Add(pref);
            await _db.SaveChangesAsync(cancellationToken);
        }

        return pref;
    }

    private static object MapPreference(NotificationPreference pref) => new
    {
        pref.InAppEnabled,
        pref.PushEnabled,
        pref.EmailEnabled,
        pref.GroupInvitesEnabled,
        pref.ShoppingUpdatesEnabled,
        pref.ShoppingAssignmentsEnabled,
        pref.CheckoutExpenseEnabled,
        pref.SettlementsEnabled,
        pref.BudgetsEnabled,
        pref.TasksEnabled,
        pref.InventoryEnabled,
        pref.AnnouncementsEnabled,
        pref.UpdatedAt
    };

    private async Task<User?> GetCurrentUserAsync(
        CancellationToken cancellationToken)
    {
        var firebaseUid = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(firebaseUid))
            return null;

        return await _db.Users.FirstOrDefaultAsync(
            x => x.FirebaseUid == firebaseUid && x.IsActive,
            cancellationToken);
    }
}

public class UpdateNotificationPreferencesRequest
{
    public bool InAppEnabled { get; set; } = true;
    public bool PushEnabled { get; set; } = true;
    public bool EmailEnabled { get; set; } = true;
    public bool GroupInvitesEnabled { get; set; } = true;
    public bool ShoppingUpdatesEnabled { get; set; } = true;
    public bool ShoppingAssignmentsEnabled { get; set; } = true;
    public bool CheckoutExpenseEnabled { get; set; } = true;
    public bool SettlementsEnabled { get; set; } = true;
    public bool BudgetsEnabled { get; set; } = true;
    public bool TasksEnabled { get; set; } = true;
    public bool InventoryEnabled { get; set; } = true;
    public bool AnnouncementsEnabled { get; set; } = true;
}

public class RegisterDeviceTokenRequest
{
    [Required]
    [StringLength(512)]
    public string Token { get; set; } = string.Empty;

    [StringLength(20)]
    public string? TokenType { get; set; } = "Expo";

    [StringLength(20)]
    public string? Platform { get; set; }

    [StringLength(120)]
    public string? DeviceName { get; set; }
}

public class GroupAnnouncementRequest
{
    [StringLength(160)]
    public string? Title { get; set; }

    [Required]
    [StringLength(500, MinimumLength = 1)]
    public string Message { get; set; } = string.Empty;
}
