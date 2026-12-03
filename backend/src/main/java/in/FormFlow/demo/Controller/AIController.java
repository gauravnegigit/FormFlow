
package in.FormFlow.demo.Controller;

import in.FormFlow.demo.Service.AIServiceClient;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@PreAuthorize("hasRole('ADMIN')")
public class AIController {

    private final AIServiceClient aiService;

    public AIController(AIServiceClient aiService) {
        this.aiService = aiService;
    }

    // Generate a form using AI
    @PostMapping("/generate-form")
    public ResponseEntity<Map> generateForm(
            @RequestBody Map<String, Object> request) {

        return ResponseEntity.ok(
                aiService.generateForm(request));
    }

    // Verify uploaded documents
    @PreAuthorize("hasAnyRole('ADMIN', 'REVIEWER')")
    @PostMapping(
        value = "/verify-document",
        consumes = "multipart/form-data"
    )
    public ResponseEntity<Map> verifyDocument(
            @RequestParam("file") MultipartFile file,
            @RequestParam("document_type") String documentType,
            @RequestParam("form_data") String formData
    ) throws Exception {

        return ResponseEntity.ok(
                aiService.verifyDocument(
                        file, documentType, formData));
    }

    // Detect duplicate submissions
    @PreAuthorize("hasAnyRole('ADMIN', 'REVIEWER')")
    @PostMapping("/detect-duplicates")
    public ResponseEntity<Map> detectDuplicates(
            @RequestBody Map<String, Object> request) {

        return ResponseEntity.ok(
                aiService.detectDuplicates(request));
    }

    // Automatically route submissions
    @PostMapping("/route-submission")
    public ResponseEntity<Map> routeSubmission(
            @RequestBody Map<String, Object> request) {

        return ResponseEntity.ok(
                aiService.routeSubmission(request));
    }

    // Generate workflow using AI
    @PostMapping("/generate-workflow")
    public ResponseEntity<Map> generateWorkflow(
            @RequestBody Map<String, Object> request) {

        return ResponseEntity.ok(
                aiService.generateWorkflow(request));
    }

    // Generate AI reports
    @PostMapping("/generate-report")
    public ResponseEntity<Map> generateReport(
            @RequestBody Map<String, Object> request) {

        return ResponseEntity.ok(
                aiService.generateReport(request));
    }
}
