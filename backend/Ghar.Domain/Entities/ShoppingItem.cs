using Ghar.Domain.Enums;

namespace Ghar.Domain.Entities;

public class ShoppingItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ShoppingListId { get; set; }
    public Guid GroupId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? PhotoUrl { get; set; }
    public decimal Quantity { get; set; } = 1m;
    public string Unit { get; set; } = "pcs";
    public decimal? EstimatedPrice { get; set; }
    public decimal? ActualQuantity { get; set; }
    public decimal? ActualPrice { get; set; }
    public string Category { get; set; } = "Other";
    public ShoppingItemPriority Priority { get; set; } = ShoppingItemPriority.Normal;
    public ShoppingItemStatus Status { get; set; } = ShoppingItemStatus.Needed;
    public bool IsUnplanned { get; set; }
    public Guid AddedByUserId { get; set; }
    public Guid? AssignedShopperUserId { get; set; }
    public Guid? PurchasedByUserId { get; set; }
    public DateTime? DueDate { get; set; }
    public string? Notes { get; set; }
    public Guid? CheckoutId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? PurchasedAt { get; set; }
}
