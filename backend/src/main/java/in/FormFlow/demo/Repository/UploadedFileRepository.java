package in.FormFlow.demo.Repository;

import in.FormFlow.demo.Entity.UploadedFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UploadedFileRepository extends JpaRepository<UploadedFile, UUID> {

    List<UploadedFile> findAllBySubmission_IdAndOrganization_Id(UUID submissionId, UUID organizationId);

    List<UploadedFile> findAllByIdInAndForm_IdAndSubmissionIsNull(List<UUID> ids, UUID formId);

    Optional<UploadedFile> findByIdAndOrganization_Id(UUID id, UUID organizationId);
}
