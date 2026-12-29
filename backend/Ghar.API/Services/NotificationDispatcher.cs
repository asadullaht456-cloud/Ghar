using System.Net.Http.Json;
using System.Text.Json;
using FirebaseAdmin;
using FirebaseAdmin.Messaging;
using Ghar.API.Hubs;
using DomainNotification = Ghar.Domain.Entities.Notification;
using Ghar.Domain.Enums;
using Ghar.Infrastructure.Persistence;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Ghar.API.Services;

public record NotificationDispatchItem(
    Guid UserId,
    Guid? GroupId,
    Guid? ActorUserId,
    NotificationType Type,
    string Title,
    string Body,
    string? ReferenceType = null,
    Guid? ReferenceId = null,
    string? DeepLinkRoute = null);

public interface INotificationDispatcher
{
    Task DispatchAsync(
        IEnumerable<NotificationDispatchItem> items,
        CancellationToken cancellationToken = default);

    Task BroadcastGroupSyncAsync(
        Guid groupId,
        string eventName,
        object payload,
        CancellationToken cancellationToken = default);
}

public class NotificationDispatcher : INotificationDispatcher
{
    private const string ExpoPushEndpoint = "https://exp.host/--/api/v2/push/send";

    private readonly GharDbContext _db;
    private readonly IHubContext<GharHub> _hubContext;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<NotificationDispatcher> _logger;

