using DotNetEnv;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Identity;
using MongoDB.Bson;
using MongoDB.Driver;
using Scalar.AspNetCore;

// 1. Declare builder first so it can be used for configuration and services
var builder = WebApplication.CreateBuilder(args);

// 2. Load environment variables from the solution root
Env.Load(Path.Combine(Directory.GetCurrentDirectory(), "../../.env"));
builder.Configuration.AddEnvironmentVariables();

// 3. Define CORS Policy for your local frontends (with AllowCredentials for auth cookies)
var AllowLocalFrontend = "_allowLocalFrontend";
builder.Services.AddCors(options =>
{
    options.AddPolicy(name: AllowLocalFrontend,
        policy =>
        {
            policy.WithOrigins(
                    "http://localhost:3000",
                    "http://localhost:5173",
                    "http://localhost:4200"
                )
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
});

// 4. Serialize MongoDB ObjectId cleanly as a 24-character hex string
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new ObjectIdJsonConverter());
});

// 5. Register TodoDb as a singleton
builder.Services.AddSingleton<TodoDb>();

// 6. Configure Cookie Authentication & Authorization
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "MyApi.Auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Events.OnRedirectToLogin = ctx =>
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
    });

builder.Services.AddOpenApi();
builder.Services.AddAuthorization();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.Title = "Domo Scalar UI";
        options.Theme = ScalarTheme.DeepSpace;
        options.DefaultHttpClient = new(ScalarTarget.CSharp, ScalarClient.HttpClient);
        options.CustomCss = "";
        options.ShowSidebar =true;
    });
}

// Enable CORS Middleware (CRITICAL: Must be placed before Auth & Endpoints)
app.UseCors(AllowLocalFrontend);

app.UseAuthentication();
app.UseAuthorization();

var passwordHasher = new PasswordHasher<AppUser>();

// Helper to extract the logged-in user's ObjectId from claims
static ObjectId GetCurrentUserId(ClaimsPrincipal principal)
{
    var idStr = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    return ObjectId.TryParse(idStr, out var id) ? id : ObjectId.Empty;
}

static async Task SignInUserAsync(HttpContext ctx, AppUser user)
{
    var claims = new List<Claim>
    {
        new(ClaimTypes.NameIdentifier, user.Id.ToString()),
        new(ClaimTypes.Email, user.Email),
        new(ClaimTypes.Name, user.FullName)
    };
    var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
    await ctx.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity));
}

// ==========================================
// 7. AUTHENTICATION ENDPOINTS (/api/auth)
// ==========================================
var authGroup = app.MapGroup("/api/auth").WithTags("Auth");

authGroup.MapPost("/register", async (RegisterRequest req, TodoDb db, HttpContext ctx) =>
{
    if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password))
        return Results.BadRequest(new { message = "Email and password are required." });

    var normalizedEmail = req.Email.Trim().ToLowerInvariant();
    var existing = await db.Users.Find(u => u.Email == normalizedEmail).FirstOrDefaultAsync();
    if (existing is not null)
        return Results.Conflict(new { message = "Email already registered." });

    var newUser = new AppUser
    {
        Id = ObjectId.GenerateNewId(),
        FullName = req.FullName.Trim(),
        Email = normalizedEmail,
        Role = ["user"]
    };
    newUser.PasswordHash = passwordHasher.HashPassword(newUser, req.Password);
    await db.Users.InsertOneAsync(newUser);

    await SignInUserAsync(ctx, newUser);
    return Results.Ok(new
    {
        user = new { id = newUser.Id, fullName = newUser.FullName, email = newUser.Email, role = newUser.Role },
        accessToken = "cookie-session",
        refreshToken = "cookie-session"
    });
});

authGroup.MapPost("/login", async (LoginRequest req, TodoDb db, HttpContext ctx) =>
{
    var normalizedEmail = req.Email.Trim().ToLowerInvariant();
    var user = await db.Users.Find(u => u.Email == normalizedEmail).FirstOrDefaultAsync();
    if (user is null)
        return Results.Unauthorized();

    var result = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, req.Password);
    if (result == PasswordVerificationResult.Failed)
        return Results.Unauthorized();

    await SignInUserAsync(ctx, user);
    return Results.Ok(new
    {
        user = new { id = user.Id, fullName = user.FullName, email = user.Email, role = user.Role },
        accessToken = "cookie-session",
        refreshToken = "cookie-session"
    });
});

authGroup.MapPost("/logout", async (HttpContext ctx) =>
{
    await ctx.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    return Results.Ok();
});

authGroup.MapGet("/me", async (ClaimsPrincipal principal, TodoDb db) =>
{
    var userId = GetCurrentUserId(principal);
    if (userId == ObjectId.Empty) return Results.Unauthorized();

    var user = await db.Users.Find(u => u.Id == userId).FirstOrDefaultAsync();
    if (user is null) return Results.Unauthorized();

    return Results.Ok(new
    {
        id = user.Id,
        fullName = user.FullName,
        email = user.Email,
        role = user.Role
    });
});

