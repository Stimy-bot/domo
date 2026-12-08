// apps/my_api/Program.cs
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
using Resend;
using Twilio.Clients;
using Twilio.Rest.Api.V2010.Account;

Env.TraversePath().Load();

// ==========================================
// 1. Declare builder first so it can be used for configuration and services
// ==========================================

var builder = WebApplication.CreateBuilder(args);

// ==========================================
// 2. Fail fast if MongoDB Atlas config is missing or empty
// ==========================================

var mongoUri = builder.Configuration["MongoDB:ConnectionString"];
if (string.IsNullOrWhiteSpace(mongoUri))
    throw new InvalidOperationException("MongoDB:ConnectionString is missing or empty in .env");

var dbName = builder.Configuration["MongoDB:DatabaseName"];
if (string.IsNullOrWhiteSpace(dbName))
    throw new InvalidOperationException("MongoDB:DatabaseName is missing or empty in .env");

// ==========================================
// 3. Load environment variables from the solution root
// ==========================================

Env.Load(Path.Combine(Directory.GetCurrentDirectory(), "../../.env"));
builder.Configuration.AddEnvironmentVariables();

// ==========================================
// 4. Define CORS Policy for your local frontends (with AllowCredentials for auth cookies)
// ==========================================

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

// ==========================================
// 5. Serialize MongoDB ObjectId cleanly as a 24-character hex string
// ==========================================

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new ObjectIdJsonConverter());
});

// 6. Register TodoDb as a singleton
builder.Services.AddSingleton<TodoDb>();
// ==========================================
// 7. Register Resend Client & Notification Service
// ==========================================

builder.Services.AddHttpClient<ResendClient>();
builder.Services.Configure<ResendClientOptions>(options =>
{
    options.ApiToken = builder.Configuration["RESEND_API_KEY"] ?? string.Empty;
});
builder.Services.AddTransient<IResend, ResendClient>();
builder.Services.AddTransient<INotificationService, NotificationService>();
builder.Services.AddSingleton<ITwilioRestClient>(serviceProvider =>
{
    var configuration = serviceProvider.GetRequiredService<IConfiguration>();
    var accountSid = configuration["TWILIO_ACCOUNT_SID"] ?? configuration["Twilio:AccountSid"];
    var authToken = configuration["TWILIO_AUTH_TOKEN"] ?? configuration["Twilio:AuthToken"];

    if (string.IsNullOrWhiteSpace(accountSid) || string.IsNullOrWhiteSpace(authToken))
        throw new InvalidOperationException("Twilio account SID and auth token are not configured.");

    return new TwilioRestClient(accountSid, authToken);
});

// =========================================
// 8. Configure Cookie Authentication & Authorization
// ==========================================

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "MyApi.Auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.IsEssential = true;
        options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.ExpireTimeSpan = TimeSpan.FromDays(7);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = ctx =>
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = ctx =>
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            return Task.CompletedTask;
        };
    });

builder.Services.AddOpenApi();
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("AdminOnly", policy => policy.RequireRole("admin", "superadmin", "Admin", "SuperAdmin"));
});

var app = builder.Build();

// Verify MongoDB Atlas connection on startup
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<TodoDb>();
    await db.Todos.Database.RunCommandAsync((Command<BsonDocument>)"{ping:1}");
    Console.WriteLine("✅ Connected to MongoDB Atlas!");
}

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
        options.ShowSidebar = true;
    });
}

// Enable CORS Middleware (CRITICAL: Must be placed before Auth & Endpoints)
app.UseCors(AllowLocalFrontend);

app.UseAuthentication();

app.Use(async (context, next) =>
{
    if (context.User.Identity?.IsAuthenticated == true)
    {
        var email = context.User.FindFirstValue(ClaimTypes.Email) ?? "Unknown";
        var roles = string.Join(", ", context.User.FindAll(ClaimTypes.Role).Select(r => r.Value));

        Console.WriteLine($"[AuthDebug] User: {email} | Roles: [{roles}]");
    }
    else
    {
        Console.WriteLine("[AuthDebug] Unauthenticated request");
    }

    await next();
});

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

    if (user.Role is not null)
    {
        foreach (var role in user.Role)
        {
            var normalizedRole = role.Trim().ToLowerInvariant();
            claims.Add(new Claim(ClaimTypes.Role, normalizedRole));
        }
    }
    var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
    await ctx.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity));
}

