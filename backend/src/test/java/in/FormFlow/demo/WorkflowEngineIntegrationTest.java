package in.FormFlow.demo;

import in.FormFlow.demo.Entity.Form;
import in.FormFlow.demo.Entity.Submission;
import in.FormFlow.demo.Repository.*;
import in.FormFlow.demo.enums.FormStatus;
import in.FormFlow.demo.enums.SubmissionStatus;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class WorkflowEngineIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private FormRepository formRepository;

    @Autowired
    private SubmissionRepository submissionRepository;

    @Autowired
    private WorkflowInstanceRepository workflowInstanceRepository;

    @Autowired
    private WorkflowTaskRepository workflowTaskRepository;

    @Autowired
    private WorkflowVersionRepository workflowVersionRepository;

    private static final String SCHEMA_JSON = """
            {
              "fields": [
                { "id": "applicantName", "label": "Name", "type": "text", "required": true },
                { "id": "email", "label": "Email", "type": "email", "required": true },
                { "id": "amount", "label": "Amount", "type": "number", "required": true },
                { "id": "department", "label": "Department", "type": "select", "required": true,
                  "options": [
                    { "label": "Engineering", "value": "eng" },
                    { "label": "Finance", "value": "fin" }
                  ]
                }
              ]
            }
            """;

    private String login(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "email": "%s", "password": "%s" }
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString())
                .get("accessToken").asString();
    }

    private String onboardAdmin(String name, String email, String password, String orgName) throws Exception {
        String superToken = login("owner@formflow.test", "OwnerPass123!");
        MvcResult orgRes = mockMvc.perform(post("/api/platform/organizations")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "%s" }
                                """.formatted(orgName)))
                .andExpect(status().isCreated())
                .andReturn();
        String orgId = objectMapper.readTree(orgRes.getResponse().getContentAsString()).get("id").asString();

        MvcResult invRes = mockMvc.perform(post("/api/platform/organizations/{orgId}/invitations", orgId)
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isCreated())
                .andReturn();
        String invToken = objectMapper.readTree(invRes.getResponse().getContentAsString())
                .get("invitationToken").asString();

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "%s",
                                  "email": "%s",
                                  "password": "%s",
                                  "invitationToken": "%s"
                                }
                                """.formatted(name, email, password, invToken)))
                .andExpect(status().isCreated());

        return login(email, password);
    }

    private String createReviewer(String adminToken, String name, String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/admin/reviewers")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "%s", "email": "%s", "password": "%s" }
                                """.formatted(name, email, password)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asString();
    }

    private JsonNode createAndPublishForm(String adminToken, String title) throws Exception {
        MvcResult createRes = mockMvc.perform(post("/api/forms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "%s",
                                  "description": "Workflow form",
                                  "schema": %s
                                }
                                """.formatted(title, SCHEMA_JSON)))
                .andExpect(status().isCreated())
                .andReturn();
        String formId = objectMapper.readTree(createRes.getResponse().getContentAsString()).get("id").asString();

        MvcResult pubRes = mockMvc.perform(patch("/api/forms/{id}/publish", formId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(pubRes.getResponse().getContentAsString());
    }

    private String conditionalGraph(String reviewerAId, String reviewerBId) {
        return """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 100, "y": 200 }, "config": {} },
                    { "id": "rev-a", "type": "REVIEWER", "position": { "x": 300, "y": 200 }, "config": { "reviewerId": "%s" } },
                    { "id": "cond-1", "type": "CONDITION", "position": { "x": 500, "y": 200 },
                      "config": { "fieldId": "amount", "operator": "GREATER_THAN", "value": 1000 } },
                    { "id": "rev-b", "type": "REVIEWER", "position": { "x": 700, "y": 100 }, "config": { "reviewerId": "%s" } },
                    { "id": "end-1", "type": "END", "position": { "x": 900, "y": 200 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "rev-a", "branch": null },
                    { "id": "e2", "source": "rev-a", "target": "cond-1", "branch": null },
                    { "id": "e3", "source": "cond-1", "target": "rev-b", "branch": "TRUE" },
                    { "id": "e4", "source": "cond-1", "target": "end-1", "branch": "FALSE" },
                    { "id": "e5", "source": "rev-b", "target": "end-1", "branch": null }
                  ]
                }
                """.formatted(reviewerAId, reviewerBId);
    }

    private String linearGraph(String reviewerId) {
        return """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 100, "y": 100 }, "config": {} },
                    { "id": "rev-1", "type": "REVIEWER", "position": { "x": 300, "y": 100 }, "config": { "reviewerId": "%s" } },
                    { "id": "end-1", "type": "END", "position": { "x": 500, "y": 100 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "rev-1", "branch": null },
                    { "id": "e2", "source": "rev-1", "target": "end-1", "branch": null }
                  ]
                }
                """.formatted(reviewerId);
    }

    private JsonNode submitPublic(String slug, int amount, String department) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/submissions/public/{slug}", slug)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "category": "expense",
                                  "answers": {
                                    "applicantName": "Alice Applicant",
                                    "email": "alice@example.com",
                                    "amount": %d,
                                    "department": "%s"
                                  }
                                }
                                """.formatted(amount, department)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    @Test
    void workflowValidationRejectsInvalidGraphsTopologyReviewersAndConditions() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String adminB = onboardAdmin("Admin B", "adminb@orgb.com", "Password123!", "OrgB");
        String revA = createReviewer(adminA, "Reviewer A", "reva@orga.com", "Password123!");
        String revB = createReviewer(adminB, "Reviewer B", "revb@orgb.com", "Password123!");
        String formId = createAndPublishForm(adminA, "Expense Form").get("id").asString();

        // 1. Valid draft creation (#1)
        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Expense Approval", "graph": %s }
                                """.formatted(linearGraph(revA))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status", is("DRAFT")))
                .andExpect(jsonPath("$.versionNumber", is(1)));

        // 2. Invalid graph (CONDITION missing FALSE branch) (#2)
        String missingFalseGraph = """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 0, "y": 0 }, "config": {} },
                    { "id": "cond-1", "type": "CONDITION", "position": { "x": 100, "y": 0 },
                      "config": { "fieldId": "amount", "operator": "GREATER_THAN", "value": 100 } },
                    { "id": "end-1", "type": "END", "position": { "x": 200, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "cond-1" },
                    { "id": "e2", "source": "cond-1", "target": "end-1", "branch": "TRUE" }
                  ]
                }
                """;
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(missingFalseGraph)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors", not(empty())));

        // 3. Zero START nodes & Two START nodes (#3)
        String twoStartsGraph = """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 0, "y": 0 }, "config": {} },
                    { "id": "start-2", "type": "START", "position": { "x": 0, "y": 100 }, "config": {} },
                    { "id": "end-1", "type": "END", "position": { "x": 200, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "end-1" },
                    { "id": "e2", "source": "start-2", "target": "end-1" }
                  ]
                }
                """;
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(twoStartsGraph)))
                .andExpect(status().isBadRequest());

        String noStartGraph = """
                {
                  "nodes": [
                    { "id": "rev-1", "type": "REVIEWER", "position": { "x": 0, "y": 0 }, "config": { "reviewerId": "%s" } },
                    { "id": "end-1", "type": "END", "position": { "x": 200, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "rev-1", "target": "end-1" }
                  ]
                }
                """.formatted(revA);
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(noStartGraph)))
                .andExpect(status().isBadRequest());

        // 4. Unreachable node (#4)
        String unreachableGraph = """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 0, "y": 0 }, "config": {} },
                    { "id": "orphan-rev", "type": "REVIEWER", "position": { "x": 100, "y": 100 }, "config": { "reviewerId": "%s" } },
                    { "id": "end-1", "type": "END", "position": { "x": 200, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "end-1" },
                    { "id": "e2", "source": "orphan-rev", "target": "end-1" }
                  ]
                }
                """.formatted(revA);
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(unreachableGraph)))
                .andExpect(status().isBadRequest());

        // 5. Cycle rejection (#5)
        String cycleGraph = """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 0, "y": 0 }, "config": {} },
                    { "id": "cond-1", "type": "CONDITION", "position": { "x": 100, "y": 0 },
                      "config": { "fieldId": "amount", "operator": "GREATER_THAN", "value": 10 } },
                    { "id": "rev-1", "type": "REVIEWER", "position": { "x": 200, "y": 0 }, "config": { "reviewerId": "%s" } },
                    { "id": "end-1", "type": "END", "position": { "x": 300, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "cond-1" },
                    { "id": "e2", "source": "cond-1", "target": "rev-1", "branch": "TRUE" },
                    { "id": "e3", "source": "cond-1", "target": "end-1", "branch": "FALSE" },
                    { "id": "e4", "source": "rev-1", "target": "cond-1" }
                  ]
                }
                """.formatted(revA);
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(cycleGraph)))
                .andExpect(status().isBadRequest());

        // 6. Cross-organization reviewer rejected (#6)
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(linearGraph(revB))))
                .andExpect(status().isBadRequest());

        // 7. Invalid condition field & incompatible operator rejected (#7)
        String badFieldGraph = """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 0, "y": 0 }, "config": {} },
                    { "id": "cond-1", "type": "CONDITION", "position": { "x": 100, "y": 0 },
                      "config": { "fieldId": "nonexistentField", "operator": "EQUALS", "value": "x" } },
                    { "id": "end-1", "type": "END", "position": { "x": 200, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "cond-1" },
                    { "id": "e2", "source": "cond-1", "target": "end-1", "branch": "TRUE" },
                    { "id": "e3", "source": "cond-1", "target": "end-1", "branch": "FALSE" }
                  ]
                }
                """;
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(badFieldGraph)))
                .andExpect(status().isBadRequest());

        String badOperatorGraph = """
                {
                  "nodes": [
                    { "id": "start-1", "type": "START", "position": { "x": 0, "y": 0 }, "config": {} },
                    { "id": "cond-1", "type": "CONDITION", "position": { "x": 100, "y": 0 },
                      "config": { "fieldId": "email", "operator": "GREATER_THAN", "value": 5 } },
                    { "id": "end-1", "type": "END", "position": { "x": 200, "y": 0 }, "config": {} }
                  ],
                  "edges": [
                    { "id": "e1", "source": "start-1", "target": "cond-1" },
                    { "id": "e2", "source": "cond-1", "target": "end-1", "branch": "TRUE" },
                    { "id": "e3", "source": "cond-1", "target": "end-1", "branch": "FALSE" }
                  ]
                }
                """;
        mockMvc.perform(post("/api/forms/{formId}/workflow/validate", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "graph": %s }
                                """.formatted(badOperatorGraph)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void workflowPublicationImmutabilityAndCrossTenantIsolation() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String adminB = onboardAdmin("Admin B", "adminb@orgb.com", "Password123!", "OrgB");
        String revA1 = createReviewer(adminA, "Reviewer A1", "reva1@orga.com", "Password123!");
        String revA2 = createReviewer(adminA, "Reviewer A2", "reva2@orga.com", "Password123!");
        String formId = createAndPublishForm(adminA, "Versioned Form").get("id").asString();

        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "V1 Workflow", "graph": %s }
                                """.formatted(linearGraph(revA1))))
                .andExpect(status().isCreated());

        // Cross-tenant admin cannot read, edit, or publish (#20)
        mockMvc.perform(get("/api/forms/{formId}/workflow/draft", formId)
                        .header("Authorization", "Bearer " + adminB))
                .andExpect(status().isNotFound());
        mockMvc.perform(put("/api/forms/{formId}/workflow/draft", formId)
                        .header("Authorization", "Bearer " + adminB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Hijack", "graph": %s }
                                """.formatted(linearGraph(revA1))))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminB))
                .andExpect(status().isNotFound());

        // Publish (#8)
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("PUBLISHED")))
                .andExpect(jsonPath("$.versionNumber", is(1)))
                .andExpect(jsonPath("$.publishedAt", notNullValue()));

        // Published version is immutable — PUT /draft without new draft returns 409 (#9)
        mockMvc.perform(put("/api/forms/{formId}/workflow/draft", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Overwrite", "graph": %s }
                                """.formatted(linearGraph(revA2))))
                .andExpect(status().isConflict());
    }

    @Test
    void sequentialConditionalRoutingTrueAndFalseBranchesWorkEndToEnd() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String revAId = createReviewer(adminA, "Reviewer A", "reva@orga.com", "Password123!");
        String revBId = createReviewer(adminA, "Reviewer B", "revb@orga.com", "Password123!");
        String revAToken = login("reva@orga.com", "Password123!");
        String revBToken = login("revb@orga.com", "Password123!");

        JsonNode form = createAndPublishForm(adminA, "Conditional Expense Form");
        String formId = form.get("id").asString();
        String slug = form.get("publicSlug").asString();

        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Conditional Flow", "graph": %s }
                                """.formatted(conditionalGraph(revAId, revBId))))
                .andExpect(status().isCreated());
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk());

        // --- Case 1: amount=5000 (TRUE branch -> REV_A -> REV_B -> END) (#10, #11, #12, #13, #17) ---
        JsonNode subTrue = submitPublic(slug, 5000, "eng");
        String subTrueId = subTrue.get("id").asString();
        String tokenTrue = subTrue.get("trackingToken").asString();

        // Single source of truth: submissions.assignedReviewer stays null; manual assign blocked with 409
        Submission dbSubTrue = submissionRepository.findById(UUID.fromString(subTrueId)).orElseThrow();
        assertNull(dbSubTrue.getAssignedReviewer());
        mockMvc.perform(patch("/api/admin/submissions/{id}/assign", subTrueId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "reviewerId": "%s" }
                                """.formatted(revBId)))
                .andExpect(status().isConflict());

        // Reviewer A gets task, Reviewer B has none
        MvcResult revATasks = mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].nodeId", is("rev-a")))
                .andReturn();
        String taskA1Id = objectMapper.readTree(revATasks.getResponse().getContentAsString())
                .get("content").get(0).get("taskId").asString();

        mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)));

        // Unauthorized Reviewer B cannot view or approve Reviewer A's task (#18)
        mockMvc.perform(get("/api/reviewer/workflow-tasks/{taskId}", taskA1Id)
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskA1Id)
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isForbidden());

        // Reviewer A approves -> advances via CONDITION TRUE to Reviewer B; submission stays PENDING!
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskA1Id)
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taskStatus", is("APPROVED")))
                .andExpect(jsonPath("$.submissionStatus", is("PENDING")));

        // Duplicate approval on taskA1 returns 409 Conflict (#19)
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskA1Id)
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isConflict());

        // Intermediate approval must NOT mark submission reviewed/approved
        Submission midSub = submissionRepository.findById(UUID.fromString(subTrueId)).orElseThrow();
        assertEquals(SubmissionStatus.PENDING, midSub.getStatus());
        assertNull(midSub.getReviewedAt());

        // Reviewer B now has active task for rev-b
        MvcResult revBTasks = mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].nodeId", is("rev-b")))
                .andReturn();
        String taskB1Id = objectMapper.readTree(revBTasks.getResponse().getContentAsString())
                .get("content").get(0).get("taskId").asString();

        // Reviewer B approves -> END marks submission APPROVED (#17)
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskB1Id)
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taskStatus", is("APPROVED")))
                .andExpect(jsonPath("$.submissionStatus", is("APPROVED")));

        mockMvc.perform(get("/api/submissions/track/{token}", tokenTrue))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("APPROVED")));

        // Execution history visible to admin
        mockMvc.perform(get("/api/submissions/{submissionId}/workflow", subTrueId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andExpect(jsonPath("$.tasks", hasSize(2)))
                .andExpect(jsonPath("$.logs", hasSize(greaterThanOrEqualTo(6))));

        // --- Case 2: amount=200 (FALSE branch -> REV_A -> END directly, skipping REV_B) (#14) ---
        JsonNode subFalse = submitPublic(slug, 200, "fin");
        String tokenFalse = subFalse.get("trackingToken").asString();

        MvcResult revATasksFalse = mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andReturn();
        String taskA2Id = objectMapper.readTree(revATasksFalse.getResponse().getContentAsString())
                .get("content").get(0).get("taskId").asString();

        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskA2Id)
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.submissionStatus", is("APPROVED")));

        // Reviewer B received NO task on FALSE branch
        mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)));

        mockMvc.perform(get("/api/submissions/track/{token}", tokenFalse))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("APPROVED")));
    }

    @Test
    void rejectionImmediatelyTerminatesWorkflowWithNoSubsequentTasks() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String revAId = createReviewer(adminA, "Reviewer A", "reva@orga.com", "Password123!");
        String revBId = createReviewer(adminA, "Reviewer B", "revb@orga.com", "Password123!");
        String revAToken = login("reva@orga.com", "Password123!");
        String revBToken = login("revb@orga.com", "Password123!");

        JsonNode form = createAndPublishForm(adminA, "Reject Flow Form");
        String formId = form.get("id").asString();
        String slug = form.get("publicSlug").asString();

        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Conditional Flow", "graph": %s }
                                """.formatted(conditionalGraph(revAId, revBId))))
                .andExpect(status().isCreated());
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk());

        JsonNode sub = submitPublic(slug, 5000, "eng");
        String subId = sub.get("id").asString();
        String trackingToken = sub.get("trackingToken").asString();

        MvcResult tasksRes = mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andReturn();
        String taskId = objectMapper.readTree(tasksRes.getResponse().getContentAsString())
                .get("content").get(0).get("taskId").asString();

        // Reject at first step (#15, #16)
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/reject", taskId)
                        .header("Authorization", "Bearer " + revAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "rejectionReason": "Receipt missing" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taskStatus", is("REJECTED")))
                .andExpect(jsonPath("$.submissionStatus", is("REJECTED")))
                .andExpect(jsonPath("$.rejectionReason", is("Receipt missing")));

        // Duplicate decision after reject fails (#19)
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskId)
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isConflict());

        // No subsequent task for Reviewer B
        mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)));

        var instance = workflowInstanceRepository.findBySubmission_Id(UUID.fromString(subId)).orElseThrow();
        assertEquals(1, workflowTaskRepository.findAllByWorkflowInstanceIdOrderByAssignedAtAsc(instance.getId()).size());

        mockMvc.perform(get("/api/submissions/track/{token}", trackingToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("REJECTED")))
                .andExpect(jsonPath("$.rejectionReason", is("Receipt missing")));
    }

    @Test
    void legacyFormsAndNewFormsWithoutPublishedWorkflowPreserveLegacyBehavior() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String revId = createReviewer(adminA, "Reviewer", "rev@orga.com", "Password123!");
        String revToken = login("rev@orga.com", "Password123!");

        // 1. Simulate pre-feature legacy form (workflowEnabled = false) (#21)
        JsonNode created = createAndPublishForm(adminA, "Legacy Form");
        UUID legacyFormId = UUID.fromString(created.get("id").asString());
        Form legacyForm = formRepository.findById(legacyFormId).orElseThrow();
        legacyForm.setWorkflowEnabled(false);
        formRepository.saveAndFlush(legacyForm);

        mockMvc.perform(post("/api/forms/{formId}/workflow", legacyFormId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Legacy Attempt", "graph": %s }
                                """.formatted(linearGraph(revId))))
                .andExpect(status().isConflict());

        JsonNode legacySub = submitPublic(created.get("publicSlug").asString(), 500, "eng");
        String legacySubId = legacySub.get("id").asString();
        assertFalse(workflowInstanceRepository.existsBySubmission_Id(UUID.fromString(legacySubId)));

        mockMvc.perform(patch("/api/admin/submissions/{id}/assign", legacySubId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "reviewerId": "%s" }
                                """.formatted(revId)))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/reviewer/submissions/{id}/approve", legacySubId)
                        .header("Authorization", "Bearer " + revToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("APPROVED")));

        // 2. New form with ONLY a DRAFT workflow (not published) uses legacy behavior (#22)
        JsonNode draftOnlyForm = createAndPublishForm(adminA, "Draft-Only Workflow Form");
        mockMvc.perform(post("/api/forms/{formId}/workflow", draftOnlyForm.get("id").asString())
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Draft Only", "graph": %s }
                                """.formatted(linearGraph(revId))))
                .andExpect(status().isCreated());

        JsonNode newSub = submitPublic(draftOnlyForm.get("publicSlug").asString(), 500, "fin");
        String newSubId = newSub.get("id").asString();
        assertFalse(workflowInstanceRepository.existsBySubmission_Id(UUID.fromString(newSubId)));

        mockMvc.perform(patch("/api/admin/submissions/{id}/assign", newSubId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "reviewerId": "%s" }
                                """.formatted(revId)))
                .andExpect(status().isOk());
    }

    @Test
    void runningInstancesStayOnOriginalVersionAfterNewerVersionIsPublished() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String revAId = createReviewer(adminA, "Reviewer A", "reva@orga.com", "Password123!");
        String revBId = createReviewer(adminA, "Reviewer B", "revb@orga.com", "Password123!");
        String revCId = createReviewer(adminA, "Reviewer C", "revc@orga.com", "Password123!");
        String revAToken = login("reva@orga.com", "Password123!");
        String revBToken = login("revb@orga.com", "Password123!");
        String revCToken = login("revc@orga.com", "Password123!");

        JsonNode form = createAndPublishForm(adminA, "Multi-Version Form");
        String formId = form.get("id").asString();
        String slug = form.get("publicSlug").asString();

        // Publish V1: START -> REV_A -> COND(>1000) -> TRUE: REV_B -> END
        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Flow v1", "graph": %s }
                                """.formatted(conditionalGraph(revAId, revBId))))
                .andExpect(status().isCreated());
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk());

        // Submission 1 starts on V1
        String subV1Id = submitPublic(slug, 5000, "eng").get("id").asString();
        MvcResult v1Tasks = mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andReturn();
        String subV1TaskAId = objectMapper.readTree(v1Tasks.getResponse().getContentAsString())
                .get("content").get(0).get("taskId").asString();

        // Create & Publish V2: START -> REV_C -> END (#23)
        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Flow v2", "graph": %s }
                                """.formatted(linearGraph(revCId))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.versionNumber", is(2)))
                .andExpect(jsonPath("$.status", is("DRAFT")));
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versionNumber", is(2)))
                .andExpect(jsonPath("$.status", is("PUBLISHED")));

        // Submission 2 starts on V2 (goes to Reviewer C)
        String subV2Id = submitPublic(slug, 5000, "eng").get("id").asString();
        mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revCToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].submissionId", is(subV2Id)));

        // Meanwhile, approving Submission 1's task still follows V1 -> goes to Reviewer B, NOT Reviewer C!
        mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", subV1TaskAId)
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.submissionStatus", is("PENDING")));

        mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].submissionId", is(subV1Id)));

        mockMvc.perform(get("/api/submissions/{id}/workflow", subV1Id)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versionNumber", is(1)));
        mockMvc.perform(get("/api/submissions/{id}/workflow", subV2Id)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versionNumber", is(2)));
    }

    @Test
    void concurrentReviewerApprovalAllowsOnlyOneSuccessAndPreservesIntegrity() throws Exception {
        String adminA = onboardAdmin("Admin A", "admina@orga.com", "Password123!", "OrgA");
        String revAId = createReviewer(adminA, "Reviewer A", "reva@orga.com", "Password123!");
        String revBId = createReviewer(adminA, "Reviewer B", "revb@orga.com", "Password123!");
        String revAToken = login("reva@orga.com", "Password123!");

        JsonNode form = createAndPublishForm(adminA, "Concurrency Workflow Form");
        String formId = form.get("id").asString();
        String slug = form.get("publicSlug").asString();

        mockMvc.perform(post("/api/forms/{formId}/workflow", formId)
                        .header("Authorization", "Bearer " + adminA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "name": "Concurrent Flow", "graph": %s }
                                """.formatted(conditionalGraph(revAId, revBId))))
                .andExpect(status().isCreated());
        mockMvc.perform(patch("/api/forms/{formId}/workflow/publish", formId)
                        .header("Authorization", "Bearer " + adminA))
                .andExpect(status().isOk());

        String subId = submitPublic(slug, 5000, "eng").get("id").asString();
        MvcResult tasksRes = mockMvc.perform(get("/api/reviewer/workflow-tasks")
                        .header("Authorization", "Bearer " + revAToken))
                .andExpect(status().isOk())
                .andReturn();
        String taskId = objectMapper.readTree(tasksRes.getResponse().getContentAsString())
                .get("content").get(0).get("taskId").asString();

        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);

        try {
            List<Callable<Integer>> calls = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                calls.add(() -> {
                    readyLatch.countDown();
                    startLatch.await();
                    MvcResult res = mockMvc.perform(patch("/api/reviewer/workflow-tasks/{taskId}/approve", taskId)
                                    .header("Authorization", "Bearer " + revAToken))
                            .andReturn();
                    return res.getResponse().getStatus();
                });
            }

            Future<Integer> f1 = pool.submit(calls.get(0));
            Future<Integer> f2 = pool.submit(calls.get(1));
            readyLatch.await();
            startLatch.countDown();

            List<Integer> statuses = List.of(f1.get(), f2.get());
            long okCount = statuses.stream().filter(s -> s == 200).count();
            long conflictCount = statuses.stream().filter(s -> s == 409).count();

            assertEquals(1, okCount, "Exactly one concurrent approval should succeed, statuses=" + statuses);
            assertEquals(1, conflictCount, "Duplicate concurrent approval must return 409, statuses=" + statuses);

            var instance = workflowInstanceRepository.findBySubmission_Id(UUID.fromString(subId)).orElseThrow();
            assertEquals(2, workflowTaskRepository.findAllByWorkflowInstanceIdOrderByAssignedAtAsc(instance.getId()).size());
        } finally {
            pool.shutdownNow();
        }
    }
}
