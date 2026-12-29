namespace Ghar.Domain.Entities;

public class NotificationPreference
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public bool InAppEnabled { get; set; } = true;
    public bool PushEnabled { get; set; } = true;
    public bool EmailEnabled { get; set; } = true;
    public bool GroupInvitesEnabled { get; set; } = true;
    public bool ShoppingUpdatesEnabled { get; set; } = true;
    public bool ShoppingAssignmentsEnabled { get; set; } = true;
    public bool CheckoutExpenseEnabled { get; set; } = true;
    public bool SettlementsEnabled { get; set; } = true;
    public bool BudgetsEnabled { get; set; } = true;
    public bool TasksEnabled { get; set; } = true;
    public bool InventoryEnabled { get; set; } = true;
    public bool AnnouncementsEnabled { get; set; } = true;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
