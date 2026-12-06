// apps/my_api/TodoDb.cs
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MongoDB.Driver;

public class TodoDb
{
    public IMongoCollection<Todo> Todos { get; }
    public IMongoCollection<Contact> Contacts { get; }
    public IMongoCollection<AppUser> Users { get; }
    public IMongoCollection<Marker> Markers { get; }

    public TodoDb(IConfiguration config)
    {
            // Reads MongoDB__ConnectionString from .env (or ConnectionStrings__MongoDB if used).
        var conn = config["MongoDB:ConnectionString"]
        ?? config.GetConnectionString("MongoDB")
        ?? throw new InvalidOperationException("MongoDB connection string is missing from configuration.");
            var dbname = config["MongoDB:DatabaseName"] ?? "_api_db";
            var client = new MongoClient(conn);
            var database = client.GetDatabase(dbname);
        Todos = database.GetCollection<Todo>("todos");
        Contacts = database.GetCollection<Contact>("contacts");
        Users = database.GetCollection<AppUser>("users");
        Markers = database.GetCollection<Marker>("markers");
    }
}

[BsonIgnoreExtraElements]
public class AppUser
{
    public ObjectId Id { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public string State { get; set; } = string.Empty;
    public string ZipCode { get; set; } = string.Empty;
    public string Country { get; set; } = string.Empty;
    public string Gender { get; set; } = string.Empty;
    public string ProfilePictureUrl { get; set; } = string.Empty;
    public string Bio { get; set; } = string.Empty;
    public DateTime? BirthDate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public bool IsActive { get; set; } = true;
    public bool IsEmailVerified { get; set; } = false;
    public bool IsPhoneVerified { get; set; } = false;
    public List<string> Role { get; set; } = ["user"];
}

public class Todo
{
    public ObjectId Id { get; set; }
    public ObjectId UserId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsComplete { get; set; }
}

public class Contact
{
    public ObjectId Id { get; set; }
    public ObjectId UserId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Category { get; set; } = "General";
}

public class Marker
{
    public ObjectId Id { get; set; }
    public ObjectId UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public MarkerPosition Position { get; set; } = new();
}

public class MarkerPosition
{
    public double Lat { get; set; }
    public double Lng { get; set; }
}
