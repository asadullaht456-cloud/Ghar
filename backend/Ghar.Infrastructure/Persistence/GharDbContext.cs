using Ghar.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Ghar.Infrastructure.Persistence;

public class GharDbContext : DbContext
{
    public GharDbContext(DbContextOptions<GharDbContext> options)
        : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Group> Groups => Set<Group>();
    public DbSet<GroupMembership> GroupMemberships => Set<GroupMembership>();
    public DbSet<GroupInvitation> GroupInvitations => Set<GroupInvitation>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // USER
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.FirebaseUid)
                .HasMaxLength(128)
                .IsRequired();

            entity.HasIndex(x => x.FirebaseUid)
                .IsUnique();

            entity.Property(x => x.Email)
                .HasMaxLength(320)
                .IsRequired();

            entity.HasIndex(x => x.Email)
                .IsUnique();

            entity.Property(x => x.FullName)
                .HasMaxLength(150)
                .IsRequired();

            entity.Property(x => x.ProfilePhotoUrl)
                .HasMaxLength(2048);
        });

        // GROUP
        modelBuilder.Entity<Group>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name)
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(x => x.Description)
                .HasMaxLength(1000);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => x.CreatedByUserId);
        });

        // GROUP MEMBERSHIP
        modelBuilder.Entity<GroupMembership>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Role)
                .HasConversion<string>()
                .HasMaxLength(30);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.GroupId, x.UserId })
                .IsUnique()
                .HasFilter("\"IsActive\" = TRUE");

            entity.HasIndex(x => x.UserId);
        });

        // GROUP INVITATION
        modelBuilder.Entity<GroupInvitation>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Email)
                .HasMaxLength(320);

            entity.Property(x => x.InviteCodeHash)
                .HasMaxLength(256)
                .IsRequired();

            entity.HasIndex(x => x.InviteCodeHash)
                .IsUnique();

            entity.Property(x => x.Status)
                .HasConversion<string>()
                .HasMaxLength(30);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.InvitedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.GroupId, x.Status });
        });
    }
}
