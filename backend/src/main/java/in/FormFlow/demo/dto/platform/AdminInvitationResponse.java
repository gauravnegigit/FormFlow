package in.FormFlow.demo.dto.platform;

import java.time.LocalDateTime;
import java.util.UUID;

public record AdminInvitationResponse(
        UUID id,
        UUID organizationId,
        String organizationName,
        String invitationToken,
        LocalDateTime expiresAt,
        LocalDateTime createdAt,
        String invitedEmail,
        boolean emailSent
) {
    public AdminInvitationResponse(
            UUID id,
            UUID organizationId,
            String organizationName,
            String invitationToken,
            LocalDateTime expiresAt,
            LocalDateTime createdAt) {
        this(id, organizationId, organizationName, invitationToken, expiresAt, createdAt, null, false);
    }
}
