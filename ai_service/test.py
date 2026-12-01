from document_processor import extract_text
from document_verifier import verify_document
from duplicate_detector import check_duplicates, file_hash
from workflow_router import route_submission
import json

text = extract_text("jee_result.pdf")

answers = {
    "name": "GAURAV NEGI",
    "dob": "30/01/2006",
    "application_number": "250310151216",
    "category": "General",
    "percentile": 99.23,
    "phone": "8826459201",          # not on the scorecard -> not_applicable
}

result = verify_document(
    answers=answers,
    document_text=text,
    document_type="JEE Main Scorecard",
    expected_fields=["name", "dob", "application_number", "category", "percentile",
                     "mother_name", "father_name"],
)

with open("verify.json", "w", encoding="utf-8") as file:
    json.dump(result.model_dump(mode="json"), file, indent=2)

new = {"id": "s2", "answers": answers, "fileHashes": [file_hash("jee_result.pdf")]}
old = [{"id": "s1", "answers": answers, "fileHashes": [file_hash("jee_result.pdf")]}]
dups = check_duplicates(new, old, identifier_fields=["application_number"], fuzzy_fields=["name"])
print(dups)

reviewers = [
    {"id": "11111111-1111-1111-1111-111111111111", "name": "Senior Reviewer", "email": "sr@org.test", "openCases": 1},
    {"id": "22222222-2222-2222-2222-222222222222", "name": "Junior Reviewer", "email": "jr@org.test", "openCases": 5},
]
print(route_submission(
    form_title="JEE Main Application",
    answers=answers,
    reviewers=reviewers,
    verification=result.model_dump(by_alias=True),
    duplicates=[m.model_dump(by_alias=True) for m in dups.matches],
    guidelines="Route high-percentile (>= 99) applications to Senior Reviewer.",
))