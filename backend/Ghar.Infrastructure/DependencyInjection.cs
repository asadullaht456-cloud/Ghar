using FirebaseAdmin;
using FirebaseAdmin.Auth;
using Google.Apis.Auth.OAuth2;
using Ghar.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Ghar.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString =
            configuration.GetConnectionString("GharDatabase")
            ?? throw new InvalidOperationException(
                "GharDatabase connection string is missing.");

        services.AddDbContext<GharDbContext>(options =>
            options.UseNpgsql(connectionString));

        services.AddSingleton<FirebaseAuth>(_ =>
        {
            var projectId = configuration["Firebase:ProjectId"];
            var credentialsPath = configuration["Firebase:CredentialsPath"];

            if (string.IsNullOrWhiteSpace(projectId))
                throw new InvalidOperationException("Firebase ProjectId is missing.");

            if (string.IsNullOrWhiteSpace(credentialsPath) ||
                !File.Exists(credentialsPath))
                throw new InvalidOperationException(
                    "Firebase credentials file was not found.");

            var firebaseApp = FirebaseApp.Create(
                new AppOptions
                {
                    Credential = GoogleCredential.FromFile(credentialsPath),
                    ProjectId = projectId
                },
                "GHAR");

            return FirebaseAuth.GetAuth(firebaseApp);
        });

        return services;
    }
}
