package in.FormFlow.demo.Service;

import in.FormFlow.demo.dto.common.PageResponse;
import in.FormFlow.demo.dto.form.AdminSubmissionResponse;
import in.FormFlow.demo.dto.form.CreateSubmissionRequest;
import in.FormFlow.demo.dto.form.PublicSubmissionTrackResponse;
import in.FormFlow.demo.dto.form.RejectSubmissionRequest;
import in.FormFlow.demo.dto.form.ReviewerSubmissionResponse;
import in.FormFlow.demo.dto.form.SubmissionDetailResponse;
import in.FormFlow.demo.dto.form.SubmissionResponse;
import in.FormFlow.demo.Entity.Form;
import in.FormFlow.demo.Entity.Submission;
import in.FormFlow.demo.Entity.User;
import in.FormFlow.demo.enums.FormStatus;
import in.FormFlow.demo.enums.SubmissionStatus;
import in.FormFlow.demo.enums.UserRole;
import in.FormFlow.demo.enums.WorkflowTaskStatus;
import in.FormFlow.demo.exception.ResourceNotFoundException;
import in.FormFlow.demo.Repository.FormRepository;
import in.FormFlow.demo.Repository.SubmissionRepository;
import in.FormFlow.demo.Repository.UserRepository;
import in.FormFlow.demo.Repository.WorkflowInstanceRepository;
import in.FormFlow.demo.Repository.WorkflowTaskRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.JsonNode;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class SubmissionService {

    private final FormRepository formRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final WorkflowTaskRepository workflowTaskRepository;
    private final WorkflowEngineService workflowEngineService;
    private final FileStorageService fileStorageService;
    private final EmailService emailService;

    public SubmissionService(
            FormRepository formRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository,
            WorkflowInstanceRepository workflowInstanceRepository,
            WorkflowTaskRepository workflowTaskRepository,
            WorkflowEngineService workflowEngineService,
            FileStorageService fileStorageService,
            EmailService emailService) {

        this.formRepository = formRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
        this.workflowInstanceRepository = workflowInstanceRepository;
        this.workflowTaskRepository = workflowTaskRepository;
        this.workflowEngineService = workflowEngineService;
        this.fileStorageService = fileStorageService;
        this.emailService = emailService;
    }

    @Transactional
    public SubmissionResponse submitForm(
            String slug,
            CreateSubmissionRequest request) {

        Form form = formRepository
                .findByPublicSlugAndStatus(slug, FormStatus.PUBLISHED)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "Form not found or closed"));

        JsonNode answers = request.answers();

        // Validate answers against fields inside schema.sections.
        validateAnswers(form.getSchema(), answers);

        Submission submission = new Submission();

        submission.setForm(form);

        // Organization is derived from the form, not applicant input.
        submission.setOrganization(form.getOrganization());

        // Store user answers separately from the original form schema.
        submission.setAnswers(answers);

        if (request.category() != null
                && !request.category().trim().isBlank()) {

            submission.setCategory(request.category().trim());
        }

        Submission saved = submissionRepository.saveAndFlush(submission);

        fileStorageService.attachFilesToSubmission(saved, request.fileIds());
        workflowEngineService.startWorkflowIfPublished(saved);

        String applicantEmail = extractApplicantEmail(form.getSchema(), answers);
        if (applicantEmail != null) {
            emailService.sendSubmissionConfirmation(applicantEmail, form.getTitle(), saved.getTrackingToken());
        }

        return new SubmissionResponse(
                saved.getId(),
                saved.getStatus(),
                saved.getTrackingToken(),
                saved.getSubmittedAt()
        );
    }

    private String extractApplicantEmail(JsonNode schema, JsonNode answers) {
        if (answers == null || !answers.isObject()) {
            return null;
        }
        if (schema != null && schema.has("fields") && schema.get("fields").isArray()) {
            for (JsonNode f : schema.get("fields")) {
                if (f.has("type") && "email".equalsIgnoreCase(f.get("type").asString()) && f.has("id")) {
                    String fid = f.get("id").asString();
                    if (answers.has(fid) && answers.get(fid).isString()) {
                        String val = answers.get(fid).asString().trim();
                        if (val.contains("@")) return val;
                    }
                }
            }
        }
        for (String key : List.of("email", "contact_email", "applicant_email")) {
            if (answers.has(key) && answers.get(key).isString()) {
                String val = answers.get(key).asString().trim();
                if (val.contains("@")) return val;
            }
        }
        return null;
    }

    @Transactional(readOnly = true)
    public PublicSubmissionTrackResponse trackSubmission(
            String trackingToken) {

        if (trackingToken == null || trackingToken.isBlank()) {
            throw new ResourceNotFoundException(
                    "Submission not found for tracking token");
        }

        Submission submission = submissionRepository
                .findByTrackingToken(trackingToken.trim())
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Submission not found for tracking token"));

        String rejectionReason =
                submission.getStatus() == SubmissionStatus.REJECTED
                        ? submission.getRejectionReason()
                        : null;

        return new PublicSubmissionTrackResponse(
                submission.getId(),
                submission.getForm().getTitle(),
                submission.getStatus(),
                submission.getSubmittedAt(),
                submission.getReviewedAt(),
                rejectionReason
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminSubmissionResponse> getFormSubmissions(
            UUID formId,
            SubmissionStatus status,
            Pageable pageable) {

        User admin = getAuthenticatedAdmin();

        UUID orgId = admin.getOrganization().getId();

        formRepository.findByIdAndOrganization_Id(formId, orgId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Form not found"));

        Pageable safePageable = PageResponse.clamp(
                pageable,
                Sort.by(Sort.Direction.DESC, "submittedAt")
        );

        Page<Submission> submissions = (status != null)
                ? submissionRepository
                        .findAllByForm_IdAndOrganization_IdAndStatus(
                                formId, orgId, status, safePageable)
                : submissionRepository
                        .findAllByForm_IdAndOrganization_Id(
                                formId, orgId, safePageable);

        return PageResponse.from(
                submissions,
                this::mapToAdminSubmissionResponse
        );
    }

    @Transactional(readOnly = true)
    public SubmissionDetailResponse getSubmissionById(
            UUID submissionId) {

        User admin = getAuthenticatedAdmin();

        UUID orgId = admin.getOrganization().getId();

        Submission submission = submissionRepository
                .findByIdAndOrganization_Id(submissionId, orgId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Submission not found"));

        return mapToSubmissionDetailResponse(submission);
    }

    @Transactional
    public SubmissionDetailResponse assignReviewer(
            UUID submissionId,
            UUID reviewerId) {

        User admin = getAuthenticatedAdmin();

        UUID orgId = admin.getOrganization().getId();

        Submission submission = submissionRepository
                .findByIdAndOrganization_Id(submissionId, orgId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Submission not found"));

        ensureNotWorkflowManaged(submissionId);

        if (submission.getStatus() != SubmissionStatus.PENDING) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only PENDING submissions can be assigned or reassigned"
            );
        }

        User reviewer = userRepository.findById(reviewerId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("Reviewer not found"));

        if (reviewer.getRole() != UserRole.REVIEWER) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Selected user is not a reviewer"
            );
        }

        if (reviewer.getOrganization() == null
                || !reviewer.getOrganization().getId().equals(orgId)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Reviewer does not belong to the same organization"
            );
        }

        submission.setAssignedReviewer(reviewer);
        submission.setAssignedAt(LocalDateTime.now());

        Submission saved = submissionRepository.save(submission);

        return mapToSubmissionDetailResponse(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<ReviewerSubmissionResponse> getAssignedSubmissions(
            SubmissionStatus status,
            Pageable pageable) {

        User reviewer = getAuthenticatedReviewer();

        UUID orgId = reviewer.getOrganization().getId();

        Pageable safePageable = PageResponse.clamp(
                pageable,
                Sort.by(Sort.Direction.DESC, "submittedAt")
        );

        Page<Submission> submissions = (status != null)
                ? submissionRepository
                        .findAllByAssignedReviewer_IdAndOrganization_IdAndStatus(
                                reviewer.getId(), orgId, status, safePageable)
                : submissionRepository
                        .findAllByAssignedReviewer_IdAndOrganization_Id(
                                reviewer.getId(), orgId, safePageable);

        return PageResponse.from(
                submissions,
                this::mapToReviewerSubmissionResponse
        );
    }

    @Transactional(readOnly = true)
    public ReviewerSubmissionResponse getAssignedSubmissionById(
            UUID submissionId) {

        User reviewer = getAuthenticatedReviewer();

        UUID orgId = reviewer.getOrganization().getId();

        Submission submission = submissionRepository
                .findByIdAndAssignedReviewer_IdAndOrganization_Id(
                        submissionId, reviewer.getId(), orgId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Submission not found or not assigned to you"));

        return mapToReviewerSubmissionResponse(submission);
    }

    @Transactional
    public ReviewerSubmissionResponse approveSubmission(
            UUID submissionId) {

        User reviewer = getAuthenticatedReviewer();

        UUID orgId = reviewer.getOrganization().getId();

        ensureOrgSubmissionNotWorkflowManaged(submissionId, orgId);

        Submission submission = submissionRepository
                .findByIdAndAssignedReviewer_IdAndOrganization_Id(
                        submissionId, reviewer.getId(), orgId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Submission not found or not assigned to you"));

        if (submission.getStatus() != SubmissionStatus.PENDING) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This submission has already been reviewed"
            );
        }

        submission.setStatus(SubmissionStatus.APPROVED);
        submission.setReviewedAt(LocalDateTime.now());
        submission.setRejectionReason(null);

        Submission saved = submissionRepository.save(submission);

        return mapToReviewerSubmissionResponse(saved);
    }

    @Transactional
    public ReviewerSubmissionResponse rejectSubmission(
            UUID submissionId,
            RejectSubmissionRequest request) {

        if (request == null
                || request.rejectionReason() == null
                || request.rejectionReason().trim().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Rejection reason is required"
            );
        }

        User reviewer = getAuthenticatedReviewer();

        UUID orgId = reviewer.getOrganization().getId();

        ensureOrgSubmissionNotWorkflowManaged(submissionId, orgId);

        Submission submission = submissionRepository
                .findByIdAndAssignedReviewer_IdAndOrganization_Id(
                        submissionId, reviewer.getId(), orgId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Submission not found or not assigned to you"));

        if (submission.getStatus() != SubmissionStatus.PENDING) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This submission has already been reviewed"
            );
        }

        submission.setStatus(SubmissionStatus.REJECTED);
        submission.setReviewedAt(LocalDateTime.now());
        submission.setRejectionReason(
                request.rejectionReason().trim()
        );

        Submission saved = submissionRepository.save(submission);

        return mapToReviewerSubmissionResponse(saved);
    }

    private User getAuthenticatedAdmin() {

        User user = getAuthenticatedUser();

        if (user.getRole() != UserRole.ADMIN) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only admins can perform this action"
            );
        }

        return user;
    }

    private User getAuthenticatedReviewer() {

        User user = getAuthenticatedUser();

        if (user.getRole() != UserRole.REVIEWER) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only reviewers can perform this action"
            );
        }

        return user;
    }

    private User getAuthenticatedUser() {

        Authentication authentication =
                SecurityContextHolder.getContext().getAuthentication();

        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication.getName() == null) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        UUID userId = UUID.fromString(authentication.getName());

        User user = userRepository.findById(userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found"));

        if (user.getOrganization() == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "User does not belong to any organization"
            );
        }

        return user;
    }

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile(
                    "^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$"
            );

    private static final Pattern PHONE_PATTERN =
            Pattern.compile("^[+]?[0-9\\s\\-().]{7,20}$");

    // Extract fields from either flat {"fields": [...]} or sectioned {"sections": [{"fields": [...]}]} schemas.
    private List<JsonNode> extractSchemaFields(JsonNode schema) {

        List<JsonNode> allFields = new ArrayList<>();

        JsonNode flatFields = schema.get("fields");
        if (flatFields != null) {
            if (!flatFields.isArray()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Invalid fields in form schema"
                );
            }
            for (JsonNode field : flatFields) {
                allFields.add(field);
            }
            return allFields;
        }

        JsonNode sections = schema.get("sections");

        if (sections == null || !sections.isArray()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Form schema must contain fields or sections"
            );
        }

        for (JsonNode section : sections) {

            JsonNode fields = section.get("fields");

            if (fields == null || !fields.isArray()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Invalid section fields in form schema"
                );
            }

            for (JsonNode field : fields) {
                allFields.add(field);
            }
        }

        return allFields;
    }

    private void validateAnswers(
            JsonNode schema,
            JsonNode answers) {

        if (answers == null || !answers.isObject()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Answers must be a JSON object"
            );
        }

        if (schema == null || !schema.isObject()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid form schema"
            );
        }

        List<JsonNode> fields = extractSchemaFields(schema);

        if (fields.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Form schema has no fields"
            );
        }

        Map<String, JsonNode> schemaFieldsById =
                new LinkedHashMap<>();

        for (JsonNode field : fields) {

            if (field == null || !field.isObject()
                    || !field.hasNonNull("id")
                    || !field.get("id").isString()) {

                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Invalid form schema field definition"
                );
            }

            schemaFieldsById.put(
                    field.get("id").asString().trim(),
                    field
            );
        }

        // Reject fields that do not exist in the form schema.
        for (String answerKey : answers.propertyNames()) {

            if (!schemaFieldsById.containsKey(answerKey)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Unexpected field in answers: " + answerKey
                );
            }
        }

        // Validate each answer against its schema definition.
        for (Map.Entry<String, JsonNode> entry
                : schemaFieldsById.entrySet()) {

            String fieldId = entry.getKey();

            JsonNode field = entry.getValue();

            String fieldType =
                    field.hasNonNull("type")
                            && field.get("type").isString()
                            ? field.get("type").asString()
                                    .trim().toLowerCase()
                            : "text";

            boolean required =
                    field.hasNonNull("required")
                            && field.get("required").asBoolean();

            JsonNode value = answers.get(fieldId);

            if (value == null || value.isNull()) {

                if (required) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " is required"
                    );
                }

                continue;
            }

            if (value.isObject()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        fieldId + " cannot be a JSON object"
                );
            }

            validateFieldValue(
                    fieldId,
                    fieldType,
                    required,
                    field,
                    value
            );

            validateFieldRules(fieldId, field, value);
        }
    }

    // Apply validation metadata generated by the AI service.
    private void validateFieldRules(
            String fieldId,
            JsonNode field,
            JsonNode value) {

        JsonNode validations = field.get("validations");

        if (validations == null || !validations.isArray()) {
            return;
        }

        for (JsonNode validation : validations) {

            if (validation == null || !validation.isObject()) {
                continue;
            }

            JsonNode patternNode = validation.get("pattern");

            if (patternNode != null
                    && patternNode.isString()
                    && !patternNode.asString().isBlank()
                    && value.isString()) {

                try {
                    if (!Pattern.matches(
                            patternNode.asString(),
                            value.asString())) {

                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                "Invalid format for " + fieldId
                        );
                    }

                } catch (java.util.regex.PatternSyntaxException ex) {

                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Invalid validation pattern configured for "
                                    + fieldId
                    );
                }
            }
        }
    }

    private void validateFieldValue(
            String fieldId,
            String fieldType,
            boolean required,
            JsonNode field,
            JsonNode value) {

        switch (fieldType) {

            case "text", "textarea" -> {

                if (!value.isString()) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " must be a string"
                    );
                }

                if (required && value.asString().isBlank()) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " is required"
                    );
                }
            }

            case "number" -> {

                if (!value.isNumber()) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " must be a number"
                    );
                }
            }

            case "email" -> {

                String str = requireNonBlankString(
                        fieldId,
                        required,
                        value,
                        "a valid email address"
                );

                if (str != null
                        && !EMAIL_PATTERN.matcher(str).matches()) {

                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " must be a valid email address"
                    );
                }
            }

            case "phone" -> {

                String str = requireNonBlankString(
                        fieldId,
                        required,
                        value,
                        "a valid phone number"
                );

                if (str != null
                        && !PHONE_PATTERN.matcher(str).matches()) {

                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " must be a valid phone number"
                    );
                }
            }

            case "date" -> {

                String str = requireNonBlankString(
                        fieldId,
                        required,
                        value,
                        "a valid date (YYYY-MM-DD)"
                );

                if (str != null) {
                    try {
                        LocalDate.parse(str);
                    } catch (DateTimeParseException ex) {
                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                fieldId + " must be a valid date (YYYY-MM-DD)"
                        );
                    }
                }
            }

            case "datetime" -> {

                String str = requireNonBlankString(
                        fieldId,
                        required,
                        value,
                        "a valid ISO datetime"
                );

                if (str != null && !isValidIsoDateTime(str)) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            fieldId + " must be a valid ISO datetime"
                    );
                }
            }

            case "url" -> {

                String str = requireNonBlankString(
                        fieldId,
                        required,
                        value,
                        "a valid HTTP/HTTPS URL"
                );

                if (str != null) {
                    try {
                        URI uri = URI.create(str);

                        String scheme = uri.getScheme();

                        if (scheme == null
                                || (!scheme.equalsIgnoreCase("http")
                                && !scheme.equalsIgnoreCase("https"))
                                || uri.getHost() == null) {

                            throw new ResponseStatusException(
                                    HttpStatus.BAD_REQUEST,
                                    fieldId + " must be a valid HTTP/HTTPS URL"
                            );
                        }

                    } catch (IllegalArgumentException ex) {

                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                fieldId + " must be a valid HTTP/HTTPS URL"
                        );
                    }
                }
            }

            case "checkbox" -> {

                JsonNode optionsNode = field.get("options");

                if (optionsNode != null
                        && optionsNode.isArray()
                        && !optionsNode.isEmpty()) {

                    validateArrayOptions(
                            fieldId,
                            required,
                            optionsNode,
                            value
                    );

                } else {

                    if (!value.isBoolean()) {
                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                fieldId + " must be a boolean"
                        );
                    }

                    if (required && !value.asBoolean()) {
                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                fieldId + " must be checked"
                        );
                    }
                }
            }

            case "select" -> {

                String str = requireNonBlankString(
                        fieldId,
                        required,
                        value,
                        "a valid option string"
                );

                if (str != null) {

                    JsonNode optionsNode = field.get("options");

                    if (optionsNode == null
                            || !optionsNode.isArray()
                            || optionsNode.isEmpty()) {

                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                "Form field '" + fieldId
                                        + "' has no configured options"
                        );
                    }

                    Set<String> allowedOptions =
                            FormService.extractOptionValues(
                                    fieldId,
                                    optionsNode
                            );

                    if (!allowedOptions.contains(str)) {
                        throw new ResponseStatusException(
                                HttpStatus.BAD_REQUEST,
                                "Invalid option for " + fieldId
                                        + ". Allowed values: "
                                        + allowedOptions
                        );
                    }
                }
            }

            case "multiselect" -> {

                JsonNode optionsNode = field.get("options");

                if (optionsNode == null
                        || !optionsNode.isArray()
                        || optionsNode.isEmpty()) {

                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Form field '" + fieldId
                                    + "' has no configured options"
                    );
                }

                validateArrayOptions(
                        fieldId,
                        required,
                        optionsNode,
                        value
                );
            }

            // File answers must currently contain a non-empty
            // uploaded-file reference.
            case "file" -> requireNonBlankString(
                    fieldId,
                    required,
                    value,
                    "a valid uploaded file reference"
            );

            default -> throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported field type in schema: " + fieldType
            );
        }
    }

    private String requireNonBlankString(
            String fieldId,
            boolean required,
            JsonNode value,
            String expectedDescription) {

        if (!value.isString()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    fieldId + " must be " + expectedDescription
            );
        }

        String trimmed = value.asString().trim();

        if (trimmed.isBlank()) {

            if (required) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        fieldId + " is required"
                );
            }

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    fieldId + " must not be blank (omit or pass null if optional)"
            );
        }

        return trimmed;
    }

    private void validateArrayOptions(
            String fieldId,
            boolean required,
            JsonNode optionsNode,
            JsonNode value) {

        if (!value.isArray()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    fieldId + " must be an array of selected options"
            );
        }

        if (required && value.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    fieldId + " is required"
            );
        }

        Set<String> allowedOptions =
                FormService.extractOptionValues(
                        fieldId,
                        optionsNode
                );

        for (JsonNode item : value) {

            if (item == null
                    || !item.isString()
                    || item.asString().isBlank()) {

                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "All selected values for "
                                + fieldId
                                + " must be non-blank strings"
                );
            }

            String optionValue = item.asString().trim();

            if (!allowedOptions.contains(optionValue)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Invalid option '"
                                + optionValue
                                + "' for "
                                + fieldId
                                + ". Allowed values: "
                                + allowedOptions
                );
            }
        }
    }

    private boolean isValidIsoDateTime(String value) {

        try {
            LocalDateTime.parse(value);
            return true;
        } catch (DateTimeParseException ignored) {
        }

        try {
            OffsetDateTime.parse(value);
            return true;
        } catch (DateTimeParseException ignored) {
        }

        try {
            Instant.parse(value);
            return true;
        } catch (DateTimeParseException ignored) {
            return false;
        }
    }

    private void ensureNotWorkflowManaged(UUID submissionId) {

        if (workflowInstanceRepository.existsBySubmission_Id(submissionId)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Submission is managed by an active workflow; use workflow task endpoints"
            );
        }
    }

    private void ensureOrgSubmissionNotWorkflowManaged(
            UUID submissionId,
            UUID orgId) {

        submissionRepository
                .findByIdAndOrganization_Id(submissionId, orgId)
                .ifPresent(sub -> ensureNotWorkflowManaged(sub.getId()));
    }

    private record ReviewerView(
            UUID id,
            String name,
            LocalDateTime assignedAt) {
    }

    private ReviewerView resolveReviewerView(Submission submission) {

        if (submission.getAssignedReviewer() != null) {
            return new ReviewerView(
                    submission.getAssignedReviewer().getId(),
                    submission.getAssignedReviewer().getName(),
                    submission.getAssignedAt()
            );
        }

        return workflowTaskRepository
                .findFirstBySubmissionIdAndStatus(
                        submission.getId(),
                        WorkflowTaskStatus.PENDING
                )
                .map(task -> new ReviewerView(
                        task.getReviewer().getId(),
                        task.getReviewer().getName(),
                        task.getAssignedAt()
                ))
                .orElse(new ReviewerView(null, null, null));
    }

    private AdminSubmissionResponse mapToAdminSubmissionResponse(
            Submission submission) {

        ReviewerView reviewer = resolveReviewerView(submission);

        return new AdminSubmissionResponse(
                submission.getId(),
                submission.getTrackingToken(),
                submission.getAnswers(),
                submission.getStatus(),
                submission.getCategory(),
                reviewer.id(),
                reviewer.name(),
                reviewer.assignedAt(),
                submission.getSubmittedAt(),
                submission.getReviewedAt(),
                submission.getRejectionReason()
        );
    }

    private SubmissionDetailResponse mapToSubmissionDetailResponse(
            Submission submission) {

        ReviewerView reviewer = resolveReviewerView(submission);

        UUID orgId = submission.getOrganization() != null
                ? submission.getOrganization().getId()
                : null;

        String orgName = submission.getOrganization() != null
                ? submission.getOrganization().getName()
                : null;

        return new SubmissionDetailResponse(
                submission.getId(),
                submission.getForm().getId(),
                submission.getForm().getTitle(),
                submission.getAnswers(),
                submission.getStatus(),
                submission.getCategory(),
                reviewer.id(),
                reviewer.name(),
                reviewer.assignedAt(),
                submission.getSubmittedAt(),
                submission.getReviewedAt(),
                submission.getRejectionReason(),
                submission.getDuplicateFlag(),
                orgId,
                orgName
        );
    }

    private ReviewerSubmissionResponse mapToReviewerSubmissionResponse(
            Submission submission) {

        return new ReviewerSubmissionResponse(
                submission.getId(),
                submission.getForm().getId(),
                submission.getForm().getTitle(),
                submission.getAnswers(),
                submission.getStatus(),
                submission.getCategory(),
                submission.getSubmittedAt(),
                submission.getAssignedAt(),
                submission.getReviewedAt(),
                submission.getRejectionReason()
        );
    }
}

