namespace Ghar.Domain.Entities;

public class ShoppingCheckoutItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ShoppingCheckoutId { get; set; }
    public Guid? ShoppingItemId { get; set; }
    public string Name { get; set; } = string.Empty;
    public decimal Quantity { get; set; } = 1m;
    public string Unit { get; set; } = "pcs";
    public decimal Price { get; set; }
    public string? BeneficiaryUserIdsJson { get; set; }
}
