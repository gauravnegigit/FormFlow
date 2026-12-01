package in.FormFlow.demo.Service;

import in.FormFlow.demo.Entity.*;
import in.FormFlow.demo.Repository.*;
import in.FormFlow.demo.dto.common.PageResponse;
import in.FormFlow.demo.dto.form.RejectSubmissionRequest;
import in.FormFlow.demo.dto.workflow.WorkflowTaskResponse;
import in.FormFlow.demo.enums.*;
import in.FormFlow.demo.exception.ResourceNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
public class WorkflowEngineService {

    private static final Logger log = LoggerFactory.getLogger(WorkflowEngineService.class);

    private final WorkflowVersionRepository workflowVersionRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final WorkflowTaskRepository workflowTaskRepository;
    private final WorkflowExecutionLogRepository workflowExecutionLogRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;
    private final WorkflowGraphValidator workflowGraphValidator;
    private final WorkflowConditionEvaluator conditionEvaluator;

    public WorkflowEngineService(
            WorkflowVersionRepository workflowVersionRepository,
            WorkflowInstanceRepository workflowInstanceRepository,
            WorkflowTaskRepository workflowTaskRepository,
            WorkflowExecutionLogRepository workflowExecutionLogRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository,
            WorkflowGraphValidator workflowGraphValidator,
            WorkflowConditionEvaluator conditionEvaluator) {
        this.workflowVersionRepository = workflowVersionRepository;
        this.workflowInstanceRepository = workflowInstanceRepository;
        this.workflowTaskRepository = workflowTaskRepository;
        this.workflowExecutionLogRepository = workflowExecutionLogRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
        this.workflowGraphValidator = workflowGraphValidator;
        this.conditionEvaluator = conditionEvaluator;
    }

    /**
     * Starts sequential workflow execution when the form is workflow-enabled and has a PUBLISHED version.
     * Returns true if a workflow instance was started, false if legacy submission handling applies.
     */
    @Transactional
    public boolean startWorkflowIfPublished(Submission submission) {
        Form form = submission.getForm();
        if (!Boolean.TRUE.equals(form.getWorkflowEnabled())) {
            return false;
        }

        Optional<WorkflowVersion> publishedOpt = workflowVersionRepository.findPublishedByFormId(form.getId());
        if (publishedOpt.isEmpty()) {
            return false;
        }

        WorkflowVersion version = publishedOpt.get();
        WorkflowGraphValidator.ParsedGraph graph = workflowGraphValidator.parseForExecution(version.getGraphJson());

        WorkflowInstance instance = new WorkflowInstance();
        instance.setSubmission(submission);
        instance.setWorkflowVersion(version);
        instance.setCurrentNodeId(graph.startNodeId());
        instance.setStatus(WorkflowInstanceStatus.RUNNING);
        instance = workflowInstanceRepository.saveAndFlush(instance);

        recordLog(
                instance,
                null,
                graph.startNodeId(),
                WorkflowEventType.WORKFLOW_STARTED,
                null,
                "Started workflow version=" + version.getVersionNumber()
        );

        String nextNodeId = graph.singleOutgoing(graph.startNodeId()).target();
        advanceWorkflow(instance, graph, submission, graph.startNodeId(), nextNodeId, null);

        log.info("Started workflowInstance={} for submission={} version={}",
                instance.getId(), submission.getId(), version.getVersionNumber());

        return true;
    }

    @Transactional(readOnly = true)
    public PageResponse<WorkflowTaskResponse> getAssignedTasks(
            WorkflowTaskStatus status,
            Pageable pageable) {

        User reviewer = getAuthenticatedReviewer();
        UUID orgId = reviewer.getOrganization().getId();
        WorkflowTaskStatus targetStatus = (status != null) ? status : WorkflowTaskStatus.PENDING;
        Pageable safePageable = PageResponse.clamp(pageable, Sort.by(Sort.Direction.DESC, "assignedAt"));

        Page<WorkflowTask> tasks = workflowTaskRepository
                .findAllByReviewer_IdAndWorkflowInstance_Submission_Organization_IdAndStatus(
                        reviewer.getId(),
                        orgId,
                        targetStatus,
                        safePageable
                );

        return PageResponse.from(tasks, this::mapToTaskResponse);
    }