// ==========================================
// 9. AUTHENTICATION ENDPOINTS (/api/auth)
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

    var firstName = req.FirstName?.Trim() ?? string.Empty;
    var lastName = req.LastName?.Trim() ?? string.Empty;
    var fullName = $"{firstName} {lastName}".Trim();
    if (string.IsNullOrEmpty(fullName))
        fullName = normalizedEmail;

    DateTime? birthDate = null;
    if (!string.IsNullOrWhiteSpace(req.BirthDate) && DateTime.TryParse(req.BirthDate, out var dt))
    {
        birthDate = dt;
    }

    var now = DateTime.UtcNow;
    var newUser = new AppUser
    {
        Id = ObjectId.GenerateNewId(),
        FirstName = firstName,
        LastName = lastName,
        FullName = fullName,
        Email = normalizedEmail,
        Phone = req.Phone ?? string.Empty,
        Address = req.Address ?? string.Empty,
        City = req.City ?? string.Empty,
        State = req.State ?? string.Empty,
        ZipCode = req.ZipCode ?? string.Empty,
        Country = req.Country ?? string.Empty,
        Gender = req.Gender ?? string.Empty,
        Bio = req.Bio ?? string.Empty,
        BirthDate = birthDate,
        ProfilePictureUrl = req.ProfilePictureUrl ?? string.Empty,
        CreatedAt = now,
        UpdatedAt = now,
        IsActive = true,
        IsEmailVerified = false,
        IsPhoneVerified = false,
        Role = ["user"]
    };

    newUser.PasswordHash = passwordHasher.HashPassword(newUser, req.Password);
    await db.Users.InsertOneAsync(newUser);

    await SignInUserAsync(ctx, newUser);
    return Results.Ok(new
    {
        user = new
        {
            id = newUser.Id,
            fullName = newUser.FullName,
            email = newUser.Email,
            role = newUser.Role,
            profilePictureUrl = newUser.ProfilePictureUrl,
            phone = newUser.Phone,
            address = newUser.Address,
            city = newUser.City,
            state = newUser.State,
            zipCode = newUser.ZipCode,
            country = newUser.Country,
            gender = newUser.Gender,
            bio = newUser.Bio,
            birthDate = newUser.BirthDate,
            isActive = newUser.IsActive,
            isEmailVerified = newUser.IsEmailVerified,
            isPhoneVerified = newUser.IsPhoneVerified,
            createdAt = newUser.CreatedAt,
            updatedAt = newUser.UpdatedAt
        },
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
        user = new
        {
            id = user.Id,
            fullName = user.FullName,
            email = user.Email,
            role = user.Role,
            profilePictureUrl = user.ProfilePictureUrl,
            phone = user.Phone,
            address = user.Address,
            city = user.City,
            state = user.State,
            zipCode = user.ZipCode,
            country = user.Country,
            gender = user.Gender,
            bio = user.Bio,
            birthDate = user.BirthDate,
            isActive = user.IsActive,
            isEmailVerified = user.IsEmailVerified,
            isPhoneVerified = user.IsPhoneVerified,
            createdAt = user.CreatedAt,
            updatedAt = user.UpdatedAt
        },
        accessToken = "cookie-session",
        refreshToken = "cookie-session"
    });
});

authGroup.MapPost("/logout", async (HttpContext ctx) =>
{
    await ctx.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    return Results.Ok();
});

authGroup.MapGet("/user", async (ClaimsPrincipal principal, TodoDb db) =>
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
        role = user.Role,
        profilePictureUrl = user.ProfilePictureUrl,
        phone = user.Phone,
        address = user.Address,
        city = user.City,
        state = user.State,
        zipCode = user.ZipCode,
        country = user.Country,
        gender = user.Gender,
        bio = user.Bio,
        birthDate = user.BirthDate,
        isActive = user.IsActive,
        isEmailVerified = user.IsEmailVerified,
        isPhoneVerified = user.IsPhoneVerified,
        createdAt = user.CreatedAt,
        updatedAt = user.UpdatedAt
    });
});

