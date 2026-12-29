namespace Ghar.Domain.Entities;

public class Group
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string GroupType { get; set; } = "Family";
    public string Currency { get; set; } = "PKR";
    public string TimeZone { get; set; } = "UTC";
    public string? BackgroundPhotoUrl { get; set; }
    public Guid CreatedByUserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsActive { get; set; } = true;
}