    @Transactional(readOnly = true)
    public WorkflowTaskResponse getAssignedTaskById(UUID taskId) {
        User reviewer = getAuthenticatedReviewer();
        UUID orgId = reviewer.getOrganization().getId();

        WorkflowTask task = workflowTaskRepository
                .findDetailForReviewer(taskId, reviewer.getId(), orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow task not found or not assigned to you"));

        return mapToTaskResponse(task);
    }

    @Transactional
    public WorkflowTaskResponse approveTask(UUID taskId) {
        User reviewer = getAuthenticatedReviewer();
        UUID reviewerId = reviewer.getId();
        UUID orgId = reviewer.getOrganization().getId();

        WorkflowTask task = lockAndAuthorizePendingTask(taskId, reviewerId, orgId);
        UUID instanceId = task.getWorkflowInstance().getId();
        String taskNodeId = task.getNodeId();

        WorkflowInstance lockedInstance = workflowInstanceRepository.findForUpdateById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow instance not found"));
        if (lockedInstance.getStatus() != WorkflowInstanceStatus.RUNNING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workflow instance is no longer running");
        }

        LocalDateTime now = LocalDateTime.now();
        int updated = workflowTaskRepository.completePendingTask(
                taskId,
                WorkflowTaskStatus.APPROVED,
                now,
                null
        );
        if (updated != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workflow task has already been completed");
        }

        // Reload after @Modifying(clearAutomatically = true) so persistence context reflects DB updates cleanly
        WorkflowInstance reloadedInstance = workflowInstanceRepository.findForUpdateById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow instance not found"));
        Submission submission = reloadedInstance.getSubmission();
        User actorRef = userRepository.getReferenceById(reviewerId);

        recordLog(
                reloadedInstance,
                taskNodeId,
                null,
                WorkflowEventType.TASK_APPROVED,
                actorRef,
                "Task approved taskId=" + taskId
        );

        WorkflowGraphValidator.ParsedGraph graph = workflowGraphValidator
                .parseForExecution(reloadedInstance.getWorkflowVersion().getGraphJson());
        String nextNodeId = graph.singleOutgoing(taskNodeId).target();

        advanceWorkflow(reloadedInstance, graph, submission, taskNodeId, nextNodeId, actorRef);

        WorkflowTask completedTask = workflowTaskRepository
                .findDetailForReviewer(taskId, reviewerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow task not found"));

        log.info("Approved workflow taskId={} instanceId={}", taskId, instanceId);
        return mapToTaskResponse(completedTask);
    }

    @Transactional
    public WorkflowTaskResponse rejectTask(UUID taskId, RejectSubmissionRequest request) {
        if (request == null || request.rejectionReason() == null || request.rejectionReason().trim().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rejection reason is required");
        }
        String reason = request.rejectionReason().trim();

        User reviewer = getAuthenticatedReviewer();
        UUID reviewerId = reviewer.getId();
        UUID orgId = reviewer.getOrganization().getId();

        WorkflowTask task = lockAndAuthorizePendingTask(taskId, reviewerId, orgId);
        UUID instanceId = task.getWorkflowInstance().getId();
        String taskNodeId = task.getNodeId();

        WorkflowInstance lockedInstance = workflowInstanceRepository.findForUpdateById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow instance not found"));
        if (lockedInstance.getStatus() != WorkflowInstanceStatus.RUNNING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workflow instance is no longer running");
        }

        LocalDateTime now = LocalDateTime.now();
        int updated = workflowTaskRepository.completePendingTask(
                taskId,
                WorkflowTaskStatus.REJECTED,
                now,
                reason
        );
        if (updated != 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workflow task has already been completed");
        }

        WorkflowInstance reloadedInstance = workflowInstanceRepository.findForUpdateById(instanceId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow instance not found"));
        Submission submission = reloadedInstance.getSubmission();
        User actorRef = userRepository.getReferenceById(reviewerId);

        reloadedInstance.setStatus(WorkflowInstanceStatus.REJECTED);
        reloadedInstance.setCompletedAt(now);
        workflowInstanceRepository.save(reloadedInstance);

        submission.setStatus(SubmissionStatus.REJECTED);
        submission.setReviewedAt(now);
        submission.setRejectionReason(reason);
        submissionRepository.save(submission);

        recordLog(
                reloadedInstance,
                taskNodeId,
                null,
                WorkflowEventType.TASK_REJECTED,
                actorRef,
                "Task rejected taskId=" + taskId
        );
        recordLog(
                reloadedInstance,
                taskNodeId,
                null,
                WorkflowEventType.WORKFLOW_REJECTED,
                actorRef,
                "Workflow terminated immediately after rejection"
        );

        WorkflowTask completedTask = workflowTaskRepository
                .findDetailForReviewer(taskId, reviewerId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow task not found"));

        log.info("Rejected workflow taskId={} instanceId={}", taskId, instanceId);
        return mapToTaskResponse(completedTask);
    }

    private WorkflowTask lockAndAuthorizePendingTask(UUID taskId, UUID reviewerId, UUID orgId) {
        WorkflowTask task = workflowTaskRepository.findForUpdateById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow task not found"));

        UUID taskOrgId = task.getWorkflowInstance().getSubmission().getOrganization().getId();
        if (!taskOrgId.equals(orgId)) {
            throw new ResourceNotFoundException("Workflow task not found");
        }

        if (!task.getReviewer().getId().equals(reviewerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not assigned to this workflow task");
        }

        if (task.getStatus() != WorkflowTaskStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Workflow task has already been completed");
        }

        return task;
    }

    private void advanceWorkflow(
            WorkflowInstance instance,
            WorkflowGraphValidator.ParsedGraph graph,
            Submission submission,
            String fromNodeId,
            String targetNodeId,
            User actor) {

        int steps = 0;
        int maxSteps = graph.nodesById().size() + 2;

        while (true) {
            if (++steps > maxSteps) {
                throw new IllegalStateException("Exceeded maximum workflow step limit");
            }

            WorkflowGraphValidator.WorkflowNodeDef node = graph.node(targetNodeId);
            if (node == null) {
                throw new IllegalStateException("Workflow node not found: " + targetNodeId);
            }

            recordLog(
                    instance,
                    fromNodeId,
                    node.id(),
                    WorkflowEventType.NODE_ENTERED,
                    actor,
                    "Entered " + node.type() + " node"
            );

            switch (node.type()) {
                case REVIEWER -> {
                    UUID nextReviewerId = UUID.fromString(node.config().get("reviewerId").asString().trim());
                    User assignedReviewer = userRepository.findById(nextReviewerId)
                            .orElseThrow(() -> new IllegalStateException("Configured workflow reviewer not found"));

                    if (assignedReviewer.getRole() != UserRole.REVIEWER
                            || assignedReviewer.getOrganization() == null
                            || !assignedReviewer.getOrganization().getId().equals(submission.getOrganization().getId())) {
                        throw new IllegalStateException("Configured workflow reviewer is invalid for this organization");
                    }

                    WorkflowTask task = new WorkflowTask();
                    task.setWorkflowInstance(instance);
                    task.setNodeId(node.id());
                    task.setReviewer(assignedReviewer);
                    task.setStatus(WorkflowTaskStatus.PENDING);
                    task.setActiveInstanceId(instance.getId());
                    task = workflowTaskRepository.saveAndFlush(task);

                    instance.setCurrentNodeId(node.id());
                    workflowInstanceRepository.save(instance);

                    recordLog(
                            instance,
                            fromNodeId,
                            node.id(),
                            WorkflowEventType.TASK_CREATED,
                            actor,
                            "Created taskId=" + task.getId() + " reviewerId=" + assignedReviewer.getId()
                    );
                    return;
                }
                case CONDITION -> {
                    boolean branchTrue = conditionEvaluator.evaluate(
                            node,
                            submission.getAnswers(),
                            submission.getForm().getSchema()
                    );
                    WorkflowGraphValidator.WorkflowEdgeDef edge = graph.branchOutgoing(node.id(), branchTrue);

                    instance.setCurrentNodeId(node.id());
                    recordLog(
                            instance,
                            node.id(),
                            edge.target(),
                            WorkflowEventType.CONDITION_EVALUATED,
                            actor,
                            "fieldId=" + node.config().get("fieldId").asString()
                                    + " branch=" + (branchTrue ? "TRUE" : "FALSE")
                    );

                    fromNodeId = node.id();
                    targetNodeId = edge.target();
                }
                case END -> {
                    LocalDateTime now = LocalDateTime.now();
                    instance.setCurrentNodeId(node.id());
                    instance.setStatus(WorkflowInstanceStatus.COMPLETED);
                    instance.setCompletedAt(now);
                    workflowInstanceRepository.save(instance);

                    submission.setStatus(SubmissionStatus.APPROVED);
                    submission.setReviewedAt(now);
                    submission.setRejectionReason(null);
                    submissionRepository.save(submission);

                    recordLog(
                            instance,
                            fromNodeId,
                            node.id(),
                            WorkflowEventType.WORKFLOW_COMPLETED,
                            actor,
                            "Workflow completed; submission approved"
                    );
                    return;
                }
                case START -> throw new IllegalStateException("Workflow cannot transition back to START");
            }
        }
    }

    private void recordLog(
            WorkflowInstance instance,
            String fromNodeId,
            String toNodeId,
            WorkflowEventType eventType,
            User actor,
            String details) {

        WorkflowExecutionLog logEntry = new WorkflowExecutionLog();
        logEntry.setWorkflowInstance(instance);
        logEntry.setFromNodeId(fromNodeId);
        logEntry.setToNodeId(toNodeId);
        logEntry.setEventType(eventType);
        logEntry.setActor(actor);
        logEntry.setDetails(details);
        workflowExecutionLogRepository.save(logEntry);
    }

    private User getAuthenticatedReviewer() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated() || authentication.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        UUID userId = UUID.fromString(authentication.getName());
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        if (user.getRole() != UserRole.REVIEWER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only reviewers can access workflow tasks");
        }
        if (user.getOrganization() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User does not belong to any organization");
        }
        return user;
    }

    private WorkflowTaskResponse mapToTaskResponse(WorkflowTask task) {
        WorkflowInstance instance = task.getWorkflowInstance();
        Submission submission = instance.getSubmission();
        Form form = submission.getForm();
        User reviewer = task.getReviewer();

        return new WorkflowTaskResponse(
                task.getId(),
                instance.getId(),
                submission.getId(),
                form.getId(),
                form.getTitle(),
                task.getNodeId(),
                task.getStatus(),
                submission.getStatus(),
                submission.getAnswers(),
                submission.getCategory(),
                reviewer.getId(),
                reviewer.getName(),
                task.getAssignedAt(),
                submission.getSubmittedAt(),
                task.getCompletedAt(),
                task.getRejectionReason()
        );
    }
}
