using Ghar.Domain.Enums;

namespace Ghar.Domain.Entities;

public class ShoppingCheckout
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ShoppingListId { get; set; }
    public Guid GroupId { get; set; }
    public Guid PaidByUserId { get; set; }
    public Guid CheckedOutByUserId { get; set; }
    public Guid ExpenseId { get; set; }
    public decimal ItemsSubtotal { get; set; }
    public decimal DeliveryCharge { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal ExtraCharges { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal FinalTotal { get; set; }
    public SplitMethod SplitMethod { get; set; } = SplitMethod.Equal;
    public string? ReceiptPhotoUrl { get; set; }
    public string? Notes { get; set; }
    public DateTime CheckedOutAt { get; set; } = DateTime.UtcNow;
}
