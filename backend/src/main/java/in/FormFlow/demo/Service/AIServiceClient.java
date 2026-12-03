
package in.FormFlow.demo.Service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.Map;
import java.util.function.Supplier;

@Service
public class AIServiceClient {

    private final RestClient restClient;
    private final String apiKey;

    public AIServiceClient(
            @Value("${ai.service.url:http://localhost:8001}") String baseUrl,
            @Value("${ai.service.api-key:}") String apiKey) {

        this.apiKey = apiKey == null ? "" : apiKey.trim();

        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(10));
        requestFactory.setReadTimeout(Duration.ofSeconds(60));

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl.trim())
                .requestFactory(requestFactory)
                .build();
    }

    private void ensureConfigured() {
        if (apiKey.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI service API key is not configured (set AI_SERVICE_KEY)."
            );
        }
    }

    @SuppressWarnings("rawtypes")
    private Map executeAIRequest(Supplier<Map> call) {
        ensureConfigured();
        try {
            return call.get();
        } catch (RestClientResponseException ex) {
            int code = ex.getStatusCode().value();
            HttpStatus status = HttpStatus.resolve(code);
            if (status == null || status.is5xxServerError()) {
                status = (code == 504) ? HttpStatus.GATEWAY_TIMEOUT : HttpStatus.BAD_GATEWAY;
            }
            String detail = ex.getResponseBodyAsString();
            String msg = (detail != null && !detail.isBlank())
                    ? "AI service error: " + detail
                    : "AI service returned status " + code;
            throw new ResponseStatusException(status, msg);
        } catch (ResourceAccessException ex) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI service is unreachable. Ensure FastAPI ai_service is running on the configured URL."
            );
        }
    }

    @SuppressWarnings("rawtypes")
    private Map callAI(String endpoint, Object request) {
        return executeAIRequest(() -> restClient.post()
                .uri(endpoint)
                .header("X-API-Key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(Map.class));
    }

    // 1. Generate form
    @SuppressWarnings("rawtypes")
    public Map generateForm(Map<String, Object> request) {
        return callAI("/ai/generate-form", request);
    }

    // 2. Verify uploaded document
    @SuppressWarnings("rawtypes")
    public Map verifyDocument(
            MultipartFile file,
            String documentType,
            String formData) throws Exception {
        String filename = file.getOriginalFilename() != null
                ? file.getOriginalFilename()
                : "document";
        return verifyDocumentBytes(file.getBytes(), filename, documentType, formData);
    }

    @SuppressWarnings("rawtypes")
    public Map verifyDocumentBytes(
            byte[] fileBytes,
            String filename,
            String documentType,
            String formData) {

        ByteArrayResource resource = new ByteArrayResource(fileBytes) {
            @Override
            public String getFilename() {
                return (filename != null && !filename.isBlank()) ? filename : "document";
            }
        };

        MultiValueMap<String, Object> body =
                new LinkedMultiValueMap<>();

        body.add("file", resource);
        body.add("document_type", documentType);
        body.add("form_data", formData);

        return executeAIRequest(() -> restClient.post()
                .uri("/ai/verify-document")
                .header("X-API-Key", apiKey)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(body)
                .retrieve()
                .body(Map.class));
    }

    // 3. Detect duplicate submissions
    @SuppressWarnings("rawtypes")
    public Map detectDuplicates(Map<String, Object> request) {
        return callAI("/ai/detect-duplicates", request);
    }

    // 4. Route submission
    @SuppressWarnings("rawtypes")
    public Map routeSubmission(Map<String, Object> request) {
        return callAI("/ai/route-submission", request);
    }

    // 5. Generate workflow
    @SuppressWarnings("rawtypes")
    public Map generateWorkflow(Map<String, Object> request) {
        return callAI("/ai/generate-workflow", request);
    }

    // 6. Generate report
    @SuppressWarnings("rawtypes")
    public Map generateReport(Map<String, Object> request) {
        return callAI("/ai/generate-report", request);
    }
}
