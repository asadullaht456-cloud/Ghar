
using System.Security.Claims;
using Ghar.Domain.Entities;
using Ghar.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Ghar.API.Controllers;

[ApiController]
[Route("api/auth")]
[Authorize]
public class AuthController : ControllerBase
{
    private readonly GharDbContext _db;

    public AuthController(GharDbContext db)
    {
        _db = db;
    }

    [HttpGet("me")]
    public async Task<IActionResult> GetMe(CancellationToken cancellationToken)
    {
        var firebaseUid = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (string.IsNullOrWhiteSpace(firebaseUid))
            return Unauthorized();

        var email = User.FindFirstValue("email")?.Trim();

        if (string.IsNullOrWhiteSpace(email))
            return BadRequest("Your Firebase account must have an email address.");

        var fullName = User.FindFirstValue("name");

        if (string.IsNullOrWhiteSpace(fullName))
            fullName = email.Split('@')[0];

        var photoUrl = User.FindFirstValue("picture");

        var user = await _db.Users.FirstOrDefaultAsync(
            x => x.FirebaseUid == firebaseUid,
            cancellationToken);

        if (user == null)
        {
            user = new User
            {
                FirebaseUid = firebaseUid,
                Email = email,
                FullName = fullName,
                ProfilePhotoUrl = photoUrl
            };

            _db.Users.Add(user);

            try
            {
                await _db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException)
            {
                // Another simultaneous request may have created this user.
                _db.Entry(user).State = EntityState.Detached;

                user = await _db.Users.FirstOrDefaultAsync(
                    x => x.FirebaseUid == firebaseUid,
                    cancellationToken);

                if (user == null)
                {
                    var emailAlreadyUsed = await _db.Users.AnyAsync(
                        x => x.Email.ToLower() == email.ToLower(),
                        cancellationToken);

                    if (emailAlreadyUsed)
                    {
                        return Conflict(
                            "This email address is already linked to another account.");
                    }

                    throw;
                }
            }
        }

        user.Email = email;

        if (string.IsNullOrWhiteSpace(user.FullName))
            user.FullName = fullName;

        if (string.IsNullOrWhiteSpace(user.ProfilePhotoUrl))
            user.ProfilePhotoUrl = photoUrl;

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            user.Id,
            user.FirebaseUid,
            user.Email,
            user.FullName,
            user.ProfilePhotoUrl,
            user.CreatedAt,
            user.IsActive
        });
    }
}
