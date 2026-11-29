package in.FormFlow.demo.Repository;

import in.FormFlow.demo.Entity.WorkflowVersion;
import in.FormFlow.demo.enums.WorkflowVersionStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WorkflowVersionRepository extends JpaRepository<WorkflowVersion, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM WorkflowVersion v WHERE v.workflowDefinition.id = :defId AND v.status = :status")
    Optional<WorkflowVersion> findForUpdateByDefinitionIdAndStatus(
            @Param("defId") UUID definitionId,
            @Param("status") WorkflowVersionStatus status
    );

    Optional<WorkflowVersion> findByWorkflowDefinition_IdAndStatus(UUID definitionId, WorkflowVersionStatus status);

    @Query("""
            SELECT v FROM WorkflowVersion v
              JOIN FETCH v.workflowDefinition d
              JOIN FETCH d.form f
              JOIN FETCH d.organization o
             WHERE f.id = :formId
               AND o.id = :orgId
               AND v.status = :status
            """)
    Optional<WorkflowVersion> findByFormIdAndOrgIdAndStatus(
            @Param("formId") UUID formId,
            @Param("orgId") UUID orgId,
            @Param("status") WorkflowVersionStatus status
    );

    @Query("""
            SELECT v FROM WorkflowVersion v
             WHERE v.workflowDefinition.form.id = :formId
               AND v.status = 'PUBLISHED'
            """)
    Optional<WorkflowVersion> findPublishedByFormId(@Param("formId") UUID formId);

    List<WorkflowVersion> findAllByWorkflowDefinition_IdOrderByVersionNumberDesc(UUID definitionId);

    @Query("SELECT COALESCE(MAX(v.versionNumber), 0) FROM WorkflowVersion v WHERE v.workflowDefinition.id = :defId")
    int findMaxVersionNumber(@Param("defId") UUID definitionId);
}
