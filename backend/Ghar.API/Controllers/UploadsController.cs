using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Ghar.API.Controllers;

[ApiController]
[Route("api/uploads")]
[Authorize]
public class UploadsController : ControllerBase
{
    private const long MaxFileSizeBytes = 5 * 1024 * 1024;
    private static readonly HashSet<string> AllowedExtensions =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg",
            ".jpeg",
            ".png",
            ".webp"
        };

    private static readonly HashSet<string> AllowedCategories =
        new(StringComparer.OrdinalIgnoreCase)
        {
            "profiles",
            "groups",
            "shopping",
            "receipts"
        };

    private readonly IWebHostEnvironment _environment;

    public UploadsController(IWebHostEnvironment environment)
    {
        _environment = environment;
    }

    [HttpPost]
    [RequestSizeLimit(MaxFileSizeBytes)]
    public async Task<IActionResult> UploadImage(
        IFormFile? file,
        [FromQuery] string category = "profiles",
        CancellationToken cancellationToken = default)
    {
        if (file == null || file.Length == 0)
            return BadRequest("Please select an image file to upload.");

        if (file.Length > MaxFileSizeBytes)
            return BadRequest("Image size must be 5 MB or smaller.");

        var extension = ResolveExtension(file.FileName, file.ContentType);
        if (string.IsNullOrWhiteSpace(extension))
            return BadRequest("Only JPG, PNG, and WebP images are supported.");

        var directory = EnsureCategoryDirectory(category, out var safeCategory);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        var filePath = Path.Combine(directory, fileName);

        await using (var stream = System.IO.File.Create(filePath))
        {
            await file.CopyToAsync(stream, cancellationToken);
        }

        return Ok(new
        {
            url = $"/uploads/{safeCategory}/{fileName}"
        });
    }

    [HttpPost("base64")]
    [RequestSizeLimit(8 * 1024 * 1024)]
    public async Task<IActionResult> UploadBase64Image(
        [FromBody] Base64UploadRequest request,
        [FromQuery] string category = "profiles",
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Base64Data))
            return BadRequest("Image data is required.");

        var rawBase64 = request.Base64Data.Trim();
        var inferredMime = request.MimeType;

        if (rawBase64.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
        {
            var commaIndex = rawBase64.IndexOf(',');
            if (commaIndex <= 0)
                return BadRequest("Invalid image data URI.");

            var header = rawBase64[5..commaIndex];
            var semiIndex = header.IndexOf(';');
            if (semiIndex > 0)
                inferredMime = header[..semiIndex];

            rawBase64 = rawBase64[(commaIndex + 1)..];
        }

        byte[] bytes;
        try
        {
            bytes = Convert.FromBase64String(rawBase64);
        }
        catch (FormatException)
        {
            return BadRequest("Invalid image data format.");
        }

        if (bytes.Length == 0)
            return BadRequest("Please select an image file to upload.");

        if (bytes.Length > MaxFileSizeBytes)
            return BadRequest("Image size must be 5 MB or smaller.");

        var extension = ResolveExtension(request.FileName, inferredMime);
        if (string.IsNullOrWhiteSpace(extension))
            return BadRequest("Only JPG, PNG, and WebP images are supported.");

        var directory = EnsureCategoryDirectory(category, out var safeCategory);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        var filePath = Path.Combine(directory, fileName);

        await System.IO.File.WriteAllBytesAsync(filePath, bytes, cancellationToken);

        return Ok(new
        {
            url = $"/uploads/{safeCategory}/{fileName}"
        });
    }

    private string EnsureCategoryDirectory(string category, out string safeCategory)
    {
        safeCategory = AllowedCategories.Contains(category)
            ? category.ToLowerInvariant()
            : "profiles";

        var directory = Path.Combine(
            _environment.ContentRootPath,
            "Uploads",
            safeCategory);

        Directory.CreateDirectory(directory);
        return directory;
    }

    private static string ResolveExtension(string? fileName, string? contentType)
    {
        var extension = Path.GetExtension(fileName ?? string.Empty);
        if (!string.IsNullOrWhiteSpace(extension) &&
            AllowedExtensions.Contains(extension))
        {
            return extension.ToLowerInvariant();
        }

        return (contentType ?? string.Empty).ToLowerInvariant() switch
        {
            "image/png" => ".png",
            "image/webp" => ".webp",
            "image/jpeg" or "image/jpg" => ".jpg",
            _ => string.Empty
        };
    }
}

public class Base64UploadRequest
{
    [Required]
    public string Base64Data { get; set; } = string.Empty;

    [StringLength(100)]
    public string? MimeType { get; set; }

    [StringLength(260)]
    public string? FileName { get; set; }
}
