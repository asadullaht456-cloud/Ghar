using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Ghar.API.Services;
using Ghar.Domain.Entities;
using Ghar.Domain.Enums;
using Ghar.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Ghar.API.Controllers;

[ApiController]
[Route("api/groups")]
[Authorize]
public class GroupsController : ControllerBase
{
    private const string InviteAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private readonly GharDbContext _db;
    private readonly INotificationDispatcher _notifications;

    public GroupsController(
        GharDbContext db,
        INotificationDispatcher notifications)
    {
        _db = db;
        _notifications = notifications;
    }

    // GET: api/groups
    // Returns all active houses belonging to the signed-in user.
    [HttpGet]
    public async Task<IActionResult> GetMyGroups(
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);

        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var groups = await (
            from membership in _db.GroupMemberships
            join house in _db.Groups
                on membership.GroupId equals house.Id
            where membership.UserId == user.Id
                && membership.IsActive
                && house.IsActive
            orderby membership.JoinedAt descending
            select new
            {
                house.Id,
                house.Name,
                house.Description,
                house.GroupType,
                house.Currency,
                house.TimeZone,
                house.BackgroundPhotoUrl,
                house.CreatedAt,
                Role = membership.Role.ToString(),
                membership.JoinedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(groups);
    }

    // POST: api/groups
    // Creates a house and makes the creator its Owner.
    [HttpPost]
    public async Task<IActionResult> CreateGroup(
        [FromBody] CreateGroupRequest request,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);

        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var name = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(name))
            return BadRequest("House name is required.");

        var group = new Group
        {
            Name = name,
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? null
                : request.Description.Trim(),
            GroupType = string.IsNullOrWhiteSpace(request.GroupType)
                ? "Family"
                : request.GroupType.Trim(),
            Currency = string.IsNullOrWhiteSpace(request.Currency)
                ? "PKR"
                : request.Currency.Trim().ToUpperInvariant(),
            TimeZone = string.IsNullOrWhiteSpace(request.TimeZone)
                ? "UTC"
                : request.TimeZone.Trim(),
            BackgroundPhotoUrl = string.IsNullOrWhiteSpace(request.BackgroundPhotoUrl)
                ? null
                : request.BackgroundPhotoUrl.Trim(),
            CreatedByUserId = user.Id
        };

        var membership = new GroupMembership
        {
            GroupId = group.Id,
            UserId = user.Id,
            Role = GroupRole.Owner
        };

        await using var transaction =
            await _db.Database.BeginTransactionAsync(cancellationToken);

