package in.FormFlow.demo.dto.form;

import java.time.LocalDateTime;
import java.util.UUID;

public record UploadedFileResponse(
        UUID id,
        String fieldId,
        String fileName,
        String contentType,
        long fileSize,
        String sha256Hash,
        LocalDateTime createdAt
) {}
