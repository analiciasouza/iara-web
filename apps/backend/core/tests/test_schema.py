import pytest
from rest_framework.test import APIClient

from core.schema import add_error_responses

JSON = "application/json"
MULTIPART = "multipart/form-data"


@pytest.fixture
def schema() -> dict:
    return APIClient().get("/api/v1/schema/").data


def component_name(content: dict, content_type: str) -> str:
    return content[content_type]["schema"]["$ref"].rsplit("/", 1)[-1]


def success_statuses(operation: dict) -> list[str]:
    """`default` (o envelope de erro) existe em toda operação; o que importa é o sucesso."""
    return [status for status in operation["responses"] if status != "default"]


def test_schema_endpoint_is_public_and_returns_openapi() -> None:
    client = APIClient()

    response = client.get("/api/v1/schema/")

    assert response.status_code == 200
    assert response["Content-Type"].startswith("application/vnd.oai.openapi")


# O serializer de entrada difere do de saída nestes endpoints. Sem `@extend_schema`
# o schema repete o de entrada na resposta (ou herda o do recurso pai, nas actions),
# e o `types.gen.ts` do painel e do app sai errado.
@pytest.mark.parametrize(
    ("path", "method", "request_type", "request_component", "status", "response_component"),
    [
        ("/api/v1/teachers/", "post", JSON, "TeacherCreate", "201", "Teacher"),
        ("/api/v1/lesson-plans/", "post", JSON, "LessonPlanCreate", "202", "LessonPlan"),
        ("/api/v1/schedule/lessons/", "post", JSON, "LessonCreate", "201", "Lesson"),
        ("/api/v1/schedule/activities/", "post", JSON, "ActivityCreate", "201", "Activity"),
        (
            "/api/v1/schedule/activities/{id}/",
            "patch",
            JSON,
            "PatchedActivityUpdate",
            "200",
            "Activity",
        ),
        (
            "/api/v1/schedule/lessons/{id}/",
            "patch",
            JSON,
            "PatchedLessonUpdate",
            "200",
            "Lesson",
        ),
        ("/api/v1/teachers/{id}/", "patch", JSON, "PatchedTeacherUpdate", "200", "Teacher"),
        ("/api/v1/institutions/", "post", JSON, "InstitutionCreate", "201", "Institution"),
        ("/api/v1/notifications/devices/", "post", JSON, "PushDeviceCreate", "201", "PushDevice"),
        (
            "/api/v1/institutions/{id}/memberships/",
            "post",
            JSON,
            "MembershipCreate",
            "201",
            "Membership",
        ),
        (
            "/api/v1/wellbeing/modules/",
            "post",
            JSON,
            "WellbeingModuleCreate",
            "201",
            "WellbeingModule",
        ),
        (
            "/api/v1/wellbeing/modules/{id}/",
            "patch",
            JSON,
            "PatchedWellbeingModuleUpdate",
            "200",
            "WellbeingModule",
        ),
        (
            "/api/v1/wellbeing/modules/{id}/media/",
            "post",
            MULTIPART,
            "WellbeingMediaCreate",
            "201",
            "WellbeingMedia",
        ),
    ],
)
def test_write_endpoint_declares_its_real_request_and_response(
    schema: dict,
    path: str,
    method: str,
    request_type: str,
    request_component: str,
    status: str,
    response_component: str,
) -> None:
    operation = schema["paths"][path][method]

    assert component_name(operation["requestBody"]["content"], request_type) == request_component
    assert success_statuses(operation) == [status]
    assert component_name(operation["responses"][status]["content"], JSON) == response_component


def test_membership_request_requires_email_and_name(schema: dict) -> None:
    component = schema["components"]["schemas"]["MembershipCreate"]

    assert sorted(component["required"]) == ["email", "name"]


def test_institution_response_carries_the_generated_id(schema: dict) -> None:
    component = schema["components"]["schemas"]["Institution"]

    assert set(component["properties"]) == {"id", "name", "is_active", "created_at"}


