using Ghar.Domain.Enums;

namespace Ghar.Domain.Entities;

public class ShoppingList
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GroupId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public ShoppingListStatus Status { get; set; } = ShoppingListStatus.Active;
    public Guid CreatedByUserId { get; set; }
    public Guid? AssignedShopperUserId { get; set; }
    public DateTime? DueDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public string? LastActivityText { get; set; }
    public DateTime? LastActivityAt { get; set; }
    public bool IsActive { get; set; } = true;
}
