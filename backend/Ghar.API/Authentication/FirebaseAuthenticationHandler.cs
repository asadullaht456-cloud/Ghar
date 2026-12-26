using System.Security.Claims;
using System.Text.Encodings.Web;
using FirebaseAdmin.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Ghar.API.Authentication;

public class FirebaseAuthenticationHandler
    : AuthenticationHandler<AuthenticationSchemeOptions>
{
    private readonly FirebaseAuth _firebaseAuth;

    public FirebaseAuthenticationHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder,
        FirebaseAuth firebaseAuth)
        : base(options, logger, encoder)
    {
        _firebaseAuth = firebaseAuth;
    }

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var authorization = Request.Headers.Authorization.ToString();

        if (string.IsNullOrWhiteSpace(authorization) ||
            !authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return AuthenticateResult.NoResult();
        }

        var idToken = authorization["Bearer ".Length..].Trim();

        try
        {
            var firebaseToken = await _firebaseAuth.VerifyIdTokenAsync(idToken);

            var claims = firebaseToken.Claims
                .Select(x => new Claim(x.Key, x.Value?.ToString() ?? string.Empty))
                .ToList();

            claims.Add(new Claim(ClaimTypes.NameIdentifier, firebaseToken.Uid));

            var identity = new ClaimsIdentity(
                claims,
                Scheme.Name,
                "name",
                "role");

            var principal = new ClaimsPrincipal(identity);
            var ticket = new AuthenticationTicket(principal, Scheme.Name);

            return AuthenticateResult.Success(ticket);
        }
        catch (Exception exception)
        {
            Logger.LogWarning(
                "Firebase token verification failed: {Message}",
                exception.Message);

            return AuthenticateResult.Fail("Invalid Firebase ID token.");
        }
    }
}