def test_media_upload_is_multipart_only_with_a_binary_file(schema: dict) -> None:
    operation = schema["paths"]["/api/v1/wellbeing/modules/{id}/media/"]["post"]
    component = schema["components"]["schemas"]["WellbeingMediaCreate"]

    assert list(operation["requestBody"]["content"]) == [MULTIPART]
    assert component["properties"]["file"] == {"type": "string", "format": "binary"}
    assert set(component["properties"]) == {"kind", "file", "caption", "position"}
    assert sorted(component["required"]) == ["file", "kind"]


def test_me_exposes_a_nullable_photo_url(schema: dict) -> None:
    component = schema["components"]["schemas"]["Me"]

    assert set(component["properties"]) == {
        "id",
        "email",
        "name",
        "role",
        "is_active",
        "memberships",
        "photo",
    }
    assert component["properties"]["photo"] == {
        "type": "string",
        "format": "uri",
        "nullable": True,
        "readOnly": True,
    }


def test_me_patch_accepts_name_and_a_nullable_photo(schema: dict) -> None:
    operation = schema["paths"]["/api/v1/auth/me/"]["patch"]
    content = operation["requestBody"]["content"]
    json_component = component_name(content, JSON)
    multipart_component = component_name(content, MULTIPART)
    component = schema["components"]["schemas"][json_component]

    assert json_component == multipart_component
    assert set(component["properties"]) == {"name", "photo"}
    assert "required" not in component
    assert component["properties"]["photo"] == {
        "type": "string",
        "format": "binary",
        "nullable": True,
    }
    assert success_statuses(operation) == ["200"]
    assert component_name(operation["responses"]["200"]["content"], JSON) == "Me"


def test_password_change_requires_both_passwords_and_returns_no_body(schema: dict) -> None:
    operation = schema["paths"]["/api/v1/auth/password/"]["post"]
    component = schema["components"]["schemas"]["PasswordChange"]

    assert sorted(component["required"]) == ["current_password", "new_password"]
    assert set(component["properties"]) == {"current_password", "new_password"}
    assert success_statuses(operation) == ["204"]
    assert "content" not in operation["responses"]["204"]
    assert "get" not in schema["paths"]["/api/v1/auth/password/"]


def test_media_response_exposes_the_file_as_url(schema: dict) -> None:
    component = schema["components"]["schemas"]["WellbeingMedia"]

    assert component["properties"]["file"]["format"] == "uri"


def test_media_removal_has_no_body_and_a_uuid_media_id(schema: dict) -> None:
    operation = schema["paths"]["/api/v1/wellbeing/modules/{id}/media/{media_id}/"]["delete"]
    media_id = next(p for p in operation["parameters"] if p["name"] == "media_id")

    assert "requestBody" not in operation
    assert success_statuses(operation) == ["204"]
    assert "content" not in operation["responses"]["204"]
    assert media_id["schema"] == {"type": "string", "format": "uuid"}


def test_enum_names_do_not_change_between_releases(schema) -> None:
    """`ENUM_NAME_OVERRIDES`: um campo `kind` novo não pode renomear o enum já publicado."""
    components = schema["components"]["schemas"]

    assert components["KindEnum"]["enum"] == ["IMAGE", "PDF", "VIDEO"]
    assert set(components["NotificationKindEnum"]["enum"]) == {
        "ACTIVITY_REMINDER",
        "LESSON_PLAN_COMPLETED",
        "LESSON_PLAN_FAILED",
    }


def test_lesson_plan_retry_has_no_request_body(schema) -> None:
    operation = schema["paths"]["/api/v1/lesson-plans/{id}/retry/"]["post"]

    assert "requestBody" not in operation
    assert component_name(operation["responses"]["200"]["content"], JSON) == "LessonPlan"


