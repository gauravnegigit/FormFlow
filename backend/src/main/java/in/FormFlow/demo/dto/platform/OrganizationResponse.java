package in.FormFlow.demo.dto.platform;

import java.time.LocalDateTime;
import java.util.UUID;
.\mvnw.cmd spring-boot:run

public record OrganizationResponse(
        UUID id,
        String name,
        String description,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
