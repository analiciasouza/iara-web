from core.pagination import DefaultPagination


def test_default_pagination_page_size() -> None:
    assert DefaultPagination.page_size == 20
    assert DefaultPagination.page_size_query_param == "page_size"
