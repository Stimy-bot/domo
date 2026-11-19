using MongoDB.Bson;
using MongoDB.Driver;

public class TodoDb
{
    public IMongoCollection<Todo> Todos { get; }
    public IMongoCollection<Contact> Contacts { get; }
    public IMongoCollection<AppUser> Users { get; }

    public TodoDb(IConfiguration config)
    {
        var conn = config.GetConnectionString("MongoDb") ?? "mongodb://localhost:27017";
        var client = new MongoClient(conn);
        var database = client.GetDatabase("MyApiDb");

        Todos = database.GetCollection<Todo>("todos");
        Contacts = database.GetCollection<Contact>("contacts");
        Users = database.GetCollection<AppUser>("users");
    }
}

public class AppUser
{
    public ObjectId Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public List<string> Role { get; set; } = ["user"];
}

public class Todo
{
    public ObjectId Id { get; set; }
    public ObjectId UserId { get; set; }
    public string Title { get; set; } = string.Empty;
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
