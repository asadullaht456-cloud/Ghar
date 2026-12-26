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

        var email = User.FindFirstValue("email");

        if (string.IsNullOrWhiteSpace(email))
            return BadRequest("Your Firebase account must have an email address.");

        var user = await _db.Users.FirstOrDefaultAsync(
            x => x.FirebaseUid == firebaseUid,
            cancellationToken);

        if (user == null)
        {
            var fullName = User.FindFirstValue("name");

            if (string.IsNullOrWhiteSpace(fullName))
                fullName = email.Split('@')[0];

            user = new User
            {
                FirebaseUid = firebaseUid,
                Email = email,
                FullName = fullName,
                ProfilePhotoUrl = User.FindFirstValue("picture")
            };

            _db.Users.Add(user);
        }
        else
        {
            user.Email = email;

            if (string.IsNullOrWhiteSpace(user.FullName))
                user.FullName = User.FindFirstValue("name") ?? email.Split('@')[0];

            if (string.IsNullOrWhiteSpace(user.ProfilePhotoUrl))
                user.ProfilePhotoUrl = User.FindFirstValue("picture");
        }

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
