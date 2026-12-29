using Ghar.Domain.Enums;

namespace Ghar.Domain.Entities;

public class Expense
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid GroupId { get; set; }
    public Guid PaidByUserId { get; set; }
    public Guid CreatedByUserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Category { get; set; } = "Shopping";
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "PKR";
    public SplitMethod SplitMethod { get; set; } = SplitMethod.Equal;
    public string SourceType { get; set; } = "Shopping";
    public Guid? SourceShoppingListId { get; set; }
    public Guid? SourceCheckoutId { get; set; }
    public string? ReceiptPhotoUrl { get; set; }
    public DateTime ExpenseDate { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public bool IsActive { get; set; } = true;
}
