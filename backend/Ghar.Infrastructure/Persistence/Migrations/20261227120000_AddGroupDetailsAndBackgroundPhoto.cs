using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ghar.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGroupDetailsAndBackgroundPhoto : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BackgroundPhotoUrl",
                table: "Groups",
                type: "character varying(2048)",
                maxLength: 2048,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Currency",
                table: "Groups",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "PKR");

            migrationBuilder.AddColumn<string>(
                name: "GroupType",
                table: "Groups",
                type: "character varying(40)",
                maxLength: 40,
                nullable: false,
                defaultValue: "Family");

            migrationBuilder.AddColumn<string>(
                name: "TimeZone",
                table: "Groups",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "UTC");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "BackgroundPhotoUrl",
                table: "Groups");

            migrationBuilder.DropColumn(
                name: "Currency",
                table: "Groups");

            migrationBuilder.DropColumn(
                name: "GroupType",
                table: "Groups");

            migrationBuilder.DropColumn(
                name: "TimeZone",
                table: "Groups");
        }
    }
}