    public NotificationDispatcher(
        GharDbContext db,
        IHubContext<GharHub> hubContext,
        IHttpClientFactory httpClientFactory,
        ILogger<NotificationDispatcher> logger)
    {
        _db = db;
        _hubContext = hubContext;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    public async Task DispatchAsync(
        IEnumerable<NotificationDispatchItem> items,
        CancellationToken cancellationToken = default)
    {
        var list = items.ToList();
        if (list.Count == 0) return;

        var recipientIds = list.Select(x => x.UserId).Distinct().ToList();

        var preferencesMap = await _db.NotificationPreferences
            .Where(p => recipientIds.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, cancellationToken);

        var tokens = await _db.UserDeviceTokens
            .Where(t => recipientIds.Contains(t.UserId) && t.IsActive)
            .ToListAsync(cancellationToken);

        var tokensByUser = tokens
            .GroupBy(t => t.UserId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var createdNotifications = new List<DomainNotification>();
        var pushTargets = new List<(DomainNotification Notification, Ghar.Domain.Entities.UserDeviceToken Device)>();

        foreach (var item in list)
        {
            preferencesMap.TryGetValue(item.UserId, out var pref);
            if (!IsCategoryEnabled(pref, item.Type))
                continue;

            var allowInApp = pref?.InAppEnabled ?? true;
            var allowPush = pref?.PushEnabled ?? true;

            if (!allowInApp && !allowPush)
                continue;

            var entity = new DomainNotification
            {
                UserId = item.UserId,
                GroupId = item.GroupId,
                ActorUserId = item.ActorUserId,
                Type = item.Type,
                Title = Truncate(item.Title, 160),
                Body = Truncate(item.Body, 600),
                ReferenceType = item.ReferenceType,
                ReferenceId = item.ReferenceId,
                DeepLinkRoute = item.DeepLinkRoute,
                IsRead = false,
                CreatedAt = DateTime.UtcNow
            };

            if (allowInApp)
            {
                _db.Notifications.Add(entity);
                createdNotifications.Add(entity);
            }

            if (allowPush && tokensByUser.TryGetValue(item.UserId, out var userTokens))
            {
                foreach (var device in userTokens)
                {
                    pushTargets.Add((entity, device));
                }
            }
        }

        if (createdNotifications.Count > 0)
        {
            await _db.SaveChangesAsync(cancellationToken);

            foreach (var n in createdNotifications)
            {
                try
                {
                    await _hubContext.Clients
                        .Group(GharHub.UserGroupName(n.UserId))
                        .SendAsync("NotificationReceived", new
                        {
                            n.Id,
                            n.GroupId,
                            n.ActorUserId,
                            Type = n.Type.ToString(),
                            n.Title,
                            n.Body,
                            n.ReferenceType,
                            n.ReferenceId,
                            n.DeepLinkRoute,
                            n.IsRead,
                            n.CreatedAt
                        }, cancellationToken);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "SignalR notification broadcast failed for user {UserId}", n.UserId);
                }
            }
        }

        if (pushTargets.Count > 0)
        {
            await SendPushNotificationsAsync(pushTargets, cancellationToken);
        }
    }

    public async Task BroadcastGroupSyncAsync(
        Guid groupId,
        string eventName,
        object payload,
        CancellationToken cancellationToken = default)
    {
        try
        {
            await _hubContext.Clients
                .Group(GharHub.HouseholdGroupName(groupId))
                .SendAsync(eventName, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR group sync broadcast failed for group {GroupId}", groupId);
        }
    }

    private async Task SendPushNotificationsAsync(
        List<(DomainNotification Notification, Ghar.Domain.Entities.UserDeviceToken Device)> targets,
        CancellationToken cancellationToken)
    {
        var expoMessages = new List<object>();

        foreach (var (notif, device) in targets)
        {
            if (string.Equals(device.TokenType, "Fcm", StringComparison.OrdinalIgnoreCase))
            {
                await SendFcmSingleAsync(notif, device, cancellationToken);
            }
            else if (device.Token.StartsWith("ExponentPushToken[", StringComparison.OrdinalIgnoreCase) ||
                     device.Token.StartsWith("ExpoPushToken[", StringComparison.OrdinalIgnoreCase))
            {
                expoMessages.Add(new
                {
                    to = device.Token,
                    sound = "default",
                    title = notif.Title,
                    body = notif.Body,
                    data = new
                    {
                        notificationId = notif.Id.ToString(),
                        groupId = notif.GroupId?.ToString() ?? string.Empty,
                        type = notif.Type.ToString(),
                        deepLinkRoute = notif.DeepLinkRoute ?? string.Empty
                    }
                });
            }
        }

        if (expoMessages.Count > 0)
        {
            try
            {
                var client = _httpClientFactory.CreateClient();
                var response = await client.PostAsJsonAsync(
                    ExpoPushEndpoint,
                    expoMessages,
                    cancellationToken);

                if (!response.IsSuccessStatusCode)
                {
                    var text = await response.Content.ReadAsStringAsync(cancellationToken);
                    _logger.LogWarning("Expo push API returned {Status}: {Body}", response.StatusCode, text);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to send Expo push batch.");
            }
        }
    }

    private async Task SendFcmSingleAsync(
        DomainNotification notif,
        Ghar.Domain.Entities.UserDeviceToken device,
        CancellationToken cancellationToken)
    {
        try
        {
            var app = FirebaseApp.GetInstance("GHAR") ?? FirebaseApp.DefaultInstance;
            if (app == null) return;
            var messaging = FirebaseMessaging.GetMessaging(app);

            var message = new Message
            {
                Token = device.Token,
                Notification = new FirebaseAdmin.Messaging.Notification
                {
                    Title = notif.Title,
                    Body = notif.Body
                },
                Data = new Dictionary<string, string>
                {
                    ["notificationId"] = notif.Id.ToString(),
                    ["groupId"] = notif.GroupId?.ToString() ?? string.Empty,
                    ["type"] = notif.Type.ToString(),
                    ["deepLinkRoute"] = notif.DeepLinkRoute ?? string.Empty
                }
            };

            await messaging.SendAsync(message, cancellationToken);
        }
        catch (FirebaseMessagingException ex) when (
            ex.MessagingErrorCode == MessagingErrorCode.Unregistered ||
            ex.MessagingErrorCode == MessagingErrorCode.InvalidArgument)
        {
            device.IsActive = false;
            device.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "FCM push delivery failed for device {DeviceId}", device.Id);
        }
    }

    private static bool IsCategoryEnabled(
        Ghar.Domain.Entities.NotificationPreference? pref,
        NotificationType type)
    {
        if (pref == null) return true;

        return type switch
        {
            NotificationType.GroupInvite or
            NotificationType.InviteAccepted or
            NotificationType.MemberJoined => pref.GroupInvitesEnabled,

            NotificationType.ShoppingListAssigned => pref.ShoppingAssignmentsEnabled,

            NotificationType.ShoppingListCreated or
            NotificationType.ShoppingListUpdated or
            NotificationType.ShoppingItemPurchased or
            NotificationType.ShoppingCompleted => pref.ShoppingUpdatesEnabled,

            NotificationType.ShoppingCheckout or
            NotificationType.ExpenseCreated or
            NotificationType.ExpenseUpdated or
            NotificationType.NewDebt or
            NotificationType.RecurringExpense => pref.CheckoutExpenseEnabled,

            NotificationType.SettlementRequest or
            NotificationType.SettlementConfirmed or
            NotificationType.SettlementRejected or
            NotificationType.SettlementDisputed => pref.SettlementsEnabled,

            NotificationType.BudgetWarning or
            NotificationType.BudgetExceeded => pref.BudgetsEnabled,

            NotificationType.TaskCreated or
            NotificationType.TaskAssigned or
            NotificationType.TaskReminder or
            NotificationType.TaskOverdue or
            NotificationType.TaskCompleted => pref.TasksEnabled,

            NotificationType.LowInventory or
            NotificationType.ExpiryAlert => pref.InventoryEnabled,

            NotificationType.GroupAnnouncement => pref.AnnouncementsEnabled,

            _ => true
        };
    }

    private static string Truncate(string value, int maxLength)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        return value.Length <= maxLength ? value : value[..maxLength];
    }
}
