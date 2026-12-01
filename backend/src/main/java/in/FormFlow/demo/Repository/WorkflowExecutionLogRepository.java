package in.FormFlow.demo.Repository;

import in.FormFlow.demo.Entity.WorkflowExecutionLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface WorkflowExecutionLogRepository extends JpaRepository<WorkflowExecutionLog, UUID> {

    @Query("""
            SELECT l FROM WorkflowExecutionLog l
              LEFT JOIN FETCH l.actor a
             WHERE l.workflowInstance.id = :instanceId
             ORDER BY l.createdAt ASC
            """)
    List<WorkflowExecutionLog> findAllByWorkflowInstanceIdOrderByCreatedAtAsc(@Param("instanceId") UUID instanceId);
}
