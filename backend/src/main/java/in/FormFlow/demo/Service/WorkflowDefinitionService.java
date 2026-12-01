package in.FormFlow.demo.Service;

import in.FormFlow.demo.Entity.*;
import in.FormFlow.demo.Repository.*;
import in.FormFlow.demo.dto.workflow.*;
import in.FormFlow.demo.enums.UserRole;
import in.FormFlow.demo.enums.WorkflowVersionStatus;
import in.FormFlow.demo.exception.ResourceNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class WorkflowDefinitionService {

    private static final Logger log = LoggerFactory.getLogger(WorkflowDefinitionService.class);

    private final FormRepository formRepository;
    private final UserRepository userRepository;
    private final WorkflowDefinitionRepository workflowDefinitionRepository;
    private final WorkflowVersionRepository workflowVersionRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final WorkflowTaskRepository workflowTaskRepository;
    private final WorkflowExecutionLogRepository workflowExecutionLogRepository;
    private final WorkflowGraphValidator workflowGraphValidator;

    public WorkflowDefinitionService(
            FormRepository formRepository,
            UserRepository userRepository,
            WorkflowDefinitionRepository workflowDefinitionRepository,
            WorkflowVersionRepository workflowVersionRepository,
            WorkflowInstanceRepository workflowInstanceRepository,
            WorkflowTaskRepository workflowTaskRepository,
            WorkflowExecutionLogRepository workflowExecutionLogRepository,
            WorkflowGraphValidator workflowGraphValidator) {
        this.formRepository = formRepository;
        this.userRepository = userRepository;
        this.workflowDefinitionRepository = workflowDefinitionRepository;
        this.workflowVersionRepository = workflowVersionRepository;
        this.workflowInstanceRepository = workflowInstanceRepository;
        this.workflowTaskRepository = workflowTaskRepository;
        this.workflowExecutionLogRepository = workflowExecutionLogRepository;
        this.workflowGraphValidator = workflowGraphValidator;
    }

    @Transactional
    public WorkflowVersionResponse createDraft(UUID formId, SaveWorkflowDraftRequest request) {
        User admin = getAuthenticatedAdmin();
        Form form = getEligibleAdminForm(formId, admin.getOrganization().getId());

        workflowGraphValidator.validateAndParse(request.graph(), form);

        WorkflowDefinition definition = workflowDefinitionRepository
                .findByForm_IdAndOrganization_Id(formId, admin.getOrganization().getId())
                .orElse(null);

        if (definition == null) {
            definition = new WorkflowDefinition();
            definition.setForm(form);
            definition.setOrganization(admin.getOrganization());
            definition.setCreatedBy(admin);
            definition.setName(resolveName(request.name(), form.getTitle() + " Workflow"));
            definition = workflowDefinitionRepository.save(definition);
        } else {
            boolean draftExists = workflowVersionRepository
                    .findByWorkflowDefinition_IdAndStatus(definition.getId(), WorkflowVersionStatus.DRAFT)
                    .isPresent();
            if (draftExists) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "A draft workflow already exists for this form; update the existing draft instead"
                );
            }
            if (request.name() != null && !request.name().isBlank()) {
                definition.setName(request.name().trim());
                definition = workflowDefinitionRepository.save(definition);
            }
        }

        int nextVersionNumber = workflowVersionRepository.findMaxVersionNumber(definition.getId()) + 1;

        WorkflowVersion draft = new WorkflowVersion();
        draft.setWorkflowDefinition(definition);
        draft.setVersionNumber(nextVersionNumber);
        draft.setGraphJson(request.graph());
        draft.setStatus(WorkflowVersionStatus.DRAFT);

        WorkflowVersion savedDraft = workflowVersionRepository.save(draft);
        log.info("Created workflow draft version={} definitionId={} formId={}",
                savedDraft.getVersionNumber(), definition.getId(), formId);

        return mapToVersionResponse(savedDraft);
    }

    @Transactional(readOnly = true)
    public WorkflowVersionResponse getDraft(UUID formId) {
        User admin = getAuthenticatedAdmin();
        getEligibleAdminForm(formId, admin.getOrganization().getId());

        WorkflowVersion draft = workflowVersionRepository
                .findByFormIdAndOrgIdAndStatus(formId, admin.getOrganization().getId(), WorkflowVersionStatus.DRAFT)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow draft not found"));

        return mapToVersionResponse(draft);
    }

    @Transactional
    public WorkflowVersionResponse updateDraft(UUID formId, SaveWorkflowDraftRequest request) {
        User admin = getAuthenticatedAdmin();
        UUID orgId = admin.getOrganization().getId();
        Form form = getEligibleAdminForm(formId, orgId);

        WorkflowDefinition definition = workflowDefinitionRepository
                .findByForm_IdAndOrganization_Id(formId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow definition not found"));

        WorkflowVersion draft = workflowVersionRepository
                .findForUpdateByDefinitionIdAndStatus(definition.getId(), WorkflowVersionStatus.DRAFT)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Published workflow versions are immutable; create a new draft version before editing"
                ));

        workflowGraphValidator.validateAndParse(request.graph(), form);

        if (request.name() != null && !request.name().isBlank()) {
            definition.setName(request.name().trim());
            workflowDefinitionRepository.save(definition);
        }

        draft.setGraphJson(request.graph());
        WorkflowVersion saved = workflowVersionRepository.save(draft);

        log.info("Updated workflow draft id={} version={} formId={}",
                saved.getId(), saved.getVersionNumber(), formId);

        return mapToVersionResponse(saved);
    }

    @Transactional(readOnly = true)
    public WorkflowValidationResponse validateWorkflowGraph(UUID formId, ValidateWorkflowRequest request) {
        User admin = getAuthenticatedAdmin();
        Form form = getEligibleAdminForm(formId, admin.getOrganization().getId());

        workflowGraphValidator.validateAndParse(request.graph(), form);
        return new WorkflowValidationResponse(true, List.of());
    }

    @Transactional
    public WorkflowVersionResponse publishWorkflow(UUID formId) {
        User admin = getAuthenticatedAdmin();
        UUID orgId = admin.getOrganization().getId();
        Form form = getEligibleAdminForm(formId, orgId);

        WorkflowDefinition definition = workflowDefinitionRepository
                .findByForm_IdAndOrganization_Id(formId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow definition not found"));

        WorkflowVersion draft = workflowVersionRepository
                .findForUpdateByDefinitionIdAndStatus(definition.getId(), WorkflowVersionStatus.DRAFT)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "No draft workflow version available to publish"
                ));

        // Re-validate against current form schema and reviewers right before publishing
        workflowGraphValidator.validateAndParse(draft.getGraphJson(), form);

        workflowVersionRepository
                .findForUpdateByDefinitionIdAndStatus(definition.getId(), WorkflowVersionStatus.PUBLISHED)
                .ifPresent(currentPublished -> {
                    currentPublished.setStatus(WorkflowVersionStatus.ARCHIVED);
                    workflowVersionRepository.save(currentPublished);
                });

        draft.setStatus(WorkflowVersionStatus.PUBLISHED);
        draft.setPublishedAt(LocalDateTime.now());
        WorkflowVersion published = workflowVersionRepository.save(draft);

        log.info("Published workflow version={} definitionId={} formId={}",
                published.getVersionNumber(), definition.getId(), formId);

        return mapToVersionResponse(published);
    }

    @Transactional(readOnly = true)
    public WorkflowVersionResponse getPublishedWorkflow(UUID formId) {
        User admin = getAuthenticatedAdmin();
        UUID orgId = admin.getOrganization().getId();

        formRepository.findByIdAndOrganization_Id(formId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Form not found"));

        WorkflowVersion published = workflowVersionRepository
                .findByFormIdAndOrgIdAndStatus(formId, orgId, WorkflowVersionStatus.PUBLISHED)
                .orElseThrow(() -> new ResourceNotFoundException("No published workflow found for this form"));

        return mapToVersionResponse(published);
    }

    @Transactional(readOnly = true)
    public List<WorkflowVersionResponse> getWorkflowVersions(UUID formId) {
        User admin = getAuthenticatedAdmin();
        UUID orgId = admin.getOrganization().getId();

        formRepository.findByIdAndOrganization_Id(formId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Form not found"));

        WorkflowDefinition definition = workflowDefinitionRepository
                .findByForm_IdAndOrganization_Id(formId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow definition not found"));

        return workflowVersionRepository
                .findAllByWorkflowDefinition_IdOrderByVersionNumberDesc(definition.getId())
                .stream()
                .map(this::mapToVersionResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public WorkflowSubmissionHistoryResponse getSubmissionWorkflowHistory(UUID submissionId) {
        User admin = getAuthenticatedAdmin();
        UUID orgId = admin.getOrganization().getId();

        WorkflowInstance instance = workflowInstanceRepository
                .findBySubmissionIdAndOrgId(submissionId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow execution history not found for submission"));

        List<WorkflowTaskSummaryDto> tasks = workflowTaskRepository
                .findAllByWorkflowInstanceIdOrderByAssignedAtAsc(instance.getId())
                .stream()
                .map(t -> new WorkflowTaskSummaryDto(
                        t.getId(),
                        t.getNodeId(),
                        t.getReviewer().getId(),
                        t.getReviewer().getName(),
                        t.getStatus(),
                        t.getAssignedAt(),
                        t.getCompletedAt(),
                        t.getRejectionReason()
                ))
                .toList();

        List<WorkflowExecutionLogResponse> logs = workflowExecutionLogRepository
                .findAllByWorkflowInstanceIdOrderByCreatedAtAsc(instance.getId())
                .stream()
                .map(l -> new WorkflowExecutionLogResponse(
                        l.getId(),
                        l.getFromNodeId(),
                        l.getToNodeId(),
                        l.getEventType(),
                        l.getActor() != null ? l.getActor().getId() : null,
                        l.getActor() != null ? l.getActor().getName() : null,
                        l.getDetails(),
                        l.getCreatedAt()
                ))
                .toList();

        return new WorkflowSubmissionHistoryResponse(
                instance.getId(),
                instance.getSubmission().getId(),
                instance.getSubmission().getForm().getId(),
                instance.getWorkflowVersion().getId(),
                instance.getWorkflowVersion().getVersionNumber(),
                instance.getStatus(),
                instance.getCurrentNodeId(),
                instance.getStartedAt(),
                instance.getCompletedAt(),
                tasks,
                logs
        );
    }

    private Form getEligibleAdminForm(UUID formId, UUID orgId) {
        Form form = formRepository.findByIdAndOrganization_Id(formId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Form not found"));

        if (!Boolean.TRUE.equals(form.getWorkflowEnabled())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Workflows are only supported for forms created after workflow engine introduction"
            );
        }
        return form;
    }

    private User getAuthenticatedAdmin() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || authentication.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        UUID userId = UUID.fromString(authentication.getName());
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (user.getRole() != UserRole.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only admins can manage workflows");
        }
        if (user.getOrganization() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User does not belong to any organization");
        }
        return user;
    }

    private String resolveName(String requestedName, String fallbackName) {
        if (requestedName != null && !requestedName.isBlank()) {
            return requestedName.trim();
        }
        return fallbackName.length() > 255 ? fallbackName.substring(0, 255) : fallbackName;
    }

    private WorkflowVersionResponse mapToVersionResponse(WorkflowVersion version) {
        WorkflowDefinition def = version.getWorkflowDefinition();
        return new WorkflowVersionResponse(
                version.getId(),
                def.getId(),
                def.getForm().getId(),
                def.getName(),
                version.getVersionNumber(),
                version.getStatus(),
                version.getGraphJson(),
                version.getPublishedAt(),
                version.getCreatedAt(),
                version.getUpdatedAt()
        );
    }
}
