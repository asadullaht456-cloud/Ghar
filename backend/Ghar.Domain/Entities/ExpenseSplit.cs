namespace Ghar.Domain.Entities;

public class ExpenseSplit
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ExpenseId { get; set; }
    public Guid UserId { get; set; }
    public decimal Amount { get; set; }
    public decimal? Percentage { get; set; }
    public decimal? QuantityWeight { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