authGroup.MapGet("/debug-claims", (ClaimsPrincipal principal) =>
{
    var isAuthenticated = principal.Identity?.IsAuthenticated ?? false;
    var authType = principal.Identity?.AuthenticationType;

    var claims = principal.Claims.Select(c => new
    {
        c.Type,
        c.Value
    }).ToList();

    var roles = principal.Claims
            .Where(c => c.Type == ClaimTypes.Role || c.Type.EndsWith("/role", StringComparison.OrdinalIgnoreCase) || c.Type == "role")
            .Select(c => c.Value)
            .Distinct()
            .ToList();

    return Results.Ok(new
    {
        isAuthenticated,
        authType,
        totalClaims = claims.Count,
        roles,
        claims
    });
}).RequireAuthorization();

// ==========================================
// 10. USER-SCOPED USERS ENDPOINTS (/api/users)
// ==========================================
var usersGroup = app.MapGroup("/api/users")
    .WithTags("Users")
    .RequireAuthorization();

usersGroup.MapGet("/", async (TodoDb db) =>
{
    var users = await db.Users.Find(_ => true).ToListAsync();

    var result = users.Select(u => new
    {
        id = u.Id,
        firstName = u.FirstName,
        lastName = u.LastName,
        fullName = u.FullName,
        email = u.Email,
        role = u.Role,
        profilePictureUrl = u.ProfilePictureUrl,
        phone = u.Phone,
        address = u.Address,
        city = u.City,
        state = u.State,
        zipCode = u.ZipCode,
        country = u.Country,
        gender = u.Gender,
        bio = u.Bio,
        birthDate = u.BirthDate,
        isActive = u.IsActive,
        isEmailVerified = u.IsEmailVerified,
        isPhoneVerified = u.IsPhoneVerified,
        createdAt = u.CreatedAt,
        updatedAt = u.UpdatedAt
    });

    return Results.Ok(result);
});

usersGroup.MapPut("/{id}", async Task<IResult> (string id, UpdateUserRequest req, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return Results.BadRequest(new { message = "Invalid User ID format." });

    var currentUserId = GetCurrentUserId(principal);
    if (currentUserId != objectId)
        return Results.BadRequest(new { message = "You can only update your own profile." });

    var user = await db.Users.Find(u => u.Id == objectId).FirstOrDefaultAsync();
    if (user is null)
        return Results.NotFound(new { message = "User not found." });

    var updateBuilder = Builders<AppUser>.Update;
    var updates = new List<UpdateDefinition<AppUser>>
    {
        updateBuilder.Set(u => u.UpdatedAt, DateTime.UtcNow)
    };

    if (!string.IsNullOrWhiteSpace(req.FirstName))
        updates.Add(updateBuilder.Set(u => u.FirstName, req.FirstName.Trim()));

    if (!string.IsNullOrWhiteSpace(req.LastName))
        updates.Add(updateBuilder.Set(u => u.LastName, req.LastName.Trim()));

    if (!string.IsNullOrWhiteSpace(req.FirstName) || !string.IsNullOrWhiteSpace(req.LastName))
    {
        var fName = req.FirstName?.Trim() ?? user.FirstName;
        var lName = req.LastName?.Trim() ?? user.LastName;
        updates.Add(updateBuilder.Set(u => u.FullName, $"{fName} {lName}".Trim()));
    }

    if (!string.IsNullOrWhiteSpace(req.Phone))
        updates.Add(updateBuilder.Set(u => u.Phone, new string(req.Phone.Where(char.IsDigit).ToArray())));

    if (!string.IsNullOrWhiteSpace(req.Bio))
        updates.Add(updateBuilder.Set(u => u.Bio, req.Bio));

    if (!string.IsNullOrWhiteSpace(req.Gender))
        updates.Add(updateBuilder.Set(u => u.Gender, req.Gender));

    if (req.BirthDate.HasValue)
        updates.Add(updateBuilder.Set(u => u.BirthDate, req.BirthDate.Value));

    if (!string.IsNullOrWhiteSpace(req.ProfilePictureUrl))
        updates.Add(updateBuilder.Set(u => u.ProfilePictureUrl, req.ProfilePictureUrl));

    if (req.IsActive.HasValue)
        updates.Add(updateBuilder.Set(u => u.IsActive, req.IsActive.Value));

    // Uses the local `passwordHasher` variable declared above in Program.cs
    if (!string.IsNullOrWhiteSpace(req.Password))
    {
        var hashedPassword = passwordHasher.HashPassword(user, req.Password);
        updates.Add(updateBuilder.Set(u => u.PasswordHash, hashedPassword));
    }

    if (!string.IsNullOrWhiteSpace(req.Address)) updates.Add(updateBuilder.Set(u => u.Address, req.Address));
    if (!string.IsNullOrWhiteSpace(req.City)) updates.Add(updateBuilder.Set(u => u.City, req.City));
    if (!string.IsNullOrWhiteSpace(req.State)) updates.Add(updateBuilder.Set(u => u.State, req.State));
    if (!string.IsNullOrWhiteSpace(req.ZipCode)) updates.Add(updateBuilder.Set(u => u.ZipCode, req.ZipCode));
    if (!string.IsNullOrWhiteSpace(req.Country)) updates.Add(updateBuilder.Set(u => u.Country, req.Country));

    await db.Users.UpdateOneAsync(u => u.Id == objectId, updateBuilder.Combine(updates));

    var updatedUser = await db.Users.Find(u => u.Id == objectId).FirstOrDefaultAsync();
    if (updatedUser is null)
        return Results.NotFound();

    return Results.Ok(new
    {
        success = true,
        message = "Profile updated successfully",
        user = new
        {
            id = updatedUser.Id,
            firstName = updatedUser.FirstName,
            lastName = updatedUser.LastName,
            fullName = updatedUser.FullName,
            email = updatedUser.Email,
            role = updatedUser.Role,
            profilePictureUrl = updatedUser.ProfilePictureUrl,
            phone = updatedUser.Phone,
            address = updatedUser.Address,
            city = updatedUser.City,
            state = updatedUser.State,
            zipCode = updatedUser.ZipCode,
            country = updatedUser.Country,
            gender = updatedUser.Gender,
            bio = updatedUser.Bio,
            birthDate = updatedUser.BirthDate,
            isActive = updatedUser.IsActive,
            isEmailVerified = updatedUser.IsEmailVerified,
            isPhoneVerified = updatedUser.IsPhoneVerified,
            createdAt = updatedUser.CreatedAt,
            updatedAt = updatedUser.UpdatedAt
        }
    });
});

