using System.Security.Claims;
using Ghar.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Ghar.API.Hubs;

[Authorize]
public class GharHub : Hub
{
    private readonly GharDbContext _db;

    public GharHub(GharDbContext db)
    {
        _db = db;
    }

    public override async Task OnConnectedAsync()
    {
        var user = await GetCurrentUserAsync();
        if (user != null)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, UserGroupName(user.Id));

            var groupIds = await _db.GroupMemberships
                .Where(m => m.UserId == user.Id && m.IsActive)
                .Select(m => m.GroupId)
                .ToListAsync();

            foreach (var groupId in groupIds)
            {
                await Groups.AddToGroupAsync(Context.ConnectionId, HouseholdGroupName(groupId));
            }
        }

        await base.OnConnectedAsync();
    }

    public async Task JoinHouseChannel(Guid groupId)
    {
        var user = await GetCurrentUserAsync();
        if (user == null) return;

        var isMember = await _db.GroupMemberships.AnyAsync(
            m => m.GroupId == groupId && m.UserId == user.Id && m.IsActive);

        if (isMember)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, HouseholdGroupName(groupId));
        }
    }

    public static string UserGroupName(Guid userId) => $"user:{userId:D}";
    public static string HouseholdGroupName(Guid groupId) => $"group:{groupId:D}";

    private async Task<Ghar.Domain.Entities.User?> GetCurrentUserAsync()
    {
        var firebaseUid = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(firebaseUid)) return null;

        return await _db.Users.FirstOrDefaultAsync(
            u => u.FirebaseUid == firebaseUid && u.IsActive);
    }
}
