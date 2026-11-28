// apps/my_api/Services/NotificationService.cs
using Resend;
using Twilio;
using Twilio.Rest.Api.V2010.Account;
using Twilio.Types;

public interface INotificationService
{
    Task SendEmailAsync(string to, string subject, string htmlBody);
    Task SendSmsAsync(string toNumber, string messageBody);
}

public class NotificationService : INotificationService
{
    private readonly IResend _resend;
    private readonly IConfiguration _config;

    public NotificationService(IResend resend, IConfiguration config)
    {
        _resend = resend;
        _config = config;

        // Initialize Twilio using configuration / environment variables
        var accountSid = _config["TWILIO_ACCOUNT_SID"];
        var authToken = _config["TWILIO_AUTH_TOKEN"];
        if (!string.IsNullOrWhiteSpace(accountSid) && !string.IsNullOrWhiteSpace(authToken))
        {
            TwilioClient.Init(accountSid, authToken);
        }
    }

    public async Task SendEmailAsync(string to, string subject, string htmlBody)
    {
        var fromEmail = _config["RESEND_FROM_EMAIL"] ?? "onboarding@resend.dev";

        var message = new EmailMessage
        {
            From = fromEmail,
            Subject = subject,
            HtmlBody = htmlBody
        };
        message.To.Add(to);

        await _resend.EmailSendAsync(message);
    }

    public async Task SendSmsAsync(string toNumber, string messageBody)
    {
        var fromNumber = _config["TWILIO_PHONE_NUMBER"];
        if (string.IsNullOrWhiteSpace(fromNumber))
        {
            throw new InvalidOperationException("Twilio phone number is not configured.");
        }

        await MessageResource.CreateAsync(
            body: messageBody,
            from: new PhoneNumber(fromNumber),
            to: new PhoneNumber(toNumber)
        );
    }
}