        _db.Groups.Add(group);
        _db.GroupMemberships.Add(membership);

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(new
        {
            message = "House created successfully.",
            group.Id,
            group.Name,
            group.Description,
            group.GroupType,
            group.Currency,
            group.TimeZone,
            group.BackgroundPhotoUrl,
            Role = membership.Role.ToString()
        });
    }

    // PUT: api/groups/{groupId}
    // Updates house details and background photo (Owner or Admin only).
    [HttpPut("{groupId:guid}")]
    public async Task<IActionResult> UpdateGroup(
        Guid groupId,
        [FromBody] UpdateGroupRequest request,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);

        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var membership = await _db.GroupMemberships.FirstOrDefaultAsync(
            x => x.GroupId == groupId && x.UserId == user.Id && x.IsActive,
            cancellationToken);

        if (membership == null)
            return Forbid();

        if (membership.Role != GroupRole.Owner &&
            membership.Role != GroupRole.Admin)
        {
            return Forbid();
        }

        var group = await _db.Groups.FirstOrDefaultAsync(
            x => x.Id == groupId && x.IsActive,
            cancellationToken);

        if (group == null)
            return NotFound("House not found.");

        var name = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(name))
            return BadRequest("House name is required.");

        group.Name = name;
        group.Description = string.IsNullOrWhiteSpace(request.Description)
            ? null
            : request.Description.Trim();

        if (!string.IsNullOrWhiteSpace(request.GroupType))
            group.GroupType = request.GroupType.Trim();

        if (!string.IsNullOrWhiteSpace(request.Currency))
            group.Currency = request.Currency.Trim().ToUpperInvariant();

        if (!string.IsNullOrWhiteSpace(request.TimeZone))
            group.TimeZone = request.TimeZone.Trim();

        if (request.ClearBackgroundPhoto)
        {
            group.BackgroundPhotoUrl = null;
        }
        else if (request.BackgroundPhotoUrl != null)
        {
            var trimmedPhoto = request.BackgroundPhotoUrl.Trim();
            group.BackgroundPhotoUrl = string.IsNullOrWhiteSpace(trimmedPhoto)
                ? null
                : trimmedPhoto;
        }

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "House updated successfully.",
            group.Id,
            group.Name,
            group.Description,
            group.GroupType,
            group.Currency,
            group.TimeZone,
            group.BackgroundPhotoUrl,
            Role = membership.Role.ToString()
        });
    }

    // GET: api/groups/{groupId}/members
    [HttpGet("{groupId:guid}/members")]
    public async Task<IActionResult> GetMembers(
        Guid groupId,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var isMember = await _db.GroupMemberships.AnyAsync(
            x => x.GroupId == groupId && x.UserId == user.Id && x.IsActive,
            cancellationToken);

        if (!isMember)
            return Forbid();

        var members = await (
            from membership in _db.GroupMemberships
            join member in _db.Users
                on membership.UserId equals member.Id
            where membership.GroupId == groupId
                && membership.IsActive
                && member.IsActive
            orderby membership.JoinedAt
            select new
            {
                member.Id,
                member.FullName,
                member.Email,
                member.ProfilePhotoUrl,
                Role = membership.Role.ToString(),
                membership.JoinedAt
            })
            .ToListAsync(cancellationToken);

        return Ok(members);
    }

    // GET: api/groups/invite-preview?code=...
    // Allows prospective or existing users to preview a house before signing up or joining.
    [HttpGet("invite-preview")]
    [AllowAnonymous]
    public async Task<IActionResult> PreviewInvitation(
        [FromQuery] string code,
        CancellationToken cancellationToken)
    {
        var normalizedCode = NormalizeCode(code);
        if (string.IsNullOrWhiteSpace(normalizedCode))
            return BadRequest("Invitation code is required.");

        var codeHash = HashCode(normalizedCode);

        var invitation = await _db.GroupInvitations
            .FirstOrDefaultAsync(x => x.InviteCodeHash == codeHash, cancellationToken);

        if (invitation == null)
            return NotFound("Invalid invitation code.");

        if (invitation.Status == InvitationStatus.Pending &&
            invitation.ExpiresAt <= DateTime.UtcNow)
        {
            invitation.Status = InvitationStatus.Expired;
            await _db.SaveChangesAsync(cancellationToken);
        }

        if (invitation.Status != InvitationStatus.Pending)
            return BadRequest($"This invitation is {invitation.Status.ToString().ToLowerInvariant()}.");

        var group = await _db.Groups.FirstOrDefaultAsync(
            x => x.Id == invitation.GroupId && x.IsActive,
            cancellationToken);

        if (group == null)
            return NotFound("This house is no longer active.");

        var inviter = await _db.Users.FirstOrDefaultAsync(
            x => x.Id == invitation.InvitedByUserId,
            cancellationToken);

        var memberCount = await _db.GroupMemberships.CountAsync(
            x => x.GroupId == group.Id && x.IsActive,
            cancellationToken);

        return Ok(new
        {
            group.Id,
            group.Name,
            group.Description,
            group.GroupType,
            group.Currency,
            MemberCount = memberCount,
            InvitedByName = inviter?.FullName ?? "A house member",
            invitation.ExpiresAt,
            RequiresMatchingEmail = !string.IsNullOrWhiteSpace(invitation.Email)
        });
    }

    // POST: api/groups/join
    // Joins a house using a valid invitation code.
    [HttpPost("join")]
    public async Task<IActionResult> JoinGroup(
        [FromBody] JoinGroupRequest request,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);

        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var normalizedCode = NormalizeCode(request.InviteCode);

        if (string.IsNullOrWhiteSpace(normalizedCode))
            return BadRequest("Invitation code is required.");

        var codeHash = HashCode(normalizedCode);

        await using var transaction =
            await _db.Database.BeginTransactionAsync(cancellationToken);

        var invitation = await _db.GroupInvitations
            .FirstOrDefaultAsync(
                x => x.InviteCodeHash == codeHash,
                cancellationToken);

        if (invitation == null)
            return BadRequest("Invalid invitation code.");

        if (invitation.Status != InvitationStatus.Pending)
            return BadRequest("This invitation is no longer available.");

        if (invitation.ExpiresAt <= DateTime.UtcNow)
        {
            invitation.Status = InvitationStatus.Expired;
            await _db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return BadRequest("This invitation has expired.");
        }

        if (!string.IsNullOrWhiteSpace(invitation.Email) &&
            !string.Equals(
                invitation.Email,
                user.Email,
                StringComparison.OrdinalIgnoreCase))
        {
            return Forbid();
        }

        var group = await _db.Groups.FirstOrDefaultAsync(
            x => x.Id == invitation.GroupId && x.IsActive,
            cancellationToken);

        if (group == null)
            return BadRequest("This house is no longer available.");

        var existingMembership = await _db.GroupMemberships
            .FirstOrDefaultAsync(
                x => x.GroupId == group.Id && x.UserId == user.Id,
                cancellationToken);

        if (existingMembership != null && existingMembership.IsActive)
            return Conflict("You are already a member of this house.");

        if (existingMembership != null)
        {
            existingMembership.IsActive = true;
            existingMembership.JoinedAt = DateTime.UtcNow;
            existingMembership.LeftAt = null;
            existingMembership.Role = GroupRole.Member;
        }
        else
        {
            _db.GroupMemberships.Add(new GroupMembership
            {
                GroupId = group.Id,
                UserId = user.Id,
                Role = GroupRole.Member
            });
        }

        invitation.Status = InvitationStatus.Accepted;
        invitation.AcceptedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        // Notify Owners, Admins, and the original inviter that a new member joined.
        var notifyRecipientIds = await _db.GroupMemberships
            .Where(m => m.GroupId == group.Id
                && m.IsActive
                && m.UserId != user.Id
                && (m.Role == GroupRole.Owner || m.Role == GroupRole.Admin || m.UserId == invitation.InvitedByUserId))
            .Select(m => m.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (notifyRecipientIds.Count > 0)
        {
            await _notifications.DispatchAsync(
                notifyRecipientIds.Select(uid => new NotificationDispatchItem(
                    uid,
                    group.Id,
                    user.Id,
                    uid == invitation.InvitedByUserId
                        ? NotificationType.InviteAccepted
                        : NotificationType.MemberJoined,
                    $"{user.FullName} joined {group.Name}",
                    $"{user.FullName} accepted the invitation and joined {group.Name} as a Member.",
                    "Group",
                    group.Id,
                    "/invitations")),
                cancellationToken);
        }

        return Ok(new
        {
            message = "You joined the house successfully.",
            group.Id,
            group.Name,
            group.GroupType,
            group.Currency,
            Role = GroupRole.Member.ToString()
        });
    }

    // GET: api/groups/{groupId}/invitations
    // Lists invitations for a house (Owner or Admin only).
    [HttpGet("{groupId:guid}/invitations")]
    public async Task<IActionResult> GetInvitations(
        Guid groupId,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var membership = await _db.GroupMemberships.FirstOrDefaultAsync(
            x => x.GroupId == groupId && x.UserId == user.Id && x.IsActive,
            cancellationToken);

        if (membership == null)
            return Forbid();

        if (membership.Role != GroupRole.Owner &&
            membership.Role != GroupRole.Admin)
        {
            return Forbid();
        }

        var now = DateTime.UtcNow;
        var stalePending = await _db.GroupInvitations
            .Where(x => x.GroupId == groupId
                && x.Status == InvitationStatus.Pending
                && x.ExpiresAt <= now)
            .ToListAsync(cancellationToken);

        if (stalePending.Count > 0)
        {
            foreach (var item in stalePending)
                item.Status = InvitationStatus.Expired;
            await _db.SaveChangesAsync(cancellationToken);
        }

        var invitations = await (
            from invitation in _db.GroupInvitations
            join inviter in _db.Users
                on invitation.InvitedByUserId equals inviter.Id
            where invitation.GroupId == groupId
            orderby invitation.CreatedAt descending
            select new
            {
                invitation.Id,
                invitation.Email,
                Status = invitation.Status.ToString(),
                invitation.CreatedAt,
                invitation.ExpiresAt,
                invitation.AcceptedAt,
                InvitedByName = inviter.FullName
            })
            .ToListAsync(cancellationToken);

        return Ok(invitations);
    }

    // POST: api/groups/{groupId}/invitations
    // Only an Owner or Admin can generate an invitation.
    [HttpPost("{groupId:guid}/invitations")]
    public async Task<IActionResult> CreateInvitation(
        Guid groupId,
        [FromBody] CreateInvitationRequest request,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);

        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var membership = await _db.GroupMemberships
            .FirstOrDefaultAsync(
                x => x.GroupId == groupId
                    && x.UserId == user.Id
                    && x.IsActive,
                cancellationToken);

        if (membership == null)
            return Forbid();

        if (membership.Role != GroupRole.Owner &&
            membership.Role != GroupRole.Admin)
        {
            return Forbid();
        }

        var group = await _db.Groups.FirstOrDefaultAsync(
            x => x.Id == groupId && x.IsActive,
            cancellationToken);

        if (group == null)
            return NotFound("House not found.");

        var days = request.ExpiresInDays ?? 7;

        if (days < 1 || days > 30)
            return BadRequest("Invitation expiry must be between 1 and 30 days.");

        var formattedCode = GenerateFormattedInviteCode();
        var normalizedCode = NormalizeCode(formattedCode);

        var invitation = new GroupInvitation
        {
            GroupId = groupId,
            InvitedByUserId = user.Id,
            Email = string.IsNullOrWhiteSpace(request.Email)
                ? null
                : request.Email.Trim().ToLowerInvariant(),
            InviteCodeHash = HashCode(normalizedCode),
            Status = InvitationStatus.Pending,
            ExpiresAt = DateTime.UtcNow.AddDays(days)
        };

        _db.GroupInvitations.Add(invitation);

        await _db.SaveChangesAsync(cancellationToken);

        var inviteLink = $"ghar://join?code={Uri.EscapeDataString(formattedCode)}";

        if (!string.IsNullOrWhiteSpace(invitation.Email))
        {
            var targetUser = await _db.Users.FirstOrDefaultAsync(
                u => u.Email.ToLower() == invitation.Email && u.IsActive,
                cancellationToken);

            if (targetUser != null && targetUser.Id != user.Id)
            {
                await _notifications.DispatchAsync(
                    new[]
                    {
                        new NotificationDispatchItem(
                            targetUser.Id,
                            group.Id,
                            user.Id,
                            NotificationType.GroupInvite,
                            $"Invitation to join {group.Name}",
                            $"{user.FullName} invited you to join {group.Name}. Use code {formattedCode}.",
                            "Invitation",
                            invitation.Id,
                            "/scan-invite")
                    },
                    cancellationToken);
            }
        }

        // The original code is returned only once.
        return Ok(new
        {
            message = "Invitation created successfully.",
            invitation.Id,
            GroupName = group.Name,
            InviteCode = formattedCode,
            InviteLink = inviteLink,
            invitation.Email,
            invitation.ExpiresAt
        });
    }

    // POST: api/groups/{groupId}/invitations/{invitationId}/revoke
    [HttpPost("{groupId:guid}/invitations/{invitationId:guid}/revoke")]
    public async Task<IActionResult> RevokeInvitation(
        Guid groupId,
        Guid invitationId,
        CancellationToken cancellationToken)
    {
        var user = await GetCurrentUserAsync(cancellationToken);
        if (user == null)
            return Unauthorized("User profile not found. Sync your account first.");

        var membership = await _db.GroupMemberships.FirstOrDefaultAsync(
            x => x.GroupId == groupId && x.UserId == user.Id && x.IsActive,
            cancellationToken);

        if (membership == null)
            return Forbid();

        if (membership.Role != GroupRole.Owner &&
            membership.Role != GroupRole.Admin)
        {
            return Forbid();
        }

        var invitation = await _db.GroupInvitations.FirstOrDefaultAsync(
            x => x.Id == invitationId && x.GroupId == groupId,
            cancellationToken);

        if (invitation == null)
            return NotFound("Invitation not found.");

        if (invitation.Status != InvitationStatus.Pending)
            return BadRequest("Only pending invitations can be revoked.");

        invitation.Status = InvitationStatus.Revoked;
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "Invitation revoked.",
            invitation.Id,
            Status = invitation.Status.ToString()
        });
    }

    private async Task<User?> GetCurrentUserAsync(
        CancellationToken cancellationToken)
    {
        var firebaseUid =
            User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (string.IsNullOrWhiteSpace(firebaseUid))
            return null;

        return await _db.Users.FirstOrDefaultAsync(
            x => x.FirebaseUid == firebaseUid && x.IsActive,
            cancellationToken);
    }

    private static string GenerateFormattedInviteCode()
    {
        Span<char> chars = stackalloc char[8];
        for (var i = 0; i < chars.Length; i++)
        {
            chars[i] = InviteAlphabet[RandomNumberGenerator.GetInt32(InviteAlphabet.Length)];
        }

        var raw = new string(chars);
        return $"GHR-{raw[..4]}-{raw[4..]}";
    }

    private static string NormalizeCode(string code)
    {
        return (code ?? string.Empty).Trim()
            .Replace("-", "")
            .Replace(" ", "")
            .ToUpperInvariant();
    }

    private static string HashCode(string code)
    {
        var bytes = SHA256.HashData(
            Encoding.UTF8.GetBytes(code));

        return Convert.ToHexString(bytes);
    }
}

public class CreateGroupRequest
{
    [Required]
    [StringLength(120, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(1000)]
    public string? Description { get; set; }

    [StringLength(40)]
    public string? GroupType { get; set; }

    [StringLength(10)]
    public string? Currency { get; set; }

    [StringLength(100)]
    public string? TimeZone { get; set; }

    [StringLength(2048)]
    public string? BackgroundPhotoUrl { get; set; }
}

public class UpdateGroupRequest
{
    [Required]
    [StringLength(120, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(1000)]
    public string? Description { get; set; }

    [StringLength(40)]
    public string? GroupType { get; set; }

    [StringLength(10)]
    public string? Currency { get; set; }

    [StringLength(100)]
    public string? TimeZone { get; set; }

    [StringLength(2048)]
    public string? BackgroundPhotoUrl { get; set; }

    public bool ClearBackgroundPhoto { get; set; }
}

public class JoinGroupRequest
{
    [Required]
    public string InviteCode { get; set; } = string.Empty;
}

public class CreateInvitationRequest
{
    [EmailAddress]
    [StringLength(320)]
    public string? Email { get; set; }

    [Range(1, 30)]
    public int? ExpiresInDays { get; set; } = 7;
}
