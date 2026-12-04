package in.FormFlow.demo.Service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final DateTimeFormatter TS_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final JavaMailSender mailSender;
    private final RestClient brevoRestClient;
    private final boolean mailEnabled;
    private final String mailUsername;
    private final String fromAddress;
    private final String brevoApiKey;
    private final String frontendBaseUrl;

    public EmailService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${app.mail.enabled:false}") boolean mailEnabled,
            @Value("${spring.mail.username:}") String mailUsername,
            @Value("${app.mail.from:}") String fromAddress,
            @Value("${app.mail.brevo-api-key:}") String brevoApiKey,
            @Value("${app.frontend.base-url:http://localhost:5500}") String frontendBaseUrl) {
        this.mailSender = mailSenderProvider.getIfAvailable();
        this.mailEnabled = mailEnabled;
        this.mailUsername = mailUsername != null ? mailUsername.trim() : "";
        String trimmedFrom = fromAddress != null ? fromAddress.trim() : "";
        this.fromAddress = !trimmedFrom.isEmpty() ? trimmedFrom : this.mailUsername;
        this.brevoApiKey = brevoApiKey != null ? brevoApiKey.trim() : "";
        String base = frontendBaseUrl != null ? frontendBaseUrl.trim() : "http://localhost:5500";
        this.frontendBaseUrl = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;

        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(Duration.ofSeconds(5));
        rf.setReadTimeout(Duration.ofSeconds(10));
        this.brevoRestClient = RestClient.builder()
                .baseUrl("https://api.brevo.com")
                .requestFactory(rf)
                .build();
    }

    public boolean isConfigured() {
        if (!mailEnabled) {
            return false;
        }
        boolean hasBrevo = !brevoApiKey.isEmpty() && !fromAddress.isEmpty();
        boolean hasSmtp = mailSender != null && !mailUsername.isEmpty();
        return hasBrevo || hasSmtp;
    }

    public boolean sendSubmissionConfirmation(String toEmail, String formTitle, String trackingToken) {
        if (toEmail == null || toEmail.isBlank() || trackingToken == null || trackingToken.isBlank()) {
            return false;
        }
        String trackUrl = frontendBaseUrl + "/#/track/" + URLEncoder.encode(trackingToken, StandardCharsets.UTF_8);
        String subject = "Application Received — " + (formTitle != null ? formTitle : "FormFlow");
        String body = """
                Hello,

                Your application for "%s" has been received.

                Tracking ID: %s
                Track Status Live: %s

                Save your Tracking ID above to check approval updates and reviewer feedback at any time.

                Regards,
                FormFlow
                """.formatted(formTitle != null ? formTitle : "Form", trackingToken, trackUrl);

        return sendPlainEmail(toEmail.trim(), subject, body);
    }

    public boolean sendAdminInvitationEmail(
            String toEmail,
            String organizationName,
            String rawToken,
            LocalDateTime expiresAt) {
        if (toEmail == null || toEmail.isBlank() || rawToken == null || rawToken.isBlank()) {
            return false;
        }
        String inviteUrl = frontendBaseUrl + "/#/auth?invite=" + URLEncoder.encode(rawToken, StandardCharsets.UTF_8);
        String expiryLabel = expiresAt != null ? expiresAt.format(TS_FMT) : "24 hours";
        String orgLabel = organizationName != null ? organizationName : "your organization";

        String subject = "FormFlow Admin Invitation — " + orgLabel;
        String body = """
                Hello,

                You have been invited as an Organization Administrator for "%s" on FormFlow.

                Single-Use Invitation Token:
                %s

                Direct Registration Link:
                %s

                This invitation can only be used once and expires at %s.

                Regards,
                FormFlow Platform Team
                """.formatted(orgLabel, rawToken, inviteUrl, expiryLabel);

        return sendPlainEmail(toEmail.trim(), subject, body);
    }

    private boolean sendPlainEmail(String to, String subject, String body) {
        if (!isConfigured()) {
            log.info("Mail disabled or credentials missing; skipping email to={} subject={}", to, subject);
            return false;
        }
        if (!brevoApiKey.isEmpty() && !fromAddress.isEmpty()) {
            try {
                brevoRestClient.post()
                        .uri("/v3/smtp/email")
                        .header("api-key", brevoApiKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of(
                                "sender", Map.of("name", "FormFlow", "email", fromAddress),
                                "to", List.of(Map.of("email", to)),
                                "subject", subject,
                                "textContent", body
                        ))
                        .retrieve()
                        .toBodilessEntity();
                log.info("Sent email via Brevo HTTPS API to={} subject={}", to, subject);
                return true;
            } catch (Exception ex) {
                log.warn("Failed to send email via Brevo API to={} subject={}: {}", to, subject, ex.getMessage());
                return false;
            }
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            if (!fromAddress.isEmpty()) {
                message.setFrom(fromAddress);
            }
            message.setTo(to);
            message.setSubject(subject);
            message.setText(body);
            mailSender.send(message);
            log.info("Sent email via SMTP to={} subject={}", to, subject);
            return true;
        } catch (MailException ex) {
            log.warn("Failed to send email via SMTP to={} subject={}: {}", to, subject, ex.getMessage());
            return false;
        }
    }
}
