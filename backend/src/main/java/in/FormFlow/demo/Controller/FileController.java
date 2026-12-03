package in.FormFlow.demo.Controller;

import in.FormFlow.demo.Service.FileStorageService;
import in.FormFlow.demo.dto.form.UploadedFileResponse;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/files")
@PreAuthorize("hasAnyRole('ADMIN', 'REVIEWER')")
public class FileController {

    private final FileStorageService fileStorageService;

    public FileController(FileStorageService fileStorageService) {
        this.fileStorageService = fileStorageService;
    }

    @GetMapping("/submission/{submissionId}")
    public ResponseEntity<List<UploadedFileResponse>> listSubmissionFiles(
            @PathVariable UUID submissionId) {
        return ResponseEntity.ok(fileStorageService.listFilesForSubmission(submissionId));
    }

    @GetMapping("/{fileId}/download")
    public ResponseEntity<Resource> downloadFile(@PathVariable UUID fileId) {
        FileStorageService.DownloadPayload payload = fileStorageService.loadFileForDownload(fileId);
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(payload.contentType());
        } catch (Exception ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline()
                                .filename(payload.filename(), StandardCharsets.UTF_8)
                                .build()
                                .toString())
                .body(payload.resource());
    }

    @SuppressWarnings("rawtypes")
    @PostMapping("/{fileId}/verify-ocr")
    public ResponseEntity<Map> verifyStoredFile(
            @PathVariable UUID fileId,
            @RequestParam(value = "document_type", required = false) String documentType) {
        return ResponseEntity.ok(fileStorageService.verifyStoredFileWithAi(fileId, documentType));
    }
}
