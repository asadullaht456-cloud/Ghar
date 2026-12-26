
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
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
    private readonly GharDbContext _db;

    public GroupsController(GharDbContext db)
    {
        _db = db;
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
        house.CreatedAt,
        membership.Role,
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
            Role = membership.Role.ToString()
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

        return Ok(new
        {
            message = "You joined the house successfully.",
            group.Id,
            group.Name,
            Role = GroupRole.Member.ToString()
        });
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

        var groupExists = await _db.Groups.AnyAsync(
            x => x.Id == groupId && x.IsActive,
            cancellationToken);

        if (!groupExists)
            return NotFound("House not found.");

        var days = request.ExpiresInDays ?? 7;

        if (days < 1 || days > 30)
            return BadRequest("Invitation expiry must be between 1 and 30 days.");

        var inviteCode = Convert.ToHexString(
            RandomNumberGenerator.GetBytes(24));

        var invitation = new GroupInvitation
        {
            GroupId = groupId,
            InvitedByUserId = user.Id,
            Email = string.IsNullOrWhiteSpace(request.Email)
                ? null
                : request.Email.Trim().ToLowerInvariant(),
            InviteCodeHash = HashCode(inviteCode),
            Status = InvitationStatus.Pending,
            ExpiresAt = DateTime.UtcNow.AddDays(days)
        };

        _db.GroupInvitations.Add(invitation);

        await _db.SaveChangesAsync(cancellationToken);

        // The original code is returned only once.
        return Ok(new
        {
            message = "Invitation created successfully.",
            invitation.Id,
            InviteCode = inviteCode,
            invitation.ExpiresAt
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

    private static string NormalizeCode(string code)
    {
        return code.Trim()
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
