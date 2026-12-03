package in.FormFlow.demo;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class FileUploadAndInviteEmailIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private String login(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                java.util.Map.of("email", email, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("accessToken").asString();
    }

    @Test
    void oneTimeInvitePerEmailAndPublicFileUploadFlow() throws Exception {
        String superToken = login("owner@formflow.test", "OwnerPass123!");

        MvcResult orgRes = mockMvc.perform(post("/api/platform/organizations")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Upload Org","description":"Testing upload and invite email"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String orgId = objectMapper.readTree(orgRes.getResponse().getContentAsString()).get("id").asString();

        // First invite to admin1@gmail.com succeeds
        MvcResult invRes = mockMvc.perform(post("/api/platform/organizations/" + orgId + "/invitations")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invitedEmail":"Admin1@Gmail.com","expiresInHours":24}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.invitedEmail").value("admin1@gmail.com"))
                .andReturn();
        String rawInviteToken = objectMapper.readTree(invRes.getResponse().getContentAsString())
                .get("invitationToken").asString();

        // Second invite to same Gmail (case-insensitive) is rejected with 409 Conflict
        mockMvc.perform(post("/api/platform/organizations/" + orgId + "/invitations")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"invitedEmail":"admin1@gmail.com","expiresInHours":24}
                                """))
                .andExpect(status().isConflict());

        // Accept invite & login as Admin
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of(
                                "name", "Admin One",
                                "email", "admin1@gmail.com",
                                "password", "AdminPass123!",
                                "invitationToken", rawInviteToken))))
                .andExpect(status().isCreated());
        String adminToken = login("admin1@gmail.com", "AdminPass123!");

        // Create & publish form with file field
        MvcResult formRes = mockMvc.perform(post("/api/forms")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Scholarship Upload Form",
                                  "description":"Upload marksheet",
                                  "schema":{
                                    "fields":[
                                      {"id":"full_name","label":"Full Name","type":"text","required":true},
                                      {"id":"email","label":"Email","type":"email","required":true},
                                      {"id":"marksheet","label":"Marksheet","type":"file","required":true}
                                    ]
                                  }
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode formNode = objectMapper.readTree(formRes.getResponse().getContentAsString());
        String formId = formNode.get("id").asString();
        String slug = formNode.get("publicSlug").asString();

        mockMvc.perform(patch("/api/forms/" + formId + "/publish")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Public multipart upload
        MockMultipartFile samplePdf = new MockMultipartFile(
                "file",
                "scorecard.pdf",
                "application/pdf",
                "%PDF-1.4 sample scorecard".getBytes(StandardCharsets.UTF_8)
        );
        MvcResult upRes = mockMvc.perform(multipart("/api/submissions/public/" + slug + "/upload")
                        .file(samplePdf)
                        .param("fieldId", "marksheet"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fileName").value("scorecard.pdf"))
                .andExpect(jsonPath("$.sha256Hash", hasLength(64)))
                .andReturn();
        String fileId = objectMapper.readTree(upRes.getResponse().getContentAsString()).get("id").asString();

        // Submit public form referencing fileId
        MvcResult subRes = mockMvc.perform(post("/api/submissions/public/" + slug)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "answers":{"full_name":"Aarav","email":"aarav@gmail.com","marksheet":"scorecard.pdf"},
                                  "fileIds":["%s"]
                                }
                                """.formatted(fileId)))
                .andExpect(status().isCreated())
                .andReturn();
        String submissionId = objectMapper.readTree(subRes.getResponse().getContentAsString()).get("id").asString();

        // Admin lists & downloads attached file
        mockMvc.perform(get("/api/files/submission/" + submissionId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].fileName").value("scorecard.pdf"));

        mockMvc.perform(get("/api/files/" + fileId + "/download")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().string("%PDF-1.4 sample scorecard"));
    }
}
