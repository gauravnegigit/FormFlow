package in.FormFlow.demo.Repository;

import in.FormFlow.demo.Entity.WorkflowTask;
import in.FormFlow.demo.enums.WorkflowTaskStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WorkflowTaskRepository extends JpaRepository<WorkflowTask, UUID> {

    Page<WorkflowTask> findAllByReviewer_IdAndWorkflowInstance_Submission_Organization_Id(
            UUID reviewerId,
            UUID organizationId,
            Pageable pageable
    );

    Page<WorkflowTask> findAllByReviewer_IdAndWorkflowInstance_Submission_Organization_IdAndStatus(
            UUID reviewerId,
            UUID organizationId,
            WorkflowTaskStatus status,
            Pageable pageable
    );

    @Query("""
            SELECT t FROM WorkflowTask t
              JOIN FETCH t.workflowInstance wi
              JOIN FETCH wi.submission s
              JOIN FETCH s.form f
              JOIN FETCH t.reviewer r
             WHERE t.id = :taskId
               AND r.id = :reviewerId
               AND s.organization.id = :orgId
            """)
    Optional<WorkflowTask> findDetailForReviewer(
            @Param("taskId") UUID taskId,
            @Param("reviewerId") UUID reviewerId,
            @Param("orgId") UUID orgId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT t FROM WorkflowTask t
              JOIN FETCH t.workflowInstance wi
              JOIN FETCH wi.workflowVersion wv
              JOIN FETCH wi.submission s
              JOIN FETCH s.form f
              JOIN FETCH s.organization o
              JOIN FETCH t.reviewer r
             WHERE t.id = :taskId
            """)
    Optional<WorkflowTask> findForUpdateById(@Param("taskId") UUID taskId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE WorkflowTask t
               SET t.status = :status,
                   t.completedAt = :completedAt,
                   t.rejectionReason = :rejectionReason,
                   t.activeInstanceId = NULL
             WHERE t.id = :taskId
               AND t.status = in.FormFlow.demo.enums.WorkflowTaskStatus.PENDING
               AND t.activeInstanceId IS NOT NULL
            """)
    int completePendingTask(
            @Param("taskId") UUID taskId,
            @Param("status") WorkflowTaskStatus status,
            @Param("completedAt") LocalDateTime completedAt,
            @Param("rejectionReason") String rejectionReason
    );

    @Query("""
            SELECT t FROM WorkflowTask t
              JOIN FETCH t.reviewer r
             WHERE t.workflowInstance.id = :instanceId
             ORDER BY t.assignedAt ASC
            """)
    List<WorkflowTask> findAllByWorkflowInstanceIdOrderByAssignedAtAsc(@Param("instanceId") UUID instanceId);

    @Query("""
            SELECT t FROM WorkflowTask t
              JOIN FETCH t.reviewer r
             WHERE t.workflowInstance.submission.id = :submissionId
               AND t.status = :status
            """)
    Optional<WorkflowTask> findFirstBySubmissionIdAndStatus(
            @Param("submissionId") UUID submissionId,
            @Param("status") WorkflowTaskStatus status
    );

    boolean existsByWorkflowInstance_Submission_IdAndReviewer_Id(UUID submissionId, UUID reviewerId);
}
