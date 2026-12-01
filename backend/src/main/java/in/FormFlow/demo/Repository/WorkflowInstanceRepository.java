package in.FormFlow.demo.Repository;

import in.FormFlow.demo.Entity.WorkflowInstance;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface WorkflowInstanceRepository extends JpaRepository<WorkflowInstance, UUID> {

    Optional<WorkflowInstance> findBySubmission_Id(UUID submissionId);

    boolean existsBySubmission_Id(UUID submissionId);

    @Query("""
            SELECT wi FROM WorkflowInstance wi
              JOIN FETCH wi.workflowVersion wv
              JOIN FETCH wi.submission s
             WHERE s.id = :submissionId
               AND s.organization.id = :orgId
            """)
    Optional<WorkflowInstance> findBySubmissionIdAndOrgId(
            @Param("submissionId") UUID submissionId,
            @Param("orgId") UUID orgId
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT wi FROM WorkflowInstance wi WHERE wi.id = :id")
    Optional<WorkflowInstance> findForUpdateById(@Param("id") UUID id);
}
