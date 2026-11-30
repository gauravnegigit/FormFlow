
package in.FormFlow.demo.Service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpEntity;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@Service
public class AIServiceClient {

    private final RestClient restClient;
    private final String apiKey;

    public AIServiceClient(
            @Value("${ai.service.url}") String baseUrl,
            @Value("${ai.service.api-key}") String apiKey) {

        this.apiKey = apiKey;

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .build();
    }

    private Map callAI(String endpoint, Object request) {
        return restClient.post()
                .uri(endpoint)
                .header("X-API-Key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(Map.class);
    }

    // 1. Generate form
    public Map generateForm(Map<String, Object> request) {
        return callAI("/ai/generate-form", request);
    }

    // 2. Verify uploaded document
    public Map verifyDocument(
            MultipartFile file,
            String documentType,
            String formData) throws Exception {

        ByteArrayResource resource = new ByteArrayResource(
                file.getBytes()) {
            @Override
            public String getFilename() {
                return file.getOriginalFilename() != null
                        ? file.getOriginalFilename()
                        : "document";
            }
        };

        MultiValueMap<String, Object> body =
                new LinkedMultiValueMap<>();

        body.add("file", resource);
        body.add("document_type", documentType);
        body.add("form_data", formData);

        return restClient.post()
                .uri("/ai/verify-document")
                .header("X-API-Key", apiKey)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(body)
                .retrieve()
                .body(Map.class);
    }

    // 3. Detect duplicate submissions
    public Map detectDuplicates(Map<String, Object> request) {
        return callAI("/ai/detect-duplicates", request);
    }

    // 4. Route submission
    public Map routeSubmission(Map<String, Object> request) {
        return callAI("/ai/route-submission", request);
    }

    // 5. Generate workflow
    public Map generateWorkflow(Map<String, Object> request) {
        return callAI("/ai/generate-workflow", request);
    }

    // 6. Generate report
    public Map generateReport(Map<String, Object> request) {
        return callAI("/ai/generate-report", request);
    }
}
