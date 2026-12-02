<div align="center">

# FormFlow

**AI-Powered Form Builder, Document Verification & Visual Approval Workflow Engine**

[![Java](https://img.shields.io/badge/Backend-Spring%20Boot-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](backend/) [![Python](https://img.shields.io/badge/AI%20Service-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](ai_service/) [![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](frontend/frontend/) [![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)

*Design dynamic forms with AI, extract and verify uploaded documents via OCR + LLMs, and route applications through conditional multi-step approval pipelines.*

[Features](#-key-features) • [Architecture](#-architecture) • [Tech Stack](#-tech-stack) • [Quick Start](#-quick-start) • [API Reference](#-api-overview) • [Testing](#-running-tests)

</div>

---

## 📖 About The Project

Traditional form builders stop at collecting data—leaving teams to manually read PDFs, cross-check applicant details, spot duplicate entries, and chase approvals over email.

**FormFlow** automates the entire submission lifecycle in one unified platform:

1. **Build Smarter:** Admins create custom forms manually or generate complete schemas from a single natural-language prompt.
2. **Verify Automatically:** When an applicant submits a form with supporting documents (IDs, resumes, certificates), the Python AI service extracts text via **OCR**, cross-checks fields against form answers using an **LLM**, and flags duplicates.
3. **Route Visually:** A graph-based **Workflow Engine** evaluates conditional rules (`If/Else`) and assigns review tasks to the right human reviewers with full audit logging.

---

## ✨ Key Features

* 🏢 **Multi-Tenant Organization & RBAC:** Supports **Platform Super Admins**, **Organization Admins** (with invite-based onboarding), and **Reviewers**.
* 🤖 **AI Form Generator:** Turn plain-English descriptions (e.g., *"Create a vendor onboarding form with tax ID upload"*) into structured form schemas.
* 🔍 **OCR & LLM Document Verification:** Automatically extracts text from uploaded files and verifies consistency with submitted form fields.
* 🧬 **Duplicate Submission Detection:** Identifies repeated or suspiciously similar submissions automatically.
* 🔀 **Visual Workflow Builder & Graph Validator:** Drag-and-drop node/edge workflow designer backed by server-side cycle, dead-end, and condition validation.
* 📥 **Reviewer Task Inbox:** Dedicated review queue displaying applicant answers, AI verification findings, and one-click **Approve / Reject** actions.
* 🛡️ **Production-Ready Security:** Stateless JWT authentication, endpoint rate limiting, global exception handling, and versioned SQL migrations.

---

## 🏗 Architecture

FormFlow follows a decoupled **three-tier microservice architecture**:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         React Frontend (Port 5173)                      │
│   AuthPage  │  DashboardPage  │  FormBuilderPage  │ WorkflowBuilderPage │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ REST API + Bearer JWT
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Spring Boot Backend (Port 8080)                      │
│  ┌──────────────┐   ┌──────────────────┐   ┌─────────────────────────┐  │
│  │ Security/JWT │──►│ REST Controllers │──►│    Service Layer        │  │
│  │ & RateLimit  │   │ (Form/Sub/Admin) │   │ (WorkflowEngine/Submit) │  │
│  └──────────────┘   └──────────────────┘   └──────┬───────────┬──────┘  │
└───────────────────────────────────────────────────┼───────────┼─────────┘
                                                    │           │
                                  JDBC / JPA        │           │ HTTP / JSON
                                  ▼                 │           ▼
                     ┌─────────────────────────┐    │   ┌─────────────────┐
                     │   Relational Database   │    │   │ Python FastAPI  │
                     │ (V1–V3 SQL Migrations)  │    │   │   AI Service    │
                     └─────────────────────────┘    │   │   (Port 8000)   │
                                                    │   │  • OCR Engine   │
                                                    │   │  • LLM Verifier │
                                                    │   │  • Form Gen     │
                                                    │   └─────────────────┘
```

---

## 🛠 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, Vite, Tailwind CSS, React Context API (`AuthContext`, `WorkflowContext`) |
| **Backend** | Java, Spring Boot, Spring Security (JWT), Spring Data JPA, Maven |
| **AI Microservice** | Python, FastAPI, Pydantic, OCR Pipeline, LLM Client (`ai_service/client.py`) |
| **Database & DevOps** | Relational SQL (`V1`–`V3` migrations), GitHub Actions CI (`.github/workflows/ci.yml`) |

---

## 📂 Project Structure

<details> <summary><strong>Click to expand full repository tree</strong></summary>

```text
formflow/
├── .github/workflows/ci.yml        # Automated CI pipeline
├── ai_service/                     # Python FastAPI AI & OCR Microservice
│   ├── api.py                      # FastAPI endpoints
│   ├── client.py                   # LLM provider integration
│   ├── document_processor.py       # OCR text extraction
│   ├── document_verifier.py        # AI document-vs-form verification
│   ├── duplicate_detector.py       # Duplicate submission checks
│   ├── form_generator.py           # Natural-language to form schema generator
│   ├── report_generator.py         # Automated verification & summary reports
│   ├── workflow_router.py          # AI-assisted routing logic
│   └── tests/                      # Pytest test suite
│
├── backend/                        # Java Spring Boot Core API
│   ├── src/main/java/in/FormFlow/demo/
│   │   ├── Controller/             # REST endpoints (Auth, Form, Submission, Workflow, Reviewer, Platform)
│   │   ├── Service/                # Business logic, WorkflowEngineService, WorkflowGraphValidator
│   │   ├── Entity/                 # JPA Entities (User, Organization, Form, Submission, Workflow*)
│   │   ├── Repository/             # Spring Data repositories
│   │   ├── dto/                    # Request & Response DTOs
│   │   ├── config/                 # JWT filters, RateLimitFilter, SecurityConfig, SuperAdminBootstrap
│   │   └── exception/              # Centralized exception handling
│   ├── src/main/resources/         # SQL schemas & versioned migrations (V1–V3)
│   └── src/test/                   # JUnit integration tests
│
└── frontend/                       # Client Workspace
    └── frontend/                   # React + Vite + Tailwind Application
        └── src/
            ├── api/                # API client & JWT header injection
            ├── components/         # JotFlowNavbar, RouteGuards, SketchIcons
            ├── context/            # AuthContext & WorkflowContext
            └── pages/              # AuthPage, DashboardPage, FormBuilderPage, WorkflowBuilderPage
```

</details>

---

## 🚀 Quick Start

To run FormFlow locally, start all three services in separate terminals.

### Prerequisites

* **Java 17+** & **Maven** (or `./mvnw` wrapper)
* **Python 3.11+** (`pip` or `uv`)
* **Node.js 18+** & **npm**
* **SQL Database** (PostgreSQL / MySQL)

### 1. Start the Python AI Service (`Port 8000`)

```bash
cd ai_service
cp .env.example .env          # Add your LLM API key & model configuration
pip install -r requirements.txt
uvicorn api:app --reload --port 8000
```

### 2. Start the Spring Boot Backend (`Port 8080`)

```bash
cd backend
cp src/main/resources/application.properties.example src/main/resources/application.properties
# Update database credentials, JWT secret, and AI service URL in application.properties
./mvnw spring-boot:run
```

### 3. Start the React Frontend (`Port 5173`)

```bash
cd frontend/frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser to access FormFlow.

---

## 🔌 API Overview

| Domain | Controller | Purpose |
| :--- | :--- | :--- |
| **Authentication** | `AuthController` | User login, registration, and JWT token issuance |
| **Platform Onboarding** | `PlatformController` | Super Admin organization creation & admin invitations |
| **Forms** | `FormController` | Create, update, publish, and fetch public/private forms |
| **Submissions** | `SubmissionController` / `AdminSubmissionController` | Submit forms, upload files, and track submission status |
| **Workflows** | `WorkflowAdminController` | Save workflow drafts, validate graph rules, and publish versions |
| **Reviewer Tasks** | `ReviewerController` / `WorkflowReviewerController` | Inspect assigned tasks, view AI reports, and approve/reject |
| **AI Bridge** | `AIController` | Proxy requests for AI form generation & document checks |

---

## 🧪 Running Tests

Run the automated test suites for both the backend and AI microservice:

```bash
# Backend Integration Tests (Auth, Onboarding, Rate Limiting, Workflow Engine)
cd backend && ./mvnw test

# Python AI Service Tests
cd ai_service && pytest
```

---

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

Distributed under the repository's license. See `LICENSE` for more information.