// ==========================================
// 11. USER-SCOPED TODOS ENDPOINTS (/api/todos)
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

todosGroup.MapPost("/", async Task<Results<Created<Todo>, BadRequest<string>>> (Todo todo, ClaimsPrincipal principal, TodoDb db) =>
{
    if (string.IsNullOrWhiteSpace(todo.Title))
        return TypedResults.BadRequest("Todo title is required.");

    todo.Id = ObjectId.GenerateNewId();
    todo.UserId = GetCurrentUserId(principal);
    todo.Description = todo.Description?.Trim() ?? string.Empty;

    await db.Todos.InsertOneAsync(todo);
    return TypedResults.Created($"/api/todos/{todo.Id}", todo);
})
.WithName("CreateTodo");

todosGroup.MapPut("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, Todo inputTodo, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Todo ID format.");

    if (string.IsNullOrWhiteSpace(inputTodo.Title))
        return TypedResults.BadRequest("Todo title is required.");

    var userId = GetCurrentUserId(principal);
    inputTodo.Id = objectId;
    inputTodo.UserId = userId;
    inputTodo.Description = inputTodo.Description?.Trim() ?? string.Empty;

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
// 12. USER-SCOPED CONTACTS ENDPOINTS (/api/contacts)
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

// ==========================================
// 13. MAIL / COMMUNICATION ENDPOINTS (/api)
// ==========================================
var mailGroup = app.MapGroup("/api")
    .WithTags("Mail");

mailGroup.MapPost("/sendMail", async (MailRequest req, INotificationService notifications) =>
{
    if (string.IsNullOrWhiteSpace(req.Email) && string.IsNullOrWhiteSpace(req.To))
        return Results.BadRequest(new { message = "Recipient email is required." });

    var recipient = req.Email ?? req.To!;
    var subject = req.Subject ?? "New Message from Domo App";
    var body = req.Message ?? req.Body ?? "<p>You have received a new comment or form submission.</p>";

    try
    {
        await notifications.SendEmailAsync(recipient, subject, body);
        return Results.Ok(new { success = true, message = "Email sent successfully." });
    }
    catch (Exception ex)
    {
        return Results.Problem($"Failed to send email: {ex.Message}");
    }
});

