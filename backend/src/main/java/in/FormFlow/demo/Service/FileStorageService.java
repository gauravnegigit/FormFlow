package in.FormFlow.demo.Service;

import in.FormFlow.demo.Entity.Form;
import in.FormFlow.demo.Entity.Submission;
import in.FormFlow.demo.Entity.UploadedFile;
import in.FormFlow.demo.Entity.User;
import in.FormFlow.demo.Repository.FormRepository;
import in.FormFlow.demo.Repository.SubmissionRepository;
import in.FormFlow.demo.Repository.UploadedFileRepository;
import in.FormFlow.demo.Repository.UserRepository;
import in.FormFlow.demo.Repository.WorkflowTaskRepository;
import in.FormFlow.demo.dto.form.UploadedFileResponse;
import in.FormFlow.demo.enums.FormStatus;
import in.FormFlow.demo.enums.UserRole;
import in.FormFlow.demo.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class FileStorageService {

    private static final long MAX_FILE_SIZE_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "png", "jpg", "jpeg", "txt", "docx", "doc"
    );

    private final Path uploadRoot;
    private final UploadedFileRepository uploadedFileRepository;
    private final FormRepository formRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;
    private final WorkflowTaskRepository workflowTaskRepository;
    private final AIServiceClient aiServiceClient;
    private final ObjectMapper objectMapper;

    public FileStorageService(
            @Value("${app.upload.dir:uploads}") String uploadDir,
            UploadedFileRepository uploadedFileRepository,
            FormRepository formRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository,
            WorkflowTaskRepository workflowTaskRepository,
            AIServiceClient aiServiceClient,
            ObjectMapper objectMapper) {
        this.uploadRoot = Paths.get(uploadDir).toAbsolutePath().normalize();
        this.uploadedFileRepository = uploadedFileRepository;
        this.formRepository = formRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
        this.workflowTaskRepository = workflowTaskRepository;
        this.aiServiceClient = aiServiceClient;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public UploadedFileResponse storePublicUpload(String slug, String fieldId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Uploaded file cannot be empty");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new IllegalArgumentException("File exceeds maximum allowed size of 10 MB");
        }
        if (fieldId == null || fieldId.isBlank()) {
            throw new IllegalArgumentException("fieldId is required");
        }

        Form form = formRepository.findByPublicSlugAndStatus(slug, FormStatus.PUBLISHED)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Form not found or closed"));

        String originalName = sanitizeFilename(file.getOriginalFilename());
        String ext = extractExtension(originalName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new IllegalArgumentException("Unsupported file type. Allowed: " + String.join(", ", ALLOWED_EXTENSIONS));
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read uploaded file");
        }

        String sha256 = sha256Hex(bytes);
        String storedFileName = UUID.randomUUID() + "_" + originalName;
        Path orgDir = uploadRoot.resolve(form.getOrganization().getId().toString()).normalize();
        Path targetPath = orgDir.resolve(storedFileName).normalize();
        if (!targetPath.startsWith(uploadRoot)) {
            throw new IllegalArgumentException("Invalid storage path");
        }

        try {
            Files.createDirectories(orgDir);
            Files.write(targetPath, bytes);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to persist uploaded file");
        }

        String contentType = (file.getContentType() != null && !file.getContentType().isBlank())
                ? file.getContentType()
                : "application/octet-stream";

        UploadedFile entity = new UploadedFile();
        entity.setOrganization(form.getOrganization());
        entity.setForm(form);
        entity.setFieldId(fieldId.trim());
        entity.setOriginalFilename(originalName);
        entity.setContentType(contentType);
        entity.setFileSize(bytes.length);
        entity.setSha256Hash(sha256);
        entity.setStoragePath(uploadRoot.relativize(targetPath).toString().replace('\\', '/'));

        UploadedFile saved = uploadedFileRepository.save(entity);
        return toResponse(saved);
    }

    @Transactional
    public void attachFilesToSubmission(Submission submission, List<UUID> fileIds) {
        if (fileIds == null || fileIds.isEmpty()) {
            return;
        }
        List<UploadedFile> pendingFiles = uploadedFileRepository
                .findAllByIdInAndForm_IdAndSubmissionIsNull(fileIds, submission.getForm().getId());
        for (UploadedFile f : pendingFiles) {
            f.setSubmission(submission);
        }
        uploadedFileRepository.saveAll(pendingFiles);
    }

    @Transactional(readOnly = true)
    public List<UploadedFileResponse> listFilesForSubmission(UUID submissionId) {
        User caller = getAuthenticatedOrgUser();
        UUID orgId = caller.getOrganization().getId();

        Submission submission = submissionRepository.findByIdAndOrganization_Id(submissionId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Submission not found"));

        authorizeSubmissionRead(caller, submission);

        return uploadedFileRepository.findAllBySubmission_IdAndOrganization_Id(submissionId, orgId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public DownloadPayload loadFileForDownload(UUID fileId) {
        User caller = getAuthenticatedOrgUser();
        UUID orgId = caller.getOrganization().getId();

        UploadedFile file = uploadedFileRepository.findByIdAndOrganization_Id(fileId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("File not found"));

        if (file.getSubmission() != null) {
            authorizeSubmissionRead(caller, file.getSubmission());
        }

        byte[] bytes = readStoredBytes(file);
        return new DownloadPayload(
                file.getOriginalFilename(),
                file.getContentType(),
                new ByteArrayResource(bytes)
        );
    }

    @SuppressWarnings("rawtypes")
    @Transactional
    public Map verifyStoredFileWithAi(UUID fileId, String documentType) {
        User caller = getAuthenticatedOrgUser();
        UUID orgId = caller.getOrganization().getId();

        UploadedFile file = uploadedFileRepository.findByIdAndOrganization_Id(fileId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("File not found"));

        if (file.getSubmission() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File is not attached to a submission");
        }
        authorizeSubmissionRead(caller, file.getSubmission());

        byte[] bytes = readStoredBytes(file);
        String formDataJson;
        try {
            formDataJson = objectMapper.writeValueAsString(file.getSubmission().getAnswers());
        } catch (Exception ex) {
            formDataJson = "{}";
        }
        String docLabel = (documentType != null && !documentType.isBlank())
                ? documentType.trim()
                : file.getFieldId();

        return aiServiceClient.verifyDocumentBytes(bytes, file.getOriginalFilename(), docLabel, formDataJson);
    }

    private void authorizeSubmissionRead(User caller, Submission submission) {
        if (caller.getRole() == UserRole.ADMIN) {
            return;
        }
        if (caller.getRole() == UserRole.REVIEWER) {
            boolean legacyAssigned = submission.getAssignedReviewer() != null
                    && submission.getAssignedReviewer().getId().equals(caller.getId());
            boolean workflowAssigned = workflowTaskRepository
                    .existsByWorkflowInstance_Submission_IdAndReviewer_Id(submission.getId(), caller.getId());
            if (legacyAssigned || workflowAssigned) {
                return;
            }
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to access files for this submission");
    }

    private byte[] readStoredBytes(UploadedFile file) {
        Path resolved = uploadRoot.resolve(file.getStoragePath()).normalize();
        if (!resolved.startsWith(uploadRoot) || !Files.exists(resolved)) {
            throw new ResourceNotFoundException("Stored file binary not found on disk");
        }
        try {
            return Files.readAllBytes(resolved);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read stored file");
        }
    }

    private User getAuthenticatedOrgUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        UUID userId = UUID.fromString(auth.getName());
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (user.getOrganization() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Organization membership required");
        }
        return user;
    }

    private UploadedFileResponse toResponse(UploadedFile f) {
        return new UploadedFileResponse(
                f.getId(),
                f.getFieldId(),
                f.getOriginalFilename(),
                f.getContentType(),
                f.getFileSize(),
                f.getSha256Hash(),
                f.getCreatedAt()
        );
    }

    private String sanitizeFilename(String name) {
        String base = (name == null || name.isBlank()) ? "document.pdf" : Paths.get(name).getFileName().toString();
        String cleaned = base.replaceAll("[^A-Za-z0-9._-]", "_");
        return cleaned.length() > 150 ? cleaned.substring(cleaned.length() - 150) : cleaned;
    }

    private String extractExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return "";
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private String sha256Hex(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 not available", ex);
        }
    }

    public record DownloadPayload(String filename, String contentType, Resource resource) {}
}