def test_lesson_plan_content_documents_the_generated_format(schema) -> None:
    components = schema["components"]["schemas"]
    content = components["LessonPlan"]["properties"]["content"]

    assert content["nullable"] is True
    assert set(components["PlanContent"]["properties"]) == {
        "objectives",
        "steps",
        "resources",
        "assessment",
    }
    assert set(components["PlanStep"]["properties"]) == {"title", "duration_minutes", "description"}


def test_lesson_plan_list_documents_its_filters(schema) -> None:
    operation = schema["paths"]["/api/v1/lesson-plans/"]["get"]

    assert {"search", "subject"} <= {parameter["name"] for parameter in operation["parameters"]}


def test_lesson_list_documents_its_required_period(schema) -> None:
    parameters = schema["paths"]["/api/v1/schedule/lessons/"]["get"]["parameters"]
    required = {parameter["name"] for parameter in parameters if parameter.get("required")}

    assert {"starts_after", "starts_before"} <= required


@pytest.mark.parametrize(
    "component",
    [
        "LessonPlanCreate",
        "LessonCreate",
        "ActivityCreate",
        "WellbeingModuleCreate",
        "WellbeingMediaCreate",
    ],
)
def test_optional_create_fields_have_no_default(schema, component) -> None:
    """O `openapi-typescript` trata campo com `default` como obrigatório no tipo gerado."""
    definition = schema["components"]["schemas"][component]
    required = set(definition.get("required", []))

    with_default = {
        name
        for name, field in definition["properties"].items()
        if name not in required and "default" in field
    }

    assert with_default == set()


def test_activity_list_documents_the_lesson_filter(schema) -> None:
    operation = schema["paths"]["/api/v1/schedule/activities/"]["get"]

    assert "has_lesson" in {parameter["name"] for parameter in operation["parameters"]}


def test_wellbeing_module_body_is_documented_as_markdown(schema) -> None:
    body = schema["components"]["schemas"]["WellbeingModule"]["properties"]["body"]

    assert body["description"] == "Markdown."


def test_error_envelope_is_published(schema) -> None:
    error = schema["components"]["schemas"]["Error"]["properties"]["error"]

    assert error["required"] == ["code", "message", "details"]
    assert error["properties"]["code"]["enum"] == [
        "VALIDATION",
        "UNAUTHENTICATED",
        "FORBIDDEN",
        "NOT_FOUND",
        "RATE_LIMITED",
        "INTERNAL_ERROR",
    ]


def test_every_operation_declares_the_error_envelope_as_default(schema) -> None:
    operations = [
        operation
        for path in schema["paths"].values()
        for method, operation in path.items()
        if method in {"get", "post", "put", "patch", "delete"}
    ]

    assert operations
    for operation in operations:
        default = operation["responses"]["default"]
        assert component_name(default["content"], JSON) == "Error"


def test_error_hook_skips_path_level_keys() -> None:
    """`parameters` no nível do caminho não é operação e não recebe resposta."""
    result = add_error_responses(
        {"paths": {"/x/": {"parameters": [], "get": {"responses": {}}}}}, None, None, True
    )

    assert result["paths"]["/x/"]["parameters"] == []
    assert "default" in result["paths"]["/x/"]["get"]["responses"]


def test_wellbeing_module_link_fields_only_extend_the_contract(schema: dict) -> None:
    """Regra 4: o link entra sem mudar a obrigatoriedade de nenhum campo já publicado."""
    components = schema["components"]["schemas"]
    read = components["WellbeingModule"]
    create = components["WellbeingModuleCreate"]
    update = components["PatchedWellbeingModuleUpdate"]

    for name in ("link_url", "link_title"):
        assert read["properties"][name]["type"] == "string"
        assert name in read["required"], "a leitura sempre traz o campo, mesmo vazio"
        assert name in create["properties"]
        assert name in update["properties"]
    assert read["properties"]["link_url"]["format"] == "uri"
    assert sorted(create["required"]) == ["category", "title"]
    assert "required" not in update