// ==========================================
// 14. SMS / COMMUNICATION ENDPOINTS (/api/sms)
// ==========================================
var smsGroup = app.MapGroup("/api/sms")
    .WithTags("SMS");

// A. Protected endpoint for sending texts from your app UI
smsGroup.MapPost("/send", async (SendSmsRequest req, IConfiguration config, ITwilioRestClient twilioClient) =>
{
    if (string.IsNullOrWhiteSpace(req.To) || string.IsNullOrWhiteSpace(req.Message))
        return Results.BadRequest(new { message = "Recipient phone number and message are required." });

    var fromNumber = config["TWILIO_PHONE_NUMBER"] ?? config["Twilio:PhoneNumber"];
    if (string.IsNullOrWhiteSpace(fromNumber))
        return Results.Problem("Twilio phone number is not configured.");

    try
    {
        var message = await MessageResource.CreateAsync(
            to: new Twilio.Types.PhoneNumber(req.To),
            from: new Twilio.Types.PhoneNumber(fromNumber),
            body: req.Message,
            client: twilioClient
        );

        return Results.Ok(new
        {
            success = true,
            sid = message.Sid,
            status = message.Status.ToString()
        });
    }
    catch (Exception ex)
    {
        return Results.Problem($"Failed to send SMS: {ex.Message}");
    }
}).RequireAuthorization(); // Keep only the send endpoint protected

// B. Public webhook endpoint for receiving incoming texts from Twilio
smsGroup.MapPost("/incoming", async (HttpContext ctx, TodoDb db) =>
{
    var form = await ctx.Request.ReadFormAsync();
    var from = form["From"];
    var body = form["Body"];

    // Process incoming text message here (e.g., save to MongoDB database)

    var twimlResponse = "<Response><Message>Thanks for your message!</Message></Response>";
    return Results.Content(twimlResponse, "application/xml");
});

// ==========================================
// 15. USER-SCOPED MARKERS ENDPOINTS (/api/markers)
// ==========================================
var markersGroup = app.MapGroup("/api/markers")
    .WithTags("Markers")
    .RequireAuthorization();

markersGroup.MapGet("/", async Task<Ok<List<Marker>>> (ClaimsPrincipal principal, TodoDb db) =>
{
    var userId = GetCurrentUserId(principal);
    var markers = await db.Markers.Find(m => m.UserId == userId).ToListAsync();

    // Optional: Seed a default marker if the user has none yet (matching your Fastify stub)
    if (markers.Count == 0)
    {
        var defaultMarker = new Marker
        {
            Id = ObjectId.GenerateNewId(),
            UserId = userId,
            Name = "First Marker",
            Position = new MarkerPosition { Lat = 38.885215, Lng = -76.956672 }
        };
        await db.Markers.InsertOneAsync(defaultMarker);
        markers.Add(defaultMarker);
    }

    return TypedResults.Ok(markers);
})
.WithName("GetAllMarkers");

markersGroup.MapGet("/{id}", async Task<Results<Ok<Marker>, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Marker ID format.");

    var userId = GetCurrentUserId(principal);
    var marker = await db.Markers.Find(m => m.Id == objectId && m.UserId == userId).FirstOrDefaultAsync();
    return marker is not null
        ? TypedResults.Ok(marker)
        : TypedResults.NotFound();
})
.WithName("GetMarkerById");

markersGroup.MapPost("/", async Task<Created<Marker>> (Marker marker, ClaimsPrincipal principal, TodoDb db) =>
{
    marker.Id = ObjectId.GenerateNewId();
    marker.UserId = GetCurrentUserId(principal);
    await db.Markers.InsertOneAsync(marker);
    return TypedResults.Created($"/api/markers/{marker.Id}", marker);
})
.WithName("CreateMarker");

markersGroup.MapPut("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, Marker inputMarker, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Marker ID format.");

    var userId = GetCurrentUserId(principal);
    inputMarker.Id = objectId;
    inputMarker.UserId = userId;

    var result = await db.Markers.ReplaceOneAsync(m => m.Id == objectId && m.UserId == userId, inputMarker);
    return result.MatchedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
})
.WithName("UpdateMarker");