// ==========================================
// 8. USER-SCOPED TODOS ENDPOINTS (/api/todos)
// ==========================================
var todosGroup = app.MapGroup("/api/todos")
    .WithTags("Todos")
    .RequireAuthorization();

todosGroup.MapGet("/", async Task<Ok<List<Todo>>> (ClaimsPrincipal principal, TodoDb db) =>
{
    var userId = GetCurrentUserId(principal);
    var todos = await db.Todos.Find(t => t.UserId == userId).ToListAsync();
    return TypedResults.Ok(todos);
})
.WithName("GetAllTodos");

todosGroup.MapGet("/{id}", async Task<Results<Ok<Todo>, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Todo ID format.");

    var userId = GetCurrentUserId(principal);
    var todo = await db.Todos.Find(t => t.Id == objectId && t.UserId == userId).FirstOrDefaultAsync();
    return todo is not null
        ? TypedResults.Ok(todo)
        : TypedResults.NotFound();
})
.WithName("GetTodoById");

todosGroup.MapPost("/", async Task<Created<Todo>> (Todo todo, ClaimsPrincipal principal, TodoDb db) =>
{
    todo.Id = ObjectId.GenerateNewId();
    todo.UserId = GetCurrentUserId(principal);
    await db.Todos.InsertOneAsync(todo);
    return TypedResults.Created($"/api/todos/{todo.Id}", todo);
})
.WithName("CreateTodo");

todosGroup.MapPut("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, Todo inputTodo, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Todo ID format.");

    var userId = GetCurrentUserId(principal);
    inputTodo.Id = objectId;
    inputTodo.UserId = userId;

    var result = await db.Todos.ReplaceOneAsync(t => t.Id == objectId && t.UserId == userId, inputTodo);
    return result.MatchedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
})
.WithName("UpdateTodo");

todosGroup.MapDelete("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Todo ID format.");

    var userId = GetCurrentUserId(principal);
    var result = await db.Todos.DeleteOneAsync(t => t.Id == objectId && t.UserId == userId);
    return result.DeletedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
})
.WithName("DeleteTodo");

// ==========================================
// 9. USER-SCOPED CONTACTS ENDPOINTS (/api/contacts)
// ==========================================
var contactsGroup = app.MapGroup("/api/contacts")
    .WithTags("Contacts")
    .RequireAuthorization();

contactsGroup.MapGet("/", async Task<Ok<List<Contact>>> (ClaimsPrincipal principal, TodoDb db) =>
{
    var userId = GetCurrentUserId(principal);
    var contacts = await db.Contacts.Find(c => c.UserId == userId)
                                    .SortBy(c => c.LastName)
                                    .ToListAsync();
    return TypedResults.Ok(contacts);
})
.WithName("GetAllContacts");

contactsGroup.MapGet("/{id}", async Task<Results<Ok<Contact>, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Contact ID format.");

    var userId = GetCurrentUserId(principal);
    var contact = await db.Contacts.Find(c => c.Id == objectId && c.UserId == userId).FirstOrDefaultAsync();
    return contact is not null
        ? TypedResults.Ok(contact)
        : TypedResults.NotFound();
})
.WithName("GetContactById");

contactsGroup.MapPost("/", async Task<Created<Contact>> (Contact contact, ClaimsPrincipal principal, TodoDb db) =>
{
    contact.Id = ObjectId.GenerateNewId();
    contact.UserId = GetCurrentUserId(principal);
    await db.Contacts.InsertOneAsync(contact);
    return TypedResults.Created($"/api/contacts/{contact.Id}", contact);
})
.WithName("CreateContact");

contactsGroup.MapPut("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, Contact inputContact, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
    {
        return TypedResults.BadRequest("Invalid Contact ID format.");
    }

    var userId = GetCurrentUserId(principal);
    inputContact.Id = objectId;
    inputContact.UserId = userId;

    var result = await db.Contacts.ReplaceOneAsync(c => c.Id == objectId && c.UserId == userId, inputContact);
    return result.MatchedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
})
.WithName("UpdateContact");

contactsGroup.MapDelete("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
    {
        return TypedResults.BadRequest("Invalid Contact ID format.");
    }

    var userId = GetCurrentUserId(principal);
    var result = await db.Contacts.DeleteOneAsync(c => c.Id == objectId && c.UserId == userId);
    return result.DeletedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
})
.WithName("DeleteContact");

app.Run();

// Auth Request DTOs
public record RegisterRequest(string FullName, string Email, string Password);
public record LoginRequest(string Email, string Password);

// Custom JSON Converter so ObjectId outputs as "6735..." instead of an internal BSON object
public sealed class ObjectIdJsonConverter : JsonConverter<ObjectId>
{
    public override ObjectId Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var value = reader.GetString();
        return ObjectId.TryParse(value, out var id) ? id : ObjectId.Empty;
    }

    public override void Write(Utf8JsonWriter writer, ObjectId value, JsonSerializerOptions options)
    {
        writer.WriteStringValue(value.ToString());
    }
}
