package in.FormFlow.demo.Repository;

import in.FormFlow.demo.Entity.WorkflowDefinition;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface WorkflowDefinitionRepository extends JpaRepository<WorkflowDefinition, UUID> {

    Optional<WorkflowDefinition> findByForm_IdAndOrganization_Id(UUID formId, UUID organizationId);

    boolean existsByForm_Id(UUID formId);
}
