package in.FormFlow.demo.Entity;

import in.FormFlow.demo.enums.WorkflowTaskStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "workflow_tasks")
@Getter
@Setter
@NoArgsConstructor
public class WorkflowTask {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "workflow_instance_id", nullable = false)
    private WorkflowInstance workflowInstance;

    @Column(name = "node_id", nullable = false, length = 100)
    private String nodeId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewer_id", nullable = false)
    private User reviewer;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private WorkflowTaskStatus status = WorkflowTaskStatus.PENDING;

    /**
     * Database-enforced guard ensuring at most one PENDING task per workflow instance.
     * Set to workflowInstance.id while PENDING, cleared to NULL on completion.
     */
    @Column(name = "active_instance_id", unique = true)
    private UUID activeInstanceId;

    @Column(name = "assigned_at", nullable = false, updatable = false)
    private LocalDateTime assignedAt;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @PrePersist
    protected void onCreate() {
        if (assignedAt == null) {
            assignedAt = LocalDateTime.now();
        }
        if (status == null) {
            status = WorkflowTaskStatus.PENDING;
        }
    }
}
