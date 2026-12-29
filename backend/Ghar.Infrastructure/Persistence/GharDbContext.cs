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
    public DbSet<ShoppingList> ShoppingLists => Set<ShoppingList>();
    public DbSet<ShoppingItem> ShoppingItems => Set<ShoppingItem>();
    public DbSet<ShoppingCheckout> ShoppingCheckouts => Set<ShoppingCheckout>();
    public DbSet<ShoppingCheckoutItem> ShoppingCheckoutItems => Set<ShoppingCheckoutItem>();
    public DbSet<Expense> Expenses => Set<Expense>();
    public DbSet<ExpenseSplit> ExpenseSplits => Set<ExpenseSplit>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<UserDeviceToken> UserDeviceTokens => Set<UserDeviceToken>();
    public DbSet<NotificationPreference> NotificationPreferences => Set<NotificationPreference>();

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

            entity.Property(x => x.GroupType)
                .HasMaxLength(40)
                .HasDefaultValue("Family")
                .IsRequired();

            entity.Property(x => x.Currency)
                .HasMaxLength(10)
                .HasDefaultValue("PKR")
                .IsRequired();

            entity.Property(x => x.TimeZone)
                .HasMaxLength(100)
                .HasDefaultValue("UTC")
                .IsRequired();

            entity.Property(x => x.BackgroundPhotoUrl)
                .HasMaxLength(2048);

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

        // SHOPPING LIST
        modelBuilder.Entity<ShoppingList>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name)
                .HasMaxLength(120)
                .IsRequired();

            entity.Property(x => x.Description)
                .HasMaxLength(1000);

            entity.Property(x => x.Status)
                .HasConversion<string>()
                .HasMaxLength(30);

            entity.Property(x => x.LastActivityText)
                .HasMaxLength(300);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.AssignedShopperUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.GroupId, x.Status, x.IsActive });
        });

        // SHOPPING ITEM
        modelBuilder.Entity<ShoppingItem>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name)
                .HasMaxLength(150)
                .IsRequired();

            entity.Property(x => x.Description)
                .HasMaxLength(500);

            entity.Property(x => x.PhotoUrl)
                .HasMaxLength(2048);

            entity.Property(x => x.Quantity)
                .HasPrecision(18, 3);

            entity.Property(x => x.Unit)
                .HasMaxLength(30)
                .HasDefaultValue("pcs")
                .IsRequired();

            entity.Property(x => x.EstimatedPrice)
                .HasPrecision(18, 2);

            entity.Property(x => x.ActualQuantity)
                .HasPrecision(18, 3);

            entity.Property(x => x.ActualPrice)
                .HasPrecision(18, 2);

            entity.Property(x => x.Category)
                .HasMaxLength(60)
                .HasDefaultValue("Other")
                .IsRequired();

            entity.Property(x => x.Priority)
                .HasConversion<string>()
                .HasMaxLength(20);

            entity.Property(x => x.Status)
                .HasConversion<string>()
                .HasMaxLength(20);

            entity.Property(x => x.Notes)
                .HasMaxLength(500);

            entity.HasOne<ShoppingList>()
                .WithMany()
                .HasForeignKey(x => x.ShoppingListId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.AddedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.AssignedShopperUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.PurchasedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.ShoppingListId, x.Status });
            entity.HasIndex(x => x.GroupId);
        });

        // EXPENSE
        modelBuilder.Entity<Expense>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Title)
                .HasMaxLength(150)
                .IsRequired();

            entity.Property(x => x.Description)
                .HasMaxLength(1000);

            entity.Property(x => x.Category)
                .HasMaxLength(60)
                .HasDefaultValue("Shopping")
                .IsRequired();

            entity.Property(x => x.Amount)
                .HasPrecision(18, 2);

            entity.Property(x => x.Currency)
                .HasMaxLength(10)
                .HasDefaultValue("PKR")
                .IsRequired();

            entity.Property(x => x.SplitMethod)
                .HasConversion<string>()
                .HasMaxLength(30);

            entity.Property(x => x.SourceType)
                .HasMaxLength(30)
                .HasDefaultValue("Shopping")
                .IsRequired();

            entity.Property(x => x.ReceiptPhotoUrl)
                .HasMaxLength(2048);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.PaidByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.GroupId, x.ExpenseDate });
        });

        // EXPENSE SPLIT
        modelBuilder.Entity<ExpenseSplit>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Amount)
                .HasPrecision(18, 2);

            entity.Property(x => x.Percentage)
                .HasPrecision(7, 4);

            entity.Property(x => x.QuantityWeight)
                .HasPrecision(18, 3);

            entity.HasOne<Expense>()
                .WithMany()
                .HasForeignKey(x => x.ExpenseId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.ExpenseId, x.UserId })
                .IsUnique();
        });

        // SHOPPING CHECKOUT
        modelBuilder.Entity<ShoppingCheckout>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.ItemsSubtotal)
                .HasPrecision(18, 2);

            entity.Property(x => x.DeliveryCharge)
                .HasPrecision(18, 2);

            entity.Property(x => x.TaxAmount)
                .HasPrecision(18, 2);

            entity.Property(x => x.ExtraCharges)
                .HasPrecision(18, 2);

            entity.Property(x => x.DiscountAmount)
                .HasPrecision(18, 2);

            entity.Property(x => x.FinalTotal)
                .HasPrecision(18, 2);

            entity.Property(x => x.SplitMethod)
                .HasConversion<string>()
                .HasMaxLength(30);

            entity.Property(x => x.ReceiptPhotoUrl)
                .HasMaxLength(2048);

            entity.Property(x => x.Notes)
                .HasMaxLength(500);

            entity.HasOne<ShoppingList>()
                .WithMany()
                .HasForeignKey(x => x.ShoppingListId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.PaidByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.CheckedOutByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne<Expense>()
                .WithMany()
                .HasForeignKey(x => x.ExpenseId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(x => new { x.GroupId, x.ShoppingListId });
        });

        // SHOPPING CHECKOUT ITEM
        modelBuilder.Entity<ShoppingCheckoutItem>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name)
                .HasMaxLength(150)
                .IsRequired();

            entity.Property(x => x.Quantity)
                .HasPrecision(18, 3);

            entity.Property(x => x.Unit)
                .HasMaxLength(30)
                .IsRequired();

            entity.Property(x => x.Price)
                .HasPrecision(18, 2);

            entity.Property(x => x.BeneficiaryUserIdsJson)
                .HasMaxLength(4000);

            entity.HasOne<ShoppingCheckout>()
                .WithMany()
                .HasForeignKey(x => x.ShoppingCheckoutId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => x.ShoppingCheckoutId);
        });

        // NOTIFICATION
        modelBuilder.Entity<Notification>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Type)
                .HasConversion<string>()
                .HasMaxLength(50);

            entity.Property(x => x.Title)
                .HasMaxLength(160)
                .IsRequired();

            entity.Property(x => x.Body)
                .HasMaxLength(600)
                .IsRequired();

            entity.Property(x => x.ReferenceType)
                .HasMaxLength(50);

            entity.Property(x => x.DeepLinkRoute)
                .HasMaxLength(300);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne<Group>()
                .WithMany()
                .HasForeignKey(x => x.GroupId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.ActorUserId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(x => new { x.UserId, x.IsRead, x.CreatedAt });
            entity.HasIndex(x => new { x.UserId, x.GroupId, x.CreatedAt });
        });

        // USER DEVICE TOKEN
        modelBuilder.Entity<UserDeviceToken>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Token)
                .HasMaxLength(512)
                .IsRequired();

            entity.Property(x => x.TokenType)
                .HasMaxLength(20)
                .HasDefaultValue("Expo")
                .IsRequired();

            entity.Property(x => x.Platform)
                .HasMaxLength(20)
                .HasDefaultValue("android")
                .IsRequired();

            entity.Property(x => x.DeviceName)
                .HasMaxLength(120);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.Token })
                .IsUnique();
        });

        // NOTIFICATION PREFERENCE
        modelBuilder.Entity<NotificationPreference>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.HasOne<User>()
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => x.UserId)
                .IsUnique();
        });
    }
}