markersGroup.MapDelete("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return TypedResults.BadRequest("Invalid Marker ID format.");

    var userId = GetCurrentUserId(principal);
    var result = await db.Markers.DeleteOneAsync(m => m.Id == objectId && m.UserId == userId);
    return result.DeletedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
})
.WithName("DeleteMarker");

// ==========================================
// 16. ADMIN USERS & CASCADE DELETE (/api/admin/users)
// ==========================================
var adminUsersGroup = app.MapGroup("/api/admin/users")
    .WithTags("Admin")
    .RequireAuthorization("AdminOnly");

adminUsersGroup.MapGet("/", async (ClaimsPrincipal principal, TodoDb db) =>
{
    var users = await db.Users.Find(_ => true).ToListAsync();
    var result = users.Select(u => new
    {
        id = u.Id,
        firstName = u.FirstName,
        lastName = u.LastName,
        fullName = u.FullName,
        email = u.Email,
        role = u.Role,
        profilePictureUrl = u.ProfilePictureUrl,
        phone = u.Phone,
        address = u.Address,
        city = u.City,
        state = u.State,
        zipCode = u.ZipCode,
        country = u.Country,
        gender = u.Gender,
        bio = u.Bio,
        birthDate = u.BirthDate,
        isActive = u.IsActive,
        isEmailVerified = u.IsEmailVerified,
        isPhoneVerified = u.IsPhoneVerified,
        createdAt = u.CreatedAt,
        updatedAt = u.UpdatedAt
    });
    return Results.Ok(result);
});

adminUsersGroup.MapDelete("/{id}", async Task<Results<NoContent, NotFound, BadRequest<string>>> (string id, ClaimsPrincipal principal, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var targetUserId))
        return TypedResults.BadRequest("Invalid User ID format.");

    // Prevent admin from deleting themselves
    var currentUserId = GetCurrentUserId(principal);
    if (currentUserId == targetUserId)
        return TypedResults.BadRequest("You cannot delete your own admin account.");

    // Verify user exists
    var user = await db.Users.Find(u => u.Id == targetUserId).FirstOrDefaultAsync();
    if (user is null)
        return TypedResults.NotFound();

    // Perform cascade deletion across all associated collections
    await db.Todos.DeleteManyAsync(t => t.UserId == targetUserId);
    await db.Contacts.DeleteManyAsync(c => c.UserId == targetUserId);
    await db.Markers.DeleteManyAsync(m => m.UserId == targetUserId);

    var deleteResult = await db.Users.DeleteOneAsync(u => u.Id == targetUserId);

    return deleteResult.DeletedCount > 0
        ? TypedResults.NoContent()
        : TypedResults.NotFound();
});

adminUsersGroup.MapPatch("/{id}/status", async Task<IResult> (string id, ToggleStatusRequest req, TodoDb db) =>
{
    if (!ObjectId.TryParse(id, out var objectId))
        return Results.BadRequest(new { message = "Invalid User ID format." });

    var update = Builders<AppUser>.Update
        .Set(u => u.IsActive, req.IsActive)
        .Set(u => u.UpdatedAt, DateTime.UtcNow);

    var result = await db.Users.UpdateOneAsync(u => u.Id == objectId, update);
    if (result.MatchedCount == 0)
        return Results.NotFound(new { message = "User not found." });

    return Results.Ok(new { success = true, message = "User status updated successfully." });
});

app.Run();

// Auth Request DTOs
public record RegisterRequest(
    string FirstName,
    string LastName,
    string Email,
    string Password,
    string? ConfirmPassword,
    string? Phone,
    string? Address,
    string? City,
    string? State,
    string? ZipCode,
    string? Country,
    string? Bio,
    string? Gender,
    string? BirthDate,
    string? ProfilePictureUrl
);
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

public record MailRequest(
    string? Email,
    string? To,
    string? Subject,
    string? Message,
    string? Body
);

public record SendSmsRequest(
    string To,
    string Message
);

public record UpdateUserRequest(
    string? FirstName,
    string? LastName,
    string? Phone,
    string? Bio,
    string? Gender,
    DateTime? BirthDate,
    string? ProfilePictureUrl,
    string? Address,
    string? City,
    string? State,
    string? ZipCode,
    string? Country,
    string? Password,
    bool? IsActive
);

public record ToggleStatusRequest(bool IsActive);